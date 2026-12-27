"""Méthode simple : la durée prédite est la médiane passée, globale ou par cause et ligne."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from statistics import median


@dataclass(frozen=True)
class Row:
    day: date
    line: str
    cause: str
    minutes: float


def _usable(rows):
    return [r for r in rows if 2 <= r.minutes <= 1440]


def predictions(history, tests, cutoff):
    """(médiane globale, médiane par cause et ligne, durée réelle) pour chaque test exploitable."""
    train = _usable([r for r in history if r.day < cutoff])
    overall = median(r.minutes for r in train)
    groups = defaultdict(list)
    for r in train:
        groups[(r.cause, r.line)].append(r.minutes)
    table = {key: median(values) for key, values in groups.items()}
    return [(overall, table.get((r.cause, r.line), overall), r.minutes) for r in _usable(tests)]


def evaluate(history, tests, cutoff):
    """Erreur absolue médiane (minutes) sur `tests`, médianes apprises avant `cutoff`."""
    found = predictions(history, tests, cutoff)
    return {
        "n": len(found),
        "globale": round(median(abs(real - overall) for overall, _, real in found), 1),
        "cause_ligne": round(median(abs(real - group) for _, group, real in found), 1),
    }


def bias(history, tests, cutoff):
    """Médiane de (prédit - réel) par cause et ligne : négatif, on annonce trop court."""
    return round(median(group - real for _, group, real in predictions(history, tests, cutoff)), 1)
