"""Mesure la routine : ce qu'elle évite, et les erreurs qu'elle fait.

python3 mesurer.py                                  routine seule, toutes les journées, sans IA
LLM_MODEL=... python3 mesurer.py --ombre 2026-11-18  la compare aussi aux réponses de l'agent

La comparaison n'appelle pas le modèle par défaut : elle relit les réponses déjà dans sortie/cache_eval.json.
Résultat affiché et écrit dans sortie/routine.md."""
import argparse
from datetime import datetime

import agent
import cerveaux
import correcteur
import evaluation
import graphe
import outils
import routine

HERE = evaluation.HERE


def load():
    files = sorted((HERE / "data/jours").glob("*.json"))
    return {f.stem: (n, outils.Day.load(f)) for n, f in enumerate(files)}


def alone(days):
    """La routine sur les questions fixes de chaque journée, notée par le correcteur."""
    rows = []
    for name, (number, day) in days.items():
        for q in evaluation.questions(day, number):
            now = datetime.fromisoformat(f"{name} {q['heure']}:00")
            proposal = routine.propose(day, now, {"type": "question", "question": q["question"]})
            row = {"jour": name, "heure": q["heure"], "genre": q["genre"], "question": q["question"],
                   "proposition": proposal}
            if proposal and "texte" in proposal:
                item = {"heure": q["heure"], "type": "question", "question": q["question"], "texte": proposal["texte"]}
                row["note"] = correcteur.grade(day, item, q)
            rows.append(row)
    return rows


def shadow(day, number, brain):
    """Rejoue une journée avec la routine en ombre : une ligne par question qu'elle aurait prise."""
    records = []
    asked = evaluation.questions(day, number)
    scenarios = {(q["heure"], q["question"]): q for q in asked}
    feed = agent.run(day, brain, [dict(q) for q in asked], records, routine="ombre")
    rows = []
    for turn, item in enumerate(feed, 1):
        if "ombre" not in item:
            continue
        scenario = scenarios[item["heure"], item["question"]]
        calls = [r for r in records if r["tour"] == turn and r.get("role") == "agent"]
        rows.append({"jour": day.jour, "heure": item["heure"], "question": item["question"],
                     "agent": correcteur.grade(day, item, scenario),
                     "routine": correcteur.grade(day, {**item, "texte": item["ombre"]}, scenario),
                     "appels": len(calls), "tokens": item["tokens"]})
    total = sum(r.get("role") == "agent" for r in records)
    return rows, sum(i["type"] == "question" for i in feed), total, agent.total(
        r.get("tokens") for r in records if r.get("role") == "agent")


def wrong(graded):
    return "; ".join(why for _, why in graded["fautes"]) or "aucune faute vue"


def report(rows, shadows):
    answered = [r for r in rows if "note" in r]
    refused = [r for r in rows if r["proposition"] and "refus" in r["proposition"]]
    lines = ["# Routine « ça circule ? »", "", "## Seule, sur les questions fixes", "",
             f"- {len(rows)} questions sur {len({r['jour'] for r in rows})} journées.",
             f"- La routine en prend {len(answered) + len(refused)} : elle répond à {len(answered)}, "
             f"et rend la main sur {len(refused)} à cause des données.",
             f"- Réponses avec une faute vue par le correcteur : **{sum(bool(r['note']['fautes']) for r in answered)} "
             f"sur {len(answered)}**.",
             f"- Questions d'un autre genre prises à tort : {sum(r['genre'] not in ('trajet', 'gare') for r in answered + refused)}.",
             ""]
    lines += [f"- refus, {r['jour']} {r['heure']} « {r['question']} » : {r['proposition']['refus']}" for r in refused]
    lines += [f"- faute, {r['jour']} {r['heure']} « {r['question']} » : {wrong(r['note'])}"
              for r in answered if r["note"]["fautes"]]
    for model, day, (cases, questions, calls, tokens) in shadows:
        saved, spared = sum(c["appels"] for c in cases), sum(c["tokens"] for c in cases)
        lines += ["", f"## En ombre à côté de {model}, journée du {day}", "",
                  f"- Questions que la routine aurait prises : {len(cases)} sur {questions}.",
                  f"- Appels au modèle évités : **{saved} sur {calls}** ; tokens : **{spared} sur {tokens}** "
                  "(annonces comprises dans le total).",
                  f"- Réponses avec une faute : routine {sum(bool(c['routine']['fautes']) for c in cases)}, "
                  f"agent {sum(bool(c['agent']['fautes']) for c in cases)}, sur {len(cases)}.", ""]
        for c in cases:
            lines += [f"### {c['heure']} « {c['question']} »",
                      f"- Agent ({wrong(c['agent'])}) : {c['agent']['texte']}",
                      f"- Routine ({wrong(c['routine'])}) : {c['routine']['texte']}", ""]
    lines += ["", "Limite : le correcteur lit les portions touchées avec le même code que la routine (ligne.py). "
              "Une erreur de lecture d'un message leur échappe à tous les deux."]
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--ombre", nargs="*", default=[], help="journées à comparer avec l'agent")
    parser.add_argument("--appels", type=int, default=0, help="appels réels permis (0 : cache seulement)")
    args = parser.parse_args()
    args.tokens = 5000 * args.appels
    days, shadows = load(), []
    if args.ombre:
        brain = evaluation.brain_from_env(args)
        for name in args.ombre:
            number, day = days[name]
            shadows.append((graphe.model_name(brain), name, shadow(day, number, brain)))
    text = report(alone(days), shadows)
    evaluation.SORTIE.mkdir(exist_ok=True)
    (evaluation.SORTIE / "routine.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
