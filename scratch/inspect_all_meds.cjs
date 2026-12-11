const http = require('http');

function request(options, bodyData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: data ? JSON.parse(data) : {} });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (bodyData) req.write(typeof bodyData === 'string' ? bodyData : JSON.stringify(bodyData));
    req.end();
  });
}

async function inspectAll() {
  const login = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
    JSON.stringify({ email: 'superadmin@hms-isolated.test', password: 'SuperAdminPass!2026' })
  );

  const token = login.body.data.accessToken;
  const headers = { Authorization: 'Bearer ' + token };

  // Fetch all medicines
  const medRes = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/pharmacy/medicines?limit=500', method: 'GET', headers }
  );

  const allMeds = medRes.body.data || medRes.body || [];
  console.log('Total medicines in database:', allMeds.length);

  // Group by hospitalId
  const byHosp = {};
  for (const m of allMeds) {
    const hid = m.hospitalId || 'NO_HOSPITAL';
    if (!byHosp[hid]) byHosp[hid] = [];
    byHosp[hid].push(m);
  }

  console.log('Medicines distribution across hospitals:');
  for (const [hid, meds] of Object.entries(byHosp)) {
    console.log(`Hospital [${hid}]: ${meds.length} medicines. Sample names:`, meds.slice(0, 3).map(m => m.name));
  }

  // Check hospital f19356da-7e3b-47da-b97b-6f5615ea9f78
  const hospPrescId = 'f19356da-7e3b-47da-b97b-6f5615ea9f78';
  console.log(`\nMedicines in Prescription's Hospital [${hospPrescId}]:`);
  const hospMeds = byHosp[hospPrescId] || [];
  console.log(`Count: ${hospMeds.length}`);
  for (const hm of hospMeds) {
    console.log(` - ID: ${hm.id}, Name: ${hm.name}, Stock: ${hm.currentStock}, Category: ${hm.category}`);
  }
}

inspectAll().catch(console.error);

