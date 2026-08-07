# Charlie Game Doctor V4.2

Charlie Game Doctor est un agent de fiabilité local pour jeux HTML/JavaScript et Electron. Il détecte les pannes, les classe, exécute uniquement les réparations sûres déclarées par le jeu, contrôle le résultat dans le temps et apprend de leurs succès, échecs, rollbacks et retours humains. La V4.2 ajoute un curriculum streaming capable d’exercer un million d’incidents synthétiques sans conserver un million d’objets en mémoire.

Lorsqu’un bug ne peut pas être réparé sans danger, il crée une fiche **À corriger** contenant le problème, son impact, sa cause racine probable, les preuves, l’emplacement, un scénario de reproduction et des étapes de résolution. Il ne prétend pas corriger automatiquement un code inconnu : aucune IA ne peut garantir cela sans risquer d’endommager le jeu.

## Ce que la V4.2 ajoute

- curriculum déterministe de 1 000 000 de bugs réparables, répartis sur 100 politiques couvrant 10 domaines et 10 familles de panne ;
- pipeline mesuré de bout en bout : génération, détection, diagnostic, mutation, vérification et agrégation de la mémoire ;
- holdout streaming de 100 000 états inédits et holdout de 250 cas utilisant le moteur complet ;
- entraînement synthétique désactivé par défaut, interdit lorsque la surveillance du jeu est active et réservé aux simulations contrôlées ;
- obligation d’enregistrer un correcteur doté d’un vérificateur avant d’accepter un lot d’apprentissage ;
- plafond de 1 000 échantillons effectifs par politique, afin qu’une répétition massive ne crée pas une certitude artificielle ;
- profil V4.2 prêt à charger et rapport agrégé sans stocker les données d’un million d’incidents.

Les ajouts de la V4.1 restent inclus :

- profil d’apprentissage exportable et réimportable entre deux versions ou deux sessions ;
- checksum d’intégrité et refus par défaut d’un profil prévu pour un autre jeu ;
- import conservateur : les échecs et rechutes peuvent bloquer un correcteur dangereux, tandis que les succès synthétiques exigent une confiance explicite ;
- curriculum adversarial de 1 000 incidents, suivi d’un holdout de 250 situations inédites ;
- profil JavaScript prêt à charger avant l’adaptateur Charlie Grand Prix 26 ;
- types TypeScript et tests de non-régression pour l’import, l’export, l’altération et l’isolation entre jeux.

Les ajouts de la V4 restent inclus :

- orchestrateur de réparations avec file d’attente, limites globales et par procédure, timeout et protection contre les tempêtes ;
- rollback structuré puis vérifié ; si l’état restauré n’est pas prouvé sain, le mode sans échec s’active ;
- mémoire locale de résolution : taux de réussite appris, durée moyenne, régressions, rollbacks et feedback humain ;
- désactivation automatique d’une procédure devenue historiquement instable ;
- objectifs de service : moyenne, médiane et P95 du temps d’auto-récupération, taux d’auto-récupération et intégration à la barrière de publication ;
- laboratoire de chaos déterministe et explicitement autorisé pour injecter des pannes dans un build de test ;
- exports runtime SARIF 2.1.0, JUnit XML et NDJSON pour la CI ;
- analyseur statique V4 avec JUnit, baseline, problèmes résolus et règles de sécurité Electron supplémentaires ;
- panneau enrichi : recherche, confiance effective/apprise, file de réparation, P95, gate de publication et copie d’une fiche ;
- intégration Electron durcie : contrôle de l’émetteur IPC, quota d’écritures, extensions autorisées, fichiers privés, écriture atomique et rétention par paire JSON/Markdown ;
- types TypeScript V4 pour la mémoire, les SLO, le chaos, l’orchestrateur et les nouveaux exports.

Les protections précédentes restent incluses : transactions, préconditions, fenêtre de stabilité, circuit breaker, régressions tardives, cause racine, reproduction, quarantaine, confidentialité, budget de surveillance et comparaison de builds.

## Détection et décision

Le moteur surveille notamment :

- exceptions JavaScript, promesses rejetées et erreurs console ;
- assets, textures, sons, GLB et requêtes réseau en échec ;
- perte WebGL, shader invalide, worker ou processus arrêté ;
- frame bloquée, FPS durablement bas, chargement trop long et pression mémoire ;
- `NaN`, `Infinity`, valeurs hors limites et variations impossibles ;
- règles de course personnalisées, appelées invariants ;
- sauvegarde, audio, sous-systèmes et crashs Electron ;
- problèmes statiques courants et configurations Electron dangereuses avant le build.

```mermaid
flowchart TD
  A["Bug détecté"] --> B{"Procédure sûre et budget disponible ?"}
  B -- Non --> E["Fiche À corriger"]
  B -- Oui --> C["File, snapshot et réparation"]
  C --> D{"Résultat stable et vérifié ?"}
  D -- Oui --> F["Réglé + mémoire mise à jour"]
  D -- Non --> G["Rollback vérifié ou mode sûr"]
  G --> E
```

Chaque incident reçoit une empreinte stable, une gravité, une priorité, un diagnostic, une chronologie bornée et des données nettoyées. Les simples informations ne remplissent pas la boîte spéciale ; le seuil se règle avec `inboxMinSeverity`.

## Installation dans Charlie Grand Prix 26 V52.2

Copie le dossier `charlie-game-doctor` à la racine du projet, puis ajoute à la fin du `<body>` :

```html
<script src="./charlie-game-doctor/charlie-game-doctor.js"></script>
<script src="./charlie-game-doctor/training/million-learning-profile-v4.2.js"></script>
<script src="./charlie-game-doctor/examples/charlie-gp-v52-integration.js"></script>
```

L’adaptateur cherche `window.game` ou `window.currentGame`. Si le jeu utilise un autre nom, adapte seulement `readGameState()` dans `examples/charlie-gp-v52-integration.js`.

Le profil est importé de manière conservatrice : il peut empêcher une procédure historiquement instable, mais ses succès synthétiques ne suffisent pas à promouvoir automatiquement une correction en production. Le bouton **GD** ou **Ctrl+Maj+D** ouvre le centre de fiabilité. Les bugs apparaissent dans **Réglés automatiquement** ou **À corriger**. Le panneau permet aussi de filtrer, relancer une procédure, copier une fiche, exporter un pack de reproduction, SARIF, JUnit et le rapport complet.

## Configuration V4.2 recommandée

```js
const gameDoctor = CharlieGameDoctor.create({
  gameName: 'Charlie Grand Prix 26',
  build: '0.52.2',
  getState: readGameState,
  maxConcurrentRecoveries: 3,
  maxRecoveriesPerMinute: 24,
  recoveryQueueTimeoutMs: 4000,
  recoveryStormSafeMode: true,
  learningEnabled: true,
  allowSyntheticTraining: false,
  minimumLearningSamples: 5,
  minimumLearnedRecoveryRate: 0.65,
  sloAutoRecoveryTargetMs: 2000
});

gameDoctor.start();
```

La mémoire est locale, bornée par `maxKnowledgeEntries` et nettoyée avec les mêmes protections que les incidents. Elle ne contient pas le code du jeu.

## Instrumenter le jeu

Encadre le véritable chargement d’un circuit :

```js
async function openCircuit(circuitId) {
  const operation = `circuit:${circuitId}`;
  gameDoctor.loadingStart(operation, { timeoutMs: 10000 });
  try {
    const circuit = await loadCircuit(circuitId);
    gameDoctor.loadingEnd(operation, { circuitId });
    return circuit;
  } catch (error) {
    gameDoctor.loadingFail(operation, error, { circuitId });
    throw error;
  }
}
```

Surveille une valeur :

```js
gameDoctor.watchValue('player.speedKph', () => game.playerCar.speedKph, {
  min: -5,
  max: 420,
  maxDeltaPerSecond: 260,
  severity: 'high'
});
```

Ajoute une règle métier :

```js
gameDoctor.addInvariant('pit-stop-needs-pit-lane', (state) => {
  if (!state.player?.isStoppedForPit) return true;
  return state.player.inPitLane ? true : { lap: state.lap, circuit: state.circuit };
}, {
  message: 'Arrêt au stand déclenché hors de la pit-lane',
  severity: 'critical',
  recoveryCode: 'race.cancel-invalid-pit-stop'
});
```

Protège une opération sans avaler son erreur :

```js
await gameDoctor.guardAsync('initialisation IA course', async () => {
  await raceAI.initialize(grid, circuit);
}, { circuitId, difficulty });
```

## Réparations automatiques sûres

Une réparation doit décrire sa précondition, sa vérification et ses budgets :

```js
gameDoctor.registerRecovery('audio.context-suspended', async (_incident, { signal }) => {
  if (signal?.aborted) return false;
  await audioContext.resume();
  return { success: audioContext.state === 'running' };
}, {
  automatic: true,
  risk: 'low',
  description: 'Reprendre le contexte audio',
  precondition: () => ({
    allowed: audioContext.state === 'suspended',
    reason: 'Le contexte audio doit être suspendu'
  }),
  verify: () => audioContext.state === 'running',
  stabilityWindowMs: 1000,
  stabilityChecks: 3,
  timeoutMs: 2500,
  maxPerSession: 3,
  maxConcurrent: 1,
  queueTimeoutMs: 3000,
  cooldownMs: 15000
});
```

Une mutation importante doit être transactionnelle :

```js
gameDoctor.registerRecovery('physics.invalid-state', resetPhysics, {
  automatic: true,
  risk: 'medium',
  transactional: true,
  snapshot: () => createRaceCheckpoint(),
  rollback: (snapshot) => restoreRaceCheckpoint(snapshot),
  verifyRollback: (snapshot) => checkpointMatches(snapshot),
  verify: () => physicsIsHealthy(),
  stabilityWindowMs: 1500,
  stabilityChecks: 4,
  timeoutMs: 3000,
  failureThreshold: 2,
  circuitOpenMs: 300000
});
```

Une procédure `risk: 'high'` n’est jamais automatique. Une précondition refusée empêche toute mutation. Une vérification échouée, une rechute pendant la fenêtre de stabilité ou une exception déclenche le rollback. Si ce rollback ne peut pas être vérifié, le moteur se place en mode sans échec.

`getRecoveryPlan(id)` explique le risque, la confiance de base et apprise, les budgets, la file et la raison d’un blocage. `getRecoveryHealth()` expose les tentatives, circuits, files et résultats appris.

## Mémoire de résolution et feedback

Après une validation humaine, enregistre si la solution a vraiment tenu :

```js
gameDoctor.recordResolutionFeedback(incidentId, {
  worked: true,
  recoveryCode: 'physics.invalid-state',
  rootCause: 'Delta time non borné après reprise de veille',
  notes: 'Confirmé sur une course complète',
  tags: ['physics', 'resume']
});

const guidance = gameDoctor.getLearnedGuidance(incidentId);
```

Après le nombre minimal d’échantillons, une confiance inférieure à `minimumLearnedRecoveryRate` bloque l’automatisation. Le bouton manuel reste disponible pour une décision contrôlée. `clearKnowledge()` efface cette mémoire locale.

### Exporter et réimporter l’expérience

```js
const profile = gameDoctor.exportLearningProfile({
  curriculum: 'validation-interne-v4.2'
});

const result = gameDoctor.importLearningProfile(profile, {
  mode: 'merge',
  trustPositiveEvidence: false
});
```

`trustPositiveEvidence: false` est le réglage recommandé dans le jeu distribué : les échecs, régressions et retours négatifs servent de signal de prudence, mais un succès obtenu en simulation ne devient pas automatiquement une preuve de production. L’option `true` est réservée à un profil contrôlé dont les conditions reproduisent réellement celles du jeu.

Le checksum détecte une modification accidentelle du fichier. Ce n’est pas une signature cryptographique et il ne transforme pas un profil externe en source fiable.

### Curriculum d’un million de bugs

Le curriculum V4.2 s’exécute hors du jeu :

```bash
npm run train:million
```

Il génère les incidents un par un, sans construire une liste d’un million d’objets. Chaque épisode contient un état fautif, passe par une détection et une classification, reçoit une mutation ciblée puis une vérification indépendante. Les résultats sont agrégés par politique dans `benchmarks/million-training-results.json` et le profil dans `training/million-learning-profile-v4.2.json`.

L’API `recordSyntheticTrainingBatch()` reste verrouillée par trois barrières : `allowSyntheticTraining: true`, moteur non démarré et preuve `controlled-simulation` vérifiée. Les succès exigent en plus `trustPositiveEvidence: true`. Ces réglages servent au laboratoire ; ils ne doivent pas être activés dans le jeu distribué.

Le million mesure un banc synthétique en mémoire. Il ne représente ni un million de chargements WebGL réels, ni un million d’écritures disque, ni un million de patches de code source.

## SLO et barrière de publication

```js
const slo = gameDoctor.getServiceLevelSummary({
  targetAutoRecoveryMs: 2000,
  minimumAutoRecoveryRate: 70
});

const gate = gameDoctor.evaluateReleaseGate({
  minimumScore: 85,
  maxCritical: 0,
  maxHigh: 0,
  maxRegressions: 0,
  maxUnstableRecoveries: 0,
  targetAutoRecoveryMs: 2000,
  minimumAutoRecoveryRate: 70
});

if (!gate.passed) console.error('Build bloqué :', gate.blockers);
```

La gate vérifie aussi le mode sûr, les circuits ouverts et les corrections encore actives. Elle aide à décider ; elle ne remplace pas les tests du jeu.

## Laboratoire de chaos

Le chaos testing est désactivé par défaut. Utilise-le uniquement dans un build de test :

```js
const campaign = await gameDoctor.runChaosCampaign([{
  id: 'audio-suspendue',
  expectedStatus: 'resolved',
  expectedDiagnosis: 'audio.suspended',
  inject: ({ doctor }) => doctor.capture('audio.suspended', 'Audio suspendu'),
  verify: () => audioContext.state === 'running',
  cleanup: () => resetAudioFixture()
}], {
  confirm: 'ALLOW_CHAOS_TESTING',
  seed: 'release-0.52.2'
});
```

Une graine identique rejoue les choix pseudo-aléatoires dans le même ordre. Chaque scénario possède un timeout et peut exiger un statut, un diagnostic et une vérification.

## Reproduction, cause racine et quarantaine

```js
gameDoctor.breadcrumb('race.pit-entry', { lap: game.lap, tyre: game.tyre });
gameDoctor.recordStateSnapshot('avant-départ');
const bundle = gameDoctor.buildReproductionBundle(incidentId);
gameDoctor.verifyReproductionBundle(bundle);
```

Le paquet rassemble version, environnement, graine, snapshots, checkpoint, entrées de contrôle, chargements et candidat à la cause racine. Son checksum détecte une modification accidentelle ; ce n’est pas une signature cryptographique.

Un sous-système peut être isolé après l’échec d’une reprise :

```js
gameDoctor.registerSubsystem('race-ai', () => ai.health(), {
  intervalMs: 3000,
  severity: 'high',
  recover: () => ai.restartWorkers(),
  verify: () => ai.health() === true,
  risk: 'low',
  quarantine: () => ai.disableAdvancedMode()
});
```

## Exports CI

```js
gameDoctor.downloadRuntimeSarif();
gameDoctor.downloadJUnitReport();
gameDoctor.downloadIncidentNDJSON();
```

- SARIF représente chaque incident avec son diagnostic, sa gravité, son empreinte et son état de baseline ;
- JUnit représente un bug non résolu comme un test en échec ;
- NDJSON fournit un événement par ligne pour ingestion dans un pipeline.

## Intégration Electron durcie

Dans le processus principal :

```js
const electron = require('electron');
const { installGameDoctorMain } = require('./charlie-game-doctor/electron/game-doctor-main.cjs');

const integration = installGameDoctorMain(electron, {
  maxReportBytes: 10 * 1024 * 1024,
  maxReports: 100,
  maxUnresolvedIssues: 200,
  maxIpcWritesPerMinute: 120,
  allowedProtocols: ['file:', 'app:'],
  requireSenderUrl: true
});

// integration.dispose() lors du rechargement du processus principal.
```

Si le jeu possède déjà un preload, fusionne les méthodes de `electron/game-doctor-preload.cjs` dans celui-ci. Conserve `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true` et une navigation limitée aux protocoles du jeu.

Les rapports sont écrits avec permission privée, `fsync`, remplacement atomique et rétention. Les bugs non résolus sont conservés par paire `.json`/`.md`. Les émetteurs distants, payloads trop gros, extensions dangereuses et rafales IPC sont refusés.

## Analyse statique avant build

```bash
node charlie-game-doctor/bin/analyze.mjs . \
  --output game-doctor-static-report.json \
  --sarif game-doctor-static-report.sarif \
  --junit game-doctor-static-report.xml
```

Mode strict et baseline :

```bash
node charlie-game-doctor/bin/analyze.mjs . \
  --baseline game-doctor-baseline.json \
  --strict
```

Sous Windows, `ANALYSER_LE_JEU.bat` analyse le dossier parent. L’analyseur contrôle la syntaxe JS/JSON, secrets codés en dur, exécution dynamique, shell interpolé, HTML risqué, HTTP, assets absents ou de mauvaise casse, boucles infinies probables, collisions de casse, gros fichiers, ainsi que `nodeIntegration`, `contextIsolation`, `webSecurity` et `postMessage('*')`. Les sorties et la baseline sont exclues de leur propre analyse.

## API principale

| Appel | Rôle |
| --- | --- |
| `create(options)` | Crée le docteur |
| `start()` / `stop()` | Installe ou retire les capteurs |
| `capture()` | Ajoute un incident manuel |
| `watchValue()` / `addInvariant()` | Ajoute des contrôles métier |
| `loadingStart/End/Fail()` | Instrumente un chargement |
| `registerRecovery()` | Déclare une réparation et ses preuves |
| `getRecoveryPlan()` / `getRecoveryHealth()` | Explique l’état des réparations |
| `getLearnedGuidance()` / `recordResolutionFeedback()` | Consulte ou enrichit la mémoire |
| `exportLearningProfile()` / `importLearningProfile()` | Transporte une mémoire validée entre sessions |
| `recordSyntheticTrainingBatch()` | Agrège un lot contrôlé avec plafond de preuve |
| `getSyntheticTrainingSummary()` | Expose les épisodes bruts et échantillons effectifs |
| `getServiceLevelSummary()` | Calcule les temps et taux de récupération |
| `evaluateReleaseGate()` | Autorise ou bloque un build |
| `runChaosCampaign()` | Exécute des injections contrôlées |
| `registerSubsystem()` | Surveille et peut isoler un composant |
| `buildReproductionBundle()` | Produit un scénario ciblé |
| `compareWithReport()` | Compare deux builds |
| `buildRuntimeSarif()` / `buildJUnitReport()` | Produit des artefacts CI |
| `getUnresolvedIssues()` | Retourne la boîte spéciale |

Les définitions complètes se trouvent dans `types/index.d.ts`.

## Validation incluse

```bash
npm test
npm run benchmark:20
npm run benchmark:250
npm run train:adaptive
npm run train:million
npm run benchmark:stress
npm run benchmark:chaos
npm run verify
```

- 63 tests automatisés couvrent le moteur, les transactions, le rollback obligatoirement vérifié, l’annulation à l’arrêt, l’apprentissage synthétique verrouillé, les profils transportables, les SLO, le chaos, Electron, l’analyseur et les formats CI ;
- le banc de 20 bugs vérifie détection, diagnostic et réparation, plus 5 bugs non réparables routés ;
- le banc de 250 bugs injecte 25 types de panne dans 10 contextes chacun, dans une seule session, puis vérifie indépendamment chaque état réparé et le comportement de la file ;
- le curriculum adaptatif entraîne 1 000 incidents mêlant réussites, échecs, rechutes, faux positifs, risques élevés et inconnues, puis évalue la politique sur 250 cas inédits ;
- le curriculum V4.2 traite 1 000 000 de bugs synthétiques réparables, puis 100 000 cas streaming inédits et 250 cas via le moteur complet ;
- le stress V4 exécute 6 631 opérations dans 5 scénarios, dont 250 réparations et une tempête concurrente ;
- le chaos V4 exécute 40 scénarios déterministes : 32 réparations vérifiées et 8 fiches non réparables.

Les rapports mesurés sont dans `benchmarks/`, notamment `MILLION_BUGS_TRAINING_V4_2.md`, `million-training-results.json`, `BENCHMARK_250_BUGS.md` et `ADAPTIVE_TRAINING_V4_1.md`. Les temps dépendent du PC et ne constituent pas une garantie universelle.

## Conseiller IA optionnel

Le moteur fonctionne hors ligne. Un conseiller externe peut analyser un rapport plus profondément :

```js
const doctor = CharlieGameDoctor.create({
  advisor: ({ incident, report }) => secureBackend.analyze({ incident, report })
});

const proposal = await doctor.askAdvisor(incidentId);
```

Ne mets jamais de clé API dans le renderer. Un conseiller doit proposer un diff et des tests ; il ne doit pas appliquer silencieusement du code dans une version distribuée.

## Limites honnêtes

- Une réparation automatique exige une procédure ciblée, réversible et testée exposée par le jeu.
- La V4.2 ne réécrit pas silencieusement le code source et ne peut pas prouver l’absence de tous les bugs.
- L’apprentissage choisit quand autoriser ou bloquer une procédure existante ; il n’invente pas encore un correctif source pour une panne inconnue.
- Une reprise peut restaurer la partie sans supprimer la cause dans le code ; les preuves restent donc conservées.
- L’apprentissage reflète les incidents observés sur cet appareil, pas tous les joueurs ni tous les chemins.
- Les bugs inconnus, risqués, non vérifiables ou hors budget arrivent dans **À corriger** avec un plan exploitable.
