"""Reconstruit les incidents à partir des relevés bruts de RATPstatus.

Les relevés sont lus dans l'ordre et chaque rattachement n'utilise que ce qui
était déjà connu à cet instant : `Incident.state_at(t)` ne voit jamais le futur.
"""
import gzip
import html
import json
import re
from bisect import bisect_right
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

MAX_STEP = timedelta(minutes=5)          # au-delà entre deux relevés valides : trou
REOPEN_WINDOW = timedelta(hours=12)      # un incident terminé peut reprendre
DECLARED_WINDOW = timedelta(minutes=15)  # écart admis entre fin déclarée et dernière vue active
SAME_EVENT = timedelta(minutes=15)       # même cause à moins de cet écart : même incident
PLANNED_LEAD = timedelta(minutes=30)     # publié si longtemps avant le début : planifié


@dataclass(frozen=True)
class Message:
    line: str
    mode: str
    id: str
    disruption_id: str | None
    begin: datetime
    end: datetime
    severity: str
    cause: str
    title: str
    text: str


@dataclass
class Snapshot:
    time: datetime
    messages: list | None                # None : relevé illisible


@dataclass(frozen=True)
class State:
    time: datetime
    message_id: str
    severity: str
    title: str
    text: str
    announced_end: datetime


@dataclass
class Incident:
    line: str
    mode: str
    begin: datetime
    first_seen: datetime
    planned: bool
    motif: str | None
    title: str
    message_ids: list = field(default_factory=list)
    disruption_ids: set = field(default_factory=set)
    begins: set = field(default_factory=set)
    message_ends: dict = field(default_factory=dict)
    history: list = field(default_factory=list)
    last_seen_active: datetime = None
    announced_end: datetime = None       # dernière fin prévue connue (théorique)
    end: datetime = None
    end_kind: str = "en_cours"           # cloturee | retrait | theorique | trou | en_cours
    gaps: list = field(default_factory=list)
    revised: list = field(default_factory=list)  # fins nouvelles ou modifiées à ce relevé
    reopenings: int = 0
    blocking: bool = False

    @property
    def duration_minutes(self):
        if self.end is None:
            return None
        return max(0.0, (self.end - self.begin).total_seconds() / 60)

    def state_at(self, time):
        i = bisect_right([s.time for s in self.history], time)
        return self.history[i - 1] if i else None


def motif_of(text, title=""):
    """Cause courte, sans le lieu : « panne d'un train », « accident de personne »."""
    found = re.search(r"motif\s*:\s*([^.\n(]+)", text, re.IGNORECASE)
    found = found or re.search(r":\s+(.+?)\s+-\s", title)     # métro et tram : « Ligne : cause - effet »
    if not found:
        return None
    motif = found.group(1).replace("’", "'").strip()
    motif = re.split(r"\s+(?:en gare|en station|en sortie|à la gare|à la station|à hauteur|à bord|sur la ligne|ligne |dans |entre |aux abords)", motif)[0]
    motif = re.split(r"\s+(?=[A-ZÉÈÎ])", motif)[0]
    motif = re.sub(r"\s+(?:à|au|aux|de)$", "", motif)
    return motif.lower().strip() or None


def _plain(markup):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", markup))).strip()


def _when(value):
    return datetime.strptime(value, "%Y%m%dT%H%M%S")


def read_snapshot(path):
    path = Path(path)
    time = datetime.strptime(path.name[:14], "%Y%m%d%H%M%S")
    try:
        raw = path.read_bytes()
        data = json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)
        lines = {}
        for line in data["lines"]:
            for obj in line["impactedObjects"]:
                if obj["type"] == "line":
                    for message_id in obj["disruptionIds"]:
                        lines.setdefault(message_id, []).append((line["name"], line["mode"]))
        messages = []
        for d in data["disruptions"]:
            if d["id"] not in lines:
                continue
            periods = sorted((_when(p["begin"]), _when(p["end"])) for p in d["applicationPeriods"])
            if not periods:
                continue
            started = [p for p in periods if p[0] <= time]
            current = [p for p in started if time < p[1]]
            begin, end = (current or started or periods)[-1]
            title, text = d.get("title", ""), _plain(d.get("message", ""))
            for name, mode in lines[d["id"]]:
                messages.append(Message(name, mode, d["id"], d.get("disruption_id"), begin, end,
                                        d["severity"], d["cause"], title, text))
    except (OSError, ValueError, KeyError, TypeError):
        return Snapshot(time, None)
    return Snapshot(time, messages)


class Reconstructor:
    def __init__(self, causes=("PERTURBATION",)):
        self.causes = causes
        self.incidents = []
        self._by_message = {}            # (mode, ligne, id message) -> incident
        self._recent = {}                # (mode, ligne) -> incidents rattachables
        self._active = []
        self._previous = None

    def feed(self, snapshot):
        if snapshot.messages is None:
            return
        time = snapshot.time
        hole = None
        if self._previous and time - self._previous > MAX_STEP:
            hole = (self._previous, time)
            for incident in self._active:
                incident.gaps.append(hole)
        wanted = [m for m in snapshot.messages
                  if m.cause in self.causes and m.severity != "INFORMATION"]
        known = [m for m in wanted if (m.mode, m.line, m.id) in self._by_message]
        new = sorted((m for m in wanted if (m.mode, m.line, m.id) not in self._by_message),
                     key=lambda m: (m.begin, m.end, m.id))
        present = {}
        for incident in self._recent.values():
            for i in incident:
                i.revised.clear()
        for m in known:                  # d'abord les connus, leurs fins servent au rattachement
            self._attach(self._by_message[(m.mode, m.line, m.id)], m, present)
        for m in new:
            self._attach(self._link(m, time) or self._create(m, time), m, present)

        still_active = []
        for incident, messages in present.values():
            running = [m for m in messages if m.end > time]
            if running:
                self._observe(incident, running, time)
                still_active.append(incident)
            elif incident.last_seen_active is None:
                incident.end, incident.end_kind = incident.announced_end, "theorique"
            elif incident.end_kind == "retrait":
                self._close_as_declared(incident)
        for incident in self._active:
            if incident in still_active:
                continue
            incident.end_kind = None
            self._close_as_declared(incident)
            if incident.end_kind:
                continue
            if hole:
                incident.end, incident.end_kind = time, "trou"
            elif incident.announced_end <= time:
                incident.end, incident.end_kind = incident.announced_end, "theorique"
            else:
                incident.end, incident.end_kind = time, "retrait"
        self._active = still_active
        self._previous = time

    @staticmethod
    def _close_as_declared(incident):
        """L'opérateur a publié ou corrigé une fin déjà passée : c'est elle qui compte."""
        declared = [end for end in incident.revised
                    if incident.begin <= end != incident.announced_end
                    and abs(end - incident.last_seen_active) <= DECLARED_WINDOW]
        if declared:
            incident.end, incident.end_kind = max(declared), "cloturee"

    def finish(self):
        return self.incidents

    def _create(self, m, time):
        incident = Incident(line=m.line, mode=m.mode, begin=m.begin, first_seen=time,
                            planned=m.begin - time > PLANNED_LEAD or "rendez-vous la veille" in m.text.lower(),
                            motif=motif_of(m.text, m.title), title=m.title, announced_end=m.end)
        self.incidents.append(incident)
        self._recent.setdefault((m.mode, m.line), []).append(incident)
        return incident

    def _link(self, m, time):
        key = (m.mode, m.line)
        recent = [i for i in self._recent.get(key, [])
                  if time - (i.last_seen_active or i.first_seen) <= REOPEN_WINDOW or i in self._active]
        self._recent[key] = recent
        motif = motif_of(m.text, m.title)
        newest_first = recent[::-1]
        if m.disruption_id:
            for i in newest_first:
                if m.disruption_id in i.disruption_ids:
                    return i
        for i in newest_first:
            if m.begin in i.begins:
                if m.begin.second:       # même seconde : même événement, quel que soit le libellé
                    return i
                if motif and i.motif:
                    if motif == i.motif:
                        return i
                elif m.title == i.title:
                    return i
        planned = m.begin - time > PLANNED_LEAD
        for i in newest_first:           # même cause, pendant l'incident ou juste après
            if motif and motif == i.motif and not (planned or i.planned):
                last = i.end or i.last_seen_active or i.first_seen
                if i.begin - SAME_EVENT <= m.begin <= last + SAME_EVENT:
                    return i
        return None

    def _attach(self, incident, m, present):
        self._by_message[(m.mode, m.line, m.id)] = incident
        if m.id not in incident.message_ids:
            incident.message_ids.append(m.id)
        if m.disruption_id:
            incident.disruption_ids.add(m.disruption_id)
        if incident.message_ends.get(m.id) != m.end:
            incident.revised.append(m.end)
        incident.begins.add(m.begin)
        incident.begin = min(incident.begin, m.begin)
        incident.message_ends[m.id] = m.end
        incident.motif = incident.motif or motif_of(m.text, m.title)
        present.setdefault(id(incident), (incident, []))[1].append(m)

    def _observe(self, incident, running, time):
        latest = max(running, key=lambda m: (m.end, m.begin, m.id))
        if incident.end is not None:     # il avait été déclaré terminé : il reprend
            incident.reopenings += 1
        incident.end, incident.end_kind = None, "en_cours"
        incident.last_seen_active = time
        incident.announced_end = latest.end
        incident.blocking = incident.blocking or any(m.severity == "BLOQUANTE" for m in running)
        state = State(time, latest.id, latest.severity, latest.title, latest.text, latest.end)
        previous = incident.history[-1] if incident.history else None
        if not previous or (previous.message_id, previous.severity, previous.text, previous.announced_end) != (
                state.message_id, state.severity, state.text, state.announced_end):
            incident.history.append(state)
