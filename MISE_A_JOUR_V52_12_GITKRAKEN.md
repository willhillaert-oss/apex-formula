# Mettre à jour APEX FORMULA V52.12 avec GitKraken

La V52.12 reste la version PC Electron. Elle conserve le menu, le garage, les
cinq circuits, les week-ends, les stands, les livrées, la physique des pneus et
les collisions. Elle ajoute une ligne de course calculée par waypoints, des
dépassements avec contrôle des espaces et un rythme d'IA adapté au niveau du
joueur.

## Publier la mise à jour

1. Ouvre le dépôt local dans GitKraken et vérifie que tu travailles sur la
   branche utilisée par le workflow Windows.
2. Fais **Stage all changes** à la racine du projet. Les dossiers `patches`,
   `scripts`, `game`, `game-parts`, ainsi que `package.json` et
   `package-lock.json`, doivent être inclus. Ne place pas le ZIP de livraison
   dans le dépôt.
3. Crée un commit intitulé `APEX FORMULA V52.12 - IA trajectoires et dépassements`.
4. Fais **Push** vers GitHub.
5. Dans **Actions**, lance le workflow de construction avec exactement
   `0.52.12` si un numéro de version est demandé.

## Vérifier avant le push

Depuis un terminal ouvert à la racine du dépôt :

```powershell
npm ci
npm run sync:patches
npm run verify
npm run test:v52.11
npm run test:v52.12
```

Le test V52.12 simule un circuit avec une courbe, une voiture à dépasser et une
voie libre. Il vérifie que les waypoints quittent le centre dans le virage, que
la manœuvre est progressive et que le rythme reste fini et sans ajustement
instantané. La suite `dist:win` rejoue aussi les tests des versions précédentes.

## Contrôler dans le jeu

Après une course, ouvre Charlie Game Doctor avec `Ctrl` + `Maj` + `D` et vérifie
le rapport `__APEX_AI_V5212__`. Il doit afficher le circuit, le nombre de
waypoints, la ligne idéale, le côté de dépassement choisi et le facteur de
rythme. Si le joueur est rapide, l'IA se rapproche progressivement ; si les
deux voies sont occupées ou si le virage est trop serré, elle reste en suivi.

L'installateur Windows est créé dans `dist/`. Ferme l'ancienne version avant de
lancer le nouvel installateur ; les réglages et sauvegardes restent conservés.
