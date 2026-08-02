# APEX FORMULA 2026 V48 — application Windows

Ce dépôt contient l’application Windows APEX FORMULA. Le jeu n’est pas livré
comme une page HTML à ouvrir dans un navigateur : GitHub Actions fabrique un
installateur `.exe`, puis les versions suivantes peuvent remplacer
l’application installée sans désinstallation et sans effacer la progression.

## Nouveautés V48

- ingénieur de course en temps réel avec objectifs, rythme, pneus et freins ;
- véritable briefing pour chaque séance et débriefing sauvegardé ;
- zone d’élimination en qualifications et suivi du rythme face au cutoff ;
- stratégie de pneus calculée selon la distance et la météo, applicable avant
  la session, avec fenêtre d’arrêt annoncée pendant la course ;
- programmes d’essais plus précis : tours valides, régularité, rythme et stand ;
- IA adaptée au type de séance et aux conditions de piste ;
- collisions resserrées autour de la carrosserie et assistance de freinage
  légère uniquement dans les modes Assisté et Sport ;
- simulations de séances fondées sur plusieurs tentatives et une évolution de
  piste progressive ;
- chargement d’un circuit limité à 45 secondes : en cas d’échec, retour propre
  au centre de course au lieu d’un écran bloqué ;
- progression de la connaissance de Spa, Monaco, Monza et Silverstone ;
- construction GitHub compatible avec les fins de ligne Windows CRLF/LF.

- nouvelle icône Windows créée à partir de l’affiche **2026 bleu/noir** fournie ;
- icône utilisée par l’exécutable, l’installateur, le désinstallateur et les
  raccourcis Windows ;
- nouveau hub de week-end permettant de **piloter** ou **simuler** une session ;
- mode **Authentique 2026** par défaut : Standard sur Spa, Monaco et Monza,
  Sprint sur Silverstone ;
- choix manuel entre **week-end Standard**, **week-end Sprint** et course rapide ;
- week-end Standard : FP1, FP2, FP3, Q1, Q2, Q3, puis Grand Prix ;
- week-end Sprint : FP1, SQ1, SQ2, SQ3, Sprint, Q1, Q2, Q3, puis Grand Prix ;
- qualifications adaptées aux huit voitures : 8 pilotes en Q1/SQ1, 6 en
  Q2/SQ2 et 4 en Q3/SQ3 ;
- points du Sprint attribués de 8 à 1 aux huit premières places ;
- journées vendredi/samedi/dimanche, durées réglementaires affichées et séances
  condensées à quelques minutes pour rester jouables ;
- programmes d’essais avec objectifs et score, météo dynamique et prévisions
  propres à chaque session ;
- allocations FIA 2026 de pneus, réutilisation des jeux rodés et stratégie
  sèche du Grand Prix ;
- parc fermé cohérent avec la réglementation : la livrée et les réglages
  structurels (différentiel et hauteur de caisse) sont verrouillés au bon
  moment, tandis que l’aileron avant, les freins et les pneus restent
  ajustables ;
- sauvegarde séparée pour chaque circuit et reprise sûre après interruption ;
- grille du Sprint issue du Sprint Shootout et grille du Grand Prix issue des
  qualifications principales.

Le déroulement est inspiré des flux documentés des jeux F1 et des règles
sportives officielles. Il s’agit d’une adaptation originale à huit voitures,
pas d’une copie du code, des ressources ou de l’interface d’EA SPORTS.

Les références officielles et les adaptations réalisées sont détaillées dans
[SOURCES_WEEKEND_V48.md](SOURCES_WEEKEND_V48.md).

## Améliorations conservées

- nouvelle interface bleu/noir et garage 3D accessible depuis le menu ;
- Spa, Monaco, Monza et Silverstone chargés uniquement au lancement d’une course ;
- physique quatre roues, freinage renforcé et récupération des états invalides ;
- IA et collisions ajustées, dégâts, cinq types de pneus et arrêts au stand ;
- chronométrage S1, S2 et S3, deltas, records propres à chaque circuit ;
- messages d’ingénieur, météo, stratégies, livrées et réglages ;
- pause sûre en cas de perte de focus et HUD complet/essentiel avec `V` ;
- chargement protégé, diagnostic et mise à jour automatique.

Pour passer de la V46 à la V48, commence par
[MISE_A_JOUR_V48_GITKRAKEN.md](MISE_A_JOUR_V48_GITKRAKEN.md).

## Architecture du dépôt

```text
APEX_FORMULA_APPLICATION_V48/
├── .github/workflows/build-windows.yml
├── assets/
│   ├── icon.ico
│   └── icon.png
├── game-parts/
│   ├── manifest.json
│   └── APEX_FORMULA_CURRENT.html.part00...
├── patches/
├── scripts/
├── main.cjs
├── preload.cjs
└── package.json
```

Le moteur interne est découpé en parties de moins de 20 Mio afin de respecter
les limites de GitHub. L’action le reconstitue automatiquement pendant la
compilation. N’ouvre pas, ne renomme pas et ne déplace pas ces parties.

## Vérification locale facultative

```powershell
npm ci
npm run prepare:game
npm run verify
npm start
```

Node.js n’est pas nécessaire pour publier avec GitKraken et GitHub Actions. Il
sert uniquement aux tests locaux et à la construction manuelle.

Pour que les mises à jour intégrées fonctionnent sans identifiant secret, le
dépôt GitHub et ses Releases doivent rester publics. L’installateur n’étant pas
encore signé par certificat, Windows SmartScreen peut aussi afficher « Éditeur
inconnu » ; les détails sont expliqués dans le guide V48.
