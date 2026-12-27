"""Trie les incidents reconstruits : fiables d'un côté, écartés (avec la raison) de l'autre.

Usage : python3 dataset.py <incidents.csv> <dossier de sortie> [csv publié]
"""
import csv
import sys
from datetime import datetime
from pathlib import Path

from compare import Ours, group, line_key, read_csv, verdict


def exclusion(row):
    """Raison d'écarter un incident pour l'entraînement, ou None s'il est fiable."""
    if row["type_de_fin"] == "en_cours":
        return "encore en cours"
    if row["type_de_fin"] == "trou" or row["trous"]:
        return "trou de collecte"
    if row["debut_collecte"] == "1":
        return "déjà en cours au début de la collecte"
    if row["planifie"] == "1":
        return "planifié (grève, annonce à l'avance)"
    if row["type_de_fin"] == "theorique":
        return "fin seulement annoncée"
    if float(row["duree_min"]) < 2:
        return "moins de 2 minutes"
    if float(row["duree_min"]) > 1440:
        return "plus de 24 heures"
    if row.get("comparaison_csv") == "désaccord":
        return "désaccord avec le CSV"
    return None


def split(rows):
    kept, dropped = [], []
    for row in rows:
        reason = exclusion(row)
        if reason:
            dropped.append({**row, "raison": reason})
        else:
            kept.append(row)
    return kept, dropped


def annotate(rows, published):
    """Ajoute à chaque incident son verdict face au CSV publié."""
    mine = [Ours(line_key(r["ligne"]), set(r["messages"].split("|")), datetime.fromisoformat(r["debut"]),
                 datetime.fromisoformat(r["fin"]) if r["fin"] else None, r["planifie"] == "1",
                 r["type_de_fin"], r["motif"]) for r in rows]
    row_of = {id(o): r for o, r in zip(mine, rows)}
    for ours, theirs in group(mine, read_csv([published])):
        for o in ours:
            row_of[id(o)]["comparaison_csv"] = verdict(ours, theirs)


def main(source, out, published=None):
    with open(source, encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle, delimiter=";"))
    if published:
        annotate(rows, published)
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for name, part in zip(("fiables.csv", "ecartes.csv"), split(rows)):
        with open(out / name, "w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(part[0]) if part else list(rows[0]), delimiter=";")
            writer.writeheader()
            writer.writerows(part)
        print(name, len(part))


if __name__ == "__main__":
    main(*sys.argv[1:4])
