"""Un tour d'agent sous forme de graphe LangGraph.

    routine ──mode actif, question reconnue──> fin
       │
       └──> preparer (le code consulte les outils appris, preparation.py)
              │
              └──> modele ──appels d'outils──> outils ──publier──> fin
              ^  │                        │
              │  └─texte libre─> relancer │
              └───────────────────────────┘

La routine (routine.py) a quatre modes : « non » (débranchée), « ombre » (elle calcule sa réponse à côté, l'IA
répond), « actif » (elle répond elle-même quand elle est sûre) et « appris » (les routines viennent des
habitudes, habitudes.py : aucune n'existe au départ).

La préparation (preparation.py), facultative, agit quand aucune routine n'a répondu : les consultations que
l'agent fait d'habitude sont déjà faites quand le modèle est appelé, qui n'a plus qu'à écrire."""
import json
import re
import time
from datetime import datetime
from typing import Annotated, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, ToolMessage, convert_to_openai_messages
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

import outils
import preparation as prep
import routine

MODES = ("non", "ombre", "actif", "appris")
MAX_STEPS = 5
OUTILS_NOMMES = re.compile(r"etat_trafic|duree_habituelle|prochains_passages|publier l|<tool|tool_call")
REMINDER = "Rien n'est publié. Appelle l'outil publier avec le seul texte final."
FAILED = "Je n'ai pas réussi à répondre."


class Etat(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    heure: datetime          # l'instant du rejeu : les outils ne voient rien après
    etapes: int
    relance: bool
    consulte: list
    texte: str | None        # rempli une fois publié : le tour est fini
    origine: str             # « ia » ou « routine » : qui a écrit le texte publié
    proposition: dict | None # ce que la routine a proposé, qu'il soit publié ou non
    prepare: int             # consultations faites par le code avant le premier appel au modèle


def build(day, model, trace, mode="ombre", habits=None, preparation=None, before_model=None, texte_libre=False):
    """model : modèle LangChain avec ses outils liés. trace : fonction qui note chaque appel.
    texte_libre : un texte écrit sans l'outil publier est publié tel quel, sans redemander au modèle."""
    if mode not in MODES:
        raise ValueError(f"mode de routine inconnu : {mode} (attendu : {', '.join(MODES)})")
    if mode == "appris" and habits is None:
        raise ValueError("le mode « appris » demande un registre d'habitudes")

    def routine_(state):
        if mode == "non":
            return {}
        source = habits if mode == "appris" else routine
        proposal = source.propose(day, state["heure"], json.loads(state["messages"][1].content))
        if proposal is None:
            return {}
        served = "texte" in proposal and (mode == "actif" or proposal.get("servir", False))
        trace({"genre": "routine", "mode": mode, "servie": served,
               **{k: proposal[k] for k in ("texte", "refus", "reconnue_par") if k in proposal}})
        if not served:
            return {"proposition": proposal}
        for used in proposal["consulte"]:
            trace({"genre": "outil", "nom": used["outil"], "arguments": used["arguments"],
                   "resultat": used["resultat"], "par": "routine"})
        return {"proposition": proposal, "texte": proposal["texte"], "consulte": proposal["consulte"],
                "origine": "routine"}

    def preparer(state):
        trigger = json.loads(state["messages"][1].content)
        if preparation is None or trigger.get("type") != "question":
            return {}
        question = trigger.get("question")
        done = prep.run(day, state["heure"], question, preparation.plan(question))
        messages, used = [], list(state["consulte"])
        for number, (name, args, result) in enumerate(done, 1):
            ident = f"prep{number:05d}"
            trace({"genre": "outil", "nom": name, "arguments": args, "resultat": result, "par": "preparation"})
            used.append({"outil": name, "arguments": args, "resultat": result})
            # présenté au modèle comme ses propres appels : il n'a pas à les redemander
            messages += [AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": ident}]),
                         ToolMessage(json.dumps(result, ensure_ascii=False), tool_call_id=ident, name=name)]
        return {"messages": messages, "consulte": used, "prepare": len(done)}

    def modele(state, config):
        if before_model:        # le service en ligne montre que l'agent réfléchit
            before_model()
        started = time.monotonic()
        reply = model.invoke(state["messages"], config)
        trace({"genre": "llm", "role": "agent", "modele": answered_by(reply, model),
               "entree": convert_to_openai_messages(state["messages"][1:]),
               "sortie": convert_to_openai_messages(reply), "tokens": reply.usage_metadata,
               "ms": round((time.monotonic() - started) * 1000)})
        return {"messages": [reply], "etapes": state["etapes"] + 1}

    def outils_(state):
        used, results = list(state["consulte"]), []
        reply = state["messages"][-1]
        for bad in reply.invalid_tool_calls:      # arguments illisibles : on le dit au modèle
            results.append(ToolMessage(json.dumps({"erreur": "appel invalide"}), tool_call_id=bad["id"]))
        for c in reply.tool_calls:
            name, args = c["name"], c["args"]
            try:
                if name == "publier" and len(reply.tool_calls) > 1:
                    # le secours peut appeler plusieurs outils d'un coup : ce texte a été écrit avant les résultats
                    result = {"erreur": "publie seul, après avoir lu les résultats"}
                elif name == "publier":
                    text = str(args["texte"])
                    trace({"genre": "outil", "nom": name, "arguments": args, "resultat": "publié"})
                    return {"texte": text, "consulte": used}
                result = outils.TOOLS[name](day, state["heure"], **args)
            except (KeyError, TypeError, ValueError) as error:
                result = {"erreur": f"appel invalide : {error}"}
            trace({"genre": "outil", "nom": name, "arguments": args, "resultat": result})
            used.append({"outil": name, "arguments": args, "resultat": result})
            results.append(ToolMessage(json.dumps(result, ensure_ascii=False), tool_call_id=c["id"], name=name))
        return {"messages": results, "consulte": used}

    def relancer(state):
        return {"messages": [HumanMessage(REMINDER)], "relance": True}

    def after_model(state):
        reply = state["messages"][-1]
        if reply.tool_calls or reply.invalid_tool_calls:
            return "outils"
        # un texte qui nomme un outil parle au code, pas au voyageur : on redemande
        if texte_libre and str(reply.text).strip() and not OUTILS_NOMMES.search(str(reply.text)):
            return "abandon"          # ce nœud publie le texte du modèle
        return "abandon" if state["relance"] or state["etapes"] >= MAX_STEPS else "relancer"

    def abandon(state):
        # seul un texte écrit par le modèle peut être publié : à la limite d'étapes, le dernier message est le
        # résultat brut d'un outil
        last = state["messages"][-1]
        text = str(last.text).strip() if isinstance(last, AIMessage) else ""
        return {"texte": text or FAILED}

    def after_tools(state):
        if state["texte"] is not None:
            return END
        return "abandon" if state["etapes"] >= MAX_STEPS else "modele"

    graph = StateGraph(Etat)
    graph.add_node("routine", routine_)
    graph.add_node("preparer", preparer)
    graph.add_node("modele", modele)
    graph.add_node("outils", outils_)
    graph.add_node("relancer", relancer)
    graph.add_node("abandon", abandon)
    graph.add_edge(START, "routine")
    graph.add_conditional_edges("routine", lambda s: END if s["origine"] == "routine" else "preparer",
                                ["preparer", END])
    graph.add_edge("preparer", "modele")
    graph.add_conditional_edges("modele", after_model, ["outils", "relancer", "abandon"])
    graph.add_conditional_edges("outils", after_tools, ["modele", "abandon", END])
    graph.add_edge("relancer", "modele")
    graph.add_edge("abandon", END)
    return graph.compile()


def model_name(model):
    inner = getattr(model, "bound", model)      # bind_tools enveloppe le modèle
    return getattr(inner, "model_name", None) or getattr(inner, "name", None) or type(inner).__name__


def answered_by(reply, model):
    """Le modèle qui a vraiment répondu : secours compris, et modèle choisi derrière une route « auto »."""
    return reply.response_metadata.get("model_name") or model_name(model)
