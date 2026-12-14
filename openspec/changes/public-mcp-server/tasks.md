# Tasks

## 1. Dependencies & Dev Freshness Guard

- [x] 1.1 Add `minisearch` to `client/package.json` and create `api/package.json` (`"type": "module"`) with `@modelcontextprotocol/sdk` and `zod`; run `npm --prefix client install && npm --prefix api install` and verify both lockfiles and installs complete cleanly
- [x] 1.2 Add `client/scripts/ensure-lattice.js` and wire `client/package.json` `dev` script to skip `build:lattice` when generated artifacts are newer than `data/`, `client/public/md/`, `client/src/content/pages/`, and `client/scripts/`; verify running it twice skips the rebuild on the second run while `npm run build` and `npm test` still rebuild unconditionally

## 2. Isomorphic BM25 Search & Glossary Build Artifacts

- [x] 2.1 Implement `client/src/lib/codex-search.js` wrapping `minisearch` with weighted fields (`title`, `subtitle`, `pullQuote`, `tags`, `keywords`, `toneMarker`, `seriesName`, `body`), prefix search, `AND`-with-`OR`-fallback multi-word queries, quoted exact-phrase filtering, metadata filters (`toneMarker`, `structuralRole`, `entryPoint`, `series`, `collection`, `tag`, `glossaryTerm`), best-window snippet extraction, and JSON serialization; verify with unit tests in `client/tests/unit/search.test.js` covering multi-word queries, title priority, exact phrases, prefix matching, metadata filters, and snippet windows
- [x] 2.2 Update `client/src/lib/codex-registry.js` to integrate `codex-search.js` (hydrating a prebuilt index via `loadSearchIndex()` or building lazily when called on raw fixture data) while preserving `search()` and `getTotalResultCount()` signatures; verify all existing and new tests in `client/tests/unit/search.test.js` pass
- [x] 2.3 Add build-time generation of `client/src/generated/codex-search-index.json` and `client/src/generated/glossary-index.json` (combining Living Glossary entries and in-codex `Definition Box` / `Definition` sections with source codex IDs and canonical URLs) inside `client/scripts/build-lattice.js`; verify `npm run build:lattice` emits both artifacts and add unit tests in `client/tests/unit/glossary.test.js` confirming *Stillpoint* (Living Glossary) and *Rhythm* / *Inscape* / *Spiral* (in-codex Definition Boxes) resolve with source codex metadata

## 3. Browser Search Integration

- [x] 3.1 Update `client/src/App.vue` to dynamically import `client/src/generated/codex-search-index.json` alongside `codex-lattice.json` and hydrate `codexRegistry`, and update `SearchOverlay.vue` and `SearchView.vue` snippet highlighting to mark individual matched terms and quoted phrases; verify instant keystroke-by-keystroke prefix search, multi-word highlighting, and the "Titles only" toggle work in `npm run test` and dev preview

## 4. Public Stateless MCP Server & Vercel Routing

- [x] 4.1 Implement `api/_mcp-server.js` constructing the read-only `McpServer` with light factual `instructions` and all six tools (`search_codices`, `browse_lattice`, `get_codex` with `outline` / `section` / `full` modes + retired-ID resolution via `codex-aliases.json`, `get_related_codices`, `lookup_glossary`, `get_page`) annotated with `readOnlyHint: true`, backed by a module-level singleton data loader; verify every tool (including `outline`/`section`/`full`, retired IDs, unknown IDs, unwritten planned series positions, and Definition Box lookups) via unit tests in `client/tests/unit/mcp.test.js`
- [x] 4.2 Implement `api/mcp.js` (stateless `StreamableHTTPServerTransport` with `sessionIdGenerator: undefined`, `enableJsonResponse: true`, permissive CORS, 64 KB body cap, and `405` on unsupported methods) and `api/not-found.js` (JSON `404` for `/.well-known/*`); verify HTTP handshake, `POST` tool calls, `OPTIONS` CORS, `405` handling, and `/.well-known/oauth-protected-resource` `404` response in `client/tests/unit/mcp.test.js`
- [x] 4.3 Update `vercel.json` to set `installCommand` to `npm --prefix api install && npm --prefix client install`, add rewrites for `/mcp` → `/api/mcp` and `/.well-known/:path*` → `/api/not-found` ahead of the SPA fallback, and configure `functions["api/mcp.js"].includeFiles` for all required generated JSONs and `client/public/pages/*.md`; verify `vercel.json` parses cleanly and all referenced file globs match build outputs

## 5. AI Discovery & "Connect your AI" UI

- [x] 5.1 Update `client/scripts/build-ai-layer.js` to list `https://alignos.io/mcp` (public, no-auth Streamable HTTP) near the top of `/llms.txt` right after orientation as well as under `## API`, and add `endpoints.mcp` in `/llms.json`; verify `npm run build:lattice` generates both files with the expected MCP entries
- [x] 5.2 Create `client/src/components/ConnectAiModal.vue` (copyable `https://alignos.io/mcp` URL, brief plain-English steps for Claude and ChatGPT noting no account required, and a fallback `/llms.txt` link) and wire triggers from `App.vue`, beside the Return Room bundle button in `CollectionList.vue`, and in `AppFooter.vue` (with the `/llms.txt` link labelled `llms.txt` beside `Connect your AI`) without altering verbatim page prose or adding extra downloads; verify modal open/copy/close behavior and footer/Return Room placement via unit or Playwright checks
- [ ] 5.3 Generate public `client/public/connect.md` in `client/scripts/build-ai-layer.js` (gitignored in `client/.gitignore`, tracked in `client/scripts/ensure-lattice.js`, and advertised in `/llms.txt` and `/llms.json`) with live codex count, plain-English AI guidance for self-connecting vs. manual connector hosts, the ChatGPT `OAuth` → `No authentication` warning, non-connector fallbacks, and first-connection verification prompts
- [ ] 5.4 Upgrade `client/src/components/ConnectAiModal.vue` to an AI-first layout (primary copyable self-contained walkthrough message referencing `/connect.md`, `/mcp`, and `No authentication`, with a secondary collapsible manual-setup section for `#connect-ai-url`, prominent `No authentication` callout, and resilient Claude/ChatGPT hints) and update `api/mcp.js` `405` message to point to `https://alignos.io/connect.md`
- [ ] 5.5 Update unit tests (`client/tests/unit/mcp.test.js`) and Playwright checks (`client/tests/e2e/connect-ai.spec.js`) to verify `/connect.md` generation and contents, `llms.txt`/`llms.json` references, the `405` recovery pointer, and both primary AI-helper copy and manual-disclosure URL copy in `ConnectAiModal.vue`

## 6. End-to-End Verification

- [x] 6.1 Run full `npm test` and `npm run build` from repo root and verify zero test failures, clean SSG prerender output in `client/dist`, and reasonable serialized search index size
- [x] 6.2 Smoke-test the deployed Vercel preview URL (`POST /mcp` initialize + tool calls, `GET /.well-known/oauth-protected-resource` returning `404`, and connecting from Claude / Cursor / ChatGPT MCP client) and verify Fluid Compute + optional WAF rate limiting in Vercel Project Settings
- [ ] 6.3 Re-run full `npm test`, `npm run build`, and Playwright `connect-ai.spec.js` after the AI-first onboarding heuristics updates
