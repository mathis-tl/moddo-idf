import json
from datetime import datetime
from pathlib import Path

import pytest

import direct
import routine

NOW = datetime(2026, 12, 28, 18, 25)
BULK = json.loads((Path(__file__).parent / "data" / "prim_2026-12-28.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def day():
    return direct.JourEnDirect(BULK, NOW, lambda *a: None)


@pytest.mark.parametrize("name, gare", [
    ("Orsay", "Orsay-Ville"), ("Orsay Ville", "Orsay-Ville"), ("Massy", "Massy-Palaiseau"),
    ("Antony", "Antony"), ("la Croix de Berny", "La Croix de Berny"), ("Croix de Berny", "La Croix de Berny"),
])
def test_station_with_buses_short_names_included(day, name, gare):
    asked, found = routine.bus_question(f"Il y a des bus de remplacement à {name} ?")
    assert asked and found == gare
    assert routine.bus_answer(day, NOW, found).startswith(f"Bonjour, oui, {gare} ")


@pytest.mark.parametrize("name, gare", [
    ("Gif", "Gif-sur-Yvette"), ("Bures", "Bures-sur-Yvette"), ("Châtelet", "Châtelet-les Halles"),
    ("Saint-Rémy", "Saint-Rémy-lès-Chevreuse"), ("Denfert", "Denfert-Rochereau"), ("Palaiseau", "Palaiseau"),
])
def test_station_without_buses(day, name, gare):
    asked, found = routine.bus_question(f"Y a-t-il des bus à {name} ?")
    assert asked and found == gare
    text = routine.bus_answer(day, NOW, found)
    # Palaiseau est entre Massy-Palaiseau et Orsay-Ville : les bus passent par son secteur
    assert ("oui" in text) == (gare == "Palaiseau")


@pytest.mark.parametrize("question", [
    "Il y a des bus de remplacement ?", "Est-ce qu'il y a des bus à la place du RER B à Orsay-Ville ?",
    "Y a-t-il des navettes au Guichet ?",
])
def test_other_forms(question):
    assert routine.bus_question(question)[0]


@pytest.mark.parametrize("question", [
    "Où prendre le bus de remplacement à Orsay ?", "Il y a des bus demain à Orsay ?",
    "Il y a des bus de remplacement à Versailles ?", "Le bus 91 passe à Massy ?",
    "Il y a des bus à Orsay ce soir ?", "Il y a des bus de remplacement entre Antony et Orsay ?",
])
def test_left_to_the_model(question):
    assert routine.bus_question(question) == (False, None)


def _day(*texts):
    class Day:
        incidents = [{"etats": [{"texte": t}]} for t in texts]
    return Day()


def test_no_bus_announced_and_unreadable_message():
    assert "aucun bus" in routine.bus_answer(_day("Trafic perturbé."), NOW)
    assert routine.bus_answer(_day("Un dispositif de bus de remplacement sera mis en place au départ du "
                                   "Gare du Nord."), NOW) is None
    assert routine.bus_answer(_day("Des bus de remplacement sont mis en place entre : - Antony <> Ailleurs"),
                              NOW) is None


def test_served_without_the_model(day):
    text, origin = direct.repondre("Il y a des bus de remplacement à Orsay ?", day=day, now=NOW)
    assert origin == "routine" and "Orsay-Ville" in text and "Non" not in text
