"""Les voyageurs simulés : une IA à part, qui ne voit ni les outils ni les données de l'agent.

Elle reçoit seulement ce qu'un voyageur saurait : où il est, où il va, ce qu'il voit depuis le quai."""
from langchain_core.messages import convert_to_openai_messages

import outils

PROMPT = """Tu joues un voyageur du RER B qui écrit au fil d'infos de la ligne, depuis son téléphone.
Écris un seul message court (1 à 2 phrases), naturel, familier ou poli selon les jours, parfois avec une faute ou une abréviation.
Tu poses une question ou tu te plains : tu ne réponds jamais toi-même. Varie la façon de commencer.
Pas de hashtag.
N'invente ni la cause d'un problème ni des informations que tu n'as pas. Réponds avec le message seul."""

SEEN = {"interrompu": "aucun train ne passe", "perturbé": "les trains sont lents et irréguliers",
        "rien de signalé": "rien d'anormal sur le quai", "incertain": "les trains sont irréguliers"}


def what_i_see(day, now, q):
    """Ce qui se voit depuis le quai : l'effet sur le trajet, jamais le motif."""
    trip = outils.etat_trafic(day, now, q["gare"], q["vers"])["trajet"]
    return SEEN[trip["etat"]]


def write(model, day, now, q, config=None):
    situation = (f"Il est {now:%H:%M}. Tu t'appelles {q['pseudo']}, tu es à {q['gare']} et tu vas à {q['vers']}. "
                 f"Sur place : {what_i_see(day, now, q)}. Ce que tu veux : {q['envie']}.")
    messages = [("system", PROMPT), ("human", situation)]
    reply = model.invoke(messages, config)
    return str(reply.content).strip().strip('"'), situation, reply
