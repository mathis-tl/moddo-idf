"""Range les centaines de libellés de cause en quelques familles. L'ordre des règles compte."""
import re

UNKNOWN = "autre ou inconnue"
RULES = [
    ("grève", r"mouvement social|grève"),
    ("bagage oublié", r"bagage|affaires? oubli|colis"),
    ("accident de personne", r"accident (grave )?(de )?personne|accident grave"),
    ("voyageur (malaise, aide)", r"malaise|voyageur sur les rails|assistance à un voyageur|incident voyageur|secours"),
    ("personnes ou animaux sur les voies", r"(personnes?|individus?) .*voies?|^individus|anima"),
    ("sécurité, incivilités", r"police|forces de l'ordre|vandalisme|malveillance|agression|altercation|manifestation"
                              r"|mesures? de sécurité|alerte de sécurité"),
    ("signal d'alarme, portes", r"signal d'alarme|portes"),
    ("signalisation, aiguillages", r"signalisation|aiguillage|passage à niveau"),
    ("travaux", r"travaux"),
    ("météo, incendie", r"météo|intempéries|neige|feuilles|chaleur|températures|incendie|fumée|fuite de gaz"),
    ("matériel roulant", r"pannes? (d'un|du|de|sur le) (train|tram)|(métro|tram\w*|funiculaire) en panne"
                         r"|sur un (train|tram)|matériel|atelier|choc "),
    ("voie, courant, installations", r"voie|électri|alimentation|\brail|installation|gestionnaire|informatique"
                                     r"|obstacle|objet|heurt|accident|portes de quai"),
    ("exploitation, régulation", r"exploitation|intervalle|régulation|manoeuvre|distances|affluence|circulation"
                                 r"|intervention conducteur|intervention agents|changement de train"),
    ("personnel, départs", r"personnel|conducteur|conditions? de départs?|garage"),
    ("incident technique sans précision", r"incident technique|équipes techniques|panne"),
]


def group_of(motif, title=""):
    text = (motif or title).lower().replace("’", "'")
    return next((name for name, pattern in RULES if re.search(pattern, text)), UNKNOWN)
