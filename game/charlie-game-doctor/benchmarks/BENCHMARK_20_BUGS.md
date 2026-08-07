# Benchmark Charlie Game Doctor V4.2 — 20 bugs

Date : 2026-08-05T10:24:13.828Z
Version : 4.2.0

## Résultat

- Détectés : 20/20
- Diagnostics corrects : 20/20
- États récupérés : 20/20
- Tests entièrement réussis : 20/20
- Bugs non réparables envoyés dans la boîte spéciale : 5/5
- Temps total mesuré : 21.271 ms
- Temps end-to-end cumulé : 13.959 ms
- Médiane par bug : 0.375 ms
- P95 par bug : 3.033 ms

## Défaut découvert pendant le benchmark

Le premier passage a réussi 13 cas sur 20. Les sept contrôles de télémétrie et invariants restants étaient neutralisés pendant les trois premières secondes par une erreur dans le cooldown anti-répétition. Le défaut a été corrigé dans la version 1.1.0 et verrouillé par un test de non-régression. Le passage final réussit les 20 cas.

## Délai attendu dans le jeu réel

- Erreurs JavaScript, promesses, assets et WebGL : traitement dans le même tour de boucle événementielle.
- Anomalies d’état, télémétrie et invariants : entre 0 et 1 000 ms avec le réglage V52.2 par défaut.
- Chargement trop long : signalement au franchissement de la limite configurée de 10 secondes.
- FPS trop bas : signalement après 7 secondes de faibles performances continues afin d’éviter les faux positifs.

## Détail

| ID | Bug injecté | Famille | Détection + diagnostic | Récupération | Résultat |
| --- | --- | --- | ---: | ---: | --- |
| BUG-01 | Voiture utilisée avant initialisation | JavaScript | 2.506 ms | 0.527 ms | Réussi |
| BUG-02 | Méthode de physique écrasée | JavaScript | 0.406 ms | 0.149 ms | Réussi |
| BUG-03 | Promesse de grille IA rejetée | Asynchrone | 0.251 ms | 0.153 ms | Réussi |
| BUG-04 | GLB du circuit absent | Asset | 0.275 ms | 0.118 ms | Réussi |
| BUG-05 | Requête de texture en erreur | Réseau/Asset | 0.238 ms | 0.124 ms | Réussi |
| BUG-06 | Contexte WebGL perdu | Rendu | 0.189 ms | 0.101 ms | Réussi |
| BUG-07 | Chargement du circuit hors délai | Chargement | 0.479 ms | 0.1 ms | Réussi |
| BUG-08 | Thread principal bloqué | Performance | 0.208 ms | 0.128 ms | Réussi |
| BUG-09 | FPS durablement trop bas | Performance | 0.219 ms | 0.175 ms | Réussi |
| BUG-10 | Mémoire saturée entre deux circuits | Mémoire | 0.43 ms | 0.16 ms | Réussi |
| BUG-11 | Quota de sauvegarde dépassé | Sauvegarde | 0.331 ms | 0.085 ms | Réussi |
| BUG-12 | Vitesse NaN dans la physique | Physique | 0.288 ms | 0.075 ms | Réussi |
| BUG-13 | Position Infinity après collision | Physique | 3.556 ms | 0.082 ms | Réussi |
| BUG-14 | Carburant négatif | Télémétrie | 0.28 ms | 0.095 ms | Réussi |
| BUG-15 | Téléportation impossible de la voiture | Physique | 0.176 ms | 0.071 ms | Réussi |
| BUG-16 | Numéro de tour impossible | Règle de course | 1.013 ms | 0.068 ms | Réussi |
| BUG-17 | Pit-stop déclenché hors pit-lane | Règle de course | 0.134 ms | 0.058 ms | Réussi |
| BUG-18 | Voiture joueur disparue en course | Scène | 0.144 ms | 0.091 ms | Réussi |
| BUG-19 | Température de frein impossible | Télémétrie | 0.184 ms | 0.059 ms | Réussi |
| BUG-20 | IA bloquée sans progression | IA de course | 0.138 ms | 0.094 ms | Réussi |

## Routage des bugs non réparables

| ID | Bug | Boîte spéciale | Explication | Étapes de correction |
| --- | --- | --- | --- | --- |
| INBOX-01 | Erreur de logique inconnue | Oui | Oui | Oui |
| INBOX-02 | Asset sans solution de repli | Oui | Oui | Oui |
| INBOX-03 | Violation métier non récupérable | Oui | Oui | Oui |
| INBOX-04 | Sauvegarde incompatible | Oui | Oui | Oui |
| INBOX-05 | Correction automatique ayant échoué | Oui | Oui | Oui |

## Limite du test

Les 20 pannes sont synthétiques et les récupérations sûres sont enregistrées à l’avance. Le benchmark mesure le moteur de détection, de diagnostic, de priorisation et d’exécution des récupérations. Il ne démontre pas qu’un bug inconnu dans le code source peut être corrigé automatiquement en quelques millisecondes. Un correctif source doit encore être généré, testé et validé avant publication.
