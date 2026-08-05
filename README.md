# APEX FORMULA 2026 V52.3 — application Windows

Révision actuelle : **0.52.3**. Cette mise à jour améliore le gameplay, les
week-ends, les stands, le menu, le garage, la stabilité graphique et la chaîne
de mise à jour. Les 15 ressources binaires, les cinq circuits et la voiture 3D
de la V52 sont toujours conservés octet par octet.

Ce dépôt contient l’application Windows APEX FORMULA. Le jeu n’est pas livré
comme une page HTML à ouvrir dans un navigateur : GitHub Actions fabrique un
installateur `.exe`, puis les versions suivantes peuvent remplacer
l’application installée sans désinstallation et sans effacer la progression.

## Nouveauté V52.3 : amélioration intégrale et fiable

- freinage Assisté/Sport plus mordant et progressif, avec arbitrage propre si
  l’accélérateur et le frein sont pressés ensemble ; le mode Pro reste intact ;
- demandes d’arrêt dédupliquées, sélection des pneus verrouillée pendant le
  service et immobilisation stricte de la voiture au box ;
- journal léger de session et reprise au hub après une interruption, sans
  inventer un résultat ni reprendre dans un état physique corrompu ;
- correction des qualifications : retirer les IA éliminées ne détruit plus les
  matériaux ou géométries encore partagés par les voitures en piste ;
- délai de sécurité de 10 secondes pour Spa, Monaco, Monza et Silverstone ; le
  premier chargement du modèle Zandvoort détaillé dispose de 45 secondes pour
  éviter une fausse erreur sur les PC plus lents ;
- analyses graphiques complètes dédupliquées : une passe immédiate et une passe
  stabilisée remplacent cinq traversées successives de toute la scène ;
- libération des données 3D brutes après construction, nettoyage entre le menu
  et la grille, protection de visibilité des carrosseries et du circuit ;
- récupération après perte du contexte WebGL, remise à zéro des commandes et
  de l’horloge après un changement de fenêtre, retour propre après une erreur ;
- navigation complète du menu et du garage au clavier et à la manette, piège
  de focus accessible, badge de manette et bouton de réessai du Garage 3D ;
- préférences protégées par somme de contrôle, sauvegarde roulante et
  récupération automatique sans remplacer une livrée personnalisée active ;
- vérifications et téléchargements de mise à jour dédupliqués pour éviter les
  requêtes concurrentes ; version affichée directement depuis l’application ;
- construction GitHub auto-synchronisée : les modules et le manifeste ne
  peuvent plus rester accidentellement sur l’ancienne révision ;
- suite de tests V48 à V52.3, Zandvoort, paquet runtime et garde SHA-256 des
  15 ressources exécutée avant la création de l’installateur.

## Nouveauté V52.2 : V52 originale, mémoire allégée

- voiture 3D originale protégée : **34 539 384 octets**, SHA-256
  `5407fce59fddea3fae251a04b4a8a8e2c71a956ca459f80f57a4422990bd36dd` ;
- aucun modèle, matériau, maillage, texture ou circuit recompressé ou dégradé ;
- préchauffage lourd de la voiture supprimé au démarrage : 34,5 Mo lus en
  avance auparavant, 0 octet désormais ;
- cache du processus principal réduit de 128 Mio à 4 Mio, avec refus de mettre
  en cache un modèle de plus de 1 Mio ;
- modèles de voiture et de circuit différés jusqu’au moment où le moteur les
  demande réellement ; seules les petites trajectoires peuvent être préparées ;
- préchargement au simple survol supprimé : la sélection d’un circuit ne
  déclenche plus la lecture prématurée de dizaines de mégaoctets ;
- suppression d’une copie complète d’ArrayBuffer lorsque le fichier lu peut
  être transmis directement au renderer ;
- livrées proposées corrigées : une livrée officielle sélectionnée remplace
  bien l’aperçu personnalisé dans le garage et reste la livrée utilisée en
  course ;
- application Windows limitée aux fichiers nécessaires au runtime, avec
  sources, tests, documentation, cartes source et locales inutiles exclus de
  l’installateur ;
- garde automatique qui refuse la construction si un seul octet de la voiture
  ou d’un circuit diffère de la V52 originale.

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
  circuit concurrentes ; les quatre circuits classiques gardent la limite de
  9,8 secondes et Zandvoort dispose d'un délai adaptatif pouvant aller jusqu'à
  45 secondes pour préserver son modèle détaillé sur les PC plus lents ;
- aucun second moteur 3D, renderer, canvas, système physique ou boucle d’image
  n’est ajouté, afin de préserver les performances de la V49 optimisée ;
- chaîne de livraison renforcée : la construction refuse la V50 si un module,
  un circuit, une empreinte ou une version n’est pas exactement synchronisé.

La base V50 conserve Spa, Monaco, Monza et Silverstone, ainsi
que les graphismes PBR adaptatifs, le garage 3D, les week-ends Standard/Sprint,
les stands, les dégâts, les cinq gommes et les mises à jour automatiques.

## Nouveauté V52.2 : lancement de Zandvoort corrigé

- ajout du cinquième contrôle interne Zandvoort requis par le routeur Grand Prix ;
- synchronisation du moteur avec l'arrivée différée du modèle local compressé ;
- délai de sécurité adaptatif : le chargement s'arrête dès que la piste est prête,
  mais ne déclenche plus une fausse erreur à 9,8 secondes sur un PC plus lent ;
- paquet gzip libéré avant la construction du monde et textures lues sans copie
  intermédiaire, sans changer le modèle, les textures ou le rendu ;
- test dédié du chemin carte du monde → Zandvoort → course et identifiant gzip
  corrigé dans le test Electron.

## Améliorations V49.4 conservées : premier week-end et chargement protégé

- suppression de la compilation complète et concurrente des shaders qui
  provoquait l’erreur `Cannot read properties of undefined (reading 'isReady')` ;
- les shaders visibles sont désormais préparés progressivement par le rendu
  normal, sans tâche graphique concurrente instable ;
- un délai global de 9,8 secondes couvre la construction du circuit et de la
  grille pour Spa, Monaco, Monza et Silverstone ; Zandvoort utilise le délai
  adaptatif V52.2 à cause de son modèle 3D beaucoup plus volumineux ;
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

Pour passer à la V52.3, commence par
[MISE_A_JOUR_V52_3_GITKRAKEN.md](MISE_A_JOUR_V52_3_GITKRAKEN.md).

## Architecture du dépôt

```text
APEX_FORMULA_APPLICATION_V52_3/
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
npm run sync:patches
npm run verify
npm start
```

Node.js n’est pas nécessaire pour publier avec GitKraken et GitHub Actions. Il
sert uniquement aux tests locaux et à la construction manuelle.

Pour que les mises à jour intégrées fonctionnent sans identifiant secret, le
dépôt GitHub et ses Releases doivent rester publics. L’installateur n’étant pas
encore signé par certificat, Windows SmartScreen peut aussi afficher « Éditeur
inconnu » ; les détails sont expliqués dans le guide V50.
