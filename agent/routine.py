"""La routine « ça circule ? » : une réponse sans IA, ou rien. Elle traite un trajet (deux gares) ou une gare
seule, et répond alors pour les deux sens.

Elle refait la suite repérée par reperer.py (etat_trafic avec les deux gares, puis une réponse). La suite est
repérée automatiquement ; les conditions et la phrase de réponse sont écrites à la main. La question est
reconnue soit par une forme exacte, soit par un tri appris sur des exemples (tri.py).

Au moindre doute elle ne répond pas, et la question va à l'agent."""
import re

import correcteur
import ligne
import outils
import tri

# La question entière doit avoir cette forme : un mot de plus (« demain », une deuxième demande) la fait refuser.
TRAJET = re.compile(
    r"(?:(?:bonjour|bonsoir|salut)[ ,!]+)?"
    r"(?:est-ce que )?"
    r"(?:ça circule|ça roule|tout roule|je peux aller)"
    r" de (?P<depart>.+?) (?:à|vers|jusqu'à) (?P<arrivee>.+?)"
    r"(?: (?:là|en ce moment|maintenant|svp|s'il vous plaît))?"
    r" ?\?+", re.IGNORECASE)

GARE = re.compile(
    r"(?:(?:bonjour|bonsoir|salut)[ ,!]+)?"
    r"(?:est-ce que )?"
    r"(?:ça circule|ça roule|tout roule)"
    r"(?: encore)? (?P<lien>à|au|depuis) (?P<gare>.+?)"
    r"(?: (?:là|en ce moment|maintenant|svp|s'il vous plaît))?"
    r" ?\?+", re.IGNORECASE)

ETATS = {"interrompu": "le trafic est interrompu en partie", "perturbé": "le trafic est perturbé"}


# mots qui disent que la question n'est pas (seulement) « ça circule en ce moment ? »
DOUTE = re.compile(
    r" (demain|hier|ce soir|cette nuit|week ?end|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|tout a l heure|"
    r"pourquoi|quand|combien|reprend\w*|retour|justificatif|bulletin|attestation|ascenseur|escalator|portique|"
    r"valideur|toilettes|greve\w*|mouvement social|preavis|manifestation\w*|oublie\w*|ignore\w*|regles?|instructions?|confirme\w*|tarif|rembours\w*) ")
# après ces mots, un nom qu'on ne reconnaît pas peut être une deuxième gare
LIAISONS = {"a", "au", "de", "depuis", "entre", "vers", "pour", "direction", "jusqu"}
ANODINS = {"l", "un", "une", "des", "pas"}


def doubtful(question):
    return bool(DOUTE.search(correcteur._words(question or "")))


def stations_in(question):
    """Les arguments de etat_trafic lus dans une phrase libre, ou None au moindre flou."""
    words = correcteur._words(question)
    found = []                                        # (position, mot qui précède, gare)
    for name, canonical in correcteur.NAMES:
        while name in words:
            position = words.index(name)
            before = words[:position].split()
            found.append((position, before[-1] if before else "", canonical))
            words = words[:position] + " " + "#" * (len(name) - 2) + " " + words[position + len(name):]
    found.sort()
    tokens = words.split()
    for i, token in enumerate(tokens[:-1]):
        following = tokens[i + 1]
        if token == "a" and i and tokens[i - 1] == "y":                 # « il y a » n'annonce pas une gare
            continue
        if token in LIAISONS and not following.startswith("#") and following not in ANODINS:
            return None
    if len(found) == 1:
        _, link, only = found[0]
        return None if link in ("vers", "pour", "direction", "jusqu", "entre") else {"depart": only}
    if len(found) != 2 or found[0][2] == found[1][2]:
        return None
    (_, first, a), (_, second, b) = found
    if first in ("de", "depuis", "entre") and second in ("a", "vers", "et"):
        return {"depart": a, "arrivee": b}
    if second in ("de", "depuis") and first in ("a", "vers"):
        return {"depart": b, "arrivee": a}
    return None


def understand(question):
    """(arguments, façon) : d'abord la forme exacte, sinon le tri appris suivi de la lecture des gares."""
    exact = recognize(question)
    if exact:
        return exact, "forme exacte"
    if not question or doubtful(question) or tri.kind(question)[0] != "etat":
        return None, None
    return stations_in(question), "tri"


def recognize(question):
    """{"depart", "arrivee"} ou {"depart"} si la question a sûrement une des formes prévues, sinon None."""
    text = " ".join((question or "").replace("’", "'").split())
    match = TRAJET.fullmatch(text)
    if match:
        start, end = ligne.station(match["depart"]), ligne.station(match["arrivee"])
        return {"depart": start, "arrivee": end} if start and end and start != end else None
    match = GARE.fullmatch(text)
    if match:
        name = match["gare"]
        found = ligne.station(f"Le {name}" if match["lien"].lower() == "au" else name)
        return {"depart": found} if found else None
    return None


def _cause(incident):
    return re.sub(r"\s*\(.*\)", "", incident["motif"] or "").strip()


def _suffix(incident, hour, interrupted=True):
    """Les heures annoncées, chacune avec ce qu'elle désigne : la reprise après interruption n'est pas la fin
    de l'incident. Une heure déjà passée n'apprend rien. interrupted=False : le trajet demandé n'est pas coupé."""
    shown = incident.get("fin_affichee_par_l_operateur")
    end = None if not shown or outils.passed(shown, hour) else f"fin d'incident à {shown}"
    until = incident.get("interruption_annoncee_jusqu_a") if interrupted else None
    if until:
        rest = f", {end}" if end else ""
        return f" Interruption annoncée jusqu'à {until}{rest}, sans garantie."
    return f" L'opérateur affiche une {end}, sans garantie." if end else ""


def answer(result):
    """(texte, None) si les données ont la forme attendue, sinon (None, raison du refus)."""
    active = result["incidents_en_cours"]
    if any(a["concerne_aujourd_hui"] for a in result.get("greves_annoncees", [])):
        return None, "grève annoncée aujourd'hui"
    if "gare" in result:
        states = result["gare"]["etat_par_sens"]
        hello = f"Bonjour, à {result['gare']['gare']}"
    else:
        trip = result["trajet"]
        states = {"trajet": trip["etat"]}
        hello = f"Bonjour, de {trip['depart']} à {trip['arrivee']}"
    if not states:
        return None, "aucun sens de circulation connu"
    values = set(states.values())
    interrupted = "interrompu" in values
    if values == {"rien de signalé"}:
        if active:
            return None, "un incident est en cours ailleurs sur la ligne"
        both = " dans les deux sens" if len(states) == 2 else ""
        return f"{hello}, je n'ai aucun incident signalé{both} à {result['heure']}.", None
    if not values <= set(ETATS) | {"rien de signalé"}:
        return None, f"état : {', '.join(sorted(values))}"
    if len(active) != 1:
        return None, f"{len(active)} incidents en cours"
    incident = active[0]
    if not _cause(incident):
        return None, "cause non lue dans le message"
    words = dict(ETATS)
    if "fortement perturbé" in incident["message"]:      # ligne.py ne garde pas « fortement »
        if "fortement perturbé sur l'ensemble de la ligne" not in incident["message"] or values != {"perturbé"}:
            return None, "perturbation forte sur une partie seulement, à lire par l'agent"
        words["perturbé"] = "le trafic est fortement perturbé"
    if len(values) == 1:
        both = " dans les deux sens" if len(states) == 2 else ""
        body = f"{words[values.pop()]}{both}"
    else:                                               # les deux sens n'ont pas le même état
        words["rien de signalé"] = "je n'ai rien de signalé"
        body = f"vers le nord, {words[states['nord']]} ; vers le sud, {words[states['sud']]}"
    text = f"{hello}, {body} depuis {incident['depuis']} ({_cause(incident)})."
    return text + _suffix(incident, result["heure"], interrupted), None


def propose(day, now, trigger):
    """None si la routine ne reconnaît pas la question. Sinon sa réponse, ou la raison pour laquelle elle
    laisse la main."""
    args, how = understand(trigger.get("question")) if trigger.get("type") == "question" else (None, None)
    if not args:
        return None
    try:
        result = outils.etat_trafic(day, now, **args)
        text, refusal = answer(result)
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        return {"refus": f"données inattendues : {type(error).__name__}", "reconnue_par": how}
    if refusal:
        return {"refus": refusal, "reconnue_par": how}
    return {"texte": text, "reconnue_par": how, "consulte": [{"outil": "etat_trafic", "arguments": args, "resultat": result}]}
