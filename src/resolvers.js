import ResolverPkg from '@forge/resolver';
const Resolver = ResolverPkg.default || ResolverPkg;
import api, { route } from '@forge/api';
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

const resolver = new Resolver();
const ISSUE_FIELDS = 'summary,description,issuetype,status,priority,assignee,project,components,labels,created,updated,issuelinks,subtasks';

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

export async function hydrateIssueNeighborhood(rootIssue) {
  const issueLookup = { [rootIssue.key]: rootIssue };
  const neighborKeys = new Set();

  for (const link of rootIssue.fields?.issuelinks || []) {
    if (link.inwardIssue?.key) neighborKeys.add(link.inwardIssue.key);
    if (link.outwardIssue?.key) neighborKeys.add(link.outwardIssue.key);
  }
  for (const sub of rootIssue.fields?.subtasks || []) {
    if (sub.key) neighborKeys.add(sub.key);
  }

  const keysToFetch = Array.from(neighborKeys).slice(0, 15);
  await Promise.all(
    keysToFetch.map(async (key) => {
      try {
        issueLookup[key] = await fetchJiraIssue(key);
      } catch {
        // Keep partial stub from link payload if neighbor project is restricted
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

function analyzeDemoIssue(issueKey = 'PAY-1042') {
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

resolver.define('getIssueAnalysis', async ({ payload, context }) => {
  if (payload?.useDemo) {
    return analyzeDemoIssue(payload.issueKey || 'PAY-1042');
  }
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) {
    return analyzeDemoIssue('PAY-1042');
  }
  try {
    return await analyzeLiveIssue(issueKey);
  } catch (err) {
    return {
      ...analyzeDemoIssue('PAY-1042'),
      liveError: err.message
    };
  }
});

resolver.define('getProjectOverview', async ({ payload, context }) => {
  const demoList = ['PAY-1042', 'PAY-1039', 'PAY-1031'].map((k) => analyzeDemoIssue(k));

  if (payload?.useDemo) {
    return {
      mode: 'demo',
      projectKey: 'PAY',
      projectName: 'Core Payments (Fintech Sandbox)',
      items: demoList
    };
  }

  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!projectKey) {
    return {
      mode: 'demo',
      projectKey: 'PAY',
      projectName: 'Core Payments (Fintech Sandbox)',
      items: demoList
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
        projectKey,
        projectName: projectKey,
        items: []
      };
    }

    const issueLookup = {};
    const externalKeys = new Set();
    issues.forEach((i) => {
      issueLookup[i.key] = i;
      for (const link of i.fields?.issuelinks || []) {
        if (link.inwardIssue?.key) externalKeys.add(link.inwardIssue.key);
        if (link.outwardIssue?.key) externalKeys.add(link.outwardIssue.key);
      }
      for (const sub of i.fields?.subtasks || []) {
        if (sub.key) externalKeys.add(sub.key);
      }
    });

    await Promise.all(
      Array.from(externalKeys)
        .filter((k) => !issueLookup[k])
        .slice(0, 12)
        .map(async (k) => {
          try {
            issueLookup[k] = await fetchJiraIssue(k);
          } catch {
            // Keep link summary stub
          }
        })
    );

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
        const blastGraph = buildBlastRadiusGraph(rootIssue, issueLookup, 2);
        const confidence = computeConfidenceScore({
          rootIssue,
          blastGraph,
          confluencePages,
          comments
        });
        return {
          mode: 'live',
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
      projectKey,
      projectName: items[0]?.issue?.projectName || projectKey,
      items
    };
  } catch (err) {
    return {
      mode: 'demo',
      projectKey: 'PAY',
      projectName: 'Core Payments (Fintech Sandbox)',
      liveError: err.message,
      items: demoList
    };
  }
});

resolver.define('generateAuditSnapshot', async ({ payload }) => {
  const issueKey = payload?.issueKey || 'PAY-1042';
  const analysis = payload?.useDemo || FINTECH_DEMO_ISSUES[issueKey]
    ? analyzeDemoIssue(issueKey)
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
    mode: analysis.mode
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
    // Allow non-Forge local test invocations without failing
  }

  return dossier;
});

resolver.define('getAuditSnapshots', async () => {
  try {
    return (await kvs.get('audit-snapshots-index')) || [];
  } catch {
    return [];
  }
});

export const handler = resolver.getDefinitions();
