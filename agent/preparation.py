"""La préparation : quand aucune routine ne répond, le code va chercher les infos à la place de l'agent, qui
n'a plus qu'à écrire la réponse.

Ce qui est appris : pour chaque profil de message (type, nombre de gares citées), quels outils l'agent a
consultés les fois précédentes. Un outil est préparé s'il a été consulté au moins une fois sur deux. Le
fichier ne garde que des comptes, aucun message.

Ce qui est écrit à la main : le profil, la lecture des gares, et le choix de l'incident pour la durée. Les
outils ne font que lire : préparer un outil de trop coûte des tokens, jamais une action."""
import json
import re
from pathlib import Path

import correcteur
import habitudes
import outils
import routine
import tri

PREPARABLES = ("etat_trafic", "duree_habituelle")    # jamais « publier » : c'est au modèle d'écrire
SEUIL = 0.5
ASSEZ = 3          # en dessous, le profil est trop rare : on regarde le type seul, puis tous les messages
CONTROLE = 5       # un message sur CONTROLE reste à l'agent seul, pour continuer d'apprendre
INCIDENTS = 2      # durées préparées au plus


def profile(question):
    """(type, gares citées) : du plus précis au plus général."""
    words = correcteur._words(question or "")
    kind = habitudes.explicit_kind(question, words) or tri.kind(question)[0] or "inconnu"
    named = min(len(correcteur.stations(question)), 2)
    return [f"{kind}/{named}", kind, "tous"]


class Preparation:
    """path=None : rien n'est écrit sur disque. controle=0 : toujours préparer (mesures)."""

    def __init__(self, path=None, controle=CONTROLE):
        self.path = Path(path) if path else None
        self.profils = (json.loads(self.path.read_text(encoding="utf-8"))
                        if self.path and self.path.exists() else {})
        self.controle, self.vus = controle, 0

    def save(self):
        if self.path:
            self.path.parent.mkdir(exist_ok=True)
            self.path.write_text(json.dumps(self.profils, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
                                 encoding="utf-8")

    def observe(self, question, calls):
        """À appeler après une réponse écrite par l'agent sans préparation, avec les outils qu'il a consultés."""
        used = {c["outil"] for c in calls}
        for key in profile(question):
            entry = self.profils.setdefault(key, {"messages": 0, **{t: 0 for t in PREPARABLES}})
            entry["messages"] += 1
            for tool in PREPARABLES:
                entry[tool] += tool in used
        self.save()

    def tools(self, question):
        for key in profile(question):
            entry = self.profils.get(key)
            if entry and entry["messages"] >= ASSEZ:
                return [t for t in PREPARABLES if entry[t] >= SEUIL * entry["messages"]]
        return []

    def plan(self, question):
        """Les outils à préparer pour ce message. Vide : rien d'appris, ou tour de contrôle."""
        found = self.tools(question)
        if found and self.controle:
            self.vus += 1
            if self.vus % self.controle == 0:
                return []
        return found


class Regle:
    """Le témoin sans apprentissage : toujours préparer l'état du trafic. Sert à mesurer ce qu'apporte
    l'apprentissage par rapport à une règle d'une ligne."""

    def plan(self, question):
        return ["etat_trafic"]


class EnDirect:
    """En direct : toujours l'état du trafic, et la durée habituelle quand on demande quand ça reprend. Sans sa
    réflexion, le modèle oubliait de la consulter."""

    def plan(self, question):
        asked = re.search(r" (quand|reprend\w*|reprise|combien de temps) ", correcteur._words(question or ""))
        return ["etat_trafic", "duree_habituelle"] if asked else ["etat_trafic"]


def run(day, now, question, tools):
    """Les consultations faites : [(outil, arguments, résultat)]. L'état du trafic est toujours lu avant la durée,
    car il donne l'identifiant de l'incident."""
    if not tools:
        return []
    args = routine.recognize(question) or (correcteur.stations(question) and routine.stations_in(question)) or {}
    state = outils.etat_trafic(day, now, **args)
    done = [("etat_trafic", args, state)]
    if "duree_habituelle" in tools:
        for incident in state["incidents_en_cours"][-INCIDENTS:]:
            asked = {"incident": incident["id"]}
            done.append(("duree_habituelle", asked, outils.duree_habituelle(day, now, **asked)))
    return done
