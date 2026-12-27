"""Compare les façons de reconnaître une question sur le trafic du moment.

python3 comparer_tri.py

La mesure qui compte le plus : les déclenchements à tort (la routine répond à une autre demande), comptés à part
des questions manquées (l'agent répond, on a juste payé un appel). Le test vient d'auteurs qui n'ont rien
écrit de l'entraînement."""
from collections import Counter

from sklearn.model_selection import StratifiedKFold, cross_val_predict

import routine
import tri


def score(name, predicted, truth):
    """predicted, truth : listes de booléens « question sur le trafic »."""
    wanted = sum(truth)
    caught = sum(p and t for p, t in zip(predicted, truth))
    wrong = sum(p and not t for p, t in zip(predicted, truth))
    print(f"| {name} | {caught} sur {wanted} | {wrong} sur {len(truth) - wanted} |")


def main():
    train, test = tri.load("entrainement"), tri.load("test")
    print(f"entraînement : {len(train)} messages ({', '.join(sorted({r['modele'] for r in train}))}) ; "
          f"test : {len(test)} messages ({', '.join(sorted({r['modele'] for r in test}))})")
    texts = [tri.clean(r["texte"]) for r in train]
    labels = [r["type"] for r in train]
    folds = StratifiedKFold(5, shuffle=True, random_state=0)
    probabilities = cross_val_predict(tri.model(), texts, labels, cv=folds, method="predict_proba")
    classes = sorted(set(labels))
    state = classes.index("etat")
    print("\nSeuil, sur l'entraînement seul (validation croisée) :\n| seuil | questions trafic prises | à tort |\n|---|---|---|")
    for threshold in (0.4, 0.5, 0.6, 0.7, 0.8, 0.9):
        score(threshold, [p.argmax() == state and p[state] >= threshold for p in probabilities],
              [label == "etat" for label in labels])

    truth = [r["type"] == "etat" for r in test]
    kinds = [tri.kind(r["texte"]) for r in test]
    print("\nSur le test :\n| méthode | questions trafic reconnues | déclenchements à tort |\n|---|---|---|")
    score("règles exactes", [routine.recognize(r["texte"]) is not None for r in test], truth)
    score("TF-IDF + régression", [k == "etat" for k, _ in kinds], truth)
    score("TF-IDF + régression + garde-fous", [k == "etat" and not routine.doubtful(r["texte"])
                                              for (k, _), r in zip(kinds, test)], truth)
    right = sum(k == r["type"] for (k, _), r in zip(kinds, test))
    unsure = sum(k is None for k, _ in kinds)
    print(f"\nSix types : {right} justes, {unsure} « je ne sais pas », {len(test) - right - unsure} faux.")
    print("Déclenchements à tort, garde-fous compris :")
    for (k, probability), r in zip(kinds, test):
        if k == "etat" and r["type"] != "etat" and not routine.doubtful(r["texte"]):
            print(f"- [{r['type']}, {probability:.2f}] {r['texte']}")
    print("Types confondus :", Counter((r["type"], k) for (k, _), r in zip(kinds, test) if k and k != r["type"]))


if __name__ == "__main__":
    main()
