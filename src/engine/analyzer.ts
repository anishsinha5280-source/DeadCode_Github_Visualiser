import type {
  ArchitecturalLayer,
  CycleGroup,
  DependencyEdge,
  FileTreeNode,
  ModuleNode,
  RawSourceFile,
  RepoAnalysis,
} from './types';

const SOURCE_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'css',
  'scss',
  'vue',
  'svelte',
]);

const IGNORED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  '.venv',
  '__pycache__',
]);

const RESOLVE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.css'];

function normalizePath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
}

function shouldAnalyzeFile(path: string): boolean {
  const parts = path.split('/');
  if (parts.some((p) => IGNORED_SEGMENTS.has(p))) return false;
  const dot = path.lastIndexOf('.');
  if (dot === -1) return false;
  const ext = path.slice(dot + 1).toLowerCase();
  return SOURCE_EXTENSIONS.has(ext);
}

function stripCommonRoot(files: RawSourceFile[]): { repoName: string; files: RawSourceFile[] } {
  if (files.length === 0) return { repoName: 'empty-repo', files: [] };
  const normalized = files.map((f) => ({ ...f, path: normalizePath(f.path) }));
  const firstParts = normalized[0].path.split('/');
  if (firstParts.length > 1) {
    const candidateRoot = firstParts[0];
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
  return { repoName: 'uploaded-repository', files: normalized };
}

function resolveImportPath(
  fromPath: string,
  specifier: string,
  knownPaths: Set<string>,
): string | null {
  if (!specifier) return null;

  // Handle relative or @/ alias
  let candidateBase = '';
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const fromDir = fromPath.includes('/') ? fromPath.slice(0, fromPath.lastIndexOf('/')) : '';
    const stack = fromDir ? fromDir.split('/') : [];
    for (const seg of specifier.split('/')) {
      if (seg === '.' || seg === '') continue;
      if (seg === '..') stack.pop();
      else stack.push(seg);
    }
    candidateBase = stack.join('/');
  } else if (specifier.startsWith('@/')) {
    const sub = specifier.slice(2);
    candidateBase = knownPaths.has('src/' + sub) ? 'src/' + sub : 'src/' + sub;
  } else {
    return null;
  }

  if (knownPaths.has(candidateBase)) return candidateBase;
  for (const ext of RESOLVE_EXTENSIONS) {
    if (knownPaths.has(candidateBase + ext)) return candidateBase + ext;
  }
  for (const ext of RESOLVE_EXTENSIONS) {
    const indexPath = `${candidateBase}/index${ext}`;
    if (knownPaths.has(indexPath)) return indexPath;
  }
  // Also try without src/ prefix in case alias wasn't under src
  if (specifier.startsWith('@/')) {
    const plain = specifier.slice(2);
    if (knownPaths.has(plain)) return plain;
    for (const ext of RESOLVE_EXTENSIONS) {
      if (knownPaths.has(plain + ext)) return plain + ext;
    }
  }
  return null;
}

interface ParsedSyntax {
  specifiers: Array<{ raw: string; importedNames: string[] }>;
  exports: string[];
  complexity: number;
  loc: number;
}

function parseFileSyntax(content: string, ext: string): ParsedSyntax {
  const lines = content.split(/\r?\n/);
  const loc = lines.filter((l) => l.trim().length > 0 && !l.trim().startsWith('//')).length;

  const specifiers: Array<{ raw: string; importedNames: string[] }> = [];
  const exports = new Set<string>();

  if (ext === 'py') {
    const pyFromRe = /^\s*from\s+([\w.]+)\s+import\s+([^\n#]+)/gm;
    let m: RegExpExecArray | null;
    while ((m = pyFromRe.exec(content)) !== null) {
      const mod = m[1].replace(/\./g, '/');
      const names = m[2].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
      specifiers.push({ raw: mod.startsWith('/') ? `.${mod}` : `./${mod}`, importedNames: names });
    }
    const pyDefRe = /^(?:def|class)\s+([A-Za-z_]\w*)/gm;
    while ((m = pyDefRe.exec(content)) !== null) {
      if (!m[1].startsWith('_')) exports.add(m[1]);
    }
  } else {
    // JS/TS/JSX/TSX static imports & re-exports
    const importRe =
      /(?:import|export)\s+(?:type\s+)?(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(content)) !== null) {
      const clause = m[1] || '';
      const raw = m[2];
      const importedNames: string[] = [];
      const braceMatch = clause.match(/\{([^}]+)\}/);
      if (braceMatch) {
        braceMatch[1].split(',').forEach((part) => {
          const clean = part.replace(/\btype\b/, '').trim().split(/\s+as\s+/)[0]?.trim();
          if (clean) importedNames.push(clean);
        });
      }
      const beforeBrace = clause.replace(/\{[^}]*\}/, '').replace(/\*\s+as\s+\w+/, '').trim();
      if (beforeBrace && beforeBrace !== '*') {
        importedNames.push('default');
      }
      if (clause.includes('*')) {
        importedNames.push('*');
      }
      specifiers.push({ raw, importedNames });
    }

    const dynRe = /(?:require|import)\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((m = dynRe.exec(content)) !== null) {
      specifiers.push({ raw: m[1], importedNames: ['*'] });
    }

    const exportDeclRe =
      /export\s+(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g;
    while ((m = exportDeclRe.exec(content)) !== null) {
      exports.add(m[1]);
    }
    if (/export\s+default\b/.test(content)) {
      exports.add('default');
    }
  }

  // Structural & cyclomatic complexity heuristic
  const branchMatches = content.match(
    /\b(if|else\s+if|for|while|case|catch|switch)\b|\?\s*[^:]+\s*:|&&|\|\|/g,
  );
  const fnMatches = content.match(/\b(function|=>|class|def)\b/g);
  const branchCount = branchMatches ? branchMatches.length : 0;
  const fnCount = fnMatches ? fnMatches.length : 0;
  const rawComplexity = Math.round(
    Math.min(100, 6 + branchCount * 3.4 + fnCount * 1.6 + Math.sqrt(loc) * 1.8),
  );

  return {
    specifiers,
    exports: Array.from(exports),
    complexity: Math.max(4, rawComplexity),
    loc: Math.max(1, loc),
  };
}

function findCyclesTarjan(
  nodeIds: string[],
  adj: Map<string, string[]>,
): { cycles: CycleGroup[]; cycleNodeSet: Set<string>; cycleEdgeSet: Set<string> } {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const sccs: string[][] = [];

  function strongConnect(v: string) {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) || []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component: string[] = [];
      let w = '';
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== v);

      const hasSelfLoop = component.length === 1 && (adj.get(v) || []).includes(v);
      if (component.length > 1 || hasSelfLoop) {
        sccs.push(component);
      }
    }
  }

  for (const id of nodeIds) {
    if (!indices.has(id)) strongConnect(id);
  }

  const cycleNodeSet = new Set<string>();
  const cycleEdgeSet = new Set<string>();
  const cycles: CycleGroup[] = sccs.map((scc, idx) => {
    const sccSet = new Set(scc);
    const edges: string[] = [];
    for (const u of scc) {
      cycleNodeSet.add(u);
      for (const v of adj.get(u) || []) {
        if (sccSet.has(v)) {
          const edgeId = `${u}->${v}`;
          edges.push(edgeId);
          cycleEdgeSet.add(edgeId);
        }
      }
    }
    return { id: idx + 1, nodes: scc, edges };
  });

  return { cycles, cycleNodeSet, cycleEdgeSet };
}

function isLikelyEntrypoint(id: string): boolean {
  const lower = id.toLowerCase();
  const base = lower.split('/').pop() || lower;
  return (
    base === 'main.ts' ||
    base === 'main.tsx' ||
    base === 'main.js' ||
    base === 'index.ts' ||
    base === 'index.tsx' ||
    base === 'app.tsx' ||
    base === 'app.ts' ||
    base === 'cli.ts' ||
    base === 'server.ts' ||
    lower.startsWith('src/main.') ||
    lower.startsWith('src/index.') ||
    lower.startsWith('src/app.')
  );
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

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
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

export function analyzeRepository(
  rawFiles: RawSourceFile[],
  overrideName?: string,
): RepoAnalysis {
  const stripped = stripCommonRoot(rawFiles);
  const repoName = overrideName || stripped.repoName;
  const sourceFiles = stripped.files.filter((f) => shouldAnalyzeFile(f.path)).slice(0, 260);
  const knownPaths = new Set(sourceFiles.map((f) => f.path));

  const parsedMap = new Map<string, ParsedSyntax>();
  const adj = new Map<string, string[]>();
  const reverseAdj = new Map<string, Set<string>>();
  const importedNamesByTarget = new Map<string, Set<string>>();

  for (const f of sourceFiles) {
    const ext = f.path.slice(f.path.lastIndexOf('.') + 1).toLowerCase();
    parsedMap.set(f.path, parseFileSyntax(f.content, ext));
    adj.set(f.path, []);
    reverseAdj.set(f.path, new Set());
    importedNamesByTarget.set(f.path, new Set());
  }

  const unresolvedMap = new Map<string, string[]>();

  for (const f of sourceFiles) {
    const parsed = parsedMap.get(f.path)!;
    const targets = new Set<string>();
    const unresolved: string[] = [];

    for (const spec of parsed.specifiers) {
      const resolved = resolveImportPath(f.path, spec.raw, knownPaths);
      if (resolved && resolved !== f.path) {
        targets.add(resolved);
        reverseAdj.get(resolved)!.add(f.path);
        const nameSet = importedNamesByTarget.get(resolved)!;
        spec.importedNames.forEach((n) => nameSet.add(n));
      } else if (!spec.raw.startsWith('.') && !spec.raw.startsWith('@/')) {
        if (!unresolved.includes(spec.raw)) unresolved.push(spec.raw);
      }
    }

    adj.set(f.path, Array.from(targets));
    unresolvedMap.set(f.path, unresolved);
  }

  const nodeIds = sourceFiles.map((f) => f.path);
  const { cycles, cycleNodeSet, cycleEdgeSet } = findCyclesTarjan(nodeIds, adj);

  // Determine entrypoints & reachability
  const entryIds = new Set<string>();
  for (const id of nodeIds) {
    if (isLikelyEntrypoint(id)) entryIds.add(id);
  }
  // If no named entrypoint exists, treat highest out-degree root(s) with 0 in-degree as entries
  if (entryIds.size === 0) {
    for (const id of nodeIds) {
      const inCount = reverseAdj.get(id)!.size;
      const outCount = adj.get(id)!.length;
      if (inCount === 0 && outCount > 0) entryIds.add(id);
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

  // Construct nodes
  const nodes: ModuleNode[] = sourceFiles.map((f) => {
    const id = f.path;
    const parsed = parsedMap.get(id)!;
    const imports = adj.get(id) || [];
    const importedBy = Array.from(reverseAdj.get(id) || []);
    const isEntry = entryIds.has(id);
    const isDead =
      !isEntry &&
      ((entryIds.size > 0 && !reachable.has(id)) || (imports.length === 0 && importedBy.length === 0));

    const usedNames = importedNamesByTarget.get(id)!;
    const deadExports = usedNames.has('*')
      ? []
      : parsed.exports.filter((exp) => !usedNames.has(exp) && !isEntry);

    const cycleIds = cycles.filter((c) => c.nodes.includes(id)).map((c) => c.id);
    const layer = assignLayer({ isEntry, isDead, imports, importedBy });
    const name = id.split('/').pop() || id;
    const dir = id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : '.';
    const ext = id.slice(id.lastIndexOf('.') + 1).toLowerCase();

    return {
      id,
      name,
      dir,
      ext,
      layer,
      loc: parsed.loc,
      complexity: parsed.complexity,
      imports,
      importedBy,
      unresolvedImports: unresolvedMap.get(id) || [],
      exports: parsed.exports,
      deadExports,
      isEntry,
      isDead,
      inCycle: cycleNodeSet.has(id),
      cycleIds,
      content: f.content,
      position3D: [0, 0, 0],
      scatterVector: [0, 0, 0],
      visualSize: 0.24 + Math.min(0.55, (parsed.complexity / 100) * 0.42 + Math.log10(parsed.loc + 5) * 0.08),
    };
  });

  // Deterministic architectural layout in 3D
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

  // Gentle attraction along edges + repulsion so related clusters tighten cleanly
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  for (let iter = 0; iter < 24; iter++) {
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

  // Compute radial scatter vectors for Section C complexity fragmentation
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
      });
    }
  }

  const totalLoc = nodes.reduce((sum, n) => sum + n.loc, 0);
  const deadModuleCount = nodes.filter((n) => n.isDead).length;
  const deadExportCount = nodes.reduce((sum, n) => sum + n.deadExports.length, 0);
  const avgComplexity = nodes.length
    ? Math.round(nodes.reduce((sum, n) => sum + n.complexity, 0) / nodes.length)
    : 0;
  let maxFanOut: { id: string; count: number } | null = null;
  for (const n of nodes) {
    if (!maxFanOut || n.imports.length > maxFanOut.count) {
      maxFanOut = { id: n.id, count: n.imports.length };
    }
  }

  const deadRatio = nodes.length ? deadModuleCount / nodes.length : 0;
  const cyclePenalty = Math.min(35, cycles.length * 11);
  const complexityPenalty = Math.max(0, (avgComplexity - 20) * 0.55);
  const healthScore = Math.max(
    12,
    Math.round(100 - deadRatio * 36 - cyclePenalty - complexityPenalty),
  );

  return {
    repoName,
    analyzedAt: new Date().toISOString(),
    nodes,
    edges,
    cycles,
    stats: {
      totalFiles: nodes.length,
      totalLoc,
      totalEdges: edges.length,
      deadModuleCount,
      deadExportCount,
      cycleCount: cycles.length,
      avgComplexity,
      maxFanOut,
      healthScore,
    },
    fileTree: buildFileTree(nodes, repoName),
  };
}
