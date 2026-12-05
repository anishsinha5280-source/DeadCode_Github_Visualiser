import type { RepoAnalysis } from '../../analysis/types';

export function generateMarkdownReport(analysis: RepoAnalysis): string {
  const lines: string[] = [];
  lines.push(`# DEADCODE Intelligence Report — ${analysis.repoName}`);
  lines.push('');
  lines.push(`- **Analyzed At:** ${analysis.analyzedAt}`);
  lines.push(`- **Source:** ${analysis.sourceKind}${analysis.sourceRef ? ` (${analysis.sourceRef})` : ''}`);
  lines.push(`- **Codebase Intelligence Score:** **${analysis.scoreBreakdown.overall}/100**`);
  lines.push(
    `- **Scope:** ${analysis.stats.totalFiles} files (${analysis.stats.analyzedFiles} semantically parsed), ${analysis.stats.totalLoc.toLocaleString()} LOC, ${analysis.stats.totalEdges} internal dependency edges`,
  );
  lines.push('');

  lines.push('## 1. Score Methodology & Breakdown');
  for (const r of analysis.scoreBreakdown.rules) {
    lines.push(`- **${r.dimension}** (${r.weight}): **${r.score}/100** — ${r.explanation}`);
  }
  if (analysis.scoreBreakdown.unavailableMetrics.length > 0) {
    lines.push('');
    lines.push('### Limitations & Unavailable Metrics');
    for (const u of analysis.scoreBreakdown.unavailableMetrics) {
      lines.push(`- ${u}`);
    }
  }
  lines.push('');

  lines.push('## 2. Language Distribution & Frameworks');
  for (const l of analysis.languages) {
    lines.push(`- **${l.language}**: ${l.fileCount} files · ${l.loc.toLocaleString()} LOC (${l.percentage}%) [${l.capability}]`);
  }
  if (analysis.frameworks.length > 0) {
    lines.push('');
    lines.push(
      `Detected frameworks/configs: ${analysis.frameworks.map((f) => `${f.name} (${f.evidenceFile})`).join(', ')}`,
    );
  }
  lines.push('');

  lines.push('## 3. Circular Dependencies');
  if (analysis.cycles.length === 0) {
    lines.push('No circular dependency chains detected.');
  } else {
    for (const c of analysis.cycles) {
      lines.push(`- **Cycle #${c.id}**: \`${c.nodes.join(' -> ')}\``);
    }
  }
  lines.push('');

  lines.push('## 4. Complexity Hotspots (Top 10)');
  for (const h of analysis.complexityHotspots.slice(0, 10)) {
    lines.push(
      `- \`${h.filePath}\` — Complexity: **${h.complexity}**, LOC: ${h.loc}, Max Nesting: ${h.maxNesting}, Deps: ${h.dependencyCount}`,
    );
  }
  lines.push('');

  lines.push(`## 5. Potential Dead Code Findings (${analysis.deadCodeFindings.length})`);
  lines.push(
    '> Note: Static analysis cannot observe dynamic imports, reflection, or external consumers. Review every candidate before deletion.',
  );
  for (const d of analysis.deadCodeFindings.slice(0, 40)) {
    lines.push(
      `- **[${d.label}]** \`${d.filePath}:${d.line}\` (\`${d.symbol}\`) — ${d.reason} *Action:* ${d.suggestedAction}`,
    );
  }
  lines.push('');

  lines.push(`## 6. Duplicate Logic Findings (${analysis.duplicateBlocks.length})`);
  lines.push(`Estimated normalized duplication: **${analysis.stats.estimatedDuplicationPct}%**`);
  for (const dup of analysis.duplicateBlocks.slice(0, 20)) {
    lines.push(
      `- **${dup.kind}** (${dup.similarity}%): \`${dup.fileA}:${dup.lineA}-${dup.endLineA}\` ↔ \`${dup.fileB}:${dup.lineB}-${dup.endLineB}\` (${dup.lineCount} lines)`,
    );
  }
  lines.push('');

  lines.push(`## 7. Security Observatory (${analysis.securityFindings.length})`);
  lines.push('> Note: Local static pattern matching only; does not represent complete security coverage.');
  if (analysis.securityFindings.length === 0) {
    lines.push('No static security rule matches found.');
  } else {
    for (const s of analysis.securityFindings) {
      lines.push(
        `- **[${s.severity.toUpperCase()} · ${s.ruleId}]** \`${s.filePath}:${s.line}\` — ${s.explanation} Evidence: \`${s.evidence}\` Remediation: ${s.remediation}`,
      );
    }
  }
  lines.push('');

  lines.push('## 8. Actionable Recommendations');
  if (analysis.cycles.length > 0) {
    lines.push(`1. Break ${analysis.cycles.length} circular dependency chain(s) by extracting shared interfaces or events.`);
  }
  if (analysis.securityFindings.length > 0) {
    lines.push(`2. Audit ${analysis.securityFindings.length} static security finding(s), prioritizing critical/high items first.`);
  }
  if (analysis.stats.deadModuleCount > 0) {
    lines.push(`3. Review ${analysis.stats.deadModuleCount} unreferenced module(s) for archival or removal.`);
  }
  if (analysis.complexityHotspots.some((h) => h.complexity >= 35)) {
    lines.push('4. Refactor high-complexity modules (>= 35) into smaller single-purpose functions.');
  }

  return lines.join('\n');
}

export function generateJsonReport(analysis: RepoAnalysis): string {
  // Exclude full file source content to keep exported intelligence report concise and safe
  const exportPayload = {
    ...analysis,
    nodes: analysis.nodes.map(({ content: _omit, ...rest }) => rest),
  };
  return JSON.stringify(exportPayload, null, 2);
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
