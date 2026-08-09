# Mise à jour APEX FORMULA V52.15 avec GitKraken

Cette mise à jour ajoute des étincelles sous le fond plat, de la fumée lors
d’un blocage de roue et un son moteur Web Audio qui suit le régime réel. Elle
reste sur la branche PC V52 et conserve les cinq circuits, la physique
Cannon-es, les stands, les collisions et le week-end complet.

## Fichiers à envoyer

Dans GitKraken, ouvre le dépôt APEX FORMULA puis copie **tout le contenu** du
dossier V52.15 dans le dossier local du dépôt. Les fichiers nouveaux importants
sont :

- `patches/v52-effects-audio.js` ;
- `scripts/inject-v5215.cjs` ;
- `scripts/test-v5215.cjs` ;
- `MISE_A_JOUR_V52_15_GITKRAKEN.md`.

Les fichiers `package.json`, `package-lock.json`, `README.md`,
`scripts/verify-package.cjs`, `game-parts/manifest.json` et
`game-parts/APEX_FORMULA_CURRENT.html.part00` doivent également être remplacés.

## Publication

1. Dans GitKraken, sélectionne **View changes**.
2. Vérifie qu’aucun fichier n’est en erreur, puis clique sur **Stage all
   changes**.
3. Écris `APEX FORMULA V52.15 effets et son moteur` dans le message.
4. Clique sur **Commit changes** puis sur **Push**.
5. Sur GitHub, ouvre l’onglet **Actions** et attends que la construction Windows
   soit verte.
6. Télécharge l’installateur V52.15 dans l’artefact ou la Release créée par le
   workflow.

Ne renomme pas les fichiers `game-parts` et ne reconstitue pas manuellement le
gros fichier HTML : GitHub Actions le fait automatiquement.

## Contrôle local facultatif

```powershell
npm ci
npm run sync:patches
npm run verify
npm run test:v52.15
```

Le module V52.15 n’ouvre aucun accès réseau. Il réutilise le renderer, les pools
de particules et l’`AudioContext` existants afin de ne pas réintroduire les
ralentissements corrigés dans les versions précédentes.
