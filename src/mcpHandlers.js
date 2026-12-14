import api from '@forge/api';
import { kvs } from '@forge/kvs';
import { buildBlastRadiusGraph } from './engine/blastRadius.js';
import { computeConfidenceScore } from './engine/confidenceEngine.js';
import { createAuditDossier } from './engine/auditReport.js';
import { fetchTeamworkGraphContext } from './engine/teamworkGraph.js';
import {
  FINTECH_DEMO_ISSUES,
  FINTECH_DEMO_CONFLUENCE,
  FINTECH_DEMO_APPROVALS
} from './engine/fintechDemoData.js';
import { fetchJiraIssue, fetchIssueComments, fetchConfluencePagesForIssue, hydrateIssueNeighborhood } from './resolvers.js';

export async function resolveAnalysisForMcp(issueKey, deps = {}) {
  const normalizedKey = (issueKey || 'PAY-1042').trim().toUpperCase();

  if (FINTECH_DEMO_ISSUES[normalizedKey] && !deps.forceLive) {
    const rootIssue = FINTECH_DEMO_ISSUES[normalizedKey];
    const blastGraph = buildBlastRadiusGraph(rootIssue, FINTECH_DEMO_ISSUES, 2);
    const confidence = computeConfidenceScore({
      rootIssue,
      blastGraph,
      confluencePages: FINTECH_DEMO_CONFLUENCE[normalizedKey] || [],
      approvals: FINTECH_DEMO_APPROVALS[normalizedKey] || null
    });
    return {
      mode: 'SANDBOX',
      rootIssue,
      blastGraph,
      confidence,
      teamworkContext: { mode: 'SANDBOX', proof: null }
    };
  }

  const getIssue = deps.fetchJiraIssue || fetchJiraIssue;
  const getComments = deps.fetchIssueComments || fetchIssueComments;
  const getPages = deps.fetchConfluencePagesForIssue || fetchConfluencePagesForIssue;
  const hydrate = deps.hydrateIssueNeighborhood || hydrateIssueNeighborhood;
  const getTwg = deps.fetchTeamworkGraphContext || fetchTeamworkGraphContext;

  const [rootIssue, comments, confluencePages] = await Promise.all([
    getIssue(normalizedKey),
    getComments(normalizedKey),
    getPages(normalizedKey)
  ]);
  const issueLookup = await hydrate(rootIssue);
  const blastGraph = buildBlastRadiusGraph(rootIssue, issueLookup, 2);
  const confidence = computeConfidenceScore({
    rootIssue,
    blastGraph,
    confluencePages,
    comments
  });
  const teamworkContext = await getTwg({
    apiClient: deps.apiClient || api,
    issueKey: normalizedKey,
    fallbackTeams: blastGraph.metrics.impactedTeams
  });

  return { mode: 'LIVE', rootIssue, blastGraph, confidence, teamworkContext };
}

export async function analyzeReleaseBlastRadius(payload, deps = {}) {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const { mode, rootIssue, blastGraph, confidence, teamworkContext } = await resolveAnalysisForMcp(issueKey, deps);

  return {
    tool: 'analyze-release-blast-radius',
    issueKey: rootIssue.key,
    summary: rootIssue.fields?.summary,
    dataMode: mode,
    confidenceScore: confidence.score,
    scoreTier: confidence.scoreTier,
    releaseGate: confidence.releaseGate,
    verdict: confidence.verdict,
    criticalRiskCount: confidence.criticalRiskCount,
    blastMetrics: blastGraph.metrics,
    openBlockers: blastGraph.openBlockers.map((b) => ({ key: b.key, summary: b.summary, status: b.status })),
    pillars: confidence.pillars.map((p) => ({ label: p.label, earned: p.earned, max: p.max, status: p.status, rationale: p.rationale })),
    missingEvidence: confidence.missingEvidence,
    teamworkGraphMode: teamworkContext?.mode || 'FALLBACK'
  };
}

export async function checkConfluenceSpecDrift(payload, deps = {}) {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const { mode, rootIssue, confidence } = await resolveAnalysisForMcp(issueKey, deps);

  return {
    tool: 'check-confluence-spec-drift',
    issueKey: rootIssue.key,
    dataMode: mode,
    driftStatus: confidence.driftReport.status,
    summary: confidence.driftReport.summary,
    pages: confidence.driftReport.pages
  };
}

export async function generateAuditDossierMcp(payload, deps = {}) {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const { mode, rootIssue, blastGraph, confidence, teamworkContext } = await resolveAnalysisForMcp(issueKey, deps);
  const dossier = createAuditDossier({
    rootIssue,
    blastGraph,
    confidence,
    teamworkContext,
    actor: 'Rovo MCP Agent',
    mode
  });

  let persisted = false;
  try {
    const store = deps?.kvs || kvs;
    const existing = (await store.get('audit-snapshots-index')) || [];
    const updated = [
      {
        snapshotId: dossier.snapshotId,
        integrityHash: dossier.integrityHash,
        issueKey: dossier.issueKey,
        score: dossier.score,
        gateStatus: dossier.releaseGate.status,
        verdict: dossier.verdict,
        generatedAt: dossier.generatedAt,
        mode: dossier.mode
      },
      ...existing.filter((x) => x.snapshotId !== dossier.snapshotId)
    ].slice(0, 20);
    await store.set('audit-snapshots-index', updated);
    await store.set(`audit-snapshot:${dossier.snapshotId}`, dossier);
    persisted = true;
  } catch (err) {
    console.warn('ContextGate MCP KVS persist skipped:', err?.message || String(err));
  }

  return {
    tool: 'generate-audit-dossier',
    snapshotId: dossier.snapshotId,
    hashAlgorithm: dossier.hashAlgorithm,
    integrityHash: dossier.integrityHash,
    persisted,
    issueKey: dossier.issueKey,
    confidenceScore: dossier.score,
    releaseGate: dossier.releaseGate,
    verdict: dossier.verdict,
    generatedAt: dossier.generatedAt,
    markdown: dossier.markdown
  };
}
