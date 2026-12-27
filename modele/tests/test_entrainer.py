import numpy as np
import pandas as pd

from entrainer import simple_remaining, simple_total


def history(*durations):
    return pd.DataFrame({"famille": "f", "ligne_": "RapidTransit B", "duree_min": durations})


def test_simple_method_gives_the_past_median():
    test = pd.DataFrame({"famille": ["f", "inconnue"], "ligne_": "RapidTransit B"})
    assert list(simple_total(history(10, 20, 90), test)) == [20, 20]


def test_simple_method_in_progress_only_looks_at_incidents_that_lasted_as_long():
    test = pd.DataFrame({"famille": ["f"], "ligne_": "RapidTransit B", "ecoule": [30]})
    past = history(5, 5, 40, 50, 60, 70, 80)
    assert np.allclose(simple_remaining(past, test), [60 - 30])
