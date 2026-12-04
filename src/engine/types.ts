export type ArchitecturalLayer =
  | 'entry'
  | 'orchestration'
  | 'domain'
  | 'utility'
  | 'orphan';

export interface RawSourceFile {
  path: string;
  content: string;
}

export interface ModuleNode {
  id: string;
  name: string;
  dir: string;
  ext: string;
  layer: ArchitecturalLayer;
  loc: number;
  complexity: number;
  imports: string[];
  importedBy: string[];
  unresolvedImports: string[];
  exports: string[];
  deadExports: string[];
  isEntry: boolean;
  isDead: boolean;
  inCycle: boolean;
  cycleIds: number[];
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
}

export interface CycleGroup {
  id: number;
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

export interface RepoStats {
  totalFiles: number;
  totalLoc: number;
  totalEdges: number;
  deadModuleCount: number;
  deadExportCount: number;
  cycleCount: number;
  avgComplexity: number;
  maxFanOut: { id: string; count: number } | null;
  healthScore: number;
}

export interface RepoAnalysis {
  repoName: string;
  analyzedAt: string;
  nodes: ModuleNode[];
  edges: DependencyEdge[];
  cycles: CycleGroup[];
  stats: RepoStats;
  fileTree: FileTreeNode;
}
