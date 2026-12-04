import { useMemo } from 'react';
import type { ArchitecturalLayer, ModuleNode, RepoAnalysis } from '../engine/types';

interface TopologyMapProps {
  analysis: RepoAnalysis;
  selectedNodeId: string | null;
  filterMode: 'all' | 'dead' | 'cycles' | 'complex';
  onSelectNode: (id: string) => void;
}

const LAYER_ORDER: ArchitecturalLayer[] = [
  'entry',
  'orchestration',
  'domain',
  'utility',
  'orphan',
];

const LAYER_LABELS: Record<ArchitecturalLayer, string> = {
  entry: 'ENTRY',
  orchestration: 'ORCHESTRATION',
  domain: 'DOMAIN',
  utility: 'UTILITY',
  orphan: 'DEAD / ORPHAN',
};

export function TopologyMap({
  analysis,
  selectedNodeId,
  filterMode,
  onSelectNode,
}: TopologyMapProps) {
  const width = 920;
  const height = 560;

  const { positioned, posById } = useMemo(() => {
    const buckets: Record<ArchitecturalLayer, ModuleNode[]> = {
      entry: [],
      orchestration: [],
      domain: [],
      utility: [],
      orphan: [],
    };
    analysis.nodes.forEach((n) => buckets[n.layer].push(n));

    const pos = new Map<string, { x: number; y: number; node: ModuleNode }>();
    const list: Array<{ x: number; y: number; node: ModuleNode }> = [];

    LAYER_ORDER.forEach((layer, rowIdx) => {
      const group = buckets[layer];
      const y = 64 + rowIdx * 108;
      const count = group.length;
      group.forEach((node, idx) => {
        const span = width - 190;
        const x =
          count === 1
            ? 145 + span * 0.5
            : 145 + (idx / Math.max(1, count - 1)) * span;
        const entry = { x, y, node };
        pos.set(node.id, entry);
        list.push(entry);
      });
    });

    return { positioned: list, posById: pos };
  }, [analysis.nodes]);

  const activeNet = useMemo(() => {
    if (!selectedNodeId) return null;
    const mod = analysis.nodes.find((n) => n.id === selectedNodeId);
    if (!mod) return null;
    return new Set([selectedNodeId, ...mod.imports, ...mod.importedBy]);
  }, [selectedNodeId, analysis.nodes]);

  const matchesFilter = (n: ModuleNode) =>
    filterMode === 'all' ||
    (filterMode === 'dead' && n.isDead) ||
    (filterMode === 'cycles' && n.inCycle) ||
    (filterMode === 'complex' && n.complexity >= 35);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: '460px',
        background: '#0A0B0D',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Dependency topology diagram for ${analysis.repoName}`}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <defs>
          <marker
            id="arrow-cyan"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#38E8FF" />
          </marker>
          <marker
            id="arrow-crimson"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#FF5449" />
          </marker>
        </defs>

        {/* Horizontal architectural strata bands */}
        {LAYER_ORDER.map((layer, idx) => {
          const y = 64 + idx * 108;
          return (
            <g key={layer}>
              <line
                x1={16}
                y1={y}
                x2={width - 16}
                y2={y}
                stroke="rgba(242, 239, 232, 0.06)"
                strokeDasharray="3 5"
              />
              <text
                x={20}
                y={y - 10}
                fill={layer === 'orphan' ? '#F5A623' : '#706D65'}
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.08em"
              >
                {LAYER_LABELS[layer]}
              </text>
            </g>
          );
        })}

        {/* Directed Edges */}
        {analysis.edges.map((edge) => {
          const s = posById.get(edge.source);
          const t = posById.get(edge.target);
          if (!s || !t) return null;

          const touchesSelected =
            selectedNodeId && (edge.source === selectedNodeId || edge.target === selectedNodeId);
          const dimmed = selectedNodeId && !touchesSelected;

          const dy = t.y - s.y;
          const ctrlOffset = Math.abs(dy) < 20 ? -42 : dy * 0.45;
          const d =
            Math.abs(dy) < 20
              ? `M ${s.x} ${s.y} Q ${(s.x + t.x) / 2} ${s.y + ctrlOffset} ${t.x} ${t.y}`
              : `M ${s.x} ${s.y} C ${s.x} ${s.y + ctrlOffset}, ${t.x} ${t.y - ctrlOffset}, ${t.x} ${t.y}`;

          const stroke = edge.isCycle
            ? '#FF5449'
            : touchesSelected
              ? '#38E8FF'
              : 'rgba(168, 164, 155, 0.24)';

          return (
            <path
              key={edge.id}
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={touchesSelected || edge.isCycle ? 1.6 : 0.9}
              opacity={dimmed && !edge.isCycle ? 0.16 : touchesSelected ? 0.95 : 0.65}
              markerEnd={
                touchesSelected
                  ? edge.isCycle
                    ? 'url(#arrow-crimson)'
                    : 'url(#arrow-cyan)'
                  : undefined
              }
            />
          );
        })}

        {/* Module Nodes */}
        {positioned.map(({ x, y, node }) => {
          const isSelected = node.id === selectedNodeId;
          const inNet = activeNet ? activeNet.has(node.id) : true;
          const filterMatch = matchesFilter(node);
          const radius = 5 + Math.min(7, node.complexity / 12);
          const fill = isSelected
            ? '#38E8FF'
            : node.inCycle
              ? '#FF5449'
              : node.isDead
                ? '#F5A623'
                : node.isEntry
                  ? '#38E8FF'
                  : '#E5E1D6';

          return (
            <g
              key={node.id}
              transform={`translate(${x}, ${y})`}
              onClick={() => onSelectNode(node.id)}
              style={{
                cursor: 'pointer',
                opacity: !filterMatch ? 0.2 : inNet ? 1 : 0.28,
              }}
            >
              {isSelected && (
                <circle
                  r={radius + 6}
                  fill="none"
                  stroke="#38E8FF"
                  strokeWidth={1.2}
                />
              )}
              <circle
                r={radius}
                fill={fill}
                stroke="#0B0C0E"
                strokeWidth={1.5}
              />
              <text
                y={radius + 13}
                textAnchor="middle"
                fill={isSelected ? '#38E8FF' : '#D4D0C7'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {node.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
