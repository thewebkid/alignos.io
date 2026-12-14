# Spec Delta

## MODIFIED Requirements

### Requirement: vercel.json configures the build
The repository SHALL include a `vercel.json` at the root that specifies `buildCommand`, `outputDirectory`, and `installCommand` targeting the `client/` subdirectory and `api/` serverless runtime dependencies (without installing root-only content-ingestion tools).

#### Scenario: Output directory is correct
- **WHEN** the build completes
- **THEN** Vercel serves static files from `client/dist`

#### Scenario: API functions are included
- **WHEN** the build completes
- **THEN** the `api/` directory at the repo root is recognized by Vercel as Serverless Functions

#### Scenario: Root-only scripts stay out of Vercel install
- **WHEN** Vercel executes `installCommand`
- **THEN** `client/` and `api/` dependencies install without pulling root-only ingestion tools

## ADDED Requirements

### Requirement: /mcp rewrites to the MCP serverless function
`vercel.json` SHALL route `/mcp` to `/api/mcp` ahead of the SPA fallback rewrite, and SHALL bundle all generated data files required by the MCP function (`codex-lattice.json`, `series.json`, `collections.json`, `codex-aliases.json`, the prebuilt search index, extracted glossary data, and guidance page markdown) via `includeFiles`.

#### Scenario: Clean public MCP path resolves to function
- **WHEN** a client sends a `POST` request to `https://alignos.io/mcp`
- **THEN** Vercel invokes the MCP serverless function rather than serving `/index.html`

### Requirement: Well-known probes return 404 instead of SPA HTML
Requests to `/.well-known/*` paths (including `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`) SHALL return HTTP `404` and MUST NOT fall through to the SPA `index.html` rewrite.

#### Scenario: OAuth discovery probe receives clean 404
- **WHEN** an MCP client probes `GET /.well-known/oauth-protected-resource`
- **THEN** the server responds with status `404` and does not return HTML

### Requirement: /connect.md is served inline as plain text
`vercel.json` SHALL configure a `Content-Type: text/plain; charset=utf-8` header on `/connect.md` so browsers render the guide inline instead of triggering a file download, while AI fetchers read it directly.

#### Scenario: Browser opens /connect.md inline
- **WHEN** a client fetches `/connect.md` on Vercel
- **THEN** the response includes `Content-Type: text/plain; charset=utf-8`
