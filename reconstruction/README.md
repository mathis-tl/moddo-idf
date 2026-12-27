# Reconstruction des incidents (RER B et réseau ferré)

Novembre 2026, relevés bruts de `wincelau/ratpstatus` (commit 4006d2c).

```
python3 -m pytest tests
python3 run_month.py <ratpstatus>/datas/json 2026-11 sortie
./regenerer_csv.sh <ratpstatus> /tmp/ref $(seq -f "202611%02g" 1 30)
python3 compare.py sortie/incidents.csv /tmp/ref/out/*.csv   # mêmes résultats qu'avec le CSV publié, filtré sur novembre
```

## Référence
CSV publié (`https://ratpstatus.fr/export/historique_incidents.csv`), téléchargé après le 25/12/2026.
Recalculé en local avec `regenerer_csv.sh`, novembre donne les mêmes 2 106 incidents avec les mêmes bornes.

## Règles
Rattachement, dans l'ordre et sans regarder le futur, sur une même ligne :
1. même `disruption_id` ;
2. même début (à la seconde ; si le début est rond, même motif ou même titre) ;
3. même motif, pendant l'incident ou à moins de 15 min.

Type de fin :
- `cloturee` : l'opérateur publie ou corrige une fin déjà passée (fin observée) ;
- `retrait` : le message disparaît avant sa fin prévue (fin observée, à 2 min près) ;
- `theorique` : la fin prévue est atteinte, rien ne confirme la reprise ;
- `trou` : collecte interrompue plus de 5 min ; `en_cours` : encore actif au dernier relevé.

`chronologie.jsonl` donne ce qui était connu à chaque instant (message, gravité, fin prévue).

## Résultats
23 040 relevés lus (31/10 au 01/12), 7 illisibles. 2 104 incidents reconstruits, 2 106 dans le CSV
(hors travaux). 1 812 sont identiques à 2 min près.

Fins : 933 clôturées, 410 retraits, 762 théoriques (36 %), 2 en cours.
RER B : 50 incidents, 38 retraits, 12 théoriques.

## Écarts (173 groupes différents, un groupe peut cumuler)
| Nombre | Écart | Explication |
|---|---|---|
| 51 | début plus tard dans le CSV (entre 4 h et 6 h) | le CSV coupe à l'heure d'ouverture de la ligne |
| 40 | fin plus tôt dans le CSV (entre 0 h et 4 h) | le CSV coupe à la fermeture de la ligne |
| 50 | le CSV fusionne plusieurs incidents | il regroupe par motif normalisé à 15 min près, y compris quand le motif est vide (surtout des trams) ; nos motifs gardent les différences de libellé |
| 21 | fin plus tôt dans le CSV, en journée | en partie : sa fusion de messages de même titre garde parfois la fin du plus ancien (vérifié sur la ligne N le 03/11) ; le reste n'est pas expliqué |
| 19 | coupé entre deux journées | le CSV découpe par journée de service (4 h à 3 h) |
| 15 | fin plus tard dans le CSV | non expliqué en détail |
| 12 | le CSV fait plusieurs incidents | nous les rattachons (même début ou même cause) |
| 8 | autres débuts (7 plus tôt, 1 plus tard) | non expliqué en détail |
| 2 | encore en cours chez nous | toujours publiés au dernier relevé |

- 7 groupes seulement dans le CSV : incidents commencés avant la fenêtre (01/11 à 4 h).
- 17 incidents seulement chez nous : 8 marqués planifiés, 3 de nuit (hors service), 6 non expliqués.

## Méthode simple (erreur absolue médiane, minutes)
Médianes apprises avant le 01/07/2026, une ligne par `id incident` (première journée). Mêmes incidents de novembre (appariés un à un), seule la durée change.
La cause est celle du CSV dans les deux colonnes.

| Test | n | Médiane globale CSV / nous | Par cause et ligne CSV / nous |
|---|---|---|---|
| Réseau | 1 745 | 40,7 / 40,9 | 21,5 / 22,3 |
| RER B | 44 | 39,2 / 31,4 | 43,5 / 45,2 |
| Réseau, fins observées | 1 140 | 41,2 / 41,2 | 18,6 / 18,8 |
| Réseau, fins théoriques | 605 | 38,0 / 39,3 | 31,1 / 31,9 |

Les fins théoriques sont bien moins prévisibles par cette méthode : les séparer pour le modèle de durée.
44 incidents RER B, c'est trop peu pour conclure.

## Différence avec le brief
Le CSV répète un incident à chaque journée de service où il dure. Le brief compte une ligne par
`id incident` : on retrouve exactement ses 902 incidents RER B (réseau : 53 506 contre 53 477).
Sans cela : 56 264 et 917. Avec ce dédoublonnage, test depuis le 01/07 (globale / par cause et ligne) :
réseau 39,9 / 22,2 (brief 39,8 / 22,6), RER B 58,2 / 56,9 (brief 57,6 / 52,6).
L'écart RER B par cause reste inexpliqué.
