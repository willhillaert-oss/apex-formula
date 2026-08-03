# APEX FORMULA 2026 V52.1 — application Windows

Révision actuelle : **0.52.1**. Cette correction applique réellement chaque
livrée proposée à la voiture et réduit fortement le poids disque, la mémoire
vive et la mémoire vidéo. La V51 reste conservée séparément et peut toujours
être réinstallée.

Ce dépôt contient l’application Windows APEX FORMULA. Le jeu n’est pas livré
comme une page HTML à ouvrir dans un navigateur : GitHub Actions fabrique un
installateur `.exe`, puis les versions suivantes peuvent remplacer
l’application installée sans désinstallation et sans effacer la progression.

## Correction V52.1 : livrées fiables et jeu beaucoup plus léger

- choisir Crimson, Azure, Volt ou Violet remplace immédiatement l’apparence de
  la voiture dans le garage, au menu et en course ;
- une ancienne livrée personnalisée reste sauvegardée mais ne recouvre plus la
  livrée officielle sélectionnée ;
- modèles 3D ramenés d’environ **228 Mo à 120 Mo** sans supprimer la piste, les
  bâtiments, les tribunes ou les pièces de carrosserie ;
- textures très coûteuses limitées à 1K et géométrie stockée avec une précision
  compacte standard glTF ;
- cache de modèles réduit de 128 Mio à 36 Mio, avec refus de conserver les gros
  circuits dans le processus principal ;
- plus aucun gros modèle chargé au survol du menu : seules les petites
  trajectoires sont préparées, puis le circuit choisi est lu une fois au départ ;
- ombres du garage limitées à 1024 px, ou 512 px sur un ordinateur modeste, et
  effets de flou d’interface désactivés automatiquement sur ce profil.

## Nouveauté V52 : menu premium et garage performance

- nouvelle interface d’accueil bleu/noir avec hiérarchie plus claire, effets
  vitrés sobres, état des systèmes et navigation Accueil / Grand Prix / Garage /
  Réglages ;
- accès direct et fiabilisé au garage depuis la navigation, la carte principale
  et le raccourci clavier `G` ;
- cinq cartes de circuit cohérentes avec Spa, Monaco, Monza, Silverstone et
  Zandvoort, leurs pays, longueurs et nombres de virages ;
- sélection rapide d’un circuit, puis ouverture de la carte uniquement lorsque
  le joueur choisit Grand Prix ;
- chronologie lisible du week-end complet : FP1, FP2, FP3, Q1, Q2, Q3 et
  course ;
- garage transformé en atelier performance : scène 3D agrandie, quatre angles
  de caméra, informations techniques et panneau de personnalisation clarifié ;
- accès immédiat aux quatre livrées officielles et conservation de l’import
  PNG, JPG ou WEBP personnalisé ;
- bouton **Perfect Fit** qui remet l’échelle à 100 %, la rotation à 0°, les
  décalages à 0/0, le miroir désactivé et la finition brillante ;
- validation explicite avec retour au menu, interface responsive et navigation
  clavier améliorée ;
- aucun second renderer, canvas, moteur physique, circuit préchargé, appel
  réseau ou boucle d’image supplémentaire : la V52 réutilise le garage 3D et
  le renderer partagé déjà validés ;
- inventaires internes corrigés : cinq circuits uniques et compteur toujours
  affiché à 5.

## Nouveauté V51 : Zandvoort complet

- cinquième circuit sélectionnable sur la carte aux Pays-Bas ;
- modèle GLB 2.0 détaillé avec dunes, banking, bâtiments, tribunes, barrières,
  paddock, 34 garages et grille de 22 emplacements ;
- trajectoire IA dédiée de 4 259 points et largeur réelle contrôlée entre
  10,20 m et 18 m ;
- pit-lane dédiée de 758 m, demande d’arrêt, flèche vers le box 15, cinq
  gommes, stratégie et réparations ;
- week-end complet : EL1, EL2, EL3, Q1, Q2, Q3 et Grand Prix ;
- chargement à la demande : aucun octet de Zandvoort n’est lu tant qu’il n’est
  pas choisi sur la carte ;
- modèle compressé sous la limite GitHub de 100 Mio, contrôle SHA-256 avant
  utilisation et libération de la mémoire source après construction ;
- niveau de détail adaptatif qui conserve piste, carrosseries, bâtiments,
  tribunes et sécurité, même en mode Fluide.

La V51 conserve Spa, Monaco, Monza et Silverstone avec toutes leurs fonctions.

## V50 exceptionnelle : une course plus claire, cohérente et fiable

- pilotage clavier affiné avec une pression de frein progressive, plus facile à
  doser sans retirer la pleine puissance de freinage ;
- télémétrie unifiée des pneus, freins, dégâts, adhérence, météo et vitesse ;
- stratégie dynamique recalculée en course : type de pneu recommandé, urgence
  de l’arrêt, usure, météo, dégâts et nombre de tours restants ;
- application directe de la recommandation au prochain arrêt et demande de
  pit-stop automatique lorsque la situation devient critique ;
- IA adaptative entre les tours uniquement, limitée à ±3,5 %, sans accélération
  artificielle en direct ni « rubber banding » pendant un duel ;
- nouveau HUD de course affichant position, tour, écarts, secteurs, gomme,
  freins, dégâts et recommandation stratégique ;
- nouveau centre de commande accessible avec `F10` : qualité graphique,
  activation de l’IA adaptative, HUD complet/compact et sauvegarde manuelle ;
- nouveau suivi visuel du week-end indiquant les séances terminées, la séance
  actuelle et la prochaine étape ;
- sauvegardes de session contrôlées par empreinte, copie de secours roulante et
  récupération automatique si la sauvegarde principale est endommagée ;
- lancement atomique : un double clic ne peut plus lancer deux constructions de
  circuit concurrentes ; la limite globale de 10 secondes est conservée ;
- aucun second moteur 3D, renderer, canvas, système physique ou boucle d’image
  n’est ajouté, afin de préserver les performances de la V49 optimisée ;
- chaîne de livraison renforcée : la construction refuse la V50 si un module,
  un circuit, une empreinte ou une version n’est pas exactement synchronisé.

La base V50 conserve Spa, Monaco, Monza et Silverstone, ainsi
que les graphismes PBR adaptatifs, le garage 3D, les week-ends Standard/Sprint,
les stands, les dégâts, les cinq gommes et les mises à jour automatiques.

## Nouveauté V49.4 : premier week-end corrigé et lancement en moins de 10 secondes

- suppression de la compilation complète et concurrente des shaders qui
  provoquait l’erreur `Cannot read properties of undefined (reading 'isReady')` ;
- les shaders visibles sont désormais préparés progressivement par le rendu
  normal, sans tâche graphique concurrente instable ;
- un délai global de 9,8 secondes couvre la construction du circuit et de la
  grille, avec retour d’erreur propre au lieu d’un chargement interminable ;
- chaque nouvelle séance d’un week-end est elle aussi limitée à 10 secondes ;
- les matériaux des centaines de micro-détails masqués sur les voitures IA ne
  sont plus clonés inutilement, ce qui réduit le temps et la mémoire du premier
  départ ;
- la lecture parallèle, le cache local et le préchargement au survol restent
  actifs pour Spa, Monaco, Monza et Silverstone.

## Améliorations V49.3 conservées : graphismes allégés sans disparition des voitures

- conflit corrigé entre les deux anciens systèmes de niveau de détail des IA ;
- la carrosserie essentielle reste toujours visible : elle ne peut plus être
  remplacée à tort par les quatre roues seules ;
- les micro-détails invisibles de loin restent désactivés afin de réduire le
  nombre d’objets 3D et les appels de rendu ;
- les bâtiments, tribunes, garages, barrières et tunnels essentiels restent
  visibles lorsque la qualité automatique passe en mode allégé ;
- le mode allégé coupe d’abord le post-traitement et les ombres coûteuses au
  lieu d’effacer tout le décor ;
- les messages de performance indiquent désormais clairement que le contenu
  essentiel est conservé ;
- le retour en qualité Automatique ou Ultra restaure les effets normalement.

## Améliorations V49.2 conservées : finition PBR adaptative

- matériaux PBR recalibrés selon leur nature : peinture, satin, carbone,
  pneus, freins, verre, asphalte, vibreurs, pelouse, béton, métal, bâtiments
  et tribunes ;
- peinture de la monoplace plus profonde, reflets mieux contrôlés et vernis
  physique activé lorsque le matériau le permet ;
- asphalte sec et mouillé synchronisé avec les systèmes météo existants ;
- clarté, bloom, saturation, grain et vignettage affinés dans le post-traitement
  cinématique déjà présent ;
- filtrage anisotrope jusqu’à 16× en Ultra et 12× en Automatique ;
- réception d’ombres généralisée aux surfaces opaques et ombres structurelles
  supplémentaires en Ultra pour les bâtiments et tribunes raisonnablement
  détaillés ;
- relecture automatique des matériaux après l’ouverture du garage, un
  changement de circuit ou de qualité ;
- modes Fluide, Automatique et Ultra conservés : les budgets de pixels, les
  baisses adaptatives de résolution et les sécurités anti-chute de FPS restent
  actifs ;
- aucun second renderer, canvas, moteur physique ou mur de collision n’est
  ajouté.

## Nouveauté principale V49 : lancement des week-ends accéléré

- le moteur principal passe d’environ 138,5 Mo à environ 3,2 Mo ;
- les modèles ne sont plus encodés en Base64 dans la page du jeu ;
- seuls la monoplace et le circuit sélectionné sont lus depuis le disque ;
- les trois autres circuits ne sont ni lus ni préparés ;
- le circuit est anticipé dès le survol, le focus ou la sélection sur la carte ;
- les ressources nécessaires sont préparées en parallèle avec déduplication
  des lectures disque ;
- la taille et l’empreinte SHA-256 sont contrôlées au premier chargement ;
- la monoplace et le dernier circuit utilisé restent dans un cache mémoire
  limité, pour accélérer encore un second lancement sans gonfler la mémoire ;
- les modèles 3D, les graphismes, la physique, les IA, les stands et la
  progression du week-end restent strictement identiques ;
- toutes les ressources sont contrôlées par taille et SHA-256 pendant la
  construction afin d’éviter un circuit incomplet.

## Améliorations V48 conservées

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
- chargement d’un circuit limité à 10 secondes : en cas d’échec, retour propre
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

Pour passer à la V52, commence par
[MISE_A_JOUR_V52_GITKRAKEN.md](MISE_A_JOUR_V52_GITKRAKEN.md).

## Architecture du dépôt

```text
APEX_FORMULA_APPLICATION_V52/
├── .github/workflows/build-windows.yml
├── assets/
│   ├── icon.ico
│   └── icon.png
├── game-parts/
│   ├── manifest.json
│   └── APEX_FORMULA_CURRENT.html.part00
├── game/assets-runtime/
│   ├── manifest.json
│   └── modèles et tracés chargés à la demande
├── patches/
├── scripts/
├── main.cjs
├── preload.cjs
└── package.json
```

Le moteur interne et chaque ressource 3D restent sous la limite GitHub de
100 Mio. L’action reconstitue automatiquement le moteur pendant la compilation.
N’ouvre pas, ne renomme pas et ne déplace pas les fichiers de `game-parts` ou
de `game/assets-runtime`.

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
inconnu » ; les détails sont expliqués dans le guide V50.
