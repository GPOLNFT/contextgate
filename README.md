# ContextGate — Release Intelligence & Audit Engine

> **Codegeist 2026 · Apps for Specialized Industries (Fintech Payment Systems)**  
> *Build with context. Ship with confidence.*

ContextGate is an Atlassian Forge application that computes a **deterministic, explainable Release Confidence Score (0–100)**, renders an interactive **Blast-Radius Dependency Graph**, detects **Confluence Spec-vs-Ticket Drift**, and generates **immutable SHA-256 Audit Dossiers** for regulated engineering & fintech release teams — with **zero external LLM API dependencies**.

---

## Core Architecture

- **`src/engine/blastRadius.js`** — Cycle-safe BFS traversal across Jira `issuelinks` (`blocks`, `is blocked by`, `relates to`) and `subtasks`, tracking depth, open blockers, impacted teams, and cross-project footprint.
- **`src/engine/confidenceEngine.js`** — Explainable 5-pillar deterministic scoring formula (100 points total):
  1. **Blocker & Dependency Integrity (30 pts)**
  2. **Approvals & Cross-Team Governance (25 pts)**
  3. **Confluence Spec & ADR Alignment (20 pts)**
  4. **Verification & Rollback Evidence (15 pts)**
  5. **Subtask & Execution Hygiene (10 pts)**
- **`src/engine/auditReport.js`** — Generates deterministic SHA-256 snapshot IDs and exportable `.md` Audit Dossiers stored in `@forge/kvs`.
- **`src/engine/teamworkGraph.js`** — Enriches release context with Atlassian Teamwork Graph (`requestTeamworkGraph()`) with safe non-blocking fallback.
- **`src/mcpHandlers.js`** — Exposes 3 deterministic tools via `rovo:mcp` (`analyze-release-blast-radius`, `check-confluence-spec-drift`, `generate-audit-dossier`).
- **`src/resolvers.js`** — Forge Resolver connecting live Jira REST v3 (`/rest/api/3/issue`, `/remotelink`, `/search/jql`) and Confluence v2 (`/wiki/api/v2/pages/{id}`), with an instant **Fintech Sandbox Mode** (`PAY-1042`, `PAY-1039`, `PAY-1031`).
- **`static/contextgate-ui/`** — Custom UI React + Vite command center (`jira:projectPage` & `jira:issuePanel`).

---

## Local Verification & Build

```bash
# 1. Run deterministic engine unit tests
npm test

# 2. Build the Custom UI bundle
npm run build:ui

# 3. Preview UI locally in browser (Fintech Sandbox Mode)
npm --prefix static/contextgate-ui run dev
```

## Deploy to Atlassian Cloud (Forge)

```bash
forge login
forge register
forge deploy
forge install
```
