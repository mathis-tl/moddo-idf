"""Combien de messages reçoivent le bon type de routine, et combien un type à tort. Aucun modèle, aucun quota.

python3 mesurer_reconnaissance.py fichier.json [...]     lit une liste de messages ({"texte", "type"}), ou un
                                                         fichier hors dépôt avec une clé "messages" ou "questions"
    --usage test        ne garde que les messages marqués ainsi

Seuls des comptes sont affichés : un lot de test ne doit pas inspirer les règles."""
import argparse
import json

import correcteur
import habitudes


def label(row):
    found = row.get("etiquette") or row.get("type") or row.get("genre") or row.get("etiquette_proposee")
    return "equipement" if found == "équipement" else found


def count(rows):
    """(reconnus, attendus, à tort, « ça circule ? » avec gare et servables, « ça circule ? » avec gare)."""
    wanted = right = wrong = stations = servable = 0
    for row in rows:
        text, expected = row["texte"], label(row)
        kind = habitudes.question_type(text)
        wanted += expected in habitudes.BRIQUES
        right += expected in habitudes.BRIQUES and kind == expected
        # les lots n'ont pas d'étiquette « horaire » : rangés dans « autre », comptés à part
        wrong += bool(kind) and kind != expected and not (kind == "horaire" and expected == "autre")
        if expected == "etat" and correcteur.stations(text):
            stations += 1
            servable += kind == "etat" and habitudes.read_stations(text, True) is not None
    return right, wanted, wrong, servable, stations


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("fichiers", nargs="+")
    parser.add_argument("--usage")
    args = parser.parse_args()
    for path in args.fichiers:
        data = json.loads(open(path, encoding="utf-8").read())
        rows = data if isinstance(data, list) else data.get("messages") or data["questions"]
        rows = [r for r in rows if not args.usage or r.get("usage") == args.usage]
        right, wanted, wrong, servable, stations = count(rows)
        timetables = sum(habitudes.question_type(r["texte"]) == "horaire" for r in rows)
        print(f"{path} : {timetables} demandes d'horaire (comptées à part), {right} reconnus sur {wanted}, {wrong} à tort sur {len(rows)}, "
              f"« ça circule ? » avec gare servables {servable} sur {stations}")


if __name__ == "__main__":
    main()
