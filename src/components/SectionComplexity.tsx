import type { RepoAnalysis } from '../engine/types';

interface SectionComplexityProps {
  analysis: RepoAnalysis;
  onInspectFilter: (filter: 'dead' | 'cycles' | 'complex', focusId?: string) => void;
}

export function SectionComplexity({
  analysis,
  onInspectFilter,
}: SectionComplexityProps) {
  const deadNodes = analysis.nodes.filter((n) => n.isDead);
  const hottestModules = [...analysis.nodes]
    .sort((a, b) => b.complexity - a.complexity)
    .slice(0, 4);

  return (
    <section
      id="section-complexity"
      className="story-section"
      style={{
        minHeight: '180svh',
        paddingTop: 'clamp(4rem, 9vw, 8rem)',
        paddingBottom: 'clamp(4rem, 9vw, 8rem)',
        pointerEvents: 'none',
      }}
    >
      <div className="shell-container">
        <div className="split-story-grid split-story-grid--reversed">
          {/* Left Negative Space for 3D Radial Fragmentation */}
          <div className="story-canvas-breathing" aria-hidden="true" />

          {/* Right Diagnostic Editorial Column */}
          <div
            className="sticky-editorial-col"
            style={{
              pointerEvents: 'auto',
              background: 'rgba(11, 12, 14, 0.78)',
              border: '1px solid var(--rule-hairline)',
              padding: 'clamp(1.5rem, 3vw, 2.25rem)',
            }}
          >
            <div
              style={{
                borderBottom: '1px solid var(--rule-hairline)',
                paddingBottom: '0.85rem',
                marginBottom: '1.5rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="mono-meta" style={{ color: 'var(--accent-amber)' }}>
                FRAGMENTATION &amp; ENTANGLEMENT
              </span>
              <span className="mono-meta" style={{ color: 'var(--accent-crimson)' }}>
                {analysis.stats.cycleCount} CYCLES DETECTED
              </span>
            </div>

            <h2 className="display-section" style={{ marginBottom: '1.25rem' }}>
              Complexity hides in circular coupling and silent ghosts.
            </h2>

            <p
              className="parallax-copy"
              style={{
                color: 'var(--ink-secondary)',
                fontSize: '0.98rem',
                lineHeight: 1.6,
                margin: '0 0 2rem 0',
              }}
            >
              When modules import each other recursively, refactoring fractures across boundaries.
              Meanwhile, unreferenced files and dead exports accumulate silent maintenance weight.
            </p>

            {/* Live Repository Telemetry Matrix */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                borderTop: '1px solid var(--rule-hairline)',
                borderBottom: '1px solid var(--rule-hairline)',
                marginBottom: '1.75rem',
              }}
            >
              <button
                type="button"
                onClick={() => onInspectFilter('cycles', analysis.cycles[0]?.nodes[0])}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderRight: '1px solid var(--rule-hairline)',
                  padding: '1rem 0.75rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
              >
                <div
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '2rem',
                    fontWeight: 700,
                    color: 'var(--accent-crimson)',
                  }}
                >
                  {analysis.stats.cycleCount}
                </div>
                <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
                  Cycle Loops
                </div>
              </button>

              <button
                type="button"
                onClick={() => onInspectFilter('dead', deadNodes[0]?.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderRight: '1px solid var(--rule-hairline)',
                  padding: '1rem 0.75rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
              >
                <div
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '2rem',
                    fontWeight: 700,
                    color: 'var(--accent-amber)',
                  }}
                >
                  {analysis.stats.deadModuleCount}
                </div>
                <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
                  Dead Modules
                </div>
              </button>

              <button
                type="button"
                onClick={() => onInspectFilter('complex', hottestModules[0]?.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '1rem 0.75rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
              >
                <div
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '2rem',
                    fontWeight: 700,
                    color: 'var(--ink-warm)',
                  }}
                >
                  {analysis.stats.deadExportCount}
                </div>
                <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
                  Dead Exports
                </div>
              </button>
            </div>

            {/* Active Circular Dependency Chains */}
            <div style={{ marginBottom: '1.5rem' }}>
              <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.65rem' }}>
                ACTIVE CYCLE RINGS
              </div>
              {analysis.cycles.length === 0 ? (
                <div className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
                  ZERO CIRCULAR DEPENDENCIES — ACYCLIC GRAPH
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {analysis.cycles.slice(0, 3).map((cycle) => (
                    <button
                      key={cycle.id}
                      type="button"
                      onClick={() => onInspectFilter('cycles', cycle.nodes[0])}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        background: 'var(--accent-crimson-dim)',
                        border: '1px solid rgba(255, 84, 73, 0.35)',
                        padding: '0.6rem 0.85rem',
                        color: 'var(--ink-warm)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.73rem',
                      }}
                    >
                      <span>{cycle.nodes.map((n) => n.split('/').pop()).join(' ⇄ ')}</span>
                      <span style={{ color: 'var(--accent-crimson)' }}>INSPECT →</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* High-Complexity Hotspots */}
            <div>
              <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.6rem' }}>
                HIGHEST STRUCTURAL WEIGHT
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {hottestModules.map((mod) => (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onInspectFilter('complex', mod.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'transparent',
                      border: '1px solid var(--rule-hairline)',
                      padding: '0.5rem 0.75rem',
                      color: 'var(--ink-warm)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.73rem',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {mod.id}
                    </span>
                    <span style={{ color: mod.complexity >= 35 ? 'var(--accent-amber)' : 'var(--ink-secondary)' }}>
                      CPLX {mod.complexity}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
