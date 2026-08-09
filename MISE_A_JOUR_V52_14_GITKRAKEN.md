# APEX FORMULA V52.14 — graphismes et immersion Three.js

Cette mise à jour reste dans la branche V52 et conserve la physique Cannon-es,
les collisions visibles, la pit-lane, les cinq circuits et le week-end de course.

## Mise à jour avec GitKraken

1. Ferme APEX FORMULA.
2. Ouvre le dépôt local dans GitKraken puis récupère (`Pull`) les changements.
3. Vérifie que `package.json` affiche `0.52.14`.
4. Dans le terminal intégré du dépôt, exécute `npm install` si les dépendances ne sont pas présentes.
5. Lance `npm run sync:patches` : le HTML est assemblé et le module V52.14 est injecté.
6. Lance `npm run verify` puis `npm run test:v52.14`.
7. Pour tester le jeu sur PC, exécute `npm start`.
8. Pour construire l’installeur Windows, exécute `npm run dist:win`.
9. Committe tous les fichiers modifiés, puis pousse (`Push`) la branche.

## Ce qui change

- Les bâtiments, tribunes et végétations répétitifs peuvent être rendus avec un
  `InstancedMesh` Three.js, sans modifier les maillages de collision.
- Une petite texture WebP embarquée sert d’atlas d’ombre pré-calculée. Elle ne
  requiert aucun téléchargement et possède un fallback si le décodage n’est pas
  disponible.
- Les ombres dynamiques sont désactivées pour éviter les chutes de FPS ; les
  surfaces qui possèdent des UV2 reçoivent une lightmap très légère.
- La caméra TV ajoute une inclinaison progressive dans les virages et une
  secousse discrète à haute vitesse, avec respect de la réduction des mouvements.

## Diagnostic graphique

Dans la console de l’application, `window.__APEX_GRAPHICS_V5214__.report()` affiche
le nombre d’instances, les draw calls économisés, l’état WebP, le mode d’ombre et
les paramètres de caméra. Aucun second renderer, canvas, boucle d’affichage ou
requête réseau n’est créé par cette mise à jour.
