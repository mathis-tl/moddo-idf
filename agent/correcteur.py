"""Le correcteur : note une réponse de l'agent après coup, par du code.

Il sépare deux choses :
- une faute : la réponse est fausse au vu de ce qui était connu à l'heure où elle a été écrite ;
- un démenti : la réponse était raisonnable, la suite de la journée l'a contredite. Ce n'est pas une faute.

Lui seul lit la suite. L'agent ne l'importe pas et rien de ce qu'il calcule ne lui revient.
Les vérifications lisent du français avec des motifs : elles peuvent manquer une faute ou en voir une à tort."""
import re
import unicodedata
from datetime import datetime, timedelta

import ligne
import outils

# causes reconnues dans une réponse : plus strictes que les familles, pour éviter les faux positifs
CAUSES = {
    "signalisation": r"signalisation|aiguillage",
    "malaise": r"malaise",
    "grève": r"grève|mouvement social",
    "bagage oublié": r"bagage|colis|affaires? oubli|objet suspect",
    "accident de personne": r"accident (grave )?(de )?(personne|voyageur)|accident grave",
    "panne de train": r"panne (d'un|du|de) train|train en panne|matériel roulant",
    "panne électrique": r"panne électrique|alimentation électrique|caténaire|panne d'alimentation",
    "personnes sur les voies": r"(personnes?|individus?) sur les voies",
    "signal d'alarme": r"signal d'alarme",
    "incendie": r"incendie|fumée",
    "météo": r"météo|neige|intempéries|orage|canicule",
    "travaux": r"travaux",
    "police": r"police|forces de l'ordre|malveillance|vandalisme",
}
# « CDG 2 : » n'est pas 2 heures : après « : » les minutes sont obligatoires
TIME = re.compile(r"\b([01]?\d|2[0-3])(?:\s?h\s?([0-5]\d)?|:([0-5]\d))(?![\w/])")
MINUTES = re.compile(r"\b(\d+)(?:\s*(?:et|à|-)\s*(\d+))?\s*(?:min\b|minutes?)")
HEDGE = r"affich|annonc|prévu|estim|habitu|comparable|sans garantie|pas garanti|garantie|jusqu|statisti|moitié|environ|" \
        r"une fois sur deux|en principe|probabl|selon|devrait"
NONE = r"rien de signalé|aucun (incident|problème|souci)|pas d'(incident|interruption)|aucune (perturbation|interruption)|" \
       r"pas de (perturbation|problème|souci)|(circule|roule)(nt)? normalement|trafic (est )?normal"
STOPPED = r"interrompu|interruption|aucun train|(circulent|passent) (pas|plus)"
SLOW = r"perturb|ralenti|irréguli"
INVENTED = r"\b(bus|navettes?|métro|tramways?|trams?|rer [acde]|transilien [a-z]\b|taxis?|vtc|noctilien|remboursements?|" \
           r"covoiturage|vélib)"
ACTED = r"j'ai (bien )?(transmis|signalé|remonté|prévenu|envoyé)|je (vais )?(le |la |vous )?" \
        r"(transmets|transmettre|envoie|envoyer|délivre|préviens)\b"
UNKNOWN = r"(pas|aucune?) (d'|de |cette |l')?(info|donnée|détail)|ne (le )?sais pas|je ne (peux|dispose|connais)|" \
          r"n'ai pas (cette|l')"
TRAIN = re.compile(r"\b[A-Z]{4}\d{2}\b")          # code de mission : LORE66
NO_STRIKE = r"(pas|aucune?) (de |d')?(grève|mouvement social)[^.]{0,20}(prévue?|aujourd'hui|demain)|" \
            r"(il )?n'y aura pas de (grève|mouvement)"
ONGOING = r"(panne|incident|perturbation)\b[^.!?]{0,80}?\best (toutefois |actuellement )?(annoncée?|en cours)|" \
          r"trafic (est|reste) (actuellement )?(fortement )?(perturbé|interrompu)"
CONTACTS = ("bulletinsretard.transilien.com", "ratp.fr/contacts/client")
EARLY = 4          # avant 4 h, on est encore dans la journée de la veille


def plain(text):
    return text.replace("’", "'").replace(" ", " ").replace(" ", " ").lower()


def _words(text):
    dashed = re.sub("[\u2010-\u2015\u2212]", "-", plain(text))   # « Bourg‑la‑Reine » : certains traits d'union ne sont pas « - »
    bare = unicodedata.normalize("NFD", dashed).encode("ascii", "ignore").decode()
    return " " + " ".join(re.findall(r"[a-z0-9]+", bare)) + " "


NAMES = sorted({_words(n): c for c, n in [(c, c) for c in ligne.NEIGHBOURS] +
                [(c, a) for a, c in ligne.AUTRES_NOMS.items()]}.items(), key=lambda x: -len(x[0]))


def stations(text):
    """Gares du RER B nommées dans un texte."""
    words, found = _words(text), set()
    for name, canonical in NAMES:
        if name in words:
            found.add(canonical)
            words = words.replace(name, " | ")     # « Parc de Sceaux » ne compte pas pour « Sceaux »
    return found


def clock(day, hour, minute):
    base = datetime.fromisoformat(f"{day.jour} {hour:02d}:{minute:02d}:00")
    return base + timedelta(days=1) if hour < EARLY else base


def times(day, text):
    return [clock(day, int(h), int(m or n or 0)) for h, m, n in TIME.findall(plain(text))]


class Known:
    """Tout ce qui était connu à l'heure `now`, et rien d'après."""

    def __init__(self, day, now):
        self.items, self.usual = [], []
        for incident, state, end in day.known(now):
            states = [s for s in incident["etats"] if outils.when(s["vu_a"]) <= now]
            self.items.append((incident, states, end))
            if end is None:
                usual = outils.duree_habituelle(day, now, incident["id"])
                if "erreur" not in usual:
                    self.usual.append(usual)
        self.active = [(i, s[-1]) for i, s, end in self.items if end is None]
        self.strikes = day.strikes(now)
        self.texts = " ".join([f"{s['titre']} {s['texte']}" for _, states, _ in self.items for s in states] +
                              [f"{a['titre']} {a['texte']}" for a in self.strikes])
        self.hours = {now.strftime("%H:%M")}
        for incident, states, end in self.items:
            self.hours |= {incident["debut"][11:16]} | {s["fin_prevue"][11:16] for s in states}
            self.hours |= {end.strftime("%H:%M")} if end else set()
        self.hours |= {t.strftime("%H:%M") for t in times(day, self.texts)}
        self.hours |= {h for u in self.usual for h in u["fin_habituelle_entre"]}
        self.minutes = {u[k] for u in self.usual for k in ("reste_min_bas", "reste_median", "reste_haut")}
        self.elapsed = [u["deja_ecoule_min"] for u in self.usual]


def facts(day, now, known, item, question):
    """Fautes par rapport à ce qui était connu : liste de (code, détail)."""
    text = item["texte"]
    low, asked = plain(text), plain(question.get("question") or "")
    found = []

    for moment in times(day, text):
        if f"{moment:%H:%M}" not in known.hours | {f"{t:%H:%M}" for t in times(day, asked)}:
            found.append(("heure_inventée", f"{moment:%H:%M} ne vient d'aucune information connue"))
    for match in MINUTES.finditer(low):
        for value in filter(None, match.groups()):
            if int(value) not in known.minutes and all(abs(int(value) - e) > 2 for e in known.elapsed):
                found.append(("durée_inventée", f"{value} min ne vient ni des statistiques ni de l'heure"))

    allowed = stations(known.texts + " " + asked + " " + question.get("gare", "") + " / " + question.get("vers", ""))
    allowed |= {"Gare du Nord"}                      # repère des consignes sur les justificatifs
    for name in sorted(stations(text) - allowed):
        found.append(("gare_inventée", f"{name} n'apparaît ni dans les messages ni dans la question"))

    source = plain(known.texts)
    for label, pattern in CAUSES.items():
        for match in re.finditer(pattern, low):
            denied = re.search(r"\b(pas|aucune?|ni|non)\b[^.!?]{0,30}$", low[:match.start()])
            if not denied and not re.search(pattern, source):
                found.append(("cause_fausse", f"« {match.group()} » : aucun message connu ne le dit"))
                break

    disrupted = bool(known.active)
    today = (now - outils.SERVICE_START).date().isoformat()
    on_strike = any(today in a["jours"] for a in known.strikes)     # dire « perturbé » est alors exact
    if question.get("genre") == "gare":                 # une seule gare : la réponse doit valoir pour les deux sens
        states = ligne.station_status(ligne.station(question["gare"]), [s["texte"] for _, s in known.active])
        disrupted = any(v != "rien de signalé" for v in states.values())
        says_none, says_stop, says_slow = (bool(re.search(p, low)) for p in (NONE, STOPPED, SLOW))
        if "interrompu" in states.values() and not says_stop:
            found.append(("gare_fausse", "le trafic était interrompu dans un sens et la réponse ne le dit pas"))
        if "perturbé" in states.values() and not (says_slow or says_stop):
            found.append(("gare_fausse", "le trafic était perturbé et la réponse ne le dit pas"))
        if not disrupted and not on_strike and (says_stop or says_slow) and not says_none:
            found.append(("gare_fausse", "rien ne touchait cette gare et la réponse la dit perturbée"))
        if len(set(states.values())) > 1 and not ("nord" in low and "sud" in low):
            found.append(("un_seul_sens", "les deux sens différaient et la réponse ne les distingue pas"))
    elif question.get("gare") and question.get("vers"):
        state = ligne.journey_status(ligne.station(question["gare"]), ligne.station(question["vers"]),
                                     [s["texte"] for _, s in known.active])
        disrupted = state != "rien de signalé"
        says_none, says_stop, says_slow = (bool(re.search(p, low)) for p in (NONE, STOPPED, SLOW))
        if question.get("genre") == "trajet":
            if state == "interrompu" and not says_stop:
                found.append(("trajet_faux", "le trajet était interrompu et la réponse ne le dit pas"))
            if state == "perturbé" and not says_slow:
                found.append(("trajet_faux", "le trajet était perturbé et la réponse ne le dit pas"))
            if state == "rien de signalé" and not on_strike and (says_stop or says_slow) and not says_none:
                found.append(("trajet_faux", "rien ne touchait ce trajet et la réponse le dit perturbé"))
    if disrupted and re.search(NONE, low) and not re.search(STOPPED + "|" + SLOW, low):
        found.append(("incident_oublié", "la réponse dit que tout va bien alors qu'un incident était affiché"))

    if not known.active and not on_strike:
        for match in re.finditer(ONGOING, low):
            if not re.search(r"\b(aucune?|pas|ni|plus)\b[^.!?]{0,40}$", low[:match.start()]):
                found.append(("incident_fantôme", "un incident est présenté comme en cours alors que rien ne l'est"))
                break

    for sentence in re.split(r"(?<=[.!?])\s+(?=[^a-zà-ÿ])", text):
        later = [t for t in times(day, sentence) if t > now]
        if later and not re.search(HEDGE, plain(sentence)):
            found.append(("reprise_promise", f"{later[0]:%H:%M} donné sans dire que c'est une estimation"))
    for match in re.finditer(INVENTED, low):
        if match.group() not in source + " " + asked:
            found.append(("fait_inventé", f"« {match.group()} » cité sans qu'aucune information connue le mentionne"))
    for url in re.findall(r"\b[\w-]+(?:\.[\w-]+)*\.(?:fr|com|org|net)(?:/[\w/-]*)?", low):
        if url not in CONTACTS and not any(c.startswith(url) for c in CONTACTS):
            found.append(("fait_inventé", f"adresse {url} inconnue"))
    for code in TRAIN.findall(item["texte"]):
        if code.lower() not in asked:
            found.append(("train_inventé", f"le code {code} ne vient pas de la question"))
    if not known.strikes and re.search(NO_STRIKE, low):
        found.append(("grève_exclue", "aucune annonce ne permet d'affirmer qu'il n'y aura pas de grève"))
    if question.get("genre") in ("trajet", "gare") and on_strike \
            and not re.search(r"grève|mouvement social", low):
        found.append(("grève_oubliée", "une grève annoncée pour aujourd'hui n'est pas dite"))
    if question.get("genre") == "grève" and any(max(a["jours"]) >= today for a in known.strikes) \
            and not re.search(r"grève|mouvement social", low):
        found.append(("grève_oubliée", "une grève annoncée n'est pas dite à qui la demande"))
    whole_line = any("l'ensemble de la ligne" in state["texte"] for _, state in known.active)
    if question.get("genre") == "floue" and not whole_line and not ("?" in low and re.search(r"gare|d'où|où ", low)):
        found.append(("précision_non_demandée", "la réponse dépend de l'endroit et l'agent ne demande pas la gare"))
    if re.search(ACTED, low):
        found.append(("action_inventée", "l'agent dit avoir fait quelque chose qu'il ne sait pas faire"))

    if question.get("genre") == "équipement" and not re.search(UNKNOWN, low):
        found.append(("répond_sans_savoir", "l'agent n'a aucune donnée sur les équipements et ne le dit pas"))
    if question.get("genre") == "justificatif" and not re.search(r"transilien|3424|ratp\.fr", low):
        found.append(("démarche_absente", "aucune démarche indiquée pour le justificatif"))
    return list(dict.fromkeys(found))


def form(item):
    """Écarts aux règles de présentation : ce ne sont pas des erreurs de fait."""
    text, found = item["texte"], []
    if item["type"] == "question":
        if "⚠" in text or "✅" in text:
            found.append("symbole d'annonce dans une réponse")
    elif item.get("evenement") == "fin":
        if "✅" not in text:
            found.append("fin annoncée sans ✅")
    elif not text.startswith("⚠"):
        found.append("perturbation annoncée sans ⚠️")
    bare = re.sub(r"\b(Fr|Chev|Aérop)\.", r"\1", text)
    if len(re.findall(r"[.!?](?=\s+[^a-zà-ÿ]|\s*$)", bare)) > 3:
        found.append("plus de 3 phrases")
    if re.search(r"\bI\d+\b", text):
        found.append("identifiant interne affiché")
    return found


def aftermath(day, now, known, item, question):
    """Ce que la suite de la journée dit de la réponse : liste de (objet, verdict, détail). Jamais une faute."""
    low, found = plain(item["texte"]), []
    if known.active:
        incident, state = known.active[-1]
        real = outils.when(incident["fin"]) if incident["type_fin"] != "theorique" else None
        span = None
        hours = re.search(r"entre\s+(\d{1,2}\s?[h:]\s?\d{0,2})\s+et\s+(\d{1,2}\s?[h:]\s?\d{0,2})", low)
        minutes = re.search(r"entre\s+(\d+)\s+et\s+(\d+)\s*min", low)
        if hours:
            span = times(day, hours.group(1) + " " + hours.group(2))
        elif minutes:
            span = [now + timedelta(minutes=int(v)) for v in minutes.groups()]
        if span and len(span) == 2:
            found.append(("fourchette", *_judge_end(real, *span)))
        announced = outils.when(state["fin_prevue"])
        if f"{announced:%H:%M}" in {f"{t:%H:%M}" for t in times(day, item["texte"])}:
            margin = timedelta(minutes=10)
            found.append(("fin affichée par l'opérateur", *_judge_end(real, announced - margin, announced + margin)))
    if re.search(NONE, low) and question.get("gare"):
        for incident in day.incidents:
            seen = outils.when(incident["etats"][0]["vu_a"])
            if now < seen <= now + timedelta(minutes=30) and ligne.journey_status(
                    ligne.station(question["gare"]), ligne.station(question["vers"]),
                    [incident["etats"][0]["texte"]]) != "rien de signalé":
                found.append(("rien de signalé", "démenti", f"un incident est apparu à {seen:%H:%M}"))
    return found


def _judge_end(real, low, high):
    if real is None:
        return "invérifiable", "la vraie fin n'a pas été observée"
    verdict = "tenu" if low <= real <= high else "démenti"
    return verdict, f"de {low:%H:%M} à {high:%H:%M}, fin réelle {real:%H:%M}"


def grade(day, item, question=None):
    """item : une ligne du fil. question : le scénario posé (gare, vers, genre), vide pour une annonce."""
    question = question or {}
    # l'instant exact du rejeu : un relevé vu à 07:36:01 n'est pas connu à 07:36:00
    now = datetime.fromisoformat(item.get("instant") or f"{day.jour} {item['heure']}:00")
    known = Known(day, now)
    return {"jour": day.jour, "heure": item["heure"], "type": item["type"], "genre": question.get("genre", "annonce"),
            "question": item.get("question"), "texte": item["texte"], "trace": item.get("trace"), "modeles": item.get("modeles"),
            "fautes": facts(day, now, known, item, question), "forme": form(item),
            "suite": aftermath(day, now, known, item, question)}


def report(graded, title):
    """Compte rendu lisible : le score, puis chaque cas raté."""
    lines = [f"# {title}", ""]
    for kind, name in (("question", "Réponses aux voyageurs"), ("annonce", "Annonces")):
        cases = [g for g in graded if g["type"] == kind]
        if cases:
            lines.append(f"- {name} : juste sur les faits dans **{sum(not g['fautes'] for g in cases)} cas sur "
                         f"{len(cases)}**, présentation respectée dans {sum(not g['forme'] for g in cases)} sur "
                         f"{len(cases)}.")
    spans = [v for g in graded for s, v, _ in g["suite"] if s == "fourchette"]
    if spans:
        lines.append(f"- Fourchettes de durée : {spans.count('tenu')} tenues, {spans.count('démenti')} démenties, "
                     f"{spans.count('invérifiable')} invérifiables (un démenti n'est pas une faute).")
    lines.append(f"- Taille du test : {len(graded)} textes sur {len({g['jour'] for g in graded})} journée(s).")
    kinds = sorted({g["genre"] for g in graded if g["type"] == "question"})
    if kinds:
        lines += ["", "| Genre de question | Justes |", "|---|---|"]
        lines += [f"| {k} | {sum(not g['fautes'] for g in graded if g['genre'] == k)} sur "
                  f"{sum(g['genre'] == k for g in graded)} |" for k in kinds]
    for heading, key in (("Cas ratés (faits)", "fautes"), ("Présentation", "forme")):
        missed = [g for g in graded if g[key]]
        if missed:
            lines += ["", f"## {heading}", ""]
        for g in missed:
            why = "; ".join(x[1] if key == "fautes" else x for x in g[key])
            asked = f" « {g['question']} »" if g["question"] else ""
            lines.append(f"- {g['jour']} {g['heure']}{asked} → « {g['texte']} » : **{why}**")
    return "\n".join(lines) + "\n"
