# Causes regroupées et méthode simple sur le jeu trié (25/12/2026)

```
python3 evaluer.py periode
```

Les libellés de cause sont rangés en 16 familles (`causes.py`), à partir de ce qui était connu au premier relevé.

La méthode simple annonce la durée médiane passée pour la même cause et la même ligne. Apprise avant le
01/07/2026, testée sur les incidents à fin observée depuis. Erreur médiane en minutes (biais négatif : trop court).

| Apprentissage | Réseau (6 431 tests) | RER B (175 tests) |
|---|---|---|
| Jeu trié, libellés bruts | 17,8 (biais -1) | 49,5 (biais -32) |
| Jeu trié, familles | 17,8 (biais 0) | 47,3 (biais -28) |
| Familles, avec les fins seulement annoncées | 18,5 (biais +4) | 46,2 (biais -16) |

- Regrouper les causes ne change presque rien à cette méthode. Cela servira surtout au modèle.
- Écarter les fins annoncées raccourcit la prédiction sur le RER B d'environ 12 min par incident
  (médiane des prédictions : 71 min contre 88). Sur le réseau, l'effet médian est de 3 min.
- Sur ce test, les garder aide un peu le RER B (erreur moyenne -2 min, intervalle à 95 % : 0,3 à 3,8) et nuit
  un peu au réseau (+1,2 min).
- La vraie durée des incidents écartés reste inconnue. Sur le RER B, quand la fin est observée, elle arrive avant
  la première heure annoncée dans 70 % des cas (médiane : 33 min plus tôt). Les durées annoncées sont donc
  probablement trop longues.
- RER B : les incidents testés sont plus longs que ceux d'avant juillet (médiane 103 min contre 80), d'où une
  partie du biais.
- La « fin annoncée » du métro et du tram est souvent la fin de service : elle ne dit rien de la durée.

## Après retrait des désaccords avec le CSV
Même méthode (familles), apprise et testée sur le nouveau jeu : réseau 17,5 min (6 292 tests), RER B 48,4 min
(169 tests), contre 17,8 et 47,3 avant. Le tableau ci-dessus porte sur le jeu d'avant ce retrait.
