"""Extrait une journée du RER B et l'historique des durées antérieures à cette journée.

Usage : python3 preparer.py 2026-11-18            (journée de la démo, data/journee.json)
        python3 preparer.py 2026-11-09 data/jours/2026-11-09.json   (journée d'évaluation)
La chronologie fournie ne couvre que novembre 2026.
"""
import csv
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
RECON = HERE.parent / "reconstruction"
sys.path.append(str(RECON))
from causes import group_of  # noqa: E402


def day_incidents(day):
    with open(RECON / "sortie/incidents.csv", encoding="utf-8", newline="") as handle:
        ends = {r["debut"]: r for r in csv.DictReader(handle, delimiter=";") if r["ligne"] == "B"}
    found = []
    with open(RECON / "sortie/chronologie.jsonl", encoding="utf-8") as handle:
        for line in handle:
            item = json.loads(line)
            if item["ligne"] != "B" or not item["debut"].startswith(day):
                continue
            row = ends[item["debut"]]
            if row["planifie"] == "1":
                continue
            found.append({"id": f"I{len(found) + 1}", "debut": item["debut"], "fin": row["fin"],
                          "type_fin": row["type_de_fin"], "famille": group_of(row["motif"], row["titre"]),
                          "etats": item["etats"]})
    return found


def history(day):
    """Durées observées avant le jour rejoué : rien de postérieur."""
    with open(RECON / "periode/fiables.csv", encoding="utf-8", newline="") as handle:
        return [[group_of(r["motif_initial"], r["titre_initial"]), round(float(r["duree_min"]))]
                for r in csv.DictReader(handle, delimiter=";")
                if r["ligne"] == "B" and r["debut"][:10] < day]


def main(day, target=HERE / "data/journee.json"):
    data = {"jour": day, "incidents": day_incidents(day), "historique": history(day)}
    Path(target).parent.mkdir(exist_ok=True)
    Path(target).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(data["incidents"]), "incidents,", len(data["historique"]), "durées passées")


if __name__ == "__main__":
    main(*sys.argv[1:3])
