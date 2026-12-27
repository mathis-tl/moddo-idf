import pandas as pd

from variables import build, encode, in_progress, vocabulary


def rows(*incidents):
    """(début, premier relevé, fin) en minutes après le 1er juillet 2026, 8 h."""
    t0 = pd.Timestamp("2026-07-01 08:00")
    at = lambda m: t0 + pd.Timedelta(minutes=m)
    return pd.DataFrame([{
        "mode": "RapidTransit", "ligne": "B", "debut": at(begin), "premier_releve": at(seen), "fin": at(end),
        "duree_min": end - begin, "fin_prevue_initiale": at(begin + 60), "motif_initial": "malaise voyageur",
        "titre_initial": "Ligne B : trafic interrompu", "gravite_initiale": "BLOQUANTE",
    } for begin, seen, end in incidents])


def test_the_real_end_is_never_an_input():
    short, long = rows((0, 5, 20)), rows((0, 5, 900))
    assert build(short, short).equals(build(long, long))


def test_later_incidents_do_not_change_the_context():
    now = rows((0, 5, 90))
    later = rows((0, 5, 90), (30, 35, 60), (500, 505, 600))
    assert build(now, now).equals(build(now, later))


def test_context_counts_other_incidents_already_visible():
    everything = rows((0, 5, 90), (-60, -55, 100), (-600, -595, -500))
    X = build(everything.iloc[:1], everything)
    assert X.loc[0, "actifs_ligne"] == 1          # celui qui dure encore, pas lui-même
    assert X.loc[0, "recents_ligne_24h"] == 2


def test_in_progress_keeps_only_incidents_still_running():
    data = rows((0, 5, 20), (0, 5, 90), (0, 45, 90))
    X, origins, remaining = in_progress(data, data, checkpoints=(30,))
    assert list(remaining) == [60]                # le premier est fini, le dernier pas encore publié
    assert list(X.ecoule) == [30]


def test_unknown_values_go_to_other():
    data = rows((0, 5, 20))
    X = build(data, data)
    vocab = vocabulary(X, rare=1)
    X.loc[0, "motif"] = "jamais vu"
    assert encode(X, vocab).loc[0, "motif"] == "(autre)"
