# APEX FORMULA V52 — correctifs PC

Cette archive contient la version PC vérifiée après l’audit de stabilité.

## Correctifs inclus

- Le passage dans la pit-lane reste pilotable : le freinage forcé est limité au service du stand et au court relâchement qui suit.
- Si la lecture IPC d’un circuit échoue après une mise à jour, le moteur utilise automatiquement le fichier local `assets-runtime` au lieu de bloquer le lancement.
- Les erreurs de démarrage Electron ne déclenchent plus deux fenêtres de diagnostic pour le même échec de chargement.
- Le libellé de version du bouton de mise à jour est calculé depuis `package.json` et ne reste plus bloqué sur une ancienne version.
- Le contrôle de trajectoire, l’adhérence, l’IA, les stands, le week-end, le garage et les profils graphiques adaptatifs sont conservés.

## Vérifications effectuées

- `npm run verify`
- tests V48, V49, V50, V51, V52, gameplay et stabilité
- test du processus principal et des cinq circuits isolés
- test du module graphique adaptatif
- test du docteur Charlie : 63 scénarios réussis
- analyse syntaxique des scripts inline et des scripts Node.js
- contrôle des 15 assets externes et de leurs empreintes SHA-256

Le test de lancement Electron avec fenêtre graphique n’est pas exécutable dans un environnement Linux sans affichage ; il doit être vérifié une fois sur Windows avec `npm run start`.
