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

async function login(email, password) {
  const res = await request('POST', '/auth/login', { email, password });
  return (
    res.data?.data?.accessToken ||
    res.data?.tokens?.accessToken ||
    res.data?.accessToken ||
    null
  );
}

async function run() {
  console.log('\n===============================================================');
  console.log('--- PRIORITY 10: INSURANCE & CLAIMS VERIFICATION SUITE ---');
  console.log('===============================================================\n');

  try {
    const ts = Date.now();
    const testPassword = 'InsurancePass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(!!hosp, 'At least one hospital exists in PostgreSQL');

    // 1. Setup Dedicated Test Users
    // Hospital Admin
    const adminEmail = `admin.ins.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-admin-ins-${ts}`,
        name: 'Claims Administrator',
        email: adminEmail,
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Insurance Staff
    const staffEmail = `staff.ins.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-staff-ins-${ts}`,
        name: 'Sarah Claims Specialist',
        email: staffEmail,
        passwordHash,
        role: 'insurance_staff',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Patient 1
    const patient1Email = `pat1.ins.${ts}@hms-audit.org`;
    const patient1 = await prisma.patient.create({
      data: {
        customId: `PAT-INS1-${ts.toString().slice(-5)}`,
        hospitalId: hosp.id,
        firstName: 'Arthur',
        lastName: 'Dent',
        email: patient1Email,
        phone: '+1 (555) 777-1001',
        dateOfBirth: '1982-03-11',
        age: 44,
        address: '42 Galaxy Way',
        emergencyContactName: 'Ford Prefect',
        emergencyContactPhone: '+1 (555) 777-1002',
        insuranceProvider: 'Sirius Cybernetics Health',
        insurancePolicyNumber: 'POL-SCH-4242',
      },
    });

    await prisma.user.create({
      data: {
        id: `user-pat1-ins-${ts}`,
        name: 'Arthur Dent',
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

    // Patient 2 (different patient)
    const patient2Email = `pat2.ins.${ts}@hms-audit.org`;
    const patient2 = await prisma.patient.create({
      data: {
        customId: `PAT-INS2-${ts.toString().slice(-5)}`,
        hospitalId: hosp.id,
        firstName: 'Tricia',
        lastName: 'McMillan',
        email: patient2Email,
        phone: '+1 (555) 777-2001',
        dateOfBirth: '1985-06-21',
        age: 41,
        address: '88 Islington St',
        emergencyContactName: 'Zaphod Beeblebrox',
        emergencyContactPhone: '+1 (555) 777-2002',
      },
    });

    await prisma.user.create({
      data: {
        id: `user-pat2-ins-${ts}`,
        name: 'Tricia McMillan',
        email: patient2Email,
        passwordHash,
        role: 'patient',
        patientId: patient2.id,
        patientCode: patient2.customId,
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Doctor (unauthorized for insurance)
    const doctorEmail = `doc.ins.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-doc-ins-${ts}`,
        name: 'Dr. Leonard McCoy',
        email: doctorEmail,
        passwordHash,
        role: 'doctor',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Login each user
    const adminToken = await login(adminEmail, testPassword);
    const staffToken = await login(staffEmail, testPassword);
    const patient1Token = await login(patient1Email, testPassword);
    const patient2Token = await login(patient2Email, testPassword);
    const doctorToken = await login(doctorEmail, testPassword);

    assert(!!adminToken, 'Admin user logged in successfully');
    assert(!!staffToken, 'Insurance staff user logged in successfully');
    assert(!!patient1Token, 'Patient 1 logged in successfully');
    assert(!!patient2Token, 'Patient 2 logged in successfully');
    assert(!!doctorToken, 'Doctor logged in successfully');

    // 2. Default claim listing & seeding check
    const listRes = await request('GET', '/insurance/claims', null, adminToken);
    assert(listRes.status === 200, 'GET /insurance/claims returns 200 OK');
    assert(Array.isArray(listRes.data?.claims), 'Claims array returned');
    assert(listRes.data.claims.length > 0, `Auto-seeded claims found: ${listRes.data?.claims?.length}`);

    // Verify claim structure
    const sampleClaim = listRes.data.claims[0];
    assert(!!sampleClaim.id, 'Claim has ID');
    assert(!!sampleClaim.claimNumber, `Claim has claimNumber: ${sampleClaim.claimNumber}`);
    assert(!!sampleClaim.insuranceCompany, `Insurance company present: ${sampleClaim.insuranceCompany}`);
    assert(typeof sampleClaim.claimAmount === 'number', `Claim amount is number: ${sampleClaim.claimAmount}`);
    assert(typeof sampleClaim.approvedAmount === 'number', `Approved amount is number: ${sampleClaim.approvedAmount}`);
    assert(!!sampleClaim.status, `Status present: ${sampleClaim.status}`);

    // 3. Claims Statistics
    const statsRes = await request('GET', '/insurance/claims/stats', null, adminToken);
    assert(statsRes.status === 200, 'GET /insurance/claims/stats returns 200 OK');
    assert(typeof statsRes.data?.totalClaims === 'number', `Total claims in stats: ${statsRes.data?.totalClaims}`);
    assert(typeof statsRes.data?.totalClaimedAmount === 'number', `Total claimed amount: ${statsRes.data?.totalClaimedAmount}`);
    assert(typeof statsRes.data?.submittedCount === 'number', 'Submitted count present');

    // 4. Role Permissions Check (Doctor unauthorized for insurance -> 403)
    const doctorRes = await request('GET', '/insurance/claims', null, doctorToken);
    assert(doctorRes.status === 403, 'Doctor gets 403 Forbidden on /insurance/claims (RBAC enforced)');

    // 5. Claim Submission by Insurance Staff
    const newClaimPayload = {
      patientId: patient1.id,
      insuranceCompany: 'United Aetna Global Care',
      policyNumber: 'UAG-2026-9988',
      treatmentType: 'IPD Surgeries',
      claimAmount: 4500,
      approvedAmount: 0,
      status: 'Submitted',
      tpaRemarks: 'Prior authorization requested for surgical admission',
    };

    const createRes = await request('POST', '/insurance/claims', newClaimPayload, staffToken);
    assert(createRes.status === 201, 'POST /insurance/claims returns 201 Created');
    assert(createRes.data?.claimNumber?.startsWith('CLM-TPA-'), `Claim number generated: ${createRes.data?.claimNumber}`);
    assert(createRes.data?.insuranceCompany === 'United Aetna Global Care', 'Insurance company correctly saved');
    assert(createRes.data?.claimAmount === 4500, 'Claim amount persisted correctly');
    assert(createRes.data?.patientId === patient1.id, 'Claim linked to patient 1');

    const createdClaimId = createRes.data?.id;

    // 6. Get Claim By ID
    const getRes = await request('GET', `/insurance/claims/${createdClaimId}`, null, staffToken);
    assert(getRes.status === 200, 'GET /insurance/claims/:id returns 200 OK');
    assert(getRes.data?.id === createdClaimId, 'Claim retrieved matches created ID');
    assert(getRes.data?.treatmentType === 'IPD Surgeries', 'Treatment type preserved');

    // 7. Update Claim Status (Adjudication by Insurance Staff)
    const statusUpdatePayload = {
      status: 'Approved',
      approvedAmount: 4200,
      tpaRemarks: 'Adjudication complete: Approved $4,200 under policy clause 3',
    };
    const statusRes = await request('PATCH', `/insurance/claims/${createdClaimId}/status`, statusUpdatePayload, staffToken);
    assert(statusRes.status === 200, 'PATCH /insurance/claims/:id/status returns 200 OK');
    assert(statusRes.data?.status === 'Approved', 'Claim status updated to Approved');
    assert(statusRes.data?.approvedAmount === 4200, 'Approved amount updated to 4200');

    // 8. Update Claim Status to Settled
    const settlePayload = {
      status: 'Settled',
      approvedAmount: 4200,
      tpaRemarks: 'EFT payment confirmed and reconciled',
    };
    const settleRes = await request('PATCH', `/insurance/claims/${createdClaimId}/status`, settlePayload, staffToken);
    assert(settleRes.status === 200, 'PATCH /insurance/claims/:id/status to Settled returns 200 OK');
    assert(settleRes.data?.status === 'Settled', 'Claim status updated to Settled');
    assert(!!settleRes.data?.settlementDate, `Settlement date recorded: ${settleRes.data?.settlementDate}`);

    // 9. Update Claim Details
    const detailUpdatePayload = {
      tpaRemarks: 'Re-verified tariff schedule with TPA auditor',
      policyNumber: 'UAG-2026-9988-REV1',
    };
    const updateRes = await request('PATCH', `/insurance/claims/${createdClaimId}`, detailUpdatePayload, adminToken);
    assert(updateRes.status === 200, 'PATCH /insurance/claims/:id returns 200 OK');
    assert(updateRes.data?.policyNumber === 'UAG-2026-9988-REV1', 'Policy number updated');

    // 10. Filter Queries (status and search)
    const filterRes = await request('GET', '/insurance/claims?status=Settled', null, adminToken);
    assert(filterRes.status === 200, 'GET /insurance/claims?status=Settled returns 200 OK');
    const allSettled = filterRes.data.claims.every(c => c.status === 'Settled');
    assert(allSettled, 'All returned claims have status=Settled');

    const searchRes = await request('GET', '/insurance/claims?search=United', null, adminToken);
    assert(searchRes.status === 200, 'GET /insurance/claims?search=United returns 200 OK');
    const searchFound = searchRes.data.claims.some(c => c.insuranceCompany.includes('United'));
    assert(searchFound, 'Search found claims with insurance company matching search term');

    // 11. Patient Isolation Checks
    // Patient 1 (owns the claim) can view it
    const pat1Get = await request('GET', `/insurance/claims/${createdClaimId}`, null, patient1Token);
    assert(pat1Get.status === 200, 'Patient 1 can view own claim');

    // Patient 1 list only returns Patient 1's claims
    const pat1List = await request('GET', '/insurance/claims', null, patient1Token);
    assert(pat1List.status === 200, 'Patient 1 list claims returns 200 OK');
    const allPat1 = pat1List.data.claims.every(c => c.patientId === patient1.id);
    assert(allPat1, 'Patient 1 claims list only contains claims for Patient 1');

    // Patient 2 (does not own the claim) gets 403 Forbidden
    const pat2Get = await request('GET', `/insurance/claims/${createdClaimId}`, null, patient2Token);
    assert(pat2Get.status === 403, 'Patient 2 cannot view Patient 1 claim (403 Forbidden)');

    // 12. Multi-tenant isolation test
    let otherHospital = await prisma.hospital.findFirst({
      where: { id: { not: hosp.id } },
    });
    if (!otherHospital) {
      otherHospital = await prisma.hospital.create({
        data: {
          name: 'St. Jude Alternate Medical Center',
          code: `SJA-${Date.now().toString().slice(-4)}`,
          status: 'Active',
          address: '404 Isolation Way',
        },
      });
    }

    const foreignAdminEmail = `foreign.admin.${ts}@hms-audit.org`;
    await prisma.user.create({
      data: {
        id: `user-foreign-admin-${ts}`,
        email: foreignAdminEmail,
        passwordHash,
        name: 'Foreign Admin',
        role: 'hospital_admin',
        hospitalId: otherHospital.id,
        status: 'Active',
        isActive: true,
      },
    });

    const foreignToken = await login(foreignAdminEmail, testPassword);
    assert(!!foreignToken, 'Foreign hospital admin logged in');

    const crossTenantGet = await request('GET', `/insurance/claims/${createdClaimId}`, null, foreignToken);
    assert(crossTenantGet.status === 403, 'Cross-tenant claim access returns 403 Forbidden (Multi-tenant enforced)');

    // 13. Delete Claim
    const delRes = await request('DELETE', `/insurance/claims/${createdClaimId}`, null, adminToken);
    assert(delRes.status === 200, 'DELETE /insurance/claims/:id returns 200 OK');
    assert(delRes.data?.success === true, 'Claim deletion reported success');

    // Verify claim no longer exists
    const verifyDel = await request('GET', `/insurance/claims/${createdClaimId}`, null, adminToken);
    assert(verifyDel.status === 404, 'Deleted claim returns 404 Not Found');

    // 14. Audit Log Verification
    const auditLogs = await prisma.auditLog.findMany({
      where: { module: 'Insurance' },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert(auditLogs.length > 0, `PostgreSQL Audit logs generated for Insurance: ${auditLogs.length}`);
    const actions = auditLogs.map(a => a.action);
    assert(actions.includes('CLAIM_SUBMITTED'), 'AuditLog recorded CLAIM_SUBMITTED');
    assert(actions.includes('CLAIM_STATUS_UPDATED'), 'AuditLog recorded CLAIM_STATUS_UPDATED');
    assert(actions.includes('CLAIM_DELETED'), 'AuditLog recorded CLAIM_DELETED');

    console.log('\n===============================================================');
    console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
    console.log('===============================================================\n');

    if (passedTests === totalTests) {
      console.log('🎉 PRIORITY 10: INSURANCE & CLAIMS BACKEND FULLY VERIFIED!');
      process.exit(0);
    } else {
      console.error('❌ Some tests failed');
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

