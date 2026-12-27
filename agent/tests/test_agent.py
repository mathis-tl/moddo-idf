import json
from datetime import datetime

import httpx
import pytest
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import AIMessage

import agent
import cerveaux
import graphe
import ligne
import outils
import tracage

DAY = outils.Day({"jour": "2026-11-18", "historique": [["voie", m] for m in range(10, 210, 10)], "incidents": [{
    "id": "I1", "debut": "2026-11-18 16:00:00", "fin": "2026-11-18 18:00:00", "type_fin": "retrait", "famille": "voie",
    "etats": [
        {"vu_a": "2026-11-18 16:05:00", "titre": "t", "fin_prevue": "2026-11-18 23:00:00",
         "texte": "Le trafic est interrompu entre Aulnay-sous-Bois et La Plaine Stade Fr. dans les 2 sens jusqu'à "
                  "17h15 et perturbé sur le reste de la ligne. Motif : panne de signalisation."},
        {"vu_a": "2026-11-18 17:00:00", "titre": "t", "fin_prevue": "2026-11-18 23:00:00",
         "texte": "Le trafic est perturbé sur l'ensemble de la ligne. Motif : panne de signalisation."}]}]})


def at(hour):
    return datetime.fromisoformat(f"2026-11-18 {hour}")


def test_nothing_from_the_future():
    assert outils.etat_trafic(DAY, at("16:00"))["incidents_en_cours"] == []
    early = outils.etat_trafic(DAY, at("16:30"))
    assert "interrompu" in early["incidents_en_cours"][0]["message"]
    assert "18:00" not in str(early)
    assert outils.etat_trafic(DAY, at("18:10"))["termines_depuis_moins_d_1h"][0]["termine_a"] == "18:00"


def test_journey_status():
    state = lambda a, b: outils.etat_trafic(DAY, at("16:30"), a, b)["trajet"]["etat"]
    assert state("Gare du Nord", "CDG") == "interrompu"
    assert state("Denfert", "Antony") == "perturbé"
    assert outils.etat_trafic(DAY, at("18:30"), "Denfert", "Antony")["trajet"]["etat"] == "rien de signalé"


def test_one_way_and_branches():
    text = "Le trafic est perturbé de Paris Gare du Nord vers Mitry - Claye."
    assert ligne.journey_status("Gare du Nord", "Mitry-Claye", [text]) == "perturbé"
    assert ligne.journey_status("Mitry-Claye", "Gare du Nord", [text]) == "rien de signalé"
    assert ligne.journey_status("Gare du Nord", "Robinson", [text]) == "rien de signalé"
    assert ligne.journey_status("Gare du Nord", "Robinson", ["Trafic ralenti."]) == "incertain"


def test_remaining_time_only_counts_longer_cases():
    result = outils.duree_habituelle(DAY, at("17:00"), "I1")
    assert result["cas_comparables"] == 14 and result["deja_ecoule_min"] == 60
    assert 0 < result["reste_min_bas"] <= result["reste_median"] <= result["reste_haut"]
    assert result["fin_habituelle_entre"] == [f"{17 + result[k] // 60:02d}:{result[k] % 60:02d}"
                                              for k in ("reste_min_bas", "reste_haut")]
    assert "erreur" in outils.duree_habituelle(DAY, at("18:30"), "I1")


def test_silent_when_past_cases_are_too_spread():
    spread = outils.Day({"jour": DAY.jour, "incidents": DAY.incidents,
                         "historique": [["voie", m] for m in range(10, 610, 20)]})
    result = outils.duree_habituelle(spread, at("17:00"), "I1")
    assert "pas d'estimation fiable" in result["erreur"] and "reste_median" not in result
    reply = agent.run(spread, cerveaux.Faux(), [{"heure": "16:30", "pseudo": "A", "question": "Quand ça reprend ?"}],
                      [])[1]["texte"]
    assert "je ne sais pas quand" in reply and "min" not in reply and "23:00" in reply


def test_silent_when_too_few_past_cases():
    few = outils.Day({"jour": DAY.jour, "incidents": DAY.incidents, "historique": [["voie", 90]] * 9})
    assert "trop peu" in outils.duree_habituelle(few, at("17:00"), "I1")["erreur"]


def test_run_answers_and_traces():
    records = []
    questions = [{"heure": "16:30", "pseudo": "A", "question": "Quand ça reprend ?"},
                 {"heure": "16:31", "pseudo": "B", "question": "Le portique marche ?"}]
    feed = agent.run(DAY, cerveaux.Faux(), questions, records)
    assert [f["type"] for f in feed] == ["annonce", "question", "question", "annonce", "annonce"]
    assert "sans garantie" in feed[1]["texte"] and "pas cette information" in feed[2]["texte"]
    assert [c["outil"] for c in feed[1]["consulte"]] == ["etat_trafic", "duree_habituelle"]
    assert {r["genre"] for r in records} == {"llm", "outil"}


def real_model(tmp_path, monkeypatch, replies):
    """Un vrai ChatOpenAI dont seul le réseau est remplacé."""
    sent = []

    def handler(request):
        sent.append(json.loads(request.content))
        message = replies[min(len(sent), len(replies)) - 1]
        return httpx.Response(200, json={"id": "x", "object": "chat.completion", "created": 0, "model": "m",
                                         "choices": [{"index": 0, "message": message, "finish_reason": "stop"}],
                                         "usage": {"prompt_tokens": 3, "completion_tokens": 4, "total_tokens": 7}})

    monkeypatch.setattr(cerveaux, "PAUSE", None)
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return cerveaux.llm("m", "https://example.test/v1", "k", cache=str(tmp_path / "c.json"),
                        http_client=client), sent


def publish(text):
    return {"role": "assistant", "content": None, "tool_calls": [{"id": "publi0001", "type": "function",
            "function": {"name": "publier", "arguments": json.dumps({"texte": text})}}]}


def one_turn(model, records):
    graph = graphe.build(DAY, cerveaux.ready(model), records.append)
    return agent.turn(graph, at("16:30"), {"type": "question", "question": "?"})


def test_real_model_sends_tools_and_reuses_cache(monkeypatch, tmp_path):
    model, sent = real_model(tmp_path, monkeypatch, [publish("bonjour")])
    records = []
    for _ in range(2):
        assert one_turn(model, records)[0] == "bonjour"
    assert len(sent) == 1 and model.cache.calls == 1 and model.cache.spent == 7
    assert [t["function"]["name"] for t in sent[0]["tools"]] == ["etat_trafic", "duree_habituelle", "publier"]
    assert sent[0]["parallel_tool_calls"] is False
    assert [r["tokens"]["total_tokens"] for r in records if r["genre"] == "llm"] == [7, 7]


def test_free_text_answer_is_asked_again(monkeypatch, tmp_path):
    model, sent = real_model(tmp_path, monkeypatch, [{"role": "assistant", "content": "salut"}, publish("propre")])
    assert one_turn(model, [])[0] == "propre"
    assert sent[1]["messages"][-1]["content"] == graphe.REMINDER


def test_call_cap_stops_before_the_network(monkeypatch, tmp_path):
    model, sent = real_model(tmp_path, monkeypatch, [publish("bonjour")])
    model.cache.max_calls = 0
    with pytest.raises(RuntimeError, match="Plafond"):
        one_turn(model, [])
    assert sent == []


def test_callbacks_see_every_model_call():
    seen = []

    class Spy(BaseCallbackHandler):
        def on_chat_model_start(self, serialized, messages, **kwargs):
            seen.append(kwargs["metadata"]["langfuse_session_id"])

    records = []
    agent.run(DAY, cerveaux.Faux(), [{"heure": "16:30", "pseudo": "A", "question": "?"}], records, callbacks=[Spy()])
    assert len(seen) == sum(r["genre"] == "llm" for r in records) and len(set(seen)) == 1


def test_abbreviated_station_names_are_read():
    text = "Le trafic est perturbé entre St-Rémy-lès-Chevreuse et Aérop. C De Gaulle 2 et entre Robinson et Aérop. C De Gaulle 2 dans les 2 sens."
    assert len(ligne.impacts(text)) == 2


def test_fake_brain_does_not_guess_about_equipment():
    question = [{"heure": "16:30", "pseudo": "C", "question": "L'ascenseur sera réparé quand ?"}]
    feed = agent.run(DAY, cerveaux.Faux(), question, [])
    assert "pas cette information" in feed[1]["texte"]


def test_traveller_is_separate_and_never_sees_the_cause():
    seen = []

    class Recorder:
        name = "t"

        def invoke(self, messages, config=None):
            seen.append(messages)
            return AIMessage("ça bloque ??", usage_metadata={"input_tokens": 3, "output_tokens": 4, "total_tokens": 7})

    scenario = [{"heure": "16:30", "pseudo": "A", "gare": "Aulnay", "vers": "Gare du Nord", "envie": "savoir"}]
    records = []
    feed = agent.run(DAY, cerveaux.Faux(), scenario, records, traveller=Recorder())
    messages = seen[0]
    assert "aucun train" in messages[1][1] and "signalisation" not in str(messages)
    assert feed[1]["question"] == "ça bloque ??"
    assert [r["role"] for r in records if r["tour"] == 2 and r["genre"] == "llm"][0] == "voyageur"
    assert feed[1]["tokens"] == 0     # les tokens du voyageur ne comptent pas pour l'agent


def test_identical_replay_with_tools_costs_nothing(monkeypatch, tmp_path):
    look = {"role": "assistant", "content": None, "tool_calls": [{"id": "etat_0001", "type": "function",
            "function": {"name": "etat_trafic", "arguments": "{}"}}]}
    model, sent = real_model(tmp_path, monkeypatch, [look, publish("vu")])
    for _ in range(3):
        assert one_turn(model, [])[0] == "vu"
    assert len(sent) == 2


def test_langfuse_is_off_unless_asked_and_keys_can_stay_outside():
    assert tracage.settings({}) is None
    behind_proxy = tracage.settings({"LANGFUSE": "1"})
    assert behind_proxy["base_url"] == "https://cloud.langfuse.com" and "proxy" in behind_proxy["secret_key"]
    assert tracage.settings({"LANGFUSE_PUBLIC_KEY": "a", "LANGFUSE_SECRET_KEY": "b"})["secret_key"] == "b"


class Looping(cerveaux.Faux):
    """Un modèle qui rappelle le même outil sans jamais publier."""

    def answer(self, question, results):
        return cerveaux.call("etat_trafic", depart="Gare inconnue")


def test_a_raw_tool_result_is_never_published():
    records = []
    questions = [{"heure": "16:30", "pseudo": "A", "question": "Des infos sur le prochain train ?"}]
    item = agent.run(DAY, Looping(), questions, records, annonces=False, routine="non")[0]
    assert item["texte"] == graphe.FAILED
    assert sum(r.get("role") == "agent" for r in records) == graphe.MAX_STEPS
