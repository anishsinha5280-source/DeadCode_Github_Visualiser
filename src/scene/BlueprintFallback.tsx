import type { RepoAnalysis } from '../engine/types';

export function BlueprintFallback({ analysis }: { analysis: RepoAnalysis }) {
  const nodes = analysis.nodes.slice(0, 36);
  const posMap = new Map<string, { x: number; y: number }>();
  nodes.forEach((n, idx) => {
    const x = 180 + ((n.position3D[0] + 7) / 14) * 640;
    const y = 110 + ((-n.position3D[1] + 4) / 8) * 380 + (idx % 3) * 8;
    posMap.set(n.id, { x, y });
  });

  return (
    <svg
      viewBox="0 0 1000 600"
      aria-label="2D architectural blueprint fallback"
      style={{ width: '100%', height: '100%', display: 'block', background: '#0B0C0E' }}
    >
      <defs>
        <pattern id="arch-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(242,239,232,0.05)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="1000" height="600" fill="url(#arch-grid)" />
      {analysis.edges.map((e) => {
        const a = posMap.get(e.source);
        const b = posMap.get(e.target);
        if (!a || !b) return null;
        return (
          <line
            key={e.id}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={e.isCycle ? '#FF5449' : 'rgba(56,232,255,0.28)'}
            strokeWidth={e.isCycle ? 1.5 : 0.9}
          />
        );
      })}
      {nodes.map((n) => {
        const p = posMap.get(n.id)!;
        const fill = n.inCycle ? '#FF5449' : n.isDead ? '#F5A623' : n.isEntry ? '#38E8FF' : '#E5E1D6';
        return (
          <g key={n.id} transform={`translate(${p.x}, ${p.y})`}>
            <polygon points="0,-7 7,0 0,7 -7,0" fill={fill} opacity={0.9} />
          </g>
        );
      })}
    </svg>
  );
}
