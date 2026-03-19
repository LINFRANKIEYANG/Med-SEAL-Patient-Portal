#!/usr/bin/env node
/**
 * Simple CORS proxy for the Med-SEAL Agent API.
 * Forwards requests from the web app to the Agent API, adding CORS headers.
 * Usage: node cors-proxy.js
 */
const http = require('http');
const https = require('https');

const PORT = 9090;
const AGENT_API = 'https://medseal-agent.ngrok-free.dev';

const server = http.createServer((req, res) => {
  // CORS headers for all responses
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning, Accept');
  res.setHeader('Access-Control-Max-Age', '86400');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Forward request to Agent API
  const targetUrl = new URL(req.url, AGENT_API);
  const options = {
    hostname: targetUrl.hostname,
    port: 443,
    path: targetUrl.pathname + targetUrl.search,
    method: req.method,
    headers: {
      ...req.headers,
      host: targetUrl.hostname,
      'ngrok-skip-browser-warning': 'true',
    },
  };
  delete options.headers['origin'];
  delete options.headers['referer'];

  const proxyReq = https.request(options, (proxyRes) => {
    // Copy response headers
    const headers = { ...proxyRes.headers };
    headers['access-control-allow-origin'] = '*';
    delete headers['content-security-policy'];

    // For SSE, set correct content type and disable buffering
    if (req.url.includes('/stream')) {
      headers['content-type'] = 'text/event-stream';
      headers['cache-control'] = 'no-cache';
      headers['connection'] = 'keep-alive';
    }

    res.writeHead(proxyRes.statusCode, headers);

    // Stream response data through
    proxyRes.on('data', (chunk) => {
      res.write(chunk);
      // Flush for SSE
      if (typeof res.flush === 'function') res.flush();
    });
    proxyRes.on('end', () => res.end());
  });

  proxyReq.on('error', (err) => {
    console.error('[Proxy Error]', err.message);
    res.writeHead(502, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ error: 'Proxy error', message: err.message }));
  });

  // Forward request body
  req.pipe(proxyReq);
});

server.listen(PORT, () => {
  console.log(`[CORS Proxy] Listening on http://localhost:${PORT}`);
  console.log(`[CORS Proxy] Forwarding to ${AGENT_API}`);
});
