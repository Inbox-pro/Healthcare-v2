/**
 * Verification probe for emergency cases endpoint
 */
const http = require('http');

function request(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function verifyEmergencyCasesEndpoint() {
  console.log('Querying emergency health check...');
  const healthRes = await request({
    hostname: '127.0.0.1',
    port: 5998,
    path: '/api/health',
    method: 'GET',
  });
  console.log('Health status:', healthRes.status);
}

verifyEmergencyCasesEndpoint().catch(console.error);

