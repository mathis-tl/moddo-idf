"""Tire d'un GTFS d'Île-de-France Mobilités les départs théoriques du RER B d'une journée.

python3 extraire_horaires.py gtfs.zip 2026-11-18      écrit data/horaires/2026-11-18.json

Prendre la version publiée juste avant la journée : les anciennes sont gardées par transport.data.gouv.fr
(jeu 668, resources_history_csv). Licence Mobilités, source Île-de-France Mobilités."""
import csv
import io
import json
import sys
import zipfile
from datetime import date

import horaires
import ligne

NORD_DE_LA_GARE_DU_NORD = set(ligne.CDG + ligne.MITRY + ["La Plaine Stade de France", "La Courneuve-Aubervilliers",
                                                          "Le Bourget", "Drancy", "Le Blanc-Mesnil"])


def rows(archive, name):
    with archive.open(name) as file:
        yield from csv.DictReader(io.TextIOWrapper(file, "utf-8-sig"))


def position(station):
    """Croît du sud vers le nord."""
    distance = len(ligne.path(station, "Gare du Nord"))
    return distance if station in NORD_DE_LA_GARE_DU_NORD else -distance


def services(archive, day):
    """Les services qui circulent ce jour-là (calendar puis ses exceptions)."""
    stamp, weekday = day.strftime("%Y%m%d"), day.strftime("%A").lower()
    found = {r["service_id"] for r in rows(archive, "calendar.txt")
             if r["start_date"] <= stamp <= r["end_date"] and r[weekday] == "1"}
    for r in rows(archive, "calendar_dates.txt"):
        if r["date"] == stamp:
            (found.add if r["exception_type"] == "1" else found.discard)(r["service_id"])
    return found


def extract(path, day):
    with zipfile.ZipFile(path) as archive:
        routes = {r["route_id"] for r in rows(archive, "routes.txt")
                  if r["route_short_name"] == "B" and r["route_type"] == "2"}
        running = services(archive, day)
        trips = {r["trip_id"]: [] for r in rows(archive, "trips.txt")
                 if r["route_id"] in routes and r["service_id"] in running}
        for r in rows(archive, "stop_times.txt"):
            if r["trip_id"] in trips:
                trips[r["trip_id"]].append((int(r["stop_sequence"]), r["stop_id"], r["departure_time"][:5],
                                            r.get("pickup_type") == "1"))
        wanted = {stop for stops in trips.values() for _, stop, _, _ in stops}
        names = {r["stop_id"]: r["stop_name"] for r in rows(archive, "stops.txt") if r["stop_id"] in wanted}
    unknown = sorted({n for n in names.values() if not ligne.station(n)})
    departs = {}
    for stops in trips.values():
        stops = [(ligne.station(names[stop]), hour.zfill(5), closed) for _, stop, hour, closed in sorted(stops)]
        stops = [s for s in stops if s[0]]
        if len(stops) < 2:
            continue
        first, last = stops[0][0], stops[-1][0]
        side = "nord" if position(last) > position(first) else "sud"
        for station, hour, closed in stops[:-1]:
            if not closed:
                departs.setdefault(station, {}).setdefault(side, set()).add((hour, last))
    return {s: {side: sorted(found) for side, found in sides.items()} for s, sides in departs.items()}, unknown


def main(path, day):
    departs, unknown = extract(path, date.fromisoformat(day))
    if not departs:
        raise SystemExit(f"aucun départ du RER B le {day} dans ce fichier")
    horaires.DOSSIER.mkdir(exist_ok=True)
    text = json.dumps({"source": "Île-de-France Mobilités, GTFS théorique, Licence Mobilités", "departs": departs},
                      ensure_ascii=False, separators=(",", ":"))
    (horaires.DOSSIER / f"{day}.json").write_text(text + "\n", encoding="utf-8")
    print(f"{day} : {len(departs)} gares, {sum(len(x) for s in departs.values() for x in s.values())} départs, "
          f"noms non reconnus : {unknown}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
