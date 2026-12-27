"""Méthode simple sur le jeu trié.  Usage : python3 evaluer.py <dossier avec fiables.csv et ecartes.csv>"""
import csv
import random
import sys
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from statistics import median

from baseline import Row, bias, evaluate, predictions
from causes import group_of

CUT = date(2026, 7, 1)


def load(path):
    with open(path, encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle, delimiter=";"))


def rows(source, cause):
    return [Row(date.fromisoformat(r["debut"][:10]), r["ligne"], cause(r), float(r["duree_min"])) for r in source]


def raw(r):
    return r["motif_initial"]


def family(r):
    return group_of(r["motif_initial"], r["titre_initial"])


def main(folder):
    kept = load(Path(folder, "fiables.csv"))
    announced = [r for r in load(Path(folder, "ecartes.csv")) if r["raison"] == "fin seulement annoncée"]
    scopes = (("réseau", lambda r: True), ("RER B", lambda r: r["ligne"] == "B" and r["mode"] == "RapidTransit"))
    for scope, keep in scopes:
        print(f"=== {scope}")
        for label, cause in (("libellés bruts", raw), ("familles", family)):
            history = rows(kept, cause)
            tests = [t for t in rows([r for r in kept if keep(r)], cause) if t.day >= CUT]
            print(f"{label:15s} {evaluate(history, tests, CUT)} biais {bias(history, tests, CUT)}")
        history, wider = rows(kept, family), rows(kept + announced, family)
        tests = [t for t in rows([r for r in kept if keep(r)], family) if t.day >= CUT]
        print(f"avec annoncées  {evaluate(wider, tests, CUT)} biais {bias(wider, tests, CUT)}")
        pairs = list(zip(predictions(history, tests, CUT), predictions(wider, tests, CUT)))
        print("prédiction médiane : triées", median(a[1] for a, _ in pairs), "; avec annoncées",
              median(b[1] for _, b in pairs), "; écart médian par incident", median(b[1] - a[1] for a, b in pairs))
        random.seed(0)                       # intervalle à 95 % sur le gain d'erreur, par rééchantillonnage
        gains = [abs(a[2] - a[1]) - abs(b[2] - b[1]) for a, b in pairs]
        means = sorted(sum(random.choices(gains, k=len(gains))) / len(gains) for _ in range(2000))
        print(f"écart moyen d'erreur triées - avec annoncées : {sum(gains) / len(gains):.1f} "
              f"[{means[50]:.1f} ; {means[1949]:.1f}]")
        gap = []
        for r in kept:
            if keep(r) and r["fin_prevue_initiale"]:
                gap.append((datetime.fromisoformat(r["fin"]) - datetime.fromisoformat(r["fin_prevue_initiale"]))
                           .total_seconds() / 60)
        print(f"fin observée - première fin annoncée : médiane {median(gap):.0f} min ; finit avant "
              f"{100 * sum(g < -2 for g in gap) / len(gap):.0f} %, après {100 * sum(g > 2 for g in gap) / len(gap):.0f} %")
    print("=== familles (réseau, puis RER B : triées / annoncées seules)")
    total = Counter(family(r) for r in kept)
    for name, n in total.most_common():
        b = [float(r["duree_min"]) for r in kept if r["ligne"] == "B" and family(r) == name]
        a = [float(r["duree_min"]) for r in announced if r["ligne"] == "B" and family(r) == name]
        print(f"{name} | {n} | B {len(b)} {median(b) if b else '-'} | {len(a)} {median(a) if a else '-'}")


if __name__ == "__main__":
    main(sys.argv[1])
