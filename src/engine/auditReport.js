import { createHash } from 'node:crypto';

/**
 * Generates an immutable, deterministic Fintech Change & Audit Dossier.
 */
export function createAuditDossier({ rootIssue, blastGraph, confidence, actor = 'ContextGate Engine', mode = 'live' }) {
  const generatedAt = new Date().toISOString();
  const payload = {
    issueKey: rootIssue.key,
    summary: rootIssue.fields?.summary || rootIssue.key,
    projectKey: rootIssue.fields?.project?.key || rootIssue.key.split('-')[0],
    mode,
    actor,
    generatedAt,
    score: confidence.score,
    verdict: confidence.verdict,
    criticalRiskCount: confidence.criticalRiskCount,
    blastMetrics: blastGraph.metrics,
    pillars: confidence.pillars.map((p) => ({
      id: p.id,
      label: p.label,
      earned: p.earned,
      max: p.max,
      status: p.status,
      rationale: p.rationale
    })),
    confluenceSpecs: confidence.driftReport.pages.map((p) => ({
      id: p.id,
      title: p.title,
      version: p.version,
      lastUpdated: p.lastUpdated,
      driftState: p.driftState
    })),
    missingEvidence: confidence.missingEvidence
  };

  const digest = createHash('sha256')
    .update(JSON.stringify({ ...payload, generatedAt: 'deterministic-content' }))
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();

  const snapshotId = `CG-${rootIssue.key}-${digest}`;

  const markdown = buildAuditMarkdown(snapshotId, payload);

  return {
    snapshotId,
    integrityHash: digest,
    ...payload,
    markdown
  };
}

function buildAuditMarkdown(snapshotId, data) {
  const lines = [
    `# ContextGate Change & Release Audit Dossier`,
    ``,
    `- **Snapshot ID:** \`${snapshotId}\``,
    `- **Change / Ticket:** \`${data.issueKey}\` — ${data.summary}`,
    `- **Generated At (UTC):** ${data.generatedAt}`,
    `- **Data Mode:** ${data.mode.toUpperCase()}`,
    `- **Release Confidence Score:** **${data.score}/100** (${data.verdict})`,
    `- **Integrity Hash (SHA-256 prefix):** \`${snapshotId.split('-').pop()}\``,
    ``,
    `> *Note: This dossier records deterministic Jira/Confluence dependency and governance traceability evidence. It supports internal change review and audit readiness and does not constitute legal or regulatory certification.*`,
    ``,
    `## 1. Blast Radius Summary`,
    `- **Impacted Work Items:** ${data.blastMetrics.totalNodes} (${data.blastMetrics.directNeighbors} direct, ${data.blastMetrics.transitiveNodes} transitive)`,
    `- **Impacted Teams / Components:** ${data.blastMetrics.impactedTeams.join(', ')}`,
    `- **Cross-Project Footprint:** ${data.blastMetrics.crossProjectCount > 0 ? data.blastMetrics.crossProjectKeys.join(', ') : 'Single Project'}`,
    `- **Open Blockers:** ${data.blastMetrics.openBlockerCount}`,
    ``,
    `## 2. Explainable Confidence Breakdown`,
    `| Pillar | Score | Status | Rationale |`,
    `| :--- | :---: | :---: | :--- |`,
    ...data.pillars.map((p) => `| ${p.label} | ${p.earned}/${p.max} | ${p.status.toUpperCase()} | ${p.rationale} |`),
    ``,
    `## 3. Confluence Specification Traceability`,
    ...(data.confluenceSpecs.length === 0
      ? [`- No Confluence technical specification or ADR linked.`]
      : data.confluenceSpecs.map((s) => `- **${s.title}** (v${s.version}, updated ${s.lastUpdated || 'N/A'}) — \`${s.driftState}\``)),
    ``,
    `## 4. Actionable Gates & Missing Evidence`,
    ...(data.missingEvidence.length === 0
      ? [`- All deterministic gates satisfied. Ready for controlled release.`]
      : data.missingEvidence.map((m) => `- **[${m.severity}] ${m.category}:** ${m.message} *(Ref: ${m.ref})*`))
  ];

  return lines.join('\n');
}
