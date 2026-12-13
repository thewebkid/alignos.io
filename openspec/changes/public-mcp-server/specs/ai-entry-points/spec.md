# Spec Delta

## ADDED Requirements

### Requirement: Machine entry points advertise the MCP server
`/llms.txt` and `/llms.json` SHALL advertise the public, unauthenticated Streamable HTTP MCP endpoint at `https://alignos.io/mcp`. In `/llms.txt`, the MCP endpoint SHALL appear near the top immediately after the orientation statements as well as in the API section.

#### Scenario: MCP endpoint appears near the top of llms.txt
- **WHEN** `/llms.txt` is read
- **THEN** `https://alignos.io/mcp` appears immediately after the orientation statements (before `## Start here`) and in the `## API` section as a public, no-authentication MCP endpoint

#### Scenario: MCP endpoint is listed in llms.json
- **WHEN** `/llms.json` is read
- **THEN** `endpoints.mcp` names `/mcp` with `transport: "streamable-http"` and `auth: "none"`

### Requirement: Connect your AI dialog
The site SHALL provide an optional "Connect your AI" dialog displaying the public MCP URL (`https://alignos.io/mcp`) with a one-click copy control, brief plain-English instructions for non-technical readers connecting Claude or ChatGPT, and a fallback link to `/llms.txt`. The dialog SHALL be reachable beside the Return Room bundle button and from the site footer without modifying James' verbatim prose or adding a second file download to the Return Room page.

#### Scenario: Copy MCP URL from Return Room
- **WHEN** a visitor on `/return-room` activates "Connect your AI" and activates the copy control
- **THEN** `https://alignos.io/mcp` is copied to the clipboard and the dialog shows confirmation

#### Scenario: Verbatim Return Room prose stays intact
- **WHEN** `/return-room` is rendered with the "Connect your AI" control beside the bundle download
- **THEN** James' page prose is unchanged and `/bundles/return-room-readings.md` remains the only file download on the page
