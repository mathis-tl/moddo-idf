"""Le service web, avec un agent remplacé : aucun appel à PRIM ni à l'IA."""
import json

import pytest

pytest.importorskip("fastapi")

from fastapi.testclient import TestClient

import cerveaux
import direct
import limites
import service


def client(answer=lambda q, step: ("Bonjour.", "ia", "modele-x"), per_minute=100, per_day=100, maximum=100):
    budget = limites.PlafondMemoire(maximum)
    app = service.create_app(answer, limites.Visiteurs(per_minute, per_day), budget)
    return TestClient(app), budget


def ask(c, question="Ça circule ?", **headers):
    return c.post("/api/question", json={"question": question}, headers=headers)


def used(budget):
    return sum(budget.counts.values())


def test_page_and_health():
    c, _ = client()
    assert "RER B" in c.get("/").text and c.get("/sante").json() == {"ok": True}


def test_answer_counts_against_the_daily_cap():
    c, budget = client()
    found = ask(c).json()
    assert found["reponse"] == "Bonjour." and found["modele"] == "modele-x" and used(budget) == 1


def test_routine_answers_are_free():
    c, budget = client(lambda q, step: ("Bonjour.", "routine", None))
    ask(c)
    assert used(budget) == 0


def test_same_question_is_answered_once():
    calls = []
    c, budget = client(lambda q, step: (calls.append(q) or "Bonjour.", "ia", "modele-x"))
    ask(c), ask(c, "  ça circule ? ")
    assert len(calls) == 1 and used(budget) == 1


def test_daily_cap_stops_the_ai():
    calls = []
    c, _ = client(lambda q, step: (calls.append(q) or "Bonjour.", "ia", "modele-x"), maximum=1)
    ask(c, "un")
    assert ask(c, "deux").status_code == 429 and calls == ["un"]


@pytest.mark.parametrize("limits", [{"per_minute": 2}, {"per_day": 2}])
def test_each_visitor_is_limited(limits):
    c, _ = client(**limits)
    assert [ask(c, str(i)).status_code for i in range(3)] == [200, 200, 429]


def test_forged_forwarded_header_does_not_reset_the_limit(monkeypatch):
    monkeypatch.setenv("K_SERVICE", "moddo")
    c, _ = client(per_minute=1)
    assert ask(c, "un", **{"x-forwarded-for": "1.1.1.1, 9.9.9.9"}).status_code == 200
    assert ask(c, "deux", **{"x-forwarded-for": "2.2.2.2, 9.9.9.9"}).status_code == 429


@pytest.mark.parametrize("question", ["", "   ", "a" * 301])
def test_empty_or_long_questions_never_reach_the_agent(question):
    c, budget = client(lambda q, step: pytest.fail("appelé"))
    assert ask(c, question).status_code == 422 and used(budget) == 0


def test_prim_down_is_said_and_costs_nothing():
    def answer(question, step):
        raise direct.PrimIndisponible("panne")

    c, budget = client(answer)
    reply = ask(c)
    assert reply.status_code == 503 and "ne répondent pas" in reply.json()["detail"] and used(budget) == 0


def test_model_error_hides_details_and_stays_counted():
    def answer(question, step):
        raise RuntimeError("secret interne")

    c, budget = client(answer)
    reply = ask(c)
    assert reply.status_code == 503 and "secret" not in reply.text and used(budget) == 1


def test_live_model_gives_up_quickly_and_caches_nothing(monkeypatch):
    monkeypatch.setenv("LLM_MODEL", "auto/coding:free")
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    model = cerveaux.live_from_env()
    assert model.cache is False and model.root_client.max_retries == 1 and model.root_client.timeout == 40
    assert model.openai_api_base == cerveaux.FREEAI


def test_stream_shows_the_steps_without_the_conversation_then_the_answer():
    def answer(question, step):
        step({"genre": "llm_debut"})
        step({"genre": "llm", "modele": "m", "entree": ["consigne secrète"], "tokens": {"total_tokens": 12}, "ms": 5})
        return "Bonjour.", "ia", "m"

    c, _ = client(answer)
    reply = c.post("/api/question/flux", json={"question": "Ça circule ?"})
    lines = [json.loads(line) for line in reply.text.splitlines()]
    assert [line["genre"] for line in lines] == ["llm_debut", "llm", "reponse"]
    assert lines[1]["tokens"] == 12 and "secrète" not in reply.text and lines[-1]["reponse"] == "Bonjour."


def test_stream_refuses_before_starting_and_reports_later_errors():
    def answer(question, step):
        raise direct.PrimIndisponible("panne")

    c, budget = client(answer, per_minute=1)
    first = c.post("/api/question/flux", json={"question": "un"})
    assert json.loads(first.text)["statut"] == 503 and used(budget) == 0
    assert c.post("/api/question/flux", json={"question": "deux"}).status_code == 429


@pytest.mark.parametrize("origin,allowed", [
    ("https://moddo-eight.vercel.app", True), ("https://moddo-git-une-branche-mathis7.vercel.app", True),
    ("https://moddo-eight.vercel.app.example.com", False), ("https://autre.vercel.app", False)])
def test_only_the_site_and_its_previews_may_call(origin, allowed):
    c, _ = client()
    reply = c.options("/api/question", headers={"origin": origin, "access-control-request-method": "POST",
                                                  "access-control-request-headers": "content-type"})
    assert (reply.headers.get("access-control-allow-origin") == origin) is allowed


def test_long_results_stay_readable_json():
    found = service.public({"genre": "outil", "resultat": {"incidents": [{"message": "x" * 900, "titre": "t"}],
                                                          "sens_interrompus": ["sud"]}})
    result = json.loads(found["resultat"])
    assert len(result["incidents"][0]["message"]) == 150 and result["sens_interrompus"] == ["sud"]
