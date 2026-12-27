from datetime import datetime as D, timedelta

import pytest

from compare import CsvIncident, Ours, group, line_key, read_csv, reasons, verdict


def ours(ids, start=0, end=60, line="B", planned=False, kind="retrait"):
    t = D(2026, 11, 2, 10, 0)
    return Ours(line, set(ids), t + timedelta(minutes=start), t + timedelta(minutes=end), planned, kind, "")


def theirs(ids, start=0, end=60, line="B", day="2026-11-02"):
    t = D(2026, 11, 2, 10, 0)
    return CsvIncident(day, line, set(ids), t + timedelta(minutes=start), t + timedelta(minutes=end))


def test_noms_de_ligne():
    assert [line_key(n) for n in ("Ligne B", "Métro 7B", "T3a")] == ["B", "7B", "T3A"]


def test_regroupement_par_identifiants_de_message():
    a, b, c = ours(["m1", "m2"]), ours(["m3"]), ours(["m9"])
    x, y, z = theirs(["m1"]), theirs(["m2"]), theirs(["m3"], line="D")
    groups = group([a, b, c], [x, y, z])
    shapes = sorted((len(o), len(t)) for o, t in groups)
    assert shapes == [(0, 1), (1, 0), (1, 0), (1, 2)]


def test_accord_a_deux_minutes_pres():
    assert reasons([ours(["m"])], [theirs(["m"], end=62)]) == []


def test_coupure_de_la_journee_de_service():
    night = CsvIncident("2026-11-01", "B", {"m"}, D(2026, 11, 2, 1, 0), D(2026, 11, 2, 3, 0))
    morning = CsvIncident("2026-11-02", "B", {"m"}, D(2026, 11, 2, 4, 47), D(2026, 11, 2, 6, 0))
    mine = Ours("B", {"m"}, D(2026, 11, 2, 1, 0), D(2026, 11, 2, 6, 0), False, "retrait", "")
    assert "coupé entre deux journées de service" in reasons([mine], [night, morning])


def test_lecture_du_csv(tmp_path):
    head = ("date journee;mode;ligne;date de début de l'incident;date de fin de l'incident;a;b;c;d;origine incident;"
            "index evenement;date de début evenement;date de fin evenement;duree;statut evenement;origine evenement;"
            "titre evenement;message evenement;id incident;id evenement\n")
    row = ('2026-11-02;trains;Ligne B;2026-11-02 10:00:00;2026-11-02 11:00:00;60;60;;;"x";{i};2026-11-02 10:00:00;'
           '2026-11-02 11:00:00;60;{s};"x";"t";"dit \\"oui\\"";inc;{m}\n')
    p = tmp_path / "a.csv"
    p.write_text(head + row.format(i=0, s="pb", m="m1") + row.format(i=1, s="bq", m="m2")
                 + row.replace("inc", "tvx").format(i=0, s="tx", m="m3"))
    got = read_csv([p])
    assert [(c.line, c.message_ids) for c in got] == [("B", {"m1", "m2"})]


def clock(day, h, m=0):
    return D(2026, 11, day, h, m)


def one(begin, end):
    return Ours("B", {"m"}, begin, end, False, "retrait", "")


def row_(begin, end, day="2026-11-02"):
    return CsvIncident(day, "B", {"m"}, begin, end)


@pytest.mark.parametrize("mine, rows, expected", [
    (one(clock(2, 10), clock(2, 11)), [row_(clock(2, 10), clock(2, 11, 2))], "accord"),
    (one(clock(2, 10), clock(2, 11)), [], "non comparable"),
    (one(clock(2, 4), clock(2, 11)), [row_(clock(2, 4, 47), clock(2, 11))], "accord"),          # ouverture
    (one(clock(2, 23), clock(3, 3)), [row_(clock(2, 23), clock(3, 1, 30))], "accord"),          # fermeture
    (one(clock(2, 10), clock(2, 11)), [row_(clock(2, 10), clock(2, 10, 30))], "désaccord"),
    (one(clock(2, 10), clock(2, 11)), [row_(clock(2, 10, 30), clock(2, 11))], "désaccord"),
    (one(clock(2, 4), clock(2, 11)), [row_(clock(2, 4, 47), clock(2, 9))], "désaccord"),
    (one(clock(2, 23), clock(3, 6)), [row_(clock(2, 23), clock(3, 3)),                           # deux journées
                                      row_(clock(3, 4, 47), clock(3, 6), "2026-11-03")], "accord"),
])
def test_verdict(mine, rows, expected):
    assert verdict([mine], rows) == expected


def test_fusion_dans_le_csv_non_comparable():
    a, b = ours(["m1"]), ours(["m2"], start=30, end=90)
    assert verdict([a, b], [theirs(["m1", "m2"], end=90)]) == "non comparable"
