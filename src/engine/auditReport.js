import { createHash } from 'node:crypto';

/**
 * Recursively sorts object keys for canonical deterministic JSON hashing.
 */
export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

export function sanitizeTeamworkGraphProof(proof) {
  if (!proof) return null;
  const userAriHash = proof.userAriHash || (
    proof.userAri
      ? createHash('sha256').update(String(proof.userAri)).digest('hex').slice(0, 16).toUpperCase()
      : null
  );
  return {
    query: proof.query,
    userAriHash,
    traversedNodeIds: proof.traversedNodeIds || [],
    verifiedAt: proof.verifiedAt || null
  };
}

export function buildCanonicalAuditPayload(dossier) {
  return {
    issueKey: dossier.issueKey,
    summary: dossier.summary,
    projectKey: dossier.projectKey,
    mode: dossier.mode,
    actor: dossier.actor,
    generatedAt: dossier.generatedAt,
    score: dossier.score,
    scoreTier: dossier.scoreTier,
    releaseGate: dossier.releaseGate,
    verdict: dossier.verdict,
    criticalRiskCount: dossier.criticalRiskCount,
    blastMetrics: dossier.blastMetrics,
    pillars: dossier.pillars,
    confluenceSpecs: dossier.confluenceSpecs,
    missingEvidence: dossier.missingEvidence,
    teamworkGraphProof: sanitizeTeamworkGraphProof(dossier.teamworkGraphProof)
  };
}

export function computeCanonicalSha256(canonicalPayload) {
  return createHash('sha256')
    .update(canonicalStringify(canonicalPayload))
    .digest('hex')
    .toUpperCase();
}

/**
 * Generates an immutable, cryptographically verifiable Fintech Change & Audit Dossier.
 */
export function createAuditDossier({
  rootIssue,
  blastGraph,
  confidence,
  teamworkContext = null,
  actor = 'ContextGate Engine',
  mode = 'live',
  generatedAt = new Date().toISOString()
}) {
  const payload = {
    issueKey: rootIssue.key,
    summary: rootIssue.fields?.summary || rootIssue.key,
    projectKey: rootIssue.fields?.project?.key || rootIssue.key.split('-')[0],
    mode,
    actor,
    generatedAt,
    score: confidence.score,
    scoreTier: confidence.scoreTier || (confidence.score >= 85 ? 'HIGH' : (confidence.score >= 60 ? 'MODERATE' : 'LOW')),
    releaseGate: confidence.releaseGate || {
      status: confidence.verdictTone === 'success' ? 'PASS' : (confidence.verdictTone === 'warning' ? 'HOLD' : 'BLOCKED'),
      label: confidence.verdict,
      summary: confidence.verdict
    },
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
    missingEvidence: confidence.missingEvidence,
    teamworkGraphProof: sanitizeTeamworkGraphProof(teamworkContext?.proof)
  };

  const canonicalPayload = buildCanonicalAuditPayload(payload);
  const integrityHash = computeCanonicalSha256(canonicalPayload);
  const snapshotId = `CG-${rootIssue.key}-${integrityHash.slice(0, 12)}`;
  const markdown = buildAuditMarkdown(snapshotId, integrityHash, payload);

  return {
    snapshotId,
    hashAlgorithm: 'SHA-256',
    integrityHash,
    ...payload,
    markdown
  };
}

/**
 * Recomputes canonical SHA-256 over a stored or exported Audit Dossier to detect tampering.
 */
export function verifyAuditDossier(dossier) {
  if (!dossier || !dossier.integrityHash) {
    return { valid: false, algorithm: 'SHA-256', reason: 'Missing dossier or integrityHash' };
  }
  const canonicalPayload = buildCanonicalAuditPayload(dossier);
  const recomputedHash = computeCanonicalSha256(canonicalPayload);
  const expected = String(dossier.integrityHash).toUpperCase();
  let valid = recomputedHash === expected;
  let verifiedHash = recomputedHash;

  // Preserve backward verification for pre-v2 KVS snapshots that hashed raw teamworkGraphProof.userAri
  if (!valid && dossier.teamworkGraphProof?.userAri && !dossier.teamworkGraphProof?.userAriHash) {
    const legacyHash = computeCanonicalSha256({
      ...canonicalPayload,
      teamworkGraphProof: dossier.teamworkGraphProof
    });
    if (legacyHash === expected) {
      valid = true;
      verifiedHash = legacyHash;
    }
  }

  return {
    valid,
    algorithm: 'SHA-256',
    snapshotId: dossier.snapshotId,
    expectedHash: expected,
    recomputedHash: verifiedHash,
    reason: valid ? 'Canonical SHA-256 signature verified intact.' : 'Hash mismatch: dossier content was altered.'
  };
}

function buildAuditMarkdown(snapshotId, integrityHash, data) {
  const lines = [
    `# ContextGate Change & Release Audit Dossier`,
    ``,
    `- **Snapshot ID:** \`${snapshotId}\``,
    `- **Change / Ticket:** \`${data.issueKey}\` — ${data.summary}`,
    `- **Generated At (UTC):** ${data.generatedAt}`,
    `- **Data Mode:** ${data.mode.toUpperCase()}`,
    `- **Confidence Score:** **${data.score}/100** (${data.scoreTier})`,
    `- **Release Gate:** **${data.releaseGate.status}** (${data.verdict})`,
    `- **SHA-256 Integrity Hash:** \`${integrityHash}\``,
    ``,
    `> *Note: This dossier records deterministic Jira/Confluence dependency and governance traceability evidence. It supports internal change review and audit readiness and does not constitute legal or regulatory certification.*`,
    ``,
    `## 1. Release Gate Evaluation`,
    `- ${data.releaseGate.summary || data.verdict}`,
    ``,
    `## 2. Blast Radius Summary`,
    `- **Impacted Work Items:** ${data.blastMetrics.impactedNodes ?? Math.max(0, (data.blastMetrics.totalNodes || 1) - 1)} downstream (+ root \`${data.issueKey}\`; max depth ${data.blastMetrics.maxDepthReached || 1}; ${data.blastMetrics.directNeighbors} direct, ${data.blastMetrics.transitiveNodes} transitive)`,
    `- **Impacted Teams / Components:** ${data.blastMetrics.impactedTeams.join(', ')}`,
    `- **Cross-Project Footprint:** ${data.blastMetrics.crossProjectCount > 0 ? data.blastMetrics.crossProjectKeys.join(', ') : 'Single Project'}`,
    `- **Open Blockers:** ${data.blastMetrics.openBlockerCount}`,
    ``,
    `## 3. Explainable Confidence Breakdown`,
    `| Pillar | Score | Status | Rationale |`,
    `| :--- | :---: | :---: | :--- |`,
    ...data.pillars.map((p) => `| ${p.label} | ${p.earned}/${p.max} | ${p.status.toUpperCase()} | ${p.rationale} |`),
    ``,
    `## 4. Confluence Specification Traceability`,
    ...(data.confluenceSpecs.length === 0
      ? [`- No Confluence technical specification or ADR linked.`]
      : data.confluenceSpecs.map((s) => `- **${s.title}** (v${s.version}, updated ${s.lastUpdated || 'N/A'}) — \`${s.driftState}\``)),
    ``,
    `## 5. Actionable Gates & Missing Evidence`,
    ...(data.missingEvidence.length === 0
      ? [`- All deterministic gates satisfied. Ready for controlled release.`]
      : data.missingEvidence.map((m) => `- **[${m.severity}] ${m.category}:** ${m.message} *(Ref: ${m.ref})*`)),
    ``,
    `## 6. Teamwork Graph Proof`,
    ...(data.teamworkGraphProof
      ? [`- Query: \`${data.teamworkGraphProof.query}\` | User Ref (SHA-256): \`${data.teamworkGraphProof.userAriHash || 'redacted'}\` | Nodes Traversed: ${(data.teamworkGraphProof.traversedNodeIds || []).length}`]
      : [`- Teamwork Graph live query not attached in current mode.`])
  ];

  return lines.join('\n');
}
