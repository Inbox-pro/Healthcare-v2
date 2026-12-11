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

async function inspect() {
  const login = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
    JSON.stringify({ email: 'superadmin@hms-isolated.test', password: 'SuperAdminPass!2026' })
  );

  const token = login.body.data.accessToken;
  const user = login.body.data.user;
  console.log('Logged in as:', user.email, 'hospitalId:', user.hospitalId);

  const headers = { Authorization: 'Bearer ' + token };

  // 1. Fetch prescriptions
  const prescRes = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/prescriptions?limit=50', method: 'GET', headers }
  );

  const prescs = prescRes.body.data || prescRes.body || [];
  console.log('Total prescriptions found:', prescs.length);

  const aspirinPrescriptions = prescs.filter(p => {
    const items = p.items || [];
    return items.some(item => (item.medicineName || '').includes('Aspirin') || (item.name || '').includes('Aspirin'));
  });

  console.log('Aspirin prescriptions count:', aspirinPrescriptions.length);
  for (const p of aspirinPrescriptions) {
    console.log('\n--- Prescription ---');
    console.log('ID:', p.id, 'customId:', p.customId);
    console.log('Status:', p.status, 'isDispensed:', p.isDispensed);
    console.log('Hospital ID:', p.hospitalId);
    console.log('Patient:', p.patientName, 'Doctor:', p.doctorName);
    console.log('Items:', JSON.stringify(p.items, null, 2));
  }

  // 2. Fetch medicines with Aspirin in pharmacy
  const medRes = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/pharmacy/medicines?limit=100&search=Aspirin', method: 'GET', headers }
  );

  const meds = medRes.body.data || medRes.body || [];
  console.log('\nTotal Aspirin medicines found in pharmacy:', meds.length);
  for (const m of meds) {
    console.log('\n--- Medicine ---');
    console.log('ID:', m.id, 'customId:', m.customId);
    console.log('Name:', m.name);
    console.log('Hospital ID:', m.hospitalId);
    console.log('Stock / Quantity:', m.currentStock ?? m.quantity ?? m.stock);
    console.log('Batch Number:', m.batchNumber);
    console.log('Expiry:', m.expiryDate);
  }
}

inspect().catch(console.error);

