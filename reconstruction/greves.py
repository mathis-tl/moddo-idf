"""Relève les annonces de grève du RER B dans les relevés bruts, avec l'heure à laquelle chacune a été vue.

Usage : python3 greves.py <ratpstatus/datas/json> <premier jour AAAAMMJJ> <dernier jour> <sortie.json>

Les jours concernés sont lus dans le titre et le début du message ; une annonce sans date lisible est signalée
et écartée."""
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

from reconstruction import read_snapshot

GREVE = re.compile(r"mouvement social|gr[eè]ve|préavis", re.IGNORECASE)
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre",
        "novembre", "décembre"]
NOMME = re.compile(r"\b(?:(\d{1,2})(?:er)?\s+et\s+(?:[a-zé]+\s+)?)?(\d{1,2})(?:er)?\s+(" + "|".join(MOIS) + r")\b",
                   re.IGNORECASE)
CHIFFRE = re.compile(r"\b(\d{1,2})\s?/(\d{2})\b")


def concerned_days(text, published):
    found = [(int(d), int(m)) for d, m in CHIFFRE.findall(text)]
    for first, second, month in NOMME.findall(text):
        found += [(int(d), MOIS.index(month.lower()) + 1) for d in (first, second) if d]
    days = set()
    for day, month in found:
        try:
            value = date(published.year, month, day)
        except ValueError:
            continue
        if value < published - timedelta(days=180):       # annoncée en décembre pour janvier
            value = value.replace(year=value.year + 1)
        days.add(value.isoformat())
    return sorted(days)


def shorten(text):
    """Le message sans les conseils génériques, mais avec son motif."""
    body = text.split(" Pour préparer")[0].split(" Pour plus")[0].strip()
    motif = re.search(r"Motif\s*:.*$", text)
    return f"{body} {motif.group()}" if motif and motif.group() not in body else body


def announcements(snapshots):
    """snapshots : dans l'ordre. Une annonce par (titre, texte), datée de sa première apparition."""
    seen = {}
    for snapshot in snapshots:
        for m in snapshot.messages or []:
            if m.line == "B" and GREVE.search(f"{m.title} {m.text}") and (m.title, m.text) not in seen:
                seen[(m.title, m.text)] = {"vu_a": str(snapshot.time), "titre": m.title,
                                           "texte": shorten(m.text),
                                           "jours": concerned_days(f"{m.title} {m.text[:120]}", snapshot.time.date())}
    return list(seen.values())


def main(raw, first, last, target):
    day, end = (datetime.strptime(v, "%Y%m%d").date() for v in (first, last))
    paths = []
    while day <= end:
        paths += sorted(Path(raw, f"{day:%Y%m%d}").glob("*.json*"))
        day += timedelta(days=1)
    found = announcements(read_snapshot(p) for p in paths)
    for item in found:
        if not item["jours"]:
            print("sans date lisible, écartée :", item["titre"])
    data = {"releves_du": first, "releves_au": last, "annonces": [a for a in found if a["jours"]]}
    Path(target).write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(len(paths), "relevés,", len(data["annonces"]), "annonces")


if __name__ == "__main__":
    main(*sys.argv[1:5])
