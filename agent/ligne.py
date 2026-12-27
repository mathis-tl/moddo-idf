"""Les gares du RER B et la lecture des portions touchées dans un message."""
import re
import unicodedata

SUD = ["Saint-Rémy-lès-Chevreuse", "Courcelle-sur-Yvette", "Gif-sur-Yvette", "La Hacquinière", "Bures-sur-Yvette",
       "Orsay-Ville", "Le Guichet", "Lozère", "Palaiseau-Villebon", "Palaiseau", "Massy-Palaiseau",
       "Massy-Verrières", "Les Baconnets", "Fontaine-Michalon", "Antony", "La Croix de Berny", "Parc de Sceaux",
       "Bourg-la-Reine"]
ROBINSON = ["Bourg-la-Reine", "Sceaux", "Fontenay-aux-Roses", "Robinson"]
CENTRE = ["Bourg-la-Reine", "Bagneux", "Arcueil-Cachan", "Laplace", "Gentilly", "Cité Universitaire",
          "Denfert-Rochereau", "Port-Royal", "Luxembourg", "Saint-Michel Notre-Dame", "Châtelet-les Halles",
          "Gare du Nord", "La Plaine Stade de France", "La Courneuve-Aubervilliers", "Le Bourget", "Drancy",
          "Le Blanc-Mesnil", "Aulnay-sous-Bois"]
CDG = ["Aulnay-sous-Bois", "Sevran-Beaudottes", "Villepinte", "Parc des Expositions", "Aéroport CDG 1",
       "Aéroport CDG 2"]
MITRY = ["Aulnay-sous-Bois", "Sevran-Livry", "Vert-Galant", "Villeparisis", "Mitry-Claye"]

NEIGHBOURS = {}
for branch in (SUD, ROBINSON, CENTRE, CDG, MITRY):
    for a, b in zip(branch, branch[1:]):
        NEIGHBOURS.setdefault(a, set()).add(b)
        NEIGHBOURS.setdefault(b, set()).add(a)


def _key(name):
    text = unicodedata.normalize("NFD", name.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", text)


AUTRES_NOMS = {
    "Paris Gare du Nord": "Gare du Nord", "Paris Nord": "Gare du Nord", "GDN": "Gare du Nord",
    "La Plaine Stade Fr": "La Plaine Stade de France", "Plaine Stade Fr": "La Plaine Stade de France",
    "La Plaine": "La Plaine Stade de France", "Saint-Michel": "Saint-Michel Notre-Dame",
    "Châtelet": "Châtelet-les Halles", "Denfert": "Denfert-Rochereau", "Massy": "Massy-Palaiseau",
    "Aulnay": "Aulnay-sous-Bois", "Blanc-Mesnil": "Le Blanc-Mesnil", "Mitry": "Mitry-Claye",
    "Saint-Rémy": "Saint-Rémy-lès-Chevreuse", "St-Rémy-lès-Chev": "Saint-Rémy-lès-Chevreuse",
    "St-Rémy-lès-Chevreuse": "Saint-Rémy-lès-Chevreuse",
    "Aérop. C De Gaulle 2": "Aéroport CDG 2", "Aérop. C De Gaulle 1": "Aéroport CDG 1",
    "Aéroport Charles de Gaulle 2 (Terminal 2)": "Aéroport CDG 2", "Aéroport CDG 1 (Terminal 3) - RER": "Aéroport CDG 1",
    "Villeparisis - Mitry-le-Neuf": "Villeparisis",
    "CDG 1": "Aéroport CDG 1", "CDG 2": "Aéroport CDG 2", "CDG": "Aéroport CDG 2", "Orsay": "Orsay-Ville", "Cité U": "Cité Universitaire",
}
ALIASES = {_key(name): name for name in NEIGHBOURS}
ALIASES.update({_key(alias): name for alias, name in AUTRES_NOMS.items()})


def station(name):
    return ALIASES.get(_key(name or ""))


def path(start, end):
    """Liste des tronçons (paires de gares) entre deux gares, dans le sens du trajet."""
    queue, seen = [(start, [])], {start}
    for current, legs in queue:
        if current == end:
            return legs
        for nxt in sorted(NEIGHBOURS[current]):
            if nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, legs + [(current, nxt)]))
    return []


NORD = ("Aéroport CDG 2", "Mitry-Claye")
SUD_TERMINUS = ("Saint-Rémy-lès-Chevreuse", "Robinson")
GRAVITE = ("rien de signalé", "incertain", "perturbé", "interrompu")


def _on(station_, start, end):
    return any(station_ in leg for leg in path(start, end))


def station_status(name, texts):
    """État depuis une gare, dans chaque sens : {"nord": ..., "sud": ...}. Un sens qui n'existe pas (terminus)
    est absent."""
    found = {}
    for sens, termini, opposite in (("nord", NORD, SUD_TERMINUS), ("sud", SUD_TERMINUS, NORD)):
        # un terminus compte s'il est devant la gare : de Massy, on ne va pas à Robinson sans rebrousser chemin
        states = [journey_status(name, end, texts) for end in termini
                  if end != name and any(_on(name, other, end) for other in opposite)]
        if states:
            found[sens] = max(states, key=GRAVITE.index)
    return found


def impacts(text):
    """Portions touchées : liste de (niveau, départ, arrivée, à_sens_unique). départ None = toute la ligne."""
    text = text.split("Pour plus d'informations")[0]
    text = re.sub(r"\b(Aérop|Chev|Fr)\.", r"\1", text)   # le point coupe les phrases
    clauses = re.split(r"(?=\b(?:interrompu|perturbé|fortement perturbé)\b)", text)
    found, level = [], None
    for clause in clauses:
        head = re.match(r"(interrompu|fortement perturbé|perturbé)", clause)
        if not head:
            continue
        if level == "fortement":      # « fortement perturbé » est coupé en deux par le découpage
            level = None
        level = "interrompu" if head.group(1) == "interrompu" else "perturbé"
        if re.search(r"ensemble de la ligne|toute la ligne|reste de la ligne", clause):
            found.append((level, None, None, False))
            continue
        stop = r"(?= dans les| jusqu| en raison|\.| et de | et entre | et perturbé| et$|$)"
        for one_way, pattern in ((False, rf"entre (.+?) et (.+?){stop}"), (True, rf"\bde (.+?) vers (.+?){stop}")):
            for a, b in re.findall(pattern, clause):
                if station(a) and station(b):
                    found.append((level, station(a), station(b), one_way))
    return found


def interruption_end(text):
    """"HH:MM" jusqu'à laquelle le message annonce l'interruption, ou None. Ce n'est pas la fin de l'incident :
    le trafic peut rester perturbé bien après."""
    text = re.sub(r"\b(Aérop|Chev|Fr)\.", r"\1", text.split("Pour plus d'informations")[0])
    found = re.search(r"\binterrompu\b(?:(?!perturbé)[^.])*?\bjusqu'à (\d{1,2}) ?[h:] ?(\d{2})?", text)
    return f"{int(found[1]):02d}:{found[2] or '00'}" if found else None


def journey_status(start, end, texts):
    """État d'un trajet d'après les messages actifs."""
    legs = path(start, end)
    worst, unread = "rien de signalé", False
    for text in texts:
        touched = impacts(text)
        unread = unread or not touched
        for level, a, b, one_way in touched:
            if a is not None:
                section = set(path(a, b))
                if not one_way:
                    section |= {(y, x) for x, y in section}
                if not section & set(legs):
                    continue
            if level == "interrompu":
                return "interrompu"
            worst = "perturbé"
    if worst == "rien de signalé" and unread:
        return "incertain"
    return worst
