# ContextGate — Codegeist 2026 Demo Video Script (< 4 Minutes)

> **Tip:** Record your screen in 1080p (no webcam needed). Use clear English subtitles or paste the narration blocks into a free neural TTS voiceover tool, then combine with your screen recording.

---

## Shot 1 (0:00 – 0:30) · The Fintech Problem & Hook
- **Visual:** Open `ContextGate` inside Jira (`SAM1` or `PAY` project page) showing the `LIVE JIRA + CONFLUENCE` badge.
- **Narration:**  
  *"In fintech and regulated engineering, shipping a single payment change without full context can break downstream settlement jobs or violate internal audit gates. Most AI tools guess with expensive prompts. Meet ContextGate—a deterministic Release Intelligence and Audit Engine built 100% natively on Atlassian Forge."*

## Shot 2 (0:30 – 1:30) · Blast-Radius Graph & Explainable Score
- **Visual:** Click **Load Fintech Sandbox** → select `PAY-1042 (SEPA Instant Settlement Idempotency Key v2 Rollout)`. Hover and click nodes in the **Live Dependency & Blast-Radius Graph** (`SEC-318` open blocker, `TRE-409`, `FIN-204`).
- **Narration:**  
  *"ContextGate traverses Jira issue links and subtasks across projects using a cycle-safe BFS graph. Here, PAY-1042 looks ready to ship in Jira—but ContextGate reveals an open security blocker SEC-318 and downstream impacts across Treasury Ops and General Ledger. Every point of the Release Confidence score is mathematically explained across five weighted pillars—zero black-box AI."*

## Shot 3 (1:30 – 2:15) · Confluence Spec Drift & Missing Evidence
- **Visual:** Scroll to **Confluence Spec & ADR Drift Control** (`SPEC_DRIFT_DETECTED` on `ADR-047 v6`) and **Missing Gates & Evidence Checklist**. Then switch to `PAY-1031` (`100/100 READY TO SHIP`).
- **Narration:**  
  *"Next, ContextGate compares Confluence technical spec versions against Jira development activity. ADR-047 was edited after engineering started, triggering an immediate Spec Drift alert. Comparing PAY-1042 against PAY-1031—which scores 100 out of 100—gives release leads an instant, evidence-backed go or no-go gate."*

## Shot 4 (2:15 – 3:05) · Tamper-Evident Audit Dossier & Forge KVS
- **Visual:** Click **Generate Audit Dossier** → show the SHA-256 Snapshot ID modal → click **Verify SHA-256** (`SHA-256 VERIFIED INTACT`) / **Copy Markdown** / **Download .MD** → close modal and show the **Verifiable Audit Snapshot Trail** strip at the bottom.
- **Narration:**  
  *"With one click, ContextGate generates a deterministic SHA-256 checksum dossier and persists the snapshot in Forge KVS storage—giving engineering and audit teams verifiable proof of every gate checked at release time."*

## Shot 5 (3:05 – 3:45) · Teamwork Graph & Atlassian Rovo MCP
- **Visual:** Show the **Connected User Context (Teamwork Graph)** and **AI Assistant Tools (Rovo MCP)** cards, click `analyze-release-blast-radius` to show live JSON output, and highlight `manifest.yml` (`rovo:mcp`, `action`, `read:graph:*`), `npm test` (`19/19 passing`), and `Runs on Atlassian` deploy output.
- **Narration:**  
  *"Under the hood, ContextGate reads active user work context via Atlassian's Teamwork Graph API and exposes three deterministic tools via Rovo MCP—allowing external AI agents to verify blast radius, spec drift, and audit checksums in one call. Built on Atlassian Forge, Runs on Atlassian eligible, zero external API keys. Build with context. Ship with confidence."*
