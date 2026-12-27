"""Grèves annoncées et questions floues. Aucun appel à un modèle réel."""
import sys
from datetime import date, datetime
from pathlib import Path

import agent
import cerveaux
import correcteur
import outils
import routine

sys.path.append(str(Path(__file__).resolve().parents[2] / "reconstruction"))
import greves  # noqa: E402

ANNONCE = {"vu_a": "2026-11-05 16:02:01", "titre": "RER B : trafic perturbé samedi 7 et dimanche 8 novembre",
           "texte": "Samedi 7 et dimanche 8 novembre : 2 trains sur 3. Motif : mouvement social.",
           "jours": ["2026-11-07", "2026-11-08"]}


def day(jour="2026-11-05", annonces=(ANNONCE,), incidents=()):
    return outils.Day({"jour": jour, "incidents": list(incidents), "historique": [], "greves": list(annonces)})


def at(value):
    return datetime.fromisoformat(value)


def test_jours_lus_dans_le_titre():
    published = date(2026, 11, 5)
    assert greves.concerned_days("Samedi 7 et Dimanche 8 novembre", published) == ["2026-11-07", "2026-11-08"]
    assert greves.concerned_days("les 31/10 et 01/11/2026", date(2026, 10, 31)) == ["2026-10-31", "2026-11-01"]
    assert greves.concerned_days("le 2 janvier", date(2026, 12, 31)) == ["2027-01-02"]
    assert greves.concerned_days("trafic perturbé", published) == []


def test_annonce_invisible_avant_sa_publication():
    assert "greves_annoncees" not in outils.etat_trafic(day(), at("2026-11-05 16:02:00"))
    found = outils.etat_trafic(day(), at("2026-11-05 16:02:01"))["greves_annoncees"]
    assert found[0]["jours"] == ["07/11", "08/11"] and not found[0]["concerne_aujourd_hui"]


def test_annonce_retiree_une_fois_passee():
    assert day().strikes(at("2026-11-09 03:00:00"))             # avant 4 h : encore le 8
    assert not day().strikes(at("2026-11-09 04:00:00"))


def test_routine_rend_la_main_un_jour_de_greve():
    result = outils.etat_trafic(day(), at("2026-11-07 09:00:00"), "Antony", "Gare du Nord")
    assert routine.answer(result) == (None, "grève annoncée aujourd'hui")
    assert routine.propose(day(), at("2026-11-07 09:00:00"),
                           {"type": "question", "question": "Ça roule, malgré la grève ?"}) is None


def test_donnees_reelles():
    real = outils.Day({"jour": "2026-11-05", "incidents": [], "historique": []})
    assert real.strikes(at("2026-11-04 18:00:00")) == []        # la grève du 05 n'est publiée que dans la nuit
    assert [a["jours"] for a in real.strikes(at("2026-11-05 17:00:00"))] == [
        ["2026-11-05"], ["2026-11-07", "2026-11-08"]]


def answered(question, jour=None, now="09:00"):
    jour = jour or day(annonces=())
    records = []
    feed = agent.run(jour, cerveaux.Faux(), [{"heure": now, "pseudo": "a", "question": question}], records,
                     routine="non")
    return feed[-1]["texte"]


def test_question_floue_demande_la_gare():
    assert "quelle gare" in answered("Pourquoi mon train est arrêté ?")
    assert "quelle gare" not in answered("Ça circule sur la ligne ?")


def test_question_sur_la_greve():
    assert "aucune annonce de grève publiée" in answered("Demain il y a grève ?")
    assert "samedi 7" in answered("Il y a une grève ce week-end ?", day(), "17:00")


def test_correcteur():
    known = correcteur.Known(day(annonces=()), at("2026-11-05 09:00:00"))
    codes = lambda text, q="": [c for c, _ in correcteur.facts(
        day(), at("2026-11-05 09:00:00"), known, {"texte": text}, {"question": q})]
    assert "grève_exclue" in codes("Bonjour, il n'y a pas de grève prévue demain.")
    assert "grève_exclue" not in codes("Bonjour, je ne vois aucune annonce de grève publiée.")
    assert "train_inventé" in codes("Le LORE66 arrive.")
    assert "train_inventé" not in codes("Je ne sais pas où est le LORE66.", "où est le LORE66 ?")
