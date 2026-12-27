"""Usage : python3 run_period.py <ratpstatus/datas/json> <dossier de sortie>

Reconstruit toute la période collectée, une ligne par incident. Les colonnes `*_initial(e)`
donnent ce qui était connu au premier relevé, sans rien du futur.
"""
import csv
import sys
from pathlib import Path

from reconstruction import Reconstructor, motif_of, read_snapshot

FIELDS = ["mode", "ligne", "debut", "fin", "type_de_fin", "duree_min", "planifie", "debut_collecte", "trous",
          "premier_releve", "motif_initial", "gravite_initiale", "fin_prevue_initiale", "titre_initial",
          "motif", "bloquant", "reprises", "messages"]


def main(raw, out):
    reconstructor = Reconstructor()
    first_snapshot = None
    read = bad = 0
    for day in sorted(Path(raw).iterdir()):
        for path in sorted(day.glob("*.json*")):
            snapshot = read_snapshot(path)
            read += 1
            bad += snapshot.messages is None
            if first_snapshot is None and snapshot.messages is not None:
                first_snapshot = snapshot.time
            reconstructor.feed(snapshot)
        if day.name.endswith("01"):
            print(day.name, len(reconstructor.incidents), flush=True)
    incidents = reconstructor.finish()
    Path(out).mkdir(parents=True, exist_ok=True)
    with open(Path(out, "incidents.csv"), "w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, delimiter=";")
        writer.writerow(FIELDS)
        for i in incidents:
            start = i.history[0] if i.history else None      # absent : vu seulement déjà terminé
            duration = i.duration_minutes
            writer.writerow([
                i.mode, i.line, i.begin, i.end or "", i.end_kind,
                "" if duration is None else round(duration, 2), int(i.planned),
                int(i.first_seen == first_snapshot), "|".join(f"{a}>{b}" for a, b in i.gaps), i.first_seen,
                (motif_of(start.text, start.title) if start else i.motif) or "",
                start.severity if start else "", start.announced_end if start else i.announced_end,
                start.title if start else i.title, i.motif or "", int(i.blocking), i.reopenings,
                "|".join(i.message_ids)])
    print(f"{read} relevés ({bad} illisibles), {len(incidents)} incidents")


if __name__ == "__main__":
    main(*sys.argv[1:3])
