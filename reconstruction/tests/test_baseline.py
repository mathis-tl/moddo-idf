from datetime import date

from baseline import Row, evaluate


def row(day, minutes, cause="panne", line="B"):
    return Row(date.fromisoformat(day), line, cause, minutes)


def test_medianes_apprises_avant_la_date_de_coupure():
    history = [row("2026-06-01", 10), row("2026-06-02", 30), row("2026-06-03", 200, cause="autre"),
               row("2026-07-02", 9999)]
    got = evaluate(history, [row("2026-11-01", 25)], cutoff=date(2026, 7, 1))
    assert got == {"n": 1, "globale": 5.0, "cause_ligne": 5.0}


def test_cause_inconnue_retombe_sur_la_mediane_globale():
    history = [row("2026-06-01", 40)]
    got = evaluate(history, [row("2026-11-01", 100, cause="neuve")], cutoff=date(2026, 7, 1))
    assert got["cause_ligne"] == 60.0


def test_durees_hors_bornes_ecartees():
    history = [row("2026-06-01", 10), row("2026-06-01", 1), row("2026-06-01", 5000)]
    got = evaluate(history, [row("2026-11-01", 12), row("2026-11-01", 1)], cutoff=date(2026, 7, 1))
    assert got == {"n": 1, "globale": 2.0, "cause_ligne": 2.0}


def test_biais_negatif_quand_on_annonce_trop_court():
    from baseline import bias
    history = [row("2026-06-01", 10)]
    assert bias(history, [row("2026-11-01", 30), row("2026-11-02", 50)], cutoff=date(2026, 7, 1)) == -30.0
