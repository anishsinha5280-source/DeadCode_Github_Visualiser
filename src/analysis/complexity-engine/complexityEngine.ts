import type { ComplexityHotspot, ModuleNode } from '../types';

export const COMPLEXITY_METHODOLOGY =
  'File complexity combines McCabe branch count across functions (if/for/while/catch/&&/||/?:) with sqrt(LOC). ' +
  'Threshold >= 35 marks high-complexity hotspots; functions >= 25 lines, >= 7 branches, or >= 5 parameters are flagged for review.';

export function buildComplexityHotspots(nodes: ModuleNode[]): ComplexityHotspot[] {
  const hotspots: ComplexityHotspot[] = [];

  for (const node of nodes) {
    if (node.analysisCapability === 'inventory-only') continue;

    const largeFunctions = node.functions.filter(
      (f) => f.loc >= 25 || f.complexity >= 7 || f.params >= 5 || f.maxNesting >= 3,
    );
    const maxFunctionLength = node.functions.reduce((m, f) => Math.max(m, f.loc), 0);
    const maxParams = node.functions.reduce((m, f) => Math.max(m, f.params), 0);
    const contributingLines = Array.from(
      new Set(node.functions.flatMap((f) => f.complexityLines)),
    ).sort((a, b) => a - b);

    hotspots.push({
      filePath: node.id,
      language: node.language,
      complexity: node.complexity,
      loc: node.loc,
      maxNesting: node.maxNesting,
      maxFunctionLength,
      maxParams,
      importCount: node.imports.length + node.unresolvedImports.length,
      dependencyCount: node.imports.length + node.importedBy.length,
      largeFunctions,
      contributingLines,
    });
  }

  return hotspots.sort((a, b) => b.complexity - a.complexity);
}
