# Mettre à jour APEX FORMULA V52.13 avec GitKraken

La V52.13 reste l'application PC Electron autonome. Elle conserve les cinq
circuits, le menu, le garage, les week-ends, les stands, les pneus, les dégâts,
les trajectoires IA et les collisions visibles. Cette version ajoute Cannon-es,
un Worker de physique, quatre raycasts de suspension par voiture et une formule
de Pacejka simplifiée pour les forces latérales.

## Publier la mise à jour

1. Ouvre le dépôt local dans GitKraken et vérifie la branche de construction
   Windows.
2. Fais **Stage all changes** à la racine. Inclus `patches`, `scripts`, `game`,
   `game-parts`, `package.json`, `package-lock.json` et le fichier généré
   `game/apex-physics-v5213-worker.js`. Ne mets pas le ZIP dans le dépôt.
3. Crée le commit `APEX FORMULA V52.13 - Cannon-es Worker et pneus Pacejka`.
4. Fais **Push** vers GitHub.
5. Dans **Actions**, utilise `0.52.13` lorsque le workflow demande une
   version.

## Vérifier avant le push

Depuis un terminal ouvert à la racine du dépôt :

```powershell
npm ci
npm run build:physics
npm run sync:patches
npm run verify
npm run test:v52.12
npm run test:v52.13
```

`build:physics` regénère le bundle Cannon-es avec la version verrouillée dans
`package-lock.json`. Le test V52.13 vérifie le Worker, le maillage de piste, les
quatre raycasts et la force Pacejka dans un faux fixed-step. La suite
`dist:win` rejoue également tous les tests V48 à V52.13.

## Contrôler dans le jeu

Après avoir lancé une course, ouvre Charlie Game Doctor avec `Ctrl` + `Maj` +
`D` et vérifie `__APEX_PHYSICS_V5213__`. Le rapport doit indiquer
`engine: "cannon-es"`, `ready: true`, quatre raycasts et
`model: "simplified-pacejka"`. Si le Worker est bloqué par l'environnement, le
rapport le signale et la physique V52.11 reprend automatiquement la main.

L'installateur Windows est généré dans `dist/`. Ferme l'ancienne version avant
d'installer la nouvelle ; les sauvegardes restent conservées.
