import type {
  ArchitecturalLayer,
  DependencyEdge,
  FileTreeNode,
  GitEvolutionData,
  ImportBinding,
  IngestionNotice,
  ModuleNode,
  RawSourceFile,
  RepoAnalysis,
} from './types';
import {
  computeFolderWeights,
  computeLanguageDistribution,
  detectFrameworks,
  detectLanguage,
} from './parsers/inventoryParser';
import { parseJsTsModule, type ParsedModuleResult } from './parsers/jsTsParser';
import { parsePythonModule } from './parsers/pythonParser';
import {
  computeCouplingMetrics,
  computeDependencyDepths,
  findCyclesTarjan,
  isLikelyEntrypoint,
  resolveModuleSpecifier,
} from './dependency-engine/graphEngine';
import { detectDeadCodeFindings } from './dead-code-engine/deadCodeEngine';
import { buildComplexityHotspots } from './complexity-engine/complexityEngine';
import { detectDuplicates } from './duplicate-engine/duplicateEngine';
import { scanSecurityFindings } from './security-engine/securityEngine';
import { computeIntelligenceScore } from './scoring-engine/scoringEngine';

function normalizePath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
}

const PRESERVED_TOP_DIRS = new Set(['src', 'app', 'lib', 'packages', 'test', 'tests', 'docs']);

function stripCommonRoot(files: RawSourceFile[]): { repoName: string; files: RawSourceFile[] } {
  if (files.length === 0) return { repoName: 'empty-repo', files: [] };
  const normalized = files.map((f) => ({ ...f, path: normalizePath(f.path) }));
  const firstParts = normalized[0].path.split('/');
  if (firstParts.length > 1) {
    const candidateRoot = firstParts[0];
    if (!PRESERVED_TOP_DIRS.has(candidateRoot.toLowerCase())) {
      const allShareRoot = normalized.every((f) => f.path.startsWith(candidateRoot + '/'));
      if (allShareRoot) {
        return {
          repoName: candidateRoot,
          files: normalized.map((f) => ({
            ...f,
            path: f.path.slice(candidateRoot.length + 1),
          })),
        };
      }
    }
  }
  return { repoName: 'uploaded-repository', files: normalized };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function assignLayer(node: {
  isEntry: boolean;
  isDead: boolean;
  imports: string[];
  importedBy: string[];
}): ArchitecturalLayer {
  if (node.isDead) return 'orphan';
  if (node.isEntry) return 'entry';
  if (node.imports.length >= 3 && node.importedBy.length <= 2) return 'orchestration';
  if (node.importedBy.length >= 3 && node.imports.length <= 2) return 'utility';
  if (node.imports.length === 0) return 'utility';
  return 'domain';
}

function buildFileTree(nodes: ModuleNode[], repoName: string): FileTreeNode {
  const root: FileTreeNode = { name: repoName, path: '', type: 'dir', children: [] };
  for (const mod of nodes) {
    const parts = mod.id.split('/');
    let cur = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const curPath = parts.slice(0, i + 1).join('/');
      if (!cur.children) cur.children = [];
      let child = cur.children.find((c) => c.name === part);
      if (!child) {
        child = isFile
          ? { name: part, path: curPath, type: 'file', module: mod }
          : { name: part, path: curPath, type: 'dir', children: [] };
        cur.children.push(child);
      }
      cur = child;
    }
  }

  const sortTree = (n: FileTreeNode) => {
    if (!n.children) return;
    n.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    n.children.forEach(sortTree);
  };
  sortTree(root);
  return root;
}

export interface AnalyzePipelineOptions {
  repoName?: string;
  sourceKind?: RepoAnalysis['sourceKind'];
  sourceRef?: string;
  gitEvolution?: GitEvolutionData;
  ingestionNotice?: IngestionNotice;
  onProgress?: (stage: string, percent: number, detail?: string) => void;
  isCancelled?: () => boolean;
}

export function analyzeRepositoryFull(
  rawFiles: RawSourceFile[],
  options: AnalyzePipelineOptions = {},
): RepoAnalysis {
  const progress = options.onProgress;
  const checkCancel = () => {
    if (options.isCancelled?.()) {
      throw new DOMException('Analysis cancelled', 'AbortError');
    }
  };

  progress?.('Normalizing repository files', 42);
  const stripped = stripCommonRoot(rawFiles);
  const repoName = options.repoName || stripped.repoName;
  const files = stripped.files;
  const knownPaths = new Set(files.map((f) => f.path));

  const parsedMap = new Map<string, ParsedModuleResult>();
  const langMetaMap = new Map<string, ReturnType<typeof detectLanguage>>();
  const adj = new Map<string, string[]>();
  const reverseAdj = new Map<string, Set<string>>();
  const importedNamesByTarget = new Map<string, Set<string>>();
  const edgeSymbolsMap = new Map<string, Set<string>>();
  const importBindingsMap = new Map<string, ImportBinding[]>();
  const unresolvedMap = new Map<string, string[]>();

  let parseFallbacks = 0;

  progress?.('Parsing TypeScript, JavaScript, and Python ASTs', 48);
  for (let i = 0; i < files.length; i++) {
    checkCancel();
    const f = files[i];
    const meta = detectLanguage(f.path);
    langMetaMap.set(f.path, meta);
    adj.set(f.path, []);
    reverseAdj.set(f.path, new Set());
    importedNamesByTarget.set(f.path, new Set());

    if (meta.language === 'TypeScript' || meta.language === 'JavaScript') {
      const res = parseJsTsModule(f.content, meta.ext);
      if (res.parseFallback) parseFallbacks++;
      parsedMap.set(f.path, res);
    } else if (meta.language === 'Python') {
      parsedMap.set(f.path, parsePythonModule(f.content));
    }

    if (i % 25 === 0) {
      progress?.(
        'Parsing ASTs',
        48 + Math.round((i / Math.max(1, files.length)) * 18),
        f.path,
      );
    }
  }

  checkCancel();
  progress?.('Resolving module dependency graph', 68);

  for (const f of files) {
    const parsed = parsedMap.get(f.path);
    const targets = new Set<string>();
    const unresolved: string[] = [];
    const bindings: ImportBinding[] = [];

    if (parsed) {
      for (const imp of parsed.imports) {
        const resolved = resolveModuleSpecifier(f.path, imp.specifier, knownPaths);
        const names = imp.importedNames.map((n) => n.imported);
        bindings.push({
          specifier: imp.specifier,
          resolvedPath: resolved,
          names,
          line: imp.line,
          isDynamic: imp.isDynamic,
        });

        if (resolved && resolved !== f.path) {
          targets.add(resolved);
          reverseAdj.get(resolved)!.add(f.path);
          const nameSet = importedNamesByTarget.get(resolved)!;
          names.forEach((n) => nameSet.add(n));

          const eKey = `${f.path}->${resolved}`;
          if (!edgeSymbolsMap.has(eKey)) edgeSymbolsMap.set(eKey, new Set());
          names.forEach((n) => edgeSymbolsMap.get(eKey)!.add(n));
        } else if (!imp.specifier.startsWith('.') && !imp.specifier.startsWith('@/')) {
          if (!unresolved.includes(imp.specifier)) unresolved.push(imp.specifier);
        }
      }
    }

    adj.set(f.path, Array.from(targets));
    importBindingsMap.set(f.path, bindings);
    unresolvedMap.set(f.path, unresolved);
  }

  const nodeIds = files.map((f) => f.path);
  const { cycles, cycleNodeSet, cycleEdgeSet } = findCyclesTarjan(nodeIds, adj);
  const depthMap = computeDependencyDepths(nodeIds, adj);

  // Entrypoint detection & reachability
  const entryIds = new Set<string>();
  for (const f of files) {
    const meta = langMetaMap.get(f.path)!;
    if (meta.capability !== 'inventory-only' && isLikelyEntrypoint(f.path, f.content)) {
      entryIds.add(f.path);
    }
  }
  if (entryIds.size === 0) {
    for (const id of nodeIds) {
      const meta = langMetaMap.get(id)!;
      if (meta.capability === 'inventory-only') continue;
      if (reverseAdj.get(id)!.size === 0 && adj.get(id)!.length > 0) {
        entryIds.add(id);
      }
    }
  }

  const reachable = new Set<string>();
  const queue = Array.from(entryIds);
  queue.forEach((id) => reachable.add(id));
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of adj.get(cur) || []) {
      if (!reachable.has(next)) {
        reachable.add(next);
        queue.push(next);
      }
    }
  }

  const nodes: ModuleNode[] = files.map((f) => {
    const id = f.path;
    const meta = langMetaMap.get(id)!;
    const parsed = parsedMap.get(id);
    const loc =
      parsed?.loc ??
      Math.max(1, f.content.split(/\r?\n/).filter((l) => l.trim().length > 0).length);
    const complexity = parsed?.complexity ?? 2;
    const imports = adj.get(id) || [];
    const importedBy = Array.from(reverseAdj.get(id) || []);
    const isEntry = entryIds.has(id);
    const isDead =
      meta.capability !== 'inventory-only' &&
      !isEntry &&
      ((entryIds.size > 0 && !reachable.has(id)) || (imports.length === 0 && importedBy.length === 0));

    const usedNames = importedNamesByTarget.get(id)!;
    const exportsList = parsed?.exports || [];
    const deadExports = usedNames.has('*')
      ? []
      : exportsList.filter((exp) => !usedNames.has(exp) && !isEntry);

    const cycleIds = cycles
      .filter((c) => c.nodes.includes(id))
      .map((c) => Number(c.id));
    const layer = assignLayer({ isEntry, isDead, imports, importedBy });
    const name = id.split('/').pop() || id;
    const dir = id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : '.';

    return {
      id,
      name,
      dir,
      ext: meta.ext,
      language: meta.language,
      analysisCapability: meta.capability,
      sizeBytes: f.sizeBytes ?? new TextEncoder().encode(f.content).byteLength,
      layer,
      loc,
      complexity,
      maxNesting: parsed?.maxNesting ?? 0,
      imports,
      importedBy,
      importBindings: importBindingsMap.get(id) || [],
      unresolvedImports: unresolvedMap.get(id) || [],
      exports: exportsList,
      deadExports,
      functions: parsed?.functions || [],
      classes: parsed?.classes || [],
      dependencyDepth: depthMap.get(id) || 0,
      afferentCoupling: importedBy.length,
      efferentCoupling: imports.length,
      instability: 0,
      isEntry,
      isDead,
      inCycle: cycleNodeSet.has(id),
      cycleIds,
      deadFindingCount: 0,
      securityFindingCount: 0,
      maxSecuritySeverity: null,
      isHub: false,
      content: f.content,
      position3D: [0, 0, 0],
      scatterVector: [0, 0, 0],
      visualSize:
        0.22 +
        Math.min(0.58, (complexity / 100) * 0.4 + Math.log10(loc + 5) * 0.08),
    };
  });

  computeCouplingMetrics(nodes);

  // Deterministic 3D coordinates (preserving original layered & golden-angle aesthetic)
  const layerY: Record<ArchitecturalLayer, number> = {
    entry: 3.1,
    orchestration: 1.4,
    domain: -0.2,
    utility: -2.0,
    orphan: -3.2,
  };
  const layerBuckets: Record<ArchitecturalLayer, ModuleNode[]> = {
    entry: [],
    orchestration: [],
    domain: [],
    utility: [],
    orphan: [],
  };
  nodes.forEach((n) => layerBuckets[n.layer].push(n));

  (Object.keys(layerBuckets) as ArchitecturalLayer[]).forEach((layer) => {
    const bucket = layerBuckets[layer];
    bucket.forEach((node, idx) => {
      const goldenAngle = idx * 2.39996323 + hashString(node.id) * 0.65;
      const baseRadius =
        layer === 'entry'
          ? 1.4 + idx * 0.85
          : layer === 'orphan'
            ? 4.4 + (idx % 3) * 0.9
            : 1.6 + Math.sqrt(idx + 0.5) * 1.45;
      const yJitter = (hashString(node.id + ':y') - 0.5) * 0.85;
      node.position3D = [
        Math.cos(goldenAngle) * baseRadius,
        layerY[layer] + yJitter,
        Math.sin(goldenAngle) * baseRadius,
      ];
    });
  });

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (let iter = 0; iter < 22; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.position3D[0] - a.position3D[0];
        const dy = (b.position3D[1] - a.position3D[1]) * 0.35;
        const dz = b.position3D[2] - a.position3D[2];
        const distSq = dx * dx + dy * dy + dz * dz + 0.01;
        if (distSq < 3.2) {
          const force = (0.14 / distSq) * 0.16;
          a.position3D[0] -= dx * force;
          a.position3D[2] -= dz * force;
          b.position3D[0] += dx * force;
          b.position3D[2] += dz * force;
        }
      }
      for (const targetId of a.imports) {
        const b = nodeById.get(targetId);
        if (!b) continue;
        a.position3D[0] += (b.position3D[0] - a.position3D[0]) * 0.035;
        a.position3D[2] += (b.position3D[2] - a.position3D[2]) * 0.035;
      }
    }
  }

  for (const node of nodes) {
    const [x, y, z] = node.position3D;
    const mag = Math.hypot(x, y, z) || 1;
    const intensity = node.inCycle ? 1.5 : node.isDead ? 2.4 : 1.1 + (node.complexity / 100) * 1.4;
    node.scatterVector = [
      (x / mag) * intensity + (hashString(node.id + ':sx') - 0.5) * 1.4,
      (y / mag) * (intensity * 0.7) + (node.isDead ? -1.4 : 0.4),
      (z / mag) * intensity + (hashString(node.id + ':sz') - 0.5) * 1.4,
    ];
  }

  const edges: DependencyEdge[] = [];
  for (const node of nodes) {
    for (const target of node.imports) {
      const id = `${node.id}->${target}`;
      edges.push({
        id,
        source: node.id,
        target,
        isCycle: cycleEdgeSet.has(id),
        weight: 1,
        importedSymbols: Array.from(edgeSymbolsMap.get(id) || []),
      });
    }
  }

  checkCancel();
  progress?.('Scanning dead code & unused bindings', 76);
  const deadCodeFindings = detectDeadCodeFindings(
    nodes.map((n) => ({
      node: n,
      parsed: parsedMap.get(n.id),
      usedExportsByOthers: importedNamesByTarget.get(n.id)!,
    })),
  );

  checkCancel();
  progress?.('Detecting duplicate blocks & similar functions', 84);
  const { blocks: duplicateBlocks, estimatedDuplicationPct } = detectDuplicates(nodes);

  checkCancel();
  progress?.('Running local static security observatory', 90);
  const securityFindings = scanSecurityFindings(nodes);

  // Attach per-node finding counts & max security severity
  const sevOrder = { critical: 4, high: 3, medium: 2, low: 1 };
  for (const f of deadCodeFindings) {
    const n = nodeById.get(f.filePath);
    if (n) n.deadFindingCount++;
  }
  for (const s of securityFindings) {
    const n = nodeById.get(s.filePath);
    if (n) {
      n.securityFindingCount++;
      if (!n.maxSecuritySeverity || sevOrder[s.severity] > sevOrder[n.maxSecuritySeverity]) {
        n.maxSecuritySeverity = s.severity;
      }
    }
  }

  progress?.('Computing complexity hotspots & intelligence score', 96);
  const complexityHotspots = buildComplexityHotspots(nodes);
  const languages = computeLanguageDistribution(nodes);
  const frameworks = detectFrameworks(files);
  const largeFolders = computeFolderWeights(nodes);

  const gitEvolution: GitEvolutionData = options.gitEvolution || {
    available: false,
    source: 'unavailable',
    reason:
      options.sourceKind === 'github'
        ? 'Commit history unavailable.'
        : 'Git commit history is unavailable for local folder/ZIP uploads (browser File APIs do not expose .git history). Analyze a public GitHub URL for commit timeline & churn.',
    commits: [],
    contributors: [],
    hotFiles: [],
    timelineBuckets: [],
  };

  const scoreBreakdown = computeIntelligenceScore({
    nodes,
    cycles,
    deadFindings: deadCodeFindings,
    securityFindings,
    estimatedDuplicationPct,
    gitHistoryAvailable: gitEvolution.available,
  });

  const codeNodes = nodes.filter((n) => n.analysisCapability !== 'inventory-only');
  const totalLoc = nodes.reduce((sum, n) => sum + n.loc, 0);
  const totalBytes = nodes.reduce((sum, n) => sum + n.sizeBytes, 0);
  const totalFunctions = nodes.reduce((sum, n) => sum + n.functions.length, 0);
  const totalClasses = nodes.reduce((sum, n) => sum + n.classes.length, 0);
  const deadModuleCount = nodes.filter((n) => n.isDead).length;
  const deadExportCount = nodes.reduce((sum, n) => sum + n.deadExports.length, 0);
  const avgComplexity = codeNodes.length
    ? Math.round(codeNodes.reduce((sum, n) => sum + n.complexity, 0) / codeNodes.length)
    : 0;
  const maxDependencyDepth = nodes.reduce((m, n) => Math.max(m, n.dependencyDepth), 0);

  let maxFanOut: { id: string; count: number } | null = null;
  let maxFanIn: { id: string; count: number } | null = null;
  for (const n of nodes) {
    if (!maxFanOut || n.imports.length > maxFanOut.count) {
      maxFanOut = { id: n.id, count: n.imports.length };
    }
    if (!maxFanIn || n.importedBy.length > maxFanIn.count) {
      maxFanIn = { id: n.id, count: n.importedBy.length };
    }
  }

  const baseNotice = options.ingestionNotice || { partial: false, skippedCount: 0, reasons: [] };
  const reasons = [...baseNotice.reasons];
  if (parseFallbacks > 0) {
    reasons.push(
      `${parseFallbacks} JS/TS file(s) fell back to regex structural parsing due to syntax errors or unsupported experimental syntax.`,
    );
  }

  const analysis: RepoAnalysis = {
    id: `${repoName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    repoName,
    sourceKind: options.sourceKind || 'folder',
    sourceRef: options.sourceRef,
    analyzedAt: new Date().toISOString(),
    nodes,
    edges,
    cycles,
    languages,
    frameworks,
    largeFolders,
    deadCodeFindings,
    securityFindings,
    duplicateBlocks,
    complexityHotspots,
    scoreBreakdown,
    gitEvolution,
    ingestionNotice: {
      partial: baseNotice.partial || parseFallbacks > 0,
      skippedCount: baseNotice.skippedCount,
      reasons,
    },
    stats: {
      totalFiles: nodes.length,
      analyzedFiles: codeNodes.length,
      skippedFiles: baseNotice.skippedCount,
      totalBytes,
      totalLoc,
      totalEdges: edges.length,
      totalFunctions,
      totalClasses,
      deadModuleCount,
      deadExportCount,
      deadFindingCount: deadCodeFindings.length,
      securityFindingCount: securityFindings.length,
      duplicateBlockCount: duplicateBlocks.length,
      estimatedDuplicationPct,
      cycleCount: cycles.length,
      avgComplexity,
      maxDependencyDepth,
      maxFanOut,
      maxFanIn,
      healthScore: scoreBreakdown.overall,
    },
    fileTree: buildFileTree(nodes, repoName),
  };

  progress?.('Analysis complete', 100);
  return analysis;
}
