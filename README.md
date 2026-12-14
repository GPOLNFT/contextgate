# ContextGate — Release Intelligence & Audit Engine

> **Codegeist 2026 · Apps for Specialized Industries (Fintech Payment Systems)**  
> *Build with context. Ship with confidence.*  
> 🎥 **[Watch Demo Video (2m 21s, YouTube)](https://www.youtube.com/watch?v=FQiGb9P1lsg)** · 🏆 **[Devpost Submission](https://devpost.com/software/contextgate-pe3nj7)**

**ContextGate** is a deterministic, zero-hallucination release gate built natively on **Atlassian Forge** (`Runs on Atlassian` eligible). It maps 2-hop cross-project Jira dependencies (including parent epics) into an interactive **Blast-Radius Graph**, separates an explainable **0–100 Confidence Score** from a hard-rule **Release Gate (`PASS` / `HOLD` / `BLOCKED`)**, catches **Confluence Spec Drift**, enriches ownership with **Teamwork Graph**, exposes **3 Rovo MCP tools**, and exports tamper-evident **SHA-256 Audit Dossiers** — with **zero external LLM API keys or servers**.

---

## Why ContextGate? (Problem & Solution)

In fintech, payments, and regulated engineering, marking a Jira ticket "Done" does not prove a change is safe to ship:
- Silent upstream security or compliance blockers live in other Jira projects (`SEC`, `CMP`).
- Downstream settlement or treasury jobs depend on the change.
- Technical specs / ADRs in Confluence get updated *after* engineering started.
- Existing AI plugins burn LLM tokens summarizing tickets without producing auditable, deterministic proof.

**ContextGate solves this deterministically inside Jira:**
1. **Interactive Blast-Radius Graph:** 2-hop cycle-safe BFS traversal across Jira `issuelinks` (`blocks`, `is blocked by`, `relates to`), `subtasks`, and `parent` epics (with reverse-mirror edge deduplication), highlighting open blockers and cross-team impact.
2. **Separated Confidence Score (0–100) & Deterministic Release Gate:**
   - **Confidence Score (`0–100`):** Quantifies evidence completeness across 5 weighted pillars (`HIGH >= 85`, `MODERATE 60–84`, `LOW < 60`):
   - **Release Gate (`PASS` / `HOLD` / `BLOCKED`):** Independently enforces hard policy rules (`GATE-G1`: zero open blockers, `GATE-G2`: zero `SPEC_DRIFT_DETECTED`, `GATE-G3`: score threshold)—so even an `88/100` release is strictly `BLOCKED` while a security blocker remains open.

| Pillar | Weight | What It Verifies Deterministically |
| :--- | :---: | :--- |
| **Blocker & Dependency Integrity** | **30 pts** | Open incoming blockers & unresolved critical downstream items |
| **Approvals & Cross-Team Governance** | **25 pts** | Documented security/risk/QA sign-off & cross-project owner review |
| **Confluence Spec & ADR Alignment** | **20 pts** | Linked Confluence specs & `SPEC_DRIFT_DETECTED` timestamp checks |
| **Verification & Rollback Evidence** | **15 pts** | Documented rollback/kill-switch strategy & QA/staging evidence |
| **Subtask & Execution Hygiene** | **10 pts** | Completion of child subtasks before release |

3. **Tamper-Evident Audit Dossier (`@forge/kvs`):** Generates canonical 64-character SHA-256 snapshot IDs (`CG-<ISSUE>-<HASH>`) and downloadable `.md` dossiers with built-in **Verify SHA-256** tamper detection for internal change reviews *(provides change traceability evidence; does not constitute legal or regulatory certification)*.
4. **Teamwork Graph (`requestTeamworkGraph()`):** Queries live Atlassian Teamwork Graph (`atlassianUserAssignedJiraWorkItems`) with safe non-blocking fallback.
5. **Atlassian Rovo MCP (`rovo:mcp`):** Exposes 3 deterministic tools over Atlassian's Forge MCP gateway (`https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754`):
   - `analyze-release-blast-radius` (`GET`)
   - `check-confluence-spec-drift` (`GET`)
   - `generate-audit-dossier` (`CREATE`)

---

## Architecture

- [`manifest.yml`](manifest.yml) — `jira:projectPage`, `jira:issuePanel`, `rovo:mcp`, 3 `action` modules, `nodejs24.x`, read-only + `storage:app` + Teamwork Graph scopes.
- [`src/engine/blastRadius.js`](src/engine/blastRadius.js) — Cycle-safe BFS dependency graph & reverse-mirror edge deduplication.
- [`src/engine/confidenceEngine.js`](src/engine/confidenceEngine.js) — Weighted 5-pillar Confidence Score, independent `evaluateReleaseGate()` rules, and Confluence spec-drift detector.
- [`src/engine/auditReport.js`](src/engine/auditReport.js) — Canonical 64-char SHA-256 Audit Dossier builder & `verifyAuditDossier()` tamper detector.
- [`src/engine/teamworkGraph.js`](src/engine/teamworkGraph.js) — Curated `requestTeamworkGraph()` enrichment layer (`LIVE` / `SANDBOX` / `FALLBACK`).
- [`src/mcpHandlers.js`](src/mcpHandlers.js) — `rovo:mcp` action handlers.
- [`src/resolvers.js`](src/resolvers.js) — 2-hop Jira REST v3 + Confluence v2 + Forge KVS resolvers + **Fintech Sandbox Mode** (`PAY-1042`, `PAY-1039`, `PAY-1031`).
- [`static/contextgate-ui/`](static/contextgate-ui/) — React + Vite Forge Custom UI command center.
- [`tests/engine.test.js`](tests/engine.test.js) — Unit tests (`node --test`, 14/14 passing).

---

## Screenshots

| Blocked Release Gate & 2-Hop Blast Graph (`PAY-1042`) | Confluence Spec Drift, Teamwork Graph & Rovo MCP |
| :---: | :---: |
| ![ContextGate Blast Radius PAY-1042](docs/screenshots/01_blast_radius_pay1042.png) | ![Confluence Spec Drift & MCP Tools](docs/screenshots/02_spec_drift_mcp.png) |

| Ready to Ship (`PAY-1031 · 100/100`) | Verifiable SHA-256 Audit Dossier Modal |
| :---: | :---: |
| ![ContextGate Ready PAY-1031](docs/screenshots/03_ready_pay1031.png) | ![SHA-256 Audit Dossier Verification](docs/screenshots/04_audit_dossier_sha256.png) |

---

## Judge Testing Guide

1. **Install ContextGate** onto a Jira + Confluence Cloud site using the live **[Production Distribution Link](https://developer.atlassian.com/console/install/4b7e795d-fc46-4b11-bef2-c2d2f9db4754?signature=AYABeDnmryhiSshs4h7nLsJoHvoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnTLskDgFv2iW6aAO2uJPdgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBxGJnAjGL0%2FMq7H6AIBEIA7TirJPlLa%2Fyx6aksmIAs4zUGMjkoV4jphSAats9AKHUZMaOVIT1KLcPqQkADAUGwceRtsjJj6QZAE3FYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEZ3ufgAIyOca4ssCSYVWMJAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMUHYYHbUX1TRQ437UAgEQgDtBSUis0Jyf5SF%2Fr%2F94javp8KVY9dXQz%2Be8RRMW0M%2FQ6pfX9iZGEJxxRSN2uGhFcqJadTcuOdafseU4gwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdxmxLnfOgMUDNQaXXI8w8kAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyMoEl1vGTS6t%2BoFdQCARCAOzPbsIoXT1UypY7F4mj8645d0RVvWcRtAdPAPbaQDhRINXko1cWK4rUy3q8Eh0z3XIdWh7wliKR87p3%2FAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAEOPl968Wq1awQCES9exhT%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIiTSljjHHDD2Jp%2BObXoR18dW9sx6jfFL2dTLCygIrZ3l8ZwNpWJGGZzOA%2FWsE%2Bj%2F6dUcMltkYhItExhJzMePvbs1c%3D&product=confluence&product=jira)**.
2. Open any Jira project → click **ContextGate** in the project navigation (or open any Jira issue → **ContextGate Release Check** panel).
3. Test directly on your live Jira & Confluence issues, **or** click **Load Fintech Sandbox** in the header to evaluate a multi-project SEPA Instant payment scenario:
   - **`PAY-1042`** (`63/100 · BLOCKED — DO NOT SHIP`): Open blocker `SEC-318`, 7 impacted downstream items across 5 cross-project dependencies, `ADR-047 v6` `SPEC_DRIFT_DETECTED`.
   - **`PAY-1039`** (`92/100 · READY TO SHIP` / conditional review): Clean dependency footprint.
   - **`PAY-1031`** (`100/100 · READY TO SHIP`): All gates satisfied.
4. Click **Generate Audit Dossier** to sign and persist a tamper-evident SHA-256 snapshot in `@forge/kvs`, run **Verify SHA-256**, and copy or download the `.md` report.

---

## Local Verification & Build

```bash
npm install
npm --prefix static/contextgate-ui install
npm test
npm run build:ui
forge lint
```

## Privacy & License
See [PRIVACY.md](PRIVACY.md) and [LICENSE](LICENSE) (MIT). ContextGate stores no plain-text personal user data (`AccountID`/email) on external servers and runs 100% natively on Atlassian Forge.
