"""Construit le tableau d'entrée du modèle : uniquement ce qui est connu au moment de prédire."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "reconstruction"))
from causes import group_of  # noqa: E402

DATES = ["debut", "fin", "premier_releve", "fin_prevue_initiale"]
CHECKPOINTS = (15, 30, 60, 120)          # minutes après le début, pour le temps restant
CATEGORIES = ["mode", "ligne", "famille", "motif", "gravite"]
NUMBERS = ["heure", "jour", "mois", "retard_signalement", "fin_annoncee", "interrompu", "non_desservi",
           "toute_la_ligne", "actifs_ligne", "actifs_reseau", "recents_ligne_24h"]


def load(path):
    data = pd.read_csv(path, sep=";", keep_default_na=False, na_values=[""])
    for column in DATES:
        data[column] = pd.to_datetime(data[column], format="ISO8601")
    for column in ("motif_initial", "titre_initial", "gravite_initiale"):
        data[column] = data[column].fillna("")
    return data


def _minutes(delta):
    return delta.dt.total_seconds() / 60


def _count_between(starts, ends, times):
    """Nombre d'intervalles [start, end[ qui contiennent chaque instant."""
    return (np.searchsorted(np.sort(starts), times, side="right")
            - np.searchsorted(np.sort(ends), times, side="right"))


def context(rows, everything, at):
    """Ce qui se passe sur le réseau à l'instant `at` (l'incident lui-même n'est pas compté).

    Un autre incident n'est compté qu'à partir de son premier relevé. `everything` contient aussi les
    incidents écartés : en direct, on les voit comme les autres.
    """
    known = everything.dropna(subset=["fin"])
    known = known[known.fin > known.premier_releve]
    times = at.to_numpy("datetime64[ns]")
    starts = known.premier_releve.to_numpy("datetime64[ns]")
    ends = known.fin.to_numpy("datetime64[ns]")
    own = ((rows.premier_releve <= at) & (rows.fin > at)).to_numpy().astype(int)
    network = _count_between(starts, ends, times) - own
    same = np.zeros(len(rows), int)
    recent = np.zeros(len(rows), int)
    keys = list(zip(rows["mode"], rows["ligne"].astype(str)))
    by_line = {key: group for key, group in known.groupby([known["mode"], known["ligne"].astype(str)])}
    positions = pd.Series(range(len(rows))).groupby(pd.Series(keys, dtype=object)).indices
    for key, index in positions.items():
        group = by_line.get(key)
        if group is None:
            continue
        first = group.premier_releve.to_numpy("datetime64[ns]")
        same[index] = _count_between(first, group.fin.to_numpy("datetime64[ns]"), times[index]) - own[index]
        recent[index] = _count_between(first, first + np.timedelta64(24, "h"), times[index])
    recent -= ((rows.premier_releve <= at) & (at < rows.premier_releve + pd.Timedelta(hours=24))).to_numpy()
    return same, network, recent


def build(rows, everything, elapsed=None):
    """Une ligne de variables par incident. `elapsed` : minutes écoulées (temps restant), sinon premier relevé."""
    rows = rows.reset_index(drop=True)
    at = rows.premier_releve if elapsed is None else rows.debut + pd.Timedelta(minutes=elapsed)
    title = rows.titre_initial.str.lower()
    X = pd.DataFrame({
        "mode": rows["mode"],
        "ligne": rows["mode"] + " " + rows.ligne.astype(str),
        "famille": [group_of(m, t) for m, t in zip(rows.motif_initial, rows.titre_initial)],
        "motif": rows.motif_initial.str.lower(),
        "gravite": rows.gravite_initiale,
        "heure": at.dt.hour + at.dt.minute / 60,
        "jour": at.dt.day_of_week,
        "mois": at.dt.month,
        "retard_signalement": _minutes(rows.premier_releve - rows.debut),
        "fin_annoncee": _minutes(rows.fin_prevue_initiale - rows.debut),
        "interrompu": title.str.contains("interrompu").astype(int),
        "non_desservi": title.str.contains("non desserv").astype(int),
        "toute_la_ligne": title.str.contains("toute la ligne|ensemble de la ligne").astype(int),
    })
    X["actifs_ligne"], X["actifs_reseau"], X["recents_ligne_24h"] = context(rows, everything, at)
    if elapsed is not None:
        X["ecoule"] = elapsed
    return X


def vocabulary(X, rare=30):
    """Valeurs de chaque catégorie vues assez souvent à l'apprentissage."""
    found = {}
    for column in CATEGORIES:
        counts = X[column].value_counts()
        found[column] = sorted(counts[counts >= (rare if column == "motif" else 1)].index) + ["(autre)"]
    return found


def encode(X, vocab):
    X = X.copy()
    for column, values in vocab.items():
        known = X[column].where(X[column].isin(values), "(autre)")
        X[column] = pd.Categorical(known, categories=values)
    return X


def in_progress(rows, everything, checkpoints=CHECKPOINTS):
    """Incidents encore en cours à chaque point de passage : (variables, lignes d'origine, temps restant)."""
    features, origins = [], []
    for elapsed in checkpoints:
        lag = _minutes(rows.premier_releve - rows.debut)
        alive = rows[(rows.duree_min > elapsed) & (lag <= elapsed)]
        features.append(build(alive, everything, elapsed))
        origins.append(alive.assign(ecoule=elapsed))
    origins = pd.concat(origins, ignore_index=True)
    return pd.concat(features, ignore_index=True), origins, origins.duree_min - origins.ecoule
