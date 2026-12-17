import React, { useMemo } from 'react';

const ROLE_PALETTE = {
  root: { fill: '#0c1421', stroke: 'rgba(56, 189, 248, 0.58)', badge: '#0284c7', label: 'ROOT' },
  blocker: { fill: '#180c11', stroke: 'rgba(244, 63, 94, 0.58)', badge: '#e11d48', label: 'BLOCKER' },
  impacted: { fill: '#16110a', stroke: 'rgba(245, 158, 11, 0.48)', badge: '#d97706', label: 'IMPACTED' },
  done: { fill: '#0a1612', stroke: 'rgba(16, 185, 129, 0.48)', badge: '#059669', label: 'VERIFIED' },
  subtask: { fill: '#10121e', stroke: 'rgba(129, 140, 248, 0.48)', badge: '#4f46e5', label: 'SUBTASK' },
  parent: { fill: '#141022', stroke: 'rgba(167, 139, 250, 0.5)', badge: '#7c3aed', label: 'PARENT EPIC' }
};

export default function BlastGraph({ graph, selectedNodeId, onSelectNode }) {
  const layout = useMemo(() => {
    if (!graph?.nodes?.length) return { nodes: [], edges: [], width: 820, height: 340 };

    const columns = new Map();
    for (const n of graph.nodes) {
      const col = Math.min(2, n.depth || 0);
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col).push(n);
    }

    const colX = [120, 410, 700];
    const maxRows = Math.max(
      1,
      columns.get(0)?.length || 1,
      columns.get(1)?.length || 1,
      columns.get(2)?.length || 1
    );
    const height = Math.max(330, maxRows * 96 + 52);
    const width = 820;

    const positionedMap = new Map();
    for (const [col, list] of columns.entries()) {
      const usableHeight = height - 34;
      const spacing = usableHeight / (list.length + 1);
      list.forEach((node, idx) => {
        positionedMap.set(node.id, {
          ...node,
          x: colX[col] || 700,
          y: Math.round(30 + spacing * (idx + 1))
        });
      });
    }

    const positionedEdges = graph.edges
      .map((edge) => {
        const from = positionedMap.get(edge.source);
        const to = positionedMap.get(edge.target);
        if (!from || !to) return null;
        return { ...edge, from, to };
      })
      .filter(Boolean);

    return {
      nodes: Array.from(positionedMap.values()),
      edges: positionedEdges,
      width,
      height
    };
  }, [graph]);

  return (
    <div className="graph-shell">
      <div className="graph-legend">
        <span className="legend-item"><i className="dot dot-root" /> Root</span>
        <span className="legend-item"><i className="dot dot-blocker" /> Blocker</span>
        <span className="legend-item"><i className="dot dot-impacted" /> Impacted</span>
        <span className="legend-item"><i className="dot dot-subtask" /> Subtask</span>
        <span className="legend-item"><i className="dot dot-parent" /> Epic</span>
        <span className="legend-item"><i className="dot dot-done" /> Verified</span>
        <span className="legend-hint">Click any node for details</span>
      </div>

      <svg
        className="blast-svg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="group"
        aria-label="Interactive Jira Dependency Map"
      >
        <defs>
          <pattern id="cg-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.85" fill="rgba(255, 255, 255, 0.065)" />
          </pattern>
          <filter id="cg-glow-sky" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker id="arrow-normal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(148, 163, 184, 0.55)" />
          </marker>
          <marker id="arrow-blocker" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f43f5e" />
          </marker>
        </defs>

        <rect width={layout.width} height={layout.height} rx="12" fill="url(#cg-dot-grid)" />

        {/* Depth lane dividers & headers */}
        <line x1="265" y1="32" x2="265" y2={layout.height - 12} stroke="rgba(255, 255, 255, 0.06)" strokeDasharray="3 5" />
        <line x1="555" y1="32" x2="555" y2={layout.height - 12} stroke="rgba(255, 255, 255, 0.06)" strokeDasharray="3 5" />
        <text x="120" y="22" textAnchor="middle" className="lane-label">ORIGIN CHANGE</text>
        <text x="410" y="22" textAnchor="middle" className="lane-label">DEPTH 1 · DIRECT BLAST</text>
        <text x="700" y="22" textAnchor="middle" className="lane-label">DEPTH 2 · RIPPLE IMPACT</text>

        {layout.nodes.length <= 1 && (
          <text x="555" y={Math.round(layout.height / 2)} textAnchor="middle" className="empty-graph-hint">
            No downstream dependencies or upstream blockers detected.
          </text>
        )}

        {layout.edges.map((e) => {
          const x1 = e.from.x + 92;
          const y1 = e.from.y;
          const x2 = e.to.x - 96;
          const y2 = e.to.y;
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const pathD = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
          const isRipple = (e.from.depth || 0) >= 1 || (e.to.depth || 0) >= 2;

          return (
            <g key={e.id}>
              <path
                d={pathD}
                fill="none"
                stroke={e.isBlocker ? '#f43f5e' : (isRipple ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.48)')}
                strokeWidth={e.isBlocker ? 2 : 1.4}
                strokeDasharray={e.isBlocker ? '6 4' : (isRipple ? '2 4' : undefined)}
                className={e.isBlocker ? 'edge-blocker-flow' : undefined}
                markerEnd={e.isBlocker ? 'url(#arrow-blocker)' : 'url(#arrow-normal)'}
              />
              <rect
                x={mx - 45}
                y={my - 10}
                width="90"
                height="18"
                rx="6"
                fill="#0b0e14"
                stroke={e.isBlocker ? 'rgba(244,63,94,0.4)' : 'rgba(255,255,255,0.09)'}
              />
              <text x={mx} y={my + 2.5} textAnchor="middle" className={e.isBlocker ? 'edge-label edge-label-danger' : 'edge-label'}>
                {e.relation.slice(0, 14)}
              </text>
            </g>
          );
        })}

        {layout.nodes.map((node) => {
          let palette = ROLE_PALETTE.impacted;
          if (node.role === 'root') palette = ROLE_PALETTE.root;
          else if (node.isDone) palette = ROLE_PALETTE.done;
          else if (node.role === 'blocker') palette = ROLE_PALETTE.blocker;
          else if (node.role === 'parent') palette = ROLE_PALETTE.parent;
          else if (node.role === 'subtask') palette = ROLE_PALETTE.subtask;

          const isSelected = selectedNodeId === node.id;

          return (
            <g
              key={node.id}
              transform={`translate(${node.x - 92}, ${node.y - 34})`}
              onClick={() => onSelectNode(node)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectNode(node);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`${node.key}: ${node.summary} (${palette.label})`}
              className="graph-node"
              filter={isSelected ? 'url(#cg-glow-sky)' : undefined}
              style={{ cursor: 'pointer' }}
            >
              <rect
                width="184"
                height="68"
                rx="12"
                fill={palette.fill}
                stroke={isSelected ? '#38bdf8' : palette.stroke}
                strokeWidth={isSelected ? 2 : 1.2}
              />
              <line x1="14" y1="1" x2="170" y2="1" stroke="rgba(255, 255, 255, 0.14)" strokeWidth="1" />
              <rect x="10" y="9" width="68" height="19" rx="5" fill={palette.badge} />
              <text x="44" y="21.5" textAnchor="middle" className="node-key">
                {node.key}
              </text>
              <text x="174" y="21" textAnchor="end" className="node-status">
                {node.status.length > 14 ? `${node.status.slice(0, 13)}…` : node.status}
              </text>
              <text x="10" y="43" className="node-title">
                {node.summary.length > 25 ? `${node.summary.slice(0, 24)}…` : node.summary}
              </text>
              <text x="10" y="58" className="node-team">
                {(node.teams?.[0] || node.projectKey).slice(0, 22)}
              </text>
              <text x="174" y="58" textAnchor="end" className="node-role-tag">
                {palette.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
