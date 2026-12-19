# ContextGate — Safe Release Check for Jira

> **Codegeist 2026 · Apps for Specialized Industries (Fintech Payment Systems)**  
> *Build with context. Ship with confidence.*  
> 🎥 **[Watch Demo Video (2m 35s, YouTube)](https://www.youtube.com/watch?v=waDXfdLUBCU)** · 🏆 **[Devpost Submission](https://devpost.com/software/contextgate-pe3nj7)**

**ContextGate stops risky Jira releases before hidden cross-team blockers or outdated Confluence specs break production.** Built natively on **Atlassian Forge** (`Runs on Atlassian` eligible, zero external API keys), it follows a clear principle: **AI proposes, ContextGate verifies.** Rovo & external MCP agents can call ContextGate's deterministic tools (`analyze-release-blast-radius`, `check-confluence-spec-drift`, `generate-audit-dossier`), while ContextGate enforces auditable release rules and saves tamper-evident SHA-256 checksum snapshots in Forge KVS.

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
   - **Release Gate (`PASS` / `CONDITIONAL HOLD` / `BLOCKED`):** Independently enforces hard policy rules (`GATE-G1`: zero open blockers, `GATE-G2`: zero `SPEC_DRIFT_DETECTED`, `GATE-G3`: score threshold, `GATE-G4`: zero unresolved HIGH sign-offs)—so even an `88/100` release is strictly `BLOCKED` while a security blocker remains open, and a `92/100` release enters `CONDITIONAL HOLD` when sign-off is pending.

| Pillar | Weight | What It Verifies Deterministically |
| :--- | :---: | :--- |
| **Blocker & Dependency Integrity** | **30 pts** | Open incoming blockers & unresolved critical downstream items |
| **Approvals & Cross-Team Governance** | **25 pts** | Documented security/risk/QA sign-off & cross-project owner review |
| **Confluence Spec & ADR Alignment** | **20 pts** | Linked Confluence specs & `SPEC_DRIFT_DETECTED` timestamp checks |
| **Verification & Rollback Evidence** | **15 pts** | Documented rollback/kill-switch strategy & QA/staging evidence |
| **Subtask & Execution Hygiene** | **10 pts** | Completion of child subtasks before release |

3. **Tamper-Evident Audit Dossier (`@forge/kvs`):** Generates canonical 64-character SHA-256 checksum snapshot IDs (`CG-<ISSUE>-<HASH>`) and downloadable `.md` dossiers verified against stored `@forge/kvs` snapshots *(provides change traceability checksums; does not constitute asymmetric cryptographic signatures or legal certification)*.
4. **Teamwork Graph (`requestTeamworkGraph()`):** Queries live Atlassian Teamwork Graph (`atlassianUserAssignedJiraWorkItems`) with safe non-blocking fallback.
5. **Atlassian Rovo MCP (`rovo:mcp`):** Exposes 3 deterministic tools over Atlassian's Forge MCP gateway (`https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754`):
   - `analyze-release-blast-radius` (`GET`)
   - `check-confluence-spec-drift` (`GET`)
   - `generate-audit-dossier` (`CREATE`) — saves dossier snapshot in Forge KVS & returns SHA-256 checksum.

---

## Architecture

- [`manifest.yml`](manifest.yml): Jira project page, issue panel, `rovo:mcp`, 3 actions, `nodejs24.x`, read-only Jira/Confluence, `storage:app`, and Teamwork Graph scopes.
- [`src/engine/blastRadius.js`](src/engine/blastRadius.js): Cycle-safe BFS dependency map with reverse-mirror deduplication.
- [`src/engine/confidenceEngine.js`](src/engine/confidenceEngine.js): Weighted 5-part Readiness Score, independent `evaluateReleaseGate()` rules (`G1` through `G4`), word-boundary provenance checks, and Confluence spec-drift detector.
- [`src/engine/auditReport.js`](src/engine/auditReport.js): Canonical SHA-256 checksum Audit Dossier builder and verification helper.
- [`src/engine/teamworkGraph.js`](src/engine/teamworkGraph.js): `requestTeamworkGraph()` user work-context helper (`LIVE`, `SANDBOX`, `FALLBACK`).
- [`src/mcpHandlers.js`](src/mcpHandlers.js): `rovo:mcp` action handlers.
- [`src/resolvers.js`](src/resolvers.js): Jira REST v3, Confluence v2, and Forge KVS resolvers plus Fintech Sandbox (`PAY-1042`, `PAY-1039`, `PAY-1031`).
- [`static/contextgate-ui/`](static/contextgate-ui/): React and Vite Forge Custom UI.
- [`tests/engine.test.js`](tests/engine.test.js): Unit tests (`node --test`, 19/19 passing).

---

## Screenshots

| Blocked Release Gate & 2-Hop Blast Graph (`PAY-1042`) | Confluence Spec Drift, Teamwork Graph & Rovo MCP |
| :---: | :---: |
| ![ContextGate Blast Radius PAY-1042](docs/screenshots/01_blast_radius_pay1042.png) | ![Confluence Spec Drift & MCP Tools](docs/screenshots/02_spec_drift_mcp.png) |

| Ready to Ship (`PAY-1031 · 100/100`) | Verifiable SHA-256 Audit Dossier Modal |
| :---: | :---: |
| ![ContextGate Ready PAY-1031](docs/screenshots/03_ready_pay1031.png) | ![SHA-256 Audit Dossier Verification](docs/screenshots/04_audit_dossier_sha256.png) |

---

## Live Jira Cloud Verification (`v2.13.0` Production)

Verified directly inside an Atlassian Cloud site (`contextgate.atlassian.net`, project `SAM1`) across both the **Project Page** and **Issue Panel**:
- **Live Jira and Confluence:** Loaded `● LIVE JIRA + CONFLUENCE` on `SAM1-11` (`76/100`, `BLOCKED` by `SAM1-12` via `GATE-G1/G3/G4`) and linked Confluence page `ADR-047` (`UPDATED_DURING_DEV`), plus `6 Releases Checked` (`6 Blocked`) in the Project Page.
- **Live Teamwork Graph:** Connected via `requestTeamworkGraph()` (`LIVE GRAPH`, `atlassianUserAssignedJiraWorkItems`, `Nodes: 3`).
- **Live Rovo MCP Output:** `analyze-release-blast-radius` returned `dataMode: "LIVE"`, `confidenceScore: 76`, `releaseGate.status: "BLOCKED"`, and `teamworkGraphMode: "LIVE"`.
- **Forge KVS Persistence:** Generated `CG-SAM1-11-004B41094BA2` inside Jira (`✓ SHA-256 VERIFIED INTACT`) and persisted to `@forge/kvs` (`4 KVS SAVED`).

| Live Jira Project Page (`SAM1`, `6 Releases Checked`) | Live Jira Issue Panel (`SAM1-11`, `76/100`) |
| :---: | :---: |
| ![Live Jira Cloud SAM1 Verification](docs/screenshots/05_live_jira_sam1.png) | ![Live Jira Cloud SAM1-11 Issue Panel](docs/screenshots/06_live_jira_issue_panel.png) |

---

## Try It in 2 Minutes (Judge Quick-Start)

1. **Install ContextGate** onto any Jira + Confluence Cloud test site via the **[Production Distribution Link](https://developer.atlassian.com/console/install/4b7e795d-fc46-4b11-bef2-c2d2f9db4754?signature=AYABeDnmryhiSshs4h7nLsJoHvoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnTLskDgFv2iW6aAO2uJPdgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBxGJnAjGL0%2FMq7H6AIBEIA7TirJPlLa%2Fyx6aksmIAs4zUGMjkoV4jphSAats9AKHUZMaOVIT1KLcPqQkADAUGwceRtsjJj6QZAE3FYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEZ3ufgAIyOca4ssCSYVWMJAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMUHYYHbUX1TRQ437UAgEQgDtBSUis0Jyf5SF%2Fr%2F94javp8KVY9dXQz%2Be8RRMW0M%2FQ6pfX9iZGEJxxRSN2uGhFcqJadTcuOdafseU4gwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdxmxLnfOgMUDNQaXXI8w8kAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyMoEl1vGTS6t%2BoFdQCARCAOzPbsIoXT1UypY7F4mj8645d0RVvWcRtAdPAPbaQDhRINXko1cWK4rUy3q8Eh0z3XIdWh7wliKR87p3%2FAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAEOPl968Wq1awQCES9exhT%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIiTSljjHHDD2Jp%2BObXoR18dW9sx6jfFL2dTLCygIrZ3l8ZwNpWJGGZzOA%2FWsE%2Bj%2F6dUcMltkYhItExhJzMePvbs1c%3D&product=confluence&product=jira)**.
2. Open any Jira project → click **ContextGate** in the left navigation (or open any Jira ticket → **ContextGate Release Check** panel).
3. Test directly on your live Jira & Confluence issues, **or** click **Load Fintech Sandbox** in the top bar *(Note: issue keys `PAY-1042`, `PAY-1039`, and `PAY-1031` are reserved by design for the deterministic Fintech Sandbox when queried without forcing live mode).*

### What Judges Should Look For (3 Release Outcomes)
- **`PAY-1042` (`63/100 · BLOCKED — DO NOT SHIP`):** Caught upstream security blocker `SEC-318`, 7 connected downstream items, `ADR-047 v6` Confluence spec drift (`SPEC_DRIFT_DETECTED`), and clickable blast-radius map.
- **`PAY-1039` (`92/100 · CONDITIONAL HOLD`):** Demonstrates `GATE-G4` — even a high `92/100` score is held when `Merchant Gateway` sign-off (`HIGH`) is still pending.
- **`PAY-1031` (`100/100 · READY TO SHIP`):** Zero dependencies (`0 HOPS`), aligned Confluence docs, explicit labels (`qa-verified`, `rollback-ready`, `cab-approved`).
- **Audit Dossier & KVS Trail:** Click **Generate Audit Dossier** → inspect the 6-section dossier modal → verify **SHA-256 checksum** against Forge KVS (`Verify SHA-256`).
- **Rovo MCP Endpoint (`rovo:mcp`):**
  1. In Atlassian Admin: **Apps → Sites → Connected apps → ContextGate → Tools → Enable `Expose tools to MCP-compatible apps`**.
  2. Connect your MCP client via OAuth 2.1 to `https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754` and run `analyze-release-blast-radius` for `PAY-1042`:
  ```json
  {
    "tool": "analyze-release-blast-radius",
    "issueKey": "PAY-1042",
    "confidenceScore": 63,
    "releaseGate": { "status": "BLOCKED", "label": "BLOCKED — DO NOT SHIP" },
    "openBlockers": [{ "key": "SEC-318", "status": "In Review" }]
  }
  ```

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
