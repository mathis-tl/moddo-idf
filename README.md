# Moddo

Un agent IA qui répond aux voyageurs du RER B, et transforme les questions répétées en code.

- **Le site : https://moddo-eight.vercel.app** (des pannes passées, rejouées)
- **L'agent en direct : https://moddo-eight.vercel.app/agent.html** (une vraie question, sur le trafic du moment)

Fait par [Mathis](https://github.com/mathis-tl).

[![La gare et la salle de contrôle : une question arrive, l’agent IA répond](docs/accueil.png)](https://moddo-eight.vercel.app)

**Projet personnel, non officiel** : aucun lien avec la RATP, la SNCF ou Île-de-France Mobilités.

## L'agent en direct
[![La page de questions : un champ, et la salle de contrôle qui attend](docs/agent-en-direct.png)](https://moddo-eight.vercel.app/agent.html)

- Il répond avec les données **PRIM** d'Île-de-France Mobilités (messages de trafic et passages en temps réel).
- Une **routine** écrite à l'avance, comme « ça circule ? » ou « prochain train à Antony ? », répond sans IA. Le reste part au modèle,
  servi gratuitement par **Free AI** (`auto/coding:free`, qui choisit lui-même le modèle).
- La page montre qui a répondu et les étapes suivies.

Limites à connaître :
- **Vitesse.** Les tournures courantes (« ça circule ? », « pourquoi ? », grève, prochain train…) ont une réponse
  écrite, sans IA. Pour le reste, le modèle répond sans sa réflexion cachée : 1,5 s en médiane sur la batterie hors
  ligne ([détail](agent/README.md#répondre-vite)), mais il peut encore se tromper : le code retire
  les conseils les plus courants qu'aucun message ne donne et garde 3 phrases au plus.
- 5 questions par minute et 30 par jour par visiteur, 100 réponses de l'IA par jour en tout.
- L'agent peut se tromper (vérifier sur ratp.fr). Les ascenseurs ne sont pas encore traités.
- Les fournisseurs de Free AI peuvent s'entraîner sur les questions envoyées : n'écrivez rien de personnel.

## La démo
Sur le site, les pannes viennent de journées passées, rejouées, et les voyageurs sont fictifs, joués par une IA.

[![Extrait de la démo : une question arrive en gare, l’agent IA répond](docs/demo.gif)](https://moddo-eight.vercel.app/demo.mp4)

▶ [La vidéo démo (1 min, sans son)](https://moddo-eight.vercel.app/demo.mp4)

## Ce que fait le projet
- **L'agent** lit l'état du trafic, publie des annonces et répond aux questions (LangGraph ; traces Langfuse
  pendant les rejeux).
- **Les routines** : quand l'agent refait toujours les mêmes actions, du code les essaie à côté de lui, puis
  répond seul, sans IA. Les phrases et les garde-fous sont écrits à la main.
- **La préparation** (en option) : le code va chercher les informations avant l'appel à l'IA.
- **La durée des pannes** : un modèle entraîné sur les incidents passés du réseau, comparé à une méthode simple.
  Sur le RER B il ne fait pas mieux, et l'agent ne l'utilise pas.

Les mesures et leurs limites sont dans [`agent/README.md`](agent/README.md) et [`modele/README.md`](modele/README.md).

## Mise en ligne
| Partie | Où |
|---|---|
| Site (HTML et JavaScript) | Vercel |
| Agent en direct (Python, FastAPI, Docker) | Google Cloud Run, région de Paris |
| Infrastructure | Terraform (Artifact Registry, Secret Manager, Firestore) |
| Tests et mise en ligne | GitHub Actions, identité fédérée (aucune clé Google dans GitHub) |

Détails, coût et commandes : [`infra/README.md`](infra/README.md). La mise en ligne part d'un dépôt de travail
privé, dont le dépôt public `mathis-tl/moddo-idf` est une copie.

## Dossiers
| Dossier | Contenu |
|---|---|
| `agent/` | l'agent, les routines, le service en direct, les voyageurs simulés, les mesures |
| `infra/` | l'installation sur Google Cloud (Terraform) |
| `modele/` | le modèle de durée et son compte rendu |
| `reconstruction/` | la reconstruction des incidents à partir des relevés publics |
| `site/` | le site et la page de questions (HTML et JavaScript, sans compilation) |

## Essayer
Sans clé d'IA : l'agent tourne avec un faux LLM à règles.

```
pip install -r requirements-service.txt     # Python 3.12 ou plus
cd agent
python3 agent.py                    # rejoue le 18/11/2026, écrit sortie/fil.html
python3 -m pytest tests
```

Pour brancher un vrai modèle, ou interroger le trafic du moment (clé PRIM gratuite), voir
[`agent/README.md`](agent/README.md). Le site s'ouvre directement depuis `site/index.html`.

## Données
- Incidents : relevés de [RATPstatus](https://ratpstatus.fr) (dépôt `wincelau/ratpstatus`, code sous AGPL-3.0,
  non copié ici). Les gros fichiers ne sont pas dans ce dépôt : `reconstruction/README.md` et
  `reconstruction/TRI.md` expliquent comment les régénérer.
- Trafic et passages en direct : API PRIM d'Île-de-France Mobilités (Licence Mobilités).
- Horaires théoriques : GTFS d'Île-de-France Mobilités (Licence Mobilités).
