"""Rejoue plusieurs journées à la suite et montre les routines naître, s'activer ou être retirées.

python3 apprendre.py                                faux LLM, sans clé
LLM_MODEL=... python3 apprendre.py --appels 40      vrai modèle ; les réponses en cache sont gratuites

Chaque journée est un « run », joué deux fois avec le même modèle et les mêmes questions : sans habitudes, puis
avec celles apprises jusque-là. La différence des appels est ce que les routines ont évité. Le second passage
relit les réponses en cache du premier. Écrit sortie/habitudes.md et sortie/courbe.json."""
import argparse
import json

import agent
import correcteur
import evaluation
import graphe
import habitudes
import mesurer


def calls(records):
    return sum(r.get("role") == "agent" for r in records)


def play(days, brain, habits, turns=1):
    """Un « run » par journée, les routines s'accumulant d'un run à l'autre. Chaque run joue les mêmes questions
    avec le même modèle, sans routines puis avec. Renvoie (une ligne par run, réponses données sans IA)."""
    runs, served = [], []
    for _ in range(turns):
        for name, (number, day) in days.items():
            asked = evaluation.questions(day, number)
            by_key = {(q["heure"], q["question"]): q for q in asked}
            row = {"run": len(runs) + 1, "jour": name, "questions": len(asked)}
            for key, mode in (("sans", "non"), ("avec", "appris")):
                records = []
                feed = agent.run(day, brain, [dict(q) for q in asked], records, annonces=False, routine=mode,
                                 habits=habits if mode == "appris" else None)
                graded = [correcteur.grade(day, item, by_key[item["heure"], item["question"]]) for item in feed]
                row[f"appels_{key}"] = calls(records)
                row[f"justes_{key}"] = sum(not g["fautes"] for g in graded)
            served += [{**item, "jour": name} for item in feed if item["origine"] == "routine"]
            row["par_routine"] = sum(item["origine"] == "routine" for item in feed)
            row["routines_actives"] = sum(r["etat"] == "active" for r in habits.routines.values())
            runs.append(row)
    return runs, served


def table(runs):
    lines = ["| Run | Journée | Questions | Routines actives | Appels sans | Appels avec | Justes sans | Justes avec |",
             "|---|---|---|---|---|---|---|---|"]
    lines += [f"| {r['run']} | {r['jour']} | {r['questions']} | {r['routines_actives']} | {r['appels_sans']} | "
              f"{r['appels_avec']} | {r['justes_sans']} | {r['justes_avec']} |" for r in runs]
    total = {k: sum(r[k] for r in runs) for k in
             ("questions", "appels_sans", "appels_avec", "justes_sans", "justes_avec")}
    lines += [f"| Total | | {total['questions']} | | {total['appels_sans']} | {total['appels_avec']} | "
              f"{total['justes_sans']} | {total['justes_avec']} |"]
    return lines, total


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--jours", nargs="*", help="journées à jouer (par défaut : toutes)")
    parser.add_argument("--tours", type=int, default=1, help="nombre de passages sur ces journées")
    parser.add_argument("--appels", type=int, default=0, help="appels réels permis (0 : cache seulement)")
    args = parser.parse_args()
    args.tokens = 5000 * args.appels
    brain, habits = evaluation.brain_from_env(args), habitudes.Habitudes()
    days = mesurer.load()
    if args.jours:
        days = {name: days[name] for name in args.jours}
    runs, served = play(days, brain, habits, args.tours)
    model = graphe.model_name(brain)
    rows, total = table(runs)
    saved = total["appels_sans"] - total["appels_avec"]
    lines = [f"# Habitudes, {len(days)} journée(s) x {args.tours}, {model}", "",
             "Un run par journée. Les routines apprises restent d'un run à l'autre. « Justes » : réponses sans "
             "faute de fait vue par le correcteur.", ""] + rows
    lines += ["", f"Appels évités : **{saved} sur {total['appels_sans']}**. Réponses données sans IA : "
              f"{len(served)}.", "", "## Ce qui s'est passé", ""]
    lines += [f"- {e['instant'][:16]} « {habitudes.BRIQUES[e['routine']]['titre']} » {e['evenement']} : {e['detail']}"
              for e in habits.journal] or ["- rien"]
    lines += ["", "## Routines", "", habits.summary(), "", "## Essais qui n'étaient pas justes", ""]
    lines += [f"- « {t['question']} » : {t['verdict']} ({t['detail']})\n  - agent : {t['agent']}\n  - routine : "
              f"{t['routine']}" for r in habits.routines.values() for t in r["essais"] if t["verdict"] != "juste"] \
        or ["- aucun"]
    text = "\n".join(lines) + "\n"
    evaluation.SORTIE.mkdir(exist_ok=True)
    (evaluation.SORTIE / "habitudes.md").write_text(text, encoding="utf-8")
    (evaluation.SORTIE / "courbe.json").write_text(               # pour la courbe du site
        json.dumps({"modele": model, "runs": runs}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
