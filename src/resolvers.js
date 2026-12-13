import ResolverPkg from '@forge/resolver';
const Resolver = ResolverPkg.default || ResolverPkg;
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { buildBlastRadiusGraph } from './engine/blastRadius.js';
import { computeConfidenceScore } from './engine/confidenceEngine.js';
import { createAuditDossier, verifyAuditDossier } from './engine/auditReport.js';
import { fetchTeamworkGraphContext } from './engine/teamworkGraph.js';
import {
  FINTECH_DEMO_ISSUES,
  FINTECH_DEMO_CONFLUENCE,
  FINTECH_DEMO_APPROVALS
} from './engine/fintechDemoData.js';

const resolver = new Resolver();
const ISSUE_FIELDS = 'summary,description,issuetype,status,priority,assignee,project,components,labels,created,updated,issuelinks,subtasks,parent';

export async function fetchJiraIssue(issueKey) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`
  );
  if (!res.ok) {
    throw new Error(`Jira API returned ${res.status} for ${issueKey}`);
  }
  return res.json();
}

export async function fetchIssueComments(issueKey) {
  try {
    const res = await api.asUser().requestJira(
      route`/rest/api/3/issue/${issueKey}/comment?maxResults=25&orderBy=-created`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return data.comments || [];
  } catch {
    return [];
  }
}

export async function fetchConfluencePagesForIssue(issueKey) {
  try {
    const res = await api.asUser().requestJira(
      route`/rest/api/3/issue/${issueKey}/remotelink`
    );
    if (!res.ok) return [];
    const links = await res.json();
    const pages = [];

    for (const link of links) {
      const url = link.object?.url || '';
      const pageIdMatch = url.match(/pages\/(\d+)/) || link.globalId?.match(/pageId=(\d+)/);
      if (!pageIdMatch) continue;

      const pageId = pageIdMatch[1];
      try {
        const confRes = await api.asUser().requestConfluence(
          route`/wiki/api/v2/pages/${pageId}`
        );
        if (confRes.ok) {
          const pageData = await confRes.json();
          pages.push({
            id: pageId,
            title: pageData.title || link.object?.title || `Page ${pageId}`,
            url,
            version: pageData.version?.number || 1,
            lastUpdated: pageData.version?.createdAt || null,
            author: pageData.version?.authorId || 'Confluence User'
          });
          continue;
        }
      } catch {
        // Fallback to remote link metadata if Confluence scope not yet granted
      }

      pages.push({
        id: pageId,
        title: link.object?.title || `Confluence Page ${pageId}`,
        url,
        version: 1,
        lastUpdated: null,
        author: 'Linked Spec'
      });
    }
    return pages;
  } catch {
    return [];
  }
}

function collectLinkedKeys(issue) {
  const keys = new Set();
  for (const link of issue?.fields?.issuelinks || []) {
    if (link.inwardIssue?.key) keys.add(link.inwardIssue.key);
    if (link.outwardIssue?.key) keys.add(link.outwardIssue.key);
  }
  for (const sub of issue?.fields?.subtasks || []) {
    if (sub.key) keys.add(sub.key);
  }
  if (issue?.fields?.parent?.key) {
    keys.add(issue.fields.parent.key);
  }
  return Array.from(keys);
}

/**
 * True 2-hop BFS hydration across Jira issue links, subtasks, and parent epics.
 */
export async function hydrateIssueNeighborhood(rootIssue, initialLookup = {}, maxHydrated = 22) {
  const issueLookup = { ...initialLookup, [rootIssue.key]: rootIssue };
  const hop1Keys = collectLinkedKeys(rootIssue).filter((k) => !issueLookup[k]).slice(0, 12);

  await Promise.all(
    hop1Keys.map(async (key) => {
      try {
        issueLookup[key] = await fetchJiraIssue(key);
      } catch {
        // Keep stub from link payload if neighbor project is restricted
      }
    })
  );

  // Depth 2 hydration from all hydrated hop-1 neighbors
  const hop2Candidates = new Set();
  for (const k of collectLinkedKeys(rootIssue)) {
    const neighbor = issueLookup[k];
    if (!neighbor) continue;
    for (const k2 of collectLinkedKeys(neighbor)) {
      if (!issueLookup[k2]) hop2Candidates.add(k2);
    }
  }

  const remainingBudget = Math.max(0, maxHydrated - Object.keys(issueLookup).length);
  const hop2Keys = Array.from(hop2Candidates).slice(0, Math.min(10, remainingBudget));

  await Promise.all(
    hop2Keys.map(async (key) => {
      try {
        issueLookup[key] = await fetchJiraIssue(key);
      } catch {
        // Keep partial stub
      }
    })
  );

  return issueLookup;
}

async function analyzeLiveIssue(issueKey) {
  const [rootIssue, comments, confluencePages] = await Promise.all([
    fetchJiraIssue(issueKey),
    fetchIssueComments(issueKey),
    fetchConfluencePagesForIssue(issueKey)
  ]);
  const issueLookup = await hydrateIssueNeighborhood(rootIssue);
  const blastGraph = buildBlastRadiusGraph(rootIssue, issueLookup, 2);
  const confidence = computeConfidenceScore({
    rootIssue,
    blastGraph,
    confluencePages,
    comments
  });
  const teamworkContext = await fetchTeamworkGraphContext({
    apiClient: api,
    issueKey,
    fallbackTeams: blastGraph.metrics.impactedTeams
  });

  return {
    mode: 'live',
    dataMode: 'LIVE',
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
    teamworkContext
  };
}

function analyzeDemoIssue(issueKey = 'PAY-1042', { isFallback = false, fallbackReason = null } = {}) {
  const rootIssue = FINTECH_DEMO_ISSUES[issueKey] || FINTECH_DEMO_ISSUES['PAY-1042'];
  const blastGraph = buildBlastRadiusGraph(rootIssue, FINTECH_DEMO_ISSUES, 2);
  const confluencePages = FINTECH_DEMO_CONFLUENCE[rootIssue.key] || [];
  const approvals = FINTECH_DEMO_APPROVALS[rootIssue.key] || null;

  const confidence = computeConfidenceScore({
    rootIssue,
    blastGraph,
    confluencePages,
    comments: [],
    approvals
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
      note: isFallback
        ? `Live context fell back (${fallbackReason || 'unavailable'}); displaying deterministic Fintech Sandbox.`
        : 'Sandbox organizational graph preview; uses live requestTeamworkGraph() on Jira Cloud.'
    }
  };
}

resolver.define('getIssueAnalysis', async ({ payload, context }) => {
  if (payload?.useDemo) {
    return analyzeDemoIssue(payload.issueKey || 'PAY-1042', { isFallback: false });
  }
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) {
    return analyzeDemoIssue('PAY-1042', { isFallback: true, fallbackReason: 'No active Jira issue context' });
  }
  try {
    return await analyzeLiveIssue(issueKey);
  } catch (err) {
    return analyzeDemoIssue('PAY-1042', { isFallback: true, fallbackReason: err.message });
  }
});

resolver.define('getProjectOverview', async ({ payload, context }) => {
  if (payload?.useDemo) {
    return {
      mode: 'demo',
      dataMode: 'SANDBOX',
      projectKey: 'PAY',
      projectName: 'Core Payments (Fintech Sandbox)',
      items: ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) => analyzeDemoIssue(k, { isFallback: false }))
    };
  }

  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!projectKey) {
    return {
      mode: 'demo',
      dataMode: 'FALLBACK',
      fallbackReason: 'No active Jira project context',
      projectKey: 'PAY',
      projectName: 'Core Payments (Fintech Sandbox)',
      items: ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) =>
        analyzeDemoIssue(k, { isFallback: true, fallbackReason: 'No active Jira project context' })
      )
    };
  }

  try {
    const jql = `project = "${projectKey}" ORDER BY updated DESC`;
    const res = await api.asUser().requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&maxResults=8&fields=${ISSUE_FIELDS}`
    );
    if (!res.ok) {
      throw new Error(`Jira search failed (${res.status})`);
    }
    const searchData = await res.json();
    const issues = searchData.issues || [];
    if (issues.length === 0) {
      return {
        mode: 'live',
        dataMode: 'LIVE',
        projectKey,
        projectName: projectKey,
        items: []
      };
    }

    const baseLookup = {};
    issues.forEach((i) => {
      baseLookup[i.key] = i;
    });

    // Hydrate depth-1 + depth-2 neighborhood across top project issues
    let hydratedLookup = { ...baseLookup };
    for (const rootIssue of issues.slice(0, 4)) {
      hydratedLookup = await hydrateIssueNeighborhood(rootIssue, hydratedLookup, 24);
    }

    const projectTeamworkContext = await fetchTeamworkGraphContext({
      apiClient: api,
      issueKey: projectKey,
      fallbackTeams: [projectKey]
    });

    const items = await Promise.all(
      issues.slice(0, 6).map(async (rootIssue) => {
        const [comments, confluencePages] = await Promise.all([
          fetchIssueComments(rootIssue.key),
          fetchConfluencePagesForIssue(rootIssue.key)
        ]);
        const blastGraph = buildBlastRadiusGraph(rootIssue, hydratedLookup, 2);
        const confidence = computeConfidenceScore({
          rootIssue,
          blastGraph,
          confluencePages,
          comments
        });
        return {
          mode: 'live',
          dataMode: 'LIVE',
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
            ...projectTeamworkContext,
            teams: Array.from(new Set([...(blastGraph.metrics.impactedTeams || []), ...(projectTeamworkContext.teams || [])]))
          }
        };
      })
    );

    return {
      mode: 'live',
      dataMode: 'LIVE',
      projectKey,
      projectName: items[0]?.issue?.projectName || projectKey,
      items
    };
  } catch (err) {
    return {
      mode: 'demo',
      dataMode: 'FALLBACK',
      fallbackReason: err.message,
      projectKey: 'PAY',
      projectName: 'Core Payments (Fintech Sandbox)',
      items: ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) =>
        analyzeDemoIssue(k, { isFallback: true, fallbackReason: err.message })
      )
    };
  }
});

resolver.define('generateAuditSnapshot', async ({ payload }) => {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const analysis = payload?.useDemo || FINTECH_DEMO_ISSUES[issueKey]
    ? analyzeDemoIssue(issueKey, { isFallback: false })
    : await analyzeLiveIssue(issueKey);

  const rootIssue = FINTECH_DEMO_ISSUES[issueKey] || {
    key: analysis.issue.key,
    fields: {
      summary: analysis.issue.summary,
      project: { key: analysis.issue.projectKey, name: analysis.issue.projectName }
    }
  };

  const dossier = createAuditDossier({
    rootIssue,
    blastGraph: analysis.blastGraph,
    confidence: analysis.confidence,
    teamworkContext: analysis.teamworkContext,
    mode: analysis.dataMode || analysis.mode
  });

  try {
    const existing = (await kvs.get('audit-snapshots-index')) || [];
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
    await kvs.set('audit-snapshots-index', updated);
    await kvs.set(`audit-snapshot:${dossier.snapshotId}`, dossier);
  } catch {
    // Allow non-Forge local test invocations without failing
  }

  return dossier;
});

resolver.define('verifyAuditSnapshot', async ({ payload }) => {
  if (payload?.dossier) {
    return verifyAuditDossier(payload.dossier);
  }
  const snapshotId = payload?.snapshotId;
  if (!snapshotId) {
    return { valid: false, algorithm: 'SHA-256', reason: 'snapshotId or dossier is required.' };
  }
  try {
    const stored = await kvs.get(`audit-snapshot:${snapshotId}`);
    if (!stored) {
      return { valid: false, algorithm: 'SHA-256', snapshotId, reason: 'Snapshot not found in Forge KVS.' };
    }
    return verifyAuditDossier(stored);
  } catch (err) {
    return { valid: false, algorithm: 'SHA-256', snapshotId, reason: err.message };
  }
});

resolver.define('getAuditSnapshots', async () => {
  try {
    return (await kvs.get('audit-snapshots-index')) || [];
  } catch {
    return [];
  }
});

export const handler = resolver.getDefinitions();
