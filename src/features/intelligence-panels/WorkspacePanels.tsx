import { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  ShieldAlert,
  Trash2,
  GitCommitHorizontal,
  ArrowRightLeft,
} from 'lucide-react';
import type {
  RepoAnalysis,
  SnapshotComparison,
  StoredSnapshotSummary,
} from '../../analysis/types';
import { COMPLEXITY_METHODOLOGY } from '../../analysis/complexity-engine/complexityEngine';
import { simulateChangeImpact } from '../../analysis/change-impact/impactEngine';
import { compareRepoSnapshots } from '../../analysis/comparison-engine/comparisonEngine';
import {
  generateJsonReport,
  generateMarkdownReport,
  triggerFileDownload,
} from '../intelligence-report/reportGenerator';

export function XRayPanel({
  analysis,
  onSelectNode,
}: {
  analysis: RepoAnalysis;
  onSelectNode: (id: string) => void;
}) {
  const entrypoints = analysis.nodes.filter((n) => n.isEntry);
  const largestFiles = [...analysis.nodes].sort((a, b) => b.loc - a.loc).slice(0, 8);

  return (
    <div style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <div className="mono-meta" style={{ color: 'var(--accent-cyan)', marginBottom: '0.5rem' }}>
          LANGUAGE DISTRIBUTION &amp; PARSER COVERAGE
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {analysis.languages.map((lang) => (
            <div key={lang.language}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.73rem',
                  marginBottom: '0.2rem',
                }}
              >
                <span>
                  {lang.language}{' '}
                  <span style={{ color: 'var(--ink-muted)', fontSize: '0.66rem' }}>
                    [{lang.capability}]
                  </span>
                </span>
                <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                  {lang.fileCount} files · {lang.loc.toLocaleString()} LOC ({lang.percentage}%)
                </span>
              </div>
              <div style={{ height: '4px', background: 'var(--rule-hairline)' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(2, lang.percentage)}%`,
                    background:
                      lang.capability === 'full-ast'
                        ? 'var(--accent-cyan)'
                        : lang.capability === 'structural-python'
                          ? '#6CE5A8'
                          : 'var(--ink-muted)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.85rem' }}>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.5rem' }}>
            FRAMEWORKS &amp; CONFIGS ({analysis.frameworks.length})
          </div>
          {analysis.frameworks.length === 0 ? (
            <div className="mono-meta" style={{ color: 'var(--ink-faint)' }}>
              None detected in uploaded manifests
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {analysis.frameworks.map((fw) => (
                <span
                  key={fw.name}
                  className="mono-meta"
                  style={{
                    border: '1px solid var(--rule-hairline)',
                    padding: '0.25rem 0.5rem',
                    color: 'var(--ink-warm)',
                    fontSize: '0.66rem',
                  }}
                  title={fw.evidenceFile}
                >
                  {fw.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.85rem' }}>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.5rem' }}>
            DETECTED ENTRYPOINTS ({entrypoints.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {entrypoints.slice(0, 6).map((ep) => (
              <button
                key={ep.id}
                type="button"
                onClick={() => onSelectNode(ep.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  color: 'var(--accent-cyan)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.73rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {ep.id}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
        <div>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
            LARGEST FOLDERS BY LOC
          </div>
          {analysis.largeFolders.slice(0, 6).map((fld) => (
            <div
              key={fld.dir}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.35rem 0',
                borderBottom: '1px solid var(--rule-hairline)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
              }}
            >
              <span style={{ color: 'var(--ink-warm)' }}>{fld.dir}</span>
              <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                {fld.fileCount} files · {fld.totalLoc} LOC
              </span>
            </div>
          ))}
        </div>

        <div>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
            LARGEST FILES
          </div>
          {largestFiles.slice(0, 6).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onSelectNode(f.id)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.35rem 0',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--rule-hairline)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                color: 'var(--ink-warm)',
                cursor: 'pointer',
              }}
            >
              <span>{f.id}</span>
              <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                {f.loc} LOC · {f.functions.length} fn
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DeadCodePanel({
  analysis,
  onSelectNodeAndSource,
}: {
  analysis: RepoAnalysis;
  onSelectNodeAndSource: (id: string) => void;
}) {
  const [kindFilter, setKindFilter] = useState<string>('all');
  const items = useMemo(
    () =>
      kindFilter === 'all'
        ? analysis.deadCodeFindings
        : analysis.deadCodeFindings.filter((f) => f.kind === kindFilter),
    [analysis.deadCodeFindings, kindFilter],
  );

  return (
    <div style={{ padding: '1.1rem' }}>
      <div
        style={{
          padding: '0.65rem 0.85rem',
          border: '1px solid rgba(245, 166, 35, 0.35)',
          background: 'var(--accent-amber-dim)',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.71rem',
          color: 'var(--ink-warm)',
          marginBottom: '0.9rem',
        }}
      >
        CAUTIOUS STATIC DETECTION: Findings are marked POSSIBLY UNUSED or REVIEW REQUIRED. Static
        scans cannot observe dynamic imports, reflection, decorators, or external consumers.
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.9rem' }}>
        {[
          'all',
          'unreferenced-module',
          'unused-import',
          'unused-function',
          'unused-class',
          'unused-variable',
          'unreachable-code',
          'unused-export',
        ].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKindFilter(k)}
            className="mono-meta"
            style={{
              fontSize: '0.63rem',
              padding: '0.25rem 0.5rem',
              background: kindFilter === k ? 'var(--ink-warm)' : 'transparent',
              color: kindFilter === k ? 'var(--bg-obsidian)' : 'var(--ink-secondary)',
              border: '1px solid var(--rule-hairline)',
              cursor: 'pointer',
            }}
          >
            {k}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
          No dead-code review candidates for this filter.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {items.slice(0, 60).map((f) => (
            <div
              key={f.id}
              style={{
                border: '1px solid var(--rule-hairline)',
                padding: '0.75rem',
                background: '#0A0B0E',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  marginBottom: '0.35rem',
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectNodeAndSource(f.filePath)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'var(--accent-cyan)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {f.filePath}:{f.line} — {f.symbol}
                </button>
                <span
                  className="mono-meta"
                  style={{
                    fontSize: '0.62rem',
                    padding: '0.15rem 0.45rem',
                    border: '1px solid var(--accent-amber)',
                    color: 'var(--accent-amber)',
                  }}
                >
                  {f.label} · {f.kind}
                </span>
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-warm)', marginBottom: '0.25rem' }}>
                {f.reason}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                Limitation: {f.limitation}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: '0.2rem' }}>
                Suggested action: {f.suggestedAction}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ComplexityPanel({
  analysis,
  onSelectNodeAndSource,
}: {
  analysis: RepoAnalysis;
  onSelectNodeAndSource: (id: string) => void;
}) {
  const [sortBy, setSortBy] = useState<'complexity' | 'loc' | 'nesting' | 'deps'>('complexity');
  const sorted = useMemo(() => {
    return [...analysis.complexityHotspots].sort((a, b) => {
      if (sortBy === 'loc') return b.loc - a.loc;
      if (sortBy === 'nesting') return b.maxNesting - a.maxNesting;
      if (sortBy === 'deps') return b.dependencyCount - a.dependencyCount;
      return b.complexity - a.complexity;
    });
  }, [analysis.complexityHotspots, sortBy]);

  return (
    <div style={{ padding: '1.1rem' }}>
      <div
        style={{
          border: '1px solid var(--rule-hairline)',
          padding: '0.7rem 0.85rem',
          fontSize: '0.76rem',
          color: 'var(--ink-secondary)',
          marginBottom: '0.9rem',
        }}
      >
        <strong className="mono-meta" style={{ color: 'var(--accent-cyan)', marginRight: '0.5rem' }}>
          METHODOLOGY:
        </strong>
        {COMPLEXITY_METHODOLOGY}
      </div>

      {/* Complexity Heatmap */}
      <div style={{ marginBottom: '1rem' }}>
        <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
          COMPLEXITY HEATMAP ({sorted.length} MODULES)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
          {sorted.map((h) => {
            const bg =
              h.complexity >= 55
                ? '#FF5449'
                : h.complexity >= 35
                  ? '#F5A623'
                  : h.complexity >= 18
                    ? '#7B8B9C'
                    : '#262C36';
            return (
              <button
                key={h.filePath}
                type="button"
                title={`${h.filePath} · CPLX ${h.complexity} · LOC ${h.loc}`}
                onClick={() => onSelectNodeAndSource(h.filePath)}
                style={{
                  width: '20px',
                  height: '20px',
                  background: bg,
                  border: '1px solid #0B0C0E',
                  cursor: 'pointer',
                }}
                aria-label={`${h.filePath} complexity ${h.complexity}`}
              />
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.8rem', flexWrap: 'wrap' }}>
        {(['complexity', 'loc', 'nesting', 'deps'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSortBy(s)}
            className="mono-meta"
            style={{
              fontSize: '0.64rem',
              padding: '0.26rem 0.55rem',
              background: sortBy === s ? 'var(--ink-warm)' : 'transparent',
              color: sortBy === s ? 'var(--bg-obsidian)' : 'var(--ink-secondary)',
              border: '1px solid var(--rule-hairline)',
              cursor: 'pointer',
            }}
          >
            Sort: {s}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {sorted.slice(0, 20).map((h) => (
          <div
            key={h.filePath}
            style={{
              border: '1px solid var(--rule-hairline)',
              padding: '0.65rem 0.8rem',
              background: '#0A0B0E',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => onSelectNodeAndSource(h.filePath)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  color: 'var(--ink-warm)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {h.filePath}
              </button>
              <span
                className="mono-meta tabular-nums"
                style={{
                  color: h.complexity >= 35 ? 'var(--accent-amber)' : 'var(--accent-cyan)',
                }}
              >
                CPLX {h.complexity} · LOC {h.loc} · NEST {h.maxNesting} · DEPS {h.dependencyCount}
              </span>
            </div>

            {h.contributingLines.length > 0 && (
              <div className="mono-meta" style={{ color: 'var(--ink-muted)', fontSize: '0.64rem', marginTop: '0.35rem' }}>
                BRANCH LINES: {h.contributingLines.slice(0, 14).join(', ')}
                {h.contributingLines.length > 14 ? ` +${h.contributingLines.length - 14} more` : ''}
              </div>
            )}

            {h.largeFunctions.length > 0 && (
              <div style={{ marginTop: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {h.largeFunctions.map((fn) => (
                  <button
                    key={`${fn.name}:${fn.line}`}
                    type="button"
                    onClick={() => onSelectNodeAndSource(h.filePath)}
                    className="mono-meta"
                    style={{
                      fontSize: '0.63rem',
                      padding: '0.18rem 0.45rem',
                      border: '1px solid rgba(245, 166, 35, 0.4)',
                      background: 'transparent',
                      color: 'var(--accent-amber)',
                      cursor: 'pointer',
                      textTransform: 'none',
                    }}
                  >
                    {fn.name}() L{fn.line} · cplx {fn.complexity} · {fn.loc}L · {fn.params}p
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ImpactPanel({
  analysis,
  selectedNodeId,
  onSelectNode,
  onVisualizeImpact3D,
}: {
  analysis: RepoAnalysis;
  selectedNodeId: string | null;
  onSelectNode: (id: string) => void;
  onVisualizeImpact3D: () => void;
}) {
  const targetId = selectedNodeId || analysis.nodes[0]?.id || '';
  const simulation = useMemo(
    () => (targetId ? simulateChangeImpact(targetId, analysis.nodes) : null),
    [targetId, analysis.nodes],
  );

  if (!simulation) {
    return (
      <div className="mono-meta" style={{ padding: '1.1rem', color: 'var(--ink-muted)' }}>
        Select a module from the file tree to simulate change impact.
      </div>
    );
  }

  return (
    <div style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div>
          <div className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
            CHANGE IMPACT SIMULATOR
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--ink-warm)' }}>
            Source: {simulation.sourceFile}
          </div>
        </div>
        <button type="button" className="arch-btn" onClick={onVisualizeImpact3D} style={{ minHeight: '34px', padding: '0.3rem 0.75rem' }}>
          Show Blast Radius in 3D
        </button>
      </div>

      <div
        style={{
          border: '1px solid var(--rule-hairline)',
          padding: '0.65rem 0.85rem',
          fontSize: '0.76rem',
          color: 'var(--ink-secondary)',
        }}
      >
        {simulation.disclaimer}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.6rem' }}>
        <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.65rem' }}>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>Direct Dependents</div>
          <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', color: 'var(--accent-cyan)' }}>
            {simulation.directDependents.length}
          </div>
        </div>
        <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.65rem' }}>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>Indirect Dependents</div>
          <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', color: 'var(--accent-amber)' }}>
            {simulation.indirectDependents.length}
          </div>
        </div>
        <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.65rem' }}>
          <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>Max Depth</div>
          <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', color: 'var(--ink-warm)' }}>
            {simulation.maxDepth}
          </div>
        </div>
      </div>

      <div>
        <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
          SUGGESTED TESTING CHECKLIST
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--ink-warm)', fontSize: '0.84rem' }}>
          {simulation.testingChecklist.map((item, idx) => (
            <li key={idx} style={{ marginBottom: '0.3rem' }}>
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
          PROPAGATION CHAINS ({simulation.chains.length})
        </div>
        {simulation.chains.length === 0 ? (
          <div className="mono-meta" style={{ color: 'var(--ink-faint)' }}>
            No upstream dependents trace back to this module.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            {simulation.chains.map((c) => (
              <button
                key={c.target}
                type="button"
                onClick={() => onSelectNode(c.target)}
                style={{
                  background: '#0A0B0E',
                  border: '1px solid var(--rule-hairline)',
                  padding: '0.45rem 0.65rem',
                  textAlign: 'left',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.71rem',
                  color: c.depth === 1 ? 'var(--accent-cyan)' : 'var(--accent-amber)',
                  cursor: 'pointer',
                }}
              >
                [D{c.depth}] {c.path.join(' → ')}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DuplicatesPanel({
  analysis,
  onSelectNodeAndSource,
}: {
  analysis: RepoAnalysis;
  onSelectNodeAndSource: (id: string) => void;
}) {
  return (
    <div style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
        <span className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
          DUPLICATE LOGIC DETECTOR · {analysis.duplicateBlocks.length} MATCHES
        </span>
        <span className="mono-meta" style={{ color: 'var(--ink-secondary)' }}>
          EST. DUPLICATION: {analysis.stats.estimatedDuplicationPct}%
        </span>
      </div>

      {analysis.duplicateBlocks.length === 0 ? (
        <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
          No significant repeated code blocks or similar functions (&gt;= 6 lines / &gt;= 80% overlap) detected.
        </div>
      ) : (
        analysis.duplicateBlocks.map((dup) => (
          <div
            key={dup.id}
            style={{
              border: '1px solid var(--rule-hairline)',
              background: '#0A0B0E',
              padding: '0.8rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span className="mono-meta" style={{ color: 'var(--accent-amber)' }}>
                {dup.kind.toUpperCase()} · {dup.similarity}% SIMILARITY · {dup.lineCount} LINES
              </span>
              <span className="mono-meta" style={{ color: 'var(--ink-muted)', fontSize: '0.63rem' }}>
                {dup.methodology}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
              <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => onSelectNodeAndSource(dup.fileA)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'var(--accent-cyan)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.71rem',
                    cursor: 'pointer',
                    marginBottom: '0.35rem',
                  }}
                >
                  {dup.fileA}:{dup.lineA}-{dup.endLineA}
                  {dup.symbolA ? ` (${dup.symbolA})` : ''}
                </button>
                <pre style={{ margin: 0, fontSize: '0.69rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)', overflowX: 'auto' }}>
                  {dup.snippetA}
                </pre>
              </div>

              <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => onSelectNodeAndSource(dup.fileB)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'var(--accent-cyan)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.71rem',
                    cursor: 'pointer',
                    marginBottom: '0.35rem',
                  }}
                >
                  {dup.fileB}:{dup.lineB}-{dup.endLineB}
                  {dup.symbolB ? ` (${dup.symbolB})` : ''}
                </button>
                <pre style={{ margin: 0, fontSize: '0.69rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-secondary)', overflowX: 'auto' }}>
                  {dup.snippetB}
                </pre>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function SecurityPanel({
  analysis,
  onSelectNodeAndSource,
}: {
  analysis: RepoAnalysis;
  onSelectNodeAndSource: (id: string) => void;
}) {
  return (
    <div style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      <div
        style={{
          border: '1px solid var(--rule-hairline)',
          padding: '0.65rem 0.85rem',
          fontSize: '0.76rem',
          color: 'var(--ink-secondary)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.55rem',
        }}
      >
        <ShieldAlert size={15} color="var(--accent-amber)" style={{ flexShrink: 0 }} />
        <span>
          Local static security pattern scan only (100% offline in your browser). Does not execute
          code and does not guarantee complete security coverage.
        </span>
      </div>

      {analysis.securityFindings.length === 0 ? (
        <div className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
          No static security rule matches found in analyzed files.
        </div>
      ) : (
        analysis.securityFindings.map((s) => {
          const sevColor =
            s.severity === 'critical' || s.severity === 'high'
              ? 'var(--accent-crimson)'
              : 'var(--accent-amber)';
          return (
            <div
              key={s.id}
              style={{
                border: '1px solid var(--rule-hairline)',
                padding: '0.75rem',
                background: '#0A0B0E',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => onSelectNodeAndSource(s.filePath)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    color: 'var(--accent-cyan)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {s.filePath}:{s.line}
                </button>
                <span
                  className="mono-meta"
                  style={{
                    fontSize: '0.62rem',
                    padding: '0.15rem 0.45rem',
                    border: `1px solid ${sevColor}`,
                    color: sevColor,
                  }}
                >
                  {s.severity} · {s.ruleId}
                </span>
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-warm)', marginBottom: '0.3rem' }}>
                {s.explanation}
              </div>
              <pre
                style={{
                  margin: '0 0 0.35rem 0',
                  padding: '0.4rem 0.6rem',
                  background: '#060709',
                  border: '1px solid var(--rule-hairline)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.7rem',
                  color: 'var(--accent-amber)',
                  overflowX: 'auto',
                }}
              >
                {s.evidence}
              </pre>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                Remediation: {s.remediation}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function HistoryComparePanel({
  analysis,
  snapshots,
  selectedBaselineId,
  baselineSnapshot,
  onSelectBaselineId,
  onCompareGitHubRef,
  onClearHistory,
}: {
  analysis: RepoAnalysis;
  snapshots: StoredSnapshotSummary[];
  selectedBaselineId: string;
  baselineSnapshot: RepoAnalysis | null;
  onSelectBaselineId: (id: string) => void;
  onCompareGitHubRef: (sha: string) => void;
  onClearHistory: () => void;
}) {
  const comparison: SnapshotComparison | null = useMemo(() => {
    if (!baselineSnapshot) return null;
    return compareRepoSnapshots(baselineSnapshot, analysis);
  }, [baselineSnapshot, analysis]);

  const git = analysis.gitEvolution;

  return (
    <div style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* Git Evolution Section */}
      <div>
        <div className="mono-meta" style={{ color: 'var(--accent-cyan)', marginBottom: '0.45rem' }}>
          GIT EVOLUTION
        </div>
        {!git.available ? (
          <div
            style={{
              border: '1px solid var(--rule-hairline)',
              padding: '0.75rem',
              fontSize: '0.8rem',
              color: 'var(--ink-secondary)',
            }}
          >
            {git.reason}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.75rem' }}>
                <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.4rem' }}>
                  CONTRIBUTORS ({git.contributors.length})
                </div>
                {git.contributors.slice(0, 6).map((c) => (
                  <div key={c.author} style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', padding: '0.2rem 0' }}>
                    <span>{c.author}</span>
                    <span style={{ color: 'var(--accent-cyan)' }}>{c.commits} commits</span>
                  </div>
                ))}
              </div>

              <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.75rem' }}>
                <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.4rem' }}>
                  RECENTLY ACTIVE FILES
                </div>
                {git.hotFiles.length === 0 ? (
                  <div className="mono-meta" style={{ color: 'var(--ink-faint)' }}>
                    File-level churn omitted under rate limit
                  </div>
                ) : (
                  git.hotFiles.slice(0, 6).map((f) => (
                    <div key={f.path} style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '0.71rem', padding: '0.2rem 0' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.path}</span>
                      <span style={{ color: 'var(--accent-amber)', flexShrink: 0 }}>{f.changes}x</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.4rem' }}>
                RECENT COMMIT TIMELINE (CLICK TO COMPARE COMMIT SNAPSHOT)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '200px', overflowY: 'auto' }}>
                {git.commits.map((c) => (
                  <div
                    key={c.sha}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem',
                      border: '1px solid var(--rule-hairline)',
                      padding: '0.4rem 0.65rem',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.71rem',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <GitCommitHorizontal size={12} style={{ verticalAlign: 'middle', marginRight: '0.35rem', color: 'var(--accent-cyan)' }} />
                      <strong>{c.shortSha}</strong> · {c.message}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCompareGitHubRef(c.sha)}
                      className="mono-meta"
                      style={{
                        fontSize: '0.62rem',
                        padding: '0.2rem 0.45rem',
                        background: 'transparent',
                        border: '1px solid var(--rule-hairline)',
                        color: 'var(--accent-amber)',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      Diff vs Current
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Snapshot Architecture Comparison */}
      <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '1rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.65rem',
          }}
        >
          <span className="mono-meta" style={{ color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <ArrowRightLeft size={13} />
            ARCHITECTURE SNAPSHOT COMPARISON (INDEXEDDB)
          </span>

          {snapshots.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="mono-meta"
              style={{
                background: 'transparent',
                border: '1px solid var(--accent-crimson)',
                color: 'var(--accent-crimson)',
                padding: '0.25rem 0.55rem',
                cursor: 'pointer',
                fontSize: '0.64rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <Trash2 size={11} />
              Clear Local History
            </button>
          )}
        </div>

        <select
          aria-label="Select baseline snapshot for comparison"
          value={selectedBaselineId}
          onChange={(e) => onSelectBaselineId(e.target.value)}
          style={{
            width: '100%',
            background: '#08090B',
            border: '1px solid var(--rule-hairline)',
            color: 'var(--ink-warm)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.73rem',
            padding: '0.45rem 0.65rem',
            marginBottom: '0.75rem',
          }}
        >
          <option value="">Choose a saved baseline snapshot to compare against {analysis.repoName}...</option>
          {snapshots
            .filter((s) => s.id !== analysis.id)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.repoName} ({s.sourceKind}) · {s.analyzedAt.slice(0, 19).replace('T', ' ')} · Score {s.healthScore}
              </option>
            ))}
        </select>

        {comparison && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', border: '1px solid var(--rule-hairline)', padding: '0.85rem', background: '#0A0B0E' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.5rem' }}>
              <div className="mono-meta">Added Files: <strong style={{ color: 'var(--accent-cyan)' }}>+{comparison.addedFiles.length}</strong></div>
              <div className="mono-meta">Removed Files: <strong style={{ color: 'var(--accent-crimson)' }}>-{comparison.removedFiles.length}</strong></div>
              <div className="mono-meta">Modified: <strong>{comparison.modifiedFiles.length}</strong></div>
              <div className="mono-meta">New Deps: <strong>+{comparison.addedDependencies.length}</strong></div>
              <div className="mono-meta">Removed Deps: <strong>-{comparison.removedDependencies.length}</strong></div>
              <div className="mono-meta">Score Delta: <strong style={{ color: comparison.scoreDelta >= 0 ? 'var(--accent-cyan)' : 'var(--accent-crimson)' }}>{comparison.scoreDelta >= 0 ? `+${comparison.scoreDelta}` : comparison.scoreDelta}</strong></div>
            </div>

            {comparison.newCycles.length > 0 && (
              <div className="mono-meta" style={{ color: 'var(--accent-crimson)', fontSize: '0.7rem' }}>
                New Cycles: {comparison.newCycles.map((c) => c.nodes.join(' -> ')).join(' | ')}
              </div>
            )}
            {comparison.resolvedCycles.length > 0 && (
              <div className="mono-meta" style={{ color: 'var(--accent-cyan)', fontSize: '0.7rem' }}>
                Resolved Cycles: {comparison.resolvedCycles.map((c) => c.nodes.join(' -> ')).join(' | ')}
              </div>
            )}
            {comparison.modifiedFiles.slice(0, 8).map((m) => (
              <div key={m.path} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.71rem', color: 'var(--ink-secondary)' }}>
                {m.path} (LOC {m.locDelta >= 0 ? `+${m.locDelta}` : m.locDelta}, CPLX {m.complexityDelta >= 0 ? `+${m.complexityDelta}` : m.complexityDelta})
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportPanel({ analysis }: { analysis: RepoAnalysis }) {
  const mdPreview = useMemo(() => generateMarkdownReport(analysis), [analysis]);

  return (
    <div style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
        <div>
          <div className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
            CODEBASE INTELLIGENCE REPORT
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 700 }}>
            Score: {analysis.scoreBreakdown.overall}/100
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          <button
            type="button"
            className="arch-btn arch-btn--primary"
            style={{ minHeight: '36px', padding: '0.35rem 0.75rem' }}
            onClick={() =>
              triggerFileDownload(
                `${analysis.repoName.replace(/[^\w.-]+/g, '_')}-deadcode-report.md`,
                mdPreview,
                'text/markdown',
              )
            }
          >
            <Download size={13} />
            Export Markdown
          </button>

          <button
            type="button"
            className="arch-btn"
            style={{ minHeight: '36px', padding: '0.35rem 0.75rem' }}
            onClick={() =>
              triggerFileDownload(
                `${analysis.repoName.replace(/[^\w.-]+/g, '_')}-deadcode-report.json`,
                generateJsonReport(analysis),
                'application/json',
              )
            }
          >
            <Download size={13} />
            Export JSON
          </button>

          <button
            type="button"
            className="arch-btn"
            style={{ minHeight: '36px', padding: '0.35rem 0.75rem' }}
            onClick={() => window.print()}
          >
            <Printer size={13} />
            Print Report
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
        {analysis.scoreBreakdown.rules.map((r) => (
          <div
            key={r.dimension}
            style={{
              border: '1px solid var(--rule-hairline)',
              padding: '0.6rem 0.8rem',
              display: 'flex',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div className="mono-meta" style={{ color: 'var(--ink-warm)' }}>
                {r.dimension} ({r.weight})
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>{r.explanation}</div>
            </div>
            <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
              {r.score}
            </div>
          </div>
        ))}
      </div>

      {analysis.scoreBreakdown.unavailableMetrics.length > 0 && (
        <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.7rem 0.85rem', fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
          <strong className="mono-meta" style={{ color: 'var(--ink-secondary)' }}>UNAVAILABLE METRICS: </strong>
          {analysis.scoreBreakdown.unavailableMetrics.join(' · ')}
        </div>
      )}

      <pre
        style={{
          margin: 0,
          padding: '0.9rem',
          background: '#07080A',
          border: '1px solid var(--rule-hairline)',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.71rem',
          lineHeight: 1.55,
          color: 'var(--ink-secondary)',
          maxHeight: '280px',
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
        }}
      >
        {mdPreview}
      </pre>
    </div>
  );
}
