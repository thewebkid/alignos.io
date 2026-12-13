import http from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Simulate missing/corrupt generated artifacts: loading the corpus throws, with a path in the message.
vi.mock('../../../api/_mcp-server.js', () => ({
  createAlignosMcpServer: () => {
    throw new Error("ENOENT: no such file or directory, open '/var/task/client/src/generated/codex-lattice.json'")
  },
}))

const { default: mcpHandler } = await import('../../../api/mcp.js')

let server
let baseUrl

beforeAll(async () => {
  server = http.createServer((req, res) => mcpHandler(req, res))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

describe('MCP endpoint when the corpus fails to load', () => {
  it('answers with a JSON-RPC internal error and does not leak internal paths', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    })
    const text = await res.text()

    expect(res.status).toBe(500)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = JSON.parse(text)
    expect(body.jsonrpc).toBe('2.0')
    expect(body.error.code).toBe(-32603)
    expect(text).not.toContain('/var/task')
    expect(text).not.toContain('ENOENT')
    // The real cause is logged server-side
    expect(errorLog).toHaveBeenCalled()
    errorLog.mockRestore()
  })
})
