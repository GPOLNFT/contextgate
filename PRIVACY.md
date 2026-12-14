# ContextGate Privacy Policy

**Last Updated:** December 8, 2026  
**Developer:** Güven Polat (`gguvenppolat@gmail.com`)

## Data Processing & Storage
ContextGate is built natively on Atlassian Forge (`Runs on Atlassian` eligible) and operates entirely within Atlassian Cloud infrastructure without external servers, third-party analytics, or external LLM APIs.

- **Jira & Confluence Access:** ContextGate reads Jira issue metadata, issue links, comments, Confluence page titles/versions, and Teamwork Graph team structures on behalf of the active user (`api.asUser()`) solely to compute deterministic release readiness and blast-radius metrics on demand.
- **Persistence:** Only non-personal release audit snapshots (issue keys, deterministic pillar scores, verdict, SHA-256 snapshot ID, one-way hashed `userAriHash` references, and missing-gate checklists) are stored in Atlassian Forge Key-Value Store (`@forge/kvs`). ContextGate never stores plain-text `AccountID`, email addresses, or user profiles in audit dossiers or any external system.
- **Contact:** For support or data questions, contact `gguvenppolat@gmail.com`.
