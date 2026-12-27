"""Usage : python3 run_month.py <ratpstatus/datas/json> <AAAA-MM> <dossier de sortie>"""
import csv
import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

from reconstruction import Reconstructor, read_snapshot

FIELDS = ["mode", "ligne", "debut", "fin", "type_de_fin", "fin_prevue", "duree_min", "planifie", "bloquant",
          "motif", "premier_releve", "messages", "disruption_ids", "reprises", "trous", "titre"]


def main(raw, month, out):
    first = datetime.strptime(month, "%Y-%m")
    next_month = (first + timedelta(days=32)).replace(day=1)
    reconstructor = Reconstructor()
    read = bad = 0
    day = first - timedelta(days=1)          # veille et lendemain : incidents à cheval
    while day <= next_month:
        for path in sorted(Path(raw, f"{day:%Y%m%d}").glob("*.json*")):
            snapshot = read_snapshot(path)
            read += 1
            bad += snapshot.messages is None
            reconstructor.feed(snapshot)
        day += timedelta(days=1)
    incidents = [i for i in reconstructor.finish()
                 if first + timedelta(hours=4) <= i.begin < next_month + timedelta(hours=3)]
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    with open(out / "incidents.csv", "w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle, delimiter=";")
        writer.writerow(FIELDS)
        for i in incidents:
            duration = i.duration_minutes
            writer.writerow([i.mode, i.line, i.begin, i.end or "", i.end_kind, i.announced_end,
                             "" if duration is None else round(duration, 2), int(i.planned), int(i.blocking),
                             i.motif or "", i.first_seen, "|".join(i.message_ids),
                             "|".join(sorted(i.disruption_ids)), i.reopenings,
                             "|".join(f"{a}>{b}" for a, b in i.gaps), i.title])
    with open(out / "chronologie.jsonl", "w", encoding="utf-8") as handle:
        for i in incidents:
            handle.write(json.dumps({"ligne": i.line, "debut": str(i.begin), "etats": [
                {"vu_a": str(s.time), "message": s.message_id, "gravite": s.severity, "titre": s.title,
                 "texte": s.text, "fin_prevue": str(s.announced_end)} for s in i.history]},
                ensure_ascii=False) + "\n")
    print(f"{read} relevés ({bad} illisibles), {len(incidents)} incidents")


if __name__ == "__main__":
    main(*sys.argv[1:4])
