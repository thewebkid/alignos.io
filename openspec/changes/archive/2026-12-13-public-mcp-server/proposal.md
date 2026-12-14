# Proposal

## Why

Alignos is meant to be read in dialogue with an AI, yet today a reader has to manually download markdown bundles, copy-paste passages, or drag PDFs into chat whenever a conversation moves to another part of the 138-codex lattice. Exposing a public, read-only, no-auth Model Context Protocol (MCP) server at `https://alignos.io/mcp`—backed by an upgraded isomorphic BM25 search shared with the browser—lets any connected AI search, browse, look up definitions, and read codices section by section right alongside the human without file juggling, while keeping the interaction light, optional, and unopinionated.

## What Changes

- **Public, unauthenticated MCP server (`/mcp` → `api/mcp.js`)**: A stateless Streamable HTTP Vercel Serverless Function providing read-only access to the Alignos corpus with light factual server `instructions` (attribution, canonical reader URLs, metadata-as-hypothesis framing, and freedom to follow the human's pace and tone) and six focused tools:
  - `search_codices` — relevance-ranked BM25 + exact-phrase + metadata-filtered search returning compact hits and snippets.
  - `browse_lattice` — overview of series corridors (including planned unwritten slots), curated collections, tone markers, structural roles, and entry points.
  - `get_codex` — fetch any codex by current or retired ID in `outline`, `section`, or `full` mode so an AI can read slowly section by section or summarize without flooding context.
  - `get_related_codices` — discover series siblings, companions, shared-theme neighbors, and earlier/later editions.
  - `lookup_glossary` — look up definitions from *The Living Glossary of the Field* as well as in-codex `Definition Box` / `Definition` sections (such as *Rhythm*, *Inscape*, *Signature*, *Spiral*, *Breath*, *The Hum*, *Dimensional Intelligence*), citing the source codex.
  - `get_page` — retrieve verbatim site guidance pages (`before-you-begin`, `return-room`, `faq`, `between-worlds`, `arc-of-difference`, `papers`) on demand.
- **Isomorphic BM25 search (`client/src/lib/codex-search.js` + prebuilt index)**: Upgrade `CodexRegistry.search()` to use a shared BM25 engine (`minisearch`) backed by a prebuilt serialized search index generated during `build:lattice`, supporting multi-word relevance ranking, prefix matching for instant keystroke-by-keystroke browser search, quoted exact-phrase search, and optional metadata filters.
- **Fast dev loop when corpus is unchanged**: Allow `npm run dev` to skip rebuilding the lattice and search index when generated artifacts are already newer than source inputs, since codices change rarely.
- **AI discovery & AI-guided non-technical onboarding**:
  - Emit a public, build-generated onboarding guide (`https://alignos.io/connect.md`, served inline as `text/plain; charset=utf-8` so browsers display rather than download it) structured as a concise 4-tier connection ladder (self-connect → chat custom connector with explicit `No authentication` / ChatGPT `OAuth` warning → zero-setup web browsing via `/llms.txt` & `/md/{id}.md` → reading bundle fallback), advertised in `/llms.txt` and `/llms.json`.
  - Keep connection copy in one shared module (`client/src/lib/connect-copy.js`) used by the UI, `build-ai-layer.js`, and `api/mcp.js` so URLs and warnings cannot drift.
  - Provide an AI-first "Connect your AI" flow rendered both in `ConnectAiModal.vue` (reachable beside the Return Room bundle action and from the site footer without altering James' verbatim prose) and at a shareable `/connect` page (`ConnectView.vue`): primary short (~80-word) visible copyable walkthrough prompt referencing `/connect.md` plus inline URL/`No authentication` facts, post-connect copyable starter prompts ("Once connected, try asking…", starting with `"Use Alignos…"`), and a collapsed native `<details>` manual-setup disclosure containing the raw URL, copyable name (`Alignos`), prominent **No authentication** callout, literal `"Couldn't…"` troubleshooting tip, and `/llms.txt` fallback.
  - On `api/mcp.js`, keep a flat, factual `405 Method Not Allowed` JSON-RPC error referencing `https://alignos.io/connect.md` for non-POST protocol clients, and `302` redirect human browser `GET /mcp` requests (`Accept: text/html` without JSON/SSE) to `/connect`.
- **Vercel routing & OAuth-probe hygiene**: Route `/mcp` to `/api/mcp`, return real JSON/empty `404` responses (not SPA `index.html`) for `/.well-known/*` probes so no-auth MCP hosts do not fail OAuth discovery, and keep `api/` runtime dependencies isolated from root-only script tools (`tesseract.js`, `sharp`).

## Capabilities

### New Capabilities
- `mcp-server`: Public, read-only, stateless Streamable HTTP MCP server exposing Alignos search, lattice browsing, progressive codex reading (`outline` / `section` / `full`), relatedness, expanded glossary lookup, and verbatim guidance pages with light factual orientation.
- `codex-search`: Isomorphic BM25 + exact-phrase + metadata-filtered search engine and build-time serialized search index shared by the browser search UI and the MCP server, preserving instant keystroke-by-keystroke responsiveness in the client.

### Modified Capabilities
- `ai-entry-points`: Advertise the public MCP endpoint and `/connect.md` onboarding guide in `/llms.txt` and `/llms.json`, generate `/connect.md` at build time so any AI can guide its human step by step (including self-connect vs. manual connector setup, the ChatGPT `No authentication` pitfall, verification, and non-connector fallbacks), and provide an AI-first "Connect your AI" dialog (beside the Return Room bundle control and in the footer) without modifying verbatim page prose.
- `site-shell`: Include the "Connect your AI" trigger alongside the existing `/llms.txt` link in the footer.
- `vercel-hosting`: Route `/mcp` to `api/mcp.js`, bundle generated artifacts via `includeFiles`, keep `api/` dependencies installable on Vercel without root-only script packages, and ensure `/.well-known/*` paths return `404` rather than the SPA HTML fallback.

## Impact

- **New server/API files**: `api/mcp.js`, `api/package.json` (containing `@modelcontextprotocol/sdk` and `zod`), plus supporting modules under `api/` (e.g., `api/_mcp-server.js`, `api/not-found.js`).
- **Shared isomorphic library**: `client/src/lib/codex-search.js` (new), `client/src/lib/connect-copy.js` (new single source of truth for MCP URL, `/connect.md` URL, short walkthrough prompt, starter prompts, and factual `405` message), `client/src/lib/codex-registry.js` (updated to delegate search to BM25 while preserving existing method signatures and snippet behavior), `client/src/lib/glossary.js` (optional helper to also surface in-codex `Definition Box` entries).
- **Build pipeline**: `client/scripts/build-lattice.js` (emit prebuilt search index + extracted definition boxes), `client/scripts/build-ai-layer.js` (advertise `/mcp` and `/connect.md` in `llms.txt` and `llms.json`, and emit `client/public/connect.md`), `client/scripts/ensure-lattice.js` (track `public/connect.md` and `connect-copy.js` in freshness check), `client/package.json` (add `minisearch`, add freshness guard for `dev`).
- **Client UI**: Shared `ConnectAiContent.vue` rendered inside both `ConnectAiModal.vue` (triggered from `CollectionList.vue` beside the Return Room bundle area and `AppFooter.vue`) and `ConnectView.vue` (`/connect` route); `SearchOverlay.vue` and `SearchView.vue` continue working seamlessly with instant BM25 + prefix matching.
- **Hosting config**: `vercel.json` (`installCommand`, `rewrites`, `functions.includeFiles`, `Content-Type: text/plain; charset=utf-8` header for `/connect.md`).
- **Tests**: Unit tests for BM25 search & prefix/phrase/filter queries, definition-box extraction, MCP JSON-RPC tool handlers (including retired-ID resolution, section chunking, and error paths), and `/.well-known/*` 404 behavior.
