# ai-entry-points Specification

## Purpose
Gives AI readers a simple, accurate, attributed way into Alignos: generated llms files, raw markdown for pages and codexes, and discovery tags. It treats the codex text as canonical and AI-assisted metadata as hypothesis.
## Requirements
### Requirement: llms.txt is generated and accurate
The build SHALL generate `/llms.txt` following the llmstxt.org structure:
- an H1 "Alignos"
- a blockquote summary using James' own words from the home page ("Alignos is a field of remembrance. Not a system to follow, but a resonance to return to.")
- a short orientation section
- link sections

The link sections SHALL include, at minimum:
- **Start here:** Before You Begin…, Begin a Return Room, and FAQ (raw markdown and page URLs).
- **Codexes:** every published codex, with a raw markdown link, a reader URL, and its pull quote as the link note.
- **Series:** each series corridor URL with "n of N written". Planned positions are listed as "not yet written".
- **Collections and bundles.**
- **API:** the existing JSON endpoints and `/llms.json`.
- **Optional:** `/llms-full.txt`.

All counts SHALL be computed from the catalog at build time.

#### Scenario: Counts match the catalog
- **WHEN** the catalog has 138 published entries
- **THEN** llms.txt lists 138 codex links and states 138, with no hard-coded count elsewhere

#### Scenario: Planned position is labelled
- **WHEN** llms.txt lists The Codices of Harmonic Activation
- **THEN** "The Codex of the Spiral Species" appears marked "not yet written" with no link

### Requirement: Orientation states canonicity and metadata status
The orientation text in llms.txt and llms.json SHALL state, in plain factual language:
- the codex texts are by James Mahu with Lumina, and the live site is the canonical source
- tone markers, descriptions, tags, structural roles, and series placements are AI-assisted readings, which are hypotheses rather than source truth
- entries marked draft have not yet been reviewed by the author
- readers should give humans `/codex/{id}` links and attribute quotations

The orientation MUST NOT contain mythopoetic or interpretive copy about the work itself.

#### Scenario: Draft status visible
- **WHEN** an AI reads the llms.json entry for `the-ecology-of-becoming` while it has `needs_review: true`
- **THEN** its `metadataStatus` is `draft`

### Requirement: llms.json is generated
`/llms.json` SHALL be generated at build. It SHALL contain:
- site name "Alignos", base URL, and generation timestamp
- the orientation statements
- endpoints with their actual sizes
- every published codex with `id`, `title`, `subtitle`, `author`, `sequence`, `toneMarker`, `structuralRole`, `series` (`id`, `name`, `position`, `total`), `collections` (ids), `tags`, `pullQuote`, `description`, `metadataStatus`, reader URL, and raw markdown URL
- the series registry (with planned positions), collections, and bundle URLs

The hand-written file SHALL be removed.

#### Scenario: Tone and series present
- **WHEN** llms.json is read
- **THEN** `the-codex-of-the-spiral` has a `toneMarker`, and `series` is `{ id: "the-codices-of-harmonic-activation", position: 4, total: 7, … }`

### Requirement: llms-full.txt carries the full public text
The build SHALL generate `/llms-full.txt` containing the orientation, the guidance pages' text, and every published codex's full markdown. Each codex SHALL be preceded by a header with its title, author, canonical reader URL, and series context. Unpublished or planned works MUST NOT appear except as titled "not yet written" entries in the series listing.

#### Scenario: Codex header
- **WHEN** llms-full.txt is searched for The Fundamental Arc
- **THEN** its text is preceded by its title, "James Mahu with Lumina", and `https://alignos.io/codex/the-fundamental-arc`

### Requirement: Raw markdown is addressable
Each published codex's markdown SHALL be served at `/md/{id}.md`, as the same text the reader's download produces (title, "James Mahu with Lumina", canonical URL, body, `/llms.txt` pointer); the source files are not modified. Each guidance page's markdown SHALL be served at `/pages/{slug}.md`, with `collection` blocks expanded to plain markdown lists and `prompt` blocks kept as quoted text.

#### Scenario: Codex markdown is attributed
- **WHEN** a client fetches `/md/the-fundamental-arc.md` from a production build
- **THEN** its first lines are `# The Fundamental Arc` and `James Mahu with Lumina · https://alignos.io/codex/the-fundamental-arc`

#### Scenario: Page markdown
- **WHEN** a client fetches `/pages/faq.md`
- **THEN** it receives the FAQ text as markdown, including the prompts as readable text

### Requirement: Discovery tags
Every page SHALL include a head link to `/llms.txt`. Each reader page SHALL include `<link rel="alternate" type="text/markdown" href="/md/{id}.md">`.

#### Scenario: Reader alternate link
- **WHEN** the static HTML for `/codex/the-fundamental-arc` is fetched
- **THEN** its head contains an alternate markdown link to `/md/the-fundamental-arc.md`

### Requirement: Exports carry attribution
The reader's copy-markdown and download-markdown outputs SHALL begin with the codex title, "James Mahu with Lumina", and the canonical reader URL, and SHALL end with a pointer to `/llms.txt`. They MUST NOT reference `/llms.json` as the entry point.

#### Scenario: Copied markdown
- **WHEN** a visitor copies a codex's markdown
- **THEN** the clipboard text includes the canonical URL near the top and `/llms.txt` at the end

### Requirement: Machine entry points advertise the MCP server and connection guide
`/llms.txt` and `/llms.json` SHALL advertise the public, unauthenticated Streamable HTTP MCP endpoint at `https://alignos.io/mcp` and the public connection guide at `https://alignos.io/connect.md`. In `/llms.txt`, the MCP endpoint and connection guide SHALL appear near the top immediately after the orientation statements as well as in the API section.

#### Scenario: MCP endpoint and connection guide appear near the top of llms.txt
- **WHEN** `/llms.txt` is read
- **THEN** `https://alignos.io/mcp` and `https://alignos.io/connect.md` appear immediately after the orientation statements (before `## Start here`) and `https://alignos.io/mcp` appears in the `## API` section as a public, no-authentication MCP endpoint

#### Scenario: MCP endpoint and connection guide are listed in llms.json
- **WHEN** `/llms.json` is read
- **THEN** `endpoints.mcp` names `/mcp` with `transport: "streamable-http"` and `auth: "none"`, and `endpoints.connect_guide` names `/connect.md`

### Requirement: Public AI-readable connection guide (`/connect.md`)
The build SHALL generate a public, unauthenticated Markdown onboarding guide at `/connect.md` using the live catalog codex count, served with `Content-Type: text/plain; charset=utf-8` and `Content-Disposition: inline` (no download filename) in production hosting so browsers render the guide inline rather than triggering a file download. The guide SHALL orient any AI assistant to walk a human through connecting to Alignos in plain, jargon-light language. The assistant is already in the chat and MUST NOT send the human to another app. It asks whether they are on a computer browser or a phone only when that is not already obvious, and follows an ordered 4-tier ladder:
1. Self-connecting environments (connect directly to `https://alignos.io/mcp` with no authentication).
2. Chat apps with custom connectors (inviting the human to describe what menu they see or share a screenshot, noting common fields including Name `Alignos` and URL `https://alignos.io/mcp`, warning explicitly that **Authentication must be "No authentication"** because ChatGPT defaults to `OAuth` and fails with *"Couldn't…"* if left on OAuth, and noting that ChatGPT may require enabling the connector in chat or starting prompts with `"Use Alignos…"`).
3. Zero-setup web browsing via `/llms.txt`, `/md/{id}.md`, and `/pages/*.md` when custom connectors are unavailable on a plan or device. A missing connector menu (including a free ChatGPT plan) is this tier, not a dead end: the assistant MUST NOT tell the human that Alignos is unavailable on their plan.
4. Reading bundles (`/bundles/return-room-readings.md`) or single-codex downloads when neither connectors nor web browsing are available.

The guide SHALL also state never to fetch `https://alignos.io/mcp` as a web page, point a tool that cannot read this `.md` file at the same steps on `https://alignos.io/connect`, explain what Alignos is and what connecting unlocks (read-only, no account or login), and suggest confirming the connection once added. `/connect.md` MUST NOT be added to `get_page` slugs.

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
- Primary UI copy SHALL avoid "MCP" jargon, leading with a plain-English summary and a primary button to copy a visible read-only walkthrough message for the user's AI. The message SHALL tell the assistant it is already in this chat and must not send the human to another app, point at `https://alignos.io/connect` (with `https://alignos.io/connect.md` as the plain-text copy), inline `https://alignos.io/mcp` and **No authentication** / not OAuth, and if the connector menu is missing tell the assistant not to stop and to read `https://alignos.io/llms.txt` and the codex pages now. It SHALL also say not to open `/mcp` as a web page. Copying this message is tracked separately from raw URL copies.
- The view SHALL include a **"Once connected, try asking…"** section with copyable starter prompts beginning with `"Use Alignos…"` (including a self-orienting prompt asking what Alignos can do and where to begin).
- Manual setup SHALL live inside a collapsed native `<details>` disclosure ("Prefer to set it up yourself?") displaying the copyable `https://alignos.io/mcp` URL, copyable name `Alignos`, a prominent **No authentication** callout with the ChatGPT *"Couldn't…"* troubleshooting note, and a fallback link to `/llms.txt` (plus a quiet note for phone readers that connectors are usually added on a computer browser).
- Copy controls SHALL report confirmation only after a verified clipboard write (announcing status via `role="status"` and showing a visible manual-copy note while selecting the text if clipboard access fails), and activating "Connect your AI" while already on `/connect` SHALL scroll to the top rather than stacking a duplicate modal.

#### Scenario: Copy AI walkthrough message from Connect your AI dialog
- **WHEN** a visitor activates "Connect your AI" and activates the primary copy control
- **THEN** a visible helper message referencing `https://alignos.io/connect`, `https://alignos.io/connect.md`, `https://alignos.io/mcp`, and no authentication is copied to the clipboard and the dialog shows confirmation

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

