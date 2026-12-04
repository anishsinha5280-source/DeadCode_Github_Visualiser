import type { RepoAnalysis } from '../engine/types';

interface SectionUnderstandProps {
  analysis: RepoAnalysis;
  onSelectNodeAndExplore: (id: string) => void;
}

export function SectionUnderstand({
  analysis,
  onSelectNodeAndExplore,
}: SectionUnderstandProps) {
  const entryModules = analysis.nodes.filter((n) => n.isEntry).slice(0, 3);
  const orchestrationModules = analysis.nodes
    .filter((n) => n.layer === 'orchestration')
    .slice(0, 3);
  const utilityModules = analysis.nodes.filter((n) => n.layer === 'utility').slice(0, 3);

  const strata = [
    {
      title: 'Entry Horizons',
      desc: 'Root execution boundaries anchor the upper plane. Every reachable pathway in your software radiates downward from these origins.',
      modules: entryModules,
      accent: 'var(--accent-cyan)',
    },
    {
      title: 'Orchestration & Routing',
      desc: 'Mid-tier coordinators stitch domain state to external boundaries. High out-degree modules dictate blast radius across the repository.',
      modules: orchestrationModules,
      accent: 'var(--ink-warm)',
    },
    {
      title: 'Leaf Foundations',
      desc: 'Shared utilities carry zero internal dependencies and high fan-in weight. Any silent orphan disconnected from above surfaces at the perimeter.',
      modules: utilityModules,
      accent: 'var(--ink-secondary)',
    },
  ];

  return (
    <section
      id="section-understand"
      className="story-section"
      style={{
        minHeight: '190svh',
        paddingTop: 'clamp(4rem, 9vw, 8rem)',
        paddingBottom: 'clamp(4rem, 9vw, 8rem)',
        pointerEvents: 'none',
      }}
    >
      <div className="shell-container">
        <div className="split-story-grid">
          {/* Left Sticky Editorial Progression */}
          <div className="sticky-editorial-col" style={{ pointerEvents: 'auto' }}>
            <div
              style={{
                borderTop: '1px solid var(--rule-strong)',
                paddingTop: '1.25rem',
                marginBottom: '1.5rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
                STRATIFIED TOPOLOGY
              </span>
              <span className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
                {analysis.stats.totalEdges} DIRECTED EDGES
              </span>
            </div>

            <h2 className="display-section" style={{ marginBottom: '1.4rem' }}>
              Every import carves a structural load path.
            </h2>

            <p
              className="parallax-copy"
              style={{
                color: 'var(--ink-secondary)',
                fontSize: '1.02rem',
                lineHeight: 1.6,
                maxWidth: '46ch',
                margin: '0 0 2.5rem 0',
              }}
            >
              As the camera enters {analysis.repoName}, geometric volume scales with cyclomatic
              weight and line count while dependency vectors trace how execution actually flows.
            </p>

            {/* Progressive architectural strata readout */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {strata.map((item) => (
                <div
                  key={item.title}
                  className="strata-block"
                  style={{
                    borderLeft: `2px solid ${item.accent}`,
                    paddingLeft: '1.15rem',
                    paddingBlock: '0.25rem',
                  }}
                >
                  <h3
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.2rem',
                      fontWeight: 600,
                      margin: '0 0 0.4rem 0',
                      color: 'var(--ink-warm)',
                    }}
                  >
                    {item.title}
                  </h3>
                  <p
                    style={{
                      margin: '0 0 0.75rem 0',
                      fontSize: '0.9rem',
                      color: 'var(--ink-secondary)',
                      maxWidth: '44ch',
                    }}
                  >
                    {item.desc}
                  </p>
                  {item.modules.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                      {item.modules.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectNodeAndExplore(m.id)}
                          className="mono-meta"
                          style={{
                            background: 'rgba(18, 20, 24, 0.88)',
                            border: '1px solid var(--rule-hairline)',
                            color: 'var(--ink-warm)',
                            padding: '0.3rem 0.6rem',
                            cursor: 'pointer',
                            minHeight: '32px',
                          }}
                        >
                          {m.id}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right Negative Space for 3D Camera Flight */}
          <div className="story-canvas-breathing" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
