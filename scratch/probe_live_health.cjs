const http = require('http');

function get(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:5000${path}`, (res) => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, data: raw });
        }
      });
    }).on('error', reject);
  });
}

async function main() {
  console.log('--- Probing Live Health Endpoints ---');
  
  const health = await get('/api/health');
  console.log(`GET /api/health -> HTTP ${health.status}`);
  console.log('Payload:', JSON.stringify(health.data, null, 2));

  const live = await get('/api/health/live');
  console.log(`\nGET /api/health/live -> HTTP ${live.status}`);
  console.log('Payload:', JSON.stringify(live.data, null, 2));

  const ready = await get('/api/health/ready');
  console.log(`\nGET /api/health/ready -> HTTP ${ready.status}`);
  console.log('Payload:', JSON.stringify(ready.data, null, 2));

  if (
    health.status === 200 &&
    health.data.status === 'ok' &&
    health.data.databases.postgres === 'connected' &&
    health.data.databases.mongodb === 'connected' &&
    live.status === 200 &&
    ready.status === 200
  ) {
    console.log('\n🎉 ALL LIVE HEALTH ENDPOINTS VERIFIED 100% OPERATIONAL!');
    process.exit(0);
  } else {
    console.error('\n❌ Live health endpoint verification failed!');
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

