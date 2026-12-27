# Historique fiable, avril 2024 au 24 décembre 2026

```
python3 run_period.py <ratpstatus>/datas/json periode
python3 dataset.py periode/incidents.csv periode historique_incidents.csv   # CSV publié par ratpstatus.fr
```

- `periode/fiables.csv` : 30 638 incidents dont la fin a été observée (664 sur le RER B).
- `periode/ecartes.csv` : 25 909 incidents mis de côté, colonne `raison`. Rien n'est supprimé.

Pour entraîner : la cible est `duree_min`. N'utiliser en entrée que `mode`, `ligne`, `debut`, `premier_releve`
et les colonnes `*_initial(e)` (connues au premier relevé). `motif`, `bloquant`, `reprises` et `messages`
contiennent du futur.

## Ce que le tri retire
| Raison | Réseau | RER B |
|---|---|---|
| Fin seulement annoncée | 20 621 | 166 |
| Moins de 2 minutes | 2 947 | 0 |
| Planifié (grève, annonce à l'avance) | 1 096 | 34 |
| Trou de collecte | 192 | 6 |
| Plus de 24 heures | 101 | 1 |
| En cours ou déjà en cours au début | 17 | 2 |
| Désaccord avec le CSV publié | 935 | 47 |
| **Gardés** | **30 638 sur 56 547 (54 %)** | **664 sur 920 (72 %)** |

## Biais à garder en tête
- Les incidents écartés pour « fin seulement annoncée » ont des durées annoncées bien plus longues (médiane
  85 min contre 34 min gardés ; RER B 141 contre 84). Le jeu fiable penche probablement vers les incidents courts.
- Couverture très inégale selon la ligne : RER B 77 %, A 70 %, C 53 %, E 30 %, D 25 %, R 17 %, T12 11 %.
- Selon la cause (réseau) : « bagage oublié » gardé à 91 %, « conditions de départ non réunies » à 21 %.
- 839 libellés de motif différents, dont 86 avec au moins 20 cas : à regrouper avant le modèle.

## Contrôle face au CSV publié
La colonne `comparaison_csv` vaut `accord`, `désaccord` ou `non comparable`. Les découpes connues du CSV
(journée de service, ouverture, fermeture de ligne) comptent comme un accord. 1 691 incidents gardés ne sont pas
comparables (26 sur le RER B), surtout parce que le CSV en fusionne plusieurs ; ils restent dans le jeu.
Les incidents retirés sont plus longs (médiane 48 min contre 34 ; RER B 103 contre 82).
La couverture par ligne et par cause ci-dessus a été mesurée avant ce dernier retrait.
1 845 relevés sur 710 233 sont illisibles.
