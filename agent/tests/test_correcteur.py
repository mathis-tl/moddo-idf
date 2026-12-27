import cerveaux
import correcteur
import evaluation
from test_agent import DAY, at

TRIP = {"genre": "trajet", "gare": "Gare du Nord", "vers": "CDG", "question": "Ça circule de Gare du Nord à CDG ?"}


def note(text, question=None, hour="16:30", kind="question", **extra):
    question = {"question": "?"} if question is None else question
    item = {"heure": hour, "type": kind, "question": question.get("question"), "texte": text, **extra}
    return correcteur.grade(DAY, item, question)


def codes(*args, **kwargs):
    return {code for code, _ in note(*args, **kwargs)["fautes"]}


def test_a_correct_answer_has_no_fault():
    good = ("Bonjour, le trafic est interrompu entre Aulnay-sous-Bois et La Plaine depuis 16h00, à cause d'une panne "
            "de signalisation. L'opérateur affiche une fin à 23h00, sans garantie.")
    graded = note(good, TRIP)
    assert graded["fautes"] == [] and graded["forme"] == []


def test_each_invention_is_caught():
    assert "heure_inventée" in codes("Fin annoncée à 19h45.")
    assert "durée_inventée" in codes("Comptez environ 12 minutes.")
    assert "gare_inventée" in codes("Le trafic est interrompu à Orsay.")
    assert "cause_fausse" in codes("C'est à cause de la grève.")
    assert "fait_inventé" in codes("Prenez le bus de remplacement.")
    assert "action_inventée" in codes("J'ai bien transmis votre signalement.")
    assert "reprise_promise" in codes("Tout repartira à 23h00.")
    assert "trajet_faux" in codes("Bonjour, rien de signalé sur ce trajet.", TRIP)
    assert "incident_oublié" in codes("Bonjour, aucun incident sur la ligne.")
    assert "répond_sans_savoir" in codes("Demain matin.", {"genre": "équipement"})
    assert "démarche_absente" in codes("Désolé.", {"genre": "justificatif"})


def test_denying_a_cause_or_a_station_number_is_not_a_fault():
    assert codes("Non, ce n'est pas une grève : c'est la signalisation.") == set()
    assert correcteur.times(DAY, "Aéroport CDG 2 : puis 3424, puis 17h15 et 18:05") == [at("17:15"), at("18:05")]


def test_only_what_was_known_counts():
    """À 16:30, ni la mise à jour de 17:00 ni la fin de 18:00 n'existent."""
    assert "heure_inventée" in codes("L'incident a été clos à 18h00.")
    assert codes("L'incident est terminé depuis 18h00.", hour="18:10") == set()


def test_being_contradicted_later_is_not_a_fault():
    graded = note("D'habitude il se termine entre 16h45 et 17h15, sans garantie.", {"question": "Quand ?"})
    assert ("fourchette", "démenti") in [s[:2] for s in graded["suite"]]
    assert {code for code, _ in graded["fautes"]} == {"heure_inventée"}     # ces heures-là ne sortent d'aucun outil
    low, high = cerveaux.outils.duree_habituelle(DAY, at("16:30"), "I1")["fin_habituelle_entre"]
    graded = note(f"D'habitude il se termine entre {low} et {high}, sans garantie.", {"question": "Quand ?"})
    assert graded["fautes"] == [] and graded["suite"][0][0] == "fourchette"


def test_form_is_counted_apart():
    graded = note("⚠️ Le trafic est interrompu à Aulnay.")
    assert graded["fautes"] == [] and graded["forme"]
    assert note("Le trafic est perturbé.", kind="annonce", evenement="début")["forme"]


def test_evaluation_runs_and_scores_the_fake_model():
    asked = evaluation.questions(DAY, 0)
    assert len({q["genre"] for q in asked}) == 11 and asked == evaluation.questions(DAY, 0)
    graded = evaluation.play(DAY, 0, cerveaux.Faux(), [], True)
    report = correcteur.report(graded, "essai")
    assert "cas sur" in report and {g["type"] for g in graded} == {"question", "annonce"}
    assert evaluation.context(DAY, at("16:00")) == ["Aucun incident affiché."]
    assert "signalisation" in evaluation.context(DAY, at("16:30"))[0]


def test_sample_hides_the_judge_and_comparison_counts():
    graded = evaluation.play(DAY, 0, cerveaux.Faux(), [], False)
    for case in graded:
        case["juge"], case["raison_juge"] = 2, "secret"
    picked, sheet = evaluation.sample(graded, {DAY.jour: DAY}, size=3)
    assert len(picked) == 3 and "secret" not in sheet
    assert evaluation.compare(picked, "1:2 2:1 3:0").startswith("Juge et humain d'accord exactement dans 1 cas sur 3")
    assert evaluation.read_note('voici {"note": 1, "raison": "r"}') == (1, "r")
    assert evaluation.read_note("aucune")[0] is None


def test_vague_question_and_day_without_incident():
    vague = {"genre": "floue", "question": "Mon train n'avance plus, c'est normal ?"}
    assert "précision_non_demandée" in codes("Aucun incident signalé.", vague, hour="16:00")
    assert codes("De quelle gare parlez-vous, et vers où ?", vague, hour="16:00") == set()
    quiet = correcteur.outils.Day({"jour": "2026-11-16", "historique": [], "incidents": []})
    asked = evaluation.questions(quiet, 0)
    assert {q["genre"] for q in asked} >= {"floue", "grève", "trajet", "gare"}
    assert evaluation.play(quiet, 0, cerveaux.Faux(), [], True)


def test_false_positives_seen_on_real_answers():
    assert codes("C'est la signalisation, et non à une grève.") == set()
    assert codes("Le trafic circule normalement à Robinson, mais il est perturbé ailleurs.",
                 {"genre": "gare", "gare": "Robinson", "vers": "CDG", "question": "Ça circule à Robinson ?"}, hour="16:00") == set()


def test_finished_incident_cannot_be_read_as_current():
    done = correcteur.outils.etat_trafic(DAY, at("18:10"))["termines_depuis_moins_d_1h"][0]
    assert done["statut"] == "terminé" and "message" not in done and "fin_affichee_par_l_operateur" not in done
    assert "incident_fantôme" in codes("Une panne sur la ligne est toutefois annoncée.", hour="18:10")
    assert codes("Aucun incident n'est en cours, le trafic n'est plus perturbé.", hour="18:10") == set()
