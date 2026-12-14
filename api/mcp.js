/**
 * Public, unauthenticated, stateless Streamable HTTP MCP endpoint for Alignos.
 *
 * Mounted at /api/mcp and rewritten from /mcp via vercel.json.
 * No sessions, no user auth, no persistent query/user logging.
 */

import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createAlignosMcpServer } from './_mcp-server.js';
import { MCP_METHOD_NOT_ALLOWED_MESSAGE } from '../client/src/lib/connect-copy.js';

const MAX_BODY_BYTES = 64 * 1024;

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;

function httpError(statusCode, rpcCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.rpcCode = rpcCode;
  return err;
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id'
  );
}

function sendJsonError(res, statusCode, code, message) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code, message },
      id: null,
    })
  );
}

function normalizeAcceptHeader(req) {
  const accept = String(req.headers?.accept || '').toLowerCase();
  if (!accept || accept.includes('*/*') || accept.includes('application/json')) {
    if (!accept.includes('application/json') || !accept.includes('text/event-stream')) {
      req.headers.accept = 'application/json, text/event-stream';
    }
  }
}

async function readBodyWithinLimit(req) {
  // Vercel Node runtime may pre-parse JSON into req.body
  if (req.body !== undefined) {
    const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, 'utf-8') > MAX_BODY_BYTES) {
      throw httpError(413, INVALID_REQUEST, 'Payload too large');
    }
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        throw httpError(400, PARSE_ERROR, 'Invalid JSON payload');
      }
    }
    return req.body;
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      throw httpError(413, INVALID_REQUEST, 'Payload too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) {
    throw httpError(400, INVALID_REQUEST, 'Empty request body');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw httpError(400, PARSE_ERROR, 'Invalid JSON payload');
  }
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    const accept = String(req.headers?.accept || '').toLowerCase();
    // Only real browser navigations get the friendly redirect. AI fetch tools often send
    // `Accept: text/html` too, but not Sec-Fetch-* / Upgrade-Insecure-Requests, and they need the
    // machine-readable 405 that points at /connect.md rather than the client-rendered page.
    const isBrowserNavigation =
      req.headers?.['sec-fetch-mode'] === 'navigate' ||
      req.headers?.['sec-fetch-dest'] === 'document' ||
      req.headers?.['upgrade-insecure-requests'] === '1';
    const wantsHtml =
      accept.includes('text/html') &&
      !accept.includes('text/event-stream') &&
      !accept.includes('application/json');
    res.setHeader('Vary', 'Accept, Sec-Fetch-Mode, Sec-Fetch-Dest, Upgrade-Insecure-Requests');
    if (wantsHtml && isBrowserNavigation) {
      res.statusCode = 302;
      res.setHeader('Location', '/connect');
      res.end();
      return;
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJsonError(res, 405, -32000, MCP_METHOD_NOT_ALLOWED_MESSAGE);
    return;
  }

  let parsedBody;
  try {
    parsedBody = await readBodyWithinLimit(req);
  } catch (err) {
    const status = err.statusCode || 400;
    sendJsonError(res, status, err.rpcCode || PARSE_ERROR, err.message);
    return;
  }

  normalizeAcceptHeader(req);

  let server;
  let transport;
  try {
    // Loading the corpus can throw (missing/corrupt generated artifacts), so keep it inside
    // the try: callers always get a JSON-RPC error, never a bare platform 500.
    server = createAlignosMcpServer();
    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, parsedBody);
  } catch (err) {
    // Log server-side only; never echo err.message (it can contain filesystem paths).
    console.error('[mcp] request failed:', err);
    if (!res.headersSent) {
      sendJsonError(res, 500, -32603, 'Internal MCP server error');
    }
  } finally {
    await transport?.close().catch(() => {});
    await server?.close().catch(() => {});
  }
}
