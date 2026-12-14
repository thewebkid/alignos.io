# vercel-hosting Specification

## Purpose
Deploy the Alignos reader to Vercel from the GitHub repository, with the Vue build as the static output and the root `api/` directory as serverless functions.
## Requirements
### Requirement: Project is deployable to Vercel from GitHub
The system SHALL be deployable to Vercel by connecting the GitHub repository `https://github.com/thewebkid/alignos.io.git` via the Vercel dashboard or CLI. Every push to `master` SHALL trigger a production deployment.

#### Scenario: Build succeeds on Vercel
- **WHEN** a commit is pushed to the `master` branch
- **THEN** Vercel runs `cd client && npm install` and then `cd client && npm run build`, and produces output in `client/dist`

#### Scenario: Preview deployment on non-master branch
- **WHEN** a commit is pushed to any branch other than `master`
- **THEN** Vercel creates a preview deployment with a unique URL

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

### Requirement: All Windows-specific deployment artifacts are removed
The repository SHALL NOT contain `deploy.ps1`, `caddy.ps1`, `setup-staging.ps1`, `test_middleware.bat`, or `DEPLOYMENT.md`.

#### Scenario: Clean repo after removal
- **WHEN** the repository is cloned
- **THEN** no PowerShell deployment scripts or Windows-specific config files are present

### Requirement: server/ directory is removed
The `server/` directory, including `index.js`, `package.json`, and `package-lock.json`, SHALL be deleted from the repository.

#### Scenario: No Express server in repo
- **WHEN** the repository is cloned
- **THEN** there is no `server/` directory and no `express`, `mongoose`, `prom-client`, or `http-proxy-middleware` dependencies anywhere in the codebase

### Requirement: AboutView.vue is removed
`client/src/views/AboutView.vue` SHALL be deleted and its route (`/about`) removed from `client/src/router/index.js`.

#### Scenario: /about route is gone
- **WHEN** a user navigates to `/about`
- **THEN** the page renders the SPA fallback (index.html), not the old About view

### Requirement: All hardcoded cosmiccreation.net URL references are made relative
Any URL in the client source that references `https://alignos.cosmiccreation.net/api/` SHALL be updated to a relative path (e.g., `/api/codex-lattice`).

#### Scenario: No hardcoded external domain in client source
- **WHEN** the codebase is searched for `alignos.cosmiccreation.net`
- **THEN** zero matches are found in `client/src/`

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
`vercel.json` SHALL configure `Content-Type: text/plain; charset=utf-8` and `Content-Disposition: inline` (no filename) on `/connect.md` so browsers and chat fetchers render the guide inline instead of treating it as a file download.

#### Scenario: Browser opens /connect.md inline
- **WHEN** a client fetches `/connect.md` on Vercel
- **THEN** the response includes `Content-Type: text/plain; charset=utf-8` and `Content-Disposition: inline`
