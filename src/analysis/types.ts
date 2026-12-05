export type ArchitecturalLayer =
  | 'entry'
  | 'orchestration'
  | 'domain'
  | 'utility'
  | 'orphan';

export type SupportedLanguage =
  | 'TypeScript'
  | 'JavaScript'
  | 'Python'
  | 'CSS'
  | 'JSON'
  | 'Markdown'
  | 'HTML'
  | 'YAML'
  | 'Config'
  | 'Other';

export type AnalysisCapability = 'full-ast' | 'structural-python' | 'inventory-only';

export type FindingConfidence = 'POSSIBLY UNUSED' | 'REVIEW REQUIRED' | 'HIGH' | 'MEDIUM' | 'LOW';
export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low';

export type VisualizationMode =
  | 'architecture'
  | 'dependency'
  | 'complexity'
  | 'security'
  | 'dead-code'
  | 'change-impact';

export type ColorByMode = 'metric' | 'language';

export interface RawSourceFile {
  path: string;
  content: string;
  sizeBytes?: number;
}

export interface FunctionSymbol {
  name: string;
  line: number;
  endLine: number;
  loc: number;
  params: number;
  complexity: number;
  maxNesting: number;
  exported: boolean;
  calls: string[];
  complexityLines: number[];
}

export interface ClassSymbol {
  name: string;
  line: number;
  endLine: number;
  loc: number;
  methodCount: number;
  exported: boolean;
  decorators: string[];
}

export interface ImportBinding {
  specifier: string;
  resolvedPath: string | null;
  names: string[];
  line: number;
  isDynamic: boolean;
}

export interface DeadCodeFinding {
  id: string;
  kind:
    | 'unused-import'
    | 'unused-function'
    | 'unused-class'
    | 'unused-variable'
    | 'unreachable-code'
    | 'unreferenced-module'
    | 'unused-export';
  label: 'POSSIBLY UNUSED' | 'REVIEW REQUIRED';
  filePath: string;
  line: number;
  symbol: string;
  reason: string;
  limitation: string;
  suggestedAction: string;
  confidence: 'medium' | 'low';
}

export interface SecurityFinding {
  id: string;
  ruleId: string;
  severity: SecuritySeverity;
  category:
    | 'hardcoded-secret'
    | 'dangerous-sink'
    | 'insecure-deserialization'
    | 'sql-injection'
    | 'weak-crypto'
    | 'unsafe-config'
    | 'vulnerable-dependency';
  filePath: string;
  line: number;
  evidence: string;
  explanation: string;
  remediation: string;
}

export interface DuplicateBlock {
  id: string;
  kind: 'exact-block' | 'similar-function';
  fileA: string;
  lineA: number;
  endLineA: number;
  fileB: string;
  lineB: number;
  endLineB: number;
  symbolA?: string;
  symbolB?: string;
  similarity: number;
  lineCount: number;
  snippetA: string;
  snippetB: string;
  methodology: string;
}

export interface ComplexityHotspot {
  filePath: string;
  language: SupportedLanguage;
  complexity: number;
  loc: number;
  maxNesting: number;
  maxFunctionLength: number;
  maxParams: number;
  importCount: number;
  dependencyCount: number;
  largeFunctions: FunctionSymbol[];
  contributingLines: number[];
}

export interface ModuleNode {
  id: string;
  name: string;
  dir: string;
  ext: string;
  language: SupportedLanguage;
  analysisCapability: AnalysisCapability;
  sizeBytes: number;
  layer: ArchitecturalLayer;
  loc: number;
  complexity: number;
  maxNesting: number;
  imports: string[];
  importedBy: string[];
  importBindings: ImportBinding[];
  unresolvedImports: string[];
  exports: string[];
  deadExports: string[];
  functions: FunctionSymbol[];
  classes: ClassSymbol[];
  dependencyDepth: number;
  afferentCoupling: number;
  efferentCoupling: number;
  instability: number;
  isEntry: boolean;
  isDead: boolean;
  inCycle: boolean;
  cycleIds: number[];
  deadFindingCount: number;
  securityFindingCount: number;
  maxSecuritySeverity: SecuritySeverity | null;
  isHub: boolean;
  content: string;
  position3D: [number, number, number];
  scatterVector: [number, number, number];
  visualSize: number;
}

export interface DependencyEdge {
  id: string;
  source: string;
  target: string;
  isCycle: boolean;
  weight: number;
  importedSymbols: string[];
}

export interface CycleGroup {
  id: string | number;
  nodes: string[];
  edges: string[];
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  children?: FileTreeNode[];
  module?: ModuleNode;
}

export interface LanguageStat {
  language: SupportedLanguage;
  fileCount: number;
  loc: number;
  percentage: number;
  capability: AnalysisCapability;
}

export interface FrameworkSignal {
  name: string;
  evidenceFile: string;
  category: 'runtime' | 'framework' | 'bundler' | 'testing' | 'config';
}

export interface FolderWeight {
  dir: string;
  fileCount: number;
  totalLoc: number;
  totalBytes: number;
}

export interface IntelligenceScoreBreakdown {
  overall: number;
  architectureScore: number;
  maintainabilityScore: number;
  deadCodeScore: number;
  securityScore: number;
  duplicationScore: number;
  rules: Array<{
    dimension: string;
    score: number;
    weight: string;
    explanation: string;
  }>;
  unavailableMetrics: string[];
}

export interface GitCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  filesTouched?: string[];
}

export interface GitContributorStat {
  author: string;
  commits: number;
}

export interface GitFileChurn {
  path: string;
  changes: number;
}

export interface GitEvolutionData {
  available: boolean;
  source: 'github-api' | 'unavailable';
  reason?: string;
  repoSlug?: string;
  defaultBranch?: string;
  commits: GitCommitSummary[];
  contributors: GitContributorStat[];
  hotFiles: GitFileChurn[];
  timelineBuckets: Array<{ label: string; commits: number }>;
}

export interface ImpactChain {
  target: string;
  depth: number;
  path: string[];
}

export interface ImpactSimulation {
  sourceFile: string;
  directDependents: string[];
  indirectDependents: string[];
  allAffected: string[];
  maxDepth: number;
  chains: ImpactChain[];
  testingChecklist: string[];
  disclaimer: string;
}

export interface SnapshotComparison {
  baselineLabel: string;
  currentLabel: string;
  addedFiles: string[];
  removedFiles: string[];
  modifiedFiles: Array<{
    path: string;
    locDelta: number;
    complexityDelta: number;
  }>;
  addedDependencies: Array<{ source: string; target: string }>;
  removedDependencies: Array<{ source: string; target: string }>;
  newCycles: CycleGroup[];
  resolvedCycles: CycleGroup[];
  newDeadFindings: DeadCodeFinding[];
  resolvedDeadFindings: DeadCodeFinding[];
  newSecurityFindings: SecurityFinding[];
  resolvedSecurityFindings: SecurityFinding[];
  scoreDelta: number;
  avgComplexityDelta: number;
}

export interface RepoStats {
  totalFiles: number;
  analyzedFiles: number;
  skippedFiles: number;
  totalBytes: number;
  totalLoc: number;
  totalEdges: number;
  totalFunctions: number;
  totalClasses: number;
  deadModuleCount: number;
  deadExportCount: number;
  deadFindingCount: number;
  securityFindingCount: number;
  duplicateBlockCount: number;
  estimatedDuplicationPct: number;
  cycleCount: number;
  avgComplexity: number;
  maxDependencyDepth: number;
  maxFanOut: { id: string; count: number } | null;
  maxFanIn: { id: string; count: number } | null;
  healthScore: number;
}

export interface IngestionNotice {
  partial: boolean;
  skippedCount: number;
  reasons: string[];
}

export interface RepoAnalysis {
  id: string;
  repoName: string;
  sourceKind: 'sample' | 'folder' | 'files' | 'zip' | 'github';
  sourceRef?: string;
  analyzedAt: string;
  nodes: ModuleNode[];
  edges: DependencyEdge[];
  cycles: CycleGroup[];
  languages: LanguageStat[];
  frameworks: FrameworkSignal[];
  largeFolders: FolderWeight[];
  deadCodeFindings: DeadCodeFinding[];
  securityFindings: SecurityFinding[];
  duplicateBlocks: DuplicateBlock[];
  complexityHotspots: ComplexityHotspot[];
  scoreBreakdown: IntelligenceScoreBreakdown;
  gitEvolution: GitEvolutionData;
  ingestionNotice: IngestionNotice;
  stats: RepoStats;
  fileTree: FileTreeNode;
}

export interface AnalysisProgress {
  stage: string;
  percent: number;
  detail?: string;
}

export interface StoredSnapshotSummary {
  id: string;
  repoName: string;
  sourceKind: RepoAnalysis['sourceKind'];
  analyzedAt: string;
  totalFiles: number;
  healthScore: number;
}
