# Mettre à jour APEX FORMULA V52.11 avec GitKraken

La V52.11 reste la version PC Electron. Elle conserve le menu, le garage, les
cinq circuits, les week-ends, les stands, les livrées et le mode graphique
allégé. Elle ajoute l'adhérence dépendante de la vitesse, l'usure et la
température des pneus, ainsi qu'une résolution plus stable des barrières.

## Publier la mise à jour

1. Ouvre le dépôt local dans GitKraken et vérifie que la branche est à jour.
2. Ajoute tout le dossier du projet, en particulier `patches`, `scripts`,
   `game`, `game-parts`, `package.json` et `package-lock.json`.
3. Crée un commit intitulé `APEX FORMULA V52.11 - physique réaliste`.
4. Fais **Push** vers GitHub.
5. Dans Actions, lance `Construire et publier APEX FORMULA` avec exactement
   `0.52.11` si le workflow demande une version.

## Vérifier avant le push (facultatif)

Depuis un terminal ouvert à la racine du dépôt :

```powershell
npm ci
npm run sync:patches
npm run verify
npm run test:v52.10
npm run test:v52.11
```

Le test V52.11 utilise un véhicule et un circuit simulés pour vérifier les
trois régressions importantes : la vitesse cible en virage, la baisse de grip
avec l'usure/la température et la sortie propre d'un contact de barrière.

## Contrôler dans le jeu

Après une course, ouvre Charlie Game Doctor (`Ctrl` + `Maj` + `D`) et vérifie
que le rapport contient `__APEX_PHYSICS_V5211__`. Le bloc de télémétrie affiche
la gomme, l'usure, la température, le grip, la courbure et les contacts de
barrière. Une alerte « PNEUS EN SURCHAUFFE » apparaît uniquement après une
surchauffe durable.

L'installateur reste dans `dist/`. Ferme l'ancienne version avant d'installer
la nouvelle ; les sauvegardes et les réglages restent conservés.
