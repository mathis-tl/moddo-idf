"""Messages inventés pour ces tests, aucun n'est un vrai message."""
import pytest

import habitudes
import routine


@pytest.mark.parametrize("question, kind", [
    ("bonjour il me faut une attestation de retard", "justificatif"),
    ("l'escalator est en panne côté sortie", "equipement"),
    ("aucun panneau d'affichage ne marche sur le quai", "equipement"),
    ("Pourquoi le train de 7h42 est supprimé ?", "pourquoi"),
    ("le prochain train est dans combien de temps ?", "horaire"),  # pas « ça reprend quand ? »
    ("est ce que la ligne est encore perturbée vers Sceaux ?", "etat"),
])
def test_explicit_wording(question, kind):
    assert habitudes.question_type(question) == kind


@pytest.mark.parametrize("question", [
    "le premier bus passe à quelle heure ?",
    "il me faut un justificatif, et le prochain train c'est quand ?",
    "encore une panne sur cette ligne, c'est pénible !",        # une plainte, pas une question
    "comment pouvez-vous dire que le trafic est normal ?",
    "pourquoi vous n'ajoutez pas de trains ?",
])
def test_other_requests_go_to_the_agent(question):
    assert habitudes.question_type(question) is None


def test_stations_survive_il_y_a_and_special_hyphens():
    assert routine.stations_in("il y a toujours rien entre Antony et Massy ?") == \
        {"depart": "Antony", "arrivee": "Massy-Palaiseau"}
    assert routine.stations_in("ça roule à Bourg‑la‑Reine ?") == {"depart": "Bourg-la-Reine"}


def test_certificate_request_does_not_depend_on_stations():
    mine = habitudes.compute("justificatif", None, None,
                             "un justificatif svp, je vais de Aulnay vers CDG 2 et il n'y a que des Mitry")
    assert mine["texte"] == habitudes.JUSTIFICATIF and mine["arguments"] == {}
