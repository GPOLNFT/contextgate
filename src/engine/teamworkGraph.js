/**
 * Teamwork Graph Enrichment Layer (Atlassian Forge requestTeamworkGraph).
 * Queries live organizational context via GraphQL when available on the tenant,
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

    const query = `
      query ContextGateTeamworkContext {
        teamworkGraph {
          currentUser {
            teams {
              nodes {
                id
                displayName
              }
            }
          }
        }
      }
    `;

    const rawResponse = await userClient.requestTeamworkGraph(query);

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

    const teamNodes = payload?.data?.teamworkGraph?.currentUser?.teams?.nodes || [];
    const graphTeams = teamNodes.map((n) => n?.displayName).filter(Boolean);
    const mergedTeams = Array.from(new Set([...fallbackTeams, ...graphTeams]));

    return {
      source: 'teamwork-graph-live',
      available: true,
      relatedPeople: graphTeams,
      teams: mergedTeams,
      note: graphTeams.length > 0
        ? `Live Teamwork Graph enriched with ${graphTeams.length} Atlassian team(s).`
        : 'Live Teamwork Graph connected (0 user teams configured on this sandbox site).'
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
