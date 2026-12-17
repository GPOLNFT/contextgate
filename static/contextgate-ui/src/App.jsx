import React, { useEffect, useRef, useState } from 'react';
import BlastGraph from './BlastGraph.jsx';
import {
  fetchContextOverview,
  generateAuditDossier,
  verifyDossierHash,
  fetchAuditHistory
} from './bridge.js';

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
        <circle cx="66" cy="66" r={radius} fill="none" stroke="rgba(255, 255, 255, 0.06)" strokeWidth="8" />
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke={toneColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 66 66)"
          style={{
            transition: 'stroke-dashoffset 0.45s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.25s ease',
            filter: `drop-shadow(0 0 10px ${toneColor}3d)`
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
  const [hashCheck, setHashCheck] = useState(null);
  const [auditHistory, setAuditHistory] = useState([]);
  const [copied, setCopied] = useState(false);
  const [mcpPreview, setMcpPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [evaluatedAt, setEvaluatedAt] = useState(null);
  const [exporting, setExporting] = useState(false);
  const modalRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    Promise.all([
      fetchContextOverview({ useDemo }),
      fetchAuditHistory()
    ])
      .then(([res, history]) => {
        if (!active) return;
        setOverview(res);
        setEvaluatedAt(new Date().toISOString().slice(11, 16) + ' UTC');
        setAuditHistory(Array.isArray(history) ? history : []);
        setSelectedIndex(0);
        setSelectedNode(res.items?.[0]?.blastGraph?.nodes?.[0] || null);
        setMcpPreview(null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Unable to load Jira release context.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [useDemo, reloadTick]);

  useEffect(() => {
    if (!dossier) return;
    const modalEl = modalRef.current;
    const focusables = modalEl ? Array.from(modalEl.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')) : [];
    if (focusables[0]) focusables[0].focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDossier(null);
        return;
      }
      if (e.key === 'Tab' && focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dossier]);

  const current = overview?.items?.[selectedIndex] || null;

  const handleSelectRelease = (idx) => {
    setSelectedIndex(idx);
    const nextItem = overview?.items?.[idx];
    setSelectedNode(nextItem?.blastGraph?.nodes?.[0] || null);
    setDossier(null);
    setHashCheck(null);
    setCopied(false);
    setMcpPreview(null);
  };

  const handleExportDossier = async () => {
    if (!current) return;
    setExporting(true);
    setCopied(false);
    setHashCheck(null);
    try {
      const result = await generateAuditDossier(current);
      setDossier(result);
      const verified = await verifyDossierHash(result);
      setHashCheck(verified);
      setAuditHistory((prev) => [
        {
          snapshotId: result.snapshotId,
          integrityHash: result.integrityHash,
          issueKey: result.issueKey,
          score: result.score,
          gateStatus: result.releaseGate?.status,
          verdict: result.verdict,
          generatedAt: result.generatedAt,
          mode: result.mode,
          persisted: result.persisted !== false
        },
        ...prev.filter((h) => h.snapshotId !== result.snapshotId)
      ].slice(0, 6));
    } finally {
      setExporting(false);
    }
  };

  const handleVerifyHash = async () => {
    if (!dossier) return;
    const res = await verifyDossierHash(dossier);
    setHashCheck(res);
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

  const handlePreviewMcpTool = (toolName) => {
    if (!current) return;
    const { issue, blastGraph, confidence, teamworkContext } = current;
    if (toolName === 'analyze-release-blast-radius') {
      setMcpPreview({
        tool: toolName,
        payload: {
          issueKey: issue.key,
          dataMode: current.dataMode || 'LIVE',
          confidenceScore: confidence.score,
          scoreTier: confidence.scoreTier,
          releaseGate: confidence.releaseGate,
          blastMetrics: blastGraph.metrics,
          teamworkGraphMode: teamworkContext?.mode || 'FALLBACK'
        }
      });
    } else if (toolName === 'check-confluence-spec-drift') {
      setMcpPreview({
        tool: toolName,
        payload: {
          issueKey: issue.key,
          driftStatus: confidence.driftReport.status,
          summary: confidence.driftReport.summary,
          pages: confidence.driftReport.pages
        }
      });
    } else {
      setMcpPreview({
        tool: toolName,
        payload: {
          issueKey: issue.key,
          action: 'Click "Generate Audit Dossier" to persist SHA-256 snapshot to Forge KVS.',
          latestSnapshotId: auditHistory[0]?.snapshotId || null
        }
      });
    }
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

  if (loadError) {
    return (
      <div className="app-shell">
        <div className="empty-card">
          <h2>Could not load Jira release data</h2>
          <p className="kpi-note">{loadError}</p>
          <div className="topbar-actions">
            <button className="btn-ghost" onClick={() => setReloadTick((t) => t + 1)}>Retry</button>
            <button className="btn-primary" onClick={() => { setUseDemo(true); setReloadTick((t) => t + 1); }}>Load Fintech Sandbox</button>
          </div>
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
          <button className="btn-primary" onClick={() => { setUseDemo(true); setReloadTick((t) => t + 1); }}>Load Fintech Sandbox</button>
        </div>
      </div>
    );
  }

  const { issue, blastGraph, confidence } = current;
  const activeNode = selectedNode || blastGraph.nodes[0];
  const dataMode = current.dataMode || (current.mode === 'live' ? 'LIVE' : 'SANDBOX');
  const gate = confidence.releaseGate || {
    status: confidence.verdictTone === 'success' ? 'PASS' : (confidence.verdictTone === 'warning' ? 'HOLD' : 'BLOCKED'),
    label: confidence.verdict,
    tone: confidence.verdictTone,
    triggeredRules: [],
    summary: confidence.verdict
  };
  const twgMode = current.teamworkContext?.mode || (current.teamworkContext?.available ? 'LIVE' : (dataMode === 'SANDBOX' ? 'SANDBOX' : 'FALLBACK'));
  const healthCounts = overview.items.reduce(
    (acc, item) => {
      const s = item.confidence?.releaseGate?.status || (item.confidence?.verdictTone === 'success' ? 'PASS' : (item.confidence?.verdictTone === 'warning' ? 'HOLD' : 'BLOCKED'));
      if (s === 'BLOCKED') acc.blocked += 1;
      else if (s === 'HOLD') acc.hold += 1;
      else acc.ready += 1;
      return acc;
    },
    { blocked: 0, hold: 0, ready: 0 }
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2.5L4.5 5.8V11.6C4.5 16.4 7.7 20.6 12 21.8C16.3 20.6 19.5 16.4 19.5 11.6V5.8L12 2.5Z"
                stroke="#38bdf8"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <circle cx="9.2" cy="11.8" r="1.6" fill="#f8fafc" />
              <circle cx="14.8" cy="9.4" r="1.4" fill="#38bdf8" />
              <circle cx="14.8" cy="14.4" r="1.4" fill="#10b981" />
              <path d="M10.6 11.2L13.5 9.9M10.6 12.5L13.5 13.9" stroke="rgba(248,250,252,0.75)" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <div className="brand-title">
              ContextGate
              <span className={`pill ${dataMode === 'LIVE' ? 'pill-live' : (dataMode === 'FALLBACK' ? 'pill-fallback' : 'pill-mode')}`}>
                {dataMode === 'LIVE' ? '● LIVE JIRA + CONFLUENCE' : (dataMode === 'FALLBACK' ? '▲ FALLBACK SANDBOX' : '◆ FINTECH SANDBOX')}
              </span>
              <span className="pill pill-domain">JIRA RELEASE GUARD</span>
            </div>
            <div className="brand-sub">
              Stops risky releases before hidden blockers or outdated Confluence specs break production · <strong>{overview.projectName}</strong>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            className="btn-ghost"
            onClick={() => setUseDemo((v) => !v)}
            title="Toggle between live Jira project data and built-in Fintech demo dataset"
          >
            {useDemo ? '← Switch to Live Jira' : 'Load Fintech Sandbox'}
          </button>
          <button className="btn-primary" onClick={handleExportDossier} disabled={exporting}>
            {exporting ? 'Generating Checksum…' : 'Generate Audit Dossier'}
          </button>
        </div>
      </header>

      {dataMode === 'FALLBACK' && current.fallbackReason && (
        <div className="fallback-banner">
          <strong>Fallback Active:</strong> {current.fallbackReason} — displaying deterministic Fintech Sandbox without interrupting release checks.
        </div>
      )}

      {/* Release Health Summary Bar */}
      <div className="health-bar" role="region" aria-label="Release Health Summary">
        <div className="health-counts">
          <span className="health-total">{overview.items.length} {overview.items.length === 1 ? 'Release Checked' : 'Releases Checked'}</span>
          <span className="health-pill tone-danger">{healthCounts.blocked} Blocked</span>
          <span className="health-pill tone-warning">{healthCounts.hold} Conditional Hold</span>
          <span className="health-pill tone-success">{healthCounts.ready} Ready to Ship</span>
        </div>
        <div className="health-meta mono">
          Synced {evaluatedAt || 'just now'} | {dataMode === 'LIVE' ? 'Live Jira + Confluence' : 'Built-in Fintech Sandbox'}
        </div>
      </div>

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
        <div className={`card kpi-confidence card-accent-${gate.tone}`}>
          <ScoreGauge score={confidence.score} verdictTone={gate.tone} />
          <div className="kpi-copy">
            <div className="eyebrow">RELEASE VERDICT ({confidence.score}/100)</div>
            <div className="gate-row">
              <span className={`verdict-badge tone-${gate.tone}`}>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  {gate.status === 'PASS' ? (
                    <path d="M13.5 4.5L6.5 11.5L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  ) : gate.status === 'HOLD' ? (
                    <path d="M8 2.2L14.5 13.5H1.5L8 2.2ZM8 6.5V9.5M8 11.6H8.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  ) : (
                    <path d="M8 1.8L14 4.2V8.2C14 11.4 11.4 13.8 8 14.5C4.6 13.8 2 11.4 2 8.2V4.2L8 1.8ZM6 6L10 10M10 6L6 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                </svg>
                {gate.label}
              </span>
            </div>
            <p className="kpi-note">
              {gate.triggeredRules?.length > 0
                ? gate.triggeredRules.map((r) => r.reason).join(' ')
                : gate.summary}
            </p>
            <div className="rule-precedence-row">
              {gate.triggeredRules?.map((r) => (
                <span key={r.ruleId} className={`rule-chip tone-${r.severity === 'BLOCKED' ? 'danger' : 'warning'}`}>
                  {r.ruleId}
                </span>
              ))}
              <span className="rule-order-note">Priority: Blocked &gt; Hold &gt; Ready</span>
            </div>
          </div>
        </div>

        <div className="card kpi-stat card-accent-info">
          <div className="eyebrow">CONNECTED IMPACT ({blastGraph.metrics.maxDepthReached ?? 0} HOPS)</div>
          <div className="stat-row">
            <div className="stat-big">{blastGraph.metrics.impactedNodes ?? Math.max(0, (blastGraph.metrics.totalNodes || 1) - 1)}</div>
            <div className="stat-meta">
              <div><strong>{blastGraph.metrics.directNeighbors}</strong> direct links · <strong>{blastGraph.metrics.transitiveNodes}</strong> downstream <span className="muted">(+ {issue.key})</span></div>
              <div><strong>{blastGraph.metrics.impactedTeamCount}</strong> teams / components · <strong>{blastGraph.metrics.crossProjectCount}</strong> other projects</div>
            </div>
          </div>
          <div className="chip-row">
            {blastGraph.metrics.impactedTeams.slice(0, 4).map((t) => (
              <span key={t} className="tag-chip">{t}</span>
            ))}
          </div>
        </div>

        <div className={`card kpi-stat ${gate.status === 'BLOCKED' ? 'card-accent-danger' : (confidence.criticalRiskCount > 0 ? 'card-accent-warning' : 'card-accent-success')}`}>
          <div className="eyebrow">OPEN RISKS &amp; DOC STATUS</div>
          <div className="stat-row">
            <div className={`stat-big ${gate.status === 'BLOCKED' ? 'text-danger' : (confidence.criticalRiskCount > 0 ? 'text-warning' : 'text-success')}`}>
              {confidence.criticalRiskCount}
            </div>
            <div className="stat-meta">
              <div><strong>{blastGraph.metrics.openBlockerCount}</strong> open blocking issue(s)</div>
              <div>
                Confluence Docs:{' '}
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
              <h2>Release Impact Map</h2>
              <p className="panel-sub">See connected blockers and affected teams before launch. Click any card for details.</p>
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
              <h2>Why It Scored {confidence.score}/100</h2>
              <p className="panel-sub">5 transparent readiness checks sourced directly from Jira &amp; Confluence.</p>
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
              <h2>Confluence Spec Check</h2>
              <p className="panel-sub">Flags technical docs that changed after work on this Jira ticket started.</p>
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
              <h2>Action Checklist Before Launch</h2>
              <p className="panel-sub">Exact blockers and missing approvals required to ship safely.</p>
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
              <h2>Connected User Context (Teamwork Graph)</h2>
              <p className="panel-sub">Active user work context via <span className="mono">requestTeamworkGraph()</span>.</p>
            </div>
            <span className={`drift-pill ${twgMode === 'LIVE' ? 'drift-ALIGNED' : (twgMode === 'SANDBOX' ? 'drift-SANDBOX' : 'drift-STALE')}`}>
              {twgMode === 'LIVE' ? 'LIVE GRAPH' : (twgMode === 'SANDBOX' ? 'SANDBOX · DEMO PERSONAS' : 'FALLBACK')}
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
            {current.teamworkContext?.proof && (
              <div className="twg-proof">
                <div className="mono twg-proof-line">
                  Query: {current.teamworkContext.proof.query} · Nodes: {current.teamworkContext.proof.traversedNodeIds.length}
                </div>
                <div className="mono twg-proof-line">
                  User Ref: {current.teamworkContext.proof.userAriHash || (current.teamworkContext.proof.userAri ? `${current.teamworkContext.proof.userAri.slice(0, 32)}…` : 'verified')}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="panel-head">
            <div>
              <h2>AI Assistant Tools (Rovo MCP)</h2>
              <p className="panel-sub">Ready-to-use release checks via <span className="mono">rovo:mcp</span>. Click any tool to preview output.</p>
            </div>
            <span className="drift-pill drift-ALIGNED">3 MCP TOOLS</span>
          </div>
          <div className="mcp-tools">
            {[
              { name: 'analyze-release-blast-radius', desc: 'Confidence, Release Gate & blast footprint' },
              { name: 'check-confluence-spec-drift', desc: 'Confluence spec version vs Jira drift' },
              { name: 'generate-audit-dossier', desc: 'SHA-256 audit snapshot in Forge KVS' }
            ].map((tool) => (
              <button
                key={tool.name}
                className="mcp-row mcp-btn"
                onClick={() => handlePreviewMcpTool(tool.name)}
              >
                <span className="mono mcp-name">{tool.name}</span>
                <span className="mcp-desc">{tool.desc}</span>
              </button>
            ))}
          </div>
          {mcpPreview && (
            <pre className="mcp-preview-pre">{JSON.stringify(mcpPreview, null, 2)}</pre>
          )}
        </div>
      </section>

      {/* Recent Audit Snapshots */}
      {auditHistory.length > 0 && (
        <section className="card">
          <div className="panel-head">
            <div>
              <h2>Verifiable Audit Snapshot Trail</h2>
              <p className="panel-sub">Tamper-evident release readiness snapshots verified by canonical SHA-256 checksum.</p>
            </div>
            <span className="mono badge-outline">
              {auditHistory.some((s) => s.persisted === false) ? `${auditHistory.length} LOCAL PREVIEW` : `${auditHistory.length} KVS SAVED`}
            </span>
          </div>
          <div className="snapshot-strip">
            {auditHistory.map((snap) => (
              <div key={snap.snapshotId} className="snapshot-pill">
                <span className="mono snapshot-id">{snap.snapshotId}</span>
                <span className="snapshot-meta">
                  {snap.score}/100 · {snap.gateStatus || snap.verdict} · {snap.generatedAt?.slice(0, 16).replace('T', ' ')} UTC · {snap.persisted === false ? 'Browser Preview' : 'Forge KVS'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Audit Dossier Drawer / Modal */}
      {dossier && (
        <div className="modal-backdrop" onClick={() => setDossier(null)}>
          <div
            ref={modalRef}
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dossier-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <div className="eyebrow">TAMPER-EVIDENT AUDIT SNAPSHOT ({dossier.hashAlgorithm || 'SHA-256'} CHECKSUM)</div>
                <h3 id="dossier-modal-title">{dossier.snapshotId}</h3>
              </div>
              <div className="modal-actions">
                <button className="btn-ghost" onClick={handleVerifyHash}>Verify SHA-256</button>
                <button className="btn-ghost" onClick={handleCopyMarkdown}>
                  {copied ? 'Copied ✓' : 'Copy Markdown'}
                </button>
                <button className="btn-primary" onClick={handleDownloadMarkdown}>Download .MD</button>
                <button className="btn-ghost" onClick={() => setDossier(null)}>Close</button>
              </div>
            </div>
            {hashCheck && (
              <div className={`hash-verify-bar ${hashCheck.valid ? 'hash-ok' : 'hash-bad'}`}>
                <strong>{hashCheck.valid ? '✓ SHA-256 VERIFIED INTACT' : '✕ HASH MISMATCH'}</strong>
                <span className="mono">{hashCheck.recomputedHash || dossier.integrityHash}</span>
              </div>
            )}
            <pre className="dossier-pre">{dossier.markdown}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
