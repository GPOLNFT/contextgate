import { buildBlastRadiusGraph } from '../../../src/engine/blastRadius.js';
import { computeConfidenceScore } from '../../../src/engine/confidenceEngine.js';
import {
  FINTECH_DEMO_ISSUES,
  FINTECH_DEMO_CONFLUENCE,
  FINTECH_DEMO_APPROVALS
} from '../../../src/engine/fintechDemoData.js';

let forgeBridgePromise = null;

async function getBridge() {
  if (!forgeBridgePromise) {
    forgeBridgePromise = import('@forge/bridge').catch(() => null);
  }
  return forgeBridgePromise;
}

function isRunningInsideForge() {
  return typeof window !== 'undefined' && window.parent !== window;
}

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((i) => canonicalStringify(i)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

async function browserSha256Hex(obj) {
  const bytes = new TextEncoder().encode(canonicalStringify(obj));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function computeLocalDemoIssue(issueKey = 'PAY-1042', { isFallback = false, fallbackReason = null } = {}) {
  const rootIssue = FINTECH_DEMO_ISSUES[issueKey] || FINTECH_DEMO_ISSUES['PAY-1042'];
  const blastGraph = buildBlastRadiusGraph(rootIssue, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE[rootIssue.key] || [],
    comments: [],
    approvals: FINTECH_DEMO_APPROVALS[rootIssue.key] || null
  });

  const dataMode = isFallback ? 'FALLBACK' : 'SANDBOX';

  return {
    mode: 'demo',
    dataMode,
    fallbackReason,
    issue: {
      key: rootIssue.key,
      summary: rootIssue.fields?.summary,
      status: rootIssue.fields?.status?.name,
      priority: rootIssue.fields?.priority?.name || 'Standard',
      assignee: rootIssue.fields?.assignee?.displayName || 'Unassigned',
      projectKey: rootIssue.fields?.project?.key,
      projectName: rootIssue.fields?.project?.name,
      updated: rootIssue.fields?.updated
    },
    blastGraph,
    confidence,
    teamworkContext: {
      mode: dataMode,
      source: isFallback ? 'fallback-sandbox' : 'fintech-sandbox',
      available: false,
      relatedPeople: ['Elif Kaya', 'Mert Demir', 'Selin Arslan'],
      teams: blastGraph.metrics.impactedTeams,
      proof: null,
      note: 'Sandbox organizational graph preview; uses live requestTeamworkGraph() on Jira Cloud.'
    }
  };
}

function buildCanonicalPayloadFromAnalysis(analysis, generatedAt) {
  return {
    issueKey: analysis.issue.key,
    summary: analysis.issue.summary,
    projectKey: analysis.issue.projectKey,
    mode: analysis.dataMode || 'SANDBOX',
    actor: 'ContextGate Engine',
    generatedAt,
    score: analysis.confidence.score,
    scoreTier: analysis.confidence.scoreTier,
    releaseGate: analysis.confidence.releaseGate,
    verdict: analysis.confidence.verdict,
    criticalRiskCount: analysis.confidence.criticalRiskCount,
    blastMetrics: analysis.blastGraph.metrics,
    pillars: analysis.confidence.pillars.map((p) => ({
      id: p.id,
      label: p.label,
      earned: p.earned,
      max: p.max,
      status: p.status,
      rationale: p.rationale
    })),
    confluenceSpecs: analysis.confidence.driftReport.pages.map((p) => ({
      id: p.id,
      title: p.title,
      version: p.version,
      lastUpdated: p.lastUpdated,
      driftState: p.driftState
    })),
    missingEvidence: analysis.confidence.missingEvidence,
    teamworkGraphProof: analysis.teamworkContext?.proof
      ? {
          query: analysis.teamworkContext.proof.query,
          userAriHash: analysis.teamworkContext.proof.userAriHash || null,
          traversedNodeIds: analysis.teamworkContext.proof.traversedNodeIds || [],
          verifiedAt: analysis.teamworkContext.proof.verifiedAt || null
        }
      : null
  };
}

async function buildLocalAuditDossier(analysis) {
  const generatedAt = new Date().toISOString();
  const payload = buildCanonicalPayloadFromAnalysis(analysis, generatedAt);
  const integrityHash = await browserSha256Hex(payload);
  const snapshotId = `CG-${analysis.issue.key}-${integrityHash.slice(0, 12)}`;

  const lines = [
    `# ContextGate Change & Release Audit Dossier`,
    ``,
    `- **Snapshot ID:** \`${snapshotId}\``,
    `- **Change / Ticket:** \`${payload.issueKey}\` — ${payload.summary}`,
    `- **Generated At (UTC):** ${generatedAt}`,
    `- **Data Mode:** ${payload.mode}`,
    `- **Confidence Score:** **${payload.score}/100** (${payload.scoreTier})`,
    `- **Release Gate:** **${payload.releaseGate.status}** (${payload.verdict})`,
    `- **SHA-256 Integrity Hash:** \`${integrityHash}\``,
    ``,
    `> *Note: This dossier records deterministic Jira/Confluence dependency and governance traceability evidence. It supports internal change review and audit readiness and does not constitute legal or regulatory certification.*`,
    ``,
    `## 1. Release Gate Evaluation`,
    `- ${payload.releaseGate.summary}`,
    ``,
    `## 2. Blast Radius Summary`,
    `- **Impacted Work Items:** ${payload.blastMetrics.impactedNodes ?? Math.max(0, (payload.blastMetrics.totalNodes || 1) - 1)} downstream (+ root \`${payload.issueKey}\`; max depth ${payload.blastMetrics.maxDepthReached ?? 0}; ${payload.blastMetrics.directNeighbors} direct, ${payload.blastMetrics.transitiveNodes} ripple)`,
    `- **Impacted Teams / Components:** ${payload.blastMetrics.impactedTeams.join(', ')}`,
    `- **Cross-Project Footprint:** ${payload.blastMetrics.crossProjectKeys.join(', ') || 'Single Project'}`,
    `- **Open Blockers:** ${payload.blastMetrics.openBlockerCount}`,
    ``,
    `## 3. Explainable Confidence Breakdown`,
    `| Pillar | Score | Status | Rationale |`,
    `| :--- | :---: | :---: | :--- |`,
    ...payload.pillars.map((p) => `| ${p.label} | ${p.earned}/${p.max} | ${p.status.toUpperCase()} | ${p.rationale} |`),
    ``,
    `## 4. Confluence Specification Traceability`,
    ...(payload.confluenceSpecs.length === 0
      ? [`- No Confluence technical specification or ADR linked.`]
      : payload.confluenceSpecs.map((s) => `- **${s.title}** (v${s.version}, updated ${s.lastUpdated || 'N/A'}) — \`${s.driftState}\``)),
    ``,
    `## 5. Actionable Gates & Missing Evidence`,
    ...(payload.missingEvidence.length === 0
      ? ['- All deterministic gates satisfied. Ready for controlled release.']
      : payload.missingEvidence.map((m) => `- **[${m.severity}] ${m.category}:** ${m.message} *(Ref: ${m.ref})*`)),
    ``,
    `## 6. Teamwork Graph Proof`,
    ...(payload.teamworkGraphProof
      ? [`- Query: \`${payload.teamworkGraphProof.query}\` | User Ref (SHA-256): \`${payload.teamworkGraphProof.userAriHash || 'redacted'}\` | Nodes Traversed: ${(payload.teamworkGraphProof.traversedNodeIds || []).length}`]
      : [`- Teamwork Graph (${payload.mode === 'SANDBOX' ? 'Sandbox Demo Personas' : 'offline preview'}): ${analysis.teamworkContext?.note || 'Connect on Atlassian Forge Cloud for live requestTeamworkGraph() proof.'}`])
  ];

  return {
    snapshotId,
    hashAlgorithm: 'SHA-256',
    integrityHash,
    persisted: false,
    ...payload,
    markdown: lines.join('\n')
  };
}

export async function fetchContextOverview({ useDemo = false } = {}) {
  if (isRunningInsideForge()) {
    const bridge = await getBridge();
    if (bridge?.invoke) {
      try {
        const ctx = await bridge.view.getContext();
        if (ctx?.extension?.issue?.key && !useDemo) {
          const single = await bridge.invoke('getIssueAnalysis', { issueKey: ctx.extension.issue.key });
          return {
            mode: single.mode,
            dataMode: single.dataMode || (single.mode === 'live' ? 'LIVE' : 'FALLBACK'),
            fallbackReason: single.fallbackReason || null,
            extensionType: 'issuePanel',
            projectKey: single.issue.projectKey,
            projectName: single.issue.projectName,
            items: [single]
          };
        }
        const overview = await bridge.invoke('getProjectOverview', { useDemo });
        return { ...overview, extensionType: 'projectPage' };
      } catch (err) {
        return {
          mode: 'demo',
          dataMode: 'FALLBACK',
          fallbackReason: err.message,
          extensionType: 'fallback',
          projectKey: 'PAY',
          projectName: 'Core Payments (Fintech Sandbox)',
          items: ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) =>
            computeLocalDemoIssue(k, { isFallback: true, fallbackReason: err.message })
          )
        };
      }
    }
  }

  return {
    mode: 'demo',
    dataMode: 'SANDBOX',
    extensionType: 'standalone',
    projectKey: 'PAY',
    projectName: 'Core Payments (Fintech Sandbox)',
    items: ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) => computeLocalDemoIssue(k, { isFallback: false }))
  };
}

export async function generateAuditDossier(analysis) {
  if (isRunningInsideForge()) {
    const bridge = await getBridge();
    if (bridge?.invoke) {
      try {
        return await bridge.invoke('generateAuditSnapshot', {
          issueKey: analysis.issue.key,
          useDemo: analysis.dataMode !== 'LIVE'
        });
      } catch {
        // Fallback to local dossier builder
      }
    }
  }
  return buildLocalAuditDossier(analysis);
}

export async function verifyDossierHash(dossier) {
  if (isRunningInsideForge()) {
    const bridge = await getBridge();
    if (bridge?.invoke) {
      try {
        return await bridge.invoke('verifyAuditSnapshot', { dossier });
      } catch {
        // Fall through to WebCrypto verification
      }
    }
  }
  const canonical = {
    issueKey: dossier.issueKey,
    summary: dossier.summary,
    projectKey: dossier.projectKey,
    mode: dossier.mode,
    actor: dossier.actor,
    generatedAt: dossier.generatedAt,
    score: dossier.score,
    scoreTier: dossier.scoreTier,
    releaseGate: dossier.releaseGate,
    verdict: dossier.verdict,
    criticalRiskCount: dossier.criticalRiskCount,
    blastMetrics: dossier.blastMetrics,
    pillars: dossier.pillars,
    confluenceSpecs: dossier.confluenceSpecs,
    missingEvidence: dossier.missingEvidence,
    teamworkGraphProof: dossier.teamworkGraphProof || null
  };
  const recomputedHash = await browserSha256Hex(canonical);
  const valid = recomputedHash === String(dossier.integrityHash).toUpperCase();
  return {
    valid,
    algorithm: 'SHA-256',
    snapshotId: dossier.snapshotId,
    expectedHash: String(dossier.integrityHash).toUpperCase(),
    recomputedHash,
    reason: valid ? 'Canonical SHA-256 signature verified intact.' : 'Hash mismatch.'
  };
}

export async function fetchAuditHistory() {
  if (isRunningInsideForge()) {
    const bridge = await getBridge();
    if (bridge?.invoke) {
      try {
        return await bridge.invoke('getAuditSnapshots');
      } catch {
        return [];
      }
    }
  }
  return [];
}
