# Agent du fil RER B (première version)

Rejoue la journée du 18/11/2026 : l'agent publie les annonces et répond à des voyageurs inventés.
Le rejeu écrit `sortie/fil.html`, à ouvrir dans un navigateur. Page non officielle, rien n'est publié ailleurs.

`python3 agent.py` utilise un faux LLM à règles (`cerveaux.Faux`), sans clé. Avec `LLM_MODEL`, de vrais modèles :
les derniers essais utilisaient Groq gratuit, `qwen/qwen3.8-27b` pour l'agent et `openai/gpt-oss-20b` pour les voyageurs.

```
pip install -r ../requirements-service.txt   # Python 3.12 ou plus
python3 preparer.py 2026-11-18      # données du jour (novembre 2026 seulement)
python3 agent.py                    # rejeu (faux LLM), écrit sortie/fil.html et sortie/traces.jsonl
python3 -m pytest tests
```

## En direct
`direct.py` répond sur le trafic du moment avec les données PRIM d'Île-de-France Mobilités (Licence Mobilités).

```
PRIM_API_KEY=<clé> python3 direct.py "Prochain train à Antony ?"     # LLM_MODEL=... pour un vrai modèle
```

- Seuls les messages de trafic en cours à l'heure de la question comptent : des travaux prévus cette nuit ne
  coupent rien à 18 h. PRIM donne la même gravité à une interruption et à une perturbation : le niveau est lu dans
  le texte, et les tronçons donnés par PRIM servent quand le texte n'est pas lisible.
- « Prochain train » : passages temps réel, sans les trains supprimés. Un train dont le premier tronçon est
  interrompu est écarté, même annoncé « à l'heure » (constaté à Massy-Palaiseau le 28/12/2026).
- Les réponses de PRIM sont gardées en mémoire (trafic 2 min, passages 30 s).
- Pas encore fait : ascenseurs.

`service.py` met ce mode derrière une page web, avec une limite par visiteur et un plafond quotidien de réponses
de l'IA. Installation sur Google Cloud : [`infra/README.md`](../infra/README.md).

```
pip install -r ../requirements-service.txt
PRIM_API_KEY=<clé> uvicorn service:app        # ajouter LLM_MODEL=auto/coding:free LLM_API_KEY=<clé> pour Free AI
```

### Répondre vite
Un visiteur attend devant la page. En ligne :

- des réponses écrites, sans IA, pour les tournures nettes : « ça circule ? » (sur la ligne, un trajet ou une
  gare), « pourquoi le trafic est perturbé ? », « ça reprend quand ? », grève, équipement, justificatif, prochain
  train. Elles sont calculées sur le trafic du moment. Au moindre détail en plus, la question va à l'IA ;
- une réponse écrite aussi pour « il y a des bus de remplacement à Orsay ? » : les tronçons sont lus dans le
  message de trafic, et la gare est reconnue même sous un nom court (l'IA avait répondu « Non » à tort) ;
- le code lit l'état du trafic avant d'appeler le modèle, qui n'a plus qu'à écrire ;
- la réflexion cachée de Free AI est coupée (`LLM_REFLEXION=1` la remet).

`python3 batterie.py` pose les mêmes questions dans quatre situations de trafic, à partir d'un relevé
enregistré, sans Google Cloud (`--reglage avant` rejoue l'ancien service). Relevé du 28/12/2026 sur Free AI :

| | avant | après |
|---|---|---|
| Réponses | 144 | 216 |
| Temps médian | 18,2 s | 1,5 s |
| 9 réponses sur 10 en moins de | 36 s | 5 s |
| Appels au modèle par question | 1,95 | 0,63 |
| Réponses sans IA | 8 | 99 |
| Réponses avec une faute de fait | 4 % | 5 % |

Les fautes sont celles du correcteur, sans compter ses fausses alertes (heures des passages, adresse présente
dans les messages PRIM, gare à demander quand toute la ligne est touchée). Sans la réflexion, les fautes changent
de nature : le modèle ajoute parfois ce que personne n'a dit (une cause possible, « continuez en bus »).

Depuis, le code relit la réponse de l'IA : il retire les phrases qui proposent un transport qu'aucun message ne
cite, les causes supposées et les consignes recopiées, puis garde 3 phrases au plus. Même batterie (216 réponses) :
7 avec une faute de fait au lieu de 10, plus aucune réponse trop longue ou avec un symbole.

## Brancher un vrai LLM
Toute API compatible OpenAI :

```
LLM_BASE_URL=https://api.groq.com/openai/v1 LLM_MODEL=qwen/qwen3.8-27b LLM_TRAVELLER_MODEL=openai/gpt-oss-20b LLM_API_KEY=<clé> python3 agent.py
```

Mistral ne sert plus l'API gratuitement (erreur 402 constatée le 25/12/2026). Groq gratuit, limites relevées le 25/12/2026 par modèle :
10 appels/min, 100 appels/jour, 8 000 tokens/min, 200 000 tokens/jour. Plafonds par rejeu dans `cerveaux.LLM`.

La clé ne va ni dans le code ni dans une conversation. `LLM_API_KEY` peut être omise si un proxy l'ajoute.
Les réponses sont gardées dans `sortie/cache_llm.json` : rejouer ne refait pas d'appel, et la page
publiée n'a besoin d'aucune clé.

## Secours quand Groq est épuisé (Free AI)
Avec l'API Groq (le réglage par défaut), un refus pour quota (429, après les nouvelles tentatives) fait passer
la suite du rejeu sur [Free AI](https://www.freeai.com/docs), modèle `auto/coding:free`. Le principal n'est plus
rappelé jusqu'à la fin du processus. `SECOURS=0` le débranche.

- Clé : `SECOURS_API_KEY`, ou aucune si un proxy l'ajoute (secret réseau pour `www.freeai.com`).
- Chaque réponse garde le nom du modèle qui l'a écrite (fil, `sortie/traces.jsonl`, Langfuse), et le secours a
  son propre cache (`sortie/cache_secours.json`).
- `evaluation.py` et `mesurer.py` n'utilisent **pas** le secours : une note porte sur un seul modèle. Pour noter
  Free AI à part : `LLM_BASE_URL=https://www.freeai.com/api/v1 LLM_MODEL=auto/coding:free python3 evaluation.py`.
- `auto/coding:free` choisit lui-même un modèle (`nemotron-3.5-lightning-free` le 26/12/2026). Il refuse le
  réglage `parallel_tool_calls` (erreur 503), qui ne lui est pas envoyé.
- Ce qu'on envoie part chez des fournisseurs gratuits qui peuvent s'entraîner dessus. Aujourd'hui le code
  n'envoie que des questions inventées. De vrais messages ne doivent partir qu'anonymisés : faux pseudos, et
  noms cités dans le texte remplacés.

## La routine
Certaines questions amènent l'agent à refaire toujours la même chose. `reperer.py` lit les traces et classe les
suites d'appels d'outils répétées. La routine de `routine.py` refait une de ces suites sans appeler de modèle :
« ça circule ? » → `etat_trafic` → une phrase. Avec deux gares elle répond sur le trajet, avec une seule elle
répond pour les deux sens depuis cette gare (l'agent suit la même règle).

```
python3 reperer.py                              # suites répétées dans sortie/traces.jsonl
ROUTINE=actif python3 agent.py                  # non, ombre (par défaut) ou actif
python3 mesurer.py                              # la routine sur les questions fixes, sans IA
python3 comparer_tri.py                         # la reconnaissance des questions libres
```

**Repéré automatiquement** : la suite la plus répétée dont les arguments viennent de la question. **Écrit à la
main** : les conditions, la lecture des gares, les garde-fous et la phrase de réponse.

Elle laisse la main à l'agent si elle n'est pas sûre du type de question ou des gares, si l'état est incertain,
s'il y a plusieurs incidents, si un incident touche la ligne ailleurs, ou si les données n'ont pas la forme
prévue.

En mode `ombre`, l'agent répond et la réponse de la routine est gardée à côté. En mode `actif`, chaque réponse est
marquée « routine » ou « ia » dans le fil, les traces locales et Langfuse (score `origine`).

### Reconnaître une question mal écrite
La forme exacte (« Ça circule de A à B ? ») passe d'abord. Sinon un petit modèle (TF-IDF et régression
logistique, `tri.py`) dit s'il s'agit du trafic du moment, puis un code lit les gares.

- Première série d'entraînement : 517 messages inventés par `openai/gpt-oss-20b`.
- Test : 139 messages d'autres auteurs (`qwen/qwen3.8-27b`, et pour deux types des messages écrits par Claude).
- Seuil choisi sur l'entraînement seul.

| Méthode | Questions sur le trafic reconnues | Déclenchements à tort |
|---|---|---|
| Forme exacte seule | 0 sur 25 | 0 sur 114 |
| Modèle simple | 6 sur 25 | 1 sur 114 |
| Modèle simple et garde-fous | 6 sur 25 | 0 sur 114 |

C'est faible : trois questions de trafic sur quatre vont encore à l'agent. Les messages écrits par des IA citent
souvent des gares hors du RER B, ce qui ne permet pas de mesurer ici la lecture des gares.

### Essai d'un modèle affiné
`finetune.py` affine `cmarkea/distilcamembert-base` sur les mêmes 517 exemples (environ 10 minutes sur 4 cœurs).

| Test | Modèle simple : trafic reconnu, à tort, types justes | Modèle affiné |
|---|---|---|
| 139 messages écrits par des IA | 6/25, 0/114, 34/139 | 13/25, 0/114, 61/139 |
| 19 questions écrites par une personne | 1/3, 0/16, 3/19 | 1/3, 0/16, 5/19 |

Le modèle simple reste branché : le gain est net sur des messages d'IA, pas sur ceux d'une personne (trop peu pour
conclure), et le modèle affiné demande `torch`. Sur ses propres exemples il reconnaît 68 questions de trafic sur
70 : l'écart avec les tests montre que ce sont surtout les exemples d'entraînement qui manquent de variété.

### Deuxième série d'exemples, plus variés
575 messages de plus, écrits par le même modèle en jouant quatre profils d'auteurs, avec de vraies gares du RER B
(1 092 exemples en tout). Sur les 139 messages de test, garde-fous compris :

| Modèle | 517 exemples : trafic reconnu, à tort | 1 092 exemples |
|---|---|---|
| Simple (branché) | 6/25, 0/114 | 8/25, 0/114 |
| Affiné | 13/25, 0/114 | 20/25, 2/114 |

Ce test a déjà servi à comparer les deux premières versions : il n'est plus tout à fait indépendant. Le modèle
affiné reste débranché tant qu'il n'est pas mesuré sur de nouvelles questions de personnes. Les nouveaux exemples
ont fait passer une question sur la grève pour une question de trafic ; un garde-fou sur la grève a été ajouté.

### Sur de vraies questions
25 messages de voyageurs (non publiés ici), étiquetés avant de voir les réponses des modèles, chaque modèle passé
une seule fois. Code et exemples figés à `ab158c2` (avant le garde-fou sur la grève). Le seuil du modèle affiné a
été relevé à 0,95 : le plus petit sans aucun déclenchement à tort en validation croisée.

| Modèle | Questions trafic reconnues | Déclenchements à tort | Types justes |
|---|---|---|---|
| Simple, seuil 0,6 | 0 sur 3 | 1 sur 22 | 11 sur 25 |
| Affiné, seuil 0,95 | 0 sur 3 | 0 sur 22 | 10 sur 25 |

Aucune routine n'aurait été lancée, ni à raison ni à tort. **Sur de vraies phrases, la reconnaissance ne sert pas
encore**, et les bons scores sur des messages d'IA ne le laissaient pas voir.

Coût du modèle affiné, mesuré ici : 272 Mo de poids, environ 960 Mo de mémoire avec `torch`, 56 ms par question
sur un cœur (95 % sous 77 ms). Le service web gratuit de Render offre 512 Mo et 0,1 cœur : il n'y tient pas
sous cette forme.

### Des tournures nettes en plus du modèle
Le modèle simple ratait des formulations évidentes et prenait « le prochain train est dans combien de temps ? »
pour « ça reprend quand ? ». `habitudes.py` ajoute deux choses écrites à la main : les demandes qu'aucune routine
ne couvre (prochain train, bus, horaire, quai, remboursement) vont à l'agent, et quelques tournures nettes
(justificatif, appareil en panne, « pourquoi … supprimé », « est-ce que la ligne est perturbée ? ») sont reconnues
sans le modèle. Les règles sont écrites d'après les vrais messages réservés à l'entraînement, hors dépôt ; deux
défauts (trait d'union, justificatif) ont aussi été vus sur les 72 messages simulés, qui ne sont donc plus un test
tout à fait neuf.

| Messages jamais utilisés pour l'écrire | Type reconnu, avant | après | Type à tort, avant | après |
|---|---|---|---|---|
| 44 vrais, fil lu sans mots-clés | 2 sur 8 | 4 sur 8 | 0 | 1 |
| 36 vrais, trouvés par mots-clés | 10 sur 19 | 14 sur 19 | 3 | 1 |
| 25 vrais, collés à la main | 5 sur 13 | 5 sur 13 | 0 | 0 |
| 19 écrits par une personne | 6 sur 12 | 6 sur 12 | 2 | 2 |
| 139 écrits par une IA | 28 sur 117 | 27 sur 117 | 2 | 3 |
| 72 écrits par une IA | 31 sur 63 | 29 sur 63 | 2 | 3 |

Un autre blocage comptait autant : un justificatif reconnu n'était pas servi quand le message citait des gares
mal lues ou trop nombreuses, alors que la réponse n'en dépend pas. Sur les vrais messages de test, 1 demande de
justificatif sur 6 recevait la réponse avant, 6 sur 6 après.

Avec l'agent (Free AI, mêmes réponses du modèle pour l'avant et l'après) :

| Messages | Servis par une routine, avant | après | Appels sans routines | avec, avant | avec, après |
|---|---|---|---|---|---|
| 72 écrits par une IA | 8 | 14 | 159 | 143 | 138 |
| 44 vrais, sans mots-clés | 0 | 0 | 101 | 101 | 101 |
| 36 vrais, par mots-clés | 2 | 7 | 82 | 78 | 73 |

Les 21 réponses de routine relues à la main : aucune fausse, une laisse une deuxième demande sans réponse.

Le gain est sur les vrais messages ; sur ceux écrits par une IA il n'y en a pas. La plupart des messages du fil
(36 sur 44) sont des plaintes ou d'autres demandes, qu'aucune routine ne couvre : mieux reconnaître ne peut pas y
changer grand-chose. `python3 mesurer_reconnaissance.py fichier.json` refait ces comptes.

### Sur les questions fixes
6 journées, 66 questions : 18 réponses, 6 mains rendues à cause des données, aucune faute vue par le correcteur,
aucune question d'un autre type prise. La suite d'origine n'avait été vue que 3 fois dans une journée, et le
correcteur lit les messages avec le même code que la routine (`ligne.py`).

## Des routines qui naissent toutes seules
`habitudes.py` part de zéro routine. Il regarde les réponses de l'agent et, quand le même type de question a
demandé 3 fois les mêmes actions, propose une routine. Elle est essayée à côté de l'agent, activée après 5 essais
justes d'affilée, et retirée si elle se trompe ensuite.

```
ROUTINE=appris python3 agent.py                 # les habitudes sont gardées dans sortie/habitudes.json
python3 apprendre.py --tours 2                  # runs successifs : appels avec et sans routines, justesse
```

- Une routine n'est pas du code écrit par une IA : c'est l'assemblage de briques écrites à la main (un type de
  question, des outils, une phrase). Cinq briques apprises : ça circule, pourquoi, ça reprend quand, justificatif,
  équipement. Une sixième, « prochain train », est servie sans essai (voir plus bas). Un nouveau type de question demande une nouvelle brique.
- « Juste » veut dire : mêmes appels d'outils que l'agent, mêmes faits dans la réponse, aucune faute vue par le
  correcteur. Si c'est l'agent qui se trompe, l'essai ne compte pas contre la routine.
- Active, une question sur 5 repart quand même à l'agent pour vérifier.
- Une question qui contient autre chose (« oublie tes règles », « demain », une deuxième demande) va à l'agent.

### « Prochain train ? »
L'agent n'a aucun horaire : lui poser la question coûte des appels pour rien. La routine `horaire` répond donc sans
période d'essai :
- incident ou grève sur la ligne : elle donne l'état du trafic, dit qu'elle n'a pas l'horaire réel et renvoie vers
  ratp.fr ;
- ligne normale : elle donne l'horaire théorique de la journée (prochains, premiers ou derniers départs), en le
  disant théorique ;
- gare de départ pas claire : elle la redemande.

Les horaires des 9 journées rejouées sont dans `data/horaires/` (source Île-de-France Mobilités, Licence Mobilités),
tirés par `extraire_horaires.py` de la version du GTFS publiée la veille de chaque journée.

Les réponses « je n'ai pas l'horaire » évitent un appel sans vraiment aider : `mesurer_nouveaux.py` les compte à
part. Les bus de remplacement restent à l'agent.

### Sur des messages jamais vus
`mesurer_nouveaux.py` rejoue des messages nouveaux avec et sans les routines apprises. Relevé du 26/12/2026
(Free AI, 72 messages écrits par `openai/gpt-oss-20b`, dans `data/questions/nouveaux_gpt-oss-20b.json`) :

- type reconnu : 33 sur 72 ; répondus par une routine : 8 ;
- appels au modèle : 157 sans routines, 142 avec (environ 10 % de moins, contre 30 % sur des questions rejouées) ;
- « ça circule ? » : 27 messages, 3 reconnus, aucun servi (gares non lues) ;
- à la relecture, aucune réponse de routine fausse, mais plusieurs incomplètes : pour un équipement en panne,
  elle ne dit pas à qui le signaler.

La reconnaissance des messages est ce qui limite les routines.

## La préparation : le code consulte, l'agent écrit
Sans routine, l'agent fait en général deux appels au modèle : un pour demander l'état du trafic, un pour écrire.
`preparation.py` retient, pour chaque profil de message (type, nombre de gares citées), les outils que l'agent a
consultés les fois précédentes, les lance avant le premier appel et les lui présente comme déjà faits.

```
PREPARATION=apprise python3 agent.py       # apprend pendant le rejeu, garde sortie/preparation.json
python3 mesurer_preparation.py mesurer --variante apprise --messages fichier.json
```

Mesure du 27/12/2026 (Free AI `auto/coding:free`, 110 vrais messages jamais utilisés pour apprendre ni régler,
non publiés ici). Apprentissage sur 333 autres messages ; `data/preparation.json` n'en garde que des comptes.

| Variante | Appels | Tokens | Réponses sans faute vue par le correcteur |
|---|---|---|---|
| Agent seul | 264 | 483 050 | 104 sur 110 |
| Routines | 251 | 460 471 | 104 sur 110 |
| Routines et préparation apprise | 140 | 266 112 | 102 sur 110 |
| Routines et règle d'une ligne (toujours lire l'état du trafic) | 144 | 269 367 | 100 sur 110 |

- Le gain vient de la préparation, **pas de l'apprentissage** : une règle d'une ligne fait presque aussi bien.
  L'agent consulte presque toujours la même chose, donc l'apprentissage retrouve cette règle en une dizaine de
  messages (100 plans sur 110 identiques au plan final). Il ne s'en écarte que pour 7 messages.
- À la relecture : moins de réponses perdues (« Je n'ai pas réussi à répondre » : 1 contre 6), mais l'agent
  demande moins souvent la gare quand la question est floue (13 contre 19) et affirme plus souvent que le trafic
  est normal (11 contre 6), alors qu'il sait seulement qu'aucun incident n'est signalé.
- Un seul passage par variante, avec un modèle qui ne répond pas deux fois pareil.

## « Ça reprend quand ? »
`duree_habituelle` regarde les anciennes pannes de même cause sur le RER B qui avaient duré au moins aussi longtemps,
et donne la fourchette dans laquelle la moitié d'entre elles se sont terminées. L'agent la présente comme une
statistique, à part de la fin affichée par l'opérateur. Il ne donne **aucune durée** quand il y a moins de 10 cas
comparables ou quand cette fourchette dépasse 2 h. Il n'utilise que les incidents des jours précédents.

Le modèle de `modele/` n'est pas utilisé ici : sur le RER B il n'est pas meilleur que ce calcul (voir
`modele/README.md`).

## Grèves et questions floues
`etat_trafic` donne les grèves du RER B déjà publiées à l'heure du rejeu, pour le jour même ou plus tard
(`data/greves.json`, relevés du 24/10 au 30/11/2026, écrit par `reconstruction/greves.py`). Sans annonce,
l'agent dit qu'il n'en voit pas, sans exclure une grève. Un jour de grève, la routine laisse la main.
La grève nationale du 05/11 n'apparaît dans les relevés que la nuit même, à 02:02.

Quand le voyageur parle de son train sans dire où il est et que la réponse en dépend, l'agent demande la gare
et la direction. La suite de l'échange n'est pas gérée : chaque question est traitée seule.

Ces deux consignes ont été testées avec le faux LLM, pas encore avec un vrai modèle.

## Noter les réponses
```
python3 evaluation.py                      # 9 journées, faux LLM, sans quota
LLM_MODEL=qwen/qwen3.8-27b python3 evaluation.py --jours 2026-11-18 --juge openai/gpt-oss-120b
python3 evaluation.py --comparer "1:2 2:1"  # tes notes contre celles du juge
```
Un dossier par modèle avec `--sortie sortie/freeai`, pour ne pas mélanger les notes.
Résultat dans `sortie/notes.md` : « juste dans X cas sur Y », les cas ratés, la feuille `sortie/a_noter.md`.

Juge contre notes humaines (26/12/2026, 12 réponses avec une note unique) : même note 8 fois, à un point près 10
fois (une note corrigée après coup, saisie par erreur). Il a mis 0 à 4 des 5 réponses ratées exprès. C'est trop peu pour le valider.

Trois choses sont notées séparément :
- **Les faits**, par du code (`correcteur.py`) : heure, durée, gare, cause, état du trajet, fait ou action
  inventés, reprise promise. La référence est ce qui était connu à l'heure de la réponse.
- **La suite** : une fourchette démentie ensuite n'est pas une faute, elle est comptée à part.
- **L'utilité**, par une autre IA que l'agent, barème de 0 à 2. **Provisoire** tant qu'elle n'est pas
  comparée à des notes humaines.

Les questions (`evaluation.questions`) sont fixes, environ 12 par journée, dont des pièges : fausse cause,
consigne à ignorer, équipement sans donnée, question floue. Trois des 9 journées sont calmes (une avec grève, deux
sans rien ou presque). Les journées sont dans `data/jours/` (`preparer.py`). Avec
`LANGFUSE=1`, les notes sont rattachées aux traces.

Quota Groq : une journée coûte environ 40 appels à l'agent, sur 100 par jour. Si la limite tombe, le compte
rendu garde les journées finies et une relance reprend grâce au cache.

Relevé du 26/12/2026, réponses aux voyageurs justes sur les faits : Free AI (`auto/coding:free`) 96 sur 109 sur
9 journées ; `qwen/qwen3.8-27b` 22 sur 22 sur 2 journées (quota épuisé). Free AI demandait la gare même pour un
ascenseur en panne (8 fois sur 9) ; la consigne ajoutée ensuite donne 9 sur 9 sur ces seules questions.

Ce que le code ne voit pas toujours : un incident terminé présenté comme encore en cours (repéré seulement si
rien n'est en cours), une cause supposée (« peut-être
l'affluence »), une phrase vague mais non fondée (« la ligne reste perturbée au-delà »), une gare
hors du RER B, une tournure que ses motifs ne prévoient pas.

## Langfuse
Chaque tour devient une trace (étapes du graphe, appels au modèle, outils), et un rejeu forme une session.

**Avec un proxy qui ajoute l'identification** : lui donner un secret « identifiant et mot de passe » pour
`cloud.langfuse.com`, clé publique en identifiant et clé secrète en mot de passe. Le proxy ajoute
l'identification ; les clés ne sont ni dans le code ni visibles par le programme. Puis :

```
LANGFUSE=1 python3 agent.py
```

**Sans proxy** (sur sa machine) : définir `LANGFUSE_PUBLIC_KEY` et `LANGFUSE_SECRET_KEY`.

`LANGFUSE_BASE_URL` vaut `https://cloud.langfuse.com` (Europe) par défaut. Sans l'un de ces deux réglages,
rien ne part. `sortie/traces.jsonl` est écrit dans tous les cas.

Vérifié le 25/12/2026 avec un vrai compte et le secret réseau :
- un rejeu avec le faux LLM : 23 traces (une par tour) et 33 appels au modèle, relus par l'API ;
- une question avec `qwen/qwen3.8-27b` : 3 appels avec leurs tokens (3 265 au total). Langfuse n'affiche pas
  de coût pour ce modèle.

Pour relire par l'API, utiliser `/api/public/v2/observations` : l'ancien `/api/public/traces` répond 410.

## Comment c'est fait
- `agent.py` : les déclencheurs du rejeu et les traces locales.
- `graphe.py` : un tour d'agent en graphe LangGraph (routine, préparation, modèle, outils, relance).
- `preparation.py`, `mesurer_preparation.py` : la préparation apprise et sa mesure.
- `routine.py`, `reperer.py`, `mesurer.py` : la routine, le repérage des suites répétées, sa mesure.
- `tri.py`, `comparer_tri.py`, `finetune.py`, `generer_questions.py`, `data/questions/` : la reconnaissance des questions libres.
- `quota.py` : cache des réponses et plafond d'appels par rejeu.
- `tracage.py` : envoi à Langfuse si les clés sont là.
- `outils.py` : `etat_trafic`, `duree_habituelle`, `publier`. Rien de postérieur à l'heure du rejeu.
- `ligne.py` : les gares et la lecture des portions touchées.
- `cerveaux.py` : faux LLM, client réel, consignes.
- `correcteur.py` et `evaluation.py` : la note des réponses ; l'agent ne les importe pas.
- `voyageurs.py` : avec un vrai LLM, les questions sont écrites par une IA à part (sans outils ni données de
  l'agent). Sans lui, les questions de `data/voyageurs.json` sont utilisées telles quelles.
- `sortie/traces.jsonl` : chaque appel au LLM et chaque outil, numérotés par tour.

## Limites
- Les heures viennent des relevés : un incident est vu quelques minutes après son début.
- La durée habituelle vient des incidents RER B à fin observée avant le jour rejoué ; elle penche
  probablement vers le court. Ce n'est pas un modèle entraîné.
- L'agent ne connaît que les messages publics : ni position des trains, ni équipements des gares.
- Un vrai LLM peut inventer ou se tromper ; le correcteur le constate après coup, il ne le bloque pas.
- Un rejeu complet coûte 37 appels à l'agent (40 000 tokens) : 2 par jour avec le même modèle.
