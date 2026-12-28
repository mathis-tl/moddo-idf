"""Le service web : une page et une question à la fois, sur le trafic du moment.

uvicorn service:app --reload          puis http://127.0.0.1:8000

GET  /              la page
GET  /sante         répond sans toucher ni à PRIM ni à l'IA
POST /api/question  {"question": "..."} → {"reponse", "origine", "modele", "heure"}
POST /api/question/flux   même demande ; réponse en NDJSON : les étapes, puis une ligne « reponse » ou « erreur »

Les questions et les adresses des visiteurs ne sont ni journalisées ni gardées sur disque."""
import json
import logging
import os
import queue
import threading
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

import cerveaux
import direct
import limites

PAGE = Path(__file__).resolve().parent / "service.html"
LONGUEUR_MAX = 300
INDISPONIBLE = "L'agent n'est pas disponible pour le moment."
# la page de questions du site, et les aperçus Vercel du projet
SITE = "https://moddo-eight.vercel.app"
APERCUS = r"https://moddo-[a-z0-9-]+-mathis7\.vercel\.app"
# ce qu'on montre d'une étape : ni la consigne système ni la conversation envoyée au modèle
MONTRE = ("genre", "nom", "arguments", "par", "modele", "ms", "servie", "reconnue_par", "refus")
GARDEE = 60          # secondes pendant lesquelles une même question reçoit la même réponse, sans nouvel appel
log = logging.getLogger("moddo")


def short(value):
    """Les longs textes sont coupés, pas la structure : la page reçoit toujours du JSON entier."""
    if isinstance(value, dict):
        return {k: short(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [short(v) for v in value]
    if isinstance(value, str) and len(value) > 150:
        return value[:149] + "…"
    return value


def public(entry):
    found = {key: entry[key] for key in MONTRE if key in entry}
    if "resultat" in entry:
        found["resultat"] = json.dumps(short(entry["resultat"]), ensure_ascii=False, default=str)
    if entry.get("tokens"):
        found["tokens"] = entry["tokens"].get("total_tokens")
    return found


class Etapes(list):
    """Les traces de l'agent, chacune signalée dès qu'elle est notée."""

    def __init__(self, step):
        super().__init__()
        self.step = step

    def append(self, entry):
        super().append(entry)
        self.step(entry)


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=LONGUEUR_MAX)


def address(request):
    """L'adresse du visiteur. Derrière Cloud Run, la dernière de X-Forwarded-For est ajoutée par Google ; les
    précédentes viennent du client, qui peut y écrire n'importe quoi."""
    forwarded = request.headers.get("x-forwarded-for") if os.environ.get("K_SERVICE") else None
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "inconnu"


def create_app(answer=None, visitors=None, budget=None):
    """answer(question, step) → (texte, origine, modèle ou None) ; step(étape) signale ce que fait l'agent. Remplaçable dans les tests."""
    if answer is None:
        model = cerveaux.live_from_env()

        def answer(question, step):
            records = Etapes(step)
            text, origin = direct.repondre(question, model=model, records=records,
                                           before_model=lambda: step({"genre": "llm_debut"}))
            used = sorted({r["modele"] for r in records if r.get("role") == "agent"})
            return text, origin, ", ".join(used) or None

    visitors = visitors or limites.Visiteurs()
    budget = budget or limites.plafond_from_env()
    recent, lock = {}, threading.Lock()
    app = FastAPI(title="Moddo en direct", docs_url=None, redoc_url=None, openapi_url=None)

    app.add_middleware(CORSMiddleware, allow_origins=[SITE], allow_origin_regex=APERCUS, allow_methods=["POST"],
                       allow_headers=["content-type"])

    @app.get("/")
    def page():
        return FileResponse(PAGE)

    @app.get("/sante")
    def health():
        return {"ok": True}

    def admit(body, request):
        """Les refus connus d'avance. (question, réponse récente ou None, jour de la réservation)."""
        question = " ".join(body.question.split())
        if not question:
            raise HTTPException(422, "Posez une question.")
        refusal = visitors.refus(address(request))
        if refusal:
            raise HTTPException(429, refusal)
        now = time.monotonic()
        with lock:
            for old in [k for k, (at, _) in recent.items() if now - at >= GARDEE]:
                del recent[old]
            found = recent.get(question.lower())
        if found:
            return question, found[1], None
        day = f"{direct.maintenant():%Y-%m-%d}"
        try:
            allowed = budget.prendre(day)
        except Exception as error:          # sans compteur, pas d'appel à l'IA
            log.error("compteur indisponible : %s", type(error).__name__)
            raise HTTPException(503, INDISPONIBLE) from error
        if not allowed:
            raise HTTPException(429, "La démo a atteint son nombre de réponses pour aujourd'hui. Revenez demain.")
        return question, None, day

    def produce(question, day, step):
        # une erreur garde la réservation : des appels à l'IA ont pu partir
        try:
            text, origin, used = answer(question, step)
            if origin == "routine":
                budget.rendre(day)
        except direct.PrimIndisponible as error:
            budget.rendre(day)
            log.warning("PRIM indisponible : %s", error)
            raise HTTPException(503, "Les données d'Île-de-France Mobilités ne répondent pas : je ne peux rien dire "
                                     "sur le trafic.") from error
        except Exception as error:
            log.error("réponse impossible : %s", type(error).__name__)
            raise HTTPException(503, INDISPONIBLE) from error
        found = {"reponse": text, "origine": origin, "modele": used, "heure": f"{direct.maintenant():%H:%M}"}
        with lock:
            recent[question.lower()] = (time.monotonic(), found)
        return found

    @app.post("/api/question")
    def ask(body: Question, request: Request):
        question, found, day = admit(body, request)
        return found or produce(question, day, lambda entry: None)

    @app.post("/api/question/flux")
    def stream(body: Question, request: Request):
        """La même réponse, précédée de ce que fait l'agent : une ligne JSON par étape, au fil de l'eau."""
        question, found, day = admit(body, request)
        lines, started = queue.Queue(), time.monotonic()

        def step(entry):
            lines.put({**public(entry), "t": round((time.monotonic() - started) * 1000)})

        def work():
            try:
                lines.put({"genre": "reponse", **(found or produce(question, day, step))})
            except HTTPException as error:
                lines.put({"genre": "erreur", "statut": error.status_code, "detail": error.detail})
            finally:
                lines.put(None)

        threading.Thread(target=work, daemon=True).start()
        return StreamingResponse((json.dumps(line, ensure_ascii=False) + "\n" for line in iter(lines.get, None)),
                                 media_type="application/x-ndjson", headers={"cache-control": "no-store"})

    return app


def __getattr__(name):
    """« uvicorn service:app » : l'application n'est créée que si on la demande, les tests font la leur."""
    if name == "app":
        globals()["app"] = create_app()
        return globals()["app"]
    raise AttributeError(name)
