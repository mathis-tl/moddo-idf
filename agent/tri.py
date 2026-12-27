"""Le tri des questions : « est-ce une simple question sur le trafic du moment ? », même mal écrite.

Un modèle simple (TF-IDF et régression logistique) appris à l'ouverture sur les messages de data/questions/
dont le nom commence par « entrainement ». Il ne décide que du type : les gares sont lues par du code.
En dessous du seuil, il répond « je ne sais pas » et la question va à l'agent."""
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline, make_union

import correcteur

DATA = Path(__file__).resolve().parent / "data/questions"
SEUIL = 0.6            # choisi sur les données d'entraînement seules (validation croisée, voir comparer_tri.py)


def clean(text):
    """Minuscules sans accents, gares du RER B remplacées par « gare » : le tri ne doit pas les apprendre."""
    words = correcteur._words(text)
    for name, _ in correcteur.NAMES:
        words = words.replace(name, " gare ")
    return words.strip() + (" ?" if "?" in text else "")


def load(prefix):
    rows = []
    for path in sorted(DATA.glob(f"{prefix}*.json")):
        rows += json.loads(path.read_text(encoding="utf-8"))
    return rows


def model():
    features = make_union(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True),
                          TfidfVectorizer(ngram_range=(1, 2), token_pattern=r"\S+", sublinear_tf=True))
    return make_pipeline(features, LogisticRegression(C=10, class_weight="balanced", max_iter=2000))


@lru_cache(maxsize=1)
def trained():
    rows = load("entrainement")
    return model().fit([clean(r["texte"]) for r in rows], [r["type"] for r in rows])


def kind(question):
    """(type, probabilité). Le type vaut None quand le modèle ne sait pas."""
    classifier = trained()
    probabilities = classifier.predict_proba([clean(question)])[0]
    best = max(range(len(probabilities)), key=probabilities.__getitem__)
    score = float(probabilities[best])
    return (str(classifier.classes_[best]) if score >= SEUIL else None), score
