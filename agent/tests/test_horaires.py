import json
import zipfile
from datetime import date, datetime

import extraire_horaires
import habitudes
import horaires
import outils

NOW = datetime(2026, 11, 18, 13, 0)
QUESTION = "Bonjour, quand passe le prochain train à Antony ?"


def day(*incidents):
    return outils.Day({"jour": "2026-11-18", "incidents": list(incidents), "historique": [], "greves": []})


INCIDENT = {"id": "I1", "debut": "2026-11-18 12:30:00", "fin": None, "famille": "panne",
            "etats": [{"vu_a": "2026-11-18 12:31:00", "titre": "RER B", "fin_prevue": "2026-11-18 15:00:00",
                       "texte": "Trafic perturbé sur l'ensemble de la ligne. Motif : panne d'un train."}]}


def timetable(tmp_path, monkeypatch, name="2026-11-18"):
    monkeypatch.setattr(horaires, "DOSSIER", tmp_path)
    departs = {"Antony": {"nord": [["12:55", "Mitry-Claye"], ["13:05", "Aéroport CDG 2"]]}}
    (tmp_path / f"{name}.json").write_text(json.dumps({"source": "essai", "departs": departs}), encoding="utf-8")


def answer(incidents=(), question=QUESTION):
    return habitudes.Habitudes().propose(day(*incidents), NOW, {"type": "question", "question": question})


def test_sans_horaire_elle_le_dit_et_repond_sans_essai(tmp_path, monkeypatch):
    monkeypatch.setattr(horaires, "DOSSIER", tmp_path)
    found = answer()
    assert found["servir"] and habitudes.DEMO in found["texte"] and "aucun incident" in found["texte"]


def test_horaire_theorique_quand_la_ligne_va_bien(tmp_path, monkeypatch):
    timetable(tmp_path, monkeypatch)
    text = answer()["texte"]
    assert "théorique" in text and "13:05" in text and "12:55" not in text


def test_un_incident_fait_taire_l_horaire(tmp_path, monkeypatch):
    timetable(tmp_path, monkeypatch)
    text = answer([INCIDENT])["texte"]
    assert "13:05" not in text and "panne d'un train" in text and habitudes.DEMO in text


def test_l_horaire_d_un_autre_jour_ne_sert_pas(tmp_path, monkeypatch):
    timetable(tmp_path, monkeypatch, "2026-12-26")
    assert "13:05" not in answer()["texte"]


def test_gare_absente_elle_redemande(tmp_path, monkeypatch):
    timetable(tmp_path, monkeypatch)
    assert "quelle gare" in answer(question="Le prochain train est à quelle heure ?")["texte"]


def test_ce_qui_n_est_pas_une_demande_d_horaire():
    for question in ("À quelle heure est le premier bus depuis Le Guichet ?",
                     "Quand passe le prochain train ? J'ai besoin d'un justificatif",
                     "Le prochain train est supprimé, pourquoi ?",
                     "Le prochain train passe à quelle heure demain ?",
                     "Trop de monde, et le prochain train est dans 12 minutes"):
        assert habitudes.question_type(question) != "horaire", question


def test_la_destination_n_est_pas_la_gare_de_depart():
    for question in ("Quand le prochain train pour CDG partira de la gare d'Antony ?",
                     "Le prochain train à Antony direction Massy est à quelle heure ?",
                     "Quand passe le prochain train depuis Antony vers Aulnay ?"):
        assert habitudes.departure_station(question) == "Antony", question


def test_dernier_train_et_apres_minuit(tmp_path, monkeypatch):
    monkeypatch.setattr(horaires, "DOSSIER", tmp_path)
    departs = {"Antony": {"nord": [["05:00", "Mitry-Claye"], ["23:50", "Gare du Nord"], ["24:12", "Laplace"]]}}
    (tmp_path / "2026-11-18.json").write_text(json.dumps({"departs": departs}), encoding="utf-8")
    text = answer(question="À quelle heure est le dernier train à Antony ?")["texte"]
    assert "derniers départs" in text and "00:12 (Laplace)" in text and "05:00" not in text
    assert horaires.prochains("2026-11-18", "Antony", "00:05") == {"nord": [("00:12", "Laplace")]}


def test_extraction_d_un_gtfs(tmp_path):
    files = {
        "routes.txt": "route_id,route_short_name,route_type\nR,B,2\nX,B,3\n",
        "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n"
                        "S,0,0,1,0,0,0,0,20261101,20261130\nW,0,0,1,0,0,0,0,20261101,20261130\n",
        "calendar_dates.txt": "service_id,date,exception_type\nW,20261118,2\n",
        "trips.txt": "route_id,service_id,trip_id\nR,S,T\nR,W,annule\nX,S,bus\n",
        "stop_times.txt": "trip_id,stop_sequence,stop_id,departure_time,pickup_type\nT,2,b,13:09:00,0\n"
                          "T,1,a,13:05:00,0\nannule,1,a,14:00:00,0\nannule,2,b,14:05:00,0\n"
                          "bus,1,a,15:00:00,0\nbus,2,b,15:05:00,0\n",
        "stops.txt": "stop_id,stop_name\na,Antony\nb,Bourg-la-Reine\n",
    }
    with zipfile.ZipFile(tmp_path / "g.zip", "w") as archive:
        for name, text in files.items():
            archive.writestr(name, text)
    departs, unknown = extraire_horaires.extract(tmp_path / "g.zip", date(2026, 11, 18))
    assert departs == {"Antony": {"nord": [("13:05", "Bourg-la-Reine")]}} and not unknown
