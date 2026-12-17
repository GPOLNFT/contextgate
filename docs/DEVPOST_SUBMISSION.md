# ContextGate Devpost Submission Kit (Codegeist 2026)

## Project Name
ContextGate

## Tagline (Elevator Pitch)
Stops risky Jira releases before hidden blockers or outdated Confluence specs break production.

## Links
- Demo Video (YouTube, 2m 35s): https://www.youtube.com/watch?v=KuupYCToaNU
- Devpost Project Page: https://devpost.com/software/contextgate-pe3nj7
- GitHub Repository: https://github.com/GPOLNFT/contextgate
- Privacy Policy: https://github.com/GPOLNFT/contextgate/blob/main/PRIVACY.md
- Atlassian Rovo MCP Endpoint: https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754
- Atlassian Production Installation Link:
  https://developer.atlassian.com/console/install/4b7e795d-fc46-4b11-bef2-c2d2f9db4754?signature=AYABeDnmryhiSshs4h7nLsJoHvoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnTLskDgFv2iW6aAO2uJPdgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBxGJnAjGL0%2FMq7H6AIBEIA7TirJPlLa%2Fyx6aksmIAs4zUGMjkoV4jphSAats9AKHUZMaOVIT1KLcPqQkADAUGwceRtsjJj6QZAE3FYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEZ3ufgAIyOca4ssCSYVWMJAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMUHYYHbUX1TRQ437UAgEQgDtBSUis0Jyf5SF%2Fr%2F94javp8KVY9dXQz%2Be8RRMW0M%2FQ6pfX9iZGEJxxRSN2uGhFcqJadTcuOdafseU4gwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdxmxLnfOgMUDNQaXXI8w8kAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyMoEl1vGTS6t%2BoFdQCARCAOzPbsIoXT1UypY7F4mj8645d0RVvWcRtAdPAPbaQDhRINXko1cWK4rUy3q8Eh0z3XIdWh7wliKR87p3%2FAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAEOPl968Wq1awQCES9exhT%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIiTSljjHHDD2Jp%2BObXoR18dW9sx6jfFL2dTLCygIrZ3l8ZwNpWJGGZzOA%2FWsE%2Bj%2F6dUcMltkYhItExhJzMePvbs1c%3D&product=confluence&product=jira

## Track & Bonus Category
- Primary Track: Apps for Specialized Industries (Fintech Payment Systems)
- Bonus Category: Best app with Atlassian MCP

## Story (Natural Builder Voice, Zero AI Formatting Tics)

## Inspiration
ContextGate stops risky Jira releases before hidden blockers or outdated Confluence specs break production.

In payment and fintech teams, marking a Jira ticket "Done" does not guarantee it is safe to ship. Security reviews often live in another project, treasury or compliance tasks depend on the change, and architecture docs in Confluence frequently get edited after coding starts. Existing AI tools summarize tickets with guesses, leaving teams without reliable proof of what is blocking launch. ContextGate follows a simple principle: AI proposes, ContextGate verifies. Built natively on Atlassian Forge (Runs on Atlassian eligible with zero external AI keys), it turns connected Jira and Confluence data into one clear release decision.

## What It Does
1. Release Health Summary & Impact Map: Gives leads an overview of Blocked, Conditional Hold, and Ready releases in one glance, plus an interactive map of affected Jira links, subtasks, and Epics across projects.
2. Separate Confidence Score and Release Gate: Scores readiness from 0 to 100 across five transparent checks while enforcing four strict rules (G1 open blockers, G2 updated Confluence specs, G3 score thresholds, G4 pending high-priority approvals). Even a 92 out of 100 ticket enters Conditional Hold if an approval is missing.
3. Confluence Spec Check: Automatically flags technical pages updated after engineering work began, while safely deduplicating repeated links and handling multiple Jira/Confluence URL formats.
4. Verifiable Audit Dossier: Saves a clean 6-section release report in Forge storage with a SHA-256 checksum that teams can cross-check against the stored record at any time.
5. Atlassian Rovo MCP Server (3 Tools): Exposes `analyze-release-blast-radius`, `check-confluence-spec-drift`, and `generate-audit-dossier` via `rovo:mcp` so AI agents can verify real release checks in one call, alongside Teamwork Graph user context.

## How We Built It
We built ContextGate on Atlassian Forge (`nodejs24.x`) using React, Vite, Jira REST v3, Confluence v2, Forge KVS, `requestTeamworkGraph()`, and `rovo:mcp`. All scoring and rule logic lives in clean JavaScript modules tested by 19 automated tests in GitHub CI without relying on external servers or paid LLM APIs. Built-in Fintech Sandbox scenarios (`PAY-1042`, `PAY-1039`, `PAY-1031`) sit alongside live Jira inspection so anyone can test all three outcomes in seconds.

## Challenges We Ran Into
The hardest part was separating readiness score math from strict blocking rules so a high score would never disguise an open security review or a pending team sign-off. On the Atlassian platform side, we also had to handle mirrored Jira links cleanly, parse both next-gen and classic Epic links, support multiple Confluence page ID formats, protect user privacy by masking raw AccountIDs, and wire OAuth 2.1 permissions for external Rovo MCP access.

## Accomplishments That We're Proud Of
We shipped a complete Runs on Atlassian app with self-hosted typography, keyboard-accessible graph navigation, wrapped 6-section audit reports checked against Forge KVS checksums, and 19 passing tests covering real gate, provenance, and MCP edge cases.

## What We Learned
Engineered verification builds much higher trust in regulated teams than AI text summaries alone. Giving external AI agents deterministic tools via Rovo MCP lets teams get the speed of AI while keeping every release check transparent and repeatable.

## What's Next for ContextGate
We plan to expand cross-team reviewer mapping and add GitHub and Bitbucket deployment gate webhooks so CI/CD pipelines can query ContextGate automatically before production rollouts.

## Try It in 2 Minutes
1. Install ContextGate onto any Jira and Confluence Cloud test site using the Production Distribution Link in this submission.
2. Open any Jira project and click ContextGate in the left menu, or open any Jira issue to view the ContextGate Release Check panel.
3. Evaluate your live tickets directly, or click Load Fintech Sandbox to compare all three outcomes side by side:
   - `PAY-1042`: 63/100, Blocked due to open security review `SEC-318` and updated Confluence ADR.
   - `PAY-1039`: 92/100, Conditional Hold due to a pending high-priority Merchant Gateway sign-off.
   - `PAY-1031`: 100/100, Ready to Ship with zero downstream blockers and aligned documentation.
4. Click Generate Audit Dossier and run Verify SHA-256 to inspect the wrapped 6-section report and verify its stored checksum.
5. To test the Rovo MCP Server: enable "Expose tools to MCP-compatible apps" under Admin > Apps > Sites > Connected apps > ContextGate > Tools, then connect any MCP client to `https://mcp.atlassian.com/forge/4b7e795d-fc46-4b11-bef2-c2d2f9db4754` and run `analyze-release-blast-radius`.
