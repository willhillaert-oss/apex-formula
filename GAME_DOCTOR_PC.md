# Charlie Game Doctor — version PC

Le projet reste la version PC V52. Le débogueur est intégré hors ligne dans
`game/charlie-game-doctor/` et se charge après le moteur APEX FORMULA.

## Ce qu’il surveille

- erreurs JavaScript, promesses rejetées et pertes de contexte WebGL ;
- FPS durablement faibles, tâches longues et pression mémoire ;
- tours, carburant, pneus, dégâts et présence de la voiture du joueur ;
- chargement initial et chargement d’un circuit avec une limite de 10 secondes ;
- incohérences de circuit ou d’état de course.

Le Doctor réutilise le renderer PC existant. Il ne crée pas de seconde scène,
de deuxième boucle d’animation, de nouvelle physique ou de requête réseau.

La garde de stabilité V52.1 complète ce suivi : après une perte de focus, les
commandes clavier sont remises à zéro pour éviter un frein ou un accélérateur
bloqué. En mode graphique AUTO seulement, trois mesures FPS trop basses peuvent
activer le mode Fluide ; le retour à AUTO reste piloté par le gouverneur V40.

## Ouvrir le panneau et récupérer un rapport

Dans l’application installée, appuie sur `Ctrl` + `Maj` + `D`, ou clique sur le
bouton `GD` affiché par le panneau de diagnostic. Les rapports sont enregistrés
automatiquement dans le dossier de données de l’application :

`%APPDATA%/APEX FORMULA 2026/game-doctor-reports/`

Les incidents non résolus sont séparés dans `bugs-a-corriger/`. Le bouton
« exporter » du panneau crée également un rapport JSON local.

## Lancer la version PC depuis les sources

Depuis ce dossier :

```text
npm install
npm run verify
npm start
```

Le script `start` reconstruit les parties HTML, réapplique les modules V45 à
V52 et vérifie l’injection V53 avant d’ouvrir Electron. Pour préparer
l’installeur Windows :

```text
npm run dist:win
```

Les réparations automatiques sont limitées aux actions sûres : baisse vers le
mode graphique fluide en cas de FPS durablement bas, libération des ressources
brutes devenues inutiles et nouvelle préparation locale d’un circuit. Une
physique, une sauvegarde ou un contexte WebGL ne sont jamais réécrits sans
fonction de récupération explicitement vérifiée.
