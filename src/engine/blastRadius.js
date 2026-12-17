/**
 * Deterministic BFS Blast-Radius & Dependency Graph Engine.
 * Zero external LLM calls; cycle-safe traversal across Jira issue links & subtasks.
 */

const BLOCKING_INWARD_TYPES = new Set(['is blocked by', 'blocked by', 'depends on', 'requires']);

function normalizeLinkDirection(link) {
  const typeName = (link.type?.name || 'Relates').trim();
  const inwardLabel = (link.type?.inward || 'relates to').toLowerCase();

  if (link.inwardIssue) {
    return {
      target: link.inwardIssue,
      relation: link.type?.inward || typeName,
      direction: 'inward',
      isBlockerOnSource: BLOCKING_INWARD_TYPES.has(inwardLabel)
    };
  }
  if (link.outwardIssue) {
    return {
      target: link.outwardIssue,
      relation: link.type?.outward || typeName,
      direction: 'outward',
      isBlockerOnSource: false
    };
  }
  return null;
}

function extractTeamOrComponent(fields = {}) {
  if (Array.isArray(fields.components) && fields.components.length > 0) {
    return fields.components.map((c) => c.name).filter(Boolean);
  }
  if (fields.project?.name) {
    return [fields.project.name];
  }
  return ['Unassigned Team'];
}

function isStatusDone(fields = {}) {
  const cat = (fields.status?.statusCategory?.key || '').toLowerCase();
  const name = (fields.status?.name || '').toLowerCase();
  return cat === 'done' || name === 'done' || name === 'closed' || name === 'resolved';
}

function isCriticalPriority(fields = {}) {
  const p = (fields.priority?.name || '').toLowerCase();
  return p === 'highest' || p === 'critical' || p === 'blocker' || p === 'p0' || p === 'p1';
}

/**
 * Builds an explainable blast-radius graph around a root Jira issue.
 * @param {object} rootIssue - Root Jira issue payload (key, fields)
 * @param {Record<string, object>} issueLookup - Map of issueKey -> Jira issue payload
 * @param {number} maxDepth - Max traversal depth (default 2)
 */
export function buildBlastRadiusGraph(rootIssue, issueLookup = {}, maxDepth = 2) {
  if (!rootIssue?.key) {
    throw new Error('Root issue with valid key is required');
  }

  const allIssues = { ...issueLookup, [rootIssue.key]: rootIssue };
  const visited = new Map();
  const edges = [];
  const edgeKeys = new Set();
  const pairKeys = new Set();
  const queue = [{ key: rootIssue.key, depth: 0 }];

  const addNode = (issue, depth, role = 'impacted') => {
    const fields = issue.fields || {};
    const done = isStatusDone(fields);
    const critical = isCriticalPriority(fields);
    const teams = extractTeamOrComponent(fields);

    const existing = visited.get(issue.key);
    if (existing) {
      if (depth < existing.depth) existing.depth = depth;
      if (role === 'blocker') existing.role = 'blocker';
      else if (role === 'parent' && existing.role === 'impacted') existing.role = 'parent';
      return existing;
    }

    const node = {
      id: issue.key,
      key: issue.key,
      summary: fields.summary || issue.key,
      issueType: fields.issuetype?.name || 'Task',
      status: fields.status?.name || 'Unknown',
      statusCategory: fields.status?.statusCategory?.key || 'indeterminate',
      priority: fields.priority?.name || 'Medium',
      assignee: fields.assignee?.displayName || 'Unassigned',
      teams,
      projectKey: fields.project?.key || issue.key.split('-')[0],
      isDone: done,
      isCritical: critical,
      depth,
      role: depth === 0 ? 'root' : role,
      updated: fields.updated || null
    };
    visited.set(issue.key, node);
    return node;
  };

  addNode(rootIssue, 0, 'root');

  while (queue.length > 0) {
    const { key, depth } = queue.shift();
    if (depth >= maxDepth) continue;

    const current = allIssues[key];
    if (!current) continue;
    const fields = current.fields || {};

    // 1. Traverse issueLinks
    const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
    for (const rawLink of links) {
      const norm = normalizeLinkDirection(rawLink);
      if (!norm?.target?.key) continue;

      const targetKey = norm.target.key;
      const existingTarget = visited.get(targetKey);
      const pairKey = [key, targetKey].sort().join('<->');

      // Skip reverse mirror of an already-traversed Jira link back to a shallower/equal node
      if (existingTarget && existingTarget.depth <= depth && pairKeys.has(pairKey)) {
        continue;
      }

      const hydratedTarget = allIssues[targetKey] || norm.target;
      const role = norm.isBlockerOnSource ? 'blocker' : 'impacted';

      addNode(hydratedTarget, depth + 1, role);
      pairKeys.add(pairKey);

      const edgeId = `${key}->${targetKey}:${norm.relation}`;
      if (!edgeKeys.has(edgeId)) {
        edgeKeys.add(edgeId);
        edges.push({
          id: edgeId,
          source: key,
          target: targetKey,
          relation: norm.relation,
          isBlocker: norm.isBlockerOnSource,
          isCrossProject: (key.split('-')[0] !== targetKey.split('-')[0])
        });
      }

      if (!existingTarget || depth + 1 < existingTarget.depth) {
        queue.push({ key: targetKey, depth: depth + 1 });
      }
    }

    // 1b. Traverse parent / Epic link (supports Next-gen parent field & Classic Epic Link customfield_10014)
    const epicKey = fields.parent?.key
      || (typeof fields.customfield_10014 === 'string' && /^[A-Z][A-Z0-9_]+-\d+$/i.test(fields.customfield_10014)
        ? fields.customfield_10014
        : null);
    if (epicKey) {
      const parentKey = epicKey;
      const existingParent = visited.get(parentKey);
      const pairKey = [key, parentKey].sort().join('<->');
      if (!(existingParent && existingParent.depth <= depth && pairKeys.has(pairKey))) {
        const hydratedParent = allIssues[parentKey] || fields.parent || { key: parentKey, fields: { summary: parentKey } };
        addNode(hydratedParent, depth + 1, 'parent');
        pairKeys.add(pairKey);
        const edgeId = `${key}->${parentKey}:parent`;
        if (!edgeKeys.has(edgeId)) {
          edgeKeys.add(edgeId);
          edges.push({
            id: edgeId,
            source: key,
            target: parentKey,
            relation: 'belongs to',
            isBlocker: false,
            isCrossProject: (key.split('-')[0] !== parentKey.split('-')[0])
          });
        }
        if (!existingParent || depth + 1 < existingParent.depth) {
          queue.push({ key: parentKey, depth: depth + 1 });
        }
      }
    }

    // 2. Traverse subtasks
    const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];
    for (const sub of subtasks) {
      if (!sub?.key) continue;
      const hydratedSub = allIssues[sub.key] || sub;
      addNode(hydratedSub, depth + 1, 'subtask');
      const edgeId = `${key}->${sub.key}:subtask`;
      if (!edgeKeys.has(edgeId)) {
        edgeKeys.add(edgeId);
        edges.push({
          id: edgeId,
          source: key,
          target: sub.key,
          relation: 'has subtask',
          isBlocker: false,
          isCrossProject: false
        });
      }
    }
  }

  const nodes = Array.from(visited.values());
  const nonRootNodes = nodes.filter((n) => n.depth > 0);
  const openBlockers = nonRootNodes.filter((n) => n.role === 'blocker' && !n.isDone);
  const openSubtasks = nonRootNodes.filter((n) => n.role === 'subtask' && !n.isDone);
  const impactedTeams = Array.from(new Set(nodes.flatMap((n) => n.teams)));
  const crossProjectKeys = Array.from(
    new Set(nonRootNodes.map((n) => n.projectKey).filter((pk) => pk !== visited.get(rootIssue.key).projectKey))
  );
  const openCriticalDownstream = nonRootNodes.filter((n) => !n.isDone && n.isCritical);

  const maxDepthReached = nodes.reduce((maxD, n) => Math.max(maxD, n.depth || 0), 0);

  return {
    rootKey: rootIssue.key,
    nodes,
    edges,
    metrics: {
      totalNodes: nodes.length,
      impactedNodes: nonRootNodes.length,
      totalEdges: edges.length,
      maxDepthReached,
      directNeighbors: nonRootNodes.filter((n) => n.depth === 1).length,
      transitiveNodes: nonRootNodes.filter((n) => n.depth > 1).length,
      openBlockerCount: openBlockers.length,
      openSubtaskCount: openSubtasks.length,
      openCriticalCount: openCriticalDownstream.length,
      impactedTeamCount: impactedTeams.length,
      impactedTeams,
      crossProjectCount: crossProjectKeys.length,
      crossProjectKeys
    },
    openBlockers,
    openSubtasks
  };
}
