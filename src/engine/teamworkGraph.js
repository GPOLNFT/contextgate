import { route } from '@forge/api';

/**
 * Teamwork Graph Enrichment Layer (Atlassian Forge requestTeamworkGraph).
 * Queries live organizational context via curated Teamwork Graph queries when available,
 * and gracefully falls back to Jira component/project ownership without blocking core checks.
 */

export async function fetchTeamworkGraphContext({ apiClient, issueKey, fallbackTeams = [] }) {
  if (!apiClient || typeof apiClient.asUser !== 'function') {
    return {
      source: 'deterministic-fallback',
      available: false,
      relatedPeople: [],
      teams: fallbackTeams,
      note: 'Running outside live Teamwork Graph tenant; using Jira component ownership.'
    };
  }

  try {
    const userClient = apiClient.asUser();
    if (typeof userClient.requestTeamworkGraph !== 'function') {
      return {
        source: 'deterministic-fallback',
        available: false,
        relatedPeople: [],
        teams: fallbackTeams,
        note: 'requestTeamworkGraph not exposed by current runtime.'
      };
    }

    let accountId = null;
    let displayName = null;
    if (typeof userClient.requestJira === 'function') {
      const meRes = await userClient.requestJira(route`/rest/api/3/myself`);
      if (meRes.ok) {
        const me = await meRes.json();
        accountId = me?.accountId || null;
        displayName = me?.displayName || null;
      }
    }

    if (!accountId) {
      return {
        source: 'deterministic-fallback',
        available: false,
        relatedPeople: [],
        teams: fallbackTeams,
        note: 'Could not resolve user ARI for Teamwork Graph query.'
      };
    }

    const userAri = `ari:cloud:identity::user/${accountId}`;
    const query = `
      query contextgate_userAssignedWork($userId: ID!) {
        atlassianUserAssignedJiraWorkItems(userId: $userId, first: 10) {
          edges {
            node {
              ... on JiraWorkItem {
                id
              }
            }
          }
        }
      }
    `;

    const rawResponse = await userClient.requestTeamworkGraph(query, { userId: userAri });

    let payload = rawResponse;
    if (rawResponse && typeof rawResponse.json === 'function') {
      if (!rawResponse.ok) {
        return {
          source: 'deterministic-fallback',
          available: false,
          relatedPeople: [],
          teams: fallbackTeams,
          note: `Teamwork Graph returned HTTP ${rawResponse.status} for ${issueKey}; fell back to Jira components.`
        };
      }
      payload = await rawResponse.json();
    }

    if (payload?.errors?.length) {
      return {
        source: 'deterministic-fallback',
        available: false,
        relatedPeople: [],
        teams: fallbackTeams,
        note: `Teamwork Graph fallback (${payload.errors[0].message || 'unavailable on tenant'}).`
      };
    }

    const edges = payload?.data?.atlassianUserAssignedJiraWorkItems?.edges || [];
    const graphNodeIds = edges.map((e) => e?.node?.id).filter(Boolean);
    const people = displayName ? [displayName] : [];

    return {
      source: 'teamwork-graph-live',
      available: true,
      relatedPeople: people,
      graphWorkItemCount: graphNodeIds.length,
      teams: fallbackTeams,
      note: `Live Teamwork Graph connected (${graphNodeIds.length} assigned Jira work item node(s) traversed via TWG).`
    };
  } catch (err) {
    return {
      source: 'deterministic-fallback',
      available: false,
      relatedPeople: [],
      teams: fallbackTeams,
      note: `Teamwork Graph unavailable (${err.message}); using Jira component ownership.`
    };
  }
}
