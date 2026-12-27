"""Compare un petit modèle de langue français, affiné sur les mêmes exemples, au modèle simple de tri.py.

pip install torch transformers sentencepiece      # pas dans requirements.txt : lourd, et seulement pour cet essai
python3 finetune.py                               # validation croisée, puis test
python3 finetune.py --autre-test fichier.json     # un test de plus : liste de {"texte", "etiquette_proposee"}

La recette est fixée ici et le seuil est choisi comme celui de tri.py : rien n'est réglé sur les tests."""
import argparse
import json
import time
from pathlib import Path

import torch
from sklearn.model_selection import StratifiedKFold
from transformers import AutoModelForSequenceClassification, AutoTokenizer

import tri

MODELE = "cmarkea/distilcamembert-base"
EPOQUES, LOT, PAS = 4, 16, 5e-5


def train(texts, labels, classes, tokenizer):
    torch.manual_seed(0)
    model = AutoModelForSequenceClassification.from_pretrained(MODELE, num_labels=len(classes))
    target = torch.tensor([classes.index(label) for label in labels])
    weights = len(labels) / (len(classes) * torch.bincount(target, minlength=len(classes)).float())
    optimizer = torch.optim.AdamW(model.parameters(), lr=PAS)
    loss = torch.nn.CrossEntropyLoss(weight=weights)
    model.train()
    for _ in range(EPOQUES):
        order = torch.randperm(len(texts)).tolist()
        for i in range(0, len(order), LOT):
            batch = order[i:i + LOT]
            encoded = tokenizer([texts[j] for j in batch], padding=True, truncation=True, max_length=64,
                                return_tensors="pt")
            optimizer.zero_grad()
            loss(model(**encoded).logits, target[batch]).backward()
            optimizer.step()
    return model.eval()


def predict(model, texts, tokenizer):
    out = []
    with torch.no_grad():
        for i in range(0, len(texts), 64):
            encoded = tokenizer(texts[i:i + 64], padding=True, truncation=True, max_length=64, return_tensors="pt")
            out += model(**encoded).logits.softmax(-1).tolist()
    return out


def measures(probabilities, labels, classes, threshold):
    kinds = [classes[p.index(max(p))] if max(p) >= threshold else None for p in probabilities]
    state = [(k, label) for k, label in zip(kinds, labels) if label == "etat"]
    others = [(k, label) for k, label in zip(kinds, labels) if label != "etat"]
    return (f"trafic reconnu {sum(k == 'etat' for k, _ in state)}/{len(state)}, à tort "
            f"{sum(k == 'etat' for k, _ in others)}/{len(others)}, types justes "
            f"{sum(k == label for k, label in zip(kinds, labels))}/{len(labels)}, "
            f"« je ne sais pas » {kinds.count(None)}")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--autre-test")
    parser.add_argument("--garder", metavar="DOSSIER", help="enregistrer le modèle entraîné")
    parser.add_argument("--sans-croisee", action="store_true", help="entraîner une fois, sans validation croisée")
    args = parser.parse_args()
    torch.set_num_threads(4)
    rows = tri.load("entrainement")
    texts, labels = [r["texte"] for r in rows], [r["type"] for r in rows]
    classes = sorted(set(labels))
    tokenizer = AutoTokenizer.from_pretrained(MODELE)
    started = time.monotonic()
    if not args.sans_croisee:
        crossed = [None] * len(texts)
        for fit, held in StratifiedKFold(5, shuffle=True, random_state=0).split(texts, labels):
            model = train([texts[i] for i in fit], [labels[i] for i in fit], classes, tokenizer)
            for i, p in zip(held, predict(model, [texts[i] for i in held], tokenizer)):
                crossed[i] = p
            print("pli fait", round(time.monotonic() - started), "s", flush=True)
        for threshold in (0.4, 0.6, 0.8, 0.9):
            print(f"entraînement, seuil {threshold} : {measures(crossed, labels, classes, threshold)}")
    model = train(texts, labels, classes, tokenizer)
    if args.garder:
        model.save_pretrained(args.garder)
        tokenizer.save_pretrained(args.garder)
    sets = {"test des IA": [(r["texte"], r["type"]) for r in tri.load("test")]}
    if args.autre_test:
        data = json.loads(Path(args.autre_test).read_text(encoding="utf-8"))["questions"]
        sets["autre test"] = [(r["texte"], r["etiquette_proposee"]) for r in data]
    for name, items in sets.items():
        probabilities = predict(model, [t for t, _ in items], tokenizer)
        print(f"{name}, seuil {tri.SEUIL} : {measures(probabilities, [l for _, l in items], classes, tri.SEUIL)}")


if __name__ == "__main__":
    main()
