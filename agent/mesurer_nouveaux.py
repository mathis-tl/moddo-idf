"""Les routines apprises, face à des messages que le système n'a jamais vus.

python3 mesurer_nouveaux.py generer                 écrit des messages avec l'IA voyageur (LLM_TRAVELLER_MODEL)
python3 mesurer_nouveaux.py mesurer --appels 400    avec et sans routines, sur ces messages
python3 mesurer_nouveaux.py mesurer --messages chemin.json   sur d'autres messages (liste de {"texte": ...})

Les routines sont d'abord apprises sur les questions fixes de six journées, puis figées : pendant la mesure,
rien ne s'apprend ni ne se retire. Une question sur cinq qu'une routine sait traiter repart quand même à l'IA."""
import argparse
import json
import random
from datetime import datetime, timedelta

import agent
import cerveaux
import correcteur
import evaluation
import graphe
import habitudes
import ligne
import mesurer
import voyageurs
from quota import CacheAvecPlafond

HERE = evaluation.HERE
MESSAGES = HERE / "data/questions/nouveaux_gpt-oss-20b.json"
APPRISES_SUR = ["2026-11-03", "2026-11-09", "2026-11-18", "2026-11-20", "2026-11-23", "2026-11-26"]
# (genre, ce que veut le voyageur). Un message de chaque par journée, trois fois « ça circule ? », comme
# c'est la demande la plus fréquente.
ENVIES = [("etat", "savoir si ça circule sur ton trajet, en citant d'où tu pars et où tu vas"),
          ("etat", "savoir si les trains passent à ta gare"),
          ("etat", "savoir si ça circule"),
          ("pourquoi", "savoir pourquoi c'est bloqué ou en retard"),
          ("quand", "savoir quand ça redevient normal"),
          ("justificatif", "obtenir un justificatif de retard"),
          ("équipement", "signaler un ascenseur, un escalator ou un portique en panne"),
          ("autre", "autre chose : prochain train, bus de remplacement, ticket, remboursement ou coup de gueule")]


def moment(day, rng):
    """Une heure de la journée, le plus souvent pendant un incident."""
    if day.incidents and rng.random() < 0.7:
        incident = rng.choice(day.incidents)
        start = datetime.fromisoformat(incident["etats"][0]["vu_a"])
        length = max((datetime.fromisoformat(incident["fin"]) - start).total_seconds(), 600)
        found = start + timedelta(seconds=rng.uniform(300, length + 900))
        if found.date().isoformat() == day.jour and found.hour >= 4:
            return found.strftime("%H:%M")
    return f"{rng.randint(6, 22):02d}:{rng.randint(0, 59):02d}"


def generate(days):
    """Les messages. L'IA voyageur ne voit ni les outils ni les données de l'agent."""
    rng = random.Random(1)
    traveller = cerveaux.from_env("LLM_TRAVELLER_MODEL", 0.9, secours=False)
    if isinstance(traveller, cerveaux.Faux):
        raise SystemExit("donne un modèle dans LLM_TRAVELLER_MODEL")
    stations = sorted(ligne.NEIGHBOURS)
    found = json.loads(MESSAGES.read_text(encoding="utf-8")) if MESSAGES.exists() else []
    done = len(found)
    plan = []
    for name, (_, day) in days.items():
        for genre, envie in ENVIES:
            start, end = rng.sample(stations, 2)
            plan.append({"jour": name, "heure": moment(day, rng), "genre": genre, "gare": start, "vers": end,
                         "envie": envie, "pseudo": f"N{len(plan) + 1}"})
    for q in plan[done:]:
        now = datetime.fromisoformat(f"{q['jour']} {q['heure']}:00")
        text, _, _ = voyageurs.write(traveller, days[q["jour"]][1], now, q)
        found.append({**q, "texte": text})
        MESSAGES.write_text(json.dumps(found, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def scenario(m):
    """Ce que le correcteur vérifie dépend des gares vraiment citées dans le message."""
    named, genre = correcteur.stations(m["texte"]), m.get("genre", "libre")
    start, end = ligne.station(m.get("gare")), ligne.station(m.get("vers"))
    if genre == "etat":
        if {start, end} <= named:
            return {"genre": "trajet", "gare": start, "vers": end}
        if len(named) == 1:
            return {"genre": "gare", "gare": next(iter(named))}
        return {"genre": "libre"}
    return {"genre": genre}


def learned(brain):
    """Le registre tel qu'il est après un passage sur les questions fixes, puis figé."""
    habits, days = habitudes.Habitudes(), mesurer.load()
    for name in APPRISES_SUR:
        number, day = days[name]
        agent.run(day, brain, evaluation.questions(day, number), [], annonces=False, routine="appris", habits=habits)
    habits.observe = lambda *args: None
    return habits


def compare(days, brain, habits, messages):
    """Une ligne par message : la réponse sans routines, et avec."""
    rows = []
    for m in messages:
        _, day = days[m["jour"]]
        asked = [{"heure": m["heure"], "pseudo": "V", "question": m["texte"]}]
        row = {**m, "reconnu": habitudes.question_type(m["texte"])}
        for key, mode in (("sans", "non"), ("avec", "appris")):
            records = []
            item = agent.run(day, brain, [dict(q) for q in asked], records, annonces=False, routine=mode,
                             habits=habits if mode == "appris" else None)[0]
            row[key] = {"texte": item["texte"], "origine": item["origine"],
                        "appels": sum(r.get("role") == "agent" for r in records),
                        "fautes": correcteur.grade(day, item, {**scenario(m), "question": m["texte"]})["fautes"]}
        rows.append(row)
    return rows


def report(rows, model):
    served = [r for r in rows if r["avec"]["origine"] == "routine"]
    known = [r for r in rows if r["reconnu"]]
    lines = [f"# Messages jamais vus, {model}", "",
             f"- Messages : {len(rows)}. Type reconnu : {len(known)}. Répondus par une routine : {len(served)}.",
             f"- Dont « je n'ai pas l'horaire » (un appel évité, sans vraiment aider) : "
             f"{sum(habitudes.DEMO in r['avec']['texte'] for r in served)}.",
             f"- Appels au modèle : {sum(r['sans']['appels'] for r in rows)} sans routines, "
             f"{sum(r['avec']['appels'] for r in rows)} avec.",
             f"- Réponses sans faute vue par le correcteur : {sum(not r['sans']['fautes'] for r in rows)} sans, "
             f"{sum(not r['avec']['fautes'] for r in rows)} avec.", "",
             "## Réponses données par une routine (à relire : le correcteur ne voit pas les contresens)", ""]
    for r in served:
        lines += [f"- {r['jour']} {r['heure']} « {r['texte']} »",
                  f"  - routine : {r['avec']['texte']}" + "".join(f" [faute : {w}]" for _, w in r["avec"]["fautes"]),
                  f"  - IA : {r['sans']['texte']}" + "".join(f" [faute : {w}]" for _, w in r["sans"]["fautes"])]
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("action", choices=("generer", "mesurer"))
    parser.add_argument("--messages", default=MESSAGES)
    parser.add_argument("--jours", nargs="*", help="ne mesurer que ces journées")
    parser.add_argument("--sortie", default="nouveaux", help="nom des fichiers écrits dans sortie/")
    parser.add_argument("--appels", type=int, default=0, help="appels réels permis (0 : cache seulement)")
    parser.add_argument("--cache", help="autre fichier de cache que sortie/cache_eval.json")
    args = parser.parse_args()
    days = mesurer.load()
    if args.action == "generer":
        return generate(days)
    args.tokens = 5000 * args.appels
    brain = evaluation.brain_from_env(args)
    if args.cache:                              # un fichier par mesure lancée en parallèle
        brain.cache = CacheAvecPlafond(args.cache, args.appels, args.tokens)
    habits = learned(brain)
    messages = json.loads(open(args.messages, encoding="utf-8").read())
    for n, m in enumerate(messages):            # des messages sans date : répartis sur les journées, à 13 h
        m.setdefault("jour", list(days)[n % len(days)]) if "heure" in m else m.update(
            jour=list(days)[n % len(days)], heure="13:00")
    if args.jours:
        messages = [m for m in messages if m["jour"] in args.jours]
    print(habits.summary(), flush=True)
    rows = compare(days, brain, habits, messages)
    evaluation.SORTIE.mkdir(exist_ok=True)
    (evaluation.SORTIE / f"{args.sortie}.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    text = report(rows, graphe.model_name(brain))
    (evaluation.SORTIE / f"{args.sortie}.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
