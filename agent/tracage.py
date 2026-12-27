"""Traçage Langfuse, seulement sur demande. Les traces locales (traces.jsonl) restent dans tous les cas.

Deux façons de l'activer :
- LANGFUSE_PUBLIC_KEY et LANGFUSE_SECRET_KEY dans l'environnement ;
- LANGFUSE=1 quand un proxy ajoute lui-même l'identification : les clés du code sont alors factices."""
import os

URL = "https://cloud.langfuse.com"      # région Europe, adresse publique


def settings(env):
    """Réglages du client Langfuse, ou None si le traçage n'est pas demandé."""
    public, secret = env.get("LANGFUSE_PUBLIC_KEY"), env.get("LANGFUSE_SECRET_KEY")
    if not (public and secret):
        if env.get("LANGFUSE") != "1":
            return None
        public, secret = "pk-lf-ajoutee-par-le-proxy", "sk-lf-ajoutee-par-le-proxy"
    return {"public_key": public, "secret_key": secret, "base_url": env.get("LANGFUSE_BASE_URL") or URL}


def from_env():
    """(callbacks LangChain, fonction à appeler à la fin pour envoyer ce qui reste)."""
    found = settings(os.environ)
    if not found:
        return [], lambda: None
    from langfuse import Langfuse
    from langfuse.langchain import CallbackHandler
    client = Langfuse(**found)
    return [CallbackHandler(public_key=found["public_key"])], client.flush


def mark_origin(feed):
    """Note sur chaque trace Langfuse qui a écrit la réponse : « routine » ou « ia »."""
    found = settings(os.environ)
    if not found:
        return
    from langfuse import Langfuse
    client = Langfuse(**found)
    for item in feed:
        if item.get("trace"):
            client.create_score(trace_id=item["trace"], name="origine", value=item["origine"],
                                data_type="CATEGORICAL")
    client.flush()
