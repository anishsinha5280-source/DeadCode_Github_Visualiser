import type { RepoAnalysis } from '../engine/types';

interface TopRailProps {
  analysis: RepoAnalysis;
  onJumpTo: (sectionId: string) => void;
  focusedExplorerMode: boolean;
  onToggle3DInspect: () => void;
}

export function TopRail({
  analysis,
  onJumpTo,
  focusedExplorerMode,
  onToggle3DInspect,
}: TopRailProps) {
  return (
    <header className="top-rail">
      <div
        className="shell-container"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <a
            href="#section-intro"
            onClick={(e) => {
              e.preventDefault();
              onJumpTo('section-intro');
            }}
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '0.95rem',
              letterSpacing: '0.06em',
              color: 'var(--ink-warm)',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '8px',
                height: '8px',
                background: 'var(--accent-cyan)',
                display: 'inline-block',
                transform: 'rotate(45deg)',
              }}
            />
            DEADCODE
          </a>

          <span
            className="mono-meta hide-compact"
            style={{
              color: 'var(--ink-secondary)',
              borderLeft: '1px solid var(--rule-hairline)',
              paddingLeft: '1.1rem',
            }}
          >
            TARGET // <strong style={{ color: 'var(--ink-warm)' }}>{analysis.repoName}</strong>
          </span>
        </div>

        <nav
          aria-label="Primary sections"
          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
        >
          {[
            { id: 'section-understand', label: 'Topology', mobileHide: true },
            { id: 'section-complexity', label: 'Complexity', mobileHide: true },
            { id: 'section-workspace', label: 'Explorer', mobileHide: false },
          ].map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                onJumpTo(item.id);
              }}
              className={`mono-meta ${item.mobileHide ? 'hide-mobile-nav' : ''}`.trim()}
              style={{
                color: 'var(--ink-secondary)',
                textDecoration: 'none',
                padding: '0.5rem 0.6rem',
                minHeight: '44px',
                display: 'inline-flex',
                alignItems: 'center',
                whiteSpace: 'nowrap',
              }}
            >
              {item.label}
            </a>
          ))}

          <button
            type="button"
            className="arch-btn"
            onClick={onToggle3DInspect}
            style={{
              minHeight: '36px',
              padding: '0.35rem 0.75rem',
              whiteSpace: 'nowrap',
              borderColor: focusedExplorerMode ? 'var(--accent-cyan)' : 'var(--rule-strong)',
              color: focusedExplorerMode ? 'var(--accent-cyan)' : 'var(--ink-warm)',
            }}
          >
            {focusedExplorerMode ? 'Exit 3D' : '3D Orbit'}
          </button>
        </nav>
      </div>
    </header>
  );
}
