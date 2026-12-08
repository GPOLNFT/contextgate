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

function computeLocalDemoIssue(issueKey = 'PAY-1042') {
  const rootIssue = FINTECH_DEMO_ISSUES[issueKey] || FINTECH_DEMO_ISSUES['PAY-1042'];
  const blastGraph = buildBlastRadiusGraph(rootIssue, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE[rootIssue.key] || [],
    comments: [],
    approvals: FINTECH_DEMO_APPROVALS[rootIssue.key] || null
  });

  return {
    mode: 'demo',
    issue: {
      key: rootIssue.key,
      summary: rootIssue.fields?.summary,
      status: rootIssue.fields?.status?.name,
      priority: rootIssue.fields?.priority?.name,
      assignee: rootIssue.fields?.assignee?.displayName || 'Unassigned',
      projectKey: rootIssue.fields?.project?.key,
      projectName: rootIssue.fields?.project?.name,
      updated: rootIssue.fields?.updated
    },
    blastGraph,
    confidence,
    teamworkContext: {
      source: 'fintech-sandbox',
      available: false,
      relatedPeople: ['Elif Kaya', 'Mert Demir', 'Selin Arslan'],
      teams: blastGraph.metrics.impactedTeams,
      note: 'Sandbox organizational graph preview; uses live requestTeamworkGraph() on Jira Cloud.'
    }
  };
}

function buildLocalAuditDossier(analysis) {
  const generatedAt = new Date().toISOString();
  const payloadStr = `${analysis.issue.key}-${analysis.confidence.score}-${analysis.blastGraph.metrics.totalNodes}`;
  let hash = 2166136261;
  for (let i = 0; i < payloadStr.length; i += 1) {
    hash ^= payloadStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const snapshotId = `CG-${analysis.issue.key}-${hex}`;

  const lines = [
    `# ContextGate Change & Release Audit Dossier`,
    ``,
    `- **Snapshot ID:** \`${snapshotId}\``,
    `- **Change / Ticket:** \`${analysis.issue.key}\` — ${analysis.issue.summary}`,
    `- **Generated At (UTC):** ${generatedAt}`,
    `- **Data Mode:** ${analysis.mode.toUpperCase()}`,
    `- **Release Confidence Score:** **${analysis.confidence.score}/100** (${analysis.confidence.verdict})`,
    ``,
    `## 1. Blast Radius Summary`,
    `- **Impacted Work Items:** ${analysis.blastGraph.metrics.totalNodes} (${analysis.blastGraph.metrics.directNeighbors} direct, ${analysis.blastGraph.metrics.transitiveNodes} transitive)`,
    `- **Impacted Teams:** ${analysis.blastGraph.metrics.impactedTeams.join(', ')}`,
    `- **Cross-Project Footprint:** ${analysis.blastGraph.metrics.crossProjectKeys.join(', ') || 'Single Project'}`,
    `- **Open Blockers:** ${analysis.blastGraph.metrics.openBlockerCount}`,
    ``,
    `## 2. Explainable Confidence Breakdown`,
    ...analysis.confidence.pillars.map((p) => `- **${p.label}:** ${p.earned}/${p.max} — ${p.rationale}`),
    ``,
    `## 3. Actionable Gates & Missing Evidence`,
    ...(analysis.confidence.missingEvidence.length === 0
      ? ['- All deterministic gates satisfied.']
      : analysis.confidence.missingEvidence.map((m) => `- **[${m.severity}] ${m.category}:** ${m.message}`))
  ];

  return {
    snapshotId,
    integrityHash: hex,
    issueKey: analysis.issue.key,
    score: analysis.confidence.score,
    verdict: analysis.confidence.verdict,
    generatedAt,
    mode: analysis.mode,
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
            extensionType: 'issuePanel',
            projectKey: single.issue.projectKey,
            projectName: single.issue.projectName,
            items: [single]
          };
        }
        const overview = await bridge.invoke('getProjectOverview', { useDemo });
        return { ...overview, extensionType: 'projectPage' };
      } catch {
        // Fall through to local deterministic demo if Forge bridge fails
      }
    }
  }

  return {
    mode: 'demo',
    extensionType: 'standalone',
    projectKey: 'PAY',
    projectName: 'Core Payments (Fintech Sandbox)',
    items: ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) => computeLocalDemoIssue(k))
  };
}

export async function generateAuditDossier(analysis) {
  if (isRunningInsideForge()) {
    const bridge = await getBridge();
    if (bridge?.invoke) {
      try {
        return await bridge.invoke('generateAuditSnapshot', {
          issueKey: analysis.issue.key,
          useDemo: analysis.mode === 'demo'
        });
      } catch {
        // Fallback to local dossier builder
      }
    }
  }
  return buildLocalAuditDossier(analysis);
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
