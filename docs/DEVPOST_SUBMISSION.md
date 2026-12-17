# ContextGate — Devpost Submission Kit (Codegeist 2026)

## Project Name
**ContextGate**

## Tagline (Elevator Pitch)
Stops risky Jira releases before hidden cross-team blockers or outdated Confluence specs break production.

## Links (Ready to Paste on Devpost)
- **Demo Video (YouTube, 2m 35s):** `https://www.youtube.com/watch?v=KuupYCToaNU`
- **Devpost Project Page:** `https://devpost.com/software/contextgate-pe3nj7`
- **GitHub Repository:** `https://github.com/GPOLNFT/contextgate`
- **Privacy Policy:** `https://github.com/GPOLNFT/contextgate/blob/main/PRIVACY.md`
- **Atlassian Rovo MCP Endpoint (`rovo:mcp`):** `https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754` *(requires OAuth 2.1 + site Admin "Expose tools to MCP-compatible apps" enabled)*
- **Atlassian Production Installation Link (Sharing with anyone):**
  `https://developer.atlassian.com/console/install/4b7e795d-fc46-4b11-bef2-c2d2f9db4754?signature=AYABeDnmryhiSshs4h7nLsJoHvoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnTLskDgFv2iW6aAO2uJPdgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBxGJnAjGL0%2FMq7H6AIBEIA7TirJPlLa%2Fyx6aksmIAs4zUGMjkoV4jphSAats9AKHUZMaOVIT1KLcPqQkADAUGwceRtsjJj6QZAE3FYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEZ3ufgAIyOca4ssCSYVWMJAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMUHYYHbUX1TRQ437UAgEQgDtBSUis0Jyf5SF%2Fr%2F94javp8KVY9dXQz%2Be8RRMW0M%2FQ6pfX9iZGEJxxRSN2uGhFcqJadTcuOdafseU4gwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdxmxLnfOgMUDNQaXXI8w8kAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyMoEl1vGTS6t%2BoFdQCARCAOzPbsIoXT1UypY7F4mj8645d0RVvWcRtAdPAPbaQDhRINXko1cWK4rUy3q8Eh0z3XIdWh7wliKR87p3%2FAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAEOPl968Wq1awQCES9exhT%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIiTSljjHHDD2Jp%2BObXoR18dW9sx6jfFL2dTLCygIrZ3l8ZwNpWJGGZzOA%2FWsE%2Bj%2F6dUcMltkYhItExhJzMePvbs1c%3D&product=confluence&product=jira`

---

## Track & Bonus Categories
- **Primary Track:** Apps for Specialized Industries *(Fintech / Payment Change Control)*
- **Bonus Categories:**
  - Best App with Atlassian MCP (`rovo:mcp`)
  - Best Apps with Teamwork Graph Integration (`requestTeamworkGraph()`)

---

## Inspiration
**ContextGate stops risky Jira releases before hidden cross-team blockers or outdated Confluence specs break production.** In fintech, payments, and regulated teams, marking a Jira ticket "Done" does not guarantee it is safe to ship: upstream security reviews, impacted downstream jobs, or updated Confluence specs are easy to miss across projects. Existing AI plugins summarize text using expensive LLM prompts without giving release leads verifiable, rule-backed proof. Built natively on Atlassian Forge (`Runs on Atlassian` eligible, zero external API keys), ContextGate checks connected issues, Confluence docs, and team approvals inside Jira in one glance.

---

## What It Does
1. **Interactive Blast-Radius Dependency Graph (Custom UI):** Performs a 2-hop cycle-safe BFS traversal across Jira `issuelinks` (`blocks`, `is blocked by`, `relates to`), `subtasks`, and `parent` epics—deduplicating reverse mirror edges and visualizing direct and ripple impacts across teams.
2. **Separated Confidence Score (0–100) & Deterministic Release Gate:** Independently computes a quantitative **Confidence Score** across 5 weighted pillars (`30 + 25 + 20 + 15 + 10 = 100`, distinguishing explicit approvals/labels from inferred prose) alongside a hard **Release Gate** (`PASS` / `CONDITIONAL HOLD` / `BLOCKED` enforcing `GATE-G1` open blockers, `GATE-G2` spec drift, `GATE-G3` score thresholds, and `GATE-G4` pending HIGH sign-offs)—so even an 88/100 release is strictly blocked if a PCI-DSS blocker remains open, and a 92/100 release triggers `CONDITIONAL HOLD` when sign-off is pending.
3. **Confluence Spec-vs-Ticket Drift Control:** Compares linked Confluence page version timestamps against Jira development and update windows, raising `SPEC_DRIFT_DETECTED` when specifications change after engineering work.
4. **Tamper-Evident SHA-256 Audit Dossier & Forge KVS Trail:** Generates canonical 64-char SHA-256 checksum Markdown dossiers (`CG-<ISSUE>-<HASH>`) persisted in `@forge/kvs` with built-in **Verify SHA-256** comparison against stored snapshots *(provides change traceability checksums rather than asymmetric signatures or legal certification)*.
5. **AI Proposes, ContextGate Verifies (`rovo:mcp` + Teamwork Graph):** Enriches user context via `requestTeamworkGraph()` (`LIVE` / `SANDBOX` / `FALLBACK`) and exposes 3 deterministic MCP tools (`analyze-release-blast-radius`, `check-confluence-spec-drift`, `generate-audit-dossier`) so Rovo or external AI agents can propose release decisions verified against hard rules.

---

## How We Built It
- **Platform:** Atlassian Forge (`nodejs24.x`, Custom UI React + Vite, `@forge/api`, `@forge/resolver`, `@forge/kvs`, `@forge/bridge`).
- **Pure Deterministic Engine:** Modular ES modules (`src/engine/`) tested with `node --test` (19/19 unit tests passing in GitHub Actions CI) with zero external API keys or LLM token overhead.
- **Built-in Fintech Sandbox Mode:** Allows instant evaluation of a multi-project SEPA Instant Settlement scenario (`PAY-1042`, `PAY-1039`, `PAY-1031`) alongside live Jira + Confluence data.
- **Built With:** `atlassian-forge`, `jira`, `confluence`, `rovo-mcp`, `teamwork-graph`, `react`, `nodejs`, `vite`.

---

## Challenges We Ran Into
- Separating quantitative evidence readiness (`0–100`) from hard release blocking rules (`GATE-G1/G2/G3`) without confusing release engineers when an 88/100 release is still blocked by an upstream security issue.
- Handling reverse-mirror edges in Jira `issuelinks`, multi-format Confluence RemoteLink URLs/ARIs (`pages/`, `viewpage.action?pageId=`, `ari:cloud:confluence`), and cyclic cross-project dependencies without exceeding Forge runtime budgets.
- Configuring OAuth 2.1 and Admin MCP permissions to validate external `rovo:mcp` invocations cleanly while maintaining zero external server persistence.

## Accomplishments That We're Proud Of
- Delivered a `Runs on Atlassian` eligible app with zero external LLM API keys, interactive keyboard-accessible blast-radius visualization, and canonical SHA-256 tamper-evident Audit Dossiers verified across 19/19 automated unit & end-to-end tests in GitHub CI.
- Synced identical 6-section SHA-256 dossier generation across Forge KVS (`@forge/kvs`), Rovo MCP tools, and offline WebCrypto preview.

## What We Learned
- Deterministic, explainable graph metrics paired with transparent pillar scoring build far stronger engineering trust in regulated fintech teams than opaque LLM summaries.
- Batched JQL dependency hydration and anonymized `userAriHash` / editor tracking keep cross-project Jira + Confluence checks fast and privacy-aligned.

## What's Next for ContextGate
- Deeper per-component Teamwork Graph collaborator mapping into cross-team approval checklists.
- GitHub/Bitbucket deployment gate webhooks and Atlassian Marketplace security review submission.

---

## Try It in 2 Minutes (Judge Instructions)
1. Install ContextGate onto any Jira + Confluence Cloud site via the **Forge Production Distribution Link**.
2. Open any Jira project → click **ContextGate** in the left navigation (or open any Jira issue → **ContextGate Release Check** panel).
3. Inspect live Jira issues directly, or click **Load Fintech Sandbox** in the top bar to evaluate all 3 release gate outcomes:
   - `PAY-1042` (**63/100 · `BLOCKED — DO NOT SHIP`** — open blocker `SEC-318` + `ADR-047 v6` spec drift)
   - `PAY-1039` (**92/100 · `CONDITIONAL HOLD`** — high score still held by pending `Merchant Gateway` sign-off via `GATE-G4`)
   - `PAY-1031` (**100/100 · `READY TO SHIP`** — `0 HOPS`, aligned specs, explicit labels)
4. Click **Generate Audit Dossier** to create a 6-section SHA-256 checksum snapshot persisted in Forge KVS and verify it with **Verify SHA-256**.
5. **Rovo MCP Endpoint (`rovo:mcp`):** Enable tools in Atlassian Admin (**Apps → Sites → Connected apps → ContextGate → Tools**), connect an MCP client to `https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754`, and invoke `analyze-release-blast-radius` for instant deterministic JSON verdicts.
