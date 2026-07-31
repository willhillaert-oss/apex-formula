# APEX FORMULA 2026 — application Windows

Ce dépôt transforme la V44 HTML autonome en application Windows installable.

Fonctions principales :

- jeu complet hors ligne après installation ;
- sauvegardes conservées entre les versions ;
- installateur Windows NSIS ;
- mises à jour automatiques via les versions GitHub ;
- interface « APPLICATION » dans le coin supérieur droit du jeu ;
- vérification, téléchargement puis redémarrage contrôlés par le joueur ;
- aucune désinstallation nécessaire pour passer à une version supérieure ;
- données du jeu découpées en fichiers de 20 Mo compatibles avec GitHub.

Commence par lire [GUIDE_MISE_A_JOUR.md](GUIDE_MISE_A_JOUR.md).

## Architecture

```text
APEX_FORMULA_APPLICATION_V44/
├── .github/workflows/build-windows.yml
├── game-parts/
│   ├── manifest.json
│   └── APEX_FORMULA_CURRENT.html.part00...
├── game/
│   └── APEX_FORMULA_CURRENT.html  (généré, non envoyé sur GitHub)
├── scripts/
├── main.cjs
├── preload.cjs
├── package.json
└── PREPARER_MISE_A_JOUR.ps1
```

Le fichier HTML dépasse la limite pratique d’un fichier GitHub. Il est donc
découpé en parties. GitHub Actions le reconstitue, vérifie son empreinte, crée
l’installateur puis publie les fichiers nécessaires aux mises à jour.

## Commandes pour développeur

```powershell
npm ci
npm run prepare:game
npm run verify
npm start
```

La construction Windows officielle doit être lancée depuis l’onglet Actions du
dépôt GitHub, conformément au guide.
