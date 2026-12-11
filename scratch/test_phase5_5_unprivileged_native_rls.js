/**
 * Phase 5.5: PostgreSQL Unprivileged Native RLS Enforcement Suite
 * Target Database: inbox_health_hms_test (Isolated Staging Database)
 * Runtime Role: app_user (NOSUPERUSER, NOBYPASSRLS)
 * 
 * Verifies:
 * 1. Least-privilege role posture: rolsuper=false, rolbypassrls=false, DDL and TRUNCATE blocked.
 * 2. Fail-closed unauthenticated access: 0 rows returned across tables when no context is set.
 * 3. Cross-hospital tenant isolation: SELECT and INSERT enforcement via native engine RLS.
 * 4. Intra-hospital clinical isolation: Patient role strictly confined to own records.
 * 5. Child table cascade isolation: invoice_items, lab_result_items.
 * 6. Public self-registration policy: allows patient insert, rejects doctor/admin/super_admin.
 * 7. fn_auth_lookup_user: pre-auth execution, anti-enumeration, injection resistance.
 * 8. Super admin global oversight: bypasses hospital filter when role='super_admin'.
 * 9. Transaction boundary safety: SET LOCAL resets on commit/rollback.
 * 10. Primary database untouched: 0 writes/deletes on inbox_health_hms.
 */

const assert = require('assert');
const path = require('path');
const bcrypt = require(path.join(__dirname, '../backend/node_modules/bcrypt'));

require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});

const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);

const rawDbUrl = process.env.DATABASE_URL || '';
const parsedUrl = new URL(rawDbUrl);
parsedUrl.pathname = '/inbox_health_hms_test';
const testDbUrl = parsedUrl.toString();

const prismaTest = new PrismaClient({
  datasources: { db: { url: testDbUrl } },
});

const prismaPrimary = new PrismaClient({
  datasources: { db: { url: rawDbUrl } },
});

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function report(description, passed, details = '') {
  totalTests++;
  if (passed) {
    passedTests++;
    console.log(`  ✅ [PASS] ${description}`);
    if (details) console.log(`         Details: ${details}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${description}`);
    if (details) console.error(`         Details: ${details}`);
  }
}

async function runUnprivilegedRlsSuite() {
  console.log('================================================================');
  console.log(' Phase 5.5: Native Unprivileged PostgreSQL RLS Verification');
  console.log(' Target DB: inbox_health_hms_test | Role: app_user (NOBYPASSRLS)');
  console.log('================================================================\n');

  const ts = Date.now();
  const hospA_id = `hosp_p55_a_${ts}`;
  const hospB_id = `hosp_p55_b_${ts}`;
  const patA1_id = `pat_a1_${ts}`;
  const patA2_id = `pat_a2_${ts}`;
  const patB_id = `pat_b_${ts}`;
  const userDocA_id = `user_doc_a_${ts}`;
  const userPatA1_id = `user_pat_a1_${ts}`;
  const userPatA2_id = `user_pat_a2_${ts}`;
  const medCatA_id = `medcat_a_${ts}`;
  const medCatB_id = `medcat_b_${ts}`;
  const invA_id = `inv_a_${ts}`;
  const invB_id = `inv_b_${ts}`;
  const invItemA_id = `invitem_a_${ts}`;
  const invItemB_id = `invitem_b_${ts}`;
  const labTestA_id = `lab_test_a_${ts}`;
  const labOrderA_id = `lab_ord_a_${ts}`;
  const labResultA_id = `lab_res_a_${ts}`;
  const labResultItemA_id = `lab_item_a_${ts}`;

  let primaryUserCountBefore = 0;

  try {
    // -------------------------------------------------------------------------
    // STEP 0: Safety Preflight on Primary Database
    // -------------------------------------------------------------------------
    const primaryUsers = await prismaPrimary.$queryRaw`SELECT count(*)::int as count FROM users;`;
    primaryUserCountBefore = primaryUsers[0].count;
    console.log(`[PREFLIGHT] Primary DB (inbox_health_hms) baseline user count: ${primaryUserCountBefore}`);

    const testDbName = await prismaTest.$queryRaw`SELECT current_database();`;
    assert.strictEqual(testDbName[0].current_database, 'inbox_health_hms_test', 'Must be connected to inbox_health_hms_test');
    console.log(`[PREFLIGHT] Verified test DB: ${testDbName[0].current_database}\n`);

    // -------------------------------------------------------------------------
    // STEP 1: Verify Role Least-Privilege Attributes
    // -------------------------------------------------------------------------
    console.log('--- TEST GROUP 1: Role Least-Privilege Verification (app_user) ---');
    const roleInfo = await prismaTest.$queryRaw`
      SELECT rolname, rolsuper, rolcanlogin, rolbypassrls, rolinherit
      FROM pg_roles
      WHERE rolname = 'app_user';
    `;
    report('1.1 Role app_user exists in pg_roles', roleInfo.length === 1);
    report('1.2 Role app_user has rolsuper = false (NOSUPERUSER)', roleInfo[0]?.rolsuper === false);
    report('1.3 Role app_user has rolbypassrls = false (NOBYPASSRLS)', roleInfo[0]?.rolbypassrls === false);
    report('1.4 Role app_user has rolcanlogin = true', roleInfo[0]?.rolcanlogin === true);

    // -------------------------------------------------------------------------
    // STEP 2: DDL and TRUNCATE Restriction Verification (Separate Transactions)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 2: DDL and Privilege Boundary Checks ---');
    
    // Test DDL restriction
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      let ddlBlocked = false;
      try {
        await tx.$executeRawUnsafe('CREATE TABLE public.p55_malicious_test (id text primary key);');
      } catch (err) {
        ddlBlocked = err.message.includes('42501') || err.message.toLowerCase().includes('permission denied');
      }
      report('2.1 app_user cannot execute CREATE TABLE (DDL blocked)', ddlBlocked);
    });

    // Test TRUNCATE restriction
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      let truncateBlocked = false;
      try {
        await tx.$executeRawUnsafe('TRUNCATE TABLE users;');
      } catch (err) {
        truncateBlocked = err.message.includes('42501') || err.message.toLowerCase().includes('permission denied');
      }
      report('2.2 app_user cannot execute TRUNCATE TABLE (destructive DML blocked)', truncateBlocked);
    });

    // -------------------------------------------------------------------------
    // STEP 3: Seed Synthetic Data for Isolation Testing (as setup owner)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 3: Seed Test Data & Verify Fail-Closed Unauthenticated Access ---');
    const pwdHash = await bcrypt.hash('SecurePassword123!', 10);

    // Hospitals
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO hospitals (id, name, code, address, phone, email, status, "isActive", "createdAt", "updatedAt")
      VALUES 
        ('${hospA_id}', 'Hospital A P55', 'HOSP-A-${ts}', '100 Medical Way', '555-0101', 'hospA_${ts}@test.com', 'Active', true, NOW(), NOW()),
        ('${hospB_id}', 'Hospital B P55', 'HOSP-B-${ts}', '200 Health Blvd', '555-0202', 'hospB_${ts}@test.com', 'Active', true, NOW(), NOW());
    `);

    // Patients (first, so users can reference patientId)
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO patients (id, "customId", "hospitalId", "firstName", "lastName", age, gender, "dateOfBirth", "bloodGroup", phone, address, "emergencyContactName", "emergencyContactPhone", status, "createdAt", "updatedAt")
      VALUES 
        ('${patA1_id}', 'PATA1-${ts}', '${hospA_id}', 'Patrick', 'One', 30, 'Male', '1996-01-01', 'O_POS', '555-001', 'Street 1', 'EC1', '555-901', 'Active', NOW(), NOW()),
        ('${patA2_id}', 'PATA2-${ts}', '${hospA_id}', 'Patricia', 'Two', 32, 'Female', '1994-02-02', 'A_POS', '555-002', 'Street 2', 'EC2', '555-902', 'Active', NOW(), NOW()),
        ('${patB_id}', 'PATB-${ts}', '${hospB_id}', 'Bob', 'HospitalB', 40, 'Male', '1986-03-03', 'B_POS', '555-003', 'Street B', 'ECB', '555-903', 'Active', NOW(), NOW());
    `);

    // Users
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO users (id, name, email, "passwordHash", role, "hospitalId", "patientId", status, "isActive", "isLocked", "createdAt", "updatedAt")
      VALUES 
        ('${userDocA_id}', 'Dr. Alice', 'docA_${ts}@test.com', '${pwdHash}', 'doctor', '${hospA_id}', null, 'Active', true, false, NOW(), NOW()),
        ('${userPatA1_id}', 'Patient Pat 1', 'patA1_${ts}@test.com', '${pwdHash}', 'patient', '${hospA_id}', '${patA1_id}', 'Active', true, false, NOW(), NOW()),
        ('${userPatA2_id}', 'Patient Pat 2', 'patA2_${ts}@test.com', '${pwdHash}', 'patient', '${hospA_id}', '${patA2_id}', 'Active', true, false, NOW(), NOW());
    `);

    // Medicine Categories
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO medicine_categories (id, "hospitalId", name, description, "createdAt", "updatedAt")
      VALUES 
        ('${medCatA_id}', '${hospA_id}', 'MedCat A', 'Hospital A Categories', NOW(), NOW()),
        ('${medCatB_id}', '${hospB_id}', 'MedCat B', 'Hospital B Categories', NOW(), NOW());
    `);

    // Invoices & Invoice Items (Child table)
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO invoices (id, "invoiceNumber", "hospitalId", "patientId", "issueDate", "totalAmount", "netAmount", "balanceAmount", "paymentStatus", "createdAt", "updatedAt")
      VALUES 
        ('${invA_id}', 'INV-A-${ts}', '${hospA_id}', '${patA1_id}', '2026-10-15', 150.00, 150.00, 0.00, 'Paid', NOW(), NOW()),
        ('${invB_id}', 'INV-B-${ts}', '${hospB_id}', '${patB_id}', '2026-10-15', 250.00, 250.00, 250.00, 'Pending', NOW(), NOW());
    `);
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO invoice_items (id, "invoiceId", description, category, quantity, "unitPrice", "totalPrice")
      VALUES 
        ('${invItemA_id}', '${invA_id}', 'Consultation A', 'General', 1, 150.00, 150.00),
        ('${invItemB_id}', '${invB_id}', 'Consultation B', 'General', 1, 250.00, 250.00);
    `);

    // Lab Test, Orders, Results, Result Items
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO lab_tests (id, "hospitalId", name, code, category, "sampleType", "turnaroundHours", price, "isActive", "createdAt", "updatedAt")
      VALUES ('${labTestA_id}', '${hospA_id}', 'Blood Count', 'CBC-${ts}', 'Hematology', 'Blood', 24, 45.0, true, NOW(), NOW());
    `);
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO lab_orders (id, "customId", "hospitalId", "patientId", "orderDate", status, urgency, "totalAmount", "createdAt", "updatedAt")
      VALUES ('${labOrderA_id}', 'LO-A-${ts}', '${hospA_id}', '${patA1_id}', '2026-10-15', 'Completed', 'Routine', 45.0, NOW(), NOW());
    `);
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO lab_results (id, "customId", "hospitalId", "labOrderId", "labTestId", "patientId", "resultValue", "resultDate", "isAbnormal", status, "createdAt", "updatedAt")
      VALUES ('${labResultA_id}', 'LR-A-${ts}', '${hospA_id}', '${labOrderA_id}', '${labTestA_id}', '${patA1_id}', 'Normal CBC', '2026-10-15', false, 'Completed', NOW(), NOW());
    `);
    await prismaTest.$executeRawUnsafe(`
      INSERT INTO lab_result_items (id, "labResultId", parameter, value, unit, "isAbnormal", "isCritical")
      VALUES ('${labResultItemA_id}', '${labResultA_id}', 'Hemoglobin', '14.2', 'g/dL', false, false);
    `);

    // Fail-Closed Verification under unprivileged app_user
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      // Context is intentionally NOT set (GUCs null)

      const unauthPatients = await tx.$queryRaw`SELECT count(*)::int as count FROM patients;`;
      report('3.1 Unauthenticated app_user sees 0 patients (fail-closed)', unauthPatients[0].count === 0, `Count: ${unauthPatients[0].count}`);

      const unauthMedCats = await tx.$queryRaw`SELECT count(*)::int as count FROM medicine_categories;`;
      report('3.2 Unauthenticated app_user sees 0 medicine categories (fail-closed)', unauthMedCats[0].count === 0, `Count: ${unauthMedCats[0].count}`);

      const unauthInvoices = await tx.$queryRaw`SELECT count(*)::int as count FROM invoices;`;
      report('3.3 Unauthenticated app_user sees 0 invoices (fail-closed)', unauthInvoices[0].count === 0, `Count: ${unauthInvoices[0].count}`);

      const unauthInvItems = await tx.$queryRaw`SELECT count(*)::int as count FROM invoice_items;`;
      report('3.4 Unauthenticated app_user sees 0 invoice_items (fail-closed)', unauthInvItems[0].count === 0, `Count: ${unauthInvItems[0].count}`);
    });

    // -------------------------------------------------------------------------
    // STEP 4: Native Cross-Hospital Tenant Isolation (Doctor in Hosp A)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 4: Native Cross-Hospital Isolation (Doctor in Hospital A) ---');
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      await tx.$executeRawUnsafe(`SET LOCAL app.current_hospital_id = '${hospA_id}';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_role = 'doctor';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${userDocA_id}';`);

      // Query patients
      const visiblePatients = await tx.$queryRaw`SELECT id, "hospitalId" FROM patients;`;
      const allHospA = visiblePatients.every(p => p.hospitalId === hospA_id);
      const containsHospB = visiblePatients.some(p => p.hospitalId === hospB_id);
      report('4.1 Doctor in Hosp A sees ONLY Hospital A patients', visiblePatients.length >= 2 && allHospA, `Visible count: ${visiblePatients.length}`);
      report('4.2 Hospital B patients are completely invisible', !containsHospB);

      // Query medicine categories
      const visibleMedCats = await tx.$queryRaw`SELECT id, "hospitalId" FROM medicine_categories;`;
      report('4.3 Doctor in Hosp A sees ONLY Hospital A medicine categories', visibleMedCats.length === 1 && visibleMedCats[0].id === medCatA_id);
    });

    // Tamper Attempt in its own transaction: Try to INSERT a patient into Hospital B while context is Hospital A
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      await tx.$executeRawUnsafe(`SET LOCAL app.current_hospital_id = '${hospA_id}';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_role = 'doctor';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${userDocA_id}';`);

      let crossInsertBlocked = false;
      try {
        await tx.$executeRawUnsafe(`
          INSERT INTO patients (id, "customId", "hospitalId", "firstName", "lastName", age, gender, "dateOfBirth", "bloodGroup", phone, address, "emergencyContactName", "emergencyContactPhone", status, "createdAt", "updatedAt")
          VALUES ('pat_tamper_${ts}', 'PAT-T-${ts}', '${hospB_id}', 'Tamper', 'User', 25, 'Male', '1999-01-01', 'O_POS', '555', 'Addr', 'EC', '555', 'Active', NOW(), NOW());
        `);
      } catch (err) {
        crossInsertBlocked = err.message.toLowerCase().includes('violates row-level security policy') ||
                             err.message.includes('42501');
      }
      report('4.4 Cross-tenant INSERT into Hospital B blocked by native RLS WITH CHECK', crossInsertBlocked);
    });

    // -------------------------------------------------------------------------
    // STEP 5: Intra-Hospital Clinical Isolation (Patient 1 vs Patient 2 in Hosp A)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 5: Intra-Hospital Clinical Isolation (Patient Level) ---');
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      await tx.$executeRawUnsafe(`SET LOCAL app.current_hospital_id = '${hospA_id}';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_role = 'patient';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${userPatA1_id}';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_patient_id = '${patA1_id}';`);

      // Query patients as Patient 1
      const patRecords = await tx.$queryRaw`SELECT id, "firstName" FROM patients;`;
      report('5.1 Patient 1 sees ONLY Patient 1 clinical record in same hospital', patRecords.length === 1 && patRecords[0].id === patA1_id, `Count: ${patRecords.length}`);

      // Query lab orders as Patient 1
      const labRecords = await tx.$queryRaw`SELECT id, "patientId" FROM lab_orders;`;
      report('5.2 Patient 1 sees ONLY own lab orders', labRecords.length === 1 && labRecords[0].patientId === patA1_id);

      // Attempt to query other patient lab order directly by ID
      const directProbe = await tx.$queryRawUnsafe(`SELECT id FROM lab_orders WHERE "patientId" = '${patA2_id}';`);
      report('5.3 Direct query for other patient lab order returns 0 rows', directProbe.length === 0);
    });

    // -------------------------------------------------------------------------
    // STEP 6: Child Table Cascade Isolation (invoice_items, lab_result_items)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 6: Child Table Cascade Isolation ---');
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      await tx.$executeRawUnsafe(`SET LOCAL app.current_hospital_id = '${hospA_id}';`);
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_role = 'doctor';`);

      // Query invoice items
      const invItems = await tx.$queryRaw`SELECT id, "invoiceId" FROM invoice_items;`;
      report('6.1 Doctor in Hosp A sees ONLY Hospital A invoice_items', invItems.length === 1 && invItems[0].id === invItemA_id);

      // Query lab result items
      const labItems = await tx.$queryRaw`SELECT id, "labResultId" FROM lab_result_items;`;
      report('6.2 Doctor in Hosp A sees ONLY Hospital A lab_result_items', labItems.length === 1 && labItems[0].id === labResultItemA_id);
    });

    // -------------------------------------------------------------------------
    // STEP 7: Public Patient Self-Registration Policy Enforcement
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 7: Public Self-Registration Policy ---');
    
    // Legitimate registration: role = 'patient'
    const newPatEmail = `public_pat_${ts}@example.com`;
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      await tx.$executeRawUnsafe(`
        INSERT INTO users (id, name, email, "passwordHash", role, status, "isActive", "createdAt", "updatedAt")
        VALUES ('user_reg_pat_${ts}', 'Public Patient', '${newPatEmail}', '${pwdHash}', 'patient', 'Active', true, NOW(), NOW());
      `);
      report('7.1 Public unauthenticated INSERT with role=patient is ALLOWED', true);
    });

    // Privilege escalation: role = 'doctor'
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      let doctorEscalationBlocked = false;
      try {
        await tx.$executeRawUnsafe(`
          INSERT INTO users (id, name, email, "passwordHash", role, status, "isActive", "createdAt", "updatedAt")
          VALUES ('user_reg_doc_${ts}', 'Rogue Doctor', 'rogue_doc_${ts}@example.com', '${pwdHash}', 'doctor', 'Active', true, NOW(), NOW());
        `);
      } catch (err) {
        doctorEscalationBlocked = err.message.toLowerCase().includes('violates row-level security policy') ||
                                  err.message.includes('42501');
      }
      report('7.2 Public registration with role=doctor is REJECTED by RLS', doctorEscalationBlocked);
    });

    // Privilege escalation: role = 'admin'
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      let adminEscalationBlocked = false;
      try {
        await tx.$executeRawUnsafe(`
          INSERT INTO users (id, name, email, "passwordHash", role, status, "isActive", "createdAt", "updatedAt")
          VALUES ('user_reg_adm_${ts}', 'Rogue Admin', 'rogue_adm_${ts}@example.com', '${pwdHash}', 'hospital_admin', 'Active', true, NOW(), NOW());
        `);
      } catch (err) {
        adminEscalationBlocked = err.message.toLowerCase().includes('violates row-level security policy') ||
                                 err.message.includes('42501');
      }
      report('7.3 Public registration with role=hospital_admin is REJECTED by RLS', adminEscalationBlocked);
    });

    // Privilege escalation: role = 'super_admin'
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      let superAdminBlocked = false;
      try {
        await tx.$executeRawUnsafe(`
          INSERT INTO users (id, name, email, "passwordHash", role, status, "isActive", "createdAt", "updatedAt")
          VALUES ('user_reg_sa_${ts}', 'Rogue SuperAdmin', 'rogue_sa_${ts}@example.com', '${pwdHash}', 'super_admin', 'Active', true, NOW(), NOW());
        `);
      } catch (err) {
        superAdminBlocked = err.message.toLowerCase().includes('violates row-level security policy') ||
                            err.message.includes('42501');
      }
      report('7.4 Public registration with role=super_admin is REJECTED by RLS', superAdminBlocked);
    });

    // -------------------------------------------------------------------------
    // STEP 8: Pre-Authentication Function Security (fn_auth_lookup_user)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 8: fn_auth_lookup_user Under app_user ---');
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      // No tenant context set

      const docEmail = `docA_${ts}@test.com`;
      const lookupResult = await tx.$queryRawUnsafe(`SELECT * FROM public.fn_auth_lookup_user($1)`, docEmail);
      report('8.1 fn_auth_lookup_user succeeds under app_user without tenant context', lookupResult.length === 1);
      report('8.2 Resolved email matches expected lowercase email', lookupResult[0]?.email === docEmail);
      report('8.3 Resolved hospitalId matches Hospital A', lookupResult[0]?.hospitalId === hospA_id);

      // Case and whitespace normalisation
      const whitespaceEmail = `   DOCA_${ts}@TEST.COM   `;
      const lookupNorm = await tx.$queryRawUnsafe(`SELECT * FROM public.fn_auth_lookup_user($1)`, whitespaceEmail);
      report('8.4 fn_auth_lookup_user handles uppercase and whitespace padding', lookupNorm.length === 1 && lookupNorm[0]?.email === docEmail);

      // Anti-enumeration: unknown user returns 0 rows
      const unknownLookup = await tx.$queryRawUnsafe(`SELECT * FROM public.fn_auth_lookup_user($1)`, `nonexistent_${ts}@test.com`);
      report('8.5 Unknown email returns 0 rows (anti-enumeration)', unknownLookup.length === 0);

      // SQL injection payload returns 0 rows
      const sqliLookup = await tx.$queryRawUnsafe(`SELECT * FROM public.fn_auth_lookup_user($1)`, `' OR 1=1 --`);
      report('8.6 SQL injection payload safely returns 0 rows', sqliLookup.length === 0);
    });

    // -------------------------------------------------------------------------
    // STEP 9: Super Admin Global Oversight
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 9: Super Admin Global Oversight ---');
    await prismaTest.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      await tx.$executeRawUnsafe(`SET LOCAL app.current_user_role = 'super_admin';`);

      const allPatients = await tx.$queryRaw`SELECT id, "hospitalId" FROM patients;`;
      const seesHospA = allPatients.some(p => p.hospitalId === hospA_id);
      const seesHospB = allPatients.some(p => p.hospitalId === hospB_id);
      report('9.1 super_admin sees Hospital A patients', seesHospA);
      report('9.2 super_admin sees Hospital B patients', seesHospB);
      report('9.3 super_admin global bypass verified under unprivileged app_user', seesHospA && seesHospB);
    });

    // -------------------------------------------------------------------------
    // STEP 10: Transaction Boundary Isolation (GUC Reset)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 10: Transaction Boundary Isolation ---');
    // Session outside transaction: GUCs should be empty/null
    const gucAfterTx = await prismaTest.$queryRaw`
      SELECT 
        nullif(current_setting('app.current_hospital_id', true), '') as hosp_id,
        nullif(current_setting('app.current_user_role', true), '') as user_role;
    `;
    report('10.1 app.current_hospital_id resets after transaction boundary', gucAfterTx[0].hosp_id === null);
    report('10.2 app.current_user_role resets after transaction boundary', gucAfterTx[0].user_role === null);

    // -------------------------------------------------------------------------
    // STEP 11: Scoped Cleanup in inbox_health_hms_test
    // -------------------------------------------------------------------------
    console.log('\n--- TEST GROUP 11: Scoped Cleanup & Primary DB Verification ---');
    await prismaTest.$executeRawUnsafe(`DELETE FROM invoice_items WHERE id IN ('${invItemA_id}', '${invItemB_id}');`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM invoices WHERE id IN ('${invA_id}', '${invB_id}');`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM lab_result_items WHERE id = '${labResultItemA_id}';`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM lab_results WHERE id = '${labResultA_id}';`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM lab_orders WHERE id = '${labOrderA_id}';`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM lab_tests WHERE id = '${labTestA_id}';`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM medicine_categories WHERE id IN ('${medCatA_id}', '${medCatB_id}');`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM users WHERE id IN ('${userDocA_id}', '${userPatA1_id}', '${userPatA2_id}', 'user_reg_pat_${ts}');`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM patients WHERE id IN ('${patA1_id}', '${patA2_id}', '${patB_id}');`);
    await prismaTest.$executeRawUnsafe(`DELETE FROM hospitals WHERE id IN ('${hospA_id}', '${hospB_id}');`);
    report('11.1 Scoped cleanup completed in inbox_health_hms_test', true);

    // Primary Database Zero-Touch Verification
    const primaryUsersAfter = await prismaPrimary.$queryRaw`SELECT count(*)::int as count FROM users;`;
    const primaryUserCountAfter = primaryUsersAfter[0].count;
    report('11.2 Primary database (inbox_health_hms) record count unchanged', primaryUserCountBefore === primaryUserCountAfter, `Before: ${primaryUserCountBefore}, After: ${primaryUserCountAfter}`);

  } catch (err) {
    console.error('Test execution error:', err);
    failedTests++;
  } finally {
    await prismaTest.$disconnect();
    await prismaPrimary.$disconnect();
  }

  console.log('\n================================================================');
  console.log(` SUMMARY: ${passedTests} passed, ${failedTests} failed, ${totalTests} total`);
  console.log('================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runUnprivilegedRlsSuite();
