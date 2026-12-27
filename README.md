# Moddo

Un agent IA qui répond aux voyageurs du RER B, et transforme les questions répétées en code.

**Le site : https://moddo-eight.vercel.app**

Fait par [Mathis](https://github.com/mathis-tl).

[![Extrait de la démo : une question arrive en gare, l’agent IA répond](docs/demo.gif)](https://moddo-eight.vercel.app/demo.mp4)

▶ [La vidéo démo (1 min, sans son)](https://moddo-eight.vercel.app/demo.mp4)

Les pannes viennent de journées passées, rejouées. Les voyageurs sont fictifs, joués par une IA.
**Projet personnel, non officiel** : aucun lien avec la RATP, la SNCF ou Île-de-France Mobilités.

## Ce que fait le projet
- **L'agent** lit l'état du trafic, publie des annonces et répond aux questions (LangGraph, Langfuse).
- **Les routines** : quand l'agent refait toujours les mêmes actions, du code les essaie à côté de lui, puis
  répond seul, sans IA. Les phrases et les garde-fous sont écrits à la main.
- **La préparation** (en option) : le code va chercher les informations avant l'appel à l'IA.
- **La durée des pannes** : un modèle entraîné sur les incidents passés du réseau, comparé à une méthode simple.
  Sur le RER B il ne fait pas mieux, et l'agent ne l'utilise pas.

Les mesures et leurs limites sont dans [`agent/README.md`](agent/README.md) et [`modele/README.md`](modele/README.md).

## Dossiers
| Dossier | Contenu |
|---|---|
| `agent/` | l'agent, les routines, les voyageurs simulés, les mesures |
| `modele/` | le modèle de durée et son compte rendu |
| `reconstruction/` | la reconstruction des incidents à partir des relevés publics |
| `site/` | le site de démonstration (HTML et JavaScript, sans compilation) |

## Essayer
Sans clé : l'agent tourne avec un faux LLM à règles.

```
pip install -r requirements.txt     # Python 3.12 ou plus
cd agent
python3 agent.py                    # rejoue le 18/11/2026, écrit sortie/fil.html
python3 -m pytest tests
```

Pour brancher un vrai modèle, voir [`agent/README.md`](agent/README.md).
Le site s'ouvre directement depuis `site/index.html`.

## Données
- Incidents : relevés de [RATPstatus](https://ratpstatus.fr) (dépôt `wincelau/ratpstatus`, code sous AGPL-3.0,
  non copié ici). Les gros fichiers ne sont pas dans ce dépôt : `reconstruction/README.md` et
  `reconstruction/TRI.md` expliquent comment les régénérer.
- Horaires théoriques : GTFS d'Île-de-France Mobilités (Licence Mobilités).
