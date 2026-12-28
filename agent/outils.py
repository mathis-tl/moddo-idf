"""Les outils de l'agent. Chacun ne voit que ce qui était connu à l'instant du rejeu."""
import json
import re
from datetime import datetime, timedelta
from pathlib import Path
from statistics import quantiles

import ligne

DATA = Path(__file__).resolve().parent / "data/journee.json"
STRIKES = DATA.parent / "greves.json"
RECENT = timedelta(minutes=60)
SERVICE_START = timedelta(hours=4)      # avant 4 h, on est encore dans la journée de la veille


def when(value):
    return datetime.fromisoformat(value)


class Day:
    def __init__(self, data):
        self.jour, self.incidents, self.historique = data["jour"], data["incidents"], data["historique"]
        self.greves = data.get("greves")
        if self.greves is None:
            self.greves = json.loads(STRIKES.read_text(encoding="utf-8"))["annonces"] if STRIKES.exists() else []

    def strikes(self, now):
        """Annonces déjà publiées à l'instant `now` et qui concernent aujourd'hui ou plus tard.
        Pour des mêmes jours, seule la dernière version est gardée."""
        today, latest = (now - SERVICE_START).date().isoformat(), {}
        for item in sorted(self.greves, key=lambda a: a["vu_a"]):
            if when(item["vu_a"]) <= now and max(item["jours"]) >= today:
                latest[tuple(item["jours"])] = item
        return list(latest.values())

    @classmethod
    def load(cls, path=DATA):
        return cls(json.loads(Path(path).read_text(encoding="utf-8")))

    def known(self, now):
        """(incident, dernier état vu, fin si elle est déjà connue)."""
        for i in self.incidents:
            states = [s for s in i["etats"] if when(s["vu_a"]) <= now]
            if states:
                yield i, states[-1], when(i["fin"]) if i["fin"] and when(i["fin"]) <= now else None


def summary(incident, state):
    motif = re.search(r"Motif\s*:\s*(.+?)\.?$", state["texte"])
    found = {"id": incident["id"], "titre": state["titre"],
             "message": state["texte"].split(" Pour plus d'informations")[0],
             "motif": motif.group(1) if motif else None,
             "depuis": incident.get("depuis_affiche") or incident["debut"][11:16]}
    if not state.get("sans_fin"):               # en direct, « jusqu'à nouvel ordre » : aucune heure à citer
        found["fin_affichee_par_l_operateur"] = state["fin_prevue"][11:16]
    return found


def passed(shown, hour):
    """Une heure "HH:MM" du jour de service déjà dépassée à `hour`."""
    return "04:00" <= shown <= hour


LECTURE_HEURES = ("interruption_annoncee_jusqu_a : fin annoncée de la seule interruption, le trafic peut rester perturbé "
                  "ensuite. fin_affichee_par_l_operateur : fin de l'incident entier. Pour un trajet interrompu ou une "
                  "question sur la reprise, donne les deux en une seule phrase courte, sans garantie, par exemple : interruption "
                  "annoncée jusqu'à HHhMM, fin d'incident à HHhMM, sans garantie.")


# la phrase des bus, avec sa liste de tronçons, jusqu'à la phrase suivante
BUS = re.compile(r"[^.!?]*\b[Bb]us\b.*?(?:[.!?]|(?=Consultez|Motif ?:)|$)", re.S)


_AILLEURS = "la coupure est ailleurs sur la ligne, pas sur ce trajet : "
_SANS_BUS = ". Ne parle ni de bus ni d'autre moyen de transport"
LECTURE_AILLEURS = {
    "perturbé": _AILLEURS + "dis que le trajet n'est pas coupé, mais que le trafic y est annoncé perturbé à cause "
                "de cette coupure, avec des retards possibles" + _SANS_BUS,
    "rien de signalé": _AILLEURS + "dis qu'aucun incident n'est annoncé sur ce trajet, et signale la coupure, qui "
                       "peut provoquer des retards" + _SANS_BUS,
}


def etat_trafic(day, now, depart=None, arrivee=None):
    active, finished, texts = [], [], []
    for incident, state, end in day.known(now):
        if end is None:
            item = summary(incident, state)
            until = ligne.interruption_end(state["texte"])
            if until and not passed(until, f"{now:%H:%M}"):   # absent sinon : moins de tokens
                item.update(interruption_annoncee_jusqu_a=until, lecture_des_heures=LECTURE_HEURES)
            active.append(item)
            texts.append(state.get("troncons") or state["texte"])
        elif now - end <= RECENT:
            # ni message ni fin affichée : un vrai modèle les avait relus comme un incident encore en cours
            done = summary(incident, state)
            finished.append({"id": done["id"], "statut": "terminé", "motif": done["motif"], "depuis": done["depuis"],
                             "termine_a": end.strftime("%H:%M")})
    result = {"heure": now.strftime("%H:%M"), "incidents_en_cours": active, "termines_depuis_moins_d_1h": finished}
    today = (now - SERVICE_START).date()
    strikes = [{"jours": [f"{when(d):%d/%m}" for d in a["jours"]],
                "concerne_aujourd_hui": today.isoformat() in a["jours"],
                "titre": a["titre"], "message": a["texte"]} for a in day.strikes(now)]
    if strikes:                                 # absent quand aucune annonce : moins de tokens
        result["greves_annoncees"] = strikes
    if bool(depart) != bool(arrivee):          # une seule gare, sans direction : les deux sens
        a = ligne.station(depart or arrivee)
        result["gare"] = ({"gare": a, "etat_par_sens": ligne.station_status(a, texts)} if a
                          else {"erreur": "gare non reconnue", "gare": depart or arrivee})
    elif depart:
        a, b = ligne.station(depart), ligne.station(arrivee)
        result["trajet"] = ({"depart": a, "arrivee": b, "etat": ligne.journey_status(a, b, texts)} if a and b
                            else {"erreur": "gare non reconnue", "depart": depart, "arrivee": arrivee})
        # en direct seulement (le cache des journées rejouées reste valable) : « interrompu » sur un trajet était
        # lu comme « coupé de bout en bout »
        if hasattr(day, "passages") and result["trajet"].get("etat") == "interrompu":
            cut = [leg for leg in ligne.path(a, b) if ligne.journey_status(*leg, texts) == "interrompu"]
            if cut and (cut[0][0], cut[-1][1]) != (a, b):
                result["trajet"].update(
                    interrompu_seulement_entre=[cut[0][0], cut[-1][1]],
                    lecture="seule cette portion du trajet est coupée : nomme-la, et ne dis pas que tout le trajet l'est")
        # les bus de remplacement ne servent qu'à qui traverse la coupure : sinon le modèle les conseillait quand même
        if hasattr(day, "passages") and result["trajet"].get("etat", "interrompu") != "interrompu":
            for item in active:
                item["message"] = BUS.sub("", item["message"]).strip()
            # « perturbé » seul laissait croire que l'incident était sur le trajet (Châtelet → Aulnay, coupure au sud)
            if any("interrompu" in item["message"].lower() for item in active):
                result["trajet"].update(coupure_ailleurs=True, lecture=LECTURE_AILLEURS.get(
                    result["trajet"]["etat"], LECTURE_AILLEURS["rien de signalé"]))
    return result


def prochains_passages(day, now, gare):
    name = ligne.station(gare)
    if not name:
        return {"erreur": "gare non reconnue", "gare": gare}
    if not hasattr(day, "passages"):
        return {"erreur": "pas de temps réel sur une journée rejouée"}
    try:
        return day.passages(name, now)
    except Exception as error:          # PRIM muet ou réponse inattendue : l'agent dit qu'il ne sait pas
        return {"erreur": f"horaires indisponibles : {type(error).__name__}"}


LARGEUR_MAX = 120      # min. Au-delà, les cas comparables sont trop dispersés pour donner un ordre de grandeur


def estimation(historique, cause, ecoule):
    """(cause comparée, nombre de cas, bas, médiane, haut) du temps restant en minutes, ou None s'il y a trop
    peu de cas. « bas » et « haut » encadrent la moitié des cas."""
    left = [m - ecoule for f, m in historique if f == cause and m > ecoule]
    if len(left) < 10:
        cause, left = "toutes causes", [m - ecoule for _, m in historique if m > ecoule]
    if len(left) < 10:
        return None
    return (cause, len(left), *(5 * round(q / 5) for q in quantiles(left, n=4)))


def duree_habituelle(day, now, incident):
    """Temps restant habituel, parmi les incidents passés qui avaient duré au moins aussi longtemps.
    Se tait ("erreur") quand ces cas ne permettent pas un ordre de grandeur. Voir modele/evaluer_agent.py."""
    for item, _, end in day.known(now):
        if item["id"] == incident and end is None:
            break
    else:
        return {"erreur": "aucun incident en cours avec cet identifiant"}
    elapsed = (now - when(item["debut"])).total_seconds() / 60
    found = estimation(day.historique, item["famille"], elapsed)
    if found is None:
        return {"erreur": "pas d'estimation fiable : trop peu de cas comparables"}
    cause, cases, low, mid, high = found
    if high - low > LARGEUR_MAX:
        return {"erreur": "pas d'estimation fiable : les pannes comparables ont duré des temps trop différents. "
                          "Ne donne aucune durée ; la fin affichée par l'opérateur reste citable"}
    return {"cause_comparee": cause, "cas_comparables": cases, "deja_ecoule_min": round(elapsed),
            "reste_min_bas": low, "reste_median": mid, "reste_haut": high,
            # les heures sont calculées ici : le modèle s'était trompé en les calculant lui-même
            "fin_habituelle_entre": [(now + timedelta(minutes=m)).strftime("%H:%M") for m in (low, high)],
            "lecture": "la moitié des cas comparables se sont terminés entre ces deux heures ; c'est une "
                       "statistique sur le passé, pas une annonce de l'opérateur ni une promesse"}


def _spec(name, description, properties, required=()):
    return {"type": "function", "function": {"name": name, "description": description, "parameters": {
        "type": "object", "properties": {k: {"type": "string" if k in required else ["string", "null"],   # Groq vérifie
                                            "description": v} for k, v in properties.items()},
        "required": list(required)}}}


SPECS = [
    _spec("etat_trafic", "Incidents connus maintenant sur le RER B. Avec deux gares : état du trajet. Avec une seule : état depuis "
          "cette gare dans les deux sens. Donne aussi les grèves déjà annoncées.",
          {"depart": "gare de départ", "arrivee": "gare d'arrivée"}),
    _spec("duree_habituelle", "Temps restant habituel d'un incident en cours, d'après les incidents passés.",
          {"incident": "identifiant donné par etat_trafic, ex. I2"}, ["incident"]),
    _spec("publier", "Publie le message dans le fil. Termine le tour.", {"texte": "message à publier"}, ["texte"]),
]
TOOLS = {"etat_trafic": etat_trafic, "duree_habituelle": duree_habituelle, "prochains_passages": prochains_passages}
# en direct seulement : les journées rejouées n'ont pas ce temps réel (et leur cache de réponses reste valable)
SPECS_DIRECT = SPECS[:-1] + [
    _spec("prochains_passages", "Prochains trains annoncés en temps réel dans une gare du RER B, par sens.",
          {"gare": "gare de départ"}, ["gare"]), SPECS[-1]]
