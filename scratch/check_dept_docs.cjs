const http = require('http');

function request(options, bodyData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data ? JSON.parse(data) : {} }));
    });
    req.on('error', reject);
    if (bodyData) req.write(bodyData);
    req.end();
  });
}

async function check() {
  const login = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/auth/login', method: 'POST', headers: {'Content-Type': 'application/json'} },
    JSON.stringify({ email: 'superadmin@hms-isolated.test', password: 'SuperAdminPass!2026' })
  );
  const token = login.body.data.accessToken;
  const deptsRes = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/departments', method: 'GET', headers: { Authorization: 'Bearer ' + token } }
  );
  const docsRes = await request(
    { hostname: '127.0.0.1', port: 5998, path: '/api/doctors?limit=100', method: 'GET', headers: { Authorization: 'Bearer ' + token } }
  );

  const depts = deptsRes.body;
  const docs = docsRes.body.doctors || [];

  console.log('Total depts:', depts.length);
  console.log('Total docs fetched:', docs.length);

  for (const d of depts.slice(0, 10)) {
    const deptId = d.id || d._id;
    const headDoc = docs.find(doc =>
      (d.headDoctorId && (doc.id === d.headDoctorId || doc._id === d.headDoctorId)) ||
      (d.headOfDepartment && doc.name && doc.name.toLowerCase().trim() === d.headOfDepartment.toLowerCase().trim())
    );
    const assigned = docs.filter(doc =>
      (doc.departmentId && (doc.departmentId === deptId || doc.departmentId === d.id)) ||
      (doc.department && (doc.department.toLowerCase() === d.name.toLowerCase() || doc.department.toLowerCase() === (d.code || '').toLowerCase() || d.name.toLowerCase().startsWith(doc.department.toLowerCase())))
    );
    console.log(
      'Dept: ' + d.name + ' (' + (d.code || 'NO_CODE') + ') | Head: ' + (d.headOfDepartment || 'NONE') +
      ' -> Found doc? ' + Boolean(headDoc) + ' | Assigned docs: ' + assigned.length
    );
  }

  // Check if any doctor has avatar
  const docsWithAvatar = docs.filter(doc => Boolean(doc.avatar || doc.avatarUrl || doc.profileImage));
  console.log('Docs with avatar in database:', docsWithAvatar.length);
  if (docsWithAvatar.length > 0) {
    console.log('Sample doctor with avatar:', docsWithAvatar[0].name, docsWithAvatar[0].avatar || docsWithAvatar[0].avatarUrl);
  }
}

check().catch(console.error);

