# Benchmark Charlie Game Doctor V4.2 — 250 bugs réparables

Date : 2026-08-05T10:24:14.219Z
Version : 4.2.0

## Verdict

**250/250 bugs ont été détectés, diagnostiqués, réparés et vérifiés.**

Le traitement complet des 250 pannes injectées dans une même session a pris **123.885 ms** sur la machine de test. Le débit mesuré est de **2018.001 bugs/s**.

| Contrôle | Résultat |
| --- | ---: |
| Bugs distincts injectés | 250 |
| Incidents détectés | 250 |
| Diagnostics corrects | 250 |
| Corrections automatiques déclarées réussies | 250 |
| Vérifications finales réussies | 250 |
| Bugs envoyés par erreur dans « À corriger » | 0 |
| Pic de corrections simultanées | 16/16 |
| Pic dans la file | 234 |

## Mesures de temps

| Mesure | Temps |
| --- | ---: |
| Mur complet : première injection → dernière correction vérifiée | 123.885 ms |
| Injection + détection + diagnostic des 250 | 94.816 ms |
| Vidage final de la file après la dernière injection | 29.069 ms |
| Moyenne end-to-end par bug | 69.522 ms |
| Médiane end-to-end | 73.346 ms |
| P95 end-to-end | 92.69 ms |
| P99 end-to-end | 97.899 ms |
| Maximum end-to-end | 100.138 ms |
| Exécution interne cumulée des correcteurs | 216.304 ms |

## Répartition par famille

| Famille | Réussis | Moyenne end-to-end | P95 |
| --- | ---: | ---: | ---: |
| JavaScript | 20/20 | 95.058 ms | 98.169 ms |
| Asynchrone | 10/10 | 90.685 ms | 91.362 ms |
| Assets | 10/10 | 88.532 ms | 89.128 ms |
| Réseau / Assets | 10/10 | 87.878 ms | 88.229 ms |
| Rendu | 20/20 | 62.741 ms | 86.335 ms |
| Chargement | 10/10 | 84.154 ms | 84.881 ms |
| Performance | 20/20 | 80.869 ms | 81.836 ms |
| Mémoire | 10/10 | 78.554 ms | 79.587 ms |
| Sauvegarde | 10/10 | 75.349 ms | 76.326 ms |
| Physique | 30/30 | 70.362 ms | 80.419 ms |
| Télémétrie | 30/30 | 71.206 ms | 75.503 ms |
| Règles de course | 20/20 | 59.257 ms | 61.421 ms |
| Scène 3D | 10/10 | 53.701 ms | 55.129 ms |
| IA de course | 10/10 | 48.553 ms | 50.372 ms |
| Sous-systèmes | 10/10 | 43.324 ms | 45.33 ms |
| Workers / Electron | 10/10 | 35.349 ms | 37.051 ms |
| Audio | 10/10 | 31.411 ms | 33.173 ms |

## Les 25 types de panne testés

Chaque type est décliné dans dix contextes différents, soit 250 états fautifs distincts.

| Type | Zone | Diagnostic attendu | Réussis |
| --- | --- | --- | ---: |
| Voiture joueur utilisée avant initialisation | cycle de course | `js.null_reference` | 10/10 |
| Fonction de physique écrasée par une donnée | physique | `js.not_function` | 10/10 |
| Initialisation asynchrone de la grille IA rejetée | IA de course | `promise.unhandled` | 10/10 |
| Modèle GLB du circuit absent ou mal nommé | circuits 3D | `asset.load_failed` | 10/10 |
| Texture de piste indisponible sur le chemin demandé | textures | `asset.load_failed` | 10/10 |
| Contexte WebGL perdu pendant le rendu | WebGL | `webgl.context_lost` | 10/10 |
| Chargement du circuit supérieur au délai | streaming | `performance.load_timeout` | 10/10 |
| Thread principal bloqué par une tâche longue | boucle principale | `performance.freeze` | 10/10 |
| FPS durablement insuffisant | qualité graphique | `performance.low_fps` | 10/10 |
| Mémoire saturée après plusieurs changements de scène | ressources 3D | `memory.pressure` | 10/10 |
| Quota de sauvegarde locale dépassé | progression et replays | `storage.quota` | 10/10 |
| Vitesse NaN dans le moteur physique | cinématique | `state.non_finite` | 10/10 |
| Position Infinity après une collision | collisions | `state.non_finite` | 10/10 |
| Carburant négatif ou hors capacité | carburant | `state.value_range` | 10/10 |
| Température de frein physiquement impossible | freins | `state.value_range` | 10/10 |
| Pression de pneu impossible | pneus | `state.value_range` | 10/10 |
| Téléportation impossible de la voiture | position monde | `state.value_range` | 10/10 |
| Numéro de tour supérieur à la longueur de course | comptage des tours | `state.invariant` | 10/10 |
| Pit-stop actif hors de la pit-lane | stands | `state.invariant` | 10/10 |
| Voiture joueur disparue de la scène | graphe de scène | `state.invariant` | 10/10 |
| Voiture IA bloquée sans progression | navigation IA | `state.invariant` | 10/10 |
| Sous-système interne en état défaillant | services du jeu | `subsystem.unhealthy` | 10/10 |
| Shader GPU invalide ou incompatible | shaders | `render.shader_failed` | 10/10 |
| Worker de simulation arrêté | worker IA-physique | `worker.crashed` | 10/10 |
| Contexte audio suspendu | moteur audio | `audio.suspended` | 10/10 |

## Catalogue complet des 250 injections

| ID | Bug injecté | Famille | Diagnostic | End-to-end | Résultat |
| --- | --- | --- | --- | ---: | --- |
| BUG-001 | Voiture joueur utilisée avant initialisation — Spa / course sèche | JavaScript | `js.null_reference` | 100.138 ms | Réussi |
| BUG-002 | Voiture joueur utilisée avant initialisation — Spa / pluie | JavaScript | `js.null_reference` | 97.887 ms | Réussi |
| BUG-003 | Voiture joueur utilisée avant initialisation — Zandvoort / course | JavaScript | `js.null_reference` | 97.414 ms | Réussi |
| BUG-004 | Voiture joueur utilisée avant initialisation — Zandvoort / virage relevé | JavaScript | `js.null_reference` | 97.184 ms | Réussi |
| BUG-005 | Voiture joueur utilisée avant initialisation — Monaco / course | JavaScript | `js.null_reference` | 97.899 ms | Réussi |
| BUG-006 | Voiture joueur utilisée avant initialisation — Monaco / tunnel | JavaScript | `js.null_reference` | 97.616 ms | Réussi |
| BUG-007 | Voiture joueur utilisée avant initialisation — Monza / qualifications | JavaScript | `js.null_reference` | 97.468 ms | Réussi |
| BUG-008 | Voiture joueur utilisée avant initialisation — Silverstone / course | JavaScript | `js.null_reference` | 97.312 ms | Réussi |
| BUG-009 | Voiture joueur utilisée avant initialisation — garage / changement de livrée | JavaScript | `js.null_reference` | 98.169 ms | Réussi |
| BUG-010 | Voiture joueur utilisée avant initialisation — replay / caméra TV | JavaScript | `js.null_reference` | 94.632 ms | Réussi |
| BUG-011 | Fonction de physique écrasée par une donnée — Spa / course sèche | JavaScript | `js.not_function` | 92.516 ms | Réussi |
| BUG-012 | Fonction de physique écrasée par une donnée — Spa / pluie | JavaScript | `js.not_function` | 92.292 ms | Réussi |
| BUG-013 | Fonction de physique écrasée par une donnée — Zandvoort / course | JavaScript | `js.not_function` | 92.142 ms | Réussi |
| BUG-014 | Fonction de physique écrasée par une donnée — Zandvoort / virage relevé | JavaScript | `js.not_function` | 92.006 ms | Réussi |
| BUG-015 | Fonction de physique écrasée par une donnée — Monaco / course | JavaScript | `js.not_function` | 92.792 ms | Réussi |
| BUG-016 | Fonction de physique écrasée par une donnée — Monaco / tunnel | JavaScript | `js.not_function` | 92.69 ms | Réussi |
| BUG-017 | Fonction de physique écrasée par une donnée — Monza / qualifications | JavaScript | `js.not_function` | 92.59 ms | Réussi |
| BUG-018 | Fonction de physique écrasée par une donnée — Silverstone / course | JavaScript | `js.not_function` | 92.484 ms | Réussi |
| BUG-019 | Fonction de physique écrasée par une donnée — garage / changement de livrée | JavaScript | `js.not_function` | 93.308 ms | Réussi |
| BUG-020 | Fonction de physique écrasée par une donnée — replay / caméra TV | JavaScript | `js.not_function` | 92.617 ms | Réussi |
| BUG-021 | Initialisation asynchrone de la grille IA rejetée — Spa / course sèche | Asynchrone | `promise.unhandled` | 90.613 ms | Réussi |
| BUG-022 | Initialisation asynchrone de la grille IA rejetée — Spa / pluie | Asynchrone | `promise.unhandled` | 90.392 ms | Réussi |
| BUG-023 | Initialisation asynchrone de la grille IA rejetée — Zandvoort / course | Asynchrone | `promise.unhandled` | 90.253 ms | Réussi |
| BUG-024 | Initialisation asynchrone de la grille IA rejetée — Zandvoort / virage relevé | Asynchrone | `promise.unhandled` | 90.134 ms | Réussi |
| BUG-025 | Initialisation asynchrone de la grille IA rejetée — Monaco / course | Asynchrone | `promise.unhandled` | 90.91 ms | Réussi |
| BUG-026 | Initialisation asynchrone de la grille IA rejetée — Monaco / tunnel | Asynchrone | `promise.unhandled` | 90.788 ms | Réussi |
| BUG-027 | Initialisation asynchrone de la grille IA rejetée — Monza / qualifications | Asynchrone | `promise.unhandled` | 90.668 ms | Réussi |
| BUG-028 | Initialisation asynchrone de la grille IA rejetée — Silverstone / course | Asynchrone | `promise.unhandled` | 90.542 ms | Réussi |
| BUG-029 | Initialisation asynchrone de la grille IA rejetée — garage / changement de livrée | Asynchrone | `promise.unhandled` | 91.362 ms | Réussi |
| BUG-030 | Initialisation asynchrone de la grille IA rejetée — replay / caméra TV | Asynchrone | `promise.unhandled` | 91.183 ms | Réussi |
| BUG-031 | Modèle GLB du circuit absent ou mal nommé — Spa / course sèche | Assets | `asset.load_failed` | 89.128 ms | Réussi |
| BUG-032 | Modèle GLB du circuit absent ou mal nommé — Spa / pluie | Assets | `asset.load_failed` | 88.826 ms | Réussi |
| BUG-033 | Modèle GLB du circuit absent ou mal nommé — Zandvoort / course | Assets | `asset.load_failed` | 88.496 ms | Réussi |
| BUG-034 | Modèle GLB du circuit absent ou mal nommé — Zandvoort / virage relevé | Assets | `asset.load_failed` | 88.173 ms | Réussi |
| BUG-035 | Modèle GLB du circuit absent ou mal nommé — Monaco / course | Assets | `asset.load_failed` | 88.876 ms | Réussi |
| BUG-036 | Modèle GLB du circuit absent ou mal nommé — Monaco / tunnel | Assets | `asset.load_failed` | 88.596 ms | Réussi |
| BUG-037 | Modèle GLB du circuit absent ou mal nommé — Monza / qualifications | Assets | `asset.load_failed` | 88.449 ms | Réussi |
| BUG-038 | Modèle GLB du circuit absent ou mal nommé — Silverstone / course | Assets | `asset.load_failed` | 88.313 ms | Réussi |
| BUG-039 | Modèle GLB du circuit absent ou mal nommé — garage / changement de livrée | Assets | `asset.load_failed` | 88.32 ms | Réussi |
| BUG-040 | Modèle GLB du circuit absent ou mal nommé — replay / caméra TV | Assets | `asset.load_failed` | 88.145 ms | Réussi |
| BUG-041 | Texture de piste indisponible sur le chemin demandé — Spa / course sèche | Réseau / Assets | `asset.load_failed` | 88.008 ms | Réussi |
| BUG-042 | Texture de piste indisponible sur le chemin demandé — Spa / pluie | Réseau / Assets | `asset.load_failed` | 87.809 ms | Réussi |
| BUG-043 | Texture de piste indisponible sur le chemin demandé — Zandvoort / course | Réseau / Assets | `asset.load_failed` | 87.633 ms | Réussi |
| BUG-044 | Texture de piste indisponible sur le chemin demandé — Zandvoort / virage relevé | Réseau / Assets | `asset.load_failed` | 87.505 ms | Réussi |
| BUG-045 | Texture de piste indisponible sur le chemin demandé — Monaco / course | Réseau / Assets | `asset.load_failed` | 88.084 ms | Réussi |
| BUG-046 | Texture de piste indisponible sur le chemin demandé — Monaco / tunnel | Réseau / Assets | `asset.load_failed` | 87.944 ms | Réussi |
| BUG-047 | Texture de piste indisponible sur le chemin demandé — Monza / qualifications | Réseau / Assets | `asset.load_failed` | 87.815 ms | Réussi |
| BUG-048 | Texture de piste indisponible sur le chemin demandé — Silverstone / course | Réseau / Assets | `asset.load_failed` | 87.684 ms | Réussi |
| BUG-049 | Texture de piste indisponible sur le chemin demandé — garage / changement de livrée | Réseau / Assets | `asset.load_failed` | 88.229 ms | Réussi |
| BUG-050 | Texture de piste indisponible sur le chemin demandé — replay / caméra TV | Réseau / Assets | `asset.load_failed` | 88.064 ms | Réussi |
| BUG-051 | Contexte WebGL perdu pendant le rendu — Spa / course sèche | Rendu | `webgl.context_lost` | 86.354 ms | Réussi |
| BUG-052 | Contexte WebGL perdu pendant le rendu — Spa / pluie | Rendu | `webgl.context_lost` | 86.102 ms | Réussi |
| BUG-053 | Contexte WebGL perdu pendant le rendu — Zandvoort / course | Rendu | `webgl.context_lost` | 85.925 ms | Réussi |
| BUG-054 | Contexte WebGL perdu pendant le rendu — Zandvoort / virage relevé | Rendu | `webgl.context_lost` | 85.766 ms | Réussi |
| BUG-055 | Contexte WebGL perdu pendant le rendu — Monaco / course | Rendu | `webgl.context_lost` | 86.335 ms | Réussi |
| BUG-056 | Contexte WebGL perdu pendant le rendu — Monaco / tunnel | Rendu | `webgl.context_lost` | 86.109 ms | Réussi |
| BUG-057 | Contexte WebGL perdu pendant le rendu — Monza / qualifications | Rendu | `webgl.context_lost` | 85.86 ms | Réussi |
| BUG-058 | Contexte WebGL perdu pendant le rendu — Silverstone / course | Rendu | `webgl.context_lost` | 85.647 ms | Réussi |
| BUG-059 | Contexte WebGL perdu pendant le rendu — garage / changement de livrée | Rendu | `webgl.context_lost` | 86.268 ms | Réussi |
| BUG-060 | Contexte WebGL perdu pendant le rendu — replay / caméra TV | Rendu | `webgl.context_lost` | 86.046 ms | Réussi |
| BUG-061 | Chargement du circuit supérieur au délai — Spa / course sèche | Chargement | `performance.load_timeout` | 84.881 ms | Réussi |
| BUG-062 | Chargement du circuit supérieur au délai — Spa / pluie | Chargement | `performance.load_timeout` | 84.525 ms | Réussi |
| BUG-063 | Chargement du circuit supérieur au délai — Zandvoort / course | Chargement | `performance.load_timeout` | 84.208 ms | Réussi |
| BUG-064 | Chargement du circuit supérieur au délai — Zandvoort / virage relevé | Chargement | `performance.load_timeout` | 83.931 ms | Réussi |
| BUG-065 | Chargement du circuit supérieur au délai — Monaco / course | Chargement | `performance.load_timeout` | 84.191 ms | Réussi |
| BUG-066 | Chargement du circuit supérieur au délai — Monaco / tunnel | Chargement | `performance.load_timeout` | 83.975 ms | Réussi |
| BUG-067 | Chargement du circuit supérieur au délai — Monza / qualifications | Chargement | `performance.load_timeout` | 83.798 ms | Réussi |
| BUG-068 | Chargement du circuit supérieur au délai — Silverstone / course | Chargement | `performance.load_timeout` | 83.601 ms | Réussi |
| BUG-069 | Chargement du circuit supérieur au délai — garage / changement de livrée | Chargement | `performance.load_timeout` | 84.577 ms | Réussi |
| BUG-070 | Chargement du circuit supérieur au délai — replay / caméra TV | Chargement | `performance.load_timeout` | 83.856 ms | Réussi |
| BUG-071 | Thread principal bloqué par une tâche longue — Spa / course sèche | Performance | `performance.freeze` | 81.604 ms | Réussi |
| BUG-072 | Thread principal bloqué par une tâche longue — Spa / pluie | Performance | `performance.freeze` | 81.333 ms | Réussi |
| BUG-073 | Thread principal bloqué par une tâche longue — Zandvoort / course | Performance | `performance.freeze` | 81.15 ms | Réussi |
| BUG-074 | Thread principal bloqué par une tâche longue — Zandvoort / virage relevé | Performance | `performance.freeze` | 80.895 ms | Réussi |
| BUG-075 | Thread principal bloqué par une tâche longue — Monaco / course | Performance | `performance.freeze` | 81.55 ms | Réussi |
| BUG-076 | Thread principal bloqué par une tâche longue — Monaco / tunnel | Performance | `performance.freeze` | 81.375 ms | Réussi |
| BUG-077 | Thread principal bloqué par une tâche longue — Monza / qualifications | Performance | `performance.freeze` | 81.204 ms | Réussi |
| BUG-078 | Thread principal bloqué par une tâche longue — Silverstone / course | Performance | `performance.freeze` | 81.032 ms | Réussi |
| BUG-079 | Thread principal bloqué par une tâche longue — garage / changement de livrée | Performance | `performance.freeze` | 82.047 ms | Réussi |
| BUG-080 | Thread principal bloqué par une tâche longue — replay / caméra TV | Performance | `performance.freeze` | 81.836 ms | Réussi |
| BUG-081 | FPS durablement insuffisant — Spa / course sèche | Performance | `performance.low_fps` | 80.413 ms | Réussi |
| BUG-082 | FPS durablement insuffisant — Spa / pluie | Performance | `performance.low_fps` | 80.128 ms | Réussi |
| BUG-083 | FPS durablement insuffisant — Zandvoort / course | Performance | `performance.low_fps` | 79.925 ms | Réussi |
| BUG-084 | FPS durablement insuffisant — Zandvoort / virage relevé | Performance | `performance.low_fps` | 79.737 ms | Réussi |
| BUG-085 | FPS durablement insuffisant — Monaco / course | Performance | `performance.low_fps` | 80.764 ms | Réussi |
| BUG-086 | FPS durablement insuffisant — Monaco / tunnel | Performance | `performance.low_fps` | 80.576 ms | Réussi |
| BUG-087 | FPS durablement insuffisant — Monza / qualifications | Performance | `performance.low_fps` | 80.387 ms | Réussi |
| BUG-088 | FPS durablement insuffisant — Silverstone / course | Performance | `performance.low_fps` | 80.197 ms | Réussi |
| BUG-089 | FPS durablement insuffisant — garage / changement de livrée | Performance | `performance.low_fps` | 80.712 ms | Réussi |
| BUG-090 | FPS durablement insuffisant — replay / caméra TV | Performance | `performance.low_fps` | 80.51 ms | Réussi |
| BUG-091 | Mémoire saturée après plusieurs changements de scène — Spa / course sèche | Mémoire | `memory.pressure` | 79.587 ms | Réussi |
| BUG-092 | Mémoire saturée après plusieurs changements de scène — Spa / pluie | Mémoire | `memory.pressure` | 79.262 ms | Réussi |
| BUG-093 | Mémoire saturée après plusieurs changements de scène — Zandvoort / course | Mémoire | `memory.pressure` | 78.862 ms | Réussi |
| BUG-094 | Mémoire saturée après plusieurs changements de scène — Zandvoort / virage relevé | Mémoire | `memory.pressure` | 78.39 ms | Réussi |
| BUG-095 | Mémoire saturée après plusieurs changements de scène — Monaco / course | Mémoire | `memory.pressure` | 78.819 ms | Réussi |
| BUG-096 | Mémoire saturée après plusieurs changements de scène — Monaco / tunnel | Mémoire | `memory.pressure` | 78.146 ms | Réussi |
| BUG-097 | Mémoire saturée après plusieurs changements de scène — Monza / qualifications | Mémoire | `memory.pressure` | 77.911 ms | Réussi |
| BUG-098 | Mémoire saturée après plusieurs changements de scène — Silverstone / course | Mémoire | `memory.pressure` | 77.694 ms | Réussi |
| BUG-099 | Mémoire saturée après plusieurs changements de scène — garage / changement de livrée | Mémoire | `memory.pressure` | 78.543 ms | Réussi |
| BUG-100 | Mémoire saturée après plusieurs changements de scène — replay / caméra TV | Mémoire | `memory.pressure` | 78.325 ms | Réussi |
| BUG-101 | Quota de sauvegarde locale dépassé — Spa / course sèche | Sauvegarde | `storage.quota` | 76.326 ms | Réussi |
| BUG-102 | Quota de sauvegarde locale dépassé — Spa / pluie | Sauvegarde | `storage.quota` | 75.88 ms | Réussi |
| BUG-103 | Quota de sauvegarde locale dépassé — Zandvoort / course | Sauvegarde | `storage.quota` | 75.513 ms | Réussi |
| BUG-104 | Quota de sauvegarde locale dépassé — Zandvoort / virage relevé | Sauvegarde | `storage.quota` | 75.193 ms | Réussi |
| BUG-105 | Quota de sauvegarde locale dépassé — Monaco / course | Sauvegarde | `storage.quota` | 75.427 ms | Réussi |
| BUG-106 | Quota de sauvegarde locale dépassé — Monaco / tunnel | Sauvegarde | `storage.quota` | 75.167 ms | Réussi |
| BUG-107 | Quota de sauvegarde locale dépassé — Monza / qualifications | Sauvegarde | `storage.quota` | 74.917 ms | Réussi |
| BUG-108 | Quota de sauvegarde locale dépassé — Silverstone / course | Sauvegarde | `storage.quota` | 74.61 ms | Réussi |
| BUG-109 | Quota de sauvegarde locale dépassé — garage / changement de livrée | Sauvegarde | `storage.quota` | 75.39 ms | Réussi |
| BUG-110 | Quota de sauvegarde locale dépassé — replay / caméra TV | Sauvegarde | `storage.quota` | 75.068 ms | Réussi |
| BUG-111 | Vitesse NaN dans le moteur physique — Spa / course sèche | Physique | `state.non_finite` | 73.391 ms | Réussi |
| BUG-112 | Vitesse NaN dans le moteur physique — Spa / pluie | Physique | `state.non_finite` | 72.656 ms | Réussi |
| BUG-113 | Vitesse NaN dans le moteur physique — Zandvoort / course | Physique | `state.non_finite` | 72.355 ms | Réussi |
| BUG-114 | Vitesse NaN dans le moteur physique — Zandvoort / virage relevé | Physique | `state.non_finite` | 72.088 ms | Réussi |
| BUG-115 | Vitesse NaN dans le moteur physique — Monaco / course | Physique | `state.non_finite` | 72.837 ms | Réussi |
| BUG-116 | Vitesse NaN dans le moteur physique — Monaco / tunnel | Physique | `state.non_finite` | 72.559 ms | Réussi |
| BUG-117 | Vitesse NaN dans le moteur physique — Monza / qualifications | Physique | `state.non_finite` | 72.298 ms | Réussi |
| BUG-118 | Vitesse NaN dans le moteur physique — Silverstone / course | Physique | `state.non_finite` | 72.023 ms | Réussi |
| BUG-119 | Vitesse NaN dans le moteur physique — garage / changement de livrée | Physique | `state.non_finite` | 80.692 ms | Réussi |
| BUG-120 | Vitesse NaN dans le moteur physique — replay / caméra TV | Physique | `state.non_finite` | 80.419 ms | Réussi |
| BUG-121 | Position Infinity après une collision — Spa / course sèche | Physique | `state.non_finite` | 70.054 ms | Réussi |
| BUG-122 | Position Infinity après une collision — Spa / pluie | Physique | `state.non_finite` | 69.651 ms | Réussi |
| BUG-123 | Position Infinity après une collision — Zandvoort / course | Physique | `state.non_finite` | 70.398 ms | Réussi |
| BUG-124 | Position Infinity après une collision — Zandvoort / virage relevé | Physique | `state.non_finite` | 70.098 ms | Réussi |
| BUG-125 | Position Infinity après une collision — Monaco / course | Physique | `state.non_finite` | 69.443 ms | Réussi |
| BUG-126 | Position Infinity après une collision — Monaco / tunnel | Physique | `state.non_finite` | 69.113 ms | Réussi |
| BUG-127 | Position Infinity après une collision — Monza / qualifications | Physique | `state.non_finite` | 77.703 ms | Réussi |
| BUG-128 | Position Infinity après une collision — Silverstone / course | Physique | `state.non_finite` | 77.387 ms | Réussi |
| BUG-129 | Position Infinity après une collision — garage / changement de livrée | Physique | `state.non_finite` | 76.968 ms | Réussi |
| BUG-130 | Position Infinity après une collision — replay / caméra TV | Physique | `state.non_finite` | 76.65 ms | Réussi |
| BUG-131 | Carburant négatif ou hors capacité — Spa / course sèche | Télémétrie | `state.value_range` | 67.423 ms | Réussi |
| BUG-132 | Carburant négatif ou hors capacité — Spa / pluie | Télémétrie | `state.value_range` | 67.162 ms | Réussi |
| BUG-133 | Carburant négatif ou hors capacité — Zandvoort / course | Télémétrie | `state.value_range` | 66.953 ms | Réussi |
| BUG-134 | Carburant négatif ou hors capacité — Zandvoort / virage relevé | Télémétrie | `state.value_range` | 66.755 ms | Réussi |
| BUG-135 | Carburant négatif ou hors capacité — Monaco / course | Télémétrie | `state.value_range` | 75.503 ms | Réussi |
| BUG-136 | Carburant négatif ou hors capacité — Monaco / tunnel | Télémétrie | `state.value_range` | 75.3 ms | Réussi |
| BUG-137 | Carburant négatif ou hors capacité — Monza / qualifications | Télémétrie | `state.value_range` | 75.1 ms | Réussi |
| BUG-138 | Carburant négatif ou hors capacité — Silverstone / course | Télémétrie | `state.value_range` | 74.897 ms | Réussi |
| BUG-139 | Carburant négatif ou hors capacité — garage / changement de livrée | Télémétrie | `state.value_range` | 75.634 ms | Réussi |
| BUG-140 | Carburant négatif ou hors capacité — replay / caméra TV | Télémétrie | `state.value_range` | 75.111 ms | Réussi |
| BUG-141 | Température de frein physiquement impossible — Spa / course sèche | Télémétrie | `state.value_range` | 73.936 ms | Réussi |
| BUG-142 | Température de frein physiquement impossible — Spa / pluie | Télémétrie | `state.value_range` | 73.641 ms | Réussi |
| BUG-143 | Température de frein physiquement impossible — Zandvoort / course | Télémétrie | `state.value_range` | 73.281 ms | Réussi |
| BUG-144 | Température de frein physiquement impossible — Zandvoort / virage relevé | Télémétrie | `state.value_range` | 72.843 ms | Réussi |
| BUG-145 | Température de frein physiquement impossible — Monaco / course | Télémétrie | `state.value_range` | 73.346 ms | Réussi |
| BUG-146 | Température de frein physiquement impossible — Monaco / tunnel | Télémétrie | `state.value_range` | 73.068 ms | Réussi |
| BUG-147 | Température de frein physiquement impossible — Monza / qualifications | Télémétrie | `state.value_range` | 72.869 ms | Réussi |
| BUG-148 | Température de frein physiquement impossible — Silverstone / course | Télémétrie | `state.value_range` | 72.452 ms | Réussi |
| BUG-149 | Température de frein physiquement impossible — garage / changement de livrée | Télémétrie | `state.value_range` | 73.042 ms | Réussi |
| BUG-150 | Température de frein physiquement impossible — replay / caméra TV | Télémétrie | `state.value_range` | 72.811 ms | Réussi |
| BUG-151 | Pression de pneu impossible — Spa / course sèche | Télémétrie | `state.value_range` | 70.806 ms | Réussi |
| BUG-152 | Pression de pneu impossible — Spa / pluie | Télémétrie | `state.value_range` | 70.5 ms | Réussi |
| BUG-153 | Pression de pneu impossible — Zandvoort / course | Télémétrie | `state.value_range` | 71.155 ms | Réussi |
| BUG-154 | Pression de pneu impossible — Zandvoort / virage relevé | Télémétrie | `state.value_range` | 70.898 ms | Réussi |
| BUG-155 | Pression de pneu impossible — Monaco / course | Télémétrie | `state.value_range` | 70.602 ms | Réussi |
| BUG-156 | Pression de pneu impossible — Monaco / tunnel | Télémétrie | `state.value_range` | 66.372 ms | Réussi |
| BUG-157 | Pression de pneu impossible — Monza / qualifications | Télémétrie | `state.value_range` | 66.686 ms | Réussi |
| BUG-158 | Pression de pneu impossible — Silverstone / course | Télémétrie | `state.value_range` | 66.28 ms | Réussi |
| BUG-159 | Pression de pneu impossible — garage / changement de livrée | Télémétrie | `state.value_range` | 66.002 ms | Réussi |
| BUG-160 | Pression de pneu impossible — replay / caméra TV | Télémétrie | `state.value_range` | 65.761 ms | Réussi |
| BUG-161 | Téléportation impossible de la voiture — Spa / course sèche | Physique | `state.value_range` | 64.69 ms | Réussi |
| BUG-162 | Téléportation impossible de la voiture — Spa / pluie | Physique | `state.value_range` | 64.364 ms | Réussi |
| BUG-163 | Téléportation impossible de la voiture — Zandvoort / course | Physique | `state.value_range` | 64.109 ms | Réussi |
| BUG-164 | Téléportation impossible de la voiture — Zandvoort / virage relevé | Physique | `state.value_range` | 63.823 ms | Réussi |
| BUG-165 | Téléportation impossible de la voiture — Monaco / course | Physique | `state.value_range` | 64.41 ms | Réussi |
| BUG-166 | Téléportation impossible de la voiture — Monaco / tunnel | Physique | `state.value_range` | 64.175 ms | Réussi |
| BUG-167 | Téléportation impossible de la voiture — Monza / qualifications | Physique | `state.value_range` | 63.938 ms | Réussi |
| BUG-168 | Téléportation impossible de la voiture — Silverstone / course | Physique | `state.value_range` | 63.697 ms | Réussi |
| BUG-169 | Téléportation impossible de la voiture — garage / changement de livrée | Physique | `state.value_range` | 64.797 ms | Réussi |
| BUG-170 | Téléportation impossible de la voiture — replay / caméra TV | Physique | `state.value_range` | 64.08 ms | Réussi |
| BUG-171 | Numéro de tour supérieur à la longueur de course — Spa / course sèche | Règles de course | `state.invariant` | 61.464 ms | Réussi |
| BUG-172 | Numéro de tour supérieur à la longueur de course — Spa / pluie | Règles de course | `state.invariant` | 61.058 ms | Réussi |
| BUG-173 | Numéro de tour supérieur à la longueur de course — Zandvoort / course | Règles de course | `state.invariant` | 61.421 ms | Réussi |
| BUG-174 | Numéro de tour supérieur à la longueur de course — Zandvoort / virage relevé | Règles de course | `state.invariant` | 61.031 ms | Réussi |
| BUG-175 | Numéro de tour supérieur à la longueur de course — Monaco / course | Règles de course | `state.invariant` | 60.701 ms | Réussi |
| BUG-176 | Numéro de tour supérieur à la longueur de course — Monaco / tunnel | Règles de course | `state.invariant` | 60.282 ms | Réussi |
| BUG-177 | Numéro de tour supérieur à la longueur de course — Monza / qualifications | Règles de course | `state.invariant` | 61.417 ms | Réussi |
| BUG-178 | Numéro de tour supérieur à la longueur de course — Silverstone / course | Règles de course | `state.invariant` | 61.015 ms | Réussi |
| BUG-179 | Numéro de tour supérieur à la longueur de course — garage / changement de livrée | Règles de course | `state.invariant` | 60.458 ms | Réussi |
| BUG-180 | Numéro de tour supérieur à la longueur de course — replay / caméra TV | Règles de course | `state.invariant` | 60.09 ms | Réussi |
| BUG-181 | Pit-stop actif hors de la pit-lane — Spa / course sèche | Règles de course | `state.invariant` | 57.921 ms | Réussi |
| BUG-182 | Pit-stop actif hors de la pit-lane — Spa / pluie | Règles de course | `state.invariant` | 57.516 ms | Réussi |
| BUG-183 | Pit-stop actif hors de la pit-lane — Zandvoort / course | Règles de course | `state.invariant` | 58.631 ms | Réussi |
| BUG-184 | Pit-stop actif hors de la pit-lane — Zandvoort / virage relevé | Règles de course | `state.invariant` | 58.277 ms | Réussi |
| BUG-185 | Pit-stop actif hors de la pit-lane — Monaco / course | Règles de course | `state.invariant` | 57.915 ms | Réussi |
| BUG-186 | Pit-stop actif hors de la pit-lane — Monaco / tunnel | Règles de course | `state.invariant` | 57.446 ms | Réussi |
| BUG-187 | Pit-stop actif hors de la pit-lane — Monza / qualifications | Règles de course | `state.invariant` | 57.77 ms | Réussi |
| BUG-188 | Pit-stop actif hors de la pit-lane — Silverstone / course | Règles de course | `state.invariant` | 57.388 ms | Réussi |
| BUG-189 | Pit-stop actif hors de la pit-lane — garage / changement de livrée | Règles de course | `state.invariant` | 57.015 ms | Réussi |
| BUG-190 | Pit-stop actif hors de la pit-lane — replay / caméra TV | Règles de course | `state.invariant` | 56.323 ms | Réussi |
| BUG-191 | Voiture joueur disparue de la scène — Spa / course sèche | Scène 3D | `state.invariant` | 55.129 ms | Réussi |
| BUG-192 | Voiture joueur disparue de la scène — Spa / pluie | Scène 3D | `state.invariant` | 54.695 ms | Réussi |
| BUG-193 | Voiture joueur disparue de la scène — Zandvoort / course | Scène 3D | `state.invariant` | 54.249 ms | Réussi |
| BUG-194 | Voiture joueur disparue de la scène — Zandvoort / virage relevé | Scène 3D | `state.invariant` | 53.841 ms | Réussi |
| BUG-195 | Voiture joueur disparue de la scène — Monaco / course | Scène 3D | `state.invariant` | 54.217 ms | Réussi |
| BUG-196 | Voiture joueur disparue de la scène — Monaco / tunnel | Scène 3D | `state.invariant` | 53.727 ms | Réussi |
| BUG-197 | Voiture joueur disparue de la scène — Monza / qualifications | Scène 3D | `state.invariant` | 53.3 ms | Réussi |
| BUG-198 | Voiture joueur disparue de la scène — Silverstone / course | Scène 3D | `state.invariant` | 52.518 ms | Réussi |
| BUG-199 | Voiture joueur disparue de la scène — garage / changement de livrée | Scène 3D | `state.invariant` | 52.881 ms | Réussi |
| BUG-200 | Voiture joueur disparue de la scène — replay / caméra TV | Scène 3D | `state.invariant` | 52.453 ms | Réussi |
| BUG-201 | Voiture IA bloquée sans progression — Spa / course sèche | IA de course | `state.invariant` | 50.372 ms | Réussi |
| BUG-202 | Voiture IA bloquée sans progression — Spa / pluie | IA de course | `state.invariant` | 49.589 ms | Réussi |
| BUG-203 | Voiture IA bloquée sans progression — Zandvoort / course | IA de course | `state.invariant` | 49.819 ms | Réussi |
| BUG-204 | Voiture IA bloquée sans progression — Zandvoort / virage relevé | IA de course | `state.invariant` | 49.323 ms | Réussi |
| BUG-205 | Voiture IA bloquée sans progression — Monaco / course | IA de course | `state.invariant` | 48.56 ms | Réussi |
| BUG-206 | Voiture IA bloquée sans progression — Monaco / tunnel | IA de course | `state.invariant` | 47.908 ms | Réussi |
| BUG-207 | Voiture IA bloquée sans progression — Monza / qualifications | IA de course | `state.invariant` | 48.265 ms | Réussi |
| BUG-208 | Voiture IA bloquée sans progression — Silverstone / course | IA de course | `state.invariant` | 47.786 ms | Réussi |
| BUG-209 | Voiture IA bloquée sans progression — garage / changement de livrée | IA de course | `state.invariant` | 47.219 ms | Réussi |
| BUG-210 | Voiture IA bloquée sans progression — replay / caméra TV | IA de course | `state.invariant` | 46.685 ms | Réussi |
| BUG-211 | Sous-système interne en état défaillant — Spa / course sèche | Sous-systèmes | `subsystem.unhealthy` | 45.33 ms | Réussi |
| BUG-212 | Sous-système interne en état défaillant — Spa / pluie | Sous-systèmes | `subsystem.unhealthy` | 44.19 ms | Réussi |
| BUG-213 | Sous-système interne en état défaillant — Zandvoort / course | Sous-systèmes | `subsystem.unhealthy` | 43.588 ms | Réussi |
| BUG-214 | Sous-système interne en état défaillant — Zandvoort / virage relevé | Sous-systèmes | `subsystem.unhealthy` | 43.096 ms | Réussi |
| BUG-215 | Sous-système interne en état défaillant — Monaco / course | Sous-systèmes | `subsystem.unhealthy` | 43.437 ms | Réussi |
| BUG-216 | Sous-système interne en état défaillant — Monaco / tunnel | Sous-systèmes | `subsystem.unhealthy` | 42.87 ms | Réussi |
| BUG-217 | Sous-système interne en état défaillant — Monza / qualifications | Sous-systèmes | `subsystem.unhealthy` | 42.274 ms | Réussi |
| BUG-218 | Sous-système interne en état défaillant — Silverstone / course | Sous-systèmes | `subsystem.unhealthy` | 41.503 ms | Réussi |
| BUG-219 | Sous-système interne en état défaillant — garage / changement de livrée | Sous-systèmes | `subsystem.unhealthy` | 43.784 ms | Réussi |
| BUG-220 | Sous-système interne en état défaillant — replay / caméra TV | Sous-systèmes | `subsystem.unhealthy` | 43.172 ms | Réussi |
| BUG-221 | Shader GPU invalide ou incompatible — Spa / course sèche | Rendu | `render.shader_failed` | 39.781 ms | Réussi |
| BUG-222 | Shader GPU invalide ou incompatible — Spa / pluie | Rendu | `render.shader_failed` | 39.217 ms | Réussi |
| BUG-223 | Shader GPU invalide ou incompatible — Zandvoort / course | Rendu | `render.shader_failed` | 38.801 ms | Réussi |
| BUG-224 | Shader GPU invalide ou incompatible — Zandvoort / virage relevé | Rendu | `render.shader_failed` | 38.313 ms | Réussi |
| BUG-225 | Shader GPU invalide ou incompatible — Monaco / course | Rendu | `render.shader_failed` | 40.882 ms | Réussi |
| BUG-226 | Shader GPU invalide ou incompatible — Monaco / tunnel | Rendu | `render.shader_failed` | 40.485 ms | Réussi |
| BUG-227 | Shader GPU invalide ou incompatible — Monza / qualifications | Rendu | `render.shader_failed` | 39.658 ms | Réussi |
| BUG-228 | Shader GPU invalide ou incompatible — Silverstone / course | Rendu | `render.shader_failed` | 39.241 ms | Réussi |
| BUG-229 | Shader GPU invalide ou incompatible — garage / changement de livrée | Rendu | `render.shader_failed` | 39.22 ms | Réussi |
| BUG-230 | Shader GPU invalide ou incompatible — replay / caméra TV | Rendu | `render.shader_failed` | 38.818 ms | Réussi |
| BUG-231 | Worker de simulation arrêté — Spa / course sèche | Workers / Electron | `worker.crashed` | 35.05 ms | Réussi |
| BUG-232 | Worker de simulation arrêté — Spa / pluie | Workers / Electron | `worker.crashed` | 34.518 ms | Réussi |
| BUG-233 | Worker de simulation arrêté — Zandvoort / course | Workers / Electron | `worker.crashed` | 37.051 ms | Réussi |
| BUG-234 | Worker de simulation arrêté — Zandvoort / virage relevé | Workers / Electron | `worker.crashed` | 36.63 ms | Réussi |
| BUG-235 | Worker de simulation arrêté — Monaco / course | Workers / Electron | `worker.crashed` | 35.885 ms | Réussi |
| BUG-236 | Worker de simulation arrêté — Monaco / tunnel | Workers / Electron | `worker.crashed` | 35.439 ms | Réussi |
| BUG-237 | Worker de simulation arrêté — Monza / qualifications | Workers / Electron | `worker.crashed` | 35.391 ms | Réussi |
| BUG-238 | Worker de simulation arrêté — Silverstone / course | Workers / Electron | `worker.crashed` | 34.966 ms | Réussi |
| BUG-239 | Worker de simulation arrêté — garage / changement de livrée | Workers / Electron | `worker.crashed` | 34.533 ms | Réussi |
| BUG-240 | Worker de simulation arrêté — replay / caméra TV | Workers / Electron | `worker.crashed` | 34.032 ms | Réussi |
| BUG-241 | Contexte audio suspendu — Spa / course sèche | Audio | `audio.suspended` | 33.173 ms | Réussi |
| BUG-242 | Contexte audio suspendu — Spa / pluie | Audio | `audio.suspended` | 32.761 ms | Réussi |
| BUG-243 | Contexte audio suspendu — Zandvoort / course | Audio | `audio.suspended` | 32.053 ms | Réussi |
| BUG-244 | Contexte audio suspendu — Zandvoort / virage relevé | Audio | `audio.suspended` | 31.672 ms | Réussi |
| BUG-245 | Contexte audio suspendu — Monaco / course | Audio | `audio.suspended` | 31.678 ms | Réussi |
| BUG-246 | Contexte audio suspendu — Monaco / tunnel | Audio | `audio.suspended` | 31.309 ms | Réussi |
| BUG-247 | Contexte audio suspendu — Monza / qualifications | Audio | `audio.suspended` | 30.929 ms | Réussi |
| BUG-248 | Contexte audio suspendu — Silverstone / course | Audio | `audio.suspended` | 30.543 ms | Réussi |
| BUG-249 | Contexte audio suspendu — garage / changement de livrée | Audio | `audio.suspended` | 30.223 ms | Réussi |
| BUG-250 | Contexte audio suspendu — replay / caméra TV | Audio | `audio.suspended` | 29.764 ms | Réussi |

## Ce que ce temps signifie réellement

- Les 250 correctifs sont des procédures sûres préenregistrées. Le test mesure le moteur de détection, le diagnostic, la file de réparations, l’exécution et la vérification finale.
- Le chiffre ne signifie pas que 250 défauts inconnus dans le code source seraient compris et réécrits en quelques millisecondes.
- Dans le jeu réel, une erreur événementielle peut être traitée immédiatement, mais un contrôle d’état attend jusqu’à 1 seconde, un FPS faible doit durer 7 secondes et un chargement n’est déclaré bloqué qu’après 10 secondes avec les réglages V52.2.
- Le benchmark utilise volontairement un budget de 1 000 réparations/minute et 16 réparations concurrentes. La configuration de production doit rester plus prudente pour éviter qu’une tempête de bugs ne déstabilise la partie.

Environnement : Node v24.14.0, linux/x64, AMD EPYC 9V74 80-Core Processor.
