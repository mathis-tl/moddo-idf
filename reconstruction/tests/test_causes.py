import pytest

from causes import group_of


@pytest.mark.parametrize("motif, group", [
    ("panne d'un train", "matériel roulant"),
    ("métro en panne", "matériel roulant"),
    ("incident technique sur un train", "matériel roulant"),
    ("panne sur les installations du gestionnaire de réseau", "voie, courant, installations"),
    ("incident affectant les voies", "voie, courant, installations"),
    ("panne d'alimentation électrique", "voie, courant, installations"),
    ("panne de signalisation", "signalisation, aiguillages"),
    ("panne d'un passage à niveau", "signalisation, aiguillages"),
    ("bagage oublié sur un quai", "bagage oublié"),
    ("affaires oubliées", "bagage oublié"),
    ("accident grave de personne", "accident de personne"),
    ("malaise voyageur", "voyageur (malaise, aide)"),
    ("individus sur les voies", "personnes ou animaux sur les voies"),
    ("intervention de police bloquant les voies", "sécurité, incivilités"),
    ("actionnement d'un signal d'alarme", "signal d'alarme, portes"),
    ("incident (intervention conducteur)", "exploitation, régulation"),
    ("ajustement de l'intervalle", "exploitation, régulation"),
    ("difficulté d'acheminement du conducteur", "personnel, départs"),
    ("conditions de départ non réunies", "personnel, départs"),
    ("mouvement social local", "grève"),
    ("conditions météorologiques", "météo, incendie"),
    ("prolongation des travaux sur le réseau ferré", "travaux"),
    ("incident technique", "incident technique sans précision"),
    ("poissy", "autre ou inconnue"),
])
def test_regroupement(motif, group):
    assert group_of(motif) == group


def test_sans_motif_on_lit_le_titre():
    assert group_of("", "Départs non assurés - Ligne T12 : manque de personnel de conduite") == "personnel, départs"
    assert group_of("", "Ligne A : Perturbations") == "autre ou inconnue"
