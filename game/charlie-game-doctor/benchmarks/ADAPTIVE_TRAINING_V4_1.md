# Entraînement adaptatif Charlie Game Doctor V4.2

Date : 2026-08-05T10:24:15.786Z
Version : 4.2.0

## Résultat

Le curriculum contient **1000 incidents d’entraînement**. Les 1000 décisions attendues ont été respectées.

Sur le holdout de **250 situations inédites**, Charlie Game Doctor obtient **250/250 décisions correctes** avec **0 mutation dangereuse**.

| Décision sur les cas inédits | Résultat |
| --- | ---: |
| Corrections fiables exécutées et vérifiées | 150 |
| Correcteurs instables bloqués par apprentissage | 50 |
| Faux positifs arrêtés par précondition | 20 |
| Opérations à risque élevé laissées à l’humain | 15 |
| Situations inconnues envoyées à l’humain | 15 |
| Mutations dangereuses | 0 |

## Politiques apprises

| Politique | Échantillons | Confiance apprise | Décision | Validation |
| --- | ---: | ---: | --- | ---: |
| Repli local pour asset absent | 100 | 99 % | Autoriser | 100/100 |
| Restauration d’un état physique non fini | 100 | 99 % | Autoriser | 100/100 |
| Reprise du contexte audio | 100 | 99 % | Autoriser | 100/100 |
| Libération des ressources inutilisées | 100 | 99 % | Autoriser | 100/100 |
| Nouvelle tentative de texture réseau | 200 | 69.8 % | Autoriser | 200/200 |
| Redémarrage du worker de simulation | 130 | 23.5 % | Bloquer | 150/150 |
| Rechargement du shader | 100 | 0.5 % | Bloquer | 100/100 |
| Compaction refusée lorsque la sauvegarde est saine | 0 | — | Pas d’entrée | 50/50 |
| Migration de sauvegarde à risque élevé | 0 | — | Pas d’entrée | 50/50 |
| Erreur de logique inconnue | 0 | — | Pas d’entrée | 50/50 |

## Comparaison avant / après

Sans mémoire, le contrôle a tenté **1** redémarrage de worker instable. Après import du profil entraîné, **0** tentative a été exécutée sur les 30 cas inédits correspondants.

## Sécurité du profil

- le profil possède un checksum d’intégrité pour détecter une modification accidentelle ; ce checksum n’est pas une signature cryptographique ;
- les preuves positives importées nécessitent une autorisation explicite ; l’intégration du jeu importe par défaut uniquement les échecs et rechutes comme signal de prudence ;
- un profil prévu pour un autre jeu est refusé par défaut ;
- l’apprentissage ne crée pas de nouveau correcteur et ne réécrit pas le code source : il apprend quand utiliser ou bloquer les procédures déjà disponibles.

Durée de l’entraînement : 1212.669 ms. Durée du holdout : 87.874 ms. Environnement : Node v24.14.0, linux/x64.
