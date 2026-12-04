import { useMemo, useRef, useState, type InputHTMLAttributes } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  FileCode,
  Folder,
  FolderUp,
  Search,
} from 'lucide-react';
import type { FileTreeNode, ModuleNode, RawSourceFile, RepoAnalysis } from '../engine/types';
import { readFileList } from '../engine/fileLoader';
import { SAMPLE_REPOSITORIES } from '../engine/sampleRepos';
import { TopologyMap } from './TopologyMap';

interface AnalysisWorkspaceProps {
  analysis: RepoAnalysis;
  activeSampleId: string | null;
  selectedNodeId: string | null;
  filterMode: 'all' | 'dead' | 'cycles' | 'complex';
  onSelectNode: (id: string) => void;
  onChangeFilter: (filter: 'all' | 'dead' | 'cycles' | 'complex') => void;
  onAnalyzeFiles: (files: RawSourceFile[], repoName?: string) => void;
  onSelectSample: (sampleId: string) => void;
  onFocus3DOrbit: () => void;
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
      mod.exports.some((ex) => ex.toLowerCase().includes(searchTerm));
    const matchesFilter =
      filterMode === 'all' ||
      (filterMode === 'dead' && mod.isDead) ||
      (filterMode === 'cycles' && mod.inCycle) ||
      (filterMode === 'complex' && mod.complexity >= 35);

    if (!matchesSearch || !matchesFilter) return null;

    const isSelected = mod.id === selectedNodeId;
    const statusDot = mod.inCycle
      ? 'var(--accent-crimson)'
      : mod.isDead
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
  onSelectNode,
  onChangeFilter,
  onAnalyzeFiles,
  onSelectSample,
  onFocus3DOrbit,
}: AnalysisWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [centerTab, setCenterTab] = useState<'topology' | 'source'>('topology');
  const folderRef = useRef<HTMLInputElement>(null);

  const selectedModule: ModuleNode | null = useMemo(() => {
    if (!selectedNodeId) return analysis.nodes[0] || null;
    return analysis.nodes.find((n) => n.id === selectedNodeId) || analysis.nodes[0] || null;
  }, [selectedNodeId, analysis.nodes]);

  const filterCounts = useMemo(
    () => ({
      all: analysis.nodes.length,
      dead: analysis.nodes.filter((n) => n.isDead).length,
      cycles: analysis.nodes.filter((n) => n.inCycle).length,
      complex: analysis.nodes.filter((n) => n.complexity >= 35).length,
    }),
    [analysis.nodes],
  );

  const handleFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = await readFileList(e.target.files);
    if (files.length > 0) onAnalyzeFiles(files);
    e.target.value = '';
  };

  const folderAttrs = {
    webkitdirectory: '',
    directory: '',
  } as InputHTMLAttributes<HTMLInputElement>;

  const searchLower = search.trim().toLowerCase();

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
            marginBottom: '1.75rem',
          }}
        >
          <div>
            <span className="mono-meta" style={{ color: 'var(--accent-cyan)', display: 'block', marginBottom: '0.5rem' }}>
              INTERACTIVE REPOSITORY EXPLORER
            </span>
            <h2 className="display-section" style={{ fontSize: 'clamp(1.85rem, 3.3vw, 2.85rem)' }}>
              {analysis.repoName}
            </h2>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
            <input
              ref={folderRef}
              type="file"
              multiple
              {...folderAttrs}
              style={{ display: 'none' }}
              onChange={handleFolderUpload}
              aria-label="Upload folder in workspace"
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
              style={{ minHeight: '38px', padding: '0.4rem 0.9rem' }}
            >
              <FolderUp size={14} />
              Load Folder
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

        {/* Telemetry Summary Strip */}
        <div className="telemetry-strip">
          {[
            { label: 'Health Index', val: `${analysis.stats.healthScore}/100`, color: 'var(--accent-cyan)' },
            { label: 'Modules', val: String(analysis.stats.totalFiles), color: 'var(--ink-warm)' },
            { label: 'Total LOC', val: analysis.stats.totalLoc.toLocaleString(), color: 'var(--ink-warm)' },
            {
              label: 'Dead Modules',
              val: String(analysis.stats.deadModuleCount),
              color: analysis.stats.deadModuleCount > 0 ? 'var(--accent-amber)' : 'var(--ink-warm)',
            },
            {
              label: 'Cycles',
              val: String(analysis.stats.cycleCount),
              color: analysis.stats.cycleCount > 0 ? 'var(--accent-crimson)' : 'var(--accent-cyan)',
            },
            { label: 'Avg Complexity', val: String(analysis.stats.avgComplexity), color: 'var(--ink-warm)' },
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
                  placeholder="Filter path or export..."
                  aria-label="Filter modules by path or export"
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

            <div style={{ maxHeight: '510px', overflowY: 'auto', paddingBlock: '0.4rem' }}>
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

          {/* Center Pane: Topology Map / Source Code */}
          <div className="workspace-pane" style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.55rem 0.9rem',
                borderBottom: '1px solid var(--rule-hairline)',
                background: 'var(--bg-graphite)',
              }}
            >
              <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => setCenterTab('topology')}
                  className="mono-meta"
                  style={{
                    background: centerTab === 'topology' ? 'var(--accent-cyan-dim)' : 'transparent',
                    color: centerTab === 'topology' ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
                    border: `1px solid ${centerTab === 'topology' ? 'var(--accent-cyan)' : 'var(--rule-hairline)'}`,
                    padding: '0.35rem 0.7rem',
                    cursor: 'pointer',
                    minHeight: '32px',
                  }}
                >
                  Topology Map
                </button>
                <button
                  type="button"
                  onClick={() => setCenterTab('source')}
                  className="mono-meta"
                  style={{
                    background: centerTab === 'source' ? 'var(--accent-cyan-dim)' : 'transparent',
                    color: centerTab === 'source' ? 'var(--accent-cyan)' : 'var(--ink-secondary)',
                    border: `1px solid ${centerTab === 'source' ? 'var(--accent-cyan)' : 'var(--rule-hairline)'}`,
                    padding: '0.35rem 0.7rem',
                    cursor: 'pointer',
                    minHeight: '32px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <Code2 size={13} />
                  Source Code
                </button>
              </div>

              <span
                className="mono-meta"
                style={{
                  color: 'var(--ink-muted)',
                  minWidth: 0,
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={selectedModule?.id}
              >
                {selectedModule ? selectedModule.id : 'SELECT A MODULE'}
              </span>
            </div>

            <div style={{ flex: 1, minHeight: '470px', overflow: 'auto' }}>
              {centerTab === 'topology' ? (
                <TopologyMap
                  analysis={analysis}
                  selectedNodeId={selectedModule?.id || null}
                  filterMode={filterMode}
                  onSelectNode={onSelectNode}
                />
              ) : selectedModule ? (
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
              ) : null}
            </div>
          </div>

          {/* Right Pane: Module Telemetry Inspector */}
          <div className="workspace-pane" style={{ padding: '1rem', overflowY: 'auto', maxHeight: '580px' }}>
            {selectedModule ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ borderBottom: '1px solid var(--rule-hairline)', paddingBottom: '0.85rem' }}>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.3rem' }}>
                    MODULE INSPECTOR
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      color: 'var(--ink-warm)',
                      wordBreak: 'break-all',
                      marginBottom: '0.6rem',
                    }}
                  >
                    {selectedModule.id}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <span
                      className="mono-meta"
                      style={{
                        padding: '0.2rem 0.5rem',
                        border: '1px solid var(--rule-hairline)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {selectedModule.layer}
                    </span>
                    {selectedModule.isDead && (
                      <span
                        className="mono-meta"
                        style={{
                          padding: '0.2rem 0.5rem',
                          background: 'var(--accent-amber-dim)',
                          border: '1px solid var(--accent-amber)',
                          color: 'var(--accent-amber)',
                        }}
                      >
                        DEAD / UNREACHABLE
                      </span>
                    )}
                    {selectedModule.inCycle && (
                      <span
                        className="mono-meta"
                        style={{
                          padding: '0.2rem 0.5rem',
                          background: 'var(--accent-crimson-dim)',
                          border: '1px solid var(--accent-crimson)',
                          color: 'var(--accent-crimson)',
                        }}
                      >
                        IN CYCLE
                      </span>
                    )}
                  </div>
                </div>

                {/* Metrics */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.65rem' }}>
                    <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>Lines</div>
                    <div className="tabular-nums" style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 600 }}>
                      {selectedModule.loc}
                    </div>
                  </div>
                  <div style={{ border: '1px solid var(--rule-hairline)', padding: '0.65rem' }}>
                    <div className="mono-meta" style={{ color: 'var(--ink-muted)' }}>Complexity</div>
                    <div
                      className="tabular-nums"
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '1.3rem',
                        fontWeight: 600,
                        color: selectedModule.complexity >= 35 ? 'var(--accent-amber)' : 'var(--ink-warm)',
                      }}
                    >
                      {selectedModule.complexity}
                    </div>
                  </div>
                </div>

                {/* Dead Exports */}
                <div>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
                    EXPORTS ({selectedModule.exports.length}) · DEAD ({selectedModule.deadExports.length})
                  </div>
                  {selectedModule.exports.length === 0 ? (
                    <div className="mono-meta" style={{ color: 'var(--ink-faint)' }}>No named exports</div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {selectedModule.exports.map((exp) => {
                        const isUnused = selectedModule.deadExports.includes(exp);
                        return (
                          <span
                            key={exp}
                            className="mono-meta"
                            style={{
                              padding: '0.22rem 0.48rem',
                              border: `1px solid ${isUnused ? 'var(--accent-amber)' : 'var(--rule-hairline)'}`,
                              color: isUnused ? 'var(--accent-amber)' : 'var(--ink-secondary)',
                              textTransform: 'none',
                            }}
                          >
                            {exp}
                            {isUnused ? ' (unused)' : ''}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Outbound Imports */}
                <div>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
                    IMPORTS ({selectedModule.imports.length})
                  </div>
                  {selectedModule.imports.length === 0 ? (
                    <div className="mono-meta" style={{ color: 'var(--ink-faint)' }}>Leaf module (0 internal imports)</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      {selectedModule.imports.map((dep) => (
                        <button
                          key={dep}
                          type="button"
                          onClick={() => onSelectNode(dep)}
                          style={{
                            background: 'transparent',
                            border: '1px solid var(--rule-hairline)',
                            padding: '0.35rem 0.55rem',
                            color: 'var(--accent-cyan)',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.72rem',
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          → {dep}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Inbound Dependents */}
                <div>
                  <div className="mono-meta" style={{ color: 'var(--ink-muted)', marginBottom: '0.45rem' }}>
                    IMPORTED BY ({selectedModule.importedBy.length})
                  </div>
                  {selectedModule.importedBy.length === 0 ? (
                    <div className="mono-meta" style={{ color: selectedModule.isDead ? 'var(--accent-amber)' : 'var(--ink-faint)' }}>
                      {selectedModule.isEntry ? 'Root Entrypoint' : 'No inbound references'}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      {selectedModule.importedBy.map((dep) => (
                        <button
                          key={dep}
                          type="button"
                          onClick={() => onSelectNode(dep)}
                          style={{
                            background: 'transparent',
                            border: '1px solid var(--rule-hairline)',
                            padding: '0.35rem 0.55rem',
                            color: 'var(--ink-warm)',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.72rem',
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          ← {dep}
                        </button>
                      ))}
                    </div>
                  )}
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
