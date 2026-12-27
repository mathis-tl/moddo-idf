"""Cache des réponses sur disque, avec un plafond d'appels réels par rejeu.

LangChain consulte ce cache avant chaque appel : une réponse connue ne coûte rien."""
import hashlib
import json
from pathlib import Path

from langchain_core.caches import BaseCache
from langchain_core.load import dumpd, load


class CacheAvecPlafond(BaseCache):
    # quota gratuit Groq par modèle : 100 appels et 200 000 tokens par jour
    def __init__(self, path, max_calls=60, max_tokens=80_000):
        self.path = Path(path)
        self.max_calls, self.max_tokens, self.calls, self.spent = max_calls, max_tokens, 0, 0

    def _read(self):
        return json.loads(self.path.read_text(encoding="utf-8")) if self.path.exists() else {}

    @staticmethod
    def _key(prompt, llm_string):
        # on ne garde que ce qui part au modèle : les identifiants et compteurs de LangChain changent d'un
        # rejeu à l'autre et feraient repayer un rejeu identique
        sent = [[m["id"][-1], *(m["kwargs"].get(k) for k in ("content", "tool_calls", "tool_call_id"))]
                for m in json.loads(prompt)]
        return hashlib.sha256(f"{llm_string}\n{json.dumps(sent, sort_keys=True)}".encode()).hexdigest()

    def lookup(self, prompt, llm_string):
        found = self._read().get(self._key(prompt, llm_string))
        if found is not None:
            return [load(item, allowed_objects="core") for item in found]
        if self.calls >= self.max_calls or self.spent >= self.max_tokens:
            raise RuntimeError(f"Plafond du rejeu atteint : {self.calls} appels, {self.spent} tokens. "
                               "Les réponses déjà reçues sont gardées.")
        return None

    def update(self, prompt, llm_string, return_val):
        self.calls += 1
        self.spent += sum((g.message.usage_metadata or {}).get("total_tokens", 0) for g in return_val)
        data = self._read()
        data[self._key(prompt, llm_string)] = [dumpd(g) for g in return_val]
        self.path.parent.mkdir(exist_ok=True)
        self.path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    def clear(self, **kwargs):
        self.path.unlink(missing_ok=True)
