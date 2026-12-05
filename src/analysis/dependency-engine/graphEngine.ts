import type { CycleGroup, ModuleNode } from '../../analysis/types';

const RESOLVE_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.css',
  '.scss',
];

export function resolveModuleSpecifier(
  fromPath: string,
  specifier: string,
  knownPaths: Set<string>,
): string | null {
  if (!specifier) return null;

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
    candidateBase = 'src/' + sub;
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
  if (knownPaths.has(`${candidateBase}/__init__.py`)) {
    return `${candidateBase}/__init__.py`;
  }

  // Fallback for Python non-src or @/ non-src aliases
  if (specifier.startsWith('@/') || specifier.startsWith('./')) {
    const plain = specifier.startsWith('@/') ? specifier.slice(2) : specifier.slice(2);
    if (knownPaths.has(plain)) return plain;
    for (const ext of RESOLVE_EXTENSIONS) {
      if (knownPaths.has(plain + ext)) return plain + ext;
    }
    if (knownPaths.has(`src/${plain}.py`)) return `src/${plain}.py`;
    if (knownPaths.has(`src/${plain}/__init__.py`)) return `src/${plain}/__init__.py`;
  }

  return null;
}

export function findCyclesTarjan(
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

/**
 * Compute longest dependency chain depth safely even when cycles exist,
 * by condensing SCCs or tracking visited path sets.
 */
export function computeDependencyDepths(
  nodeIds: string[],
  adj: Map<string, string[]>,
): Map<string, number> {
  const depthMap = new Map<string, number>();

  function dfs(id: string, visiting: Set<string>): number {
    if (depthMap.has(id) && visiting.size === 0) return depthMap.get(id)!;
    if (visiting.has(id)) return 0;

    visiting.add(id);
    let maxChild = 0;
    for (const dep of adj.get(id) || []) {
      if (!visiting.has(dep)) {
        maxChild = Math.max(maxChild, 1 + dfs(dep, visiting));
      }
    }
    visiting.delete(id);
    if (visiting.size === 0) depthMap.set(id, maxChild);
    return maxChild;
  }

  for (const id of nodeIds) {
    const d = dfs(id, new Set());
    depthMap.set(id, d);
  }
  return depthMap;
}

export function isLikelyEntrypoint(id: string, content?: string): boolean {
  const lower = id.toLowerCase();
  const base = lower.split('/').pop() || lower;
  if (
    base === 'main.ts' ||
    base === 'main.tsx' ||
    base === 'main.js' ||
    base === 'main.py' ||
    base === 'index.ts' ||
    base === 'index.tsx' ||
    base === 'index.js' ||
    base === 'app.tsx' ||
    base === 'app.ts' ||
    base === 'app.py' ||
    base === 'cli.ts' ||
    base === 'cli.py' ||
    base === 'server.ts' ||
    base === 'manage.py' ||
    base === 'wsgi.py' ||
    base === 'asgi.py' ||
    base === '__main__.py' ||
    lower.startsWith('src/main.') ||
    lower.startsWith('src/index.') ||
    lower.startsWith('src/app.')
  ) {
    return true;
  }
  if (content && /if\s+__name__\s*==\s*['"]__main__['"]/.test(content)) {
    return true;
  }
  return false;
}

export function computeCouplingMetrics(nodes: ModuleNode[]): void {
  const totalCount = nodes.length;
  const hubThreshold = Math.max(4, Math.min(8, Math.ceil(totalCount * 0.2)));
  for (const node of nodes) {
    node.afferentCoupling = node.importedBy.length;
    node.efferentCoupling = node.imports.length;
    const sum = node.afferentCoupling + node.efferentCoupling;
    node.instability = sum > 0 ? Math.round((node.efferentCoupling / sum) * 100) / 100 : 0;
    node.isHub = sum >= hubThreshold;
  }
}
