export as namespace CharlieGameDoctor;

export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';
export type RecoveryRisk = 'low' | 'medium' | 'high';
export type IncidentStatus = 'detected' | 'observed' | 'auto_fixing' | 'resolved' | 'unresolved';
export type VerificationResult = boolean | { success?: boolean; ok?: boolean; [key: string]: unknown };

export interface Diagnosis {
  code: string;
  title: string;
  severity: Severity;
  confidence: number;
  likelyCauses: string[];
  recommendedFixes: string[];
}

export interface LearnedRecovery {
  available: boolean;
  key?: string;
  recoveryCode?: string;
  samples: number;
  attempts?: number;
  successes?: number;
  failures?: number;
  regressions?: number;
  rollbacks?: number;
  feedbackWorked?: number;
  feedbackFailed?: number;
  confidence: number | null;
  averageDurationMs?: number;
  lastOutcome?: string | null;
  lastSeenAt?: string | null;
  lastFeedback?: ResolutionFeedback | null;
}

export interface RecoveryRecord {
  code: string;
  incidentId: string;
  at: string;
  success: boolean;
  verified?: boolean | null;
  rolledBack?: boolean;
  rollback?: {
    attempted: boolean;
    applied: boolean;
    verified: boolean | null;
    success: boolean;
    reason: string;
    evidence?: unknown;
    verificationEvidence?: unknown;
    error: string | null;
  } | null;
  regressionDetected?: boolean;
  confidence?: number;
  skipped?: boolean;
  skipReason?: string;
  error?: string;
  durationMs?: number;
  queueWaitMs?: number;
  learned?: LearnedRecovery | null;
  verificationChecks?: Array<{
    check: number;
    at: string;
    elapsedMs: number;
    passed: boolean;
    evidence?: unknown;
  }>;
}

export interface ResolutionFeedback {
  worked: boolean;
  recoveryCode?: string | null;
  rootCause?: string | null;
  notes?: string | null;
  tags?: string[];
  recordedAt?: string;
}

export interface Incident {
  id: string;
  sessionId: string;
  fingerprint: string;
  category: string;
  severity: Severity;
  message: string;
  stack?: string;
  source?: string | null;
  occurredAt: string;
  lastSeenAt: string;
  count: number;
  status: IncidentStatus;
  diagnosis: Diagnosis;
  evidence?: unknown;
  state?: unknown;
  recoveryCode?: string | null;
  recovery?: RecoveryRecord;
  resolution?: {
    mode: 'automatic' | 'manual' | string;
    recoveryCode: string;
    detail: string;
    confidence?: number | null;
    verificationChecks?: number;
    stabilityWindowMs?: number;
    timeToResolutionMs?: number | null;
    resolvedAt: string;
  } | null;
  issue?: UnresolvedIssue | null;
  regressionCount?: number;
  feedback?: ResolutionFeedback;
  priorityScore?: number;
}

export interface UnresolvedIssue {
  schema: 'charlie-game-doctor-issue/v4' | string;
  issueId: string;
  incidentId: string;
  fingerprint: string;
  createdAt?: string;
  lastSeenAt?: string;
  occurrences?: number;
  regressions?: number;
  status: 'to_fix';
  bug: { title: string; message: string; category: string; severity: Severity };
  whatItMeans: { explanation: string; likelyCauses: string[]; confidence: number };
  howToFix: string[];
  location?: { source?: string | null; stack?: string };
  evidence?: unknown;
  state?: unknown;
  rootCause?: unknown;
  reproduction?: unknown;
  quarantine?: unknown;
  delivery?: {
    localInbox: boolean;
    electronFile: boolean;
    callback: boolean;
    path?: string | null;
    electronError?: string;
    callbackError?: string;
  };
  automaticRecovery?: {
    available: boolean;
    attempted: boolean;
    plan: RecoveryPlan;
    learnedGuidance: LearnedGuidance;
    result: RecoveryRecord | null;
  };
}

export interface MonitoringMetrics {
  samples: number;
  lastMs: number;
  averageMs: number;
  maximumMs: number;
  overBudget: number;
  skippedTicks: number;
  budgetMs: number;
}

export interface RecoveryQueueMetrics {
  active: number;
  queued: number;
  peakActive: number;
  peakQueued: number;
  rateLimited: number;
  queueTimeouts: number;
  totalWaitMs: number;
}

export interface RecoveryKnowledgeSummary {
  enabled: boolean;
  entries: number;
  trustedEntries: number;
  unstableEntries: number;
  writes: number;
  storageDisabled: boolean;
  recoveries: LearnedRecovery[];
}

export interface LearningProfileEntry {
  diagnosisCode: string;
  category: string;
  recoveryCode: string;
  attempts: number;
  successes: number;
  failures: number;
  regressions: number;
  rollbacks: number;
  feedbackWorked: number;
  feedbackFailed: number;
  totalDurationMs: number;
  averageDurationMs: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastOutcome: string | null;
  lastFeedback: ResolutionFeedback | null;
}

export interface LearningProfile {
  schema: 'charlie-game-doctor-learning-profile/v4.1';
  profileVersion: 1;
  generatedAt: string;
  doctorVersion: string;
  game: { name: string; build: string };
  policy: {
    minimumLearningSamples: number;
    minimumLearnedRecoveryRate: number;
    positiveEvidenceRequiresExplicitTrust: true;
  };
  metadata: Record<string, unknown>;
  entries: LearningProfileEntry[];
  integrity: {
    algorithm: 'fnv1a32-integrity-only';
    checksum: string;
    securityBoundary: false;
  };
}

export interface LearningProfileImportResult {
  accepted: number;
  rejected: number;
  entries: number;
  mode: 'merge' | 'replace';
  trustPositiveEvidence: boolean;
  checksum: string;
  profileDoctorVersion: string | null;
  profileGame: string | null;
}

export interface SyntheticTrainingBatch {
  diagnosisCode: string;
  category: string;
  recoveryCode: string;
  provenance: 'controlled-simulation';
  verified: true;
  attempts: number;
  successes: number;
  failures: number;
  regressions?: number;
  rollbacks?: number;
  totalDurationMs?: number;
}

export interface SyntheticTrainingSummary {
  enabled: boolean;
  episodes: number;
  batches: number;
  effectiveSamples: number;
  successes: number;
  failures: number;
  regressions: number;
  rollbacks: number;
  episodeBudget: number;
  evidenceCapPerBatch: number;
}

export interface SyntheticTrainingBatchResult {
  accepted: true;
  rawEpisodes: number;
  effectiveSamples: number;
  evidenceCapped: boolean;
  recoveryCode: string;
  learned: LearnedRecovery | null;
  training: SyntheticTrainingSummary;
}

export interface ServiceLevelSummary {
  status: 'met' | 'missed' | 'no-data';
  passed: boolean;
  targetAutoRecoveryMs: number;
  minimumAutoRecoveryRate: number;
  routedIncidents: number;
  automaticallyResolved: number;
  unresolved: number;
  autoRecoveryRate: number | null;
  averageAutoRecoveryMs: number | null;
  medianAutoRecoveryMs: number | null;
  p95AutoRecoveryMs: number | null;
  withinTarget: number;
  withinTargetRate: number | null;
  blockers: string[];
}

export interface ReliabilitySummary {
  score: number;
  status: 'healthy' | 'degraded' | 'critical';
  unresolved: number;
  openCircuits: number;
  regressions: number;
  recoverySuccessRate: number | null;
  monitoringOverhead: MonitoringMetrics;
  serviceLevels: ServiceLevelSummary;
  knowledge: RecoveryKnowledgeSummary;
  recoveryQueue: RecoveryQueueMetrics;
  persistence: {
    enabled: boolean;
    disabledAfterError: boolean;
    writes: number;
    pending: boolean;
  };
  recommendations: string[];
}

export interface ReleaseGateOptions {
  minimumScore?: number;
  maxCritical?: number;
  maxHigh?: number;
  maxRegressions?: number;
  maxUnstableRecoveries?: number;
  targetAutoRecoveryMs?: number;
  minimumAutoRecoveryRate?: number;
}

export interface ReleaseGateResult {
  passed: boolean;
  evaluatedAt: string;
  minimumScore: number;
  reliabilityScore: number;
  unresolvedCritical: number;
  unresolvedHigh: number;
  regressions: number;
  unstableRecoveries: number;
  serviceLevels: ServiceLevelSummary;
  blockers: string[];
}

export interface ReportComparison {
  schema: 'charlie-game-doctor-comparison/v4' | string;
  generatedAt: string;
  previousBuild: string | null;
  currentBuild: string | null;
  summary: {
    newIncidents: number;
    regressions: number;
    resolved: number;
    reliabilityScoreDelta: number | null;
  };
  newIncidents: Incident[];
  regressions: Array<Record<string, unknown>>;
  resolved: Array<Record<string, unknown>>;
}

export interface VerificationContext {
  check: number;
  checks: number;
  elapsedMs: number;
  signal: AbortSignal | null;
}

export interface RecoveryContext {
  snapshot: unknown;
  safeMode: unknown;
  signal: AbortSignal | null;
}

export interface RecoveryOptions {
  automatic?: boolean;
  risk?: RecoveryRisk;
  description?: string;
  precondition?: (incident: Incident, context: { safeMode: unknown }) => unknown | Promise<unknown>;
  verify?: (incident: Incident, result: unknown, context: VerificationContext) => VerificationResult | Promise<VerificationResult>;
  transactional?: boolean;
  snapshot?: (incident: Incident) => unknown | Promise<unknown>;
  rollback?: (snapshot: unknown, context: { incident: Incident; reason: string }) => unknown | Promise<unknown>;
  verifyRollback?: (snapshot: unknown, incident: Incident, context: { reason: string; rollbackResult: unknown }) => VerificationResult | Promise<VerificationResult>;
  timeoutMs?: number;
  stabilityWindowMs?: number;
  stabilityChecks?: number;
  failureThreshold?: number;
  circuitOpenMs?: number;
  cooldownMs?: number;
  maxPerSession?: number;
  maxConcurrent?: number;
  queueTimeoutMs?: number;
}

export interface RecoveryPlan {
  available: boolean;
  code?: string;
  description?: string;
  automatic: boolean;
  risk?: RecoveryRisk;
  confidence?: number;
  effectiveConfidence?: number;
  learned?: LearnedRecovery;
  transactional?: boolean;
  hasPrecondition?: boolean;
  hasVerification?: boolean;
  hasRollbackVerification?: boolean;
  stabilityWindowMs?: number;
  stabilityChecks?: number;
  concurrency?: { active: number; queued: number; maxConcurrent: number; globalActive: number; globalLimit: number };
  attemptsRemaining?: number;
  blockedReason?: string | null;
}

export interface LearnedGuidance {
  available: boolean;
  reason?: string;
  recoveryCode?: string;
  policyBlocked?: boolean;
  minimumSamples?: number;
  minimumConfidence?: number;
  learned?: LearnedRecovery;
  recommendations: string[];
}

export interface ResolutionFeedbackResult {
  feedback: ResolutionFeedback;
  learned: LearnedRecovery | null;
  guidance: LearnedGuidance;
}

export interface ChaosScenarioContext {
  doctor: GameDoctor;
  random: () => number;
  seed: string | number;
  index: number;
}

export interface ChaosScenario {
  id?: string;
  inject: (context: ChaosScenarioContext) => unknown | Promise<unknown>;
  verify?: (context: ChaosScenarioContext & { incident: Incident | null; result: unknown }) => VerificationResult | Promise<VerificationResult>;
  cleanup?: (context: Omit<ChaosScenarioContext, 'random'> & { incident: Incident | null; result: unknown }) => unknown | Promise<unknown>;
  timeoutMs?: number;
  expectedStatus?: IncidentStatus;
  expectedDiagnosis?: string;
}

export interface ChaosCampaignReport {
  schema: 'charlie-game-doctor-chaos/v4';
  generatedAt: string;
  seed: string;
  game: { name: string; build: string };
  summary: { total: number; passed: number; failed: number; durationMs: number };
  results: Array<{
    id: string;
    passed: boolean;
    durationMs: number;
    incidentId: string | null;
    status: IncidentStatus | null;
    diagnosis: string | null;
    expectedStatus: IncidentStatus | null;
    expectedDiagnosis: string | null;
    verification: unknown;
    error: string | null;
  }>;
}

export interface GameDoctorOptions {
  gameName?: string;
  build?: string;
  storageKey?: string;
  persist?: boolean;
  persistDebounceMs?: number;
  maxIncidents?: number;
  maxInputEvents?: number;
  maxBreadcrumbs?: number;
  maxSnapshots?: number;
  maxRecoveryHistory?: number;
  maxKnowledgeEntries?: number;
  maxStateNodes?: number;
  overlay?: boolean;
  overlayShortcut?: boolean;
  autoStart?: boolean;
  inboxMinSeverity?: Severity;
  stateCheckMs?: number;
  snapshotIntervalMs?: number;
  maxMonitoringOverheadMs?: number;
  monitoringBackoffMs?: number;
  maxConcurrentRecoveries?: number;
  maxRecoveriesPerMinute?: number;
  recoveryQueueTimeoutMs?: number;
  recoveryStormSafeMode?: boolean;
  learningEnabled?: boolean;
  minimumLearningSamples?: number;
  minimumLearnedRecoveryRate?: number;
  allowSyntheticTraining?: boolean;
  maxSyntheticTrainingEpisodes?: number;
  maxSyntheticEvidencePerBatch?: number;
  sloAutoRecoveryTargetMs?: number;
  allowChaosTesting?: boolean;
  maxChaosScenarios?: number;
  correlationWindowMs?: number;
  regressionWindowMs?: number;
  crashLoopWindowMs?: number;
  crashLoopThreshold?: number;
  freezeMs?: number;
  lowFps?: number;
  lowFpsDurationMs?: number;
  memoryPressureRatio?: number;
  loadTimeoutMs?: number;
  minimumReleaseScore?: number;
  captureConsole?: boolean;
  captureFetch?: boolean;
  captureInputs?: boolean;
  getState?: (() => unknown) | null;
  getReplayState?: (() => unknown) | null;
  getSeed?: (() => unknown) | null;
  getCheckpoint?: (() => unknown) | null;
  restoreCheckpoint?: ((checkpoint: unknown, context?: unknown) => unknown | Promise<unknown>) | null;
  setQuality?: ((level: string, context?: unknown) => unknown | Promise<unknown>) | null;
  retryAsset?: ((incident: Incident, context?: unknown) => unknown | Promise<unknown>) | null;
  restoreWebGL?: ((incident: Incident, context?: unknown) => unknown | Promise<unknown>) | null;
  releaseUnusedResources?: ((incident: Incident, context?: unknown) => unknown | Promise<unknown>) | null;
  repairSave?: ((incident: Incident, context?: unknown) => unknown | Promise<unknown>) | null;
  enterSafeMode?: ((context: unknown) => unknown) | null;
  exitSafeMode?: ((context: unknown) => unknown) | null;
  onUnresolved?: ((issue: UnresolvedIssue, incident: Incident) => unknown | Promise<unknown>) | null;
  onResolved?: ((incident: Incident) => unknown | Promise<unknown>) | null;
  advisor?: ((request: { incident: Incident; report: unknown }) => unknown | Promise<unknown>) | null;
  metadata?: Record<string, unknown>;
  recoveryVerifiers?: Record<string, ((incident: Incident, result: unknown, context: VerificationContext) => unknown) | null>;
  recoveryStabilityMs?: Partial<Record<'lowFps' | 'invalidStateRollback' | 'assetRetry' | 'webglRestore' | 'memoryCleanup' | 'saveRepair', number>>;
  autoRecovery?: Partial<Record<'lowFpsQuality' | 'invalidStateRollback' | 'assetRetry' | 'webglRestore' | 'memoryCleanup' | 'saveRepair', boolean>>;
}

export class GameDoctor {
  constructor(options?: GameDoctorOptions);
  readonly config: GameDoctorOptions;
  readonly sessionId: string;
  readonly startedAt: string;
  started: boolean;
  safeMode: { active: boolean; reason?: string | null; enteredAt?: string | null };
  metrics: Record<string, unknown> & { recoveryQueue?: RecoveryQueueMetrics };
  start(): this;
  stop(): this;
  capture(category: string, message: string, options?: Record<string, unknown>): Incident | null;
  waitForIncident(incidentOrId: Incident | string): Promise<Incident | null>;
  registerRecovery(code: string, handler: (incident: Incident, context: RecoveryContext) => unknown | Promise<unknown>, options?: RecoveryOptions): () => boolean;
  runRecovery(incidentId: string): Promise<boolean>;
  getRecoveryPlan(incidentOrId: Incident | string): RecoveryPlan;
  getRecoveryHealth(): Array<Record<string, unknown> & { learned: LearnedRecovery }>;
  getLearnedGuidance(incidentOrId: Incident | string): LearnedGuidance;
  recordResolutionFeedback(incidentId: string, feedback: ResolutionFeedback): ResolutionFeedbackResult;
  recordSyntheticTrainingBatch(batch: SyntheticTrainingBatch, options?: {
    trustPositiveEvidence?: boolean;
  }): SyntheticTrainingBatchResult;
  getSyntheticTrainingSummary(): SyntheticTrainingSummary;
  exportLearningProfile(metadata?: Record<string, unknown>): LearningProfile;
  importLearningProfile(profile: LearningProfile, options?: {
    mode?: 'merge' | 'replace';
    trustPositiveEvidence?: boolean;
    allowGameMismatch?: boolean;
  }): LearningProfileImportResult;
  downloadLearningProfile(filename?: string, metadata?: Record<string, unknown>): unknown;
  clearKnowledge(): boolean;
  getServiceLevelSummary(options?: { targetAutoRecoveryMs?: number; minimumAutoRecoveryRate?: number }): ServiceLevelSummary;
  runChaosCampaign(scenarios: ChaosScenario[], options?: { seed?: string | number; confirm?: 'ALLOW_CHAOS_TESTING'; stopOnFailure?: boolean }): Promise<ChaosCampaignReport>;
  registerSubsystem(id: string, check: () => unknown | Promise<unknown>, options?: Record<string, unknown>): () => boolean;
  checkSubsystems(): Promise<PromiseSettledResult<unknown>[]>;
  watchValue(name: string, getter: () => unknown, options?: Record<string, unknown>): () => boolean;
  addInvariant(id: string, check: (state: unknown) => unknown, options?: Record<string, unknown>): () => boolean;
  breadcrumb(name: string, data?: unknown, level?: string): unknown;
  recordStateSnapshot(label?: string): unknown;
  checkpoint(label?: string): unknown;
  trackAsset<T>(name: string, loader: Promise<T> | (() => Promise<T>), metadata?: Record<string, unknown>): Promise<T>;
  loadingStart(name: string, details?: Record<string, unknown>): string;
  loadingEnd(name: string, details?: Record<string, unknown>): number | null;
  loadingFail(name: string, error: unknown, details?: Record<string, unknown>): Incident | null;
  assert(condition: unknown, code?: string, message?: string, evidence?: unknown): boolean;
  guard<T>(name: string, fn: () => T, context?: unknown): T;
  guardAsync<T>(name: string, fn: () => Promise<T> | T, context?: unknown): Promise<T>;
  checkMemory(): void;
  checkState(): void;
  checkWatchers(): void;
  checkInvariants(): void;
  getUnresolvedIssues(): UnresolvedIssue[];
  getResolvedIncidents(): Incident[];
  getPrioritizedIncidents(): Array<Incident & { priorityScore: number }>;
  getRootCauseCandidates(): Array<Record<string, unknown>>;
  getReliabilitySummary(): ReliabilitySummary;
  evaluateReleaseGate(options?: ReleaseGateOptions): ReleaseGateResult;
  compareWithReport(previousReport: unknown): ReportComparison;
  buildTriage(): unknown;
  buildUnresolvedReport(): unknown;
  buildRuntimeSarif(options?: { includeResolved?: boolean }): Record<string, unknown>;
  buildJUnitReport(): string;
  buildIncidentNDJSON(): string;
  buildReproductionBundle(incidentId: string): unknown;
  verifyReproductionBundle(bundle: unknown): { valid: boolean; expected: string | null; actual: string | null; algorithm?: string };
  exportReport(): unknown;
  downloadReport(filename?: string): unknown;
  downloadUnresolvedReport(filename?: string): unknown;
  downloadReproductionBundle(incidentId: string, filename?: string): unknown;
  downloadArtifact(filename: string, payload: unknown, mimeType?: string): unknown;
  downloadRuntimeSarif(filename?: string): unknown;
  downloadJUnitReport(filename?: string): unknown;
  downloadIncidentNDJSON(filename?: string): unknown;
  askAdvisor(incidentId: string): Promise<unknown>;
  enterSafeMode(reason?: string): boolean;
  exitSafeMode(): boolean;
  clear(): void;
  toggleOverlay(force?: boolean): void;
  onIncident(listener: (incident: Incident) => void): () => boolean;
  onIssue(listener: (issue: UnresolvedIssue, incident: Incident) => void): () => boolean;
}

export const VERSION: '4.2.0';
export function create(options?: GameDoctorOptions): GameDoctor;
export function diagnose(incident: Partial<Incident> & { category: string; message: string }): Diagnosis;
export function compareReports(previousReport: unknown, currentReport: unknown): ReportComparison;
export function safeClone<T>(value: T, options?: { maxDepth?: number; maxKeys?: number; redactSensitive?: boolean }): unknown;
