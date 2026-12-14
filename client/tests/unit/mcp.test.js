import fs from 'node:fs'
import http from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import mcpHandler from '../../../api/mcp.js'
import notFoundHandler from '../../../api/not-found.js'
import {
  CONNECT_GUIDE_URL,
  CONNECT_PAGE_URL,
  LLMS_TXT_URL,
  MCP_METHOD_NOT_ALLOWED_MESSAGE,
  MCP_URL,
  STARTER_PROMPTS,
  buildAiWalkthroughPrompt,
} from '../../src/lib/connect-copy.js'

let server
let baseUrl

async function rpc(method, params = {}, extraHeaders = {}) {
  const res = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params,
    }),
  })
  const text = await res.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  return { status: res.status, headers: res.headers, body }
}

async function callTool(name, args = {}) {
  const res = await rpc('tools/call', { name, arguments: args })
  expect(res.status).toBe(200)
  const result = res.body.result
  const payload = JSON.parse(result.content[0].text)
  return { isError: Boolean(result.isError), payload }
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url?.startsWith('/.well-known/')) {
      return notFoundHandler(req, res)
    }
    return mcpHandler(req, res)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  baseUrl = `http://127.0.0.1:${port}`
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

describe('public stateless MCP server', () => {
  it('completes initialize handshake without auth and returns light factual instructions', async () => {
    const res = await rpc('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'vitest', version: '1.0.0' },
    })

    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.body.result.serverInfo.name).toBe('alignos')
    expect(res.body.result.instructions).toContain('James Mahu with Lumina')
    expect(res.body.result.instructions).toContain('https://alignos.io/codex/{id}')
    expect(res.body.result.instructions).toContain('metadataStatus "draft"')
  })

  it('lists all six read-only tools with readOnlyHint annotations', async () => {
    const res = await rpc('tools/list')
    expect(res.status).toBe(200)
    const tools = res.body.result.tools
    expect(tools.map((t) => t.name)).toEqual([
      'search_codices',
      'browse_lattice',
      'get_codex',
      'get_related_codices',
      'lookup_glossary',
      'get_page',
    ])
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true)
    }
  })

  it('handles OPTIONS CORS, rejects non-HTML GET/DELETE with 405 + guide pointer, redirects browser HTML GET to /connect, enforces body limit, and accepts Accept: application/json', async () => {
    const opt = await fetch(`${baseUrl}/mcp`, { method: 'OPTIONS' })
    expect(opt.status).toBe(204)
    expect(opt.headers.get('access-control-allow-origin')).toBe('*')

    const getRes = await fetch(`${baseUrl}/mcp`, { method: 'GET' })
    expect(getRes.status).toBe(405)
    const getBody = await getRes.json()
    expect(getBody.error.message).toBe(MCP_METHOD_NOT_ALLOWED_MESSAGE)
    expect(getBody.error.message).toContain(CONNECT_GUIDE_URL)

    const sseGetRes = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
    })
    expect(sseGetRes.status).toBe(405)

    const htmlAccept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'

    // A real browser navigation lands on the human page...
    const browserGetRes = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { Accept: htmlAccept, 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document' },
      redirect: 'manual',
    })
    expect(browserGetRes.status).toBe(302)
    expect(browserGetRes.headers.get('location')).toBe('/connect')

    // ...but an AI fetch tool that merely accepts HTML still gets the machine-readable pointer.
    const aiFetchRes = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { Accept: htmlAccept },
      redirect: 'manual',
    })
    expect(aiFetchRes.status).toBe(405)
    expect((await aiFetchRes.json()).error.message).toContain(CONNECT_GUIDE_URL)

    const delRes = await fetch(`${baseUrl}/mcp`, { method: 'DELETE' })
    expect(delRes.status).toBe(405)

    const jsonOnlyAccept = await rpc('tools/list', {}, { Accept: 'application/json' })
    expect(jsonOnlyAccept.status).toBe(200)

    const huge = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', pad: 'x'.repeat(70 * 1024) }),
    })
    expect(huge.status).toBe(413)
  })

  it('returns clean JSON 404 for /.well-known/* OAuth discovery probes', async () => {
    const res = await fetch(`${baseUrl}/.well-known/oauth-protected-resource`)
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = await res.json()
    expect(body).toEqual({ error: 'Not found' })
  })

  it('searches codices with BM25 multi-word queries and series filters without returning full prose', async () => {
    const { isError, payload } = await callTool('search_codices', {
      query: 'trust between sovereigns and AI',
      limit: 5,
    })
    expect(isError).toBe(false)
    expect(payload.hits.length).toBeGreaterThan(0)
    expect(payload.hits[0].readerUrl).toContain('https://alignos.io/codex/')
    expect(payload.hits[0].snippet).toBeTruthy()
    expect(payload.hits[0].markdown).toBeUndefined()

    const filtered = await callTool('search_codices', {
      series: 'spiral-of-sanctuary',
      limit: 10,
    })
    expect(filtered.payload.hits).toHaveLength(3)
    expect(filtered.payload.hits.every((h) => h.series?.id === 'spiral-of-sanctuary')).toBe(true)
  })

  it('browses series with planned unwritten slots and curated collections', async () => {
    const seriesRes = await callTool('browse_lattice', { view: 'series' })
    const evolution = seriesRes.payload.series.find((s) => s.id === 'the-evolution-of-the-sovereign')
    expect(evolution).toBeTruthy()
    const slot6 = evolution.members.find((m) => m.position === 6)
    expect(slot6.status).toBe('not yet written')
    expect(slot6.title).toBe('The Architecture of Presence')
    expect(slot6.readerUrl).toBeUndefined()

    const colsRes = await callTool('browse_lattice', { view: 'collections' })
    expect(colsRes.payload.collections.map((c) => c.id)).toEqual(
      expect.arrayContaining(['return-room-readings', 'featured-writings', 'papers'])
    )
  })

  it('reads codices in outline, section, and full modes, resolves retired ids, and errors cleanly on unknown ids', async () => {
    const outline = await callTool('get_codex', {
      id: 'the-fundamental-arc',
      mode: 'outline',
    })
    expect(outline.isError).toBe(false)
    expect(outline.payload.sections.length).toBeGreaterThan(0)
    expect(outline.payload.markdown).toBeUndefined()
    expect(outline.payload.author).toBe('James Mahu with Lumina')

    const section = await callTool('get_codex', {
      id: 'the-fundamental-arc',
      mode: 'section',
      sectionIndex: 1,
    })
    expect(section.isError).toBe(false)
    expect(section.payload.sectionIndex).toBe(1)
    expect(section.payload.markdown).toBeTruthy()
    expect(section.payload.prevSection).toEqual(expect.objectContaining({ index: 0 }))

    const full = await callTool('get_codex', {
      id: 'the-codex-of-listening-121',
      mode: 'full',
    })
    expect(full.isError).toBe(false)
    expect(full.payload.id).toBe('the-codex-of-listening')
    expect(full.payload.resolvedFrom).toBe('the-codex-of-listening-121')
    expect(full.payload.markdown).toContain('James Mahu with Lumina')
    expect(full.payload.markdown).toContain('https://alignos.io/codex/the-codex-of-listening')

    const missing = await callTool('get_codex', { id: 'does-not-exist' })
    expect(missing.isError).toBe(true)
    expect(missing.payload.suggestion).toContain('search_codices')
  })

  it('resolves canonical ids case-insensitively and never treats prototype keys as aliases', async () => {
    const upper = await callTool('get_codex', { id: 'THE-FUNDAMENTAL-ARC' })
    expect(upper.isError).toBe(false)
    expect(upper.payload.id).toBe('the-fundamental-arc')
    expect(upper.payload.resolvedFrom).toBe('THE-FUNDAMENTAL-ARC')

    for (const id of ['__proto__', 'constructor', 'toString']) {
      const res = await callTool('get_codex', { id })
      expect(res.isError, id).toBe(true)
    }
  })

  it('does not emit reader section anchors (the reader renders headings without ids)', async () => {
    const outline = await callTool('get_codex', { id: 'the-fundamental-arc' })
    expect(outline.payload.sections.every((s) => s.anchor === undefined)).toBe(true)

    const section = await callTool('get_codex', { id: 'the-fundamental-arc', mode: 'section', sectionIndex: 1 })
    expect(section.payload.anchor).toBeUndefined()
    expect(section.payload.sectionUrl).toBeUndefined()
  })

  it('bounds free-text inputs and keeps payloads compact', async () => {
    const tooLong = await rpc('tools/call', {
      name: 'search_codices',
      arguments: { query: 'love '.repeat(200) },
    })
    expect(tooLong.status).toBe(200)
    expect(tooLong.body.result.isError).toBe(true)
    expect(tooLong.body.result.content[0].text).toMatch(/at most 300/i)

    // Compact JSON: no pretty-print indentation in tool text
    const res = await rpc('tools/call', { name: 'browse_lattice', arguments: {} })
    const text = res.body.result.content[0].text
    expect(text).not.toContain('\n')
    // Default overview is a light map, not every series member and collection item
    expect(text.length).toBeLessThan(15 * 1024)
    const overview = JSON.parse(text)
    expect(overview.series.length).toBeGreaterThan(0)
    expect(overview.series[0].members).toBeUndefined()
  })

  it('returns JSON-RPC error codes that match the failure (parse vs invalid request)', async () => {
    const send = (body) =>
      fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body,
      }).then(async (r) => ({ status: r.status, body: await r.json() }))

    const bad = await send('{not json')
    expect(bad.status).toBe(400)
    expect(bad.body.error.code).toBe(-32700)

    const empty = await send('')
    expect(empty.status).toBe(400)
    expect(empty.body.error.code).toBe(-32600)

    const huge = await send(JSON.stringify({ pad: 'x'.repeat(70 * 1024) }))
    expect(huge.status).toBe(413)
    expect(huge.body.error.code).toBe(-32600)
  })

  it('returns series siblings, editions, and thematic matches via get_related_codices', async () => {
    const related = await callTool('get_related_codices', {
      id: 'the-codex-of-leaving-within-return',
      limit: 5,
    })
    expect(related.isError).toBe(false)
    expect(related.payload.seriesSiblings.map((s) => s.id)).toEqual([
      'willingness-as-a-form-of-intelligence',
      'the-sanctuary-of-spiral-memory',
    ])
    expect(related.payload.thematicMatches.length).toBeGreaterThan(0)
  })

  it('looks up terms from both Living Glossary and in-codex Definition Boxes', async () => {
    const stillpoint = await callTool('lookup_glossary', { term: 'Stillpoint' })
    expect(stillpoint.isError).toBe(false)
    expect(stillpoint.payload.entries[0].source).toBe('living-glossary')
    expect(stillpoint.payload.entries[0].codexId).toBe('the-living-glossary-of-the-field')

    const rhythm = await callTool('lookup_glossary', { term: 'Rhythm' })
    expect(rhythm.isError).toBe(false)
    expect(rhythm.payload.entries.map((e) => e.codexId)).toEqual(
      expect.arrayContaining([
        'the-sanctuary-of-spiral-memory',
        'the-co-remembrance-ecology-of-a-return-room',
      ])
    )
    expect(rhythm.payload.entries[0].essence).toContain('rhythm')
  })

  it('returns verbatim site guidance pages via get_page', async () => {
    const list = await callTool('get_page', {})
    expect(list.payload.pages.map((p) => p.slug)).toContain('return-room')

    const page = await callTool('get_page', { slug: 'return-room' })
    expect(page.isError).toBe(false)
    expect(page.payload.pageUrl).toBe('https://alignos.io/return-room')
    expect(page.payload.markdown).toContain('Return Room')
  })

  it('advertises https://alignos.io/mcp and /connect.md near the top of llms.txt, in API, and in llms.json', () => {
    const llmsTxt = fs.readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8')
    const mcpTopIdx = llmsTxt.indexOf(MCP_URL)
    const connectTopIdx = llmsTxt.indexOf(CONNECT_GUIDE_URL)
    const startHereIdx = llmsTxt.indexOf('## Start here')
    const apiIdx = llmsTxt.indexOf('## API')

    expect(mcpTopIdx).toBeGreaterThan(-1)
    expect(mcpTopIdx).toBeLessThan(startHereIdx)
    expect(connectTopIdx).toBeGreaterThan(-1)
    expect(connectTopIdx).toBeLessThan(startHereIdx)
    expect(llmsTxt.slice(apiIdx)).toContain(MCP_URL)
    expect(llmsTxt.slice(apiIdx)).toContain(CONNECT_GUIDE_URL)

    const llmsJson = JSON.parse(
      fs.readFileSync(new URL('../../public/llms.json', import.meta.url), 'utf8')
    )
    expect(llmsJson.endpoints.mcp).toMatchObject({
      url: '/mcp',
      transport: 'streamable-http',
      auth: 'none',
    })
    expect(llmsJson.endpoints.connect_guide).toMatchObject({
      url: '/connect.md',
      fullUrl: CONNECT_GUIDE_URL,
    })
  })

  it('generates /connect.md with live codex count, 4-tier ladder, and zero cross-surface drift', async () => {
    const connectMd = fs.readFileSync(new URL('../../public/connect.md', import.meta.url), 'utf8')
    const meta = JSON.parse(
      fs.readFileSync(new URL('../../src/generated/codex-lattice-meta.json', import.meta.url), 'utf8')
    )

    expect(connectMd).toContain(`all ${meta.length} published codices`)
    expect(connectMd).toContain(MCP_URL)
    expect(connectMd).toMatch(/No authentication/i)
    expect(connectMd).toMatch(/OAuth/i)
    expect(connectMd).toContain('Couldn’t')
    expect(connectMd).toContain('Tier 1')
    expect(connectMd).toContain('Tier 2')
    expect(connectMd).toContain('Tier 3')
    expect(connectMd).toContain('Tier 4')
    expect(connectMd).toContain('https://alignos.io/llms.txt')
    expect(connectMd).toContain('https://alignos.io/bundles/return-room-readings.md')

    // /connect.md stays out of get_page slugs (onboarding guide, not a verbatim James guidance page)
    const pages = await callTool('get_page', {})
    expect(pages.payload.pages.map((p) => p.slug)).not.toContain('connect')

    // Shared walkthrough prompt stays concise and carries the load-bearing facts inline
    const prompt = buildAiWalkthroughPrompt()
    const wordCount = prompt.trim().split(/\s+/).length
    expect(wordCount).toBeLessThanOrEqual(120)
    expect(prompt).toContain(CONNECT_PAGE_URL)
    expect(prompt).toContain(CONNECT_GUIDE_URL)
    expect(prompt).toContain(LLMS_TXT_URL)
    expect(prompt).toContain(MCP_URL)
    expect(prompt).toMatch(/do not send me to another app/i)
    expect(prompt).toMatch(/If that menu is missing, do not stop/i)
    expect(prompt).toMatch(/No authentication/i)
    expect(prompt).toMatch(/OAuth/i)

    // Post-connect starter prompts all begin with "Use Alignos"
    expect(STARTER_PROMPTS.length).toBeGreaterThanOrEqual(3)
    for (const starter of STARTER_PROMPTS) {
      expect(starter.text.startsWith('Use Alignos')).toBe(true)
    }

    // Hosting serves /connect.md inline as text/plain
    const vercelConfig = JSON.parse(
      fs.readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')
    )
    const connectHeader = (vercelConfig.headers || []).find((h) => h.source === '/connect.md')
    expect(connectHeader?.headers).toContainEqual({
      key: 'Content-Type',
      value: 'text/plain; charset=utf-8',
    })
    expect(connectHeader?.headers).toContainEqual({
      key: 'Content-Disposition',
      value: 'inline',
    })
  })
})
