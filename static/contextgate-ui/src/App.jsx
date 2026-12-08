import React, { useEffect, useState } from 'react';
import BlastGraph from './BlastGraph.jsx';
import { fetchContextOverview, generateAuditDossier, fetchAuditHistory } from './bridge.js';

function ScoreGauge({ score, verdictTone }) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference;

  const toneColor = {
    success: '#10b981',
    warning: '#f59e0b',
    danger: '#f43f5e'
  }[verdictTone] || '#38bdf8';

  return (
    <div className="gauge-wrap">
      <svg width="132" height="132" viewBox="0 0 132 132">
        <circle cx="66" cy="66" r={radius} fill="none" stroke="#182238" strokeWidth="10" />
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke={toneColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 66 66)"
          style={{
            transition: 'stroke-dashoffset 0.45s ease, stroke 0.25s ease',
            filter: `drop-shadow(0 0 8px ${toneColor}55)`
          }}
        />
        <text x="66" y="64" textAnchor="middle" className="gauge-value">{score}</text>
        <text x="66" y="83" textAnchor="middle" className="gauge-sub">/ 100</text>
      </svg>
    </div>
  );
}

export default function App() {
  const [overview, setOverview] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedNode, setSelectedNode] = useState(null);
  const [useDemo, setUseDemo] = useState(false);
  const [dossier, setDossier] = useState(null);
  const [auditHistory, setAuditHistory] = useState([]);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchContextOverview({ useDemo }),
      fetchAuditHistory()
    ])
      .then(([res, history]) => {
        if (!active) return;
        setOverview(res);
        setAuditHistory(Array.isArray(history) ? history : []);
        setSelectedIndex(0);
        setSelectedNode(res.items?.[0]?.blastGraph?.nodes?.[0] || null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [useDemo]);

  const current = overview?.items?.[selectedIndex] || null;

  const handleSelectRelease = (idx) => {
    setSelectedIndex(idx);
    const nextItem = overview?.items?.[idx];
    setSelectedNode(nextItem?.blastGraph?.nodes?.[0] || null);
    setDossier(null);
    setCopied(false);
  };

  const handleExportDossier = async () => {
    if (!current) return;
    setExporting(true);
    setCopied(false);
    try {
      const result = await generateAuditDossier(current);
      setDossier(result);
      setAuditHistory((prev) => [
        {
          snapshotId: result.snapshotId,
          issueKey: result.issueKey,
          score: result.score,
          verdict: result.verdict,
          generatedAt: result.generatedAt,
          mode: result.mode
        },
        ...prev.filter((h) => h.snapshotId !== result.snapshotId)
      ].slice(0, 6));
    } finally {
      setExporting(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!dossier?.markdown) return;
    try {
      await navigator.clipboard.writeText(dossier.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const handleDownloadMarkdown = () => {
    if (!dossier) return;
    const blob = new Blob([dossier.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dossier.snapshotId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="app-shell">
        <div className="loading-card">
          <div className="spinner" />
          <span>Calculating deterministic release blast radius &amp; governance gates…</span>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="app-shell">
        <div className="empty-card">
          <h2>No issues found in this project</h2>
          <p>Switch to Fintech Sandbox mode to inspect a full payment settlement change scenario.</p>
          <button className="btn-primary" onClick={() => setUseDemo(true)}>Load Fintech Sandbox</button>
        </div>
      </div>
    );
  }

  const { issue, blastGraph, confidence } = current;
  const activeNode = selectedNode || blastGraph.nodes[0];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">CG</div>
          <div>
            <div className="brand-title">
              ContextGate
              <span className={`pill ${current.mode === 'live' ? 'pill-live' : 'pill-mode'}`}>
                {current.mode === 'live' ? '● LIVE JIRA + CONFLUENCE' : '◆ FINTECH SANDBOX'}
              </span>
              <span className="pill pill-domain">REGULATED RELEASE GATE</span>
            </div>
            <div className="brand-sub">
              Release Intelligence, Blast-Radius &amp; Audit Traceability · <strong>{overview.projectName}</strong>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            className="btn-ghost"
            onClick={() => setUseDemo((v) => !v)}
            title="Toggle between live Jira project data and built-in Fintech demo dataset"
          >
            {useDemo ? '← Back to Live Jira' : 'Load Fintech Sandbox'}
          </button>
          <button className="btn-primary" onClick={handleExportDossier} disabled={exporting}>
            {exporting ? 'Signing Snapshot…' : 'Generate Audit Dossier'}
          </button>
        </div>
      </header>

      {/* Release Switcher */}
      {overview.items.length > 1 && (
        <div className="release-tabs">
          {overview.items.map((item, idx) => (
            <button
              key={item.issue.key}
              className={`release-tab ${idx === selectedIndex ? 'active' : ''}`}
              onClick={() => handleSelectRelease(idx)}
            >
              <span className={`tab-dot tone-dot-${item.confidence.verdictTone}`} />
              <span className="mono tab-key">{item.issue.key}</span>
              <span className="tab-summary">{item.issue.summary}</span>
              <span className={`score-chip tone-${item.confidence.verdictTone}`}>
                {item.confidence.score}/100
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Hero KPI Row */}
      <section className="hero-grid">
        <div className={`card kpi-confidence card-accent-${confidence.verdictTone}`}>
          <ScoreGauge score={confidence.score} verdictTone={confidence.verdictTone} />
          <div className="kpi-copy">
            <div className="eyebrow">EXPLAINABLE RELEASE CONFIDENCE</div>
            <div className={`verdict-badge tone-${confidence.verdictTone}`}>
              {confidence.verdict}
            </div>
            <p className="kpi-note">{confidence.formulaNote}</p>
          </div>
        </div>

        <div className="card kpi-stat card-accent-info">
          <div className="eyebrow">BLAST-RADIUS FOOTPRINT</div>
          <div className="stat-row">
            <div className="stat-big">{blastGraph.metrics.totalNodes}</div>
            <div className="stat-meta">
              <div><strong>{blastGraph.metrics.directNeighbors}</strong> direct links · <strong>{blastGraph.metrics.transitiveNodes}</strong> ripple nodes</div>
              <div><strong>{blastGraph.metrics.impactedTeamCount}</strong> impacted teams/components · <strong>{blastGraph.metrics.crossProjectCount}</strong> cross-project</div>
            </div>
          </div>
          <div className="chip-row">
            {blastGraph.metrics.impactedTeams.slice(0, 4).map((t) => (
              <span key={t} className="tag-chip">{t}</span>
            ))}
          </div>
        </div>

        <div className={`card kpi-stat ${confidence.criticalRiskCount > 0 ? 'card-accent-danger' : 'card-accent-success'}`}>
          <div className="eyebrow">GOVERNANCE &amp; SPEC DRIFT</div>
          <div className="stat-row">
            <div className={`stat-big ${confidence.criticalRiskCount > 0 ? 'text-danger' : 'text-success'}`}>
              {confidence.criticalRiskCount}
            </div>
            <div className="stat-meta">
              <div><strong>{blastGraph.metrics.openBlockerCount}</strong> open blocking issue(s)</div>
              <div>
                Confluence Spec:{' '}
                <span className={`drift-pill drift-${confidence.driftReport.status}`}>
                  {confidence.driftReport.status}
                </span>
              </div>
            </div>
          </div>
          <div className="kpi-note">
            Owner: <strong>{issue.assignee || 'Unassigned'}</strong> · Priority: <strong>{issue.priority || 'Standard'}</strong>
          </div>
        </div>
      </section>

      {/* Main Workspace Split */}
      <section className="main-grid">
        <div className="card panel-graph">
          <div className="panel-head">
            <div>
              <h2>Live Dependency &amp; Blast-Radius Graph</h2>
              <p className="panel-sub">Click any Jira node to inspect downstream team impact and blocker status.</p>
            </div>
            <span className="mono badge-outline">{issue.key}</span>
          </div>

          <BlastGraph
            graph={blastGraph}
            selectedNodeId={activeNode?.id}
            onSelectNode={setSelectedNode}
          />

          {activeNode && (
            <div className="node-inspector">
              <div className="inspector-top">
                <div>
                  <span className="mono inspector-key">{activeNode.key}</span>
                  <strong>{activeNode.summary}</strong>
                </div>
                <span className="tag-chip">{activeNode.issueType || 'Issue'}</span>
              </div>
              <div className="inspector-meta">
                <span>Role: <b>{activeNode.role.toUpperCase()}</b></span>
                <span>Status: <b>{activeNode.status}</b></span>
                <span>Priority: <b>{activeNode.priority || 'Standard'}</b></span>
                <span>Owner: <b>{activeNode.assignee || 'Unassigned'}</b></span>
                <span>Teams: <b>{activeNode.teams.join(', ')}</b></span>
              </div>
            </div>
          )}
        </div>

        <div className="card panel-pillars">
          <div className="panel-head">
            <div>
              <h2>Deterministic Score Breakdown</h2>
              <p className="panel-sub">Every point is mathematically traced to Jira &amp; Confluence evidence.</p>
            </div>
            <span className="mono badge-outline">{confidence.score}/100</span>
          </div>

          <div className="pillars-list">
            {confidence.pillars.map((pillar) => {
              const pct = Math.round((pillar.earned / pillar.max) * 100);
              return (
                <div key={pillar.id} className="pillar-item">
                  <div className="pillar-top">
                    <span className="pillar-name">{pillar.label}</span>
                    <div className="pillar-right">
                      <span className={`pillar-state state-${pillar.status}`}>
                        {pillar.status.toUpperCase()}
                      </span>
                      <span className="mono pillar-score">{pillar.earned}/{pillar.max}</span>
                    </div>
                  </div>
                  <div className="bar-track">
                    <div className={`bar-fill bar-${pillar.status}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="pillar-reason">{pillar.rationale}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom Row: Confluence Spec Traceability & Actionable Gates */}
      <section className="bottom-grid">
        <div className="card">
          <div className="panel-head">
            <div>
              <h2>Confluence Spec &amp; ADR Drift Control</h2>
              <p className="panel-sub">Detects technical specifications edited after Jira development started.</p>
            </div>
          </div>

          {confidence.driftReport.pages.length === 0 ? (
            <div className="empty-inline">
              No Confluence page linked to <span className="mono">{issue.key}</span>. Link an ADR or Runbook to unlock Spec Alignment points.
            </div>
          ) : (
            <div className="spec-list">
              {confidence.driftReport.pages.map((page) => (
                <div key={page.id} className="spec-row">
                  <div>
                    <div className="spec-title">{page.title}</div>
                    <div className="spec-meta">
                      v{page.version} · Author: {page.author} · Updated: {page.lastUpdated ? page.lastUpdated.slice(0, 16).replace('T', ' ') : 'N/A'} UTC
                    </div>
                    <div className="spec-detail">{page.driftDetail}</div>
                  </div>
                  <span className={`drift-pill drift-${page.driftState}`}>{page.driftState}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="panel-head">
            <div>
              <h2>Missing Gates &amp; Evidence Checklist</h2>
              <p className="panel-sub">Deterministic blockers that must be resolved before release sign-off.</p>
            </div>
          </div>

          {confidence.missingEvidence.length === 0 ? (
            <div className="success-inline">
              All deterministic governance, dependency, and evidence gates are satisfied.
            </div>
          ) : (
            <div className="evidence-list">
              {confidence.missingEvidence.map((item, i) => (
                <div key={`${item.ref}-${i}`} className="evidence-row">
                  <span className={`sev-badge sev-${item.severity}`}>{item.severity}</span>
                  <div>
                    <div className="evidence-cat">{item.category} <span className="mono">({item.ref})</span></div>
                    <div className="evidence-msg">{item.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Atlassian Ecosystem Integrations: Teamwork Graph + Rovo MCP */}
      <section className="bottom-grid">
        <div className="card">
          <div className="panel-head">
            <div>
              <h2>Teamwork Graph Context</h2>
              <p className="panel-sub">Organizational ownership &amp; collaborator graph via <span className="mono">requestTeamworkGraph()</span>.</p>
            </div>
            <span className={`drift-pill ${current.teamworkContext?.available ? 'drift-ALIGNED' : 'drift-STALE'}`}>
              {current.teamworkContext?.available ? 'LIVE GRAPH' : 'FALLBACK'}
            </span>
          </div>
          <div className="ecosystem-body">
            <p className="kpi-note">{current.teamworkContext?.note || 'Organizational context loaded from Jira ownership.'}</p>
            <div className="chip-row">
              {(current.teamworkContext?.relatedPeople?.length
                ? current.teamworkContext.relatedPeople
                : (current.teamworkContext?.teams || blastGraph.metrics.impactedTeams)
              ).map((person) => (
                <span key={person} className="tag-chip">{person}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="panel-head">
            <div>
              <h2>Atlassian Rovo MCP Server</h2>
              <p className="panel-sub">Deterministic tools exposed via <span className="mono">rovo:mcp</span> for external AI agents.</p>
            </div>
            <span className="drift-pill drift-ALIGNED">3 MCP TOOLS</span>
          </div>
          <div className="mcp-tools">
            <div className="mcp-row">
              <span className="mono mcp-name">analyze-release-blast-radius</span>
              <span className="mcp-desc">Score (0–100), open blockers &amp; team footprint</span>
            </div>
            <div className="mcp-row">
              <span className="mono mcp-name">check-confluence-spec-drift</span>
              <span className="mcp-desc">Spec version vs Jira update drift status</span>
            </div>
            <div className="mcp-row">
              <span className="mono mcp-name">generate-audit-dossier</span>
              <span className="mcp-desc">Signed SHA-256 snapshot in Forge KVS</span>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Signed Audit Snapshots (Forge KVS) */}
      {auditHistory.length > 0 && (
        <section className="card">
          <div className="panel-head">
            <div>
              <h2>Signed Audit Snapshot Trail (Forge KVS)</h2>
              <p className="panel-sub">Immutable release readiness snapshots persisted on Atlassian Cloud storage.</p>
            </div>
            <span className="mono badge-outline">{auditHistory.length} SAVED</span>
          </div>
          <div className="snapshot-strip">
            {auditHistory.map((snap) => (
              <div key={snap.snapshotId} className="snapshot-pill">
                <span className="mono snapshot-id">{snap.snapshotId}</span>
                <span className="snapshot-meta">
                  {snap.score}/100 · {snap.generatedAt?.slice(0, 16).replace('T', ' ')} UTC
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Audit Dossier Drawer / Modal */}
      {dossier && (
        <div className="modal-backdrop" onClick={() => setDossier(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="eyebrow">IMMUTABLE CHANGE TRACEABILITY SNAPSHOT</div>
                <h3>{dossier.snapshotId}</h3>
              </div>
              <div className="modal-actions">
                <button className="btn-ghost" onClick={handleCopyMarkdown}>
                  {copied ? 'Copied ✓' : 'Copy Markdown'}
                </button>
                <button className="btn-primary" onClick={handleDownloadMarkdown}>Download .MD</button>
                <button className="btn-ghost" onClick={() => setDossier(null)}>Close</button>
              </div>
            </div>
            <pre className="dossier-pre">{dossier.markdown}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
