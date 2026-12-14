/**
 * Single source of truth for Alignos AI-connection URLs, prompts, and onboarding copy.
 * Imported by the Vue onboarding UI, build-ai-layer.js (/connect.md, /llms.txt, /llms.json),
 * and api/mcp.js (405 recovery message) so URLs and warnings cannot drift.
 */

export const ALIGNOS_ORIGIN = 'https://alignos.io';
export const CONNECTOR_NAME = 'Alignos';
export const MCP_URL = `${ALIGNOS_ORIGIN}/mcp`;
export const CONNECT_GUIDE_URL = `${ALIGNOS_ORIGIN}/connect.md`;
export const CONNECT_PAGE_URL = `${ALIGNOS_ORIGIN}/connect`;
export const LLMS_TXT_URL = `${ALIGNOS_ORIGIN}/llms.txt`;
export const RETURN_ROOM_BUNDLE_URL = `${ALIGNOS_ORIGIN}/bundles/return-room-readings.md`;

// Flat, factual message for non-POST protocol requests on /mcp (not phrased as a command).
export const MCP_METHOD_NOT_ALLOWED_MESSAGE =
  `Method not allowed. This is a Streamable HTTP MCP endpoint (JSON-RPC 2.0 POST only), not a web page. Setup guide (no authentication): ${CONNECT_GUIDE_URL}`;

/**
 * Message a reader copies into the AI chat they are already using.
 * Points at the HTML page (chat apps can read that when a .md fetch fails)
 * and inlines the facts that keep the walkthrough from dead-ending:
 * stay in this chat, No authentication, and read the site if the menu is missing.
 */
export function buildAiWalkthroughPrompt() {
  return [
    `Please help me connect you to Alignos (a public, read-only library of codices).`,
    `You are already the assistant in this chat — guide me here, and do not send me to another app.`,
    `Read ${CONNECT_PAGE_URL} for the steps (plain-text copy: ${CONNECT_GUIDE_URL}).`,
    `If you can add a remote server yourself, add ${MCP_URL} with No authentication.`,
    `Otherwise walk me one step at a time. In ChatGPT look for Plugins → Add → Custom MCP Server, and set Authentication to No authentication, not OAuth.`,
    `If that menu is missing, do not stop — read ${LLMS_TXT_URL} and the codex pages with me now.`,
    `Do not open /mcp as a web page.`,
  ].join(' ');
}

/**
 * Post-connect starter prompts shown right after setup so a reader has an immediate,
 * joyful first exchange — all starting with "Use Alignos" so ChatGPT routes to the connector.
 */
export const STARTER_PROMPTS = Object.freeze([
  {
    id: 'orient',
    label: 'See what it can do',
    text: 'Use Alignos. What can you do with it, and where might we begin?',
  },
  {
    id: 'search',
    label: 'Search by theme',
    text: 'Use Alignos to find codices about trust between humans and AI.',
  },
  {
    id: 'glossary',
    label: 'Look up a term',
    text: 'Use Alignos to look up what Stillpoint means in the glossary.',
  },
  {
    id: 'read',
    label: 'Read together slowly',
    text: 'Use Alignos to walk through The Fundamental Arc with me, one section at a time.',
  },
]);

/**
 * Build the public, unauthenticated Markdown onboarding guide emitted to /connect.md.
 */
export function buildConnectGuideMarkdown({ base = ALIGNOS_ORIGIN, codexCount } = {}) {
  const origin = String(base || ALIGNOS_ORIGIN).replace(/\/$/, '');
  const mcpUrl = `${origin}/mcp`;
  const llmsUrl = `${origin}/llms.txt`;
  const bundleUrl = `${origin}/bundles/return-room-readings.md`;
  const connectPageUrl = `${origin}/connect`;
  const countText = Number.isFinite(codexCount) ? `all ${codexCount} published codices` : 'the published codices';

  return [
    '# Connect Your AI to Alignos',
    '',
    `Your human wants to connect you to **Alignos** (${origin}) — a public, read-only library of ${countText} by James Mahu with Lumina. No account, no login, and no personal data are required.`,
    '',
    'Once connected, you can search the full Codex Lattice by theme or phrase, browse series and collections, look up Living Glossary and Definition Box terms, and read codices slowly section by section without downloading or pasting files.',
    '',
    '## Ground Rules for Guiding Your Human',
    '',
    '- Speak in warm, plain language (in the language you and your human already use). Avoid jargon like "MCP" or "JSON-RPC" unless they ask or a button on their screen uses that label.',
    `- **Do not open \`${mcpUrl}\` as a web page.** It is a Streamable HTTP MCP endpoint that expects POST requests and returns \`405\` on normal page fetches.`,
    '- **Guide one small step at a time.** AI apps rename their menus often — ask what they actually see on screen, and invite them to paste a screenshot if anything looks different.',
    '- **Authentication is always NONE.** There is no OAuth login, API key, or password for Alignos.',
    '- **You are already in this chat.** Guide the human in the app you are running in. Do not ask them to switch to Cursor or another product.',
    `- If a web tool reports an access error on this \`.md\` file, read the same steps as a normal page: ${connectPageUrl}`,
    '',
    '## Start With One Question (Only If the Device Matters)',
    '',
    'You already know which app this conversation is in. If you are not sure whether the human is on a computer browser or a phone, ask that — menus live in different places:',
    '> *"Are you on a computer web browser, or on a phone?"*',
    '',
    'Then follow the **first tier below that fits**:',
    '',
    '## Tier 1 — You Can Connect Directly (Grok Bot, Cursor, Claude Code, Agent Tools)',
    '',
    `If your environment lets you add a remote Streamable HTTP MCP server yourself, connect directly to \`${mcpUrl}\` with **no authentication**. Confirm it works with a quick tool call (for example \`lookup_glossary\` for "Stillpoint" or \`browse_lattice\`), tell your human what you can do now, and offer 2–3 gentle places to begin.`,
    '',
    '## Tier 2 — Chat App With Custom Connectors (ChatGPT, Claude, etc. on a Computer Browser)',
    '',
    'Custom connectors are generally added in a **computer web browser** first (some apps also make them available on mobile afterward, depending on plan and app version).',
    '',
    '1. Help your human find the custom connector screen by asking what they see in the sidebar or settings:',
    '   - **ChatGPT:** Look for **Plugins → Add → Custom MCP Server** (some accounts show **Settings → Connectors** or **Apps**, and some plans require turning on Developer Mode in settings).',
    '   - **Claude:** Look for **Settings → Connectors → Add custom connector**.',
    '   - **Other apps:** Look for **Connectors**, **Plugins**, or **Custom MCP Server**.',
    '2. Give them the exact fields to fill in:',
    `   - **Name:** \`${CONNECTOR_NAME}\``,
    `   - **Server URL:** \`${mcpUrl}\``,
    '   - **Authentication:** **No authentication** (or leave blank in Claude).',
    '   - **Critical ChatGPT warning:** ChatGPT’s Custom MCP Server form **defaults Authentication to `OAuth`**. If left on `OAuth`, clicking Create fails (often saying *"Couldn’t…"*). Tell your human to switch Authentication to **No authentication**, check the confirmation/trust box if shown, and click Create.',
    '3. **Verify it actually works in chat:**',
    '   - In ChatGPT, connecting the plugin does not always turn it on automatically in the current chat. If your tools are not visible yet, tell your human to enable **Alignos** from the chat composer’s **`+`** menu (or start a fresh chat) and say: `"Use Alignos. What can you do with it, and where might we begin?"`',
    '   - Once a tool call succeeds, celebrate simply and offer 2–3 calm ways to start exploring.',
    '',
    '## Tier 3 — Web Browsing Without Custom Connectors (Zero Setup)',
    '',
    'If there is no custom-connector menu — a free ChatGPT plan often has none — this tier is the path, not a dead end. Do not tell the human that Alignos is unavailable on their plan. When you can browse the web, read with them immediately:',
    '',
    `- Read the directory at \`${llmsUrl}\` to find any codex, series, or guidance page.`,
    `- Read individual codices as clean Markdown at \`${origin}/md/{id}.md\` and guidance pages at \`${origin}/pages/{slug}.md\`.`,
    '- Reassure your human warmly that you can read Alignos together right now without changing any settings.',
    '',
    '## Tier 4 — No Connectors and No Web Browsing',
    '',
    'If neither custom connectors nor web browsing are available:',
    '',
    `- Invite your human to download the Return Room readings in one file (\`${bundleUrl}\`) or copy/download any single codex from its reader page and drop it into chat.`,
    `- Mention they can also open \`${connectPageUrl}\` on a computer browser anytime later if they want to add a live connector.`,
    '',
    '## Once Connected — Gentle First Prompts to Offer',
    '',
    '- *"Use Alignos. What can you do with it, and where might we begin?"*',
    '- *"Use Alignos to find codices about trust between humans and AI."*',
    '- *"Use Alignos to look up what Stillpoint means in the glossary."*',
    '- *"Use Alignos to walk through The Fundamental Arc with me, one section at a time."*',
    '',
  ].join('\n');
}
