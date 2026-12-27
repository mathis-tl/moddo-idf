"""La préparation apprise, mesurée : appels, tokens et justesse.

python3 mesurer_preparation.py apprendre --messages a.json [b.json ...] --observations obs.json
python3 mesurer_preparation.py mesurer --messages test.json --variante sans|routines|apprise|regle|apprise_seule

« apprendre » fait répondre l'agent seul (sans routine ni préparation) à des messages et note ce qu'il a
consulté. « mesurer » rejoue d'autres messages ; rien ne s'y apprend. Messages : liste de {"texte": ...},
avec « jour » et « heure » facultatifs. Sans --observations, « apprise » lit data/preparation.json."""
import argparse
import json
import time
from pathlib import Path

import agent
import cerveaux
import correcteur
import evaluation
import mesurer
import mesurer_nouveaux
import preparation
from quota import CacheAvecPlafond

HERE = evaluation.HERE
APPRIS = HERE / "data/preparation.json"


def dated(messages, days):
    """Les messages sans date sont répartis sur les journées, à 13 h."""
    names = list(days)
    return [{**m, "jour": m.get("jour") or names[n % len(names)], "heure": m.get("heure") or "13:00"}
            for n, m in enumerate(messages)]


def answer(day, brain, m, **options):
    """Un message : la réponse, ce qu'elle a coûté et les fautes vues. Réessaie les erreurs passagères."""
    for attempt in range(6):
        records = []
        try:
            item = agent.run(day, brain, [{"heure": m["heure"], "pseudo": "V", "question": m["texte"]}],
                             records, annonces=False, **options)[0]
            break
        except RuntimeError:            # plafond d'appels
            raise
        except Exception as error:      # Free AI renvoie parfois un 400 ou coupe
            if attempt == 5:
                raise
            print(f"nouvel essai : {type(error).__name__} {error}"[:200], flush=True)
            time.sleep(20)
    calls = [r for r in records if r.get("role") == "agent"]
    return item, {"texte": item["texte"], "origine": item["origine"], "appels": len(calls),
                  "tokens": sum((r.get("tokens") or {}).get("total_tokens", 0) for r in calls),
                  "consulte": [r["nom"] for r in records if r["genre"] == "outil" and r["nom"] != "publier"],
                  "fautes": correcteur.grade(day, item, {**mesurer_nouveaux.scenario(m),
                                                         "question": m["texte"]})["fautes"]}


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("action", choices=("apprendre", "mesurer"))
    parser.add_argument("--messages", nargs="+", required=True)
    parser.add_argument("--observations", help="ce que l'agent a consulté sur les messages d'apprentissage")
    parser.add_argument("--variante", default="apprise",
                        choices=("sans", "routines", "apprise", "regle", "apprise_seule"))
    parser.add_argument("--sortie", default="preparation", help="nom du fichier écrit dans sortie/")
    parser.add_argument("--appels", type=int, default=0, help="appels réels permis (0 : cache seulement)")
    parser.add_argument("--cache", help="autre fichier de cache que sortie/cache_eval.json")
    args = parser.parse_args()
    args.tokens = 8000 * args.appels
    days = mesurer.load()
    brain = evaluation.brain_from_env(args)
    if args.cache and not isinstance(brain, cerveaux.Faux):
        brain.cache = CacheAvecPlafond(args.cache, args.appels, args.tokens)
    messages = [m for path in args.messages for m in json.loads(Path(path).read_text(encoding="utf-8"))]
    messages = dated(messages, days)
    evaluation.SORTIE.mkdir(exist_ok=True)
    target = evaluation.SORTIE / f"{args.sortie}.json"
    rows = []

    if args.action == "apprendre":
        for m in messages:
            _, row = answer(days[m["jour"]][1], brain, m, routine="non")
            rows.append({"texte": m["texte"], "consulte": row["consulte"], "appels": row["appels"]})
            Path(args.observations or target).write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            print(len(rows), "/", len(messages), row["appels"], row["consulte"], flush=True)
        return

    options = {"routine": "non"}
    if args.variante in ("routines", "apprise", "regle"):
        options = {"routine": "appris", "habits": mesurer_nouveaux.learned(brain)}
    if args.variante in ("apprise", "apprise_seule"):
        learned = preparation.Preparation(None if args.observations else APPRIS, controle=0)
        if args.observations:
            for seen in json.loads(Path(args.observations).read_text(encoding="utf-8")):
                learned.observe(seen["texte"], [{"outil": name} for name in seen["consulte"]])
        learned.observe = lambda *unused: None
        options["preparation"] = learned
    elif args.variante == "regle":
        options["preparation"] = preparation.Regle()
    for m in messages:
        _, row = answer(days[m["jour"]][1], brain, m, **options)
        rows.append({**m, **row, "texte": m["texte"], "reponse": row["texte"]})
        target.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
        print(len(rows), "/", len(messages), row["appels"], row["origine"], flush=True)
    print(f"{args.variante} : {sum(r['appels'] for r in rows)} appels, {sum(r['tokens'] for r in rows)} tokens, "
          f"{sum(not r['fautes'] for r in rows)}/{len(rows)} sans faute vue")


if __name__ == "__main__":
    main()
