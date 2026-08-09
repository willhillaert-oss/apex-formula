# Mettre à jour APEX FORMULA V52.10 avec GitKraken

Cette révision corrige le FPS très bas et le blocage de plusieurs secondes au
départ d’une course. Elle reste une application PC Electron : le garage, les
cinq circuits, les week-ends et les stands sont conservés.

## Publier

1. Ouvre le dépôt local dans GitKraken et vérifie que la branche est à jour.
2. Ajoute tout le dossier du projet, y compris `patches`, `scripts`, `game` et
   `game-parts`.
3. Crée un commit intitulé `APEX FORMULA V52.10 - FPS et démarrage corrigés`.
4. Fais **Push** vers GitHub.
5. Dans Actions, lance `Construire et publier APEX FORMULA` avec exactement
   `0.52.10`. Le workflow refuse une version différente de `package.json` et
   du manifeste.

## Vérifier avant le push

Dans le terminal ouvert à la racine du dépôt :

```powershell
npm ci
npm run sync:patches
npm run verify
npm run test:v52.9
npm run test:v52.10
```

L’installateur généré se trouve dans `dist/`. Ferme l’ancienne version avant
d’installer la nouvelle ; les sauvegardes restent conservées.

## Contrôle dans le jeu

Après une course, ouvre le docteur Charlie et vérifie que le rapport contient
`performance.recoveryAttempts`, `longTasks` et
`circuitBreakerBypassed: true`. Une baisse de qualité peut afficher « MODE
FLUIDE DE SECOURS », mais la piste et les voitures restent présentes.
