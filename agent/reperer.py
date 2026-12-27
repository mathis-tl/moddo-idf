"""Repère, dans des traces, les suites d'appels d'outils que l'agent répète en répondant aux voyageurs.

python3 reperer.py                          lit sortie/traces.jsonl
python3 reperer.py chemin/traces.jsonl

Il compte et classe, c'est tout : il n'écrit aucun code. Les routines de routine.py sont écrites à la main."""
import json
import sys
from collections import defaultdict
from pathlib import Path

import correcteur
import ligne

HERE = Path(__file__).resolve().parent


def turns(records):
    """Une entrée par question à laquelle l'IA a répondu."""
    found = defaultdict(list)
    for record in records:
        found[record["tour"]].append(record)
    for rows in found.values():
        if rows[0]["declencheur"] != "question" or any(r.get("servie") for r in rows):
            continue                    # une réponse déjà donnée par une routine n'apprend rien sur l'IA
        calls = [r for r in rows if r.get("role") == "agent"]
        if calls:
            yield {"question": json.loads(calls[0]["entree"][0]["content"]).get("question", ""),
                   "outils": [r for r in rows if r["genre"] == "outil" and r["nom"] != "publier"],
                   "appels": len(calls), "tokens": sum((r["tokens"] or {}).get("total_tokens", 0) for r in calls)}


def arguments_in_question(turn):
    """Vrai si chaque argument donné aux outils est une gare nommée dans la question : un code peut alors
    les retrouver sans IA."""
    values = [v for tool in turn["outils"] for v in tool["arguments"].values() if v]
    named = correcteur.stations(turn["question"])
    return bool(values) and all(ligne.station(str(v)) in named for v in values)


def sequences(records):
    """Suites d'outils, de la plus répétée à la moins répétée."""
    groups = defaultdict(list)
    for turn in turns(records):
        name = " → ".join(f"{t['nom']}({', '.join(sorted(k for k, v in t['arguments'].items() if v))})"
                          for t in turn["outils"])
        groups[name or "aucun outil"].append(turn)
    found = [{"suite": f"{name} → publier" if name != "aucun outil" else "publier seul", "fois": len(items),
              "arguments_tires_de_la_question": sum(map(arguments_in_question, items)),
              "appels": sum(t["appels"] for t in items), "tokens": sum(t["tokens"] for t in items),
              "exemples": [t["question"] for t in items]} for name, items in groups.items()]
    return sorted(found, key=lambda s: -s["fois"])


def main(path=HERE / "sortie/traces.jsonl"):
    records = [json.loads(line) for line in Path(path).read_text(encoding="utf-8").splitlines()]
    for s in sequences(records):
        print(f"{s['fois']} fois : {s['suite']}  ({s['appels']} appels, {s['tokens']} tokens, arguments tirés de "
              f"la question : {s['arguments_tires_de_la_question']} sur {s['fois']})")
        for question in s["exemples"]:
            print("      ", question)


if __name__ == "__main__":
    main(*sys.argv[1:2])
