import type { RepoAnalysis, SnapshotComparison } from '../types';

export function compareRepoSnapshots(
  baseline: RepoAnalysis,
  current: RepoAnalysis,
): SnapshotComparison {
  const baseNodes = new Map(baseline.nodes.map((n) => [n.id, n]));
  const currNodes = new Map(current.nodes.map((n) => [n.id, n]));

  const addedFiles: string[] = [];
  const removedFiles: string[] = [];
  const modifiedFiles: Array<{ path: string; locDelta: number; complexityDelta: number }> = [];

  for (const id of currNodes.keys()) {
    if (!baseNodes.has(id)) {
      addedFiles.push(id);
    } else {
      const b = baseNodes.get(id)!;
      const c = currNodes.get(id)!;
      const locDelta = c.loc - b.loc;
      const complexityDelta = c.complexity - b.complexity;
      if (locDelta !== 0 || complexityDelta !== 0 || c.sizeBytes !== b.sizeBytes) {
        modifiedFiles.push({ path: id, locDelta, complexityDelta });
      }
    }
  }

  for (const id of baseNodes.keys()) {
    if (!currNodes.has(id)) removedFiles.push(id);
  }

  const baseEdges = new Set(baseline.edges.map((e) => `${e.source}->${e.target}`));
  const currEdges = new Set(current.edges.map((e) => `${e.source}->${e.target}`));

  const addedDependencies = current.edges
    .filter((e) => !baseEdges.has(`${e.source}->${e.target}`))
    .map((e) => ({ source: e.source, target: e.target }));

  const removedDependencies = baseline.edges
    .filter((e) => !currEdges.has(`${e.source}->${e.target}`))
    .map((e) => ({ source: e.source, target: e.target }));

  const cycleSignature = (nodes: string[]) => [...nodes].sort().join('|');
  const baseCycleSigs = new Set(baseline.cycles.map((c) => cycleSignature(c.nodes)));
  const currCycleSigs = new Set(current.cycles.map((c) => cycleSignature(c.nodes)));

  const newCycles = current.cycles.filter((c) => !baseCycleSigs.has(cycleSignature(c.nodes)));
  const resolvedCycles = baseline.cycles.filter((c) => !currCycleSigs.has(cycleSignature(c.nodes)));

  const deadKey = (d: { filePath: string; kind: string; symbol: string }) =>
    `${d.filePath}::${d.kind}::${d.symbol}`;
  const baseDead = new Set(baseline.deadCodeFindings.map(deadKey));
  const currDead = new Set(current.deadCodeFindings.map(deadKey));

  const newDeadFindings = current.deadCodeFindings.filter((d) => !baseDead.has(deadKey(d)));
  const resolvedDeadFindings = baseline.deadCodeFindings.filter((d) => !currDead.has(deadKey(d)));

  const secKey = (s: { filePath: string; ruleId: string; line: number }) =>
    `${s.filePath}::${s.ruleId}::${s.line}`;
  const baseSec = new Set(baseline.securityFindings.map(secKey));
  const currSec = new Set(current.securityFindings.map(secKey));

  const newSecurityFindings = current.securityFindings.filter((s) => !baseSec.has(secKey(s)));
  const resolvedSecurityFindings = baseline.securityFindings.filter((s) => !currSec.has(secKey(s)));

  return {
    baselineLabel: `${baseline.repoName} (${baseline.analyzedAt.slice(0, 16)})`,
    currentLabel: `${current.repoName} (${current.analyzedAt.slice(0, 16)})`,
    addedFiles,
    removedFiles,
    modifiedFiles,
    addedDependencies,
    removedDependencies,
    newCycles,
    resolvedCycles,
    newDeadFindings,
    resolvedDeadFindings,
    newSecurityFindings,
    resolvedSecurityFindings,
    scoreDelta: current.stats.healthScore - baseline.stats.healthScore,
    avgComplexityDelta: current.stats.avgComplexity - baseline.stats.avgComplexity,
  };
}
