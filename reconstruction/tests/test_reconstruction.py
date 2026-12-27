import json
import os
from datetime import datetime as D, timedelta
from pathlib import Path

import pytest

from reconstruction import Message, Reconstructor, Snapshot, motif_of, read_snapshot

T0 = D(2026, 11, 2, 10, 0)


def at(minutes):
    return T0 + timedelta(minutes=minutes)


def msg(id="m1", did=None, begin=0, end=60, motif="panne d'un train", severity="PERTURBEE",
        cause="PERTURBATION", line="B", text=None):
    text = text if text is not None else f"Le trafic est perturbé. Motif : {motif}."
    return Message(line=line, mode="RapidTransit", id=id, disruption_id=did, begin=at(begin),
                   end=at(end), severity=severity, cause=cause, title="RER B : trafic perturbé", text=text)


def run(timeline, step=2, until=None):
    """timeline: {minute: [messages]} ; chaque contenu persiste jusqu'à la clé suivante."""
    r = Reconstructor()
    current = []
    for m in range(0, (until or max(timeline) + step) + 1, step):
        current = timeline.get(m, current)
        r.feed(Snapshot(at(m), current))
    return r.finish()


def test_meme_disruption_id_un_seul_incident():
    inc = run({0: [msg("a", "d1")], 10: [msg("b", "d1", begin=9)], 20: []})
    assert len(inc) == 1
    assert inc[0].message_ids == ["a", "b"]


def test_identifiants_changes_meme_debut_apres_une_disparition():
    # Cas du brief : absent, puis de retour sous un autre id et disruption_id.
    inc = run({0: [msg("a", "d1")], 4: [], 24: [msg("b", "d2")], 30: []})
    assert len(inc) == 1
    assert inc[0].reopenings == 1
    assert inc[0].end == at(30)


def test_succession_le_nouveau_message_commence_a_la_fin_du_precedent():
    inc = run({0: [msg("a", end=60)], 10: [msg("a", end=10), msg("b", begin=10, end=90)], 30: []})
    assert len(inc) == 1
    assert inc[0].begin == at(0)


def test_causes_differentes_meme_debut_restent_separees():
    inc = run({0: [msg("a", motif="panne de signalisation"), msg("b", motif="accident de personne")], 10: []})
    assert len(inc) == 2


def test_lignes_differentes_restent_separees():
    inc = run({0: [msg("a", "d1"), msg("a", "d1", line="D")], 10: []})
    assert sorted(i.line for i in inc) == ["B", "D"]


def test_information_ignoree():
    assert run({0: [msg(severity="INFORMATION")], 10: []}) == []


def test_fin_observee_quand_le_message_est_retire_avant_la_fin_prevue():
    i = run({0: [msg(end=60)], 20: []})[0]
    assert (i.end_kind, i.end, i.last_seen_active) == ("retrait", at(20), at(18))
    assert i.announced_end == at(60)


def test_fin_theorique_quand_l_echeance_passe():
    i = run({0: [msg(end=21)]}, until=40)[0]
    assert (i.end_kind, i.end) == ("theorique", at(21))


def test_trou_de_collecte_la_fin_est_marquee_inconnue():
    r = Reconstructor()
    r.feed(Snapshot(at(0), [msg(end=600)]))
    r.feed(Snapshot(at(60), []))
    i = r.finish()[0]
    assert i.end_kind == "trou"
    assert i.gaps == [(at(0), at(60))]


def test_releve_invalide_ne_termine_pas_l_incident():
    r = Reconstructor()
    r.feed(Snapshot(at(0), [msg()]))
    r.feed(Snapshot(at(2), None))
    r.feed(Snapshot(at(4), [msg()]))
    i = r.finish()[0]
    assert i.end_kind == "en_cours" and i.reopenings == 0 and i.gaps == []


def test_connaissance_a_chaque_instant_sans_fuite_du_futur():
    i = run({0: [msg("a", end=30)], 10: [msg("a", end=90)], 40: []})[0]
    assert i.state_at(at(-2)) is None
    assert i.state_at(at(8)).announced_end == at(30)
    assert i.state_at(at(12)).announced_end == at(90)


def test_message_planifie_marque_a_part():
    i = run({0: [msg(begin=600, end=900)], 10: []})[0]
    assert i.planned


def test_motif_normalise():
    a = motif_of("Motif : accident de personne en gare de Massy-Palaiseau.")
    b = motif_of("Motif: Accident de personne à Massy")
    assert a == b == "accident de personne"
    assert motif_of("Aucun motif ici") is None


def test_lecture_d_un_releve(tmp_path):
    p = tmp_path / "20261102100000_disruptions.optimized.json"
    p.write_text(json.dumps({
        "disruptions": [{"id": "a", "cause": "PERTURBATION", "severity": "PERTURBEE", "title": "t",
                         "message": "<p>Motif&nbsp;: panne.</p>",
                         "applicationPeriods": [{"begin": "20261102T095500", "end": "20261102T110000"}]}],
        "lines": [{"name": "B", "mode": "RapidTransit",
                   "impactedObjects": [{"type": "line", "disruptionIds": ["a"]}]}],
    }))
    s = read_snapshot(p)
    assert s.time == D(2026, 11, 2, 10, 0)
    assert [(m.line, m.id, m.begin.minute) for m in s.messages] == [("B", "a", 55)]
    assert motif_of(s.messages[0].text) == "panne"
    bad = tmp_path / "20261102100200_disruptions.optimized.json"
    bad.write_text("{")
    assert read_snapshot(bad).messages is None


RAW = Path(os.environ.get("RATPSTATUS_JSON", "/home/user/wincelau/ratpstatus/datas/json"))


@pytest.mark.skipif(not (RAW / "20261223").is_dir(), reason="relevés du 23/12 absents")
def test_cas_reel_du_23_decembre():
    r = Reconstructor()
    for p in sorted((RAW / "20261223").glob("*.json")):
        r.feed(read_snapshot(p))
    starting = [i for i in r.finish() if i.line == "B" and i.begin == D(2026, 12, 23, 5, 42, 31)]
    assert len(starting) == 1
    assert len(starting[0].message_ids) > 1


def test_cloture_declaree_par_un_message_dont_la_fin_est_deja_passee():
    # Vu le 21/11 sur le métro 6 : un dernier message arrive avec une fin révolue.
    i = run({0: [msg("a", "d1", end=600)], 12: [msg("b", "d1", begin=8, end=9)]}, until=20)[0]
    assert (i.end_kind, i.end) == ("cloturee", at(9))
    assert i.announced_end == at(600)


def test_cloture_declaree_par_revision_de_la_fin():
    i = run({0: [msg(end=600)], 10: [msg(end=7)]}, until=20)[0]
    assert (i.end_kind, i.end) == ("cloturee", at(7))


def test_cloture_declaree_apres_le_retrait():
    i = run({0: [msg("a", "d1", end=600)], 10: [], 14: [msg("b", "d1", begin=6, end=7)]}, until=20)[0]
    assert (i.end_kind, i.end) == ("cloturee", at(7))


def test_meme_cause_qui_chevauche_un_seul_incident():
    inc = run({0: [msg("a", "d1", end=60)], 10: [msg("a", "d1", end=60), msg("b", "d2", begin=9, end=90)], 30: []})
    assert len(inc) == 1


@pytest.mark.parametrize("ecart, nombre", [(14, 1), (20, 2)])
def test_meme_cause_peu_apres_la_fin(ecart, nombre):
    inc = run({0: [msg("a", "d1")], 10: [], 30: [msg("b", "d2", begin=10 + ecart, end=90)]}, until=40)
    assert len(inc) == nombre


def test_meme_debut_a_la_seconde_malgre_un_motif_reformule():
    a = msg("a", motif="panne électrique", begin=0.55)
    b = msg("b", motif="panne d'alimentation électrique", begin=0.55)
    assert len(run({0: [a, b], 10: []})) == 1


def test_motif_pris_dans_le_titre_pour_le_metro():
    assert motif_of("Le trafic est interrompu.", "Métro 6 : Bagage oublié dans un train - Trafic interrompu") == "bagage oublié"
    assert motif_of("Le trafic est perturbé.", "RER B : trafic perturbé") is None


def test_motif_identique_quelle_que_soit_l_apostrophe():
    assert motif_of("Motif : panne d’un train.") == motif_of("Motif : panne d'un train.") == "panne d'un train"


def test_etat_initial_conserve_ce_qui_etait_connu_au_premier_releve():
    i = run({0: [msg("a", end=30)], 10: [msg("a", end=90, motif="accident de personne")], 40: []})[0]
    assert i.history[0].announced_end == at(30)
    assert motif_of(i.history[0].text) == "panne d'un train"
