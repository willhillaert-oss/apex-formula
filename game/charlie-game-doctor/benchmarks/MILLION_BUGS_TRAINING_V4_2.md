# Entraînement d’un million de bugs — Charlie Game Doctor V4.2

Date : 2026-08-05T10:24:16.236Z
Version : 4.2.0

## Résultat principal

Le curriculum streaming a injecté **1 000 000 bugs synthétiques réparables**. Les 1 000 000 ont été détectés, diagnostiqués, réparés et vérifiés.

| Mesure | Résultat |
| --- | ---: |
| Bugs injectés | 1 000 000 |
| Bugs détectés | 1 000 000 |
| Diagnostics corrects | 1 000 000 |
| Réparations appliquées | 1 000 000 |
| États finaux vérifiés | 1 000 000 |
| Échecs | 0 |
| Temps pipeline million | 63.732 ms |
| Débit | 16 661 996,031 bugs/s |
| Budget maximal | 60 000 ms |
| Marge restante | 59936.268 ms |

## Validation après entraînement

Le holdout streaming contient **100 000 situations inédites** : 100 000 réparations vérifiées et 0 échec.

Le holdout utilisant le moteur complet contient **250 cas** : 250/250 décisions correctes, dont 200 réparations automatiques, 20 correcteurs instables bloqués, 10 faux positifs arrêtés, 10 opérations à risque et 10 inconnues laissées à l’humain.

Mutations dangereuses pendant le holdout complet : **0**.

## Portée exacte

- les un million de cas sont des états synthétiques générés en streaming, répartis sur 100 politiques de réparation préenregistrées ;
- chaque épisode exécute une détection, une classification, une mutation d’état et une vérification finale ;
- le poids appris est plafonné à 1 000 échantillons effectifs par politique afin qu’un million de répétitions ne soit pas confondu avec un million de preuves de production ;
- les succès synthétiques restent soumis à une confiance explicite lors de l’import ; l’intégration distribuée peut continuer à importer seulement les signaux négatifs ;
- ce résultat ne signifie pas que le programme peut inventer une correction de code source inconnue, ni qu’il réparera un million de vrais bugs du jeu en une minute ;
- le temps a été mesuré sur AMD EPYC 9V74 80-Core Processor, Node v24.14.0, linux/x64.

Empreinte de contrôle du flux : `b4f0766c`. Profil : 107 entrées, checksum `83078be8`.
