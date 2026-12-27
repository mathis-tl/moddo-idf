"""Compare les incidents reconstruits avec un CSV d'incidents au format RATPstatus."""
import csv
import sys
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta

TOLERANCE = timedelta(minutes=2)


@dataclass
class Ours:
    line: str
    message_ids: set
    begin: datetime
    end: datetime | None
    planned: bool
    end_kind: str
    motif: str


@dataclass
class CsvIncident:
    day: str
    line: str
    message_ids: set
    begin: datetime
    end: datetime


def line_key(name):
    return name.replace("Métro ", "").replace("Ligne ", "").strip().upper()


def _when(value):
    return datetime.strptime(value, "%Y-%m-%d %H:%M:%S")


def read_csv(paths, days=None):
    """Incidents hors travaux, un par (journée, ligne, id incident)."""
    csv.field_size_limit(10_000_000)
    found = {}
    for path in paths:
        with open(path, encoding="utf-8", newline="") as handle:
            rows = csv.reader(handle, delimiter=";", quotechar='"', escapechar="\\", doublequote=False)
            next(rows, None)
            for row in rows:
                if len(row) != 20 or row[0] == "date journee" or (days and row[0] not in days):
                    continue
                key = (row[0], line_key(row[2]), row[18])
                entry = found.setdefault(key, [CsvIncident(row[0], key[1], set(), _when(row[3]), _when(row[4])), False])
                entry[0].message_ids.add(row[19])
                entry[1] = entry[1] or row[14] in ("pb", "bq")
    return [incident for incident, disrupted in found.values() if disrupted]


def group(ours, theirs):
    """Composantes liées par au moins un message commun sur la même ligne."""
    items = [("o", o) for o in ours] + [("t", t) for t in theirs]
    parent = list(range(len(items)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    owner = {}
    for i, (_, item) in enumerate(items):
        for message_id in item.message_ids:
            key = (line_key(item.line), message_id)
            if key in owner:
                parent[root(i)] = root(owner[key])
            else:
                owner[key] = i
    groups = {}
    for i, (side, item) in enumerate(items):
        groups.setdefault(root(i), ([], []))[0 if side == "o" else 1].append(item)
    return list(groups.values())


def reasons(ours, theirs):
    """Pourquoi un groupe diffère. Liste vide : même incident, mêmes bornes."""
    found = []
    begin = min(o.begin for o in ours)
    end = None if any(o.end is None for o in ours) else max(o.end for o in ours)
    their_begin = min(t.begin for t in theirs)
    their_end = max(t.end for t in theirs)
    if len({t.day for t in theirs}) > 1:
        found.append("coupé entre deux journées de service")
    if len(theirs) > len({t.day for t in theirs}):
        found.append("le CSV en fait plusieurs incidents")
    if len(ours) > 1:
        found.append("le CSV en fusionne plusieurs")
    if their_begin - begin > TOLERANCE:
        found.append("début plus tard dans le CSV")
    elif begin - their_begin > TOLERANCE:
        found.append("début plus tôt dans le CSV")
    if end is None:
        found.append("encore en cours chez nous")
    elif their_end - end > TOLERANCE:
        found.append("fin plus tard dans le CSV")
    elif end - their_end > TOLERANCE:
        found.append("fin plus tôt dans le CSV")
    return found


def verdict(ours, theirs):
    """accord | désaccord | non comparable, pour un groupe lié par ses messages.

    Les découpes connues du CSV (journée de service, ouverture, fermeture) ne sont pas des désaccords.
    """
    if len(ours) != 1 or not theirs or ours[0].end is None:
        return "non comparable"
    begin, end = ours[0].begin, ours[0].end
    their_begin = min(t.begin for t in theirs)
    their_end = max(t.end for t in theirs)
    opening = their_begin > begin and 3 <= their_begin.hour <= 5
    closing = their_end < end and their_end.hour < 4
    if (abs(their_begin - begin) > TOLERANCE and not opening) or (abs(their_end - end) > TOLERANCE and not closing):
        return "désaccord"
    return "accord"


def load_ours(path):
    with open(path, encoding="utf-8", newline="") as handle:
        return [Ours(line_key(r["ligne"]), set(r["messages"].split("|")), datetime.fromisoformat(r["debut"]),
                     datetime.fromisoformat(r["fin"]) if r["fin"] else None, r["planifie"] == "1",
                     r["type_de_fin"], r["motif"]) for r in csv.DictReader(handle, delimiter=";")]


def main(ours_path, *csv_paths):
    ours = load_ours(ours_path)
    theirs = read_csv(csv_paths)
    groups = group(ours, theirs)
    exact = [(o, t) for o, t in groups if o and t and not reasons(o, t)]
    differ = [(o, t) for o, t in groups if o and t and reasons(o, t)]
    only_ours = [o[0] for o, t in groups if not t]
    only_theirs = [t[0] for o, t in groups if not o]
    print(f"incidents : {len(ours)} reconstruits, {len(theirs)} dans le CSV (hors travaux)")
    print(f"groupes identiques à 2 min près : {len(exact)} ; différents : {len(differ)}")
    print(f"seulement reconstruits : {len(only_ours)} (dont planifiés {sum(o.planned for o in only_ours)})")
    print(f"seulement dans le CSV : {len(only_theirs)}")
    print("causes d'écart (un groupe peut en cumuler) :")
    for reason, count in Counter(r for o, t in differ for r in reasons(o, t)).most_common():
        print(f"  {count:5d}  {reason}")
    return groups


if __name__ == "__main__":
    main(*sys.argv[1:])
