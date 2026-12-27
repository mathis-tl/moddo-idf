"""D'où viennent les horaires théoriques. Un fichier par journée, data/horaires/AAAA-MM-JJ.json :

    {"source": "…", "departs": {"Antony": {"nord": [["13:05", "Aéroport CDG 2"], …], "sud": […]}}}

Les fichiers viennent de extraire_horaires.py. Sans fichier pour la journée, la routine dit qu'elle n'a pas
l'horaire : les horaires d'une autre journée ne servent jamais à la place. Les heures après minuit s'écrivent
"24:12", comme dans le GTFS."""
import json
from pathlib import Path

DOSSIER = Path(__file__).resolve().parent / "data/horaires"


def _departs(jour, gare):
    path = DOSSIER / f"{jour}.json"
    if not path.exists():
        return {}
    found = json.loads(path.read_text(encoding="utf-8"))["departs"].get(gare, {})
    return {sens: sorted(liste) for sens, liste in found.items()}


def _shown(found):
    """Les heures après minuit redeviennent « 00:12 »."""
    shown = {sens: [(f"{int(h[:2]) % 24:02d}{h[2:]}", fin) for h, fin in liste] for sens, liste in found.items()}
    return {sens: liste for sens, liste in shown.items() if liste} or None


def prochains(jour, gare, heure, combien=2):
    """{"nord": [(heure, terminus)], "sud": […]} à partir de `heure` ("HH:MM"), ou None si on n'a rien."""
    if heure < "04:00":                                 # la nuit appartient à la journée de service de la veille
        heure = f"{int(heure[:2]) + 24}{heure[2:]}"
    return _shown({sens: [d for d in liste if d[0] >= heure][:combien] for sens, liste in _departs(jour, gare).items()})


def extremes(jour, gare, rang, combien=2):
    """Les premiers (rang="premiers") ou derniers départs de la journée, dans chaque sens."""
    part = slice(combien) if rang == "premiers" else slice(-combien, None)
    return _shown({sens: liste[part] for sens, liste in _departs(jour, gare).items()})
