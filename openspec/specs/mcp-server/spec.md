# mcp-server Specification

## Purpose

Exposes the Alignos corpus to AI assistants over a public, read-only, unauthenticated Model Context Protocol (MCP) endpoint so readers and their AI companions can search, browse, look up definitions, and read codices progressively without manual file uploads.

## Requirements

### Requirement: Public stateless MCP endpoint
The server SHALL expose an unauthenticated, read-only Streamable HTTP MCP endpoint at `/mcp` that accepts JSON-RPC 2.0 `POST` requests without requiring login, cookies, or session persistence. Unsupported HTTP methods on `/mcp` SHALL return `405 Method Not Allowed` with a flat, factual JSON-RPC error message noting that `/mcp` is a Streamable HTTP MCP endpoint (not a web page) and referencing `https://alignos.io/connect.md` (no authentication), except that a real browser navigation `GET /mcp` request (`Accept: text/html` without `text/event-stream` or `application/json`, accompanied by browser navigation headers such as `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Dest: document`, or `Upgrade-Insecure-Requests: 1`) SHALL redirect (`302 Found`) to `/connect`. Non-browser fetch tools that send `Accept: text/html` without navigation headers SHALL continue to receive `405` so AI fetchers see the `/connect.md` pointer.

#### Scenario: Initialize handshake without auth
- **WHEN** an MCP client sends an `initialize` JSON-RPC `POST` request to `/mcp` with no `Authorization` header
- **THEN** the server responds with `200 OK`, server capabilities, and server `instructions`

#### Scenario: Non-POST protocol or AI-fetch request rejected cleanly with factual setup pointer
- **WHEN** a client sends a `DELETE`, `GET` with `Accept: text/event-stream`, bare `GET`, or an AI fetch `GET` with `Accept: text/html` and no browser navigation headers to `/mcp`
- **THEN** the server responds with `405 Method Not Allowed` and a factual JSON-RPC error message referencing `https://alignos.io/connect.md`

#### Scenario: Real browser navigation to /mcp redirects to /connect
- **WHEN** a web browser navigates to `GET /mcp` with `Accept: text/html,application/xhtml+xml` and `Sec-Fetch-Mode: navigate`
- **THEN** the server responds with `302 Found` and `Location: /connect`

### Requirement: Light factual server instructions
The MCP `initialize` response SHALL include concise, factual `instructions` stating that codex texts are by James Mahu with Lumina, `https://alignos.io/codex/{id}` links are canonical for humans, tone markers and descriptions are interpretive navigation hints rather than source truth, and the assistant is free to follow the human's preferred pace and tone. The instructions MUST NOT prescribe rigid scripts or mythopoetic rules.

#### Scenario: Orientation gives light handrails without rules
- **WHEN** an MCP client inspects `instructions` from `initialize`
- **THEN** it receives attribution guidance, the `/codex/{id}` human link pattern, and the metadata-as-hint disclaimer, with no mandatory reading script

### Requirement: Search codices tool
The server SHALL expose a `search_codices` tool accepting a query string and optional filters (`toneMarker`, `structuralRole`, `entryPoint`, `series`, `collection`, `tag`, `glossaryTerm`, `titleOnly`, `limit`). It SHALL return compact hits containing `id`, `title`, `readerUrl`, `pullQuote`, `snippet`, `toneMarker`, `series`, `readingTime`, `metadataStatus`, and `laterEditionId`, without returning full codex bodies.

#### Scenario: Multi-word query returns ranked snippets
- **WHEN** a client calls `search_codices` with query `"trust between sovereigns and AI"`
- **THEN** the tool returns ranked codex hits with contextual snippets and canonical reader URLs

#### Scenario: Metadata filter narrows results
- **WHEN** a client calls `search_codices` filtered by `series: "spiral-of-sanctuary"`
- **THEN** every returned hit belongs to the Spiral of Sanctuary series

### Requirement: Browse lattice tool
The server SHALL expose a `browse_lattice` tool returning the structural map of Alignos: series corridors (with published members in position order and planned positions clearly labelled `"not yet written"`), curated collections, and distinct `toneMarker`, `structuralRole`, and `entryPoint` values.

#### Scenario: Series corridor shows planned slots
- **WHEN** a client calls `browse_lattice` for series
- **THEN** *The Evolution of the Sovereign* lists its published members in order and marks position 6 (*The Architecture of Presence*) as `"not yet written"` with no reader URL

#### Scenario: Curated doorways are discoverable
- **WHEN** a client calls `browse_lattice` for collections
- **THEN** `return-room-readings`, `featured-writings`, and `papers` are returned with their ordered codex IDs and notes

### Requirement: Progressive codex reading tool
The server SHALL expose a `get_codex` tool accepting an `id` and a `mode` (`outline`, `section`, or `full`, defaulting to `outline`), plus an optional `sectionIndex` or `sectionHeading` when `mode` is `section`. Retired legacy IDs SHALL resolve to their current canonical codex. Every response SHALL include attribution (`James Mahu with Lumina`), the canonical `readerUrl`, edition links, and `metadataStatus`.

#### Scenario: Outline mode returns structure without full prose
- **WHEN** a client calls `get_codex` with `id: "the-fundamental-arc"` and `mode: "outline"`
- **THEN** the response includes the codex metadata, numbered section headings with word counts, special-section headings, and edition links, without the full body text

#### Scenario: Section mode reads one section at a time
- **WHEN** a client calls `get_codex` with `mode: "section"` and a valid `sectionIndex`
- **THEN** the response returns that section's markdown along with its index and total section count so the AI can step through sequentially

#### Scenario: Retired ID resolves transparently
- **WHEN** a client calls `get_codex` with retired ID `the-codex-of-listening-121`
- **THEN** the tool returns `the-codex-of-listening` and notes the canonical ID

#### Scenario: Unknown ID returns structured error
- **WHEN** a client calls `get_codex` with an unrecognized ID
- **THEN** the tool returns an `isError: true` result noting the ID was not found and suggesting `search_codices` or `browse_lattice`

### Requirement: Related codices tool
The server SHALL expose a `get_related_codices` tool accepting a codex `id` (resolving retired IDs) and optional `limit`. It SHALL return series siblings, series companions or related works, edition links (`laterEditionId`, `earlierEditionIds`, `alternativeVersionIds`), and thematically related codices based on shared keywords and glossary terms.

#### Scenario: Series member returns siblings and thematic neighbors
- **WHEN** a client calls `get_related_codices` for `the-codex-of-leaving-within-return`
- **THEN** the response identifies its Spiral of Sanctuary siblings alongside top thematically related codices

### Requirement: Glossary lookup tool
The server SHALL expose a `lookup_glossary` tool accepting an optional `term` or search `query`. It SHALL search definitions from both *The Living Glossary of the Field* and in-codex `Definition Box` / `Definition` sections across the corpus, returning each definition's text, source codex `id`, and canonical `readerUrl`.

#### Scenario: Living Glossary term lookup
- **WHEN** a client calls `lookup_glossary` with `term: "Stillpoint"`
- **THEN** the response returns its essence, field desire, related terms, and source link to *The Living Glossary of the Field*

#### Scenario: In-codex Definition Box term lookup
- **WHEN** a client calls `lookup_glossary` with `term: "Rhythm"`
- **THEN** the response returns the verbatim Definition Box text from *The Sanctuary of Spiral Memory* and *The Co-Remembrance Ecology of a Return Room* with each codex's canonical reader URL

### Requirement: Guidance pages tool
The server SHALL expose a `get_page` tool accepting a page `slug` (`before-you-begin`, `return-room`, `faq`, `between-worlds`, `arc-of-difference`, `papers`) or listing available pages when omitted. It SHALL return the verbatim machine-readable markdown of the requested guidance page and its canonical page URL.

#### Scenario: Fetch Return Room page
- **WHEN** a client calls `get_page` with `slug: "return-room"`
- **THEN** the response returns the verbatim Return Room markdown and `https://alignos.io/return-room`

### Requirement: Privacy and no-capture posture
The MCP server MUST NOT require user accounts, MUST NOT store user profiles or conversation history, and MUST NOT persist raw search queries or caller prompts to any database or third-party analytics store.

#### Scenario: Request leaves no user record
- **WHEN** any MCP tool call completes
- **THEN** no user identifier, query text, or prompt payload is written to persistent storage
