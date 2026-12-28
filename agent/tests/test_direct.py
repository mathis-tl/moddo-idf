"""Le mode direct, avec de fausses réponses de PRIM (mêmes formes que les vraies) : aucun appel réseau."""
from datetime import datetime

import direct
import habitudes
import ligne
import outils

NOW = datetime(2026, 12, 28, 18, 25)


def message(ident, title, text, begin, end, sections=()):
    return {"id": ident, "title": title, "message": f"<p>{text}</p>", "severity": "PERTURBEE",
            "lastUpdate": "20261228T085616", "applicationPeriods": [{"begin": begin, "end": end}],
            "impactedSections": list(sections)}


def bulk(*found):
    return {"disruptions": list(found), "lines": [{"id": "line:IDFM:C01743", "impactedObjects": [
        {"type": "line", "disruptionIds": [d["id"] for d in found]}]}]}


CUT = message("a", "RER B : Interruption Antony - Le Guichet",
              "Trafic interrompu entre Antony et Le Guichet jusqu'à nouvel ordre. Motif : panne de signalisation.",
              "20261225T030000", "20270130T030000")
NIGHT = message("b", "RER B : travaux de soirée",
                "Le trafic est interrompu entre Châtelet les Halles et Aéroport CDG 2. Motif : travaux.",
                "20261228T224500", "20261229T030000")


def visit(end, hour, status="onTime"):
    """`hour` est l'heure de Paris ; PRIM l'envoie en UTC."""
    ident = direct._gares()[end][0]
    utc = f"2026-12-28T{int(hour[:2]) - 1:02d}{hour[2:]}:00.000Z"
    return {"MonitoredVehicleJourney": {
        "LineRef": {"value": "STIF:Line::C01743:"}, "DestinationRef": {"value": f"STIF:StopArea:SP:{ident}:"},
        "MonitoredCall": {"ExpectedDepartureTime": utc, "DepartureStatus": status}}}


def day(found, visits=()):
    def lecture(path, kind):
        if kind == "trafic":
            return bulk(*found)
        return {"Siri": {"ServiceDelivery": {"StopMonitoringDelivery": [{"MonitoredStopVisit": list(visits)}]}}}
    return direct.JourEnDirect.charger(NOW, lecture)


def test_every_station_has_a_prim_identifier():
    assert set(direct._gares()) == set(ligne.NEIGHBOURS)


def test_work_planned_tonight_is_not_a_cut_now():
    result = outils.etat_trafic(day([NIGHT]), NOW, "Gare du Nord", "Aéroport CDG 2")
    assert result["trajet"]["etat"] == "rien de signalé" and not result["incidents_en_cours"]


def test_open_ended_cut_gives_no_end_hour_and_dates_its_start():
    found = outils.etat_trafic(day([CUT]), NOW, "Massy-Palaiseau", "Antony")
    incident = found["incidents_en_cours"][0]
    assert found["trajet"]["etat"] == "interrompu"
    assert incident["depuis"] == "25/12 à 03:00" and "fin_affichee_par_l_operateur" not in incident


def test_sections_are_read_when_the_text_is_not():
    sections = [{"from": {"id": f"stop_area:IDFM:{direct._gares()['Antony'][1]}"},
                 "to": {"id": f"stop_area:IDFM:{direct._gares()['Le Guichet'][1]}"}}]
    unread = message("c", "Interruption", "Aucun train dans ce secteur.", "20261228T000000", "20261229T000000", sections)
    assert outils.etat_trafic(day([unread]), NOW, "Massy-Palaiseau", "Antony")["trajet"]["etat"] == "interrompu"


def test_trains_announced_on_time_in_a_closed_station_are_dropped():
    found = day([CUT], [visit("Aéroport CDG 2", "18:40")]).passages("Massy-Palaiseau", NOW)
    assert found["passages"] == {} and found["sens_interrompus"] == ["nord", "sud"]


def test_next_trains_by_direction_without_cancelled_or_cut_ones():
    visits = [visit("Aéroport CDG 2", "18:40"), visit("Mitry-Claye", "18:31", "cancelled"),
              visit("Saint-Rémy-lès-Chevreuse", "18:35"), visit("Aéroport CDG 2", "23:00")]
    found = day([CUT, NIGHT], visits).passages("Antony", NOW)
    assert found["passages"] == {"nord": [{"heure": "18:40", "vers": "Aéroport CDG 2"},
                                          {"heure": "23:00", "vers": "Aéroport CDG 2", "trajet_coupe_plus_loin": True}]}
    assert found["sens_interrompus"] == ["sud"] and found["trains_supprimes_annonces"] == 1


def test_routine_answers_the_next_train_from_live_data():
    live = day([CUT], [visit("Aéroport CDG 2", "18:40")])
    found = habitudes.compute("horaire", live, NOW, "Prochain train à Antony ?")
    assert found["texte"] == ("Bonjour, à Antony, prochains trains annoncés : vers le nord, 18:40 (Aéroport CDG 2) ; "
                              "vers le sud, aucun train : trafic interrompu.")


def test_live_tool_is_refused_on_a_replayed_day():
    assert "erreur" in outils.prochains_passages(outils.Day.load(), NOW, "Antony")


def test_a_partly_cut_trip_names_the_cut_part():
    trip = outils.etat_trafic(day([CUT]), NOW, "Massy-Palaiseau", "Châtelet")["trajet"]
    assert trip["etat"] == "interrompu" and trip["interrompu_seulement_entre"] == ["Massy-Palaiseau", "Antony"]


BUSES = message("d", "RER B : Interruption Antony - Le Guichet",
                "Trafic interrompu entre Antony et Le Guichet jusqu'à nouvel ordre et perturbé sur le reste de la ligne. "
                "Des bus de remplacement sont mis en place entre : - La Croix de Berny <> Massy-Palaiseau - "
                "Massy-Palaiseau <> Orsay-Ville Consultez Île-de-France Mobilités. Motif : panne de signalisation.",
                "20261225T030000", "20270130T030000")


def told(depart=None, arrivee=None):
    return outils.etat_trafic(day([BUSES]), NOW, depart, arrivee)["incidents_en_cours"][0]["message"]


def test_replacement_buses_are_not_mentioned_to_a_trip_the_cut_does_not_touch():
    for trip in (("Antony", "Châtelet"), ("Châtelet", "Antony")):
        assert "bus" not in told(*trip)
        assert "Antony et Le Guichet" in told(*trip) and "Consultez" in told(*trip) and "Motif" in told(*trip)


def test_replacement_buses_are_kept_for_a_trip_through_the_cut():
    for trip in (("Saint-Rémy", "Châtelet"), ("Châtelet", "Saint-Rémy"), ()):
        assert "Des bus de remplacement" in told(*trip)


def test_a_cut_elsewhere_is_said_to_be_elsewhere():
    result = outils.etat_trafic(day([BUSES]), NOW, "Châtelet", "Aulnay")
    assert result["trajet"]["etat"] == "perturbé" and result["trajet"]["coupure_ailleurs"]
    assert "pas coupé" in result["trajet"]["lecture"] and "bus" not in result["incidents_en_cours"][0]["message"]
    text = habitudes.compute("etat", day([BUSES]), NOW, "Ça circule de Châtelet à Aulnay ?")["texte"]
    assert "votre trajet n'est pas coupé, mais le trafic est perturbé" in text and "ailleurs sur la ligne" in text


def test_advice_that_no_message_gives_is_removed():
    text = ("Le trafic est interrompu entre Gare du Nord et Aulnay-sous-Bois. Descendez à Gare du Nord et prenez le "
            "tramway T1. Votre arrêt peut être lié à un problème de signalisation.")
    assert direct.propre(text, "Trafic interrompu. Motif : bagage oublié.") == (
        "Le trafic est interrompu entre Gare du Nord et Aulnay-sous-Bois.")


def test_announced_buses_and_their_absence_stay_said():
    buses = "Des bus de remplacement sont mis en place entre Massy-Palaiseau et Orsay-Ville."
    assert direct.propre(buses, "bus de remplacement") == buses
    assert direct.propre("Aucun bus de remplacement n'est annoncé.") == "Aucun bus de remplacement n'est annoncé."


def test_long_answers_lose_their_filler_then_are_cut():
    text = ("Le trafic est perturbé. Motif : malaise voyageur. Consultez vos applis. Fin affichée à 20:00. "
            "Une autre phrase.")
    assert direct.propre(text) == "Le trafic est perturbé. Motif : malaise voyageur. Fin affichée à 20:00."


def test_an_answer_is_never_emptied():
    assert direct.propre("Prenez un taxi.") == "Prenez un taxi."
