# APEX FORMULA 2026 V46 — application Windows

Ce dépôt contient la véritable application APEX FORMULA. Le jeu n’est pas
livré comme une page à ouvrir dans un navigateur : GitHub Actions fabrique un
installateur Windows `.exe`, puis l’application installée reçoit les versions
suivantes sans désinstallation.

## Nouveautés V46

- menu principal entièrement redessiné dans l’identité bleu/noir APEX ;
- navigation claire entre Accueil, Grand Prix, Garage et Réglages ;
- grand panneau Grand Prix avec accès à la carte des quatre circuits ;
- cartes rapides Spa, Monaco, Monza et Silverstone ;
- garage 3D accessible dès l’accueil, sans charger un circuit ;
- bouton de garage réparé avec attente et message d’erreur propres ;
- interface responsive pour les différentes tailles de fenêtre ;
- carte du monde, réglages, commandes et chargement différé préservés.

## Améliorations conservées de la V45

- chronométrage S1, S2 et S3 avec delta en direct ;
- meilleurs secteurs sauvegardés séparément pour les quatre circuits ;
- messages d’ingénieur pour les pneus, les dégâts, la météo et les freins ;
- récupération automatique si un état physique devient invalide ;
- pause sûre lorsque la fenêtre perd le focus ;
- HUD complet ou essentiel avec la touche `V` ;
- protection du lanceur contre les permissions, navigations et téléchargements
  imprévus ;
- récupération propre si le moteur graphique s’arrête ;
- mise à jour automatique plus claire et plus robuste.

Les quatre circuits, la physique quatre roues, les IA à hitbox ajustée, les
dégâts, les cinq types de pneus, les arrêts au stand, le garage, les livrées et
le week-end FP1–FP3 / Q1–Q3 / course sont conservés.

Commence par lire [MISE_A_JOUR_V46_GITKRAKEN.md](MISE_A_JOUR_V46_GITKRAKEN.md).

## Architecture

```text
APEX_FORMULA_APPLICATION_V46/
├── .github/workflows/build-windows.yml
├── assets/
├── game-parts/
│   ├── manifest.json
│   └── APEX_FORMULA_CURRENT.html.part00...
├── patches/v45-polish.js
├── patches/v46-menu.js
├── scripts/
├── main.cjs
├── preload.cjs
└── package.json
```

Le gros moteur interne est découpé en parties de moins de 20 Mio pour GitHub.
L’action le reconstitue automatiquement pendant la compilation. Il ne faut pas
ouvrir ni manipuler ces parties.

## Vérification locale facultative

```powershell
npm ci
npm run prepare:game
npm run verify
npm start
```

Node.js n’est pas nécessaire pour publier avec GitKraken et GitHub Actions.
