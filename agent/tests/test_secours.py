"""Le secours quand le quota du modèle principal est épuisé. Réseau simulé : aucun appel réel."""
import json

import httpx

import agent
import cerveaux
from test_agent import DAY, one_turn, publish


def model(tmp_path, name, status, seen, bodies=None):
    """Un faux serveur par modèle : 200 avec une publication, ou 429 (quota)."""
    def handler(request):
        seen.append(name)
        if bodies is not None:
            bodies.append(json.loads(request.content))
        if status == 429:
            return httpx.Response(429, headers={"retry-after-ms": "1"}, json={"error": {"message": "quota"}})
        return httpx.Response(200, json={"id": "x", "object": "chat.completion", "created": 0, "model": name,
                                         "choices": [{"index": 0, "message": publish(f"de {name}"),
                                                      "finish_reason": "stop"}],
                                         "usage": {"prompt_tokens": 3, "completion_tokens": 4, "total_tokens": 7}})

    return cerveaux.llm(name, "https://example.test/v1", "k", cache=str(tmp_path / f"{name}.json"),
                        rate_limiter=None, http_client=httpx.Client(transport=httpx.MockTransport(handler)))


def pair(tmp_path, status):
    seen = []
    main = model(tmp_path, "principal", status, seen)
    main._secours = model(tmp_path, "secours", 200, seen)
    return main, seen


def test_backup_is_not_called_while_the_quota_lasts(tmp_path):
    main, seen = pair(tmp_path, 200)
    assert one_turn(main, [])[0] == "de principal"
    assert seen == ["principal"]


def test_backup_takes_over_and_is_recorded(tmp_path):
    main, seen = pair(tmp_path, 429)
    records = []
    assert one_turn(main, records)[0] == "de secours"
    assert [r["modele"] for r in records if r["genre"] == "llm"] == ["secours"]
    assert seen.count("secours") == 1
    # le principal n'est plus rappelé, même pour une autre question
    before = seen.count("principal")
    feed = agent.run(DAY, main, [{"heure": "16:30", "pseudo": "A", "question": "?"}], [], annonces=False)
    assert seen.count("principal") == before
    assert feed[0]["modeles"] == ["secours"]
    assert agent.models_used(feed, main) == ["secours"]


def test_backup_answers_never_enter_the_main_cache(tmp_path):
    main, _ = pair(tmp_path, 429)
    one_turn(main, [])
    assert not (tmp_path / "principal.json").exists() and (tmp_path / "secours.json").exists()
    # quota revenu : le principal répond lui-même, il ne relit pas la réponse du secours
    again, seen = pair(tmp_path, 200)
    assert one_turn(again, [])[0] == "de principal"
    assert seen == ["principal"]


def test_cached_answer_keeps_the_name_of_its_model(tmp_path):
    main, _ = pair(tmp_path, 429)
    one_turn(main, [])
    records = []
    again, seen = pair(tmp_path, 429)
    one_turn(again, records)
    assert [r["modele"] for r in records if r["genre"] == "llm"] == ["secours"]
    assert "secours" not in seen


def test_backup_is_only_for_groq_and_never_for_measures(monkeypatch):
    for variable in ("LLM_BASE_URL", "SECOURS", "LLM_TRAVELLER_MODEL"):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setenv("LLM_MODEL", "m")
    assert cerveaux.from_env()._secours.model_name == "auto/coding:free"
    assert cerveaux.from_env(secours=False)._secours is None
    monkeypatch.setenv("SECOURS", "0")
    assert cerveaux.from_env()._secours is None
    monkeypatch.delenv("SECOURS")
    monkeypatch.setenv("LLM_BASE_URL", "https://example.test/v1")
    assert cerveaux.from_env()._secours is None


def test_adding_a_backup_keeps_the_old_cache(tmp_path):
    main, _ = pair(tmp_path, 200)
    alone = model(tmp_path, "principal", 200, [])
    assert main._get_llm_string() == alone._get_llm_string()
    assert '"ChatOpenAI"' in alone._get_llm_string() and "ModeleAvecSecours" not in alone._get_llm_string()


def test_backup_request_has_no_parallel_setting(tmp_path):
    main_bodies, backup_bodies = [], []
    main = model(tmp_path, "principal", 429, [], main_bodies)
    main._secours = model(tmp_path, "secours", 200, [], backup_bodies)
    main._secours.openai_api_base = cerveaux.FREEAI      # l'adresse décide du réglage, pas le rôle
    one_turn(main, [])
    assert main_bodies[0]["parallel_tool_calls"] is False
    assert "parallel_tool_calls" not in backup_bodies[0] and backup_bodies[0]["tool_choice"] == "auto"


def test_publication_written_before_the_results_is_refused(tmp_path):
    look = {"id": "etat_0001", "type": "function", "function": {"name": "etat_trafic", "arguments": "{}"}}
    both = {"role": "assistant", "content": None,
            "tool_calls": [look, *publish("trop tôt")["tool_calls"]]}
    replies = [both, publish("après lecture")]

    def handler(request):
        return httpx.Response(200, json={"id": "x", "object": "chat.completion", "created": 0, "model": "m",
                                         "choices": [{"index": 0, "message": replies.pop(0),
                                                      "finish_reason": "stop"}]})

    brain = cerveaux.llm("m", "https://example.test/v1", "k", cache=str(tmp_path / "c.json"), rate_limiter=None,
                         http_client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert one_turn(brain, [])[0] == "après lecture"
