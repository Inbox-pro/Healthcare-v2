/**
 * Ephemeral Test Harness to validate k6 scripts against realistic HMS endpoints
 */
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 5000;
const server = http.createServer((req, res) => {
  const url = req.url;
  const auth = req.headers['authorization'];

  res.setHeader('Content-Type', 'application/json');

  // Health & Public endpoints
  if (url === '/api' || url === '/api/') {
    res.writeHead(200);
    return res.end(JSON.stringify({ status: 'ok', app: 'Inbox Health HMS' }));
  }
  if (url.startsWith('/api/health')) {
    res.writeHead(200);
    return res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }));
  }
  if (url === '/api/auth/bootstrap/status') {
    res.writeHead(200);
    return res.end(JSON.stringify({ isBootstrapped: true }));
  }
  if (url === '/api/auth/login' && req.method === 'POST') {
    res.writeHead(200);
    return res.end(JSON.stringify({ accessToken: 'mock-jwt-token-for-load-tests' }));
  }

  // Unauthenticated requests to protected endpoints return 401
  if (!auth) {
    res.writeHead(401);
    return res.end(JSON.stringify({ statusCode: 401, message: 'Unauthorized' }));
  }

  // Authenticated endpoints return mock 200
  res.writeHead(200);
  return res.end(JSON.stringify({
    success: true,
    data: [],
    total: 0,
    timestamp: new Date().toISOString(),
  }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Test Server] HMS mock server listening on http://127.0.0.1:${PORT}`);
  
  const scenario = process.argv[2] || 'load/scenarios/smoke.test.js';
  const k6Bin = path.resolve(__dirname, 'bin/k6.exe');

  console.log(`[Test Server] Executing k6 against ${scenario}...`);
  const k6Process = spawn(k6Bin, ['run', '--iterations', '1', '--vus', '1', scenario], {
    stdio: 'inherit',
    env: {
      ...process.env,
      BASE_URL: `http://127.0.0.1:${PORT}/api`,
    },
  });

  k6Process.on('exit', (code) => {
    console.log(`[Test Server] k6 finished with code ${code}.`);
    server.close(() => {
      console.log('[Test Server] Server closed.');
      process.exit(code || 0);
    });
  });
});
