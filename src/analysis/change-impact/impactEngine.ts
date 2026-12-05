import type { ImpactChain, ImpactSimulation, ModuleNode } from '../types';

export function simulateChangeImpact(
  sourceFile: string,
  nodes: ModuleNode[],
): ImpactSimulation | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const start = byId.get(sourceFile);
  if (!start) return null;

  const directDependents = [...start.importedBy];
  const visited = new Set<string>([sourceFile]);
  const queue: Array<{ id: string; depth: number; path: string[] }> = [];

  for (const dep of directDependents) {
    visited.add(dep);
    queue.push({ id: dep, depth: 1, path: [sourceFile, dep] });
  }

  const chains: ImpactChain[] = [];
  const indirectDependents: string[] = [];
  let maxDepth = directDependents.length > 0 ? 1 : 0;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    chains.push({
      target: cur.id,
      depth: cur.depth,
      path: cur.path,
    });
    if (cur.depth > maxDepth) maxDepth = cur.depth;
    if (cur.depth > 1) indirectDependents.push(cur.id);

    const mod = byId.get(cur.id);
    if (!mod) continue;
    for (const parentId of mod.importedBy) {
      if (!visited.has(parentId)) {
        visited.add(parentId);
        queue.push({
          id: parentId,
          depth: cur.depth + 1,
          path: [...cur.path, parentId],
        });
      }
    }
  }

  const allAffected = [...directDependents, ...indirectDependents];
  const testingChecklist: string[] = [];
  if (directDependents.length === 0) {
    testingChecklist.push(
      `Unit test "${start.name}" directly (no upstream static dependents detected).`,
    );
  } else {
    testingChecklist.push(
      `Verify direct consumers (${directDependents.slice(0, 4).join(', ')}${
        directDependents.length > 4 ? ` +${directDependents.length - 4} more` : ''
      }) against any signature or export changes.`,
    );
  }
  if (indirectDependents.length > 0) {
    const entryTargets = allAffected.filter((id) => byId.get(id)?.isEntry);
    if (entryTargets.length > 0) {
      testingChecklist.push(
        `Run end-to-end / integration checks through impacted entrypoints: ${entryTargets.join(', ')}.`,
      );
    } else {
      testingChecklist.push(
        `Run regression tests across ${indirectDependents.length} transitive dependents up to depth ${maxDepth}.`,
      );
    }
  }
  if (start.inCycle) {
    testingChecklist.push(
      'Module participates in a circular dependency; verify initialization order and re-entrant state updates.',
    );
  }
  if (start.exports.length > 0) {
    testingChecklist.push(
      `Confirm exported contract stability (${start.exports.slice(0, 5).join(', ')}).`,
    );
  }

  return {
    sourceFile,
    directDependents,
    indirectDependents,
    allAffected,
    maxDepth,
    chains: chains.slice(0, 80),
    testingChecklist,
    disclaimer:
      'Static dependency-based impact estimation only. Runtime reflection, dynamic imports, event buses, and configuration wiring can cause additional effects not visible in static imports.',
  };
}
