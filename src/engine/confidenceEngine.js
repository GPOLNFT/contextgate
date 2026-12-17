/**
 * Explainable Deterministic Release Confidence Engine (0–100).
 * Every point is mathematically accounted for with transparent rules, penalties, and evidence links.
 * Tailored for Fintech / Regulated Payment Change Control.
 */

const APPROVAL_KEYWORDS = ['security', 'risk', 'compliance', 'payment', 'qa', 'sign-off', 'signoff', 'approval', 'approved', 'cab'];
const ROLLBACK_KEYWORDS = ['rollback', 'revert', 'backout', 'feature flag', 'canary', 'kill switch'];
const TEST_EVIDENCE_KEYWORDS = ['test', 'qa', 'load test', 'idempotency', 'reconciliation', 'staging', 'uat', 'verified'];

/**
 * Extracts a numeric Confluence page ID from RemoteLink URLs, query strings, globalId, or Atlassian ARIs.
 */
export function extractConfluencePageId(link) {
  if (!link) return null;
  const url = String(link.object?.url || link.url || '');
  const globalId = String(link.globalId || '');

  const match =
    url.match(/\/pages\/(\d+)/) ||
    url.match(/[?&]pageId=(\d+)/) ||
    url.match(/page\/(\d+)/) ||
    globalId.match(/(?:^|[?&:,/])pageId=(\d+)/) ||
    globalId.match(/(?:^|[?&:,/])contentId=(\d+)/) ||
    globalId.match(/:page\/(\d+)/);

  return match ? match[1] : null;
}

/**
 * Redacts raw Atlassian AccountIDs while preserving display names for spec authorship traceability.
 */
export function sanitizeAuthorLabel(authorId, displayName) {
  if (displayName && String(displayName).trim()) {
    return String(displayName).trim();
  }
  if (!authorId) return 'Confluence User';
  let hash = 2166136261;
  const raw = String(authorId);
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `Confluence Editor #${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

function hasTextMatch(text, keywords) {
  const raw = String(text || '');
  if (!raw) return false;
  return keywords.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(raw);
  });
}

function extractPlainDescription(description) {
  if (!description) return '';
  if (typeof description === 'string') return description;
  // Atlassian Document Format (ADF) recursive text extractor
  const chunks = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.text === 'string') chunks.push(node.text);
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(description);
  return chunks.join(' ');
}

/**
 * Computes Confluence Spec-vs-Ticket Drift deterministically.
 */
export function evaluateConfluenceDrift(rootIssue, confluencePages = []) {
  const issueUpdated = rootIssue?.fields?.updated ? new Date(rootIssue.fields.updated).getTime() : null;
  const devStartedAt = rootIssue?.fields?.devStartedAt
    ? new Date(rootIssue.fields.devStartedAt).getTime()
    : (rootIssue?.fields?.created ? new Date(rootIssue.fields.created).getTime() : null);

  if (!confluencePages || confluencePages.length === 0) {
    return {
      status: 'MISSING',
      linkedCount: 0,
      staleCount: 0,
      postDevModifiedCount: 0,
      pages: [],
      summary: 'No technical specification or Architecture Decision Record (ADR) linked.'
    };
  }

  // Deduplicate linked Confluence pages by ID (preferring latest update / highest version)
  const dedupedMap = new Map();
  for (const page of confluencePages) {
    if (!page?.id) continue;
    const key = String(page.id);
    const existing = dedupedMap.get(key);
    if (!existing) {
      dedupedMap.set(key, page);
    } else {
      const prevTs = existing.lastUpdated ? new Date(existing.lastUpdated).getTime() : 0;
      const nextTs = page.lastUpdated ? new Date(page.lastUpdated).getTime() : 0;
      if (nextTs >= prevTs || (page.version || 0) > (existing.version || 0)) {
        dedupedMap.set(key, page);
      }
    }
  }
  const uniquePages = Array.from(dedupedMap.values());

  let postDevModifiedCount = 0;
  let staleCount = 0;

  const evaluatedPages = uniquePages.map((page) => {
    const pageUpdated = page.lastUpdated ? new Date(page.lastUpdated).getTime() : null;
    let driftState = 'ALIGNED';
    let driftDetail = 'Spec matches current development window.';

    if (pageUpdated && devStartedAt && pageUpdated > devStartedAt) {
      // Check if Confluence spec was updated significantly after Jira ticket was last touched
      if (!issueUpdated || pageUpdated > issueUpdated + 60 * 60 * 1000) {
        driftState = 'SPEC_DRIFT_DETECTED';
        driftDetail = 'Confluence spec was updated AFTER the latest Jira change update — verify engineering alignment.';
        postDevModifiedCount += 1;
      } else {
        driftState = 'UPDATED_DURING_DEV';
        driftDetail = 'Spec updated after ticket creation; Jira ticket was updated afterward.';
      }
    } else if (pageUpdated && issueUpdated && issueUpdated - pageUpdated > 30 * 24 * 60 * 60 * 1000) {
      driftState = 'POTENTIALLY_STALE';
      driftDetail = 'Spec has not been reviewed in over 30 days relative to recent code/ticket activity.';
      staleCount += 1;
    }

    return {
      id: page.id,
      title: page.title || `Confluence Page ${page.id}`,
      url: page.url || null,
      version: page.version || 1,
      lastUpdated: page.lastUpdated || null,
      author: page.author || 'Unknown',
      driftState,
      driftDetail
    };
  });

  const status = postDevModifiedCount > 0
    ? 'DRIFT'
    : (staleCount > 0 ? 'STALE' : 'ALIGNED');

  return {
    status,
    linkedCount: evaluatedPages.length,
    staleCount,
    postDevModifiedCount,
    pages: evaluatedPages,
    summary: postDevModifiedCount > 0
      ? `${postDevModifiedCount} linked spec(s) modified after latest ticket update.`
      : (staleCount > 0 ? `${staleCount} spec(s) older than 30 days.` : 'All linked specs are aligned.')
  };
}

/**
 * Evaluates a Jira issue + Blast Radius + Confluence context into an explainable 0–100 score.
 */
export function computeConfidenceScore({ rootIssue, blastGraph, confluencePages = [], comments = [], approvals = null }) {
  const fields = rootIssue?.fields || {};
  const descText = extractPlainDescription(fields.description);
  const commentText = (comments || []).map((c) => extractPlainDescription(c.body || c.text)).join(' ');
  const combinedText = `${fields.summary || ''} ${descText} ${commentText}`;
  const labels = Array.isArray(fields.labels) ? fields.labels.map((l) => l.toLowerCase()) : [];

  const driftReport = evaluateConfluenceDrift(rootIssue, confluencePages);
  const m = blastGraph.metrics;

  // Pillar 1: Blocker & Dependency Integrity (30 pts)
  let p1Earned = 30;
  const p1Deductions = [];
  if (m.openBlockerCount > 0) {
    const pen = Math.min(24, m.openBlockerCount * 12);
    p1Earned -= pen;
    p1Deductions.push(`-${pen} pts: ${m.openBlockerCount} open blocking issue(s) (${blastGraph.openBlockers.map((b) => b.key).join(', ')})`);
  }
  if (m.openCriticalCount > 0) {
    const pen = Math.min(6, m.openCriticalCount * 3);
    p1Earned -= pen;
    p1Deductions.push(`-${pen} pts: ${m.openCriticalCount} unresolved critical/highest downstream item(s)`);
  }
  p1Earned = Math.max(0, p1Earned);

  // Pillar 2: Approvals & Cross-Team Sign-Off (25 pts)
  let p2Earned = 25;
  const p2Deductions = [];
  const missingApprovals = [];
  let approvalProvenance = 'explicit';

  if (Array.isArray(approvals) && approvals.length > 0) {
    const pending = approvals.filter((a) => !a.approved);
    if (pending.length > 0) {
      const pen = Math.min(25, Math.round((pending.length / approvals.length) * 25));
      p2Earned -= pen;
      pending.forEach((p) => missingApprovals.push(p.team || p.role));
      p2Deductions.push(`-${pen} pts: Pending sign-off from ${missingApprovals.join(', ')} (explicit checklist)`);
    }
  } else {
    const hasExplicitApprovalLabel = labels.some((l) => APPROVAL_KEYWORDS.some((k) => l === k || l.includes(`${k}-approved`) || l.includes('signoff') || l.includes('sign-off')));
    const hasInferredApprovalComment = hasTextMatch(commentText, APPROVAL_KEYWORDS);
    if (!hasExplicitApprovalLabel && !hasInferredApprovalComment) {
      approvalProvenance = 'missing';
      p2Earned -= 12;
      missingApprovals.push('Security / Risk Sign-off');
      p2Deductions.push('-12 pts: No documented approval label or sign-off comment found');
    } else if (!hasExplicitApprovalLabel && hasInferredApprovalComment) {
      approvalProvenance = 'inferred';
      p2Earned -= 4;
      p2Deductions.push('-4 pts: Approval inferred from comments only (attach formal approval label for full credit)');
    }
    if (m.crossProjectCount > 0 && !hasExplicitApprovalLabel && !hasInferredApprovalComment) {
      p2Earned -= 8;
      missingApprovals.push(`Cross-project owner review (${m.crossProjectKeys.join(', ')})`);
      p2Deductions.push(`-${8} pts: Impacts ${m.crossProjectCount} external project(s) without cross-team sign-off`);
    }
    if (!fields.assignee) {
      p2Earned -= 5;
      p2Deductions.push('-5 pts: No release owner assigned');
    }
  }
  p2Earned = Math.max(0, p2Earned);

  // Pillar 3: Confluence Spec & ADR Freshness (20 pts)
  let p3Earned = 20;
  const p3Deductions = [];
  if (driftReport.status === 'MISSING') {
    p3Earned = 4;
    p3Deductions.push('-16 pts: No Confluence technical specification or ADR linked');
  } else if (driftReport.status === 'DRIFT') {
    const pen = Math.min(14, driftReport.postDevModifiedCount * 9);
    p3Earned -= pen;
    p3Deductions.push(`-${pen} pts: ${driftReport.postDevModifiedCount} Confluence spec(s) changed after latest Jira update`);
  } else if (driftReport.status === 'STALE') {
    p3Earned -= 5;
    p3Deductions.push('-5 pts: Linked spec has not been updated within 30 days of recent ticket changes');
  }
  p3Earned = Math.max(0, p3Earned);

  // Pillar 4: Verification & Rollback Evidence (15 pts, distinguishes explicit labels vs inferred prose)
  let p4Earned = 0;
  const p4Deductions = [];
  const hasExplicitRollback = labels.includes('rollback-ready');
  const hasInferredRollback = !hasExplicitRollback && hasTextMatch(combinedText, ROLLBACK_KEYWORDS);
  const hasRollback = hasExplicitRollback || hasInferredRollback;

  const hasExplicitTests = labels.includes('qa-verified');
  const hasInferredTests = !hasExplicitTests && hasTextMatch(combinedText, TEST_EVIDENCE_KEYWORDS);
  const hasTests = hasExplicitTests || hasInferredTests;

  if (hasExplicitRollback) {
    p4Earned += 8;
  } else if (hasInferredRollback) {
    p4Earned += 5;
    p4Deductions.push('-3 pts: Rollback inferred from text only (add "rollback-ready" label for explicit verification)');
  } else {
    p4Deductions.push('-8 pts: No rollback / backout / feature-flag plan documented');
  }
  if (hasExplicitTests) {
    p4Earned += 7;
  } else if (hasInferredTests) {
    p4Earned += 4;
    p4Deductions.push('-3 pts: Test evidence inferred from text only (add "qa-verified" label for explicit verification)');
  } else {
    p4Deductions.push('-7 pts: No staging / QA / reconciliation verification evidence found');
  }

  // Pillar 5: Subtask Completion & Execution Hygiene (10 pts)
  let p5Earned = 10;
  const p5Deductions = [];
  if (m.openSubtaskCount > 0) {
    const pen = Math.min(10, m.openSubtaskCount * 4);
    p5Earned -= pen;
    p5Deductions.push(`-${pen} pts: ${m.openSubtaskCount} open subtask(s) remaining`);
  }
  p5Earned = Math.max(0, p5Earned);

  const score = p1Earned + p2Earned + p3Earned + p4Earned + p5Earned;
  const scoreTier = score >= 85 ? 'HIGH' : (score >= 60 ? 'MODERATE' : 'LOW');

  const pillars = [
    {
      id: 'blockers',
      label: 'Blocker & Dependency Integrity',
      earned: p1Earned,
      max: 30,
      status: p1Earned === 30 ? 'pass' : (p1Earned >= 18 ? 'warn' : 'fail'),
      deductions: p1Deductions,
      rationale: p1Deductions.length === 0 ? 'Zero open blockers or unresolved critical dependencies.' : p1Deductions.join('; ')
    },
    {
      id: 'approvals',
      label: 'Approvals & Cross-Team Governance',
      earned: p2Earned,
      max: 25,
      status: p2Earned === 25 ? 'pass' : (p2Earned >= 15 ? 'warn' : 'fail'),
      deductions: p2Deductions,
      rationale: p2Deductions.length === 0 ? 'All required fintech & cross-team sign-offs recorded.' : p2Deductions.join('; ')
    },
    {
      id: 'spec_drift',
      label: 'Confluence Spec & ADR Alignment',
      earned: p3Earned,
      max: 20,
      status: p3Earned === 20 ? 'pass' : (p3Earned >= 12 ? 'warn' : 'fail'),
      deductions: p3Deductions,
      rationale: driftReport.summary
    },
    {
      id: 'evidence',
      label: 'Verification & Rollback Evidence',
      earned: p4Earned,
      max: 15,
      status: p4Earned === 15 ? 'pass' : (p4Earned >= 7 ? 'warn' : 'fail'),
      deductions: p4Deductions,
      rationale: p4Deductions.length === 0 ? 'Rollback strategy and QA/reconciliation evidence verified.' : p4Deductions.join('; ')
    },
    {
      id: 'hygiene',
      label: 'Subtask & Execution Hygiene',
      earned: p5Earned,
      max: 10,
      status: p5Earned === 10 ? 'pass' : (p5Earned >= 6 ? 'warn' : 'fail'),
      deductions: p5Deductions,
      rationale: p5Deductions.length === 0 ? 'All child subtasks completed.' : p5Deductions.join('; ')
    }
  ];

  const missingEvidence = [
    ...blastGraph.openBlockers.map((b) => ({
      severity: 'CRITICAL',
      category: 'Open Blocker',
      message: `Resolve blocking issue ${b.key}: ${b.summary}`,
      ref: b.key
    })),
    ...missingApprovals.map((team) => ({
      severity: 'HIGH',
      category: 'Missing Sign-off',
      message: `Obtain explicit sign-off from ${team}`,
      ref: team
    })),
    ...(driftReport.status === 'DRIFT'
      ? driftReport.pages.filter((p) => p.driftState === 'SPEC_DRIFT_DETECTED').map((p) => ({
          severity: 'HIGH',
          category: 'Spec Drift',
          message: `Re-verify "${p.title}" (v${p.version}) updated after Jira development`,
          ref: p.id
        }))
      : []),
    ...(driftReport.status === 'MISSING'
      ? [{
          severity: 'HIGH',
          category: 'Missing Spec',
          message: 'Link a Confluence Architecture Decision Record or Technical Spec',
          ref: 'Confluence'
        }]
      : []),
    ...(!hasRollback
      ? [{
          severity: 'MEDIUM',
          category: 'Rollback Plan',
          message: 'Document deterministic rollback / feature-flag kill-switch procedure',
          ref: rootIssue.key
        }]
      : []),
    ...(!hasTests
      ? [{
          severity: 'MEDIUM',
          category: 'Test Verification',
          message: 'Attach staging / reconciliation / idempotency test evidence',
          ref: rootIssue.key
        }]
      : [])
  ];

  const releaseGate = evaluateReleaseGate({
    score,
    openBlockers: blastGraph.openBlockers,
    driftReport,
    missingEvidence
  });

  return {
    score,
    maxScore: 100,
    scoreTier,
    releaseGate,
    verdict: releaseGate.label,
    verdictTone: releaseGate.tone,
    criticalRiskCount: missingEvidence.filter((e) => e.severity === 'CRITICAL' || e.severity === 'HIGH').length,
    pillars,
    driftReport,
    missingEvidence,
    provenanceSummary: {
      approvals: approvalProvenance,
      rollback: hasExplicitRollback ? 'explicit' : (hasInferredRollback ? 'inferred' : 'missing'),
      tests: hasExplicitTests ? 'explicit' : (hasInferredTests ? 'inferred' : 'missing')
    },
    formulaNote: 'Confidence Score (0–100) distinguishes explicit labels/approvals from inferred prose; Release Gate enforces hard blocker, spec-drift & pending HIGH sign-off rules.'
  };
}

/**
 * Evaluates hard policy release gate rules independently of the numeric Confidence Score.
 * Even a high-scoring release (e.g. 88/100) is BLOCKED if an open blocker exists.
 */
export function evaluateReleaseGate({ score, openBlockers = [], driftReport = {}, missingEvidence = [] }) {
  const triggeredRules = [];

  if (openBlockers.length > 0) {
    triggeredRules.push({
      ruleId: 'GATE-G1',
      severity: 'BLOCKED',
      reason: `${openBlockers.length} open blocking issue(s): ${openBlockers.map((b) => b.key).join(', ')}`
    });
  }

  if (driftReport.status === 'DRIFT') {
    triggeredRules.push({
      ruleId: 'GATE-G2',
      severity: 'HOLD',
      reason: 'Confluence technical specification changed after Jira development activity.'
    });
  }

  if (score < 60) {
    triggeredRules.push({
      ruleId: 'GATE-G3',
      severity: 'BLOCKED',
      reason: `Confidence Score (${score}/100) is below minimum threshold (60).`
    });
  } else if (score < 85) {
    triggeredRules.push({
      ruleId: 'GATE-G3',
      severity: 'HOLD',
      reason: `Confidence Score (${score}/100) is below auto-pass threshold (85).`
    });
  }

  const highPending = (missingEvidence || []).filter((e) => e.severity === 'HIGH');
  if (highPending.length > 0 && !triggeredRules.some((r) => r.ruleId === 'GATE-G2')) {
    triggeredRules.push({
      ruleId: 'GATE-G4',
      severity: 'HOLD',
      reason: `${highPending.length} required sign-off / high-priority gate(s) pending: ${highPending.map((e) => e.ref).join(', ')}.`
    });
  }

  const hasBlockedRule = triggeredRules.some((r) => r.severity === 'BLOCKED');
  const hasHoldRule = triggeredRules.some((r) => r.severity === 'HOLD');

  let status = 'PASS';
  let label = 'READY TO SHIP';
  let tone = 'success';

  if (hasBlockedRule) {
    status = 'BLOCKED';
    label = 'BLOCKED — DO NOT SHIP';
    tone = 'danger';
  } else if (hasHoldRule) {
    status = 'HOLD';
    label = 'CONDITIONAL HOLD';
    tone = 'warning';
  }

  return {
    status,
    label,
    tone,
    triggeredRules,
    summary: triggeredRules.length === 0
      ? 'All deterministic release gate rules passed (0 blockers, aligned specs, score >= 85).'
      : triggeredRules.map((r) => `[${r.ruleId}] ${r.reason}`).join(' | ')
  };
}
