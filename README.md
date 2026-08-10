# APEX FORMULA 2026 V52 — application Windows

Révision actuelle : **0.52.16**. Cette V52 améliore profondément le menu et le
garage sans alourdir le moteur de course. La V51 reste conservée séparément et
peut toujours être réinstallée.

La couche PC **V52.1 Stability Guard** corrige aussi l’affichage du diagnostic
V52, réinitialise les commandes si la fenêtre perd le focus et protège les
machines limitées avec un passage automatique en mode Fluide uniquement quand
le joueur a choisi **AUTO**. Le décor essentiel et les voitures restent visibles.

La couche **V52.2 Gameplay/Racecraft** améliore le ressenti de conduite et les
duels sans ajouter de moteur parallèle : direction progressive sensible à la
vitesse, courbe de freinage analogique, traction adaptée à la surface, IA qui
gère mieux les écarts et tente des dépassements quand une voie est libre,
feedback de limites de piste et indication des tours propres.

## Débogueur PC intégré (Charlie Game Doctor V4.2)

Cette édition revient volontairement à la version PC : le débogueur est chargé
hors ligne après le moteur et surveille les erreurs, les FPS, WebGL, les états
de course et les chargements de circuits. Le panneau est disponible avec
`Ctrl` + `Maj` + `D` (ou le bouton `GD`). Les rapports sont conservés dans
`%APPDATA%/APEX FORMULA 2026/game-doctor-reports/`, sans envoyer de données sur
Internet. Consulte [GAME_DOCTOR_PC.md](GAME_DOCTOR_PC.md) pour le détail et les
commandes de lancement.

Ce dépôt contient l’application Windows APEX FORMULA. Le jeu n’est pas livré
comme une page HTML à ouvrir dans un navigateur : GitHub Actions fabrique un
installateur `.exe`, puis les versions suivantes peuvent remplacer
l’application installée sans désinstallation et sans effacer la progression.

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

## V52.14 : graphismes Three.js et immersion TV

- bâtiments, tribunes et végétation répétitifs regroupés dans des
  `InstancedMesh` Three.js ; les objets de piste et de collision restent
  inchangés ;
- texture WebP d’ombre pré-calculée, embarquée directement dans l’application
  et utilisée comme lightmap lorsque les UV2 du circuit sont disponibles ;
- ombres dynamiques désactivées et politiques de qualité protégées pour éviter
  les chutes de FPS et les reconstructions coûteuses de shadow maps ;
- caméra TV enrichie : inclinaison progressive dans les virages et vibration
  discrète à haute vitesse, plafonnée et compatible avec la réduction des
  mouvements ;
- rapport local `window.__APEX_GRAPHICS_V5214__.report()` pour contrôler les
  instances, les draw calls économisés, le WebP et le mode d’ombre.

## V52.15 : effets spéciaux et moteur Web Audio

- étincelles sous le fond plat lorsque la monoplace talonne ou frappe un
  vibreur à haute vitesse ;
- fumée localisée aux roues réellement bloquées, avec intensité liée au taux
  de blocage, à la vitesse, à la météo et au profil graphique ;
- réutilisation des pools de particules Three.js existants : aucune nouvelle
  géométrie, texture, scène, boucle ou contexte WebGL ;
- anti-duplication par image : V52.15 complète l’effet uniquement si la couche
  graphique historique n’a émis aucune particule ;
- boucle moteur synthétisée localement avec la Web Audio API, connectée au bus
  principal du jeu et dont le `playbackRate` suit le régime de 3 200 à
  15 500 tr/min ;
- volume et filtre moteur liés à l’accélérateur et au RPM, avec pause, sourdine
  et déverrouillage audio existants intégralement préservés ;
- rapport local `window.__APEX_EFFECTS_V5215__.report()` pour contrôler les
  émissions, le régime, le `playbackRate` et le budget de performance.

## V52.16 : construction Windows automatique et provenance vérifiée

- régression de construction corrigée : l’absence de certificat PFX/P12 ne
  bloque plus GitHub Actions et restaure le comportement des anciennes versions ;
- mode automatique : construction non signée quand les deux secrets sont
  absents, signature stricte quand ils sont tous les deux disponibles ;
- en mode signé, nom d’éditeur comparé exactement au titulaire du certificat,
  empreinte SHA-256 et horodatage RFC3161 contrôlés après la construction ;
- niveau d’exécution `asInvoker` afin de ne pas demander inutilement les droits
  administrateur ;
- vérification de la signature des mises à jour activée uniquement en mode signé ;
- manifeste de provenance lié au dépôt, au commit et au lancement GitHub
  intégré dans l’application ;
- attestation GitHub de l’installateur et rapports `BUILD-STATUS.txt`,
  `SHA256SUMS.txt` et `BUILD-PROVENANCE.json` joints à chaque Release ;
- `SIGNATURES.txt` est ajouté uniquement lorsqu’un certificat réel a été validé.

Une identité d’éditeur reconnue par Windows nécessite toujours un vrai
certificat de signature de code. Elle n’est cependant plus nécessaire pour
construire et tester le jeu. Les deux modes sont détaillés dans
[MISE_A_JOUR_V52_16_SIGNATURE_GITKRAKEN.md](MISE_A_JOUR_V52_16_SIGNATURE_GITKRAKEN.md).

## Gameplay V52.2 : pilotage et duels améliorés

- direction progressive avec zone morte, lissage et réduction contrôlée de la
  sensibilité à haute vitesse pour éviter les écarts brusques au clavier ou à
  la manette ;
- freinage analogique mieux dosé tout en conservant 100 % de pression lorsque
  la commande est enfoncée à fond ;
- traction ajustée en fonction de la gomme, de l’humidité, de l’herbe et des
  vibreurs, avec accélération plus progressive en mode Assisté/Sport ;
- commandes des stands entièrement préservées : le limiteur, le service et le
  blocage de sécurité restent prioritaires ;
- IA plus propre dans le trafic : ralentissement en suivi, recherche d’une
  voie libre et dépassement opportuniste sans téléportation ni accélération
  artificielle ;
- directeur de course enrichi avec avertissement de limites de piste et
  confirmation des tours propres ;
- rapport `window.__APEX_GAMEPLAY_V52__` disponible pour le débogueur Charlie ;
- aucun renderer, canvas, boucle d’animation ou moteur physique parallèle.

## Finition V52.3 : ingénieur de course et feedback en direct

- nouveau panneau **RACE ENGINEER · LIVE** pendant la course avec position,
  tour, vitesse, rapport, gomme, ERS, DRS et intégrité de la voiture ;
- barres de gomme restante et d’énergie ERS mises à jour depuis la télémétrie
  canonique, sans recalculer la physique ;
- conseils contextuels pour les dégâts critiques, la gomme usée, les freins
  chauds, les pneus pluie et l’entrée dans la pit-lane ;
- delta du dernier tour comparé au meilleur tour lorsque la séance le fournit ;
- panneau réductible avec le raccourci `F2`, adapté aux petits écrans et au
  mode de mouvement réduit ;
- retour au menu propre et aucun second renderer, canvas, moteur physique,
  réseau ou boucle de rendu : le panneau se branche sur le HUD existant.

## V52.4 : conduite, direction de course et tours propres

- trois profils de conduite persistants — **Assisté**, **Sport** et **Pro** —
  accessibles dans le centre de course ou avec `F7` ; ils utilisent les
  réglages progressifs déjà validés par la couche gameplay V52.2 ;
- panneau **RACE CONTROL** pendant la course : drapeau vert, jaune, bleu,
  rouge, pit-lane ou arrivée, avec une consigne lisible et non intrusive ;
- validation des tours : un passage prolongé dans l’herbe, le gravier ou hors
  des limites invalide uniquement le tour en cours, sans téléportation et sans
  modifier la géométrie de collision ;
- chronométrage de la séance : dernier tour, delta par rapport au meilleur,
  nombre de tours propres et meilleur personnel par circuit/séance ;
- réinitialisation propre des statistiques au lancement et au retour au menu,
  protection contre un double branchement des méthodes du moteur et rapport
  `window.__APEX_RACE_OPS_V524_REPORT__` pour Charlie Game Doctor ;
- aucun nouveau renderer, canvas, moteur physique, boucle d’image ou appel
  réseau : la couche se branche sur la boucle fixe, le HUD et la télémétrie
  canoniques pour rester légère.

## V52.5 : compétition et performance de séance

- écarts de course vers la voiture devant, avec repli propre sur la distance
  calculée quand le moteur ne fournit pas encore un écart chronométrique ;
- secteur courant, dernier temps et delta par rapport au meilleur secteur quand
  la télémétrie de la séance les expose ;
- objectifs adaptés au contexte : trois tours propres en essais, meilleur tour
  en qualification, rythme et gestion de gomme en course ;
- note de performance de 0 à 100 et grade A à E, sauvegardés par circuit et
  séance pour suivre les progrès sans toucher à la sauvegarde du week-end ;
- appel rapide de l’ingénieur avec `F6`, qui réutilise la stratégie V50 et ne
  crée pas une seconde logique de pit-stop ;
- aucune ressource 3D supplémentaire, aucun réseau, renderer, canvas ou boucle
  d’image : les informations sont calculées depuis les entrants et le HUD
  existants.

## V52.6 : fiabilité PC et corrections de démarrage

- garde anti-double-clic : deux demandes de lancement rapprochées partagent la
  même promesse et ne créent plus deux chargements concurrents du circuit ;
- panneaux RACE CONTROL et COMPETITION isolés : une donnée temporairement
  incomplète ne peut plus interrompre la boucle physique ou afficher un faux
  écran de démarrage en erreur ;
- sauvegarde des notes de performance mise en mémoire puis écrite au plus une
  fois par seconde, ce qui évite les blocages de `localStorage` pendant une
  course et conserve un flush au lancement suivant ou au retour menu ;
- retour au menu nettoyé : les panneaux de course sont masqués et l’état de
  lancement est réarmé sans toucher aux records, livrées ou réglages ;
- aucun nouvel asset, renderer, réseau ou boucle d’image : cette correction
  reste légère et compatible avec les PC qui avaient le message « pas assez
  puissant ».

## V52.7 : finition globale et récupération graphique

- préchargement des circuits sérialisé : un survol rapide de plusieurs cartes
  ne lance plus plusieurs lectures de gros modèles en parallèle ; la dernière
  destination demandée est préparée ensuite, avec un pic mémoire réduit ;
- cache Electron strictement borné : si la limite est atteinte, un modèle reste
  temporaire au lieu de faire dépasser le budget mémoire et de provoquer la
  disparition du rendu ;
- récupération WebGL : si le pilote graphique perd puis restaure le contexte,
  le jeu nettoie les commandes, réapplique la qualité active et affiche l’état
  au joueur ; en cas d’échec, il bascule proprement en mode Fluide ;
- instrumentation Charlie enrichie avec les pertes/restaurations de contexte,
  le circuit actif et la dernière erreur utile ;
- aucune texture, aucun circuit et aucun moteur supplémentaire : la V52.7
  renforce le chemin PC existant sans alourdir le téléchargement.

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

## V52.8 : mémoire et chargement allégés

- les gros modèles 3D sont lus et décodés **un par un** : la voiture, le
  circuit choisi et les données de piste ne se retrouvent plus simultanément
  en double dans la mémoire pendant le lancement ;
- les payloads intégrés sont vidés dès qu’ils ont été transférés au moteur,
  tandis que le circuit reste chargé uniquement lorsqu’il est sélectionné ;
- le cache Electron reste strictement sous son plafond : un fichier qui ferait
  dépasser la limite reste temporaire au lieu de faire disparaître les objets
  3D ou le HUD ;
- aucun circuit, modèle ou mode de jeu n’est supprimé : l’allègement concerne
  le pic mémoire et le chargement, pas le contenu jouable.

## V52.9 : décors panoramiques 2D

- la piste, les vibreurs, le runoff, la pit-lane, les murs et les barrières
  restent les maillages 3D nécessaires à la conduite, aux collisions et à l’IA ;
- bâtiments, tribunes, arbres, reliefs, parkings, panneaux et foule sont
  masqués pendant la course puis remplacés par un panorama vectoriel local,
  adapté à Spa, Monaco, Monza, Silverstone et Zandvoort ;
- les géométries devenues inutiles sont libérées progressivement par petits
  lots ; les matériaux et textures partagés restent en cache pour éviter une
  nouvelle compilation shader ou un blocage du thread principal ;
- le renderer canonique devient transparent pour composer correctement la
  piste avec l’image d’arrière-plan, sans second canvas, moteur physique,
  boucle de rendu, appel réseau ou nouvel asset ;
- `window.__APEX_SCENERY_V529__` expose le circuit, le nombre de maillages
  masqués et les ressources GPU libérées pour Charlie Game Doctor.

## V52.10 : récupération FPS et démarrage sans blocage

- le rescan complet des matériaux V34 n’est plus exécuté à chaque départ de
  course : la scène préparée au chargement est réutilisée, ce qui supprime la
  pause de plusieurs secondes signalée par le docteur ;
- le mode Fluide de secours agit directement sur le renderer lorsque le
  changement de qualité automatique est bloqué par le circuit breaker ; la
  résolution, les ombres, le post-traitement et les effets secondaires sont
  réduits sans retirer la piste, les voitures, la physique ou l’IA ;
- les décors optionnels sont parcourus par lots de 64 objets et quatre
  millisecondes maximum, puis les géométries inutiles sont libérées par lots
  de huit : aucune nouvelle boucle de rendu, aucun worker et aucun réseau ;
- le module observe les tâches longues et mesure le temps réel d’une frame via
  `window.__APEX_PERFORMANCE_V5210__`, afin que Charlie puisse confirmer la
  correction au lieu de relancer une action en boucle.

## V52.11 : adhérence, pneus et collisions réalistes

- vitesse de passage en virage calculée à partir de la courbure réelle du
  circuit, de la charge aérodynamique, de l'humidité et de l'adhérence utile ;
- ralentissement progressif lorsque la vitesse d'entrée dépasse la capacité
  latérale, avec glisse et perte de gaz mesurées au lieu d'un arrêt brutal ;
- usure persistante selon la distance, le patinage, le freinage, les vibreurs et
  la surchauffe, réinitialisée proprement pendant un service au stand ;
- température des pneus liée à la charge et aux commandes, avec perte de grip
  distincte à froid et en surchauffe, et différence conservée entre soft,
  medium, hard, inter et wet ;
- synchronisation des valeurs avec le HUD, l'antipatinage, les dégâts et la
  stratégie existants, sans créer une seconde simulation ;
- contacts avec les barrières visibles résolus par séparation, restitution et
  amortissement, avec anti-pénétration et garde-fou de déplacement ;
- anti-répétition des chocs voiture-voiture et récupération des positions
  invalides, sans remettre de murs invisibles ;
- rapport `window.__APEX_PHYSICS_V5211__` disponible pour Charlie Game Doctor.

## V52.12 : trajectoires idéales et IA de course

- chaque circuit construit une trajectoire légère de points de passage à partir
  de sa courbure réelle et de sa vitesse cible ; l'IA vise une ligne lissée
  avec entrée large, corde intérieure et sortie large, au lieu de suivre le
  centre de la piste partout ;
- l'anticipation varie entre 18 et 42 mètres selon la vitesse, tandis que la
  largeur disponible est relue à chaque virage pour éviter de guider une
  voiture hors de l'asphalte ou dans la pit-lane ;
- avant une tentative de dépassement, l'IA cherche le rival devant elle,
  choisit le côté le plus ouvert et vérifie les voitures devant et derrière ;
  elle renonce dans une zone de freinage serrée, suit la voiture si les deux
  côtés sont occupés et termine la manœuvre progressivement, sans téléportation
  ni collision forcée ;
- le rythme des adversaires tient compte du niveau choisi, de la vitesse réelle
  du joueur et de ses derniers tours ; l'ajustement est progressif et plafonné à
  ±8 %, sans accélération instantanée ni « rubber banding » ;
- le rapport `window.__APEX_AI_V5212__` expose la trajectoire, le waypoint
  courant, la manœuvre et le facteur de rythme pour Charlie Game Doctor ;
- la couche réutilise le fixed-step, les collisions et le renderer existants :
  aucun second renderer, appel réseau ou boucle d'image n'est ajouté ; les
  calculs physiques externes sont isolés dans le Worker Cannon-es dédié.

## V52.13 : physique externe, suspensions et pneus Pacejka

- Cannon-es devient le moteur externe des charges, du châssis et des contacts
  de suspension ; son monde est construit dans `game/apex-physics-v5213-worker.js`
  et reste entièrement local à l'application Windows ;
- un Web Worker reçoit uniquement les snapshots du fixed-step et renvoie des
  résultats finis : le thread d'affichage ne construit pas de monde physique et
  ne bloque plus pendant les calculs ; si le Worker est indisponible, la
  physique V52.11 est conservée comme secours automatique ;
- chaque voiture possède quatre raycasts verticaux Cannon-es vers une bande
  `Trimesh` du circuit. Les longueurs de suspension, compressions, charges et
  normales de contact sont remontées dans la télémétrie ;
- les forces latérales utilisent une formule de Pacejka simplifiée avec les
  paramètres B/C/D/E, la charge par roue, la gomme, la température et l'usure ;
  soft, medium, hard, inter et wet gardent leurs différences ;
- le pont applique progressivement les résultats au fixed-step existant pour
  préserver les dégâts, les barrières visibles, les stands et les collisions
  déjà validés, sans téléportation ni seconde boucle de rendu ;
- `window.__APEX_PHYSICS_V5213__` expose l'état du Worker, les raycasts, la
  télémétrie Pacejka et le mode de secours pour Charlie Game Doctor.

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
Pour appliquer la couche graphique actuelle, utilise ensuite
[MISE_A_JOUR_V52_15_GITKRAKEN.md](MISE_A_JOUR_V52_15_GITKRAKEN.md).
Pour publier un installateur dont Windows peut vérifier l’éditeur, termine par
[MISE_A_JOUR_V52_16_SIGNATURE_GITKRAKEN.md](MISE_A_JOUR_V52_16_SIGNATURE_GITKRAKEN.md).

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
dépôt GitHub et ses Releases doivent rester publics. Depuis la V52.16, le
workflow refuse volontairement de publier tant que le certificat Authenticode,
son mot de passe et le nom exact de l’éditeur ne sont pas configurés. Une fois
la signature valide, Windows affiche ce nom d’éditeur au lieu de « Éditeur
inconnu ».
