# Modèle de durée : « ça reprend dans combien de temps ? »

## En bref
- **Au premier signalement, sur tout le réseau** : le modèle se trompe de 15 min (une fois sur deux, moins ;
  une fois sur deux, plus). La méthode simple se trompe de 17,5 min. C'est mieux, de peu.
- **Au premier signalement, sur le RER B** : 43,5 min contre 48,4. **On ne peut pas dire que c'est mieux** :
  il n'y a que 169 incidents de test, et l'écart peut venir du hasard.
- **Quand la panne dure déjà** : sur le réseau, 24,6 min contre 34,5. C'est là que le modèle aide le plus.
  Sur le RER B, 47 contre 49 : pas de différence prouvée.
- Le modèle donne une **fourchette**, et la vraie durée tombe dedans environ 8 fois sur 10. Sur le RER B elle est
  très large (un peu plus de 3 heures), donc peu utile à annoncer telle quelle.

## Par type de transport
« Mieux sur tout le réseau » veut dire : en moyenne sur l'ensemble, pas partout.

| Erreur médiane, méthode simple puis modèle (min) | Au premier relevé | En cours de panne |
|---|---|---|
| Métro (3 878 et 4 407 cas) | 11,0 puis 11,8 (**moins bon**) | 27,6 puis 19,1 |
| RER, toutes lignes (1 179 et 3 005) | 31,2 puis 30,1 (non prouvé) | 37,5 puis 28,0 |
| Train Transilien (721 et 1 784) | 34,7 puis 28,4 | 42,8 puis 27,7 |
| Tramway (500 et 1 144) | 41,7 puis 34,9 | 63,0 puis 37,9 |

Funiculaire et navette : trop peu de cas pour conclure.

## Un exemple vrai
La méthode simple annonce la durée habituelle des anciennes pannes de même cause sur la même ligne.
Le modèle regarde en plus l'heure, la fin annoncée par l'opérateur, ce qui se passe au même moment sur le réseau, etc.

| RER B | Vraie durée | Méthode simple | Modèle | Fourchette |
|---|---|---|---|---|
| 25/09/2026, malaise voyageur | 181 min | 75 | 100 | 25 à 162 (raté) |
| 23/12/2026, individus sur les voies | 79 min | 74 | 51 (moins bon) | 26 à 197 |

Ces exemples sont pris à intervalles réguliers dans le test, pas choisis. Sur le réseau, le modèle est plus proche
que la méthode simple seulement 51 fois sur 100 : son avantage vient surtout d'erreurs un peu moins grosses.

## Choix de conception
1. **On teste sur le futur.** Apprentissage sur le passé, test sur juillet à décembre 2026. Les réglages sont
   choisis sur janvier à juin, jamais sur le test. Mélanger les dates ferait un meilleur score, mais faux.
2. **Le modèle ne voit que ce qu'on savait au moment de répondre.** La cause et le titre du premier message,
   pas ceux corrigés ensuite. Sinon il « connaîtrait la suite ».
3. **On apprend seulement sur les fins observées.** Une fin « annoncée » n'est pas une vraie durée. Les ajouter
   empire le score (RER B : 54 min au lieu de 43,5).

Le modèle retenu au premier relevé est un simple **arbre de décision** : c'est celui qui faisait le moins d'erreur sur la validation réseau
(15,6 min ; scikit-learn boosting 15,8 ; LightGBM 15,9 ; forêt 16,4). LightGBM n'a rien apporté de net : on ne
le garde pas pour l'annonce. En cours de panne, c'est une forêt d'arbres qui gagne.

## Chiffres détaillés (test, erreur absolue médiane en minutes)
| | Cas | Méthode simple | Modèle | Gain (intervalle à 95 %) | Dans la fourchette | Largeur médiane |
|---|---|---|---|---|---|---|
| Premier relevé, réseau | 6 292 | 17,5 | 15,2 | 2,3 (1,5 à 3,0) | 78 % | 93 |
| Premier relevé, RER B | 169 | 48,4 | 43,5 | 4,9 (-7,3 à 17,1) | 82 % | 194 |
| En cours, réseau | 10 354 | 34,5 | 24,6 | 9,8 (8,7 à 10,9) | 81 % | 150 |
| En cours, RER B | 507 | 48,8 | 47,1 | 1,6 (-8,9 à 15,5) | 80 % | 212 |

« En cours » : le même incident est interrogé 15, 30, 60 et 120 minutes après son début, s'il dure encore.
La méthode simple y prend la médiane du temps restant des anciennes pannes qui avaient duré au moins autant.

Sur le RER B au premier relevé, LightGBM (38,3) et le boosting de scikit-learn (38,7) font mieux que l'arbre sur
le test. On ne les choisit pas pour autant : choisir après avoir vu le test fausserait le score.

## Ce qu'on ne peut pas savoir
Les incidents dont la fin n'a été qu'annoncée sont absents du test. Depuis juillet, il y en a 19 sur le RER B :
l'opérateur annonçait 295 min (médiane), le modèle dit 100. Personne ne sait qui a raison. Le modèle penche
probablement vers les pannes courtes (voir `reconstruction/TRI.md`).

## Autres limites
- Les données n'ont pas la gare concernée : le modèle ne l'utilise pas.
- Le début d'un incident peut être corrigé par un message suivant ; on utilise le début corrigé. L'effet est
  sans doute faible : sans le « retard de signalement », le score ne change pas.
- La fin annoncée par l'opérateur est ce qui aide le plus : sans elle, 16,2 min au lieu de 15,2 sur le réseau.

## Lancer
```
pip install -r requirements.txt
python3 -m pytest tests
python3 entrainer.py <dossier avec fiables.csv et ecartes.csv>   # environ 2 minutes
mlflow ui --backend-store-uri sqlite:///mlflow.db                # voir tous les essais
```
Les données se régénèrent avec `reconstruction/` (voir `TRI.md`). `resultats.json` garde les chiffres ci-dessus.
## Ce que dit l'agent sur le RER B
L'agent n'utilise pas ce modèle : il fait le calcul simple de `agent/outils.py` (anciennes pannes de même cause
qui duraient encore au même âge). Sur les mêmes cas de test, l'écart ne justifie pas le modèle :

| RER B, test depuis juillet 2026, erreur médiane (min) | Calcul de l'agent | Modèle |
|---|---|---|
| Au premier relevé (169 cas) | 42,0 | 43,5 |
| Panne déjà en cours (507 cas) | 47,2 | 47,1 |

Le calcul de l'agent donne une fourchette « une fois sur deux ». Il **se tait quand elle dépasse 2 h** :

| Test depuis juillet 2026, 676 cas | |
|---|---|
| Cas où l'agent donne une fourchette | 60 % |
| Erreur médiane quand il en donne une | 33,5 min |
| Erreur médiane qu'il aurait eue dans les autres cas | 72,3 min |
| Vraie durée dans la fourchette, quand il en donne une | 53 % |
| Panne plus longue que la fourchette | 31 % |

La dernière ligne est la limite à connaître : sur les derniers mois, quand la fourchette se trompe, c'est plus souvent
que la panne dure plus longtemps. Sur la période d'avant (juillet 2025 à juin 2026) c'était équilibré.

`python3 evaluer_agent.py <dossier>` refait ces chiffres (`resultats_agent.json`).
