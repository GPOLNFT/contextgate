import api from '@forge/api';
import { kvs } from '@forge/kvs';
import { buildBlastRadiusGraph } from './engine/blastRadius.js';
import { computeConfidenceScore } from './engine/confidenceEngine.js';
import { createAuditDossier } from './engine/auditReport.js';
import {
  FINTECH_DEMO_ISSUES,
  FINTECH_DEMO_CONFLUENCE,
  FINTECH_DEMO_APPROVALS
} from './engine/fintechDemoData.js';
import { fetchJiraIssue, fetchIssueComments, fetchConfluencePagesForIssue, hydrateIssueNeighborhood } from './resolvers.js';

async function resolveAnalysisForMcp(issueKey) {
  const normalizedKey = (issueKey || 'PAY-1042').trim().toUpperCase();

  if (FINTECH_DEMO_ISSUES[normalizedKey]) {
    const rootIssue = FINTECH_DEMO_ISSUES[normalizedKey];
    const blastGraph = buildBlastRadiusGraph(rootIssue, FINTECH_DEMO_ISSUES, 2);
    const confidence = computeConfidenceScore({
      rootIssue,
      blastGraph,
      confluencePages: FINTECH_DEMO_CONFLUENCE[normalizedKey] || [],
      approvals: FINTECH_DEMO_APPROVALS[normalizedKey] || null
    });
    return { mode: 'demo', rootIssue, blastGraph, confidence };
  }

  const [rootIssue, comments, confluencePages] = await Promise.all([
    fetchJiraIssue(normalizedKey),
    fetchIssueComments(normalizedKey),
    fetchConfluencePagesForIssue(normalizedKey)
  ]);
  const issueLookup = await hydrateIssueNeighborhood(rootIssue, api);
  const blastGraph = buildBlastRadiusGraph(rootIssue, issueLookup, 2);
  const confidence = computeConfidenceScore({
    rootIssue,
    blastGraph,
    confluencePages,
    comments
  });
  return { mode: 'live', rootIssue, blastGraph, confidence };
}

export async function analyzeReleaseBlastRadius(payload) {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const { mode, rootIssue, blastGraph, confidence } = await resolveAnalysisForMcp(issueKey);

  return {
    issueKey: rootIssue.key,
    summary: rootIssue.fields?.summary,
    mode,
    score: confidence.score,
    verdict: confidence.verdict,
    criticalRiskCount: confidence.criticalRiskCount,
    blastMetrics: blastGraph.metrics,
    openBlockers: blastGraph.openBlockers.map((b) => ({ key: b.key, summary: b.summary, status: b.status })),
    pillars: confidence.pillars.map((p) => ({ label: p.label, earned: p.earned, max: p.max, rationale: p.rationale })),
    missingEvidence: confidence.missingEvidence
  };
}

export async function checkConfluenceSpecDrift(payload) {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const { mode, rootIssue, confidence } = await resolveAnalysisForMcp(issueKey);

  return {
    issueKey: rootIssue.key,
    mode,
    driftStatus: confidence.driftReport.status,
    summary: confidence.driftReport.summary,
    pages: confidence.driftReport.pages
  };
}

export async function generateAuditDossierMcp(payload) {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const { mode, rootIssue, blastGraph, confidence } = await resolveAnalysisForMcp(issueKey);
  const dossier = createAuditDossier({
    rootIssue,
    blastGraph,
    confidence,
    actor: 'Rovo MCP Agent',
    mode
  });

  try {
    const existing = (await kvs.get('audit-snapshots-index')) || [];
    const updated = [
      {
        snapshotId: dossier.snapshotId,
        issueKey: dossier.issueKey,
        score: dossier.score,
        verdict: dossier.verdict,
        generatedAt: dossier.generatedAt,
        mode: dossier.mode
      },
      ...existing
    ].slice(0, 20);
    await kvs.set('audit-snapshots-index', updated);
    await kvs.set(`audit-snapshot:${dossier.snapshotId}`, dossier);
  } catch {
    // Allow offline unit tests without Forge runtime
  }

  return {
    snapshotId: dossier.snapshotId,
    integrityHash: dossier.integrityHash,
    issueKey: dossier.issueKey,
    score: dossier.score,
    verdict: dossier.verdict,
    generatedAt: dossier.generatedAt,
    markdown: dossier.markdown
  };
}
