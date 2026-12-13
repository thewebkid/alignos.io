/**
 * Clean JSON 404 handler for /.well-known/* probes so unauthenticated MCP hosts
 * checking OAuth discovery metadata never receive the SPA index.html (200 OK).
 */

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Not found' }));
}
