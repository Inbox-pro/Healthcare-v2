const http = require('http');
const path = require('path');
const bcrypt = require(path.resolve(__dirname, '../backend/node_modules/bcrypt'));
const { PrismaClient } = require(path.resolve(__dirname, '../backend/node_modules/@prisma/client'));
const prisma = new PrismaClient();

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(`http://localhost:5000${path}`);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const data = body ? JSON.stringify(body) : null;
    if (data) headers['Content-Length'] = Buffer.byteLength(data);

    const req = http.request(
      url,
      { method, headers },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(raw);
          } catch (e) {
            parsed = raw;
          }
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function login(email, password) {
  const res = await request('POST', '/api/auth/login', { email, password });
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`Login failed for ${email} with status ${res.status}: ${JSON.stringify(res.data)}`);
  }
  return res.data.access_token || res.data.token || res.data.accessToken || res.data.tokens?.accessToken || res.data.data?.accessToken;
}

async function runLiveVerification() {
  console.log('================================================================');
  console.log('=== PHASE 13: LIVE API, DATABASE & RBAC INDEPENDENT VERIFIER ===');
  console.log('================================================================\n');
  const results = [];
  const cleanupUserIds = [];

  function record(desc, passed, details = '') {
    results.push({ desc, passed, details });
    console.log(`${passed ? '✅ PASS' : '❌ FAIL'}: ${desc} ${details ? '(' + details + ')' : ''}`);
  }

  try {
    // 1. Health check
    const health = await request('GET', '/api/health');
    record('Backend health endpoint returns 200 OK and database connected', health.status === 200 && health.data?.database === 'connected');

    // 2. Direct PostgreSQL connection
    const pgCheck = await prisma.$queryRaw`SELECT 1 as connected`;
    record('PostgreSQL 18 direct connectivity via Prisma 6 established', pgCheck && pgCheck[0].connected === 1);

    // 3. Hospital Tenancy Setup
    const hosp = await prisma.hospital.findFirst({ where: { status: 'Active' } });
    record('Active Hospital tenant found in PostgreSQL', !!hosp, hosp ? hosp.code : 'None');

    // 4. Create isolated synthetic test users
    const ts = Date.now();
    const testPass = 'AuditTestPass2026!';
    const testHash = await bcrypt.hash(testPass, 10);

    const rolesToTest = [
      { role: 'hospital_admin', email: `test.admin.${ts}@audit.org`, name: 'Audit Admin' },
      { role: 'doctor', email: `test.doc.${ts}@audit.org`, name: 'Audit Doctor' },
      { role: 'nurse', email: `test.nurse.${ts}@audit.org`, name: 'Audit Nurse' },
      { role: 'accountant', email: `test.acc.${ts}@audit.org`, name: 'Audit Accountant' },
      { role: 'patient', email: `test.pat.${ts}@audit.org`, name: 'Audit Patient' },
    ];

    const tokens = {};
    for (const r of rolesToTest) {
      const u = await prisma.user.create({
        data: {
          email: r.email,
          passwordHash: testHash,
          role: r.role,
          hospitalId: hosp.id,
          name: r.name,
          status: 'Active',
          isActive: true,
        },
      });
      cleanupUserIds.push(u.id);
      const token = await login(r.email, testPass);
      tokens[r.role] = token;
      record(`Synthetic ${r.role} authenticated and obtained valid JWT`, !!token && token.length > 20);
    }

    // 5. Unauthenticated rejection (401)
    const unauth = await request('GET', '/api/patients');
    record('Unauthenticated request to protected endpoint rejected with 401 Unauthorized', unauth.status === 401);

    // 6. Invalid Input ValidationPipe rejection (400)
    const badInput = await request('POST', '/api/auth/login', { email: 'not-an-email' });
    record('ValidationPipe rejects malformed payload with 400 Bad Request', badInput.status === 400);

    // 7. Role-Based Access Control:
    // a) Accountant can access /billing/invoices (200)
    const accBilling = await request('GET', '/api/billing/invoices', null, tokens['accountant']);
    record('Accountant role permitted to access /api/billing/invoices (200 OK)', accBilling.status === 200);

    // b) Doctor CANNOT access /billing/invoices (403 Forbidden)
    const docBilling = await request('GET', '/api/billing/invoices', null, tokens['doctor']);
    record('Doctor role strictly blocked from /api/billing/invoices (403 Forbidden)', docBilling.status === 403);

    // c) Nurse CANNOT schedule surgeries on /operation-theatre (403 Forbidden)
    const nurseOT = await request('POST', '/api/operation-theatre', { theatreRoom: 'OT-1' }, tokens['nurse']);
    record('Nurse role strictly blocked from scheduling surgeries (403 Forbidden)', nurseOT.status === 403);

    // d) Patient CANNOT access users directory (403 Forbidden)
    const patUsers = await request('GET', '/api/users', null, tokens['patient']);
    record('Patient role blocked from staff/users directory (403 Forbidden)', patUsers.status === 403);

    // 8. Representative CREATE & Database Persistence Verification
    let patient = await prisma.patient.findFirst({ where: { hospitalId: hosp.id } });
    if (!patient) {
      patient = await prisma.patient.create({
        data: {
          firstName: 'Audit',
          lastName: 'SyntheticPatient',
          dateOfBirth: '1990-01-01',
          gender: 'Male',
          bloodGroup: 'O_POSITIVE',
          phone: `+1-555-${ts.toString().slice(-4)}`,
          address: '100 Audit Trail Blvd',
          hospitalId: hosp.id,
          status: 'Active',
          isActive: true,
        },
      });
      cleanupUserIds.push(`patient:${patient.id}`);
    }

    const invPayload = {
      patientId: patient.id,
      dueDate: '2026-11-15',
      paymentMethod: 'Cash',
      items: [
        { description: 'Synthetic Audit Consultation', category: 'General', quantity: 1, unitPrice: 120 },
        { description: 'Synthetic Lab Baseline', category: 'Laboratory', quantity: 1, unitPrice: 80 },
      ],
      discountAmount: 10,
      taxAmount: 15,
    };

    const invCreateRes = await request('POST', '/api/billing/invoices', invPayload, tokens['accountant']);
    record('Accountant creates invoice with 201 Created', invCreateRes.status === 201);
    const createdInv = invCreateRes.data;

    if (createdInv && createdInv.id) {
      // Direct PostgreSQL query via Prisma
      const dbInv = await prisma.invoice.findUnique({
        where: { id: createdInv.id },
        include: { items: true },
      });
      record(
        'Invoice and 2 line items verified in PostgreSQL invoices and invoice_items tables',
        !!dbInv && dbInv.totalAmount === 200 && dbInv.netAmount === 205 && dbInv.items.length === 2,
        `Subtotal: $${dbInv?.totalAmount}, Net Total: $${dbInv?.netAmount}, Line items count: ${dbInv?.items?.length}`
      );

      // 9. Test Invalid State Transition: Overpayment rejected with 400
      const overpaymentRes = await request(
        'POST',
        `/api/billing/invoices/${createdInv.id}/payments`,
        { amount: 999.0, paymentMethod: 'Cash' },
        tokens['accountant']
      );
      record('Overpayment attempt ($999 on $205 balance) rejected with 400 Bad Request', overpaymentRes.status === 400);

      // 10. Record Partial Payment ($100) -> Verify balance ($105) & status Partially_Paid
      const partialPayRes = await request(
        'POST',
        `/api/billing/invoices/${createdInv.id}/payments`,
        { amount: 100.0, paymentMethod: 'Card' },
        tokens['accountant']
      );
      record('Partial payment of $100 accepted with 201 Created', partialPayRes.status === 201);

      const dbInvAfterPartial = await prisma.invoice.findUnique({ where: { id: createdInv.id } });
      record(
        'Invoice balance updated to $105 and status updated to Partially_Paid in PostgreSQL',
        dbInvAfterPartial.balanceAmount === 105 && dbInvAfterPartial.paymentStatus === 'Partially_Paid',
        `Balance: $${dbInvAfterPartial?.balanceAmount}, Status: ${dbInvAfterPartial?.paymentStatus}`
      );

      // 11. Settle Remaining Balance ($105) -> Verify balance ($0) & status Paid
      const settlePayRes = await request(
        'POST',
        `/api/billing/invoices/${createdInv.id}/payments`,
        { amount: 105.0, paymentMethod: 'Cash' },
        tokens['accountant']
      );
      record('Settlement payment of $105 accepted with 201 Created', settlePayRes.status === 201);

      const dbInvSettled = await prisma.invoice.findUnique({ where: { id: createdInv.id } });
      record(
        'Invoice fully settled: balance $0.00 and status Paid in PostgreSQL',
        dbInvSettled.balanceAmount === 0 && dbInvSettled.paymentStatus === 'Paid',
        `Balance: $${dbInvSettled?.balanceAmount}, Status: ${dbInvSettled?.paymentStatus}`
      );

      // Clean up test invoice and items
      await prisma.payment.deleteMany({ where: { invoiceId: createdInv.id } });
      await prisma.invoiceItem.deleteMany({ where: { invoiceId: createdInv.id } });
      await prisma.invoice.delete({ where: { id: createdInv.id } });
      record('Synthetic test invoice, line items, and payments cleaned up from PostgreSQL', true);
    }

    // 12. Cross-Hospital Tenant Isolation
    const otherHosp = await prisma.hospital.findFirst({
      where: { id: { not: hosp.id } },
    });
    if (otherHosp) {
      // Query with user from Hosp A targeting Hosp B endpoint
      const crossTenantRes = await request(
        'GET',
        `/api/hospitals/${otherHosp.id}`,
        null,
        tokens['hospital_admin']
      );
      record(
        'Hospital A Admin accessing Hospital B profile blocked with 403 Forbidden',
        crossTenantRes.status === 403,
        `Status: ${crossTenantRes.status}`
      );
    }
  } catch (err) {
    console.error('Test execution error:', err);
    record('Execution completed without unhandled exceptions', false, err.message);
  } finally {
    // Clean up synthetic users
    for (const uid of cleanupUserIds) {
      if (uid.startsWith('patient:')) {
        await prisma.patient.delete({ where: { id: uid.replace('patient:', '') } }).catch(() => {});
      } else {
        await prisma.user.delete({ where: { id: uid } }).catch(() => {});
      }
    }
    console.log(`Cleaned up ${cleanupUserIds.length} synthetic audit test entities.`);
    await prisma.$disconnect();
  }

  console.log('\n================================================================');
  console.log(`TOTAL VERIFICATIONS: ${results.length}`);
  console.log(`PASSED:              ${results.filter((r) => r.passed).length}`);
  console.log(`FAILED:              ${results.filter((r) => !r.passed).length}`);
  console.log('================================================================\n');
}

runLiveVerification().catch(console.error);
