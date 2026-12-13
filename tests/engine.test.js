import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlastRadiusGraph } from '../src/engine/blastRadius.js';
import { computeConfidenceScore, evaluateConfluenceDrift } from '../src/engine/confidenceEngine.js';
import { createAuditDossier } from '../src/engine/auditReport.js';
import { fetchTeamworkGraphContext } from '../src/engine/teamworkGraph.js';
import {
  analyzeReleaseBlastRadius,
  checkConfluenceSpecDrift,
  generateAuditDossierMcp
} from '../src/mcpHandlers.js';
import {
  FINTECH_DEMO_ISSUES,
  FINTECH_DEMO_CONFLUENCE,
  FINTECH_DEMO_APPROVALS
} from '../src/engine/fintechDemoData.js';

test('buildBlastRadiusGraph traverses transitive dependencies and detects open blockers', () => {
  const graph = buildBlastRadiusGraph(FINTECH_DEMO_ISSUES['PAY-1042'], FINTECH_DEMO_ISSUES, 2);

  assert.equal(graph.rootKey, 'PAY-1042');
  assert.ok(graph.metrics.totalNodes >= 6, 'Should include root, direct links, subtasks, and depth-2 links');
  assert.equal(graph.metrics.openBlockerCount, 1);
  assert.equal(graph.openBlockers[0].key, 'SEC-318');
  assert.ok(graph.metrics.crossProjectCount >= 3, 'Should detect cross-project footprint (SEC, TRE, API, CMP, FIN)');
});

test('buildBlastRadiusGraph handles cyclic issue links safely without infinite loop', () => {
  const a = {
    key: 'PAY-1',
    fields: {
      summary: 'A',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      issuelinks: [{ type: { name: 'Blocks', outward: 'blocks' }, outwardIssue: { key: 'PAY-2' } }]
    }
  };
  const b = {
    key: 'PAY-2',
    fields: {
      summary: 'B',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      issuelinks: [{ type: { name: 'Blocks', outward: 'blocks' }, outwardIssue: { key: 'PAY-1' } }]
    }
  };

  const graph = buildBlastRadiusGraph(a, { 'PAY-1': a, 'PAY-2': b }, 4);
  assert.equal(graph.metrics.totalNodes, 2);
  assert.equal(graph.metrics.totalEdges, 1, 'Bidirectional Jira link should render once without reverse overlap');
});

test('computeConfidenceScore produces explainable blocked verdict for PAY-1042 with spec drift', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1042'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1042'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1042']
  });

  assert.equal(confidence.verdict, 'BLOCKED — DO NOT SHIP');
  assert.equal(confidence.driftReport.status, 'DRIFT');
  assert.ok(confidence.score < 85);
  assert.equal(confidence.pillars.reduce((acc, p) => acc + p.max, 0), 100);
  const sumEarned = confidence.pillars.reduce((acc, p) => acc + p.earned, 0);
  assert.equal(sumEarned, confidence.score);
});

test('computeConfidenceScore returns READY TO SHIP for clean PAY-1031 release', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1031'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1031'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1031']
  });

  assert.equal(confidence.score, 100);
  assert.equal(confidence.verdict, 'READY TO SHIP');
  assert.equal(confidence.missingEvidence.length, 0);
});

test('evaluateConfluenceDrift flags missing specs cleanly', () => {
  const drift = evaluateConfluenceDrift(FINTECH_DEMO_ISSUES['PAY-1031'], []);
  assert.equal(drift.status, 'MISSING');
  assert.equal(drift.linkedCount, 0);
});

test('createAuditDossier produces deterministic SHA-256 snapshot ID and markdown', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1039'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1039'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1039']
  });

  const dossier1 = createAuditDossier({ rootIssue: root, blastGraph, confidence, mode: 'demo' });
  const dossier2 = createAuditDossier({ rootIssue: root, blastGraph, confidence, mode: 'demo' });

  assert.equal(dossier1.snapshotId, dossier2.snapshotId);
  assert.ok(dossier1.snapshotId.startsWith('CG-PAY-1039-'));
  assert.match(dossier1.markdown, /ContextGate Change & Release Audit Dossier/);
});

test('fetchTeamworkGraphContext gracefully falls back and enriches when API succeeds', async () => {
  const fallback = await fetchTeamworkGraphContext({
    apiClient: null,
    issueKey: 'PAY-1042',
    fallbackTeams: ['Core Payments']
  });
  assert.equal(fallback.available, false);
  assert.deepEqual(fallback.teams, ['Core Payments']);

  const mockApi = {
    asUser: () => ({
      requestJira: async () => ({
        ok: true,
        json: async () => ({
          accountId: '712020:abc-123',
          displayName: 'Guven Polat'
        })
      }),
      requestTeamworkGraph: async (_query, vars) => {
        assert.equal(vars.userId, 'ari:cloud:identity::user/712020:abc-123');
        return {
          ok: true,
          json: async () => ({
            data: {
              atlassianUserAssignedJiraWorkItems: {
                edges: [
                  { node: { id: 'ari:cloud:jira::issue/1' } },
                  { node: { id: 'ari:cloud:jira::issue/2' } }
                ]
              }
            }
          })
        };
      }
    })
  };

  const live = await fetchTeamworkGraphContext({
    apiClient: mockApi,
    issueKey: 'PAY-1042',
    fallbackTeams: ['Core Payments']
  });
  assert.equal(live.available, true);
  assert.equal(live.source, 'teamwork-graph-live');
  assert.equal(live.graphWorkItemCount, 2);
  assert.deepEqual(live.relatedPeople, ['Guven Polat']);
});

test('MCP handlers return deterministic blast radius, spec drift, and audit dossier', async () => {
  const blast = await analyzeReleaseBlastRadius({ issueKey: 'PAY-1042' });
  assert.equal(blast.issueKey, 'PAY-1042');
  assert.equal(blast.verdict, 'BLOCKED — DO NOT SHIP');

  const drift = await checkConfluenceSpecDrift({ issueKey: 'PAY-1042' });
  assert.equal(drift.driftStatus, 'DRIFT');

  const dossier = await generateAuditDossierMcp({ issueKey: 'PAY-1031' });
  assert.equal(dossier.score, 100);
  assert.ok(dossier.snapshotId.startsWith('CG-PAY-1031-'));
});
