"""Ce qui protège le service en ligne : chaque réponse de l'IA coûte, et le lien est public.

- par visiteur : quelques questions par minute et par jour, comptées en mémoire ;
- pour tout le monde : un plafond de réponses de l'IA par jour. C'est lui qui borne la dépense, donc il doit
  survivre à un redémarrage : en ligne il est compté dans Firestore.

Les compteurs par visiteur sont en mémoire : ils valent pour une seule instance (Terraform n'en autorise
qu'une) et repartent de zéro quand elle s'endort."""
import hashlib
import os
import secrets
import threading
import time

PAR_MINUTE = 5
PAR_JOUR = 30
PLAFOND_JOUR = 100


class Visiteurs:
    """Les adresses ne sont jamais gardées telles quelles : seulement une empreinte, salée au hasard."""

    def __init__(self, per_minute=PAR_MINUTE, per_day=PAR_JOUR, clock=time.time):
        self.per_minute, self.per_day, self.clock = per_minute, per_day, clock
        self.salt, self.lock, self.day, self.seen = secrets.token_bytes(16), threading.Lock(), None, {}

    def refus(self, address):
        """None si le visiteur peut poser sa question (elle est alors comptée), sinon la raison."""
        key = hashlib.sha256(self.salt + address.encode()).digest()
        with self.lock:
            now = self.clock()
            if int(now // 86400) != self.day:
                self.day, self.seen = int(now // 86400), {}
            total, recent = self.seen.get(key, (0, []))
            recent = [t for t in recent if now - t < 60]
            if len(recent) >= self.per_minute:
                return "Trop de questions d'un coup : réessayez dans une minute."
            if total >= self.per_day:
                return "Vous avez atteint le nombre de questions pour aujourd'hui. Revenez demain."
            self.seen[key] = (total + 1, [*recent, now])
        return None


class PlafondMemoire:
    """Le plafond du jour, en local et dans les tests."""

    def __init__(self, maximum=PLAFOND_JOUR):
        self.maximum, self.lock, self.counts = maximum, threading.Lock(), {}

    def prendre(self, day):
        """Réserve une réponse de l'IA pour le jour `day`. False quand le plafond est atteint."""
        with self.lock:
            if self.counts.get(day, 0) >= self.maximum:
                return False
            self.counts[day] = self.counts.get(day, 0) + 1
            return True

    def rendre(self, day):
        """La réponse n'a finalement rien coûté (une routine a répondu)."""
        with self.lock:
            self.counts[day] -= 1


class PlafondFirestore:
    """Le même plafond, compté dans Firestore : un document par jour."""

    def __init__(self, maximum=PLAFOND_JOUR, client=None):
        from google.cloud import firestore
        self.firestore, self.maximum = firestore, maximum
        self.client = client or firestore.Client()

    def _document(self, day):
        return self.client.collection("plafond").document(day)

    def prendre(self, day):
        document = self._document(day)

        @self.firestore.transactional
        def reserve(transaction):
            used = (document.get(transaction=transaction).to_dict() or {}).get("reponses", 0)
            if used >= self.maximum:
                return False
            transaction.set(document, {"reponses": used + 1})
            return True

        return reserve(self.client.transaction())

    def rendre(self, day):
        self._document(day).update({"reponses": self.firestore.Increment(-1)})


def plafond_from_env():
    maximum = int(os.environ.get("PLAFOND_JOUR", PLAFOND_JOUR))
    return PlafondFirestore(maximum) if os.environ.get("COMPTEUR") == "firestore" else PlafondMemoire(maximum)
