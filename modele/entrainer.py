"""Entraîne et compare les modèles de durée.

Usage : python3 entrainer.py <dossier avec fiables.csv et ecartes.csv>

Réglages choisis sur la validation (janvier à juin 2026), test (depuis juillet 2026) regardé une seule fois.
Chaque essai est noté dans MLflow (mlflow.db, à côté de ce fichier).
"""
import json
import os
import sys
from datetime import datetime
from pathlib import Path

os.environ.setdefault("MLFLOW_DISABLE_TELEMETRY", "true")  # rien ne sort de la machine

import lightgbm as lgb
import mlflow
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OrdinalEncoder
from sklearn.tree import DecisionTreeRegressor

from variables import CATEGORIES, build, encode, in_progress, load, vocabulary

HERE = Path(__file__).resolve().parent
VALID, TEST = datetime(2026, 1, 1), datetime(2026, 7, 1)
LOW, HIGH = 0.1, 0.9                     # fourchette visée : 8 fois sur 10

CANDIDATES = [("arbre", {"max_depth": d, "min_samples_leaf": 50}) for d in (6, 10)] \
    + [("forêt", {"min_samples_leaf": leaf, "max_features": 0.5, "n_estimators": 300}) for leaf in (5, 20)] \
    + [("sklearn boosting", {"max_leaf_nodes": leaves, "max_iter": n, "learning_rate": 0.03, "min_samples_leaf": 30})
       for leaves in (15, 31) for n in (300, 900)] \
    + [("lightgbm", {"num_leaves": leaves, "n_estimators": n, "learning_rate": 0.03, "min_child_samples": 30})
       for leaves in (15, 31, 63) for n in (300, 900, 2000)]


def make(kind, settings, quantile=0.5):
    """Tous prédisent le logarithme de la durée : la médiane reste la médiane après retour en minutes."""
    if kind == "lightgbm":
        return lgb.LGBMRegressor(objective="quantile", alpha=quantile, random_state=0, verbose=-1,
                                 cat_smooth=20, **settings)
    if kind == "sklearn boosting":
        return HistGradientBoostingRegressor(loss="quantile", quantile=quantile, categorical_features="from_dtype",
                                             early_stopping=False, random_state=0, **settings)
    numbers = ColumnTransformer([("c", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1), CATEGORIES)], remainder="passthrough")
    if kind == "arbre":
        return make_pipeline(numbers, DecisionTreeRegressor(criterion="squared_error", random_state=0, **settings))
    return make_pipeline(numbers, RandomForestRegressor(random_state=0, n_jobs=-1, **settings))


def fit(model, X, minutes):
    return model.fit(X, np.log(np.maximum(minutes, 0.5)))


def predict(model, X, floor):
    """Minutes prédites, jamais sous ce qui est déjà écoulé (`floor`)."""
    return np.maximum(np.exp(model.predict(X)), floor)


def error(predicted, real):
    return float(np.median(np.abs(predicted - real)))


def simple_total(train, test):
    """Méthode simple : médiane passée par cause (famille) et ligne."""
    table = train.groupby(["famille", "ligne_"]).duree_min.median()
    overall = train.duree_min.median()
    return np.array([table.get(key, overall) for key in zip(test.famille, test.ligne_)], float)


def simple_remaining(train, test):
    """Méthode simple en cours d'incident : médiane du temps restant des anciens qui duraient encore."""
    out = np.zeros(len(test))
    for elapsed in sorted(test.ecoule.unique()):
        past = train[train.duree_min > elapsed]
        tables = [(keys, past.groupby(keys).duree_min.agg(["median", "size"])) for keys in (["famille", "ligne_"], ["famille"])]
        for i in np.flatnonzero(test.ecoule.to_numpy() == elapsed):
            row = test.iloc[i]
            value = past.duree_min.median()
            for keys, table in tables:
                key = tuple(row[k] for k in keys) if len(keys) > 1 else row[keys[0]]
                if key in table.index and table.loc[key, "size"] >= 5:
                    value = table.loc[key, "median"]
                    break
            out[i] = value - elapsed
    return out


def interval(kind, settings, X, minutes, floor, calibration):
    """Deux modèles quantiles, puis élargissement mesuré sur la validation (méthode « conforme »)."""
    if kind not in ("lightgbm", "sklearn boosting"):
        kind, settings = "lightgbm", {"num_leaves": 31, "n_estimators": 600, "learning_rate": 0.03}
    low, high = (fit(make(kind, settings, q), X, minutes) for q in (LOW, HIGH))

    def predict_range(Z, z_floor, margin=None):
        margin = calibration if margin is None else margin
        a, b = low.predict(Z) - margin, high.predict(Z) + margin
        a, b = np.exp(np.minimum(a, b)), np.exp(np.maximum(a, b))
        return np.maximum(a, z_floor), np.maximum(b, z_floor)

    return predict_range


def margin_on(predict_range, X, minutes, floor):
    """Marge (en logarithme) qui fait tomber la vraie durée dans la fourchette 8 fois sur 10."""
    a, b = predict_range(X, 0, margin=0.0)
    y = np.log(np.maximum(minutes, 0.5))
    score = np.maximum(np.log(a) - y, y - np.log(b))
    return float(np.quantile(score, HIGH - LOW))


def gain_interval(days, real, simple, model, draws=4000):
    """Gain (erreur médiane simple - modèle) et son intervalle à 95 %, en tirant des journées entières."""
    rng = np.random.default_rng(0)
    a, b = np.abs(simple - real), np.abs(model - real)
    groups = list(pd.Series(range(len(days))).groupby(np.asarray(days)).indices.values())
    gains = []
    for _ in range(draws):
        index = np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])
        gains.append(np.median(a[index]) - np.median(b[index]))
    return [round(float(np.median(a) - np.median(b)), 1),
            [round(float(v), 1) for v in np.quantile(gains, [0.025, 0.975])]]


class Data:
    def __init__(self, folder):
        kept = load(Path(folder, "fiables.csv"))
        dropped = load(Path(folder, "ecartes.csv"))
        self.everything = pd.concat([kept, dropped], ignore_index=True)
        self.kept = kept[(kept.duree_min >= 2) & (kept.duree_min <= 1440)].reset_index(drop=True)
        self.announced = dropped[(dropped.raison == "fin seulement annoncée")
                                 & (dropped.duree_min >= 2) & (dropped.duree_min <= 1440)].reset_index(drop=True)

    def start(self, rows):
        """Au premier relevé : variables, infos utiles à la comparaison, durée réelle."""
        rows = rows.reset_index(drop=True)          # mêmes numéros de ligne que X
        X = build(rows, self.everything)
        info = rows.assign(famille=X.famille, ligne_=X.ligne)
        return X, info, rows.duree_min.to_numpy()

    def running(self, rows):
        X, info, remaining = in_progress(rows, self.everything)
        info = info.assign(famille=X.famille, ligne_=X.ligne)
        return X, info, remaining.to_numpy()


def is_rer_b(info):
    return ((info["mode"] == "RapidTransit") & (info.ligne == "B")).to_numpy()


def between(rows, start=None, end=None):
    keep = pd.Series(True, index=rows.index)
    if start:
        keep &= rows.debut >= start
    if end:
        keep &= rows.debut < end
    return rows[keep]


def study(name, data, featurize, simple):
    """Choisit sur la validation, réapprend avant juillet, mesure sur le test."""
    X_train, info_train, y_train = featurize(between(data.kept, end=VALID))
    X_valid, info_valid, y_valid = featurize(between(data.kept, VALID, TEST))
    vocab = vocabulary(X_train)
    floor = lambda info: 0 if "ecoule" in info else np.maximum((info.premier_releve - info.debut).dt.total_seconds() / 60, 0).to_numpy()

    scores = {}
    reference = simple(info_train, info_valid)
    print(f"\n##### {name} : validation ({len(y_valid)} cas, RER B {is_rer_b(info_valid).sum()})")
    print(f"méthode simple : réseau {error(reference, y_valid):.2f}")
    for number, (kind, settings) in enumerate(CANDIDATES):
        model = fit(make(kind, settings), encode(X_train, vocab), y_train)
        predicted = predict(model, encode(X_valid, vocab), floor(info_valid))
        b = is_rer_b(info_valid)
        scores[number] = error(predicted, y_valid)
        with mlflow.start_run(run_name=f"{name} / {kind} {number}"):
            mlflow.log_params({"modele": kind, "etape": name, **settings})
            mlflow.log_metrics({"valid_erreur_mediane": scores[number],
                                "valid_erreur_mediane_rer_b": error(predicted[b], y_valid[b])})
        print(f"{kind:17s} {settings} : réseau {scores[number]:.2f}, RER B {error(predicted[b], y_valid[b]):.1f}")

    best = {}
    for number, (kind, _) in enumerate(CANDIDATES):
        if kind not in best or scores[number] < scores[best[kind]]:
            best[kind] = number
    kind, settings = CANDIDATES[min(scores, key=scores.get)]
    print("retenu :", kind, settings)

    # marge de la fourchette : apprise avant 2026, mesurée sur la validation
    provisional = interval(kind, settings, encode(X_train, vocab), y_train, 0, 0.0)
    margin = margin_on(provisional, encode(X_valid, vocab), y_valid, 0)

    # réapprentissage sur tout ce qui précède juillet, puis test
    X_past, info_past, y_past = featurize(between(data.kept, end=TEST))
    X_test, info_test, y_test = featurize(between(data.kept, TEST))
    vocab = vocabulary(X_past)
    X_past_e, X_test_e = encode(X_past, vocab), encode(X_test, vocab)
    reference = simple(info_past, info_test)
    lower = floor(info_test)
    finals = {k: predict(fit(make(*CANDIDATES[n]), X_past_e, y_past), X_test_e, lower) for k, n in best.items()}
    predicted = finals[kind]
    ranges = interval(kind, settings, X_past_e, y_past, 0, margin)(X_test_e, lower)

    report = {"retenu": kind, "reglages": settings, "marge": round(margin, 3)}
    scopes = {"réseau": np.ones(len(y_test), bool), "RER B": is_rer_b(info_test)}
    for scope, mask in scopes.items():
        inside = (y_test >= ranges[0] - 1e-9) & (y_test <= ranges[1] + 1e-9)
        report[scope] = {
            "n": int(mask.sum()),
            "methode_simple": round(error(reference[mask], y_test[mask]), 1),
            "methode_simple_bornee": round(error(np.maximum(reference, lower)[mask], y_test[mask]), 1),
            "modeles": {k: round(error(p[mask], y_test[mask]), 1) for k, p in finals.items()},
            "gain_et_intervalle_95": gain_interval(info_test.debut.dt.date[mask], y_test[mask],
                                                   reference[mask], predicted[mask]),
            "erreur_moyenne_simple_modele": [round(float(np.abs(v[mask] - y_test[mask]).mean()), 1)
                                             for v in (reference, predicted)],
            "biais_simple_modele": [round(float(np.median(v[mask] - y_test[mask])), 1) for v in (reference, predicted)],
            "modele_plus_proche_pct": round(100 * float(np.mean(np.abs(predicted - y_test)[mask]
                                                                 < np.abs(reference - y_test)[mask]))),
            "dans_la_fourchette_pct": round(100 * float(inside[mask].mean()), 1),
            "largeur_mediane_fourchette": round(float(np.median((ranges[1] - ranges[0])[mask]))),
        }
    if "ecoule" in info_test:
        report["par_temps_ecoule"] = {
            f"{scope} {e} min": [int(m.sum()), round(error(reference[m], y_test[m]), 1),
                                 round(error(predicted[m], y_test[m]), 1)]
            for scope, mask in scopes.items() for e in sorted(info_test.ecoule.unique())
            for m in [mask & (info_test.ecoule.to_numpy() == e)]}
    with mlflow.start_run(run_name=f"{name} / TEST"):
        mlflow.log_params({"modele": kind, "etape": name, **settings})
        for scope, key in (("réseau", "reseau"), ("RER B", "rer_b")):
            mlflow.log_metrics({f"test_{key}_{m}": report[scope][m] for m in
                                ("methode_simple", "dans_la_fourchette_pct", "largeur_mediane_fourchette")})
            mlflow.log_metric(f"test_{key}_modele", report[scope]["modeles"][kind])
    extra = {"X_past": X_past, "y_past": y_past, "info_past": info_past, "X_test": X_test, "y_test": y_test,
             "info_test": info_test, "vocab": vocab, "predicted": predicted, "ranges": ranges, "floor": lower}
    return report, kind, settings, extra


def checks(data, kind, settings, extra):
    """Contrôles : d'où vient le gain, et que changent les fins seulement annoncées."""
    out = {}
    X_past, y_past, info_past = extra["X_past"], extra["y_past"], extra["info_past"]
    X_test, y_test, info_test = extra["X_test"], extra["y_test"], extra["info_test"]
    b = is_rer_b(info_test)

    def run(X_learn, y_learn, drop=()):
        X_learn = X_learn.drop(columns=list(drop))
        vocab = vocabulary(X_past)
        columns = {k: v for k, v in vocab.items() if k not in drop}
        model = fit(make(kind, settings), encode(X_learn, columns), y_learn)
        return predict(model, encode(X_test.drop(columns=list(drop)), columns), extra["floor"])

    groups = {"sans la fin annoncée": ["fin_annoncee"], "sans le retard de signalement": ["retard_signalement"],
              "sans le titre du message": ["interrompu", "non_desservi", "toute_la_ligne"],
              "sans l'état du réseau": ["actifs_ligne", "actifs_reseau", "recents_ligne_24h"],
              "sans la date et l'heure": ["heure", "jour", "mois"]}
    out["sans_une_variable"] = {label: [round(error(p, y_test), 2), round(error(p[b], y_test[b]), 1)]
                                for label, p in ((l, run(X_past, y_past, cols)) for l, cols in groups.items())}

    X_more, info_more, y_more = data.start(between(data.announced, end=TEST))
    wider = run(pd.concat([X_past, X_more], ignore_index=True), np.concatenate([y_past, y_more]))
    wide_simple = simple_total(pd.concat([info_past, info_more]), info_test)
    narrow = extra["predicted"]
    out["avec_fins_annoncees"] = {
        scope: {"ajoutés_à_l_apprentissage": int(len(y_more) if scope == "réseau" else is_rer_b(info_more).sum()),
                "erreur_modele_sans_avec": [round(error(narrow[m], y_test[m]), 1), round(error(wider[m], y_test[m]), 1)],
                "erreur_simple_avec": round(error(wide_simple[m], y_test[m]), 1),
                "prediction_mediane_sans_avec": [round(float(np.median(narrow[m]))), round(float(np.median(wider[m])))]}
        for scope, m in (("réseau", np.ones(len(y_test), bool)), ("RER B", b))}

    # sur les incidents dont on ne connaît pas la fin : que dit chaque modèle ?
    hidden = between(data.announced, TEST)
    X_hidden, info_hidden, announced = data.start(hidden)
    vocab = vocabulary(X_past)
    low = np.maximum((hidden.premier_releve - hidden.debut).dt.total_seconds() / 60, 0).to_numpy()
    predicted = predict(fit(make(kind, settings), encode(X_past, vocab), y_past), encode(X_hidden, vocab), low)
    out["incidents_sans_fin_observee_depuis_juillet"] = {
        scope: {"n": int(m.sum()), "duree_annoncee_mediane": round(float(np.median(announced[m]))),
                "prediction_mediane": round(float(np.median(predicted[m])))}
        for scope, m in (("réseau", np.ones(len(hidden), bool)), ("RER B", is_rer_b(info_hidden)))}
    return out


def examples(extra, count=3):
    """Quelques incidents RER B du test, pris à intervalles réguliers (pas choisis à la main)."""
    info = extra["info_test"]
    b = np.flatnonzero(is_rer_b(info))
    reference = simple_total(extra["info_past"], info)
    return [{"debut": str(info.debut.iloc[i])[:16], "titre": info.titre_initial.iloc[i],
             "motif": info.motif_initial.iloc[i], "reel": round(float(extra["y_test"][i])),
             "simple": round(float(reference[i])), "modele": round(float(extra["predicted"][i])),
             "fourchette": [round(float(extra["ranges"][0][i])), round(float(extra["ranges"][1][i]))]}
            for i in b[:: max(1, len(b) // count)]]


def main(folder):
    mlflow.set_tracking_uri(f"sqlite:///{HERE / 'mlflow.db'}")
    mlflow.set_experiment("duree-incidents")
    data = Data(folder)
    start, kind, settings, extra = study("premier relevé", data, data.start, simple_total)
    start["controles"] = checks(data, kind, settings, extra)
    start["exemples_rer_b"] = examples(extra)
    running, *_ = study("en cours", data, data.running, simple_remaining)
    results = {"premier_releve": start, "en_cours": running}
    (HERE / "resultats.json").write_text(json.dumps(results, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(results, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
