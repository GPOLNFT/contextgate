# ContextGate Privacy Policy

**Last Updated:** December 17, 2026  
**Developer:** Güven Polat (`gguvenppolat@gmail.com`)

## Data Processing & Storage
ContextGate is built natively on Atlassian Forge (`Runs on Atlassian` eligible) and operates entirely within Atlassian Cloud infrastructure without external servers, third-party analytics, or external LLM APIs.

- **Jira, Confluence & Teamwork Graph Access:** ContextGate reads Jira issue metadata, issue links, comments, Confluence page titles/versions, and active user Teamwork Graph work-item context (`atlassianUserAssignedJiraWorkItems`) on behalf of the active user (`api.asUser()`) solely to compute deterministic release readiness and blast-radius metrics on demand.
- **Persistence:** Only tamper-evident release audit checksum snapshots (issue keys, deterministic pillar scores, verdict, canonical SHA-256 checksum snapshot ID, one-way hashed `userAriHash` references, and missing-gate checklists) are stored in Atlassian Forge Key-Value Store (`@forge/kvs`). ContextGate never stores plain-text `AccountID`, email addresses, or user profiles in audit dossiers or any external system.
- **Contact:** For support or data questions, contact `gguvenppolat@gmail.com`.
