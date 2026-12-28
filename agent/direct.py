"""L'agent sur le trafic du moment, avec les données PRIM d'Île-de-France Mobilités.

python3 direct.py "Prochain train à Antony ?"          faux LLM (les routines répondent quand elles le peuvent)
LLM_MODEL=... python3 direct.py "Ça circule de Massy à Châtelet ?"

Clé : PRIM_API_KEY, ou aucune si un proxy l'ajoute à l'en-tête « apikey ». Les réponses de PRIM sont gardées
quelques instants en mémoire : le quota peut être partagé avec d'autres applications.

Les messages de trafic passent toujours avant les horaires : PRIM peut annoncer des trains « à l'heure » dans
une gare dont le trafic est interrompu."""
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import ligne
import outils
from extraire_horaires import position

sys.path.append(str(Path(__file__).resolve().parent.parent / "reconstruction"))
from causes import group_of  # noqa: E402

DATA = Path(__file__).resolve().parent / "data"
PRIM = "https://prim.iledefrance-mobilites.fr/marketplace"
LIGNE = "C01743"
PARIS = ZoneInfo("Europe/Paris")
DUREE_CACHE = {"trafic": 120, "passages": 30}        # secondes
SANS_FIN = timedelta(hours=24)                       # au-delà, « jusqu'à nouvel ordre » : aucune heure à citer
GREVE = re.compile(r"\bgr[eè]ve|pr[eé]avis|mouvement social", re.IGNORECASE)
_GARDE = {}


class PrimIndisponible(Exception):
    """PRIM n'a pas répondu. On ne le confond jamais avec « aucun incident »."""


def lire(chemin, genre):
    """La réponse JSON de PRIM, relue en mémoire tant qu'elle est récente."""
    now = time.monotonic()
    if chemin in _GARDE and now - _GARDE[chemin][0] < DUREE_CACHE[genre]:
        return _GARDE[chemin][1]
    request = urllib.request.Request(f"{PRIM}/{chemin}", headers={
        "apikey": os.environ.get("PRIM_API_KEY", "cle-fournie-par-le-proxy"), "accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            found = json.load(response)
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        raise PrimIndisponible(str(error)) from error
    _GARDE[chemin] = (now, found)
    return found


def maintenant():
    """L'heure de Paris, sans fuseau, comme dans les messages de PRIM."""
    return datetime.now(PARIS).replace(tzinfo=None, microsecond=0)


def _date(value):
    return datetime.strptime(value, "%Y%m%dT%H%M%S")


def _texte(message):
    plain = html.unescape(re.sub(r"<[^>]+>", " ", message or "")).replace("\xa0", " ")
    return " ".join(plain.split())


def _gares():
    return json.loads((DATA / "gares_prim.json").read_text(encoding="utf-8"))["gares"]


def _portions(disruption, texte):
    """Une phrase que ligne.py sait lire, tirée des tronçons donnés par PRIM, pour un message qu'il ne sait pas
    lire. La gravité de PRIM ne distingue pas une interruption : seul le texte le dit."""
    if ligne.impacts(texte):
        return None
    zones = {zone: name for name, (_, zone) in _gares().items()}
    niveau = "interrompu" if re.search(r"interrompu|interruption", f"{disruption.get('title', '')} {texte}",
                                       re.IGNORECASE) else "perturbé"
    found = []
    for section in disruption.get("impactedSections") or []:
        start, end = (zones.get(section[k]["id"].split(":")[-1]) for k in ("from", "to"))
        if start and end:
            found.append(f"{niveau} entre {start} et {end}.")
    return " ".join(dict.fromkeys(found)) or None


def messages(bulk):
    """Les messages de trafic du RER B, avec leurs périodes d'application."""
    lines = [x for x in bulk.get("lines", []) if x["id"].endswith(LIGNE)]
    wanted = {i for x in lines for o in x["impactedObjects"] for i in o["disruptionIds"]}
    for d in bulk["disruptions"]:
        if d["id"] in wanted:
            texte = _texte(d.get("message"))
            yield {"id": d["id"], "titre": d.get("title", ""), "texte": texte, "troncons": _portions(d, texte),
                   "gravite": d.get("severity"), "maj": _date(d["lastUpdate"]),
                   "periodes": [(_date(p["begin"]), _date(p["end"])) for p in d["applicationPeriods"]]}


def periode(message, instant):
    return next(((start, end) for start, end in message["periodes"] if start <= instant < end), None)


class JourEnDirect(outils.Day):
    """La journée d'aujourd'hui vue par les mêmes outils que les journées rejouées : seuls les messages en cours
    deviennent des incidents. Un travail prévu cette nuit n'est pas une coupure maintenant."""

    def __init__(self, bulk, now, lecture=lire):
        self.lecture = lecture
        self.messages = list(messages(bulk))
        incidents, greves = [], []
        for m in self.messages:
            if GREVE.search(f"{m['titre']} {m['texte']}"):
                greves.append({"vu_a": str(min(m["maj"], now)), "titre": m["titre"], "texte": m["texte"],
                               "jours": sorted({d.date().isoformat() for p in m["periodes"] for d in p})})
                continue
            active = periode(m, now)
            if not active:
                continue
            start, end = active
            motif = re.search(r"Motif\s*:\s*(.+?)\.?$", m["texte"])
            state = {"vu_a": str(min(m["maj"], now)), "titre": m["titre"], "texte": m["texte"],
                     "gravite": m["gravite"], "fin_prevue": str(end), "sans_fin": end - now > SANS_FIN}
            if m["troncons"]:
                state["troncons"] = m["troncons"]
            incident = {"id": f"I{len(incidents) + 1}", "debut": str(start), "fin": None, "type_fin": None,
                        "famille": group_of(motif.group(1) if motif else None, m["titre"]), "etats": [state]}
            if start.date() != now.date():
                incident["depuis_affiche"] = f"{start:%d/%m} à {start:%H:%M}"
            incidents.append(incident)
        history = json.loads((DATA / "journee.json").read_text(encoding="utf-8"))["historique"]
        super().__init__({"jour": now.date().isoformat(), "incidents": incidents, "historique": history,
                          "greves": greves})

    @classmethod
    def charger(cls, now, lecture=lire):
        return cls(lecture("disruptions_bulk/disruptions/v2", "trafic"), now, lecture)

    def _textes(self, instant):
        return [m["troncons"] or m["texte"] for m in self.messages
                if periode(m, instant) and not GREVE.search(f"{m['titre']} {m['texte']}")]

    def passages(self, gare, now, combien=2):
        """Les prochains trains annoncés à `gare`, par sens, après lecture des messages de trafic."""
        stations = _gares()
        point = stations[gare][0]
        names = {ident: name for name, pair in stations.items() for ident in pair}
        reply = self.lecture(f"stop-monitoring?MonitoringRef=STIF:StopArea:SP:{point}:", "passages")
        visits = reply["Siri"]["ServiceDelivery"]["StopMonitoringDelivery"][0]["MonitoredStopVisit"]
        found, cancelled = {"nord": [], "sud": []}, 0
        for visit in visits:
            journey = visit["MonitoredVehicleJourney"]
            call = journey["MonitoredCall"]
            raw = call.get("ExpectedDepartureTime")
            if LIGNE not in journey["LineRef"]["value"] or call.get("DepartureBoardingActivity") == "noBoarding":
                continue
            ident = journey.get("DestinationRef", {}).get("value", "").rstrip(":").split(":")[-1]
            end = names.get(ident) or ligne.station((journey.get("DestinationName") or [{}])[0].get("value"))
            if not end or end == gare:
                continue
            raw = raw or call.get("AimedDepartureTime")
            if not raw:
                continue
            when = datetime.fromisoformat(raw.replace("Z", "+00:00")).astimezone(PARIS).replace(tzinfo=None)
            if when < now:
                continue
            if call.get("DepartureStatus") == "cancelled":
                cancelled += 1
                continue
            texts = self._textes(when)                  # à l'heure du train : des travaux peuvent commencer avant
            route = ligne.path(gare, end)
            if ligne.journey_status(*route[0], texts) == "interrompu":       # il ne peut pas quitter la gare
                continue
            train = {"heure": f"{when:%H:%M}", "vers": end}
            if call.get("DepartureStatus") == "delayed":
                train["retarde"] = True
            if ligne.journey_status(gare, end, texts) == "interrompu":
                train["trajet_coupe_plus_loin"] = True
            found["nord" if position(end) > position(gare) else "sud"].append((when, train))
        sides = {side: [t for _, t in sorted(trains, key=lambda x: x[0])][:combien]
                 for side, trains in found.items() if trains}
        status = ligne.station_status(gare, self._textes(now))
        result = {"heure": f"{now:%H:%M}", "gare": gare, "passages": sides,
                  "sens_interrompus": [s for s, state in status.items() if state == "interrompu" and s not in sides],
                  "lecture": "annonces temps réel d'Île-de-France Mobilités, susceptibles de changer"}
        if cancelled:
            result["trains_supprimes_annonces"] = cancelled
        return result


def repondre(question, day=None, now=None, records=None, model=None, before_model=None):
    """(texte, origine) : un tour de l'agent sur le trafic du moment."""
    import cerveaux
    import graphe
    import habitudes
    import preparation
    import routine
    from agent import turn

    now = now or maintenant()
    day = day or JourEnDirect.charger(now)
    records = [] if records is None else records
    if routine.strike(question):
        text = routine.strike_answer(day, now)
        records.append({"genre": "routine", "mode": "appris", "servie": True, "texte": text,
                        "reconnue_par": "réponse écrite « Grève »"})
        return text, "routine"
    asked, gare = routine.bus_question(question)
    text = routine.bus_answer(day, now, gare) if asked else None
    if text:
        records.append({"genre": "routine", "mode": "appris", "servie": True, "texte": text,
                        "reconnue_par": "réponse écrite « Bus de remplacement »"})
        return text, "routine"
    model = cerveaux.ready(model or cerveaux.from_env(), specs=outils.SPECS_DIRECT)
    # un visiteur attend : les réponses écrites servent d'emblée, et l'état du trafic est lu avant d'appeler
    # le modèle, qui n'a alors le plus souvent qu'à écrire
    graph = graphe.build(day, model, records.append, "appris", habitudes.Habitudes(ecrites=True),
                         preparation.EnDirect(), before_model=before_model, texte_libre=True)
    text, _, origin, _, _ = turn(graph, now, {"type": "question", "question": question}, system=cerveaux.SYSTEM_DIRECT)
    if origin == "routine":
        return text, origin
    known = [f"{s['titre']} {s['texte']}" for i in day.incidents for s in i["etats"]]
    known += [f"{a['titre']} {a['texte']}" for a in day.strikes(now)]
    return propre(text, " ".join([*known, question])), origin


PHRASES_MAX = 3
# une autre façon de se déplacer : à ne garder que si un message de trafic la cite
TRANSPORTS = re.compile(r"\b(bus|navettes?|métro|tramways?|trams?|taxis?|vtc|noctilien|covoiturage|vélib|rer [acde])\b")
NIE = re.compile(r"\b(aucune?|pas|ni|sans)\b")
SUPPOSE = re.compile(r"\b(peut|pourrait)\b.{0,30}\b(être (dû|due|lié|liée)|venir d|s'expliquer)")
CONSIGNE = re.compile(r"\bdis-le\b|\bidentifiant\b|\binvite à\b")
# les formules qui n'apprennent rien : les premières à partir quand la réponse est trop longue
REMPLISSAGE = re.compile(r"^(merci de |veuillez )?(consult|vérifie|suivez|renseignez|privilégiez|limitez|pour (plus|connaître|les))")


def phrases(texte):
    return [p for p in re.split(r"(?<=[.!?])\s+(?=[A-ZÀ-Ý])", texte) if p]


def propre(texte, source=""):
    """Sans la réflexion, le modèle suit moins bien ses règles. Le code retire les symboles d'annonce, les
    identifiants internes, les phrases qui ajoutent ce qu'aucun message ne dit, puis raccourcit.

    source : les messages de trafic connus et la question."""
    texte = re.sub(r"[\u26a0\u2705\u274c]\ufe0f?", "", texte)
    texte = re.sub(r"\b([Ii]ncidents?) I\d+(?:(?:, | et )I\d+)*\b", r"\1", texte)
    said = source.lower().replace("’", "'")

    def unsourced(sentence):
        low = sentence.lower().replace("’", "'")
        added = any(m.group() not in said for m in TRANSPORTS.finditer(low)) and not NIE.search(low)
        return added or bool(SUPPOSE.search(low) or CONSIGNE.search(low))

    kept = [p for p in phrases(" ".join(texte.split())) if not unsourced(p)]
    if not kept:                        # plutôt la réponse telle quelle que rien
        return " ".join(texte.split())
    if len(kept) > 2:
        kept = [p for i, p in enumerate(kept) if not i or not REMPLISSAGE.search(p.lower())]
    return " ".join(kept[:PHRASES_MAX])


def main(question):
    try:
        text, origin = repondre(question)
    except PrimIndisponible as error:
        raise SystemExit(f"PRIM ne répond pas, je ne peux rien dire sur le trafic : {error}") from error
    print(f"{maintenant():%H:%M} [{origin}] {text}")


if __name__ == "__main__":
    main(" ".join(sys.argv[1:]) or "Ça circule ?")
