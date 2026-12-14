# Design

## Context

See `proposal.md` for motivation and scope. Alignos currently deploys on Vercel as a Vite/Vue SSG static frontend (`client/dist`) paired with three Node.js serverless functions (`api/codex-lattice.js`, `api/codex-lattice-meta.js`, `api/codex/[id].js`) that read build-time JSON artifacts from `client/src/generated/` via `fs.readFileSync` and `vercel.json` `includeFiles`.

Relevant codebase constraints:
- `client/src/lib/codex.js`, `codex-registry.js`, and `glossary.js` are already isomorphic (zero DOM imports), while `CodexRegistry.search()` currently performs literal whole-string `indexOf` substring matching.
- `vercel.json` currently runs `"installCommand": "cd client && npm install"`, so root `package.json` dependencies (which include heavy ingestion tools like `tesseract.js` and `sharp`) are not installed on Vercel.
- `vercel.json` rewrites `/((?!api/).*)` to `/index.html`, which would intercept `/mcp` and `/.well-known/*` unless handled explicitly.
- `site-pages` and `reading-bundles` specs require James' page prose to remain verbatim and `/bundles/return-room-readings.md` to remain the only file download on `/return-room`.

## Goals / Non-Goals

**Goals:**
- Expose a fast, zero-auth, read-only public MCP endpoint at `https://alignos.io/mcp` on the existing Vercel project with no external database, session store, or server migration.
- Share one isomorphic BM25 search engine (`minisearch`) and prebuilt serialized index between browser search and MCP search while keeping keystroke-by-keystroke typing instant in `SearchOverlay.vue`.
- Give AI assistants progressive reading (`outline` / `section` / `full`), retired-ID resolution, series/collection navigation, and unified glossary lookup (Living Glossary + in-codex `Definition Box` sections) with minimal, unopinionated `instructions`.
- Keep dev startup snappy when codex data has not changed.
- Give non-technical readers a frictionless way to copy the MCP URL and connect Claude or ChatGPT without touching James' prose.

**Non-Goals:**
- User authentication, OAuth servers, per-user reading-progress sync over MCP, or server-side conversation memory.
- Vector embeddings / external vector databases (can be revisited later if lexical BM25 + LLM query reformulation proves insufficient).
- Altering how the browser reader underlines Living Glossary terms inside codex prose (in-codex Definition Boxes are indexed for MCP `lookup_glossary` without changing reader underline rules in this change).
- Prescriptive MCP system prompts or mandatory Return Room scripts.

## Decisions

### 1. Stateless Streamable HTTP MCP on Vercel Functions (`api/mcp.js`)
- **Choice:** Use `@modelcontextprotocol/sdk` (`McpServer` + `StreamableHTTPServerTransport` configured with `sessionIdGenerator: undefined` and `enableJsonResponse: true`) inside `api/mcp.js`, fronted by a `/mcp` → `/api/mcp` rewrite in `vercel.json`.
- **Rationale:** Because the server is public and read-only, stateless JSON-RPC over HTTP avoids session storage (no Redis/KV), scales cleanly on Vercel Node.js functions (including Fluid Compute instance reuse), and returns direct JSON responses without holding open SSE streams. All data artifacts load once into a module-level singleton cache on cold start (matching `api/lattice-file.js`), keeping warm calls to single-digit milliseconds.
- **Alternatives considered:**
  - *Stateful SSE / resumable sessions*: Unnecessary complexity and requires external state across serverless instances.
  - *Hand-rolled JSON-RPC 2.0*: Avoids a dependency, but risks subtle protocol/header incompatibilities across Claude.ai, ChatGPT, Claude Desktop, and Cursor.
- **HTTP hygiene:** Handle `OPTIONS` with permissive CORS headers (`Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: POST, OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Accept, MCP-Protocol-Version`), reject non-POST/OPTIONS with `405`, and cap request body size (64 KB).

### 2. Explicit `404` handler for `/.well-known/*`
- **Choice:** Add a minimal `api/not-found.js` returning `404` with `Content-Type: application/json` (`{ "error": "Not found" }`) and rewrite `/.well-known/:path*` → `/api/not-found` ahead of the SPA catch-all in `vercel.json`.
- **Rationale:** Many MCP hosts probe `/.well-known/oauth-protected-resource` or `/.well-known/oauth-authorization-server` before connecting even to public servers. Letting those fall through to `/index.html` (`200 OK` HTML) causes OAuth discovery parsers to throw JSON errors instead of falling back to no-auth mode.
- **Alternative considered:** Excluding `/.well-known/` from the SPA rewrite without a function — relies on Vercel's default HTML 404 page, whereas an explicit JSON 404 function is predictable across previews, local tests, and strict clients.

### 3. Isolated `api/package.json` for serverless dependencies
- **Choice:** Create `api/package.json` (`"type": "module"`) containing only `@modelcontextprotocol/sdk` and `zod`, install `minisearch` in `client/package.json`, and set `vercel.json` `installCommand` to `npm --prefix api install && npm --prefix client install`.
- **Rationale:** Keeps root `package.json`'s heavy content-ingestion tools (`tesseract.js`, `sharp`, `exceljs`) out of Vercel installs while giving `api/mcp.js` standard ESM resolution. Shared isomorphic modules live in `client/src/lib/` and are imported via relative paths (`../client/src/lib/...`), which Vercel's `@vercel/nft` traces automatically (including `client/node_modules/minisearch`).
- **Alternative considered:** Moving MCP deps to root `package.json` — would force Vercel to install `tesseract.js` and `sharp` on every deploy.

### 4. Isomorphic BM25 Search with `minisearch` and a Prebuilt Serialized Index
- **Choice:** Add `client/src/lib/codex-search.js` wrapping `minisearch` (BM25+ scoring, zero sub-dependencies, ~7 KB gzipped) and emit `client/src/generated/codex-search-index.json` during `build:lattice`.
- **Field weighting:** `title` (6), `subtitle` (3), `pullQuote` (3), `tags` (3), `keywords` (2), `toneMarker` (2), `seriesName` (2), `body` (1, markdown links/images/headings stripped to plain text).
- **Query handling:**
  - Parse double-quoted phrases (`"..."`) out of the query and enforce case-insensitive verbatim presence against the codex text/title.
  - Run `minisearch` with `prefix: true` and `combineWith: 'AND'` first (keeping partial-word keystroke typing instant in `SearchOverlay.vue` and keeping multi-word precision high). If an `AND` query of 2+ terms returns zero hits (common for conversational AI queries), automatically retry with `combineWith: 'OR'` so partial-overlap results still rank cleanly by BM25.
  - Support `titleOnly` (`fields: ['title']`) and structured metadata filters (`toneMarker`, `structuralRole`, `entryPoint`, `series`, `collection`, `tag`, `glossaryTerm`), including filter-only browsing when the text query is empty.
  - **Best-window snippets:** For multi-word queries, scan the codex body for the densest cluster of matched terms (preferring an exact-phrase match if present) and extract a ~200-char plain snippet, falling back to `pullQuote` on metadata-only matches.
  - **Backward compatibility:** `CodexRegistry.loadSearchIndex(serialized)` hydrates the prebuilt index in ~10 ms; if `CodexRegistry.search()` is called in tests without a prebuilt index, it lazily builds one from loaded codices in memory so existing unit tests keep passing unchanged.

### 5. Unified Glossary Index (Living Glossary + In-Codex Definition Boxes)
- **Choice:** During `build:lattice`, generate `client/src/generated/glossary-index.json` combining:
  1. All entries parsed from `the-living-glossary-of-the-field.md` via `GlossaryManager`, and
  2. All in-codex `Definition Box: <Term>`, `Living Glossary Definition Box: <Term>`, and `Definition: <Term>` sections extracted across all 138 codices (capturing terms like *Rhythm*, *Inscape*, *Signature*, *Spiral*, *Breath*, *The Hum*, *Dimensional Intelligence*, *Coherence*, and *Recursion of Love*).
- **Rationale:** Gives `lookup_glossary` complete, source-attributed coverage across the whole corpus (including codices that define terms omitted from *The Living Glossary of the Field*), without mutating existing reader underline rules in `GlossaryManager`.

### 6. Tool Surface & Progressive Reading (`get_codex`)
- **Choice:** Expose six focused tools (`search_codices`, `browse_lattice`, `get_codex`, `get_related_codices`, `lookup_glossary`, `get_page`) with concise, factual server `instructions` (~5 sentences) and zero forced rituals.
- **`get_codex` modes:**
  - `outline` (default): returns metadata, attribution, `readerUrl`, edition links, numbered `sections` (`index`, `level`, `heading`, `wordCount`, `anchor`), and `specialSections` headings — small enough (~300–500 tokens) to inspect before pulling full prose.
  - `section`: returns one section (selected by `sectionIndex` or heading match) plus adjacent section navigation metadata, directly supporting slow, section-by-section co-reading and summarization.
  - `full`: returns complete attributed markdown (matching `/md/{id}.md`).
  - Retired IDs resolve automatically through `client/src/generated/codex-aliases.json`.
- **Tool annotations:** Mark all six tools with MCP `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false` so host apps (Claude/ChatGPT) can call them smoothly without alarming write-confirmation prompts.

### 7. Freshness Guard for `npm run dev`
- **Choice:** Add `client/scripts/ensure-lattice.js` invoked by `npm run dev` that checks whether all generated artifacts in `client/src/generated/` and `client/public/llms.txt` exist and are newer than inputs in `data/`, `client/public/md/`, `client/src/content/pages/`, and `client/scripts/`. If fresh, skip `build:lattice`; `npm run build`, `npm run build:lattice`, and `npm test` always run a full rebuild.

### 8. AI-First "Connect your AI" Modal (`ConnectAiModal.vue`) and Public `/connect.md` Guide
- **Choice:** Flip `ConnectAiModal.vue` from vendor-menu-first to **AI-first**, backed by a build-generated public markdown guide at `/connect.md` (`client/public/connect.md`, emitted by `build-ai-layer.js` alongside `llms.txt` and `llms.json` using the live codex count).
- **Rationale (grounded in live user testing):** Non-technical readers naturally paste a bare URL into chat (hitting `405` on `GET /mcp`), stumble over jargon like "MCP", encounter rapidly shifting vendor menus (e.g., ChatGPT showing *Plugins → Add → Custom MCP Server* vs. *Settings → Connectors / Apps*), and fail on ChatGPT's default `Authentication: OAuth` dropdown unless explicitly told to choose **No authentication**. Handing the reader a single plain-English message to paste into their AI turns their own AI into a calm, adaptive guide that can ask what is on screen (or look at a screenshot), handle self-connecting hosts (e.g., Grok Bot, Cursor) directly, walk chat-app users step by step with the `No authentication` warning, verify the connection with a quick search, and fall back gracefully to `/llms.txt` or a reading bundle if connectors aren't available.
- **Belt-and-suspenders prompt design:** The copyable message in `ConnectAiModal.vue` points the AI to `https://alignos.io/connect.md` *and* embeds the essential load-bearing facts inline (`https://alignos.io/mcp`, **No authentication** / don't leave ChatGPT on OAuth, don't fetch `/mcp` as a webpage, guide one step at a time or self-connect if supported, confirm once connected), so it works reliably even when the user's AI has web browsing disabled.
- **Progressive disclosure for manual setup:** Tuck the raw copyable `https://alignos.io/mcp` URL (`#connect-ai-url`), a bold **No authentication** callout, and brief resilient pointers for Claude and ChatGPT into a secondary collapsible disclosure ("Prefer to set it up yourself?") right below the AI-guided path, followed by the `/llms.txt` / reading-bundle fallback. Preserve the two quiet entry points (`CollectionList.vue` beside the Return Room bundle button and `AppFooter.vue`) without modifying James' verbatim prose.
- **`GET /mcp` recovery hint:** Keep the spec-compliant HTTP `405 Method Not Allowed` with `Allow: POST, OPTIONS` on `api/mcp.js`, while pointing the JSON error message at `https://alignos.io/connect.md` (no authentication) so any chat AI that fetches `/mcp` directly still learns how to help its human connect.

### 9. Hardening notes (post-review)
- **Module naming:** the shared server module is `api/_mcp-server.js`. Vercel deploys every non-underscore file in `api/` as a function, so the underscore keeps it from becoming a public `/api/mcp-server` route.
- **Failure handling:** corpus loading happens inside `api/mcp.js`'s `try`. Any failure returns a JSON-RPC `-32603` with a generic message (details only in server logs, never paths). Body errors use `-32700` for unparseable JSON and `-32600` for empty/oversized requests.
- **Bounded inputs:** free-text tool arguments are capped (300 chars for queries/filters, 200 for ids/slugs); a 64 KB query otherwise costs ~400 ms of single-threaded CPU.
- **Compact responses:** tool results are compact JSON (no indentation) and `browse_lattice` defaults to a light overview; full series members live behind `view` / `seriesId` / `collectionId`.
- **Ids:** canonical ids resolve case-insensitively; alias lookups use own-property checks only.
- **No section anchors:** `get_codex` does not emit `anchor` / `sectionUrl`. The reader renders headings without ids and 63 codices have duplicate heading slugs, so those links would not land anywhere. Use `sectionIndex` for navigation.
- **Ranking extras beyond raw BM25:** exact-title (+1000) and title-substring (+250) bonuses, and a literal substring fallback when BM25 finds nothing (single characters, odd punctuation). `score` is therefore a relative ordering, not comparable across queries.
- **Partial typing vs. stemming:** `-ies` words are indexed both folded (`story`) and un-folded (`storie`), so each keystroke of `stories` / `series` still matches through BM25.
- **CI:** `api/` has its own lockfile; the `unit` workflow job runs `npm ci` in `api/` as well as `client/` because `tests/unit/mcp.test.js` imports `api/mcp.js`.

## Risks / Trade-offs

- **[Consumer MCP host quirks across Claude.ai & ChatGPT]** → Mitigation: Use the official `@modelcontextprotocol/sdk` Streamable HTTP transport, set explicit CORS + `readOnlyHint` annotations, return clean JSON `404` on `/.well-known/*`, and include a manual smoke-test task against Claude.ai / Claude Desktop / ChatGPT after deploying a Vercel preview.
- **[Unauthenticated `POST /mcp` abuse or runaway agent loops]** → Mitigation: Enforce strict JSON body size limit (64 KB), return compact payloads by default (`outline` mode, bounded `limit` max 25 on search), and document adding a Vercel WAF rate-limit rule on `/api/mcp` and `/mcp` in project settings.
- **[Browser bundle / memory overhead of prebuilt BM25 index]** → Mitigation: Lazy-import `codex-search-index.json` asynchronously in `App.vue` alongside `codex-lattice.json` (zero impact on initial page paint or SSG HTML); measure serialized index size during implementation (expected ~1–1.5 MB uncompressed, ~350–450 KB gzipped) and avoid duplicating stored body text inside the MiniSearch index (store only `id` and read snippets/fields from `CodexRegistry`).
- **[Highlight regex in `SearchOverlay.vue` / `SearchView.vue` with multi-word BM25 queries]** → Mitigation: Update client snippet highlighting to highlight individual matched query terms (and quoted phrases) rather than only the literal full query string, so multi-word matches visibly highlight in the UI.
- **[Vercel `includeFiles` size limit]** → Mitigation: Total bundled data (`codex-lattice.json` 3.6 MB + index ~1.2 MB + small JSONs/pages ~0.2 MB) stays well under Vercel's function bundle limits (~5 MB vs 250 MB / 5 GB Fluid Compute).

## Migration Plan

1. Implement behind the `feature/mcp` branch and verify locally with unit tests (`vitest`) plus `vercel dev` / direct handler tests.
2. Push to GitHub to create a Vercel preview deployment; verify `POST /mcp`, `GET /.well-known/oauth-protected-resource` (404), browser search latency, and live connection from Claude / Cursor MCP clients against the preview URL.
3. Confirm Vercel Project Settings has Fluid Compute enabled and optionally add a Vercel WAF rate limit on `/mcp` and `/api/mcp`.
4. Merge to `master` to deploy to `https://alignos.io/mcp`. Rollback is trivial (revert commit or remove `/mcp` rewrite) since no database state or existing API contracts change.
