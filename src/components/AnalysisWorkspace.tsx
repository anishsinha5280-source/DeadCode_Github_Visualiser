import { useMemo, useRef, useState, type InputHTMLAttributes } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  FileArchive,
  FileCode,
  Folder,
  FolderUp,
  Info,
  Search,
} from 'lucide-react';
import type {
  FileTreeNode,
  IngestionNotice,
  ModuleNode,
  RawSourceFile,
  RepoAnalysis,
  StoredSnapshotSummary,
} from '../analysis/types';
import { readFileListWithNotice } from '../engine/fileLoader';
import { readZipArchive } from '../features/upload/zipLoader';
import { SAMPLE_REPOSITORIES } from '../engine/sampleRepos';
import { TopologyMap } from './TopologyMap';
import {
  ComplexityPanel,
  DeadCodePanel,
  DuplicatesPanel,
  HistoryComparePanel,
  ImpactPanel,
  ReportPanel,
  SecurityPanel,
  XRayPanel,
} from '../features/intelligence-panels/WorkspacePanels';

export type WorkspaceTab =
  | 'topology'
  | 'source'
  | 'xray'
  | 'dead-code'
  | 'complexity'
  | 'impact'
  | 'duplicates'
  | 'security'
  | 'history'
  | 'report';

interface AnalysisWorkspaceProps {
  analysis: RepoAnalysis;
  activeSampleId: string | null;
  selectedNodeId: string | null;
  filterMode: 'all' | 'dead' | 'cycles' | 'complex';
  activeTab: WorkspaceTab;
  snapshots: StoredSnapshotSummary[];
  selectedBaselineId: string;
  baselineSnapshot: RepoAnalysis | null;
  onChangeTab: (tab: WorkspaceTab) => void;
  onSelectNode: (id: string) => void;
  onChangeFilter: (filter: 'all' | 'dead' | 'cycles' | 'complex') => void;
  onAnalyzeFiles: (
    files: RawSourceFile[],
    options?: {
      repoName?: string;
      sourceKind?: RepoAnalysis['sourceKind'];
      ingestionNotice?: IngestionNotice;
    },
  ) => void;
  onSelectSample: (sampleId: string) => void;
  onFocus3DOrbit: () => void;
  onVisualizeImpact3D: () => void;
  onSelectBaselineId: (id: string) => void;
  onCompareGitHubRef: (sha: string) => void;
  onClearHistory: () => void;
}

function TreeBranch({
  node,
  depth,
  selectedNodeId,
  filterMode,
  searchTerm,
  onSelectNode,
}: {
  node: FileTreeNode;
  depth: number;
  selectedNodeId: string | null;
  filterMode: 'all' | 'dead' | 'cycles' | 'complex';
  searchTerm: string;
  onSelectNode: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);

  if (node.type === 'file' && node.module) {
    const mod = node.module;
    const matchesSearch =
      !searchTerm ||
      mod.id.toLowerCase().includes(searchTerm) ||
      mod.exports.some((ex) => ex.toLowerCase().includes(searchTerm)) ||
      mod.functions.some((fn) => fn.name.toLowerCase().includes(searchTerm));
    const matchesFilter =
      filterMode === 'all' ||
      (filterMode === 'dead' && (mod.isDead || mod.deadFindingCount > 0)) ||
      (filterMode === 'cycles' && mod.inCycle) ||
      (filterMode === 'complex' && mod.complexity >= 35);

    if (!matchesSearch || !matchesFilter) return null;

    const isSelected = mod.id === selectedNodeId;
    const statusDot = mod.inCycle
      ? 'var(--accent-crimson)'
      : mod.isDead || mod.securityFindingCount > 0
        ? 'var(--accent-amber)'
        : mod.isEntry
          ? 'var(--accent-cyan)'
          : 'var(--ink-muted)';

    return (
      <button
        type="button"
        onClick={() => onSelectNode(mod.id)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          padding: `0.42rem 0.65rem 0.42rem ${0.75 + depth * 0.85}rem`,
          background: isSelected ? 'rgba(56, 232, 255, 0.1)' : 'transparent',
          border: 'none',
          borderLeft: isSelected ? '2px solid var(--accent-cyan)' : '2px solid transparent',
          color: isSelected ? 'var(--ink-warm)' : 'var(--ink-secondary)',
          fontFamily: 'var(--font-mono)',
          fontSize: '0.74rem',
          textAlign: 'left',
          cursor: 'pointer',
          minHeight: '34px',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
          <FileCode size={13} style={{ flexShrink: 0, color: statusDot }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node.name}
          </span>
        </span>
        <span
          className="tabular-nums"
          style={{
            fontSize: '0.68rem',
            color: mod.complexity >= 35 ? 'var(--accent-amber)' : 'var(--ink-muted)',
            flexShrink: 0,
          }}
        >
          {mod.complexity}
        </span>
      </button>
    );
  }

  const children = node.children || [];
  return (
    <div>
      {depth > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: `0.38rem 0.65rem 0.38rem ${0.4 + depth * 0.8}rem`,
            background: 'transparent',
            border: 'none',
            color: 'var(--ink-muted)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <Folder size={13} />
          <span>{node.name}</span>
        </button>
      )}
      {open &&
        children.map((child) => (
          <TreeBranch
            key={child.path || child.name}
            node={child}
            depth={depth + 1}
            selectedNodeId={selectedNodeId}
            filterMode={filterMode}
            searchTerm={searchTerm}
            onSelectNode={onSelectNode}
          />
        ))}
    </div>
  );
}

export function AnalysisWorkspace({
  analysis,
  activeSampleId,
  selectedNodeId,
  filterMode,
  activeTab,
  snapshots,
  selectedBaselineId,
  baselineSnapshot,
  onChangeTab,
  onSelectNode,
  onChangeFilter,
  onAnalyzeFiles,
  onSelectSample,
  onFocus3DOrbit,
  onVisualizeImpact3D,
  onSelectBaselineId,
  onCompareGitHubRef,
  onClearHistory,
}: AnalysisWorkspaceProps) {
  const [search, setSearch] = useState('');
  const folderRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  const selectedModule: ModuleNode | null = useMemo(() => {
    if (!selectedNodeId) return analysis.nodes[0] || null;
    return analysis.nodes.find((n) => n.id === selectedNodeId) || analysis.nodes[0] || null;
  }, [selectedNodeId, analysis.nodes]);

  const moduleDeadFindings = useMemo(
    () =>
      selectedModule
        ? analysis.deadCodeFindings.filter((f) => f.filePath === selectedModule.id)
        : [],
    [analysis.deadCodeFindings, selectedModule],
  );

  const moduleSecurityFindings = useMemo(
    () =>
      selectedModule
        ? analysis.securityFindings.filter((f) => f.filePath === selectedModule.id)
        : [],
    [analysis.securityFindings, selectedModule],
  );

  const filterCounts = useMemo(
    () => ({
      all: analysis.nodes.length,
      dead: analysis.nodes.filter((n) => n.isDead || n.deadFindingCount > 0).length,
      cycles: analysis.nodes.filter((n) => n.inCycle).length,
      complex: analysis.nodes.filter((n) => n.complexity >= 35).length,
    }),
    [analysis.nodes],
  );

  const handleFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const res = await readFileListWithNotice(e.target.files);
    if (res.files.length > 0) {
      onAnalyzeFiles(res.files, { sourceKind: 'folder', ingestionNotice: res.notice });
    }
    e.target.value = '';
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await readZipArchive(file);
      if (res.files.length > 0) {
        onAnalyzeFiles(res.files, {
          repoName: res.repoName,
          sourceKind: 'zip',
          ingestionNotice: res.notice,
        });
      }
    } finally {
      e.target.value = '';
    }
  };

  const folderAttrs = {
    webkitdirectory: '',
    directory: '',
  } as InputHTMLAttributes<HTMLInputElement>;

  const searchLower = search.trim().toLowerCase();

  const jumpToSource = (id: string) => {
    onSelectNode(id);
    onChangeTab('source');
  };

  const tabs: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'topology', label: 'Topology Map' },
    { id: 'source', label: 'Source Code' },
    { id: 'xray', label: 'X-Ray' },
    { id: 'dead-code', label: `Dead Code (${analysis.deadCodeFindings.length})` },
    { id: 'complexity', label: 'Complexity' },
    { id: 'impact', label: 'Impact' },
    { id: 'duplicates', label: `Duplicates (${analysis.duplicateBlocks.length})` },
    { id: 'security', label: `Security (${analysis.securityFindings.length})` },
    { id: 'history', label: 'Git & Diff' },
    { id: 'report', label: 'Report' },
  ];

  return (
    <section
      id="section-workspace"
      style={{
        position: 'relative',
        zIndex: 5,
        background: 'rgba(11, 12, 14, 0.96)',
        borderTop: '1px solid var(--rule-strong)',
        borderBottom: '1px solid var(--rule-strong)',
        paddingBlock: 'clamp(3.5rem, 7vw, 5.5rem)',
      }}
    >
      <div className="shell-container">
        {/* Workspace Header */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '1.25rem',
            marginBottom: '1.25rem',
          }}
        >
          <div>
            <span className="mono-meta" style={{ color: 'var(--accent-cyan)', display: 'block', marginBottom: '0.5rem' }}>
              INTERACTIVE REPOSITORY EXPLORER · {analysis.sourceKind.toUpperCase()}
            </span>
            <h2 className="display-section" style={{ fontSize: 'clamp(1.85rem, 3.3vw, 2.85rem)' }}>
              {analysis.repoName}
            </h2>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
            <input
              ref={folderRef}
              type="file"
              multiple
              {...folderAttrs}
              style={{ display: 'none' }}
              onChange={handleFolderUpload}
              aria-label="Upload folder in workspace"
            />
            <input
              ref={zipRef}
              type="file"
              accept=".zip,application/zip"
              style={{ display: 'none' }}
              onChange={handleZipUpload}
              aria-label="Upload ZIP in workspace"
            />
            {SAMPLE_REPOSITORIES.map((repo) => (
              <button
                key={repo.id}
                type="button"
                onClick={() => onSelectSample(repo.id)}
                className="arch-btn"
                style={{
                  minHeight: '38px',
                  padding: '0.4rem 0.85rem',
                  borderColor:
                    activeSampleId === repo.id ? 'var(--accent-cyan)' : 'var(--rule-hairline)',
                  color: activeSampleId === repo.id ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
                }}
              >
                {repo.name}
              </button>
            ))}

            <button
              type="button"
              className="arch-btn"
              onClick={() => folderRef.current?.click()}
              style={{ minHeight: '38px', padding: '0.4rem 0.85rem' }}
            >
              <FolderUp size={14} />
              Folder
            </button>

            <button
              type="button"
              className="arch-btn"
              onClick={() => zipRef.current?.click()}
              style={{ minHeight: '38px', padding: '0.4rem 0.85rem' }}
            >
              <FileArchive size={14} />
              ZIP
            </button>

            <button
              type="button"
              className="arch-btn arch-btn--primary"
              onClick={onFocus3DOrbit}
              style={{ minHeight: '38px', padding: '0.4rem 0.95rem' }}
            >
              <Compass size={14} />
              Inspect in 3D Stage
            </button>
          </div>
        </div>

        {/* Partial Analysis Notice */}
        {analysis.ingestionNotice.partial && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.6rem 0.85rem',
              border: '1px solid rgba(245, 166, 35, 0.45)',
              background: 'var(--accent-amber-dim)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.72rem',
              color: 'var(--ink-warm)',
              marginBottom: '1rem',
            }}
          >
            <Info size={14} color="var(--accent-amber)" style={{ flexShrink: 0 }} />
            <span>
              Partial Analysis ({analysis.ingestionNotice.skippedCount} skipped):{' '}
              {analysis.ingestionNotice.reasons.join(' ')}
            </span>
          </div>
        )}

        {/* Telemetry Summary Strip */}
        <div className="telemetry-strip">
          {[
            { label: 'Intel Score', val: `${analysis.stats.healthScore}/100`, color: 'var(--accent-cyan)' },
            { label: 'Files', val: String(analysis.stats.totalFiles), color: 'var(--ink-warm)' },
            { label: 'Total LOC', val: analysis.stats.totalLoc.toLocaleString(), color: 'var(--ink-warm)' },
            {
              label: 'Dead Signals',
              val: String(analysis.stats.deadFindingCount),
              color: analysis.stats.deadFindingCount > 0 ? 'var(--accent-amber)' : 'var(--ink-warm)',
            },
            {
              label: 'Cycles',
              val: String(analysis.stats.cycleCount),
              color: analysis.stats.cycleCount > 0 ? 'var(--accent-crimson)' : 'var(--accent-cyan)',
            },
            {
              label: 'Security',
              val: String(analysis.stats.securityFindingCount),
              color:
                analysis.stats.securityFindingCount > 0
                  ? 'var(--accent-crimson)'
                  : 'var(--ink-warm)',
            },
          ].map((stat) => (
            <div key={stat.label} className="telemetry-cell">
              <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.25rem' }}>
                {stat.label}
              </div>
              <div
                className="tabular-nums"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.35rem',
                  fontWeight: 600,
                  color: stat.color,
                }}
              >
                {stat.val}
              </div>
            </div>
          ))}
        </div>

        {/* Main Three-Pane Workbench */}
        <div className="workspace-grid">
          {/* Left Pane: File Tree & Filters */}
          <div className="workspace-pane">
            <div
              style={{
                padding: '0.75rem',
                borderBottom: '1px solid var(--rule-hairline)',
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  background: '#0B0C0E',
                  border: '1px solid var(--rule-hairline)',
                  padding: '0.45rem 0.65rem',
                  marginBottom: '0.65rem',
                }}
              >
                <Search size={14} color="var(--ink-muted)" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search path, fn, export..."
                  aria-label="Filter modules by path, function, or export"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--ink-warm)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.74rem',
                    width: '100%',
                    outline: 'none',
                  }}
                />
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {(
                  [
                    { id: 'all', label: `All (${filterCounts.all})` },
                    { id: 'dead', label: `Dead (${filterCounts.dead})` },
                    { id: 'cycles', label: `Cycles (${filterCounts.cycles})` },
                    { id: 'complex', label: `Complex (${filterCounts.complex})` },
                  ] as const
                ).map((f) => {
                  const active = filterMode === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeFilter(f.id)}
                      className="mono-meta"
                      style={{
                        background: active ? 'var(--ink-warm)' : 'transparent',
                        color: active ? 'var(--bg-obsidian)' : 'var(--ink-secondary)',
                        border: '1px solid var(--rule-hairline)',
                        padding: '0.3rem 0.55rem',
                        cursor: 'pointer',
                        fontSize: '0.67rem',
                        minHeight: '30px',
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ maxHeight: '560px', overflowY: 'auto', paddingBlock: '0.4rem' }}>
              <TreeBranch
                node={analysis.fileTree}
                depth={0}
                selectedNodeId={selectedModule?.id || null}
                filterMode={filterMode}
                searchTerm={searchLower}
                onSelectNode={onSelectNode}
              />
            </div>
          </div>

          {/* Center Pane: Analysis Views */}
          <div className="workspace-pane" style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
                padding: '0.55rem 0.85rem',
                borderBottom: '1px solid var(--rule-hairline)',
                background: 'var(--bg-graphite)',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                {tabs.map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTab(t.id)}
                      className="mono-meta"
                      style={{
                        background: active ? 'var(--accent-cyan-dim)' : 'transparent',
                        color: active ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
                        border: `1px solid ${active ? 'var(--accent-cyan)' : 'var(--rule-hairline)'}`,
                        padding: '0.3rem 0.58rem',
                        cursor: 'pointer',
                        minHeight: '30px',
                        fontSize: '0.64rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      {t.id === 'source' && <Code2 size={12} />}
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ flex: 1, minHeight: '510px', maxHeight: '610px', overflow: 'auto' }}>
              {activeTab === 'topology' && (
                <TopologyMap
                  analysis={analysis}
                  selectedNodeId={selectedModule?.id || null}
                  filterMode={filterMode}
                  onSelectNode={onSelectNode}
                />
              )}

              {activeTab === 'source' && selectedModule && (
                <pre
                  style={{
                    margin: 0,
                    padding: '1rem 1.15rem',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.78rem',
                    lineHeight: 1.6,
                    color: 'var(--ink-warm)',
                    background: '#090A0C',
                    minHeight: '100%',
                    overflowX: 'auto',
                  }}
                >
                  {selectedModule.content.split(/\r?\n/).map((line, i) => (
                    <div key={i} style={{ display: 'flex', gap: '1rem' }}>
                      <span
                        className="tabular-nums"
                        style={{
                          color: 'var(--ink-faint)',
                          minWidth: '2.2rem',
                          textAlign: 'right',
                          userSelect: 'none',
                        }}
                      >
                        {i + 1}
                      </span>
                      <span>{line || ' '}</span>
                    </div>
                  ))}
                </pre>
              )}

              {activeTab === 'xray' && (
                <XRayPanel analysis={analysis} onSelectNode={onSelectNode} />
              )}

              {activeTab === 'dead-code' && (
                <DeadCodePanel analysis={analysis} onSelectNodeAndSource={jumpToSource} />
              )}

              {activeTab === 'complexity' && (
                <ComplexityPanel analysis={analysis} onSelectNodeAndSource={jumpToSource} />
              )}

              {activeTab === 'impact' && (
                <ImpactPanel
                  analysis={analysis}
                  selectedNodeId={selectedModule?.id || null}
                  onSelectNode={onSelectNode}
                  onVisualizeImpact3D={onVisualizeImpact3D}
                />
              )}

              {activeTab === 'duplicates' && (
                <DuplicatesPanel analysis={analysis} onSelectNodeAndSource={jumpToSource} />
              )}

              {activeTab === 'security' && (
                <SecurityPanel analysis={analysis} onSelectNodeAndSource={jumpToSource} />
              )}

              {activeTab === 'history' && (
                <HistoryComparePanel
                  analysis={analysis}
                  snapshots={snapshots}
                  selectedBaselineId={selectedBaselineId}
                  baselineSnapshot={baselineSnapshot}
                  onSelectBaselineId={onSelectBaselineId}
                  onCompareGitHubRef={onCompareGitHubRef}
                  onClearHistory={onClearHistory}
                />
              )}

              {activeTab === 'report' && <ReportPanel analysis={analysis} />}
            </div>
          </div>

          {/* Right Pane: 10-Point Module Inspector */}
          <div className="workspace-pane" style={{ padding: '1rem', overflowY: 'auto', maxHeight: '660px' }}>
            {selectedModule ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* 1. File Information */}
                <div style={{ borderBottom: '1px solid var(--rule-hairline)', paddingBottom: '0.8rem' }}>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.25rem' }}>
                    MODULE INSPECTOR · {selectedModule.language}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      color: 'var(--ink-warm)',
                      wordBreak: 'break-all',
                      marginBottom: '0.5rem',
                    }}
                  >
                    {selectedModule.id}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    <span
                      className="mono-meta"
                      style={{
                        padding: '0.18rem 0.45rem',
                        border: '1px solid var(--rule-hairline)',
                        color: 'var(--ink-secondary)',
                        fontSize: '0.62rem',
                      }}
                    >
                      {selectedModule.layer} · depth {selectedModule.dependencyDepth}
                    </span>
                    {selectedModule.isHub && (
                      <span
                        className="mono-meta"
                        style={{
                          padding: '0.18rem 0.45rem',
                          border: '1px solid var(--accent-cyan)',
                          color: 'var(--accent-cyan)',
                          fontSize: '0.62rem',
                        }}
                      >
                        HUB
                      </span>
                    )}
                    {selectedModule.isDead && (
                      <span
                        className="mono-meta"
                        style={{
                          padding: '0.18rem 0.45rem',
                          background: 'var(--accent-amber-dim)',
                          border: '1px solid var(--accent-amber)',
                          color: 'var(--accent-amber)',
                          fontSize: '0.62rem',
                        }}
                      >
                        UNREACHABLE
                      </span>
                    )}
                    {selectedModule.inCycle && (
                      <span
                        className="mono-meta"
                        style={{
                          padding: '0.18rem 0.45rem',
                          background: 'var(--accent-crimson-dim)',
                          border: '1px solid var(--accent-crimson)',
                          color: 'var(--accent-crimson)',
                          fontSize: '0.62rem',
                        }}
                      >
                        IN CYCLE
                      </span>
                    )}
                  </div>
                </div>

                {/* 6. Complexity & Coupling Metrics */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                  <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.55rem' }}>
                    <div className="mono-meta" style={{ color: 'var(--ink-muted)', fontSize: '0.62rem' }}>Lines / Size</div>
                    <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 600 }}>
                      {selectedModule.loc}L · {(selectedModule.sizeBytes / 1024).toFixed(1)}KB
                    </div>
                  </div>
                  <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.55rem' }}>
                    <div className="mono-meta" style={{ color: 'var(--ink-muted)', fontSize: '0.62rem' }}>Cplx / Nesting</div>
                    <div
                      className="tabular-nums"
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '1.1rem',
                        fontWeight: 600,
                        color: selectedModule.complexity >= 35 ? 'var(--accent-amber)' : 'var(--ink-warm)',
                      }}
                    >
                      {selectedModule.complexity} · D{selectedModule.maxNesting}
                    </div>
                  </div>
                </div>

                {/* 2. Functions and Classes */}
                <div>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.35rem', fontSize: '0.64rem' }}>
                    FUNCTIONS ({selectedModule.functions.length}) · CLASSES ({selectedModule.classes.length})
                  </div>
                  {selectedModule.functions.length === 0 && selectedModule.classes.length === 0 ? (
                    <div className="mono-meta" style={{ color: 'var(--ink-faint)', fontSize: '0.66rem' }}>
                      No functions/classes extracted
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', maxHeight: '110px', overflowY: 'auto' }}>
                      {selectedModule.classes.map((c) => (
                        <div key={`cls-${c.name}:${c.line}`} className="mono-meta" style={{ fontSize: '0.66rem', color: 'var(--accent-cyan)', textTransform: 'none' }}>
                          class {c.name} (L{c.line}, {c.methodCount}m)
                        </div>
                      ))}
                      {selectedModule.functions.map((f) => (
                        <div key={`fn-${f.name}:${f.line}`} className="mono-meta" style={{ fontSize: '0.66rem', color: 'var(--ink-secondary)', textTransform: 'none' }}>
                          {f.name}() L{f.line} · cplx {f.complexity} · {f.loc}L
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Exports */}
                <div>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.35rem', fontSize: '0.64rem' }}>
                    EXPORTS ({selectedModule.exports.length}) · UNUSED ({selectedModule.deadExports.length})
                  </div>
                  {selectedModule.exports.length === 0 ? (
                    <div className="mono-meta" style={{ color: 'var(--ink-faint)', fontSize: '0.66rem' }}>No named exports</div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                      {selectedModule.exports.map((exp) => {
                        const isUnused = selectedModule.deadExports.includes(exp);
                        return (
                          <span
                            key={exp}
                            className="mono-meta"
                            style={{
                              padding: '0.18rem 0.42rem',
                              border: `1px solid ${isUnused ? 'var(--accent-amber)' : 'var(--rule-hairline)'}`,
                              color: isUnused ? 'var(--accent-amber)' : 'var(--ink-secondary)',
                              textTransform: 'none',
                              fontSize: '0.65rem',
                            }}
                          >
                            {exp}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4 & 5. Outbound / Inbound Dependencies */}
                <div>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.35rem', fontSize: '0.64rem' }}>
                    OUTBOUND ({selectedModule.imports.length}) · INBOUND ({selectedModule.importedBy.length}) · I={selectedModule.instability}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    {selectedModule.imports.map((dep) => (
                      <button
                        key={`out-${dep}`}
                        type="button"
                        onClick={() => onSelectNode(dep)}
                        style={{
                          background: 'transparent',
                          border: '1px solid var(--rule-hairline)',
                          padding: '0.28rem 0.5rem',
                          color: 'var(--accent-cyan)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.69rem',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        → {dep}
                      </button>
                    ))}
                    {selectedModule.importedBy.map((dep) => (
                      <button
                        key={`in-${dep}`}
                        type="button"
                        onClick={() => onSelectNode(dep)}
                        style={{
                          background: 'transparent',
                          border: '1px solid var(--rule-hairline)',
                          padding: '0.28rem 0.5rem',
                          color: 'var(--ink-warm)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.69rem',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        ← {dep}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 7 & 8. Dead Code & Security Findings for Module */}
                {(moduleDeadFindings.length > 0 || moduleSecurityFindings.length > 0) && (
                  <div style={{ borderTop: '1px solid var(--rule-hairline)', paddingTop: '0.65rem' }}>
                    <div className="mono-meta" style={{ color: 'var(--accent-amber)', marginBottom: '0.35rem', fontSize: '0.64rem' }}>
                      MODULE FINDINGS ({moduleDeadFindings.length + moduleSecurityFindings.length})
                    </div>
                    {moduleSecurityFindings.map((s) => (
                      <div key={s.id} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--accent-crimson)', marginBottom: '0.25rem' }}>
                        [{s.severity.toUpperCase()}] L{s.line}: {s.ruleId}
                      </div>
                    ))}
                    {moduleDeadFindings.map((d) => (
                      <div key={d.id} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--accent-amber)', marginBottom: '0.25rem' }}>
                        [{d.label}] L{d.line}: {d.symbol} ({d.kind})
                      </div>
                    ))}
                  </div>
                )}

                {/* 10. Source Code & Impact Navigation */}
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="arch-btn"
                    style={{ flex: 1, minHeight: '34px', padding: '0.3rem 0.55rem', fontSize: '0.66rem' }}
                    onClick={() => onChangeTab('source')}
                  >
                    View Source
                  </button>
                  <button
                    type="button"
                    className="arch-btn"
                    style={{ flex: 1, minHeight: '34px', padding: '0.3rem 0.55rem', fontSize: '0.66rem' }}
                    onClick={() => onChangeTab('impact')}
                  >
                    Simulate Impact
                  </button>
                </div>
              </div>
            ) : (
              <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>
                Select a module to inspect dependencies.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
