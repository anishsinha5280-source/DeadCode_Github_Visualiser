import type {
  CycleGroup,
  DeadCodeFinding,
  IntelligenceScoreBreakdown,
  ModuleNode,
  SecurityFinding,
} from '../types';

export function computeIntelligenceScore(params: {
  nodes: ModuleNode[];
  cycles: CycleGroup[];
  deadFindings: DeadCodeFinding[];
  securityFindings: SecurityFinding[];
  estimatedDuplicationPct: number;
  gitHistoryAvailable: boolean;
}): IntelligenceScoreBreakdown {
  const {
    nodes,
    cycles,
    deadFindings,
    securityFindings,
    estimatedDuplicationPct,
    gitHistoryAvailable,
  } = params;

  const codeNodes = nodes.filter((n) => n.analysisCapability !== 'inventory-only');
  const count = Math.max(1, codeNodes.length);

  // 1. Architecture Score (25%): penalize cycles and dead unreachable modules
  const deadModules = codeNodes.filter((n) => n.isDead).length;
  const cyclePenalty = Math.min(55, cycles.length * 14);
  const deadModulePenalty = Math.min(35, (deadModules / count) * 80);
  const architectureScore = Math.max(10, Math.round(100 - cyclePenalty - deadModulePenalty));

  // 2. Maintainability / Complexity Score (25%)
  const avgComplexity =
    codeNodes.reduce((sum, n) => sum + n.complexity, 0) / count;
  const highComplexityCount = codeNodes.filter((n) => n.complexity >= 35).length;
  const maintainabilityScore = Math.max(
    10,
    Math.round(100 - Math.max(0, avgComplexity - 14) * 1.4 - (highComplexityCount / count) * 35),
  );

  // 3. Dead Code Hygiene Score (20%)
  const deadFindingRatio = deadFindings.length / count;
  const deadCodeScore = Math.max(15, Math.round(100 - Math.min(85, deadFindingRatio * 26)));

  // 4. Security Hygiene Score (20%)
  const sevPenalty = securityFindings.reduce((acc, f) => {
    if (f.severity === 'critical') return acc + 25;
    if (f.severity === 'high') return acc + 14;
    if (f.severity === 'medium') return acc + 6;
    return acc + 2;
  }, 0);
  const securityScore = Math.max(5, Math.round(100 - Math.min(95, sevPenalty)));

  // 5. Duplication Score (10%)
  const duplicationScore = Math.max(
    10,
    Math.round(100 - Math.min(90, estimatedDuplicationPct * 3.5)),
  );

  const overall = Math.round(
    architectureScore * 0.25 +
      maintainabilityScore * 0.25 +
      deadCodeScore * 0.2 +
      securityScore * 0.2 +
      duplicationScore * 0.1,
  );

  const unavailableMetrics: string[] = [];
  if (!gitHistoryAvailable) {
    unavailableMetrics.push('Git commit churn & historical complexity delta (unavailable for local/ZIP scans without GitHub history)');
  }
  const inventoryOnlyCount = nodes.length - codeNodes.length;
  if (inventoryOnlyCount > 0) {
    unavailableMetrics.push(
      `Semantic AST metrics for ${inventoryOnlyCount} non-JS/TS/Python files (tracked as structural inventory only)`,
    );
  }

  return {
    overall,
    architectureScore,
    maintainabilityScore,
    deadCodeScore,
    securityScore,
    duplicationScore,
    rules: [
      {
        dimension: 'Architecture & Cycles',
        score: architectureScore,
        weight: '25%',
        explanation: `${cycles.length} circular groups (-14 each, max -55) and ${deadModules}/${count} unreachable modules.`,
      },
      {
        dimension: 'Complexity & Maintainability',
        score: maintainabilityScore,
        weight: '25%',
        explanation: `Average complexity ${Math.round(avgComplexity)} and ${highComplexityCount} hotspot modules (>= 35).`,
      },
      {
        dimension: 'Dead Code Hygiene',
        score: deadCodeScore,
        weight: '20%',
        explanation: `${deadFindings.length} cautious dead-code review candidates across ${count} code modules.`,
      },
      {
        dimension: 'Static Security Checks',
        score: securityScore,
        weight: '20%',
        explanation: `${securityFindings.length} static rule matches (critical -25, high -14, medium -6, low -2).`,
      },
      {
        dimension: 'Code Duplication',
        score: duplicationScore,
        weight: '10%',
        explanation: `Estimated ${estimatedDuplicationPct}% normalized block duplication across parsed source lines.`,
      },
    ],
    unavailableMetrics,
  };
}
