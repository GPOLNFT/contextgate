# ContextGate — Devpost Submission Kit (Codegeist 2026)

## Project Name
**ContextGate**

## Tagline (Elevator Pitch)
Deterministic Release Intelligence, Blast-Radius Graph & Audit Traceability Engine for Fintech and Regulated Engineering Teams.

## Track & Bonus Categories
- **Primary Track:** Apps for Specialized Industries *(Fintech / Payment Change Control)*
- **Bonus Categories:**
  - Best App with Atlassian MCP (`rovo:mcp`)
  - Best Apps with Teamwork Graph Integration (`requestTeamworkGraph()`)

---

## Inspiration
In regulated industries like fintech, payments, and banking infrastructure, shipping a "Done" Jira ticket without full organizational context carries severe operational risk. Engineering leads routinely miss silent cross-project blockers, downstream team dependencies, or Confluence Architecture Decision Records (ADRs) updated *after* development began. Existing AI plugins simply summarize tickets using expensive LLM tokens—offering opaque guesses instead of verifiable audit evidence.

**ContextGate** solves this with a **100% deterministic, zero-hallucination release gate** built natively on Atlassian Forge (`Runs on Atlassian` eligible, zero external LLM API calls).

---

## What It Does
1. **Interactive Blast-Radius Dependency Graph (Custom UI):** Traverses Jira `issuelinks` (`blocks`, `is blocked by`, `relates to`, cross-project links) and `subtasks` using a cycle-safe BFS algorithm up to depth 2, visualizing direct and ripple impacts across teams and components.
2. **Explainable Deterministic Release Confidence (0–100):** Computes a transparent, mathematically auditable score across 5 weighted pillars:
   - **Blocker & Dependency Integrity (30 pts)**
   - **Approvals & Cross-Team Governance (25 pts)**
   - **Confluence Spec & ADR Alignment (20 pts)**
   - **Verification & Rollback Evidence (15 pts)**
   - **Subtask & Execution Hygiene (10 pts)**
3. **Confluence Spec-vs-Ticket Drift Control:** Compares linked Confluence page version timestamps against Jira development and update windows, raising `SPEC_DRIFT_DETECTED` when specifications change after engineering work.
4. **Immutable Audit Dossier & Forge KVS Trail:** Generates signed SHA-256 Markdown audit dossiers (`CG-<ISSUE>-<HASH>`) persisted in `@forge/kvs` for internal change review and audit readiness *(explicitly providing change traceability evidence rather than legal/regulatory certification)*.
5. **Teamwork Graph & Atlassian Rovo MCP:** Enriches team context via `requestTeamworkGraph()` and exposes 3 deterministic tools (`analyze-release-blast-radius`, `check-confluence-spec-drift`, `generate-audit-dossier`) via `rovo:mcp` so external AI agents receive pre-verified context in a single call.

---

## How We Built It
- **Platform:** Atlassian Forge (`nodejs24.x`, Custom UI React + Vite, `@forge/api`, `@forge/resolver`, `@forge/kvs`, `@forge/bridge`).
- **Pure Deterministic Engine:** Modular ES modules (`src/engine/`) tested with `node --test` (8/8 unit tests passing) with zero external API keys or LLM token overhead.
- **Built-in Fintech Sandbox Mode:** Allows instant evaluation of a multi-project SEPA Instant Settlement scenario (`PAY-1042`, `PAY-1039`, `PAY-1031`) alongside live Jira + Confluence data.

---

## Judge Testing Instructions
1. Install ContextGate using the **Forge Production Distribution Link** onto a Jira + Confluence Cloud site.
2. Open any Jira project → click **ContextGate** in the project navigation (or open any Jira issue → **ContextGate Release Check** panel).
3. Inspect live Jira issues directly, or click **Load Fintech Sandbox** in the top bar to evaluate a full multi-project fintech payment scenario (`PAY-1042` blocked at 59–61/100 with `SEC-318` blocker & `SPEC_DRIFT_DETECTED`, `PAY-1039` conditional hold, `PAY-1031` ready at 100/100).
4. Click **Generate Audit Dossier** to generate and store an immutable SHA-256 snapshot in Forge KVS, then download or copy the `.md` dossier.
