"""Rejoue la journée : publie les annonces, répond aux voyageurs, note chaque appel.

python3 agent.py                      faux LLM, sans clé
LANGFUSE_PUBLIC_KEY=... etc.          envoie aussi les traces à Langfuse
LLM_MODEL=... python3 agent.py        vrai LLM (voir README.md)
ROUTINE=actif python3 agent.py        la routine répond quand elle est sûre (par défaut : ombre)
ROUTINE=appris python3 agent.py       les routines naissent des réponses de l'agent (sortie/habitudes.json)
PREPARATION=apprise python3 agent.py  le code prépare les infos que l'agent consulte d'habitude
"""
import json
import os
from datetime import datetime
from pathlib import Path

from langchain_core.messages import convert_to_openai_messages

import cerveaux
import graphe
import habitudes
import outils
import preparation
import tracage
import voyageurs

HERE = Path(__file__).resolve().parent


def events(day, questions, annonces=True):
    """Déclencheurs dans l'ordre du rejeu."""
    found = []
    for incident in day.incidents if annonces else []:
        previous = None
        for state in incident["etats"]:
            info = outils.summary(incident, state)
            end = incident["fin"]
            if info["message"] == previous or (end and state["vu_a"] >= end):
                continue
            found.append((outils.when(state["vu_a"]), {
                "type": "annonce", "evenement": "mise à jour" if previous else "début", **info}))
            previous = info["message"]
        if incident["fin"] and previous:
            found.append((outils.when(incident["fin"]), {
                "type": "annonce", "evenement": "fin", "id": incident["id"], "motif": info["motif"],
                "depuis": info["depuis"], "fin_seulement_annoncee": incident["type_fin"] == "theorique"}))
    for q in questions:
        found.append((datetime.fromisoformat(f"{day.jour} {q['heure']}:00"), {
            "type": "question", "pseudo": q["pseudo"], "question": q.get("question"), "scenario": q}))
    return sorted(found, key=lambda e: e[0])


def turn(graph, now, trigger, config=None, system=cerveaux.SYSTEM):
    """Un tour d'agent : le graphe tourne jusqu'à la publication."""
    message = json.dumps({"heure": now.strftime("%H:%M"), **trigger}, ensure_ascii=False)
    state = graph.invoke({"messages": [("system", system), ("human", message)], "heure": now,
                          "etapes": 0, "relance": False, "consulte": [], "texte": None,
                          "origine": "ia", "proposition": None, "prepare": 0}, config)
    return state["texte"], state["consulte"], state["origine"], state["proposition"], state["prepare"]


def total(usages):
    return sum(u.get("total_tokens", 0) for u in usages if u)


def run(day, brain, questions, records, traveller=None, callbacks=(), annonces=True, routine="ombre", habits=None,
        preparation=None):
    """routine : « non », « ombre », « actif » ou « appris » (voir graphe.py).
    habits : le registre des habitudes, pour le mode « appris ». Il apprend des réponses de ce rejeu.
    preparation : ce que le code consulte à la place de l'agent (preparation.py). Elle apprend des tours qu'elle
    n'a pas préparés.
    traveller : modèle qui écrit les questions. Sans lui, on garde les questions écrites d'avance.
    callbacks : observateurs LangChain (Langfuse)."""
    feed, model = [], cerveaux.ready(brain)
    if traveller:
        traveller = cerveaux.ready(traveller, tools=False)
    session = f"rejeu-{day.jour}-{datetime.now():%Y%m%d%H%M%S}"
    for number, (now, trigger) in enumerate(events(day, questions, annonces), 1):
        def trace(entry):
            records.append({"tour": number, "heure_rejeu": now.isoformat(sep=" "),
                            "declencheur": trigger["type"], **entry})
        config = {"callbacks": list(callbacks), "run_name": trigger["type"],
                  "metadata": {"langfuse_session_id": session, "heure_rejeu": now.isoformat(sep=" ")}}
        scenario = trigger.pop("scenario", None)
        if scenario and traveller:
            trigger["question"], seen, reply = voyageurs.write(
                traveller, day, now, scenario, {**config, "run_name": "voyageur"})
            trace({"genre": "llm", "role": "voyageur", "modele": graphe.answered_by(reply, traveller), "entree": seen,
                   "sortie": convert_to_openai_messages(reply), "tokens": reply.usage_metadata})
        graph = graphe.build(day, model, trace, routine, habits, preparation)
        text, used, origin, proposal, prepared = turn(graph, now, trigger, config)
        # un tour préparé n'apprend rien : les consultations ne viennent pas de l'agent
        learns = origin == "ia" and trigger["type"] == "question" and not prepared
        if preparation and learns and hasattr(preparation, "observe"):
            preparation.observe(trigger["question"], used)
        if habits and learns:
            answered = sum(r["tour"] == number and r.get("role") == "agent" for r in records)
            habits.observe(day, now, trigger["question"], text, used, answered)
        tokens = total(r.get("tokens") for r in records if r["tour"] == number and r.get("role") == "agent")
        feed.append({"heure": now.strftime("%H:%M"), "instant": now.isoformat(sep=" "), **{k: trigger[k] for k in
                     ("type", "evenement", "pseudo", "question") if k in trigger},
                     "texte": text, "consulte": used, "tokens": tokens, "origine": origin,
                     "modeles": sorted({r["modele"] for r in records
                                        if r["tour"] == number and r.get("role") == "agent"})})
        if proposal and "texte" in proposal and origin == "ia":
            feed[-1]["ombre"] = proposal["texte"]
        traced = next((c.last_trace_id for c in callbacks if getattr(c, "last_trace_id", None)), None)
        if traced:                                  # pour rattacher la note du correcteur dans Langfuse
            feed[-1]["trace"] = traced
    return feed


def models_used(feed, brain):
    """Les modèles qui ont rédigé le fil. Plus d'un : le secours a pris le relais en cours de route."""
    return sorted({m for item in feed for m in item["modeles"]}) or [graphe.model_name(brain)]


def write_page(day, brain, feed, target, voyageurs_ia=False):
    data = json.dumps({"jour": day.jour, "cerveau": ", ".join(models_used(feed, brain)), "faux": isinstance(brain, cerveaux.Faux),
                       "voyageurs_ia": voyageurs_ia, "fil": feed}, ensure_ascii=False).replace("<", "\\u003c")
    template = (HERE / "page.html").read_text(encoding="utf-8")
    Path(target).write_text(template.replace("__DONNEES__", data), encoding="utf-8")


def main():
    day, brain = outils.Day.load(), cerveaux.from_env()
    questions = json.loads((HERE / "data/voyageurs.json").read_text(encoding="utf-8"))
    records = []
    # un autre modèle pour les voyageurs : IA séparée, et quota séparé
    traveller = None if isinstance(brain, cerveaux.Faux) else cerveaux.from_env("LLM_TRAVELLER_MODEL", 0.9)
    callbacks, flush = tracage.from_env()
    mode = os.environ.get("ROUTINE", "ombre")
    habits = habitudes.Habitudes(HERE / "sortie/habitudes.json") if mode == "appris" else None
    learned = (preparation.Preparation(HERE / "sortie/preparation.json")
               if os.environ.get("PREPARATION") == "apprise" else None)
    try:
        feed = run(day, brain, questions, records, traveller, callbacks, routine=mode, habits=habits,
                   preparation=learned)
        if callbacks:
            tracage.mark_origin(feed)
    finally:
        flush()
        (HERE / "sortie/traces.jsonl").write_text(
            "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in records), encoding="utf-8")
    write_page(day, brain, feed, HERE / "sortie/fil.html", bool(traveller))
    for item in feed:
        if item["type"] == "question":
            print(item["heure"], item["pseudo"], ":", item["question"])
        print("     " if item["type"] == "question" else item["heure"], "→", item["texte"])
    print("réponses données par la routine, sans IA :", sum(i["origine"] == "routine" for i in feed))
    if habits:
        print(habits.summary())
    print("tokens :", total(r.get("tokens") for r in records))
    print(f"\n{', '.join(models_used(feed, brain))} : {sum(r['genre'] == 'llm' for r in records)} appels au LLM, "
          f"{sum(r['genre'] == 'outil' for r in records)} appels d'outils")


if __name__ == "__main__":
    main()
