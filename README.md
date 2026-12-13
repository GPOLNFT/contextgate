# ContextGate — Release Intelligence & Audit Engine

> **Codegeist 2026 · Apps for Specialized Industries (Fintech Payment Systems)**  
> *Build with context. Ship with confidence.*

**ContextGate** is a deterministic, zero-hallucination release gate built natively on **Atlassian Forge** (`Runs on Atlassian` eligible). It maps cross-project Jira dependencies into an interactive **Blast-Radius Graph**, computes an explainable **0–100 Release Confidence Score**, catches **Confluence Spec Drift**, enriches ownership with **Teamwork Graph**, exposes **3 Rovo MCP tools**, and exports immutable **SHA-256 Audit Dossiers** — with **zero external LLM API keys or servers**.

---

## Why ContextGate? (Problem & Solution)

In fintech, payments, and regulated engineering, marking a Jira ticket "Done" does not prove a change is safe to ship:
- Silent upstream security or compliance blockers live in other Jira projects (`SEC`, `CMP`).
- Downstream settlement or treasury jobs depend on the change.
- Technical specs / ADRs in Confluence get updated *after* engineering started.
- Existing AI plugins burn LLM tokens summarizing tickets without producing auditable, deterministic proof.

**ContextGate solves this deterministically inside Jira:**
1. **Interactive Blast-Radius Graph:** Cycle-safe BFS traversal across Jira `issuelinks` (`blocks`, `is blocked by`, `relates to`) and `subtasks` up to depth 2, highlighting open blockers and cross-team impact.
2. **Explainable 5-Pillar Readiness Score (0–100):** Every point is mathematically accounted for:

| Pillar | Weight | What It Verifies Deterministically |
| :--- | :---: | :--- |
| **Blocker & Dependency Integrity** | **30 pts** | Open incoming blockers & unresolved critical downstream items |
| **Approvals & Cross-Team Governance** | **25 pts** | Documented security/risk/QA sign-off & cross-project owner review |
| **Confluence Spec & ADR Alignment** | **20 pts** | Linked Confluence specs & `SPEC_DRIFT_DETECTED` timestamp checks |
| **Verification & Rollback Evidence** | **15 pts** | Documented rollback/kill-switch strategy & QA/staging evidence |
| **Subtask & Execution Hygiene** | **10 pts** | Completion of child subtasks before release |

3. **Immutable Audit Dossier (`@forge/kvs`):** Generates deterministic SHA-256 snapshot IDs (`CG-<ISSUE>-<HASH>`) and downloadable `.md` dossiers for internal change reviews *(provides change traceability evidence; does not constitute legal or regulatory certification)*.
4. **Teamwork Graph (`requestTeamworkGraph()`):** Queries live Atlassian Teamwork Graph (`atlassianUserAssignedJiraWorkItems`) with safe non-blocking fallback.
5. **Atlassian Rovo MCP (`rovo:mcp`):** Exposes 3 deterministic tools over Atlassian's Forge MCP gateway (`https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754`):
   - `analyze-release-blast-radius` (`GET`)
   - `check-confluence-spec-drift` (`GET`)
   - `generate-audit-dossier` (`CREATE`)

---

## Architecture

- [`manifest.yml`](manifest.yml) — `jira:projectPage`, `jira:issuePanel`, `rovo:mcp`, 3 `action` modules, `nodejs24.x`, read-only + `storage:app` + Teamwork Graph scopes.
- [`src/engine/blastRadius.js`](src/engine/blastRadius.js) — Cycle-safe BFS dependency graph & reverse-mirror edge deduplication.
- [`src/engine/confidenceEngine.js`](src/engine/confidenceEngine.js) — Weighted 5-pillar scoring & Confluence spec-drift detector.
- [`src/engine/auditReport.js`](src/engine/auditReport.js) — SHA-256 deterministic Markdown Audit Dossier builder.
- [`src/engine/teamworkGraph.js`](src/engine/teamworkGraph.js) — Curated `requestTeamworkGraph()` enrichment layer.
- [`src/mcpHandlers.js`](src/mcpHandlers.js) — `rovo:mcp` action handlers.
- [`src/resolvers.js`](src/resolvers.js) — Jira REST v3 + Confluence v2 + Forge KVS resolvers + **Fintech Sandbox Mode** (`PAY-1042`, `PAY-1039`, `PAY-1031`).
- [`static/contextgate-ui/`](static/contextgate-ui/) — React + Vite Forge Custom UI command center.
- [`tests/engine.test.js`](tests/engine.test.js) — Unit tests (`node --test`, 8/8 passing).

---

## Judge Testing Guide

1. Install ContextGate using the **Production Distribution Link** onto a Jira + Confluence Cloud site.
2. Open any Jira project → click **ContextGate** in the project navigation (or open any Jira issue → **ContextGate Release Check** panel).
3. Test directly on your live Jira & Confluence issues, **or** click **Load Fintech Sandbox** in the header to evaluate a multi-project SEPA Instant payment scenario:
   - **`PAY-1042`** (`63/100 · BLOCKED — DO NOT SHIP`): Open blocker `SEC-318`, 8 impacted items across 5 projects, `ADR-047 v6` `SPEC_DRIFT_DETECTED`.
   - **`PAY-1039`** (`92/100 · READY TO SHIP` / conditional review): Clean dependency footprint.
   - **`PAY-1031`** (`100/100 · READY TO SHIP`): All gates satisfied.
4. Click **Generate Audit Dossier** to sign and persist an immutable snapshot in `@forge/kvs`, then copy or download the `.md` report.

---

## Local Verification & Build

```bash
npm install
npm --prefix static/contextgate-ui install
npm test
npm run build:ui
forge lint
```

## Privacy
See [PRIVACY.md](PRIVACY.md). ContextGate stores no personal user data (`AccountID`/email) on external servers and runs 100% natively on Atlassian Forge.
