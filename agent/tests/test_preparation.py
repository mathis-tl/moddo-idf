import agent
import habitudes
import preparation
from test_agent import DAY
from test_routine import Counting

QUESTIONS = [("16:30", "Pourquoi c'est bloqué ?"), ("16:32", "Pourquoi le train est arrêté ?"),
             ("16:34", "Pourquoi il n'y a pas de train ?"), ("16:36", "Pourquoi on est bloqué ?")]


def send(prep, messages, **options):
    brain, records = Counting(seen=[]), []
    questions = [{"heure": h, "pseudo": "A", "question": q} for h, q in messages]
    feed = agent.run(DAY, brain, questions, records, annonces=False, routine="non", preparation=prep, **options)
    return feed, len(brain.seen), records


def test_the_agent_consults_less_once_it_has_been_seen_doing_it(tmp_path):
    prep = preparation.Preparation(tmp_path / "p.json", controle=0)
    feed, calls, _ = send(prep, QUESTIONS[:3])
    assert calls == 6                                     # rien d'appris : consulter puis publier
    again = preparation.Preparation(tmp_path / "p.json", controle=0)
    feed, calls, records = send(again, QUESTIONS[3:])
    assert calls == 1 and [u for u in feed[0]["consulte"]][0]["outil"] == "etat_trafic"
    assert [r["nom"] for r in records if r.get("par") == "preparation"] == ["etat_trafic"]
    # un tour préparé n'apprend rien : sinon la préparation se confirmerait elle-même
    assert again.profils["tous"]["messages"] == 3


def test_nothing_is_stored_but_counts(tmp_path):
    send(preparation.Preparation(tmp_path / "p.json"), QUESTIONS[:2])
    assert "bloqué" not in (tmp_path / "p.json").read_text(encoding="utf-8")


def test_a_tool_the_agent_rarely_uses_is_not_prepared():
    prep = preparation.Preparation(controle=0)
    for _ in range(4):
        prep.observe("Un ascenseur est en panne", [])
    assert prep.plan("Un ascenseur est en panne") == []


def test_one_message_in_five_is_left_to_the_agent():
    prep = preparation.Preparation()
    for _ in range(3):
        prep.observe("Pourquoi c'est bloqué ?", [{"outil": "etat_trafic"}])
    plans = [prep.plan("Pourquoi c'est bloqué ?") for _ in range(10)]
    assert sum(not p for p in plans) == 2


def test_duration_is_prepared_with_the_incident_read_first():
    from test_agent import at
    done = preparation.run(DAY, at("16:30"), "Ça reprend quand ?", ["etat_trafic", "duree_habituelle"])
    names = [name for name, _, _ in done]
    assert names[0] == "etat_trafic" and set(names[1:]) <= {"duree_habituelle"}
    for _, args, result in done[1:]:
        assert args["incident"] in [i["id"] for i in done[0][2]["incidents_en_cours"]]


def test_prepared_turns_do_not_feed_the_routines():
    prep = preparation.Preparation(controle=0)
    for _ in range(3):
        prep.observe(QUESTIONS[0][1], [{"outil": "etat_trafic"}])
    habits = habitudes.Habitudes()
    send(prep, QUESTIONS, habits=habits)
    assert habits.routines == {}
