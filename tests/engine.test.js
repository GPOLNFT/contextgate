import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlastRadiusGraph } from '../src/engine/blastRadius.js';
import { computeConfidenceScore, evaluateConfluenceDrift, evaluateReleaseGate, extractConfluencePageId, sanitizeAuthorLabel } from '../src/engine/confidenceEngine.js';
import { createAuditDossier, verifyAuditDossier, buildCanonicalAuditPayload, computeCanonicalSha256 } from '../src/engine/auditReport.js';
import { fetchTeamworkGraphContext } from '../src/engine/teamworkGraph.js';
import {
  resolveAnalysisForMcp,
  analyzeReleaseBlastRadius,
  checkConfluenceSpecDrift,
  generateAuditDossierMcp
} from '../src/mcpHandlers.js';
import {
  FINTECH_DEMO_ISSUES,
  FINTECH_DEMO_CONFLUENCE,
  FINTECH_DEMO_APPROVALS
} from '../src/engine/fintechDemoData.js';

test('buildBlastRadiusGraph traverses transitive dependencies, parent epics, and detects open blockers', () => {
  const graph = buildBlastRadiusGraph(FINTECH_DEMO_ISSUES['PAY-1042'], FINTECH_DEMO_ISSUES, 2);

  assert.equal(graph.rootKey, 'PAY-1042');
  assert.ok(graph.metrics.totalNodes >= 6, 'Should include root, direct links, subtasks, and depth-2 links');
  assert.equal(graph.metrics.maxDepthReached, 2);
  assert.equal(graph.metrics.openBlockerCount, 1);
  assert.equal(graph.openBlockers[0].key, 'SEC-318');
  assert.ok(graph.metrics.crossProjectCount >= 3, 'Should detect cross-project footprint (SEC, TRE, API, CMP, FIN)');
});

test('buildBlastRadiusGraph traverses parent epic links and handles cyclic links safely', () => {
  const epic = {
    key: 'PAY-100',
    fields: { summary: 'SEPA Q4 Epic', status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } }
  };
  const a = {
    key: 'PAY-1',
    fields: {
      summary: 'A',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      parent: { key: 'PAY-100' },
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

  const graph = buildBlastRadiusGraph(a, { 'PAY-1': a, 'PAY-2': b, 'PAY-100': epic }, 4);
  assert.equal(graph.metrics.totalNodes, 3);
  assert.ok(graph.nodes.some((n) => n.key === 'PAY-100' && n.role === 'parent'));
  assert.equal(graph.metrics.totalEdges, 2, 'Bidirectional Jira link renders once + parent edge renders once');
});

test('Confidence Score and Release Gate are cleanly separated: high 88/100 score still BLOCKED by open blocker', () => {
  const gate = evaluateReleaseGate({
    score: 88,
    openBlockers: [{ key: 'SAM1-12', summary: 'PCI Review' }],
    driftReport: { status: 'ALIGNED' }
  });

  assert.equal(gate.status, 'BLOCKED');
  assert.equal(gate.label, 'BLOCKED — DO NOT SHIP');
  assert.equal(gate.triggeredRules[0].ruleId, 'GATE-G1');

  const holdGate = evaluateReleaseGate({
    score: 90,
    openBlockers: [],
    driftReport: { status: 'DRIFT' }
  });
  assert.equal(holdGate.status, 'HOLD');
  assert.equal(holdGate.triggeredRules[0].ruleId, 'GATE-G2');

  const passGate = evaluateReleaseGate({
    score: 90,
    openBlockers: [],
    driftReport: { status: 'ALIGNED' }
  });
  assert.equal(passGate.status, 'PASS');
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

  assert.equal(confidence.releaseGate.status, 'BLOCKED');
  assert.equal(confidence.verdict, 'BLOCKED — DO NOT SHIP');
  assert.equal(confidence.driftReport.status, 'DRIFT');
  assert.ok(confidence.score < 85);
  assert.equal(confidence.pillars.reduce((acc, p) => acc + p.max, 0), 100);
  assert.equal(confidence.pillars.reduce((acc, p) => acc + p.earned, 0), confidence.score);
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
  assert.equal(confidence.scoreTier, 'HIGH');
  assert.equal(confidence.releaseGate.status, 'PASS');
  assert.equal(confidence.verdict, 'READY TO SHIP');
  assert.equal(confidence.missingEvidence.length, 0);
});

test('evaluateConfluenceDrift flags missing specs cleanly', () => {
  const drift = evaluateConfluenceDrift(FINTECH_DEMO_ISSUES['PAY-1031'], []);
  assert.equal(drift.status, 'MISSING');
  assert.equal(drift.linkedCount, 0);
});

test('createAuditDossier and verifyAuditDossier provide full 64-char canonical SHA-256 tamper detection', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1039'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1039'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1039']
  });

  const fixedTime = '2026-12-14T00:00:00.000Z';
  const dossier1 = createAuditDossier({ rootIssue: root, blastGraph, confidence, mode: 'SANDBOX', generatedAt: fixedTime });
  const dossier2 = createAuditDossier({ rootIssue: root, blastGraph, confidence, mode: 'SANDBOX', generatedAt: fixedTime });

  assert.equal(dossier1.integrityHash.length, 64);
  assert.equal(dossier1.snapshotId, dossier2.snapshotId);
  assert.equal(verifyAuditDossier(dossier1).valid, true);

  const tampered = { ...dossier1, score: 100 };
  const tamperCheck = verifyAuditDossier(tampered);
  assert.equal(tamperCheck.valid, false);
  assert.match(tamperCheck.reason, /Hash mismatch/);
});

test('fetchTeamworkGraphContext returns LIVE mode with verifiable ARI proof when TWG succeeds', async () => {
  const fallback = await fetchTeamworkGraphContext({
    apiClient: null,
    issueKey: 'PAY-1042',
    fallbackTeams: ['Core Payments']
  });
  assert.equal(fallback.mode, 'FALLBACK');
  assert.equal(fallback.available, false);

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
                  { node: { id: 'ari:cloud:jira::issue/2' } },
                  { node: { id: 'ari:cloud:jira::issue/3' } }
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
    issueKey: 'SAM1-11',
    fallbackTeams: ['Core Payments']
  });
  assert.equal(live.mode, 'LIVE');
  assert.equal(live.available, true);
  assert.equal(live.graphWorkItemCount, 3);
  assert.equal(live.proof.traversedNodeIds.length, 3);
  assert.equal(live.proof.userAri, 'ari:cloud:identity::user/712020:abc-123');
});

test('MCP handlers execute real fintech release scenario end-to-end (live simulation + KVS audit roundtrip)', async () => {
  const storeMap = new Map();
  const mockKvs = {
    get: async (k) => storeMap.get(k),
    set: async (k, v) => storeMap.set(k, v)
  };

  const liveDeps = {
    forceLive: true,
    kvs: mockKvs,
    fetchJiraIssue: async (key) => ({
      key,
      fields: {
        summary: 'SEPA Instant Settlement Idempotency v2 Rollout',
        status: { name: 'Ready for Release', statusCategory: { key: 'indeterminate' } },
        priority: { name: 'Highest' },
        assignee: { displayName: 'Güven Polat' },
        project: { key: 'SAM1', name: 'Core Payments' },
        labels: ['qa-verified', 'rollback-ready'],
        created: '2026-12-09T10:00:00.000Z',
        updated: '2026-12-09T12:00:00.000Z',
        issuelinks: [
          {
            type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
            inwardIssue: {
              key: 'SAM1-12',
              fields: { summary: 'PCI-DSS Review', status: { name: 'Open', statusCategory: { key: 'new' } }, priority: { name: 'Highest' } }
            }
          }
        ],
        subtasks: []
      }
    }),
    fetchIssueComments: async () => [],
    fetchConfluencePagesForIssue: async () => [
      {
        id: '1081345',
        title: 'ADR-047: SEPA Instant Idempotency Key Format',
        version: 2,
        lastUpdated: '2026-12-10T18:00:00.000Z',
        author: 'Architecture'
      }
    ],
    hydrateIssueNeighborhood: async (root) => ({ [root.key]: root }),
    fetchTeamworkGraphContext: async () => ({
      mode: 'LIVE',
      available: true,
      proof: { query: 'atlassianUserAssignedJiraWorkItems', userAri: 'ari:cloud:identity::user/123', traversedNodeIds: ['n1'] }
    })
  };

  const blast = await analyzeReleaseBlastRadius({ issueKey: 'SAM1-11' }, liveDeps);
  assert.equal(blast.dataMode, 'LIVE');
  assert.equal(blast.releaseGate.status, 'BLOCKED');
  assert.equal(blast.teamworkGraphMode, 'LIVE');

  const drift = await checkConfluenceSpecDrift({ issueKey: 'SAM1-11' }, liveDeps);
  assert.equal(drift.driftStatus, 'DRIFT');

  const dossier = await generateAuditDossierMcp({ issueKey: 'SAM1-11' }, liveDeps);
  assert.equal(dossier.integrityHash.length, 64);
  assert.equal(dossier.persisted, true);
  const stored = await mockKvs.get(`audit-snapshot:${dossier.snapshotId}`);
  assert.equal(verifyAuditDossier(stored).valid, true);
  assert.equal(stored.teamworkGraphProof.userAri, undefined, 'Raw AccountID ARI must not be persisted in KVS');
  assert.equal(stored.teamworkGraphProof.userAriHash.length, 16);
});

test('buildBlastRadiusGraph promotes depth-2 blockers to blocker role and feeds Release Gate G1', () => {
  const cmp2 = {
    key: 'CMP-2',
    fields: {
      summary: 'DORA Evidence Sign-off',
      status: { name: 'Open', statusCategory: { key: 'new' } },
      priority: { name: 'Highest' },
      project: { key: 'CMP', name: 'Compliance' }
    }
  };
  const sec1 = {
    key: 'SEC-1',
    fields: {
      summary: 'Key Rotation Task',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'High' },
      project: { key: 'SEC', name: 'Security' },
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          inwardIssue: { key: 'CMP-2', fields: cmp2.fields }
        }
      ]
    }
  };
  const pay1 = {
    key: 'PAY-1',
    fields: {
      summary: 'SEPA Cutover',
      status: { name: 'Ready', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'High' },
      project: { key: 'PAY', name: 'Payments' },
      issuelinks: [
        {
          type: { name: 'Relates', inward: 'relates to', outward: 'relates to' },
          outwardIssue: { key: 'SEC-1', fields: sec1.fields }
        }
      ]
    }
  };

  const graph = buildBlastRadiusGraph(pay1, { 'PAY-1': pay1, 'SEC-1': sec1, 'CMP-2': cmp2 }, 2);
  assert.equal(graph.metrics.impactedNodes, 2);
  assert.equal(graph.metrics.openBlockerCount, 1);
  assert.equal(graph.openBlockers[0].key, 'CMP-2');
  assert.equal(graph.nodes.find((n) => n.key === 'CMP-2').role, 'blocker');

  const gate = evaluateReleaseGate({ score: 90, openBlockers: graph.openBlockers, driftReport: { status: 'ALIGNED' } });
  assert.equal(gate.status, 'BLOCKED');
  assert.equal(gate.triggeredRules[0].ruleId, 'GATE-G1');
});

test('generateAuditDossierMcp defaults omitted deps safely without TypeError when called by Forge MCP', async () => {
  const res = await generateAuditDossierMcp({ issueKey: 'PAY-1042' });
  assert.equal(res.tool, 'generate-audit-dossier');
  assert.equal(res.integrityHash.length, 64);
  assert.equal(res.persisted, false);
  assert.match(res.snapshotId, /^CG-PAY-1042-/);
});

test('verifyAuditDossier validates legacy v1 userAri snapshots while still rejecting tampering', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1031'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1031'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1031']
  });
  const base = createAuditDossier({ rootIssue: root, blastGraph, confidence, mode: 'LIVE', generatedAt: '2026-12-10T00:00:00.000Z' });
  const legacyProof = { query: 'atlassianUserAssignedJiraWorkItems', userAri: 'ari:cloud:identity::user/legacy-1', traversedNodeIds: ['n1'] };
  const legacyPayload = { ...buildCanonicalAuditPayload(base), teamworkGraphProof: legacyProof };
  const legacyDossier = {
    ...base,
    teamworkGraphProof: legacyProof,
    integrityHash: computeCanonicalSha256(legacyPayload)
  };
  assert.equal(verifyAuditDossier(legacyDossier).valid, true);
  assert.equal(verifyAuditDossier({ ...legacyDossier, score: 50 }).valid, false);
});

test('extractConfluencePageId supports /pages/, viewpage.action?pageId=, globalId, and ARI links while redacting raw AccountIDs', () => {
  assert.equal(extractConfluencePageId({ object: { url: 'https://site.atlassian.net/wiki/spaces/FIN/pages/1081345/ADR' } }), '1081345');
  assert.equal(extractConfluencePageId({ object: { url: 'https://site.atlassian.net/wiki/pages/viewpage.action?pageId=998877' } }), '998877');
  assert.equal(extractConfluencePageId({ globalId: 'appId=abc&pageId=445566' }), '445566');
  assert.equal(extractConfluencePageId({ globalId: 'ari:cloud:confluence:cloud-id:page/778899' }), '778899');
  assert.equal(extractConfluencePageId({ object: { url: 'https://github.com/example/repo' } }), null);

  assert.equal(sanitizeAuthorLabel('712020:abc-raw-id', 'Mert Demir'), 'Mert Demir');
  const masked = sanitizeAuthorLabel('712020:abc-raw-id', null);
  assert.match(masked, /^Confluence Editor #[0-9A-F]{8}$/);
  assert.equal(masked.includes('712020'), false);
});

test('buildBlastRadiusGraph traverses classic customfield_10014 Epic Links cleanly and marks subtask edges non-blocking', () => {
  const epic = {
    key: 'PAY-200',
    fields: { summary: 'Classic Epic', status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } }
  };
  const root = {
    key: 'PAY-201',
    fields: {
      summary: 'Settlement Rollout',
      status: { name: 'Open', statusCategory: { key: 'new' } },
      customfield_10014: 'PAY-200',
      subtasks: [{ key: 'PAY-202', fields: { summary: 'QA check', status: { name: 'Open', statusCategory: { key: 'new' } } } }]
    }
  };
  const graph = buildBlastRadiusGraph(root, { 'PAY-201': root, 'PAY-200': epic }, 2);
  assert.ok(graph.nodes.some((n) => n.key === 'PAY-200' && n.role === 'parent'));
  const subEdge = graph.edges.find((e) => e.target === 'PAY-202');
  assert.equal(subEdge.isBlocker, false);
});

test('PAY-1039 triggers GATE-G4 CONDITIONAL HOLD when HIGH sign-off evidence is pending', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1039'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1039'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1039']
  });

  assert.equal(confidence.score, 92);
  assert.equal(confidence.releaseGate.status, 'HOLD');
  assert.equal(confidence.releaseGate.label, 'CONDITIONAL HOLD');
  assert.equal(confidence.releaseGate.triggeredRules[0].ruleId, 'GATE-G4');
});

test('Word-boundary matching avoids substring false positives like "latest" matching "test" and tracks provenance', () => {
  const synthetic = {
    key: 'FIN-99',
    fields: {
      summary: 'Deploy latest pricing tier configuration',
      description: 'Update fee schedule using the latest schema version.',
      assignee: { displayName: 'Alex' },
      labels: [],
      created: '2026-12-01T00:00:00.000Z',
      updated: '2026-12-02T00:00:00.000Z'
    }
  };
  const blastGraph = buildBlastRadiusGraph(synthetic, { 'FIN-99': synthetic }, 2);
  const confidence = computeConfidenceScore({ rootIssue: synthetic, blastGraph, confluencePages: [], comments: [] });
  assert.equal(confidence.provenanceSummary.approvals, 'missing');
  assert.equal(confidence.provenanceSummary.rollback, 'missing');
  assert.equal(confidence.provenanceSummary.tests, 'missing');
  assert.equal(confidence.pillars.find((p) => p.id === 'evidence').earned, 0);
});

test('evaluateConfluenceDrift deduplicates duplicate Confluence page IDs cleanly', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1042'];
  const dupPage = { ...FINTECH_DEMO_CONFLUENCE['PAY-1042'][0] };
  const drift = evaluateConfluenceDrift(root, [dupPage, dupPage]);
  assert.equal(drift.linkedCount, 1);
  assert.equal(drift.postDevModifiedCount, 1);
  assert.equal(drift.status, 'DRIFT');
});

test('createAuditDossier reports max depth 0 cleanly for isolated single-node releases like PAY-1031', () => {
  const root = FINTECH_DEMO_ISSUES['PAY-1031'];
  const blastGraph = buildBlastRadiusGraph(root, FINTECH_DEMO_ISSUES, 2);
  const confidence = computeConfidenceScore({
    rootIssue: root,
    blastGraph,
    confluencePages: FINTECH_DEMO_CONFLUENCE['PAY-1031'],
    approvals: FINTECH_DEMO_APPROVALS['PAY-1031']
  });
  const dossier = createAuditDossier({ rootIssue: root, blastGraph, confidence, mode: 'SANDBOX' });
  assert.match(dossier.markdown, /max depth 0;/);
});

test('buildBlastRadiusGraph promotes a node added as impacted to parent epic role if later seen as parent', () => {
  const epic = { key: 'PAY-900', fields: { summary: 'Core Epic', status: { name: 'In Progress' } } };
  const child = {
    key: 'PAY-901',
    fields: {
      summary: 'Child',
      status: { name: 'Open' },
      issuelinks: [{ type: { name: 'Relates', outward: 'relates to' }, outwardIssue: { key: 'PAY-900', fields: epic.fields } }],
      parent: { key: 'PAY-900', fields: epic.fields }
    }
  };
  const graph = buildBlastRadiusGraph(child, { 'PAY-901': child, 'PAY-900': epic }, 2);
  assert.equal(graph.nodes.find((n) => n.key === 'PAY-900').role, 'parent');
});
