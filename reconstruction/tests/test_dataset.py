import pytest

from dataset import exclusion, split


def inc(**changes):
    base = {"type_de_fin": "retrait", "planifie": "0", "trous": "", "duree_min": "45", "debut_collecte": "0"}
    return {**base, **changes}


@pytest.mark.parametrize("kind", ["retrait", "cloturee"])
def test_fin_observee_gardee(kind):
    assert exclusion(inc(type_de_fin=kind)) is None


@pytest.mark.parametrize("changes, reason", [
    ({"type_de_fin": "theorique"}, "fin seulement annoncée"),
    ({"type_de_fin": "en_cours", "duree_min": ""}, "encore en cours"),
    ({"type_de_fin": "trou"}, "trou de collecte"),
    ({"trous": "2026-01-01 10:00:00>2026-01-01 11:00:00"}, "trou de collecte"),
    ({"planifie": "1"}, "planifié (grève, annonce à l'avance)"),
    ({"debut_collecte": "1"}, "déjà en cours au début de la collecte"),
    ({"duree_min": "1.5"}, "moins de 2 minutes"),
    ({"duree_min": "1441"}, "plus de 24 heures"),
])
def test_raisons_d_exclusion(changes, reason):
    assert exclusion(inc(**changes)) == reason


def test_rien_ne_disparait():
    rows = [inc(), inc(type_de_fin="theorique")]
    kept, dropped = split(rows)
    assert len(kept) + len(dropped) == len(rows)
    assert dropped[0]["raison"] == "fin seulement annoncée" and "raison" not in rows[1]


def test_desaccord_avec_le_csv_ecarte_avec_sa_raison():
    kept, dropped = split([inc(comparaison_csv="accord"), inc(comparaison_csv="désaccord"),
                           inc(comparaison_csv="non comparable")])
    assert [r["comparaison_csv"] for r in kept] == ["accord", "non comparable"]
    assert dropped[0]["raison"] == "désaccord avec le CSV"
