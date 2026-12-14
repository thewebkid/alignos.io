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
The build SHALL generate a public, unauthenticated Markdown onboarding guide at `/connect.md` using the live catalog codex count, served with `Content-Type: text/plain; charset=utf-8` in production hosting so browsers render it inline rather than downloading it. The guide SHALL orient any AI assistant to walk a human through connecting to Alignos in plain, jargon-light language using one clarifying question (which app and whether on computer or phone) and an ordered 4-tier ladder:
1. Self-connecting environments (connect directly to `https://alignos.io/mcp` with no authentication).
2. Chat apps with custom connectors (inviting the human to describe what menu they see or share a screenshot, noting common fields including Name `Alignos` and URL `https://alignos.io/mcp`, warning explicitly that **Authentication must be "No authentication"** because ChatGPT defaults to `OAuth` and fails with *"Couldn't…"* if left on OAuth, and noting that ChatGPT may require enabling the connector in chat or starting prompts with `"Use Alignos…"`).
3. Zero-setup web browsing via `/llms.txt`, `/md/{id}.md`, and `/pages/*.md` when custom connectors are unavailable on a plan or device.
4. Reading bundles (`/bundles/return-room-readings.md`) or single-codex downloads when neither connectors nor web browsing are available.

The guide SHALL also state never to fetch `https://alignos.io/mcp` as a web page, explain what Alignos is and what connecting unlocks (read-only, no account or login), and suggest confirming the connection once added. `/connect.md` MUST NOT be added to `get_page` slugs.

#### Scenario: Connection guide is generated with live count and 4-tier ladder
- **WHEN** `/connect.md` is read after `build:lattice`
- **THEN** it states the live published codex count, instructs the AI not to fetch `/mcp` as a web page, includes the 4-tier fallback ladder (self-connect, custom connector with ChatGPT `OAuth` → `No authentication` and `"Couldn't…"` warning, `/llms.txt` + `/md/{id}.md` web browsing, and reading bundles), and suggests verifying the connection once added

### Requirement: Shared connection copy source of truth
The canonical MCP URL, `/connect.md` URL, short AI walkthrough prompt, post-connect starter prompts, and factual `405` message SHALL live in one shared module (`client/src/lib/connect-copy.js`) imported by the UI, `build-ai-layer.js`, and `api/mcp.js`, verified by unit tests against drift.

#### Scenario: Surfaces stay aligned on URL and no-authentication warning
- **WHEN** unit tests inspect the shared copy module, generated `/connect.md`, `/llms.txt`, `/llms.json`, and the `405` response from `api/mcp.js`
- **THEN** every surface references `https://alignos.io/mcp` and `https://alignos.io/connect.md`, and the prompt and guide explicitly warn to use no authentication rather than OAuth

### Requirement: AI-first Connect your AI dialog and shareable `/connect` page
The site SHALL provide an AI-first "Connect your AI" experience rendered both inside a modal dialog (reachable beside the Return Room bundle button and from the site footer without modifying James' verbatim prose or adding a second file download) and on a dedicated, shareable `/connect` route.
- Primary UI copy SHALL avoid "MCP" jargon, leading with a plain-English summary and a primary button to copy a concise (~80-word), visible read-only walkthrough message for the user's AI (referencing `https://alignos.io/connect.md` and inlining `https://alignos.io/mcp`, **No authentication** / not OAuth, and not opening `/mcp` as a web page), tracked separately from raw URL copies.
- The view SHALL include a **"Once connected, try asking…"** section with copyable starter prompts beginning with `"Use Alignos…"` (including a self-orienting prompt asking what Alignos can do and where to begin).
- Manual setup SHALL live inside a collapsed native `<details>` disclosure ("Prefer to set it up yourself?") displaying the copyable `https://alignos.io/mcp` URL, copyable name `Alignos`, a prominent **No authentication** callout with the ChatGPT *"Couldn't…"* troubleshooting note, and a fallback link to `/llms.txt` (plus a quiet note for phone readers that connectors are usually added on a computer browser).
- Copy controls SHALL report confirmation only after a verified clipboard write (announcing status via `role="status"` and showing a visible manual-copy note while selecting the text if clipboard access fails), and activating "Connect your AI" while already on `/connect` SHALL scroll to the top rather than stacking a duplicate modal.

#### Scenario: Copy AI walkthrough message from Connect your AI dialog
- **WHEN** a visitor activates "Connect your AI" and activates the primary copy control
- **THEN** a concise, visible helper message referencing `https://alignos.io/connect.md`, `https://alignos.io/mcp`, and no authentication is copied to the clipboard and the dialog shows confirmation

#### Scenario: Copy a post-connect starter prompt
- **WHEN** a visitor activates a copy button in the "Once connected, try asking…" section
- **THEN** a starter prompt beginning with `"Use Alignos"` is copied to the clipboard and shows confirmation

#### Scenario: Copy raw MCP URL from manual setup disclosure
- **WHEN** a visitor on `/return-room` activates "Connect your AI", opens the manual setup `<details>` disclosure, and activates `Copy URL`
- **THEN** `https://alignos.io/mcp` is copied to the clipboard and the dialog shows confirmation

#### Scenario: Dedicated `/connect` route renders the same onboarding experience
- **WHEN** a visitor navigates directly to `/connect`
- **THEN** the page renders the AI-first connection guide, starter prompts, and manual setup disclosure without requiring modal navigation

#### Scenario: Verbatim Return Room prose stays intact
- **WHEN** `/return-room` is rendered with the "Connect your AI" control beside the bundle download
- **THEN** James' page prose is unchanged and `/bundles/return-room-readings.md` remains the only file download on the page
