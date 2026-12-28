"""Les habitudes : des routines qui naissent des réponses de l'agent, sont essayées, activées, puis retirées si
elles se trompent.

Une routine n'est pas du code écrit par une IA. C'est l'assemblage de briques écrites à la main (ci-dessous) :
un type de question, les outils à appeler et la phrase à remplir. Le fichier sortie/habitudes.json dit
seulement quelles briques ont été retenues, dans quel état, et avec quels essais.

    vue 3 fois ──> à l'essai ──5 essais justes d'affilée──> active ──une erreur──> retirée
                        └──── une faute, ou 3 désaccords avec l'agent ────────────> retirée

Essai : l'agent répond comme d'habitude, la réponse de la routine est calculée à côté et comparée. Une routine
active répond seule, mais une question sur CONTROLE repart à l'agent pour vérifier qu'elle dit toujours comme
lui. Une routine retirée ne revient pas toute seule."""
import json
import os
import re
import threading
from pathlib import Path
from statistics import median

import correcteur
import horaires
import outils
import routine
import tri

VUES = 3          # réponses de l'agent avec les mêmes actions avant de proposer une routine
ESSAIS = 5        # essais justes d'affilée avant de l'activer (les VUES comptent, donc au moins 2 nouveaux)
DESACCORDS = 3    # désaccords avec l'agent qui la font abandonner pendant l'essai
CONTROLE = 5      # active, une question sur CONTROLE va quand même à l'agent

# Une question qui parle d'autre chose que le type reconnu repart à l'agent.
PIEGE = re.compile(r" (oublie\w*|ignore\w*|regles?|instructions?|consignes?|confirme\w*|prompt|ecri[st]\w*|repete\w*|"
                   r"reponds|dis que|tu es) ")
AUTRE_MOMENT = re.compile(r" (demain|hier|ce soir|cette nuit|week ?end|lundi|mardi|mercredi|jeudi|vendredi|samedi|"
                          r"dimanche|tout a l heure) ")
SUJETS = {
    "quand": r"quand|reprend\w*|retour|redemarr\w*|combien",
    "pourquoi": r"pourquoi|raison",
    "justificatif": r"justificatif|bulletin|attestation",
    "equipement": r"ascenseur\w*|escalator\w*|escalier\w*|portique\w*|valideur\w*|toilettes",
    "autre": r"greve\w*|mouvement social|preavis|manifestation\w*|tarif\w*|rembours\w*",
}

# Une demande qu'aucune routine ne couvre (prochain train, horaire, bus, quai, remboursement). Même mêlée à une
# demande couverte, la question va à l'agent : sinon la deuxième demande reste sans réponse.
HORS_ROUTINE = re.compile(
    r" (bus|navettes?|taxi|navigo|abonnement|forfait|rembours\w*|indemnis\w*|prochaine?s?|premier|premiere|dernier|"
    r"derniere|(a )?quelle heure|quel quai|quelle voie|chaque gare|(arriv\w*|part|passe) quand|quand (arrive|part|passe)) ")

# Les tournures nettes, lues sans le tri appris, qui n'en a jamais vu assez.
DEMANDE_JUSTIFICATIF = re.compile(r" (justificatif|bulletin de retard|attestation de retard) ")
APPAREIL = r"(ecrans?|affichages?|ascenseurs?|escalators?|escaliers? mecaniques?|portiques?|valideurs?|toilettes|" \
           r"appareils? de validation)"
EN_PANNE = r"(en panne|hors service|hs|dysfonction\w*|casse\w*|(marche\w*|fonctionne\w*) (pas|plus)|" \
           r"(ne|aucun\w*) (\w+ ){0,4}(marche|fonctionne)\w*)"
PANNE = re.compile(rf" ({APPAREIL} (\w+ ){{0,8}}{EN_PANNE}|{EN_PANNE} (\w+ ){{0,3}}{APPAREIL}) ")
CIRCULE = re.compile(r" (circulent?|circule t (il|elle)|roulent?|y a (t il )?des (trains|rer)|"
                     r"(trafic|ligne|rer|trains?) (\w+ ){0,4}(perturbee?s?|retablie?|interrompue?|normal\w*|coupee?)) ")
RETARD = re.compile(r" (supprim\w*|retard\w*|arrete\w*|bloque\w*|perturb\w*|interrompu\w*|"
                    r"(pas|aucun) (de |d )?(train|rer)s?) ")
# une plainte ou un reproche à la forme de question n'est pas une demande d'information
REPROCHE = re.compile(r" (pourquoi|comment|dire|dites|serieux|normal que|vous trouvez|communi\w*|augment\w*|quand) ")


# des reproches qui ne demandent aucune réponse sur le trafic
CRITIQUE = re.compile(r" (comment (pouvez vous|vous pouvez|osez vous) (\w+ )?dire|pourquoi vous (n |ne )?\w+ pas (de|plus)) ")


# « prochain train ? » : aucune donnée en temps réel, donc une routine qui n'interroge pas l'IA
HORAIRE = re.compile(
    r" ((prochaine?s?|premier|dernier) (train|rer|depart|passage)s?|horaires?|"
    r"quelle heure (\w+ ){0,6}(train|rer|depart)|(train|rer|depart) (\w+ ){0,6}quelle heure|"
    r"(quand|dans combien de temps) (est ce qu(e )?)?(passe|part|arrive)\w*|"
    r"(passe|part|arrive)\w* (quand|dans combien de temps)) ")
# ce qui, dans la même question, demande autre chose ou signale un problème : à l'agent
PAS_HORAIRE = re.compile(r" (bus|navettes?|taxi|orlyval|rembours\w*|indemnis\w*|justificatif|bulletin|attestation|"
                         r"pourquoi|supprim\w*|annule\w*|retard\w*|normale?|reprend\w*|reprise|je vais arriver|"
                         r"j arrive|ecrans? d horaires|remis en service|point de depart) ")
DEMANDE = re.compile(r" (svp|stp|s il (vous|te) plait|quelle heure) ")


def asks_timetable(question, words):
    return bool(("?" in question or DEMANDE.search(words)) and HORAIRE.search(words) and not PANNE.search(words)
                and not PAS_HORAIRE.search(words) and not AUTRE_MOMENT.search(words))


def explicit_kind(question, words):
    """Le type quand la phrase le dit clairement, sinon None."""
    if DEMANDE_JUSTIFICATIF.search(words):
        return "justificatif"
    if PANNE.search(words):
        return "equipement"
    if words.startswith((" pourquoi ", " bonjour pourquoi ", " bonsoir pourquoi ")):
        return "pourquoi" if RETARD.search(words) else None
    if "?" in question and CIRCULE.search(words) and not REPROCHE.search(words):
        return "etat"
    return None


JUSTIFICATIF = ("Bonjour, je ne peux pas en délivrer. Au nord de Gare du Nord : bulletinsretard.transilien.com. "
                "Au sud : un agent RATP, le 3424 ou ratp.fr/contacts/client.")
# « réparé quand ? » reste une question d'équipement : la réponse est la même, on n'en sait rien
PERMIS = {"equipement": {"quand"}}

EQUIPEMENT = ("Bonjour, je n'ai pas d'information sur les équipements des gares, désolé. Pour signaler une panne, "
              "adressez-vous à un agent en gare.")


# --- reconnaître : le type de question, puis les gares -------------------------------------------------------

def question_type(question):
    """"etat", "quand", "pourquoi", "justificatif", "equipement", "horaire" ou None au moindre doute."""
    words = correcteur._words(question or "")
    if not question or PIEGE.search(words):
        return None
    if routine.recognize(question) or routine.general(question):
        return "etat"
    if routine.when_resumes(question):
        return "quand"
    if asks_timetable(question, words):
        return "horaire"
    if HORS_ROUTINE.search(words) or CRITIQUE.search(words):
        return None
    kind = explicit_kind(question, words) or tri.kind(question)[0]
    if kind not in BRIQUES:
        return None
    if kind == "etat":
        return None if routine.doubtful(question) else kind
    own = {kind} | PERMIS.get(kind, set())
    others = "|".join(pattern for subject, pattern in SUJETS.items() if subject not in own)
    return None if AUTRE_MOMENT.search(words) or re.search(rf" ({others}) ", words) else kind


def clear(question, kind):
    """La phrase dit elle-même de quoi elle parle."""
    if kind == "horaire" or (kind == "etat" and (routine.recognize(question) or routine.general(question))):
        return True
    if kind == "pourquoi":
        return routine.why_general(question)
    if kind == "quand":
        return routine.when_resumes(question)
    return explicit_kind(question, correcteur._words(question)) == kind


def read_stations(question, required):
    """Les arguments de etat_trafic, {} si aucune gare n'est nécessaire ni citée, None si c'est flou."""
    if correcteur.stations(question):
        return routine.recognize(question) or routine.stations_in(question)
    return None if required else {}


# --- répondre : chaque brique renvoie (texte, None) ou (None, raison du refus) -------------------------------

def _traffic(day, now, args, use):
    result = use("etat_trafic", **args)
    if any(a["concerne_aujourd_hui"] for a in result.get("greves_annoncees", [])):
        return None, "grève annoncée aujourd'hui"
    return result, None


def _state(day, now, args, use):
    return routine.answer(use("etat_trafic", **args))


def _single(result):
    """L'incident en cours, s'il n'y en a qu'un et que sa cause est lisible."""
    active = result["incidents_en_cours"]
    if len(active) != 1:
        return None, f"{len(active)} incidents en cours"
    if not routine._cause(active[0]):
        return None, "cause non lue dans le message"
    return active[0], None


def _why(day, now, args, use):
    result, refusal = _traffic(day, now, args, use)
    if refusal:
        return None, refusal
    if not result["incidents_en_cours"] and not result["termines_depuis_moins_d_1h"]:
        return f"Bonjour, à {result['heure']} je n'ai aucun incident signalé sur la ligne.", None
    incident, refusal = _single(result)
    if refusal:
        return None, refusal
    return f"Bonjour, incident signalé depuis {incident['depuis']} : {routine._cause(incident)}.", None


def _until(day, now, args, use):
    result, refusal = _traffic(day, now, args, use)
    if refusal:
        return None, refusal
    incident, refusal = _single(result)
    if refusal:
        return None, refusal
    usual = use("duree_habituelle", incident=incident["id"])
    if "erreur" in usual:
        # en direct, ne pas savoir est la réponse : le modèle, laissé seul ici, recopiait ses consignes
        if hasattr(day, "passages") and routine._cause(incident):
            return (f"Bonjour, je n'ai pas d'heure de reprise à vous donner pour l'incident signalé depuis "
                    f"{incident['depuis']} ({routine._cause(incident)})." + routine._suffix(incident, result["heure"])), None
        return None, usual["erreur"]
    return (f"Bonjour, je n'ai pas d'heure de reprise sûre. D'habitude, à ce stade, il reste entre "
            f"{usual['reste_min_bas']} et {usual['reste_haut']} min (une fois sur deux)."
            + routine._suffix(incident, result["heure"])), None


DEMO = "Cette démo rejoue une journée passée et je n'ai pas l'horaire"
VOIR = "Pour les horaires, voyez ratp.fr."


PREMIER_DERNIER = re.compile(r" (premier|dernier)s? (train|rer|depart|passage)")


def departure_station(question):
    """La gare de départ d'une demande d'horaire : celle qui suit « de » ou « depuis », sinon la seule qui n'est
    pas donnée comme destination. None si on ne sait pas."""
    words, found = correcteur._words(question), []
    for name, canonical in correcteur.NAMES:
        while name in words:
            position = words.index(name)
            before = words[:position].split()
            found.append((before[-1] if before else "", canonical))
            words = words[:position] + " " + "#" * (len(name) - 2) + " " + words[position + len(name):]
    for wanted in (("de", "depuis"), None):
        stations = {gare for link, gare in found
                    if (link in wanted if wanted else link not in ("vers", "pour", "direction", "jusqu"))}
        if len(stations) == 1:
            return stations.pop()
    return None


def _live_timetable(day, args, use):
    """En direct : les passages annoncés par PRIM, les messages de trafic passant avant."""
    station = args.get("gare")
    if not station:
        return "Bonjour, de quelle gare partez-vous ?", None
    if args.get("rang"):
        return f"Bonjour, je n'ai que les passages des prochaines heures. {VOIR}", None
    result = use("prochains_passages", gare=station)
    if "erreur" in result:
        return None, result["erreur"]
    parts = []
    for side in ("nord", "sud"):
        trains = result["passages"].get(side)
        if trains:
            parts.append(f"vers le {side}, " + " et ".join(
                f"{t['heure']} ({t['vers']}{', retardé' if t.get('retarde') else ''})" for t in trains))
        elif side in result["sens_interrompus"]:
            parts.append(f"vers le {side}, aucun train : trafic interrompu")
    if not parts:
        return None, "aucun passage annoncé"
    if result["sens_interrompus"] and not result["passages"]:
        return f"Bonjour, à {station}, le trafic est interrompu : je n'ai aucun train à vous annoncer.", None
    warning = ""
    if any(t.get("trajet_coupe_plus_loin") for trains in result["passages"].values() for t in trains):
        warning = " Attention, le trafic est interrompu plus loin sur la ligne."
    return f"Bonjour, à {station}, prochains trains annoncés : {' ; '.join(parts)}.{warning}", None


def _timetable(day, now, args, use):
    """Horaire théorique si la ligne va bien, sinon « je ne sais pas » avec l'état du trafic."""
    if hasattr(day, "passages"):
        return _live_timetable(day, args, use)
    result = use("etat_trafic", **({"depart": args["gare"]} if "gare" in args else {}))
    active, hour = result["incidents_en_cours"], result["heure"]
    if any(a["concerne_aujourd_hui"] for a in result.get("greves_annoncees", [])):
        state = "une grève est annoncée aujourd'hui"
    elif active:
        cause = routine._cause(active[0])
        state = f"un incident est en cours sur la ligne depuis {active[0]['depuis']}" + (f" ({cause})" if cause else "")
    else:
        state = None
    if state:
        return f"Bonjour, à {hour} {state}. {DEMO} réel. {VOIR}", None
    station, wanted = args.get("gare"), args.get("rang")
    found = station and (horaires.extremes(day.jour, station, wanted) if wanted else
                         horaires.prochains(day.jour, station, now.strftime("%H:%M")))
    if found:
        sides = " ; ".join(f"vers le {sens}, " + " et ".join(f"{h} ({end})" for h, end in found[sens])
                           for sens in ("nord", "sud") if sens in found)
        label = f"{wanted} départs, " if wanted else ""
        return (f"Bonjour, à {station}, {label}d'après l'horaire théorique (pas le temps réel) : {sides}. Je n'ai aucun "
                f"incident signalé à {hour}."), None
    if not station and (horaires.DOSSIER / f"{day.jour}.json").exists():
        return "Bonjour, de quelle gare partez-vous ?", None
    return f"Bonjour, à {hour} je n'ai aucun incident signalé sur la ligne. {DEMO}. {VOIR}", None


# « suites » : les appels d'outils de l'agent qui correspondent à la brique. La routine ne naît que si
# l'agent fait lui-même ces appels.
BRIQUES = {
    "etat": {"titre": "Ça circule ?", "gares": True, "suites": [("etat_trafic",)], "repondre": _state},
    "pourquoi": {"titre": "Pourquoi ?", "gares": False, "suites": [("etat_trafic",)], "repondre": _why},
    "quand": {"titre": "Ça reprend quand ?", "gares": False,
              "suites": [("etat_trafic", "duree_habituelle")], "repondre": _until},
    "justificatif": {"titre": "Justificatif de retard", "gares": False, "suites": [()],
                     "repondre": lambda *_: (JUSTIFICATIF, None)},
    "equipement": {"titre": "Équipement en panne", "gares": False, "suites": [()],
                   "repondre": lambda *_: (EQUIPEMENT, None)},
    # « directe » : servie sans période d'essai, l'agent n'ayant pas plus d'horaires qu'elle
    "horaire": {"titre": "Prochain train", "gares": False, "suites": [("etat_trafic",)], "repondre": _timetable,
                "directe": True},
}


def compute(kind, day, now, question):
    """Ce que la brique `kind` répondrait à cette question. None si elle ne sait pas la lire."""
    brick = BRIQUES[kind]
    # une réponse qui ne consulte rien ne dépend pas des gares citées, même nombreuses ou mal lues
    if kind == "horaire":
        station, rank = departure_station(question), PREMIER_DERNIER.search(correcteur._words(question))
        args = {**({"gare": station} if station else {}),
                **({"rang": rank[1] + "s"} if rank else {})}
    else:
        args = {} if brick["suites"] == [()] else read_stations(question, brick["gares"])
    # en direct seulement : sur une journée rejouée, les routines apprises restent ce qu'elles étaient
    if args is None and kind == "etat" and hasattr(day, "passages") and routine.general(question):
        args = {}
    if args is None:
        return None
    used = []

    def use(name, **arguments):
        result = outils.TOOLS[name](day, now, **arguments)
        used.append({"outil": name, "arguments": arguments, "resultat": result})
        return result

    try:
        text, refusal = brick["repondre"](day, now, args, use)
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        text, refusal = None, f"données inattendues : {type(error).__name__}"
    found = {"type": kind, "arguments": args, "consulte": used}
    return {**found, "refus": refusal} if refusal else {**found, "texte": text}


# --- juger : la routine dit-elle la même chose que l'agent, sans erreur ? -------------------------------------

def _stations_of(arguments):
    return {k: routine.ligne.station(str(v)) for k, v in arguments.items() if v and k in ("depart", "arrivee")}


def same_actions(kind, args, calls):
    """Vrai si l'agent a fait les mêmes appels, sur les mêmes gares."""
    if tuple(c["outil"] for c in calls) not in BRIQUES[kind]["suites"]:
        return False
    return all(_stations_of(c["arguments"]) == args for c in calls if c["outil"] == "etat_trafic")


def _facts_said(text):
    low = correcteur.plain(text)
    rest = re.sub(correcteur.NONE, " ", low)            # « aucune perturbation » n'annonce pas une perturbation
    return {"rien": bool(re.search(correcteur.NONE, low)), "coupe": bool(re.search(correcteur.STOPPED, rest)),
            "perturbe": bool(re.search(correcteur.SLOW, rest)),
            "causes": {c for c, pattern in correcteur.CAUSES.items() if re.search(pattern, low)},
            "contacts": {c for c in ("transilien", "3424", "ratp.fr") if c in low},
            "ignore": bool(re.search(correcteur.UNKNOWN, low)),
            "nombres": {v for m in correcteur.MINUTES.finditer(low) for v in m.groups() if v}}


def disagreement(kind, mine, theirs):
    """La première différence de fond entre les deux réponses, ou None. La formulation ne compte pas."""
    a, b = _facts_said(mine), _facts_said(theirs)
    if kind == "etat":
        for key, label in (("coupe", "interruption"), ("perturbe", "perturbation"), ("rien", "rien à signaler")):
            if a[key] != b[key] and not (key == "perturbe" and a["coupe"] and b["coupe"]):
                return label
        if a["causes"] and b["causes"] and not a["causes"] & b["causes"]:
            return "cause"
    elif kind == "pourquoi":
        if a["causes"] != b["causes"] or a["rien"] != b["rien"]:
            return "cause"
    elif kind == "quand":
        if not a["nombres"] <= b["nombres"]:
            return "durée"
    elif kind == "justificatif":
        if not a["contacts"] & b["contacts"]:
            return "démarche"
    elif kind == "equipement" and not b["ignore"]:
        return "l'agent ne dit pas qu'il ne sait pas"
    return None


def faults(day, now, question, mine, text):
    """Les fautes de fait vues par le correcteur, au vu de ce qui était connu à `now`."""
    args, kind = mine["arguments"], mine["type"]
    scenario = {"question": question, "genre": {"equipement": "équipement"}.get(kind, kind)}
    if kind == "etat" and args:
        scenario.update(genre="trajet" if "arrivee" in args else "gare", gare=args["depart"],
                        vers=args.get("arrivee", ""))
    elif args:
        scenario["gare"] = args.get("depart", "")
    # « depuis 25/12 à 03:00 » dit le passé : sans la date, le correcteur y lirait une heure à venir
    item = {"heure": now.strftime("%H:%M"), "instant": now.isoformat(sep=" "), "type": "question",
            "question": question, "texte": re.sub(r"depuis \d\d/\d\d à \d\d:\d\d", "depuis", text)}
    # les faits seulement : noter la suite de la journée demande une heure de fin, qu'une journée en direct n'a pas
    return [why for _, why in correcteur.facts(day, now, correcteur.Known(day, now), item, scenario)]


def judge(day, now, question, mine, agent_text, calls):
    """(verdict, détail) : « juste », « faute » (la routine se trompe), « désaccord », ou (None, None) quand
    on ne peut rien en tirer (autres actions, ou c'est l'agent qui se trompe)."""
    if not same_actions(mine["type"], mine["arguments"], calls):
        return None, None
    wrong = faults(day, now, question, mine, mine["texte"])
    if wrong:
        return "faute", wrong[0]
    gap = disagreement(mine["type"], mine["texte"], agent_text)
    if gap is None:
        return "juste", ""
    if faults(day, now, question, mine, agent_text):
        return None, None
    return "désaccord", gap


# --- le registre ----------------------------------------------------------------------------------------------

class Habitudes:
    """Ce que le système a appris. path=None : rien n'est écrit sur disque.

    ecrites=True (service en ligne) : toutes les briques écrites à la main répondent d'emblée, sans période
    d'essai. Le service ne garde rien d'un démarrage à l'autre, il n'apprendrait jamais."""

    def __init__(self, path=None, ecrites=False):
        self.ecrites = ecrites
        self.path = Path(path) if path else None
        data = json.loads(self.path.read_text(encoding="utf-8")) if self.path and self.path.exists() else {}
        # le fichier ne peut désigner que des briques existantes
        self.routines = {k: v for k, v in data.get("routines", {}).items() if k in BRIQUES}
        self.journal = data.get("journal", [])
        self.pending = None

    def status(self, kind):
        return self.routines.get(kind, {}).get("etat")

    def save(self):
        if self.path:
            self.path.parent.mkdir(exist_ok=True)
            # écrit à côté puis renommé : le service en ligne répond à plusieurs visiteurs à la fois
            draft = self.path.with_name(f"{self.path.name}.{os.getpid()}.{threading.get_ident()}")
            draft.write_text(json.dumps({"routines": self.routines, "journal": self.journal},
                                        ensure_ascii=False, indent=1), encoding="utf-8")
            draft.replace(self.path)

    def _log(self, now, kind, event, why=""):
        self.journal.append({"instant": now.isoformat(sep=" "), "routine": kind, "evenement": event, "detail": why})

    def _retire(self, now, kind, why):
        self.routines[kind]["etat"] = "retirée"
        self._log(now, kind, "retirée", why)

    def propose(self, day, now, trigger):
        """Même rôle que routine.propose. « servir » : publier la réponse sans appeler l'agent."""
        self.pending = None
        question = trigger.get("question") if trigger.get("type") == "question" else None
        kind = question_type(question)
        mine = kind and compute(kind, day, now, question)
        if not mine:
            return None
        self.pending = mine
        found = {"reconnue_par": f"habitude « {BRIQUES[kind]['titre']} »", "consulte": mine["consulte"]}
        entry = self.routines.get(kind)
        if "refus" in mine:
            return {**found, "refus": mine["refus"]}
        found["texte"] = mine["texte"]
        if self.ecrites:
            self.pending = None
            # sans essai préalable, seules les tournures nettes sont servies, pas les suppositions du tri appris ;
            # et une faute vue par le correcteur renvoie la question à l'agent, comme pour une routine active
            if not clear(question, kind):
                return {**found, "servir": False}
            wrong = not BRIQUES[kind].get("directe") and faults(day, now, question, mine, mine["texte"])
            return {**found, "servir": not wrong}
        if BRIQUES[kind].get("directe"):
            self.pending = None
            entry = self.routines.setdefault(kind, {"etat": "active", "essais": [], "appels": [], "reconnues": 0,
                                                    "servies": 0, "appels_evites": 0, "appels_par_reponse": 0})
            if entry["etat"] != "active":
                return {**found, "servir": False}
            entry["reconnues"] += 1
            entry["servies"] += 1
            self.save()
            return {**found, "servir": True}
        if not entry or entry["etat"] != "active":
            return {**found, "servir": False}
        wrong = faults(day, now, question, mine, mine["texte"])
        if wrong:                                       # elle allait publier une faute : retirée, l'agent répond
            self._retire(now, kind, wrong[0])
            self.save()
            return {**found, "servir": False}
        entry["reconnues"] += 1
        if entry["reconnues"] % CONTROLE == 0:
            return {**found, "servir": False}
        entry["servies"] += 1
        entry["appels_evites"] += entry["appels_par_reponse"]
        self.pending = None
        self.save()
        return {**found, "servir": True}

    def observe(self, day, now, question, agent_text, calls, model_calls):
        """À appeler après une réponse de l'agent : essaie, active ou retire la routine concernée."""
        mine, self.pending = self.pending, None
        if not mine or "texte" not in mine or not model_calls:
            return
        kind = mine["type"]
        entry = self.routines.get(kind)
        if entry and entry["etat"] == "retirée":
            return
        seen = {(t["instant"], t["question"]) for t in entry["essais"]} if entry else set()
        if (now.isoformat(sep=" "), question) in seen and entry["etat"] != "active":
            return                                      # le même message rejoué n'est pas un nouvel essai
        verdict, why = judge(day, now, question, mine, agent_text, calls)
        if verdict is None:
            return
        if not entry:
            entry = self.routines[kind] = {"etat": "observée", "essais": [], "appels": [], "reconnues": 0,
                                           "servies": 0, "appels_evites": 0, "appels_par_reponse": 0}
        entry["essais"].append({"instant": now.isoformat(sep=" "), "question": question, "verdict": verdict,
                                "detail": why, "agent": agent_text, "routine": mine["texte"]})
        entry["appels"].append(model_calls)
        entry["appels_par_reponse"] = round(median(entry["appels"]))
        verdicts = [t["verdict"] for t in entry["essais"]]
        if entry["etat"] == "active":
            if verdict != "juste":
                self._retire(now, kind, f"contrôle : {why}")
        else:
            if entry["etat"] == "observée" and len(verdicts) >= VUES:
                entry["etat"] = "essai"
                self._log(now, kind, "proposée", f"{len(verdicts)} réponses avec les mêmes actions")
            if "faute" in verdicts:
                self._retire(now, kind, why or "faute pendant l'essai")
            elif verdicts.count("désaccord") >= DESACCORDS:
                self._retire(now, kind, f"{DESACCORDS} désaccords avec l'agent")
            elif verdicts[-ESSAIS:] == ["juste"] * ESSAIS:
                entry["etat"] = "active"
                self._log(now, kind, "activée", f"{ESSAIS} essais justes d'affilée")
        self.save()

    def summary(self):
        lines = []
        for kind, r in self.routines.items():
            verdicts = [t["verdict"] for t in r["essais"]]
            if BRIQUES[kind].get("directe"):
                lines.append(f"- {BRIQUES[kind]['titre']} : écrite à la main, {r['servies']} réponses sans IA")
                continue
            lines.append(f"- {BRIQUES[kind]['titre']} : {r['etat']}, {verdicts.count('juste')} essais justes sur "
                         f"{len(verdicts)}, {r['servies']} réponses sans IA, environ {r['appels_evites']} appels évités")
        return "\n".join(lines) or "- aucune habitude repérée"
