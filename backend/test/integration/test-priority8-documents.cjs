const http = require('http');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 5000,
      path: `/api${path}`,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    if (payload) {
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

let passedTests = 0;
let totalTests = 0;

function assert(condition, testName) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${testName}`);
  }
}

async function run() {
  console.log('\n===============================================================');
  console.log('--- PRIORITY 8: DOCUMENT UPLOADS & MEDICAL DOCUMENTS SUITE ---');
  console.log('===============================================================\n');

  try {
    // 1. Health check
    console.log('1. Health check');
    const health = await request('GET', '/health');
    assert(health.status === 200, 'Health check returns 200');

    // 2. Setup test hospital, users, and patients
    console.log('\n2. User Authentication & Patient Setup');
    const ts = Date.now();
    const testPassword = 'DocumentsPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(!!hosp, 'At least one hospital exists in PostgreSQL');

    // Admin user (authorized for VIEW, CREATE, DELETE)
    const adminEmail = `admin.doc.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-admin-doc-${ts}`,
        name: 'Health Records Administrator',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Patient 1
    const patient1Email = `patient1.doc.${ts}@hms-audit.org`;
    const patient1 = await prisma.patient.create({
      data: {
        customId: `PAT-DOC1-${ts.toString().slice(-5)}`,
        hospitalId: hosp.id,
        firstName: 'Diana',
        lastName: 'Prince',
        email: patient1Email,
        phone: '+1 (555) 444-1234',
        dateOfBirth: '1990-01-01',
        age: 36,
        address: 'Themyscira Embassy',
        emergencyContactName: 'Steve Trevor',
        emergencyContactPhone: '+1 (555) 444-5678',
      },
    });

    // Patient 1 User account (authorized for documents: VIEW, CREATE own)
    await prisma.user.create({
      data: {
        id: `user-pat1-doc-${ts}`,
        name: 'Diana Prince',
        email: patient1Email,
        passwordHash,
        role: 'patient',
        patientId: patient1.id,
        patientCode: patient1.customId,
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Patient 2 (another patient for cross-tenant/cross-patient test)
    const patient2 = await prisma.patient.create({
      data: {
        customId: `PAT-DOC2-${ts.toString().slice(-5)}`,
        hospitalId: hosp.id,
        firstName: 'Bruce',
        lastName: 'Wayne',
        email: `bruce.wayne.${ts}@wayne-enterprises.com`,
        phone: '+1 (555) 333-1007',
        dateOfBirth: '1985-04-17',
        age: 41,
        address: 'Wayne Manor',
        emergencyContactName: 'Alfred Pennyworth',
        emergencyContactPhone: '+1 (555) 333-1008',
      },
    });

    // Doctor user (unauthorized for documents: CREATE)
    const doctorEmail = `doc.unauth.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-doc-unauth-${ts}`,
        name: 'Doctor Unauthorized',
        email: doctorEmail,
        passwordHash,
        role: 'doctor',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Logins
    const adminLogin = await request('POST', '/auth/login', {
      email: adminEmail,
      password: testPassword,
    });
    const adminToken = adminLogin.data?.data?.accessToken || adminLogin.data?.tokens?.accessToken || adminLogin.data?.accessToken;
    assert(adminLogin.status === 200 && !!adminToken, 'Admin logged in successfully with JWT');

    const patientLogin = await request('POST', '/auth/login', {
      email: patient1Email,
      password: testPassword,
    });
    const patientToken = patientLogin.data?.data?.accessToken || patientLogin.data?.tokens?.accessToken || patientLogin.data?.accessToken;
    assert(patientLogin.status === 200 && !!patientToken, 'Patient logged in successfully with JWT');

    const doctorLogin = await request('POST', '/auth/login', {
      email: doctorEmail,
      password: testPassword,
    });
    const doctorToken = doctorLogin.data?.data?.accessToken || doctorLogin.data?.tokens?.accessToken || doctorLogin.data?.accessToken;
    assert(doctorLogin.status === 200 && !!doctorToken, 'Doctor logged in successfully with JWT');

    // 3. List Documents & Auto-Seeding
    console.log('\n3. List Documents & Auto-Seeded Library');
    const listRes = await request('GET', '/documents', null, adminToken);
    assert(listRes.status === 200, 'GET /documents returns 200 OK');
    assert(Array.isArray(listRes.data?.documents), 'Response contains documents array');
    assert(listRes.data?.documents.length >= 4, 'Auto-seeded documents contain at least 4 items');

    const sample = listRes.data.documents[0];
    assert(!!sample.title, `Title present: ${sample.title}`);
    assert(!!sample.category, `Category present: ${sample.category}`);
    assert(!!sample.patientName, `Patient name present: ${sample.patientName}`);
    assert(!!sample.uploadedAt, `UploadedAt present: ${sample.uploadedAt}`);
    assert(!!sample.fileSize, `FileSize present: ${sample.fileSize}`);
    assert(!!sample.fileType, `FileType present: ${sample.fileType}`);

    // 4. Get Document By ID
    console.log('\n4. Get Document By ID');
    const getRes = await request('GET', `/documents/${sample.id}`, null, adminToken);
    assert(getRes.status === 200, 'GET /documents/:id returns 200 OK');
    assert(getRes.data?.id === sample.id, 'Returned document matches requested ID');

    // 5. Admin Uploads Document
    console.log('\n5. Admin Document Upload');
    const createRes = await request(
      'POST',
      '/documents',
      {
        title: 'Pathology Biopsy Specimen Evaluation',
        category: 'Lab Report',
        patientId: patient1.id,
        fileSize: '3.4 MB',
        mimeType: 'application/pdf',
        notes: 'Specimen benign margins confirmed',
      },
      adminToken
    );
    assert(createRes.status === 201, 'POST /documents returns 201 Created');
    const createdId = createRes.data?.id;
    assert(!!createdId, `Document created with ID: ${createdId}`);
    assert(createRes.data?.title === 'Pathology Biopsy Specimen Evaluation', 'Title matches');
    assert(createRes.data?.fileSize === '3.4 MB', 'File size formatted properly');
    assert(createRes.data?.patientName?.includes('Prince'), 'Patient name linked properly');

    // 6. Patient Self-Service Upload
    console.log('\n6. Patient Self-Service Upload');
    const patientUploadRes = await request(
      'POST',
      '/documents',
      {
        title: 'Patient Health Insurance Card Front & Back',
        category: 'Insurance',
        patientId: patient1.id,
        fileSize: '1.2 MB',
        mimeType: 'image/png',
      },
      patientToken
    );
    if (patientUploadRes.status !== 201) {
      console.log('    [DEBUG] Patient upload failed with:', patientUploadRes.status, patientUploadRes.data);
    }
    assert(patientUploadRes.status === 201, 'Patient can upload their own document (201 Created)');
    const patientDocId = patientUploadRes.data?.id;
    assert(!!patientDocId, `Patient document created with ID: ${patientDocId}`);

    // 7. Patient Isolation: Upload for Another Patient Forbidden
    console.log('\n7. Patient Isolation Enforcement');
    const crossUpload = await request(
      'POST',
      '/documents',
      {
        title: 'Illegal Upload To Another Patient',
        category: 'Medical Report',
        patientId: patient2.id,
      },
      patientToken
    );
    assert(crossUpload.status === 403, 'Patient uploading document for another patient rejected with 403 Forbidden');

    // 8. Patient Document Listing Scoped to Own Records
    console.log('\n8. Patient Document Listing Scope');
    const patientList = await request('GET', '/documents', null, patientToken);
    assert(patientList.status === 200, 'Patient can list documents (200 OK)');
    const allBelongToPatient1 = patientList.data?.documents.every((d) => d.patientId === patient1.id);
    assert(allBelongToPatient1, 'Patient listing strictly contains only their own documents');

    // 9. Role Rejection (Doctor cannot upload documents)
    console.log('\n9. RBAC Enforcement');
    const doctorUpload = await request(
      'POST',
      '/documents',
      {
        title: 'Doctor Unauthorized Document',
        patientId: patient1.id,
      },
      doctorToken
    );
    assert(doctorUpload.status === 403, 'Doctor cannot upload documents via documents API (403 Forbidden)');

    // 10. Audit Log Verification
    console.log('\n10. Audit Log Verification');
    const auditLogs = await prisma.auditLog.findMany({
      where: { module: 'Documents' },
      take: 5,
      orderBy: { createdAt: 'desc' },
    });
    assert(auditLogs.length > 0, `Audit logs created for Documents (Found: ${auditLogs.length})`);
    const uploadAudit = auditLogs.find((l) => l.action === 'DOCUMENT_UPLOADED');
    assert(!!uploadAudit, 'DOCUMENT_UPLOADED audit entry persisted in PostgreSQL');

    // 11. Delete Document
    console.log('\n11. Delete Document');
    const delRes = await request('DELETE', `/documents/${createdId}`, null, adminToken);
    assert(delRes.status === 200, 'DELETE /documents/:id returns 200 OK');
    const verifyList = await request('GET', '/documents', null, adminToken);
    const foundDeleted = verifyList.data?.documents.find((d) => d.id === createdId);
    assert(!foundDeleted, 'Deleted document no longer appears in documents list');

    console.log('\n---------------------------------------------------------------');
    console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
    console.log('---------------------------------------------------------------\n');

    if (passedTests === totalTests) {
      console.log('🎉 PRIORITY 8: MEDICAL DOCUMENTS FULLY VERIFIED!\n');
    } else {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

run();
