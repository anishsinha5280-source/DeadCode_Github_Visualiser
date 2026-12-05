import { useMemo } from 'react';
import { Crosshair, Eye, Layers, RotateCcw } from 'lucide-react';
import type {
  ColorByMode,
  DependencyEdge,
  ModuleNode,
  RepoAnalysis,
  SupportedLanguage,
  VisualizationMode,
} from '../../analysis/types';
import type { SceneFilterCriteria } from '../../scene/ArchitectureScene';

interface OrbitExplorerHudProps {
  analysis: RepoAnalysis;
  selectedModule: ModuleNode | null;
  selectedEdge: DependencyEdge | null;
  visualizationMode: VisualizationMode;
  colorBy: ColorByMode;
  filterCriteria: SceneFilterCriteria;
  isolateNeighborhood: boolean;
  showLabels3D: boolean;
  showClusters3D: boolean;
  onChangeMode: (mode: VisualizationMode) => void;
  onChangeColorBy: (c: ColorByMode) => void;
  onChangeFilters: (next: SceneFilterCriteria) => void;
  onToggleIsolate: () => void;
  onToggleLabels: () => void;
  onToggleClusters: () => void;
  onResetCamera: () => void;
  onSelectNode: (id: string) => void;
  onOpenModuleInWorkspace: (id: string) => void;
  onExitOrbit: () => void;
}

const MODE_OPTIONS: Array<{ id: VisualizationMode; label: string }> = [
  { id: 'architecture', label: 'Architecture' },
  { id: 'dependency', label: 'Dependency' },
  { id: 'complexity', label: 'Complexity' },
  { id: 'security', label: 'Security' },
  { id: 'dead-code', label: 'Dead Code' },
  { id: 'change-impact', label: 'Change Impact' },
];

export function OrbitExplorerHud({
  analysis,
  selectedModule,
  selectedEdge,
  visualizationMode,
  colorBy,
  filterCriteria,
  isolateNeighborhood,
  showLabels3D,
  showClusters3D,
  onChangeMode,
  onChangeColorBy,
  onChangeFilters,
  onToggleIsolate,
  onToggleLabels,
  onToggleClusters,
  onResetCamera,
  onSelectNode,
  onOpenModuleInWorkspace,
  onExitOrbit,
}: OrbitExplorerHudProps) {
  const legendItems = useMemo(() => {
    if (colorBy === 'language') {
      return [
        { color: '#38E8FF', label: 'TypeScript' },
        { color: '#F5A623', label: 'JavaScript' },
        { color: '#6CE5A8', label: 'Python' },
        { color: '#9A9890', label: 'Config / Other' },
      ];
    }
    switch (visualizationMode) {
      case 'complexity':
        return [
          { color: '#5A7B90', label: 'Low (< 15)' },
          { color: '#E5E1D6', label: 'Moderate' },
          { color: '#F5A623', label: 'High (>= 35)' },
          { color: '#FF5449', label: 'Severe (>= 55)' },
        ];
      case 'security':
        return [
          { color: '#FF5449', label: 'Critical / High' },
          { color: '#F5A623', label: 'Medium / Low' },
          { color: '#272B33', label: 'No Static Match' },
        ];
      case 'dead-code':
        return [
          { color: '#F5A623', label: 'Unreachable Module' },
          { color: '#FF5449', label: 'Unused Symbols' },
          { color: '#5A7B90', label: 'Reachable' },
        ];
      case 'change-impact':
        return [
          { color: '#38E8FF', label: 'Selected / Direct' },
          { color: '#F5A623', label: 'Indirect Affected' },
          { color: '#272B33', label: 'Unaffected' },
        ];
      case 'dependency':
        return [
          { color: '#38E8FF', label: 'Hub Module' },
          { color: '#F5A623', label: 'High Fan-Out' },
          { color: '#FF5449', label: 'Cycle Member' },
        ];
      case 'architecture':
      default:
        return [
          { color: '#38E8FF', label: 'Entry / Selected' },
          { color: '#E5E1D6', label: 'Active Module' },
          { color: '#F5A623', label: 'Dead / Hotspot' },
          { color: '#FF5449', label: 'Circular Chain' },
        ];
    }
  }, [colorBy, visualizationMode]);

  const availableLanguages = useMemo(
    () => Array.from(new Set(analysis.nodes.map((n) => n.language))),
    [analysis.nodes],
  );

  return (
    <>
      {/* Top-Left Modes & Legend */}
      <div
        style={{
          position: 'fixed',
          top: '70px',
          left: '1rem',
          zIndex: 45,
          width: 'min(360px, calc(100vw - 2rem))',
          background: 'rgba(11, 12, 14, 0.92)',
          border: '1px solid var(--rule-strong)',
          padding: '0.75rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.5rem',
          }}
        >
          <span className="mono-meta" style={{ color: 'var(--accent-cyan)' }}>
            3D VISUALIZATION MODE
          </span>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            {(['metric', 'language'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChangeColorBy(c)}
                className="mono-meta"
                style={{
                  fontSize: '0.62rem',
                  padding: '0.18rem 0.45rem',
                  background: colorBy === c ? 'var(--ink-warm)' : 'transparent',
                  color: colorBy === c ? 'var(--bg-obsidian)' : 'var(--ink-secondary)',
                  border: '1px solid var(--rule-hairline)',
                  cursor: 'pointer',
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.65rem' }}>
          {MODE_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMode(m.id)}
              className="mono-meta"
              style={{
                fontSize: '0.64rem',
                padding: '0.28rem 0.55rem',
                background: visualizationMode === m.id ? 'var(--accent-cyan-dim)' : 'transparent',
                color: visualizationMode === m.id ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
                border: `1px solid ${
                  visualizationMode === m.id ? 'var(--accent-cyan)' : 'var(--rule-hairline)'
                }`,
                cursor: 'pointer',
              }}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Visible Legend */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.55rem',
            paddingTop: '0.5rem',
            borderTop: '1px solid var(--rule-hairline)',
          }}
        >
          {legendItems.map((item) => (
            <span
              key={item.label}
              className="mono-meta"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.32rem',
                fontSize: '0.62rem',
                color: 'var(--ink-secondary)',
              }}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  background: item.color,
                  display: 'inline-block',
                }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* Top-Right Controls & Minimap */}
      <div
        className="hide-compact"
        style={{
          position: 'fixed',
          top: '70px',
          right: '1rem',
          zIndex: 45,
          width: '268px',
          background: 'rgba(11, 12, 14, 0.92)',
          border: '1px solid var(--rule-strong)',
          padding: '0.75rem',
        }}
      >
        <input
          type="text"
          value={filterCriteria.searchQuery}
          onChange={(e) =>
            onChangeFilters({ ...filterCriteria, searchQuery: e.target.value })
          }
          placeholder="Search 3D node..."
          aria-label="Search 3D node"
          style={{
            width: '100%',
            background: '#08090B',
            border: '1px solid var(--rule-hairline)',
            color: 'var(--ink-warm)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            padding: '0.35rem 0.55rem',
            marginBottom: '0.5rem',
          }}
        />

        <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.5rem' }}>
          <select
            aria-label="Filter 3D nodes by language"
            value={filterCriteria.language}
            onChange={(e) =>
              onChangeFilters({
                ...filterCriteria,
                language: e.target.value as SupportedLanguage | 'ALL',
              })
            }
            style={{
              flex: 1,
              background: '#08090B',
              border: '1px solid var(--rule-hairline)',
              color: 'var(--ink-warm)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.68rem',
              padding: '0.3rem',
            }}
          >
            <option value="ALL">All Languages</option>
            {availableLanguages.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onResetCamera}
            title="Reset Camera"
            className="mono-meta"
            style={{
              background: 'transparent',
              border: '1px solid var(--rule-hairline)',
              color: 'var(--ink-warm)',
              padding: '0.3rem 0.5rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              fontSize: '0.64rem',
            }}
          >
            <RotateCcw size={11} />
            Reset
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.6rem' }}>
          <button
            type="button"
            onClick={onToggleIsolate}
            className="mono-meta"
            style={{
              fontSize: '0.62rem',
              padding: '0.24rem 0.45rem',
              background: isolateNeighborhood ? 'var(--accent-cyan-dim)' : 'transparent',
              color: isolateNeighborhood ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
              border: `1px solid ${isolateNeighborhood ? 'var(--accent-cyan)' : 'var(--rule-hairline)'}`,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <Crosshair size={11} />
            Isolate
          </button>

          <button
            type="button"
            onClick={onToggleLabels}
            className="mono-meta"
            style={{
              fontSize: '0.62rem',
              padding: '0.24rem 0.45rem',
              background: showLabels3D ? 'rgba(242,239,232,0.12)' : 'transparent',
              color: showLabels3D ? 'var(--ink-warm)' : 'var(--ink-muted)',
              border: '1px solid var(--rule-hairline)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <Eye size={11} />
            Labels
          </button>

          <button
            type="button"
            onClick={onToggleClusters}
            className="mono-meta"
            style={{
              fontSize: '0.62rem',
              padding: '0.24rem 0.45rem',
              background: showClusters3D ? 'rgba(242,239,232,0.12)' : 'transparent',
              color: showClusters3D ? 'var(--ink-warm)' : 'var(--ink-muted)',
              border: '1px solid var(--rule-hairline)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            <Layers size={11} />
            Clusters
          </button>
        </div>

        {/* Minimap Overview (Top-Down X/Z Spatial Projection) */}
        <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '0.5rem' }}>
          <div className="mono-meta" style={{ fontSize: '0.6rem', color: 'var(--ink-muted)', marginBottom: '0.25rem' }}>
            MINIMAP OVERVIEW (X / Z)
          </div>
          <svg
            viewBox="-10 -10 20 20"
            style={{ width: '100%', height: '104px', background: '#07080A', border: '1px solid var(--rule-hairline)' }}
          >
            <line x1="-10" y1="0" x2="10" y2="0" stroke="rgba(242,239,232,0.06)" strokeWidth="0.1" />
            <line x1="0" y1="-10" x2="0" y2="10" stroke="rgba(242,239,232,0.06)" strokeWidth="0.1" />
            {analysis.nodes.map((n) => {
              const isSel = n.id === selectedModule?.id;
              return (
                <circle
                  key={`mm-${n.id}`}
                  cx={n.position3D[0]}
                  cy={n.position3D[2]}
                  r={isSel ? 0.52 : 0.26}
                  fill={isSel ? '#38E8FF' : n.inCycle ? '#FF5449' : n.isDead ? '#F5A623' : '#9A9890'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectNode(n.id)}
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Bottom Floating Inspector / Edge / Return Bar */}
      <div
        style={{
          position: 'fixed',
          bottom: '1.15rem',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 45,
          width: 'min(980px, calc(100vw - 2rem))',
          background: 'rgba(11, 12, 14, 0.94)',
          border: '1px solid var(--rule-strong)',
          padding: '0.85rem 1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 320px' }}>
          <div className="mono-meta" style={{ color: 'var(--accent-cyan)', fontSize: '0.66rem' }}>
            DRAG ORBIT · SCROLL ZOOM · CLICK NODE OR EDGE · DOUBLE-CLICK FOCUS
          </div>
          {selectedEdge ? (
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
                color: 'var(--ink-warm)',
                marginTop: '0.25rem',
              }}
            >
              EDGE: <span style={{ color: 'var(--accent-cyan)' }}>{selectedEdge.source}</span> →{' '}
              <span style={{ color: 'var(--accent-amber)' }}>{selectedEdge.target}</span>
              {selectedEdge.importedSymbols.length > 0 &&
                ` [${selectedEdge.importedSymbols.slice(0, 4).join(', ')}]`}
              {selectedEdge.isCycle && ' · CYCLE LINK'}
            </div>
          ) : selectedModule ? (
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.78rem',
                color: 'var(--ink-warm)',
                marginTop: '0.25rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {selectedModule.id} · {selectedModule.language} · LOC {selectedModule.loc} · CPLX{' '}
              {selectedModule.complexity} · FN {selectedModule.functions.length} · IN{' '}
              {selectedModule.importedBy.length} / OUT {selectedModule.imports.length} · SEC{' '}
              {selectedModule.securityFindingCount}
            </div>
          ) : (
            <div className="mono-meta" style={{ color: 'var(--ink-secondary)', marginTop: '0.25rem' }}>
              {analysis.repoName} ({analysis.stats.totalFiles} modules)
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          {(['all', 'dead', 'cycles', 'complex'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() =>
                onChangeFilters({ ...filterCriteria, legacyFilter: mode })
              }
              className="mono-meta"
              style={{
                background:
                  filterCriteria.legacyFilter === mode ? 'var(--ink-warm)' : 'transparent',
                color:
                  filterCriteria.legacyFilter === mode
                    ? 'var(--bg-obsidian)'
                    : 'var(--ink-secondary)',
                border: '1px solid var(--rule-hairline)',
                padding: '0.32rem 0.6rem',
                cursor: 'pointer',
                minHeight: '34px',
              }}
            >
              {mode}
            </button>
          ))}

          {selectedModule && (
            <button
              type="button"
              className="arch-btn"
              onClick={() => onOpenModuleInWorkspace(selectedModule.id)}
              style={{ minHeight: '34px', padding: '0.32rem 0.75rem' }}
            >
              Inspect Details
            </button>
          )}

          <button
            type="button"
            className="arch-btn arch-btn--amber"
            onClick={onExitOrbit}
            style={{ minHeight: '34px', padding: '0.32rem 0.85rem' }}
          >
            Return to Page
          </button>
        </div>
      </div>
    </>
  );
}
