# Spec Delta

## ADDED Requirements

### Requirement: Machine entry points advertise the MCP server and connection guide
`/llms.txt` and `/llms.json` SHALL advertise the public, unauthenticated Streamable HTTP MCP endpoint at `https://alignos.io/mcp` and the public connection guide at `https://alignos.io/connect.md`. In `/llms.txt`, the MCP endpoint and connection guide SHALL appear near the top immediately after the orientation statements as well as in the API section.

#### Scenario: MCP endpoint and connection guide appear near the top of llms.txt
- **WHEN** `/llms.txt` is read
- **THEN** `https://alignos.io/mcp` and `https://alignos.io/connect.md` appear immediately after the orientation statements (before `## Start here`) and `https://alignos.io/mcp` appears in the `## API` section as a public, no-authentication MCP endpoint

#### Scenario: MCP endpoint and connection guide are listed in llms.json
- **WHEN** `/llms.json` is read
- **THEN** `endpoints.mcp` names `/mcp` with `transport: "streamable-http"` and `auth: "none"`, and `endpoints.connect_guide` names `/connect.md`

### Requirement: Public AI-readable connection guide (`/connect.md`)
The build SHALL generate a public, unauthenticated Markdown onboarding guide at `/connect.md` using the live catalog codex count. The guide SHALL orient any AI assistant to walk a human through connecting to Alignos in plain, jargon-light language, covering:
- what Alignos is and what connecting unlocks (read-only search, lattice browsing, glossary lookup, progressive section-by-section reading; no account or login)
- never fetching `https://alignos.io/mcp` as a web page
- self-connecting environments vs. chat apps where the human adds a custom connector (inviting the human to say what menu they see or share a screenshot rather than assuming one fixed menu path)
- the explicit **No authentication** requirement, warning that ChatGPT defaults Authentication to `OAuth` and must be switched to **No authentication**
- non-connector fallbacks (`/llms.txt` and reading bundles) for phones or plans without custom connectors
- how to confirm the connection works and gentle first explorations to offer once connected

#### Scenario: Connection guide is generated with live count and key heuristics
- **WHEN** `/connect.md` is read after `build:lattice`
- **THEN** it states the live published codex count, instructs the AI not to fetch `/mcp` as a web page, warns about switching ChatGPT from `OAuth` to `No authentication`, names `/llms.txt` and reading bundles as fallbacks, and suggests verifying the connection once added

### Requirement: AI-first Connect your AI dialog
The site SHALL provide an optional "Connect your AI" dialog whose primary action lets a reader copy a plain-English message to paste into their AI chat so their AI can walk them through connecting (or connect itself if supported). The copyable message SHALL reference `https://alignos.io/connect.md` AND carry the essential connection details inline (`https://alignos.io/mcp`, no authentication / switching ChatGPT off `OAuth`, and not opening `/mcp` as a web page) so it succeeds even when web browsing is unavailable. The dialog SHALL also provide a secondary collapsible manual-setup section displaying the copyable public MCP URL (`https://alignos.io/mcp`), a clear **No authentication** callout, brief pointers for Claude and ChatGPT, and a fallback link to `/llms.txt`. The dialog SHALL be reachable beside the Return Room bundle button and from the site footer without modifying James' verbatim prose or adding a second file download to the Return Room page.

#### Scenario: Copy AI walkthrough message from Connect your AI dialog
- **WHEN** a visitor activates "Connect your AI" and activates the primary copy control
- **THEN** a self-contained helper message referencing `https://alignos.io/connect.md`, `https://alignos.io/mcp`, and no authentication is copied to the clipboard and the dialog shows confirmation

#### Scenario: Copy raw MCP URL from manual setup disclosure
- **WHEN** a visitor on `/return-room` activates "Connect your AI", opens the manual setup section, and activates `Copy URL`
- **THEN** `https://alignos.io/mcp` is copied to the clipboard and the dialog shows confirmation

#### Scenario: Verbatim Return Room prose stays intact
- **WHEN** `/return-room` is rendered with the "Connect your AI" control beside the bundle download
- **THEN** James' page prose is unchanged and `/bundles/return-room-readings.md` remains the only file download on the page
