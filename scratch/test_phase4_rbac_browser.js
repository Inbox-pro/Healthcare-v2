const { BrowserSession } = require('./browser_harness');
const path = require('path');
const bcrypt = require(path.resolve(__dirname, '../backend/node_modules/bcrypt'));
const { PrismaClient } = require(path.resolve(__dirname, '../backend/node_modules/@prisma/client'));
const prisma = new PrismaClient();

async function runPhase4RBAC() {
  console.log('================================================================');
  console.log('=== PHASE 4: NINE-ROLE RBAC & MULTI-TENANT BROWSER AUDIT ===');
  console.log('================================================================\n');

  const browser = new BrowserSession(9228);
  const ts = Date.now();
  const testPassword = 'RbacTestPass2026!';
  const passwordHash = await bcrypt.hash(testPassword, 10);
  const cleanupUserIds = [];
  const verifications = [];

  function record(desc, passed, details = '') {
    verifications.push({ desc, passed, details });
    console.log(`${passed ? '✅ PASS' : '❌ FAIL'}: ${desc} ${details ? '(' + details + ')' : ''}`);
  }

  try {
    const hospA = await prisma.hospital.findFirst({ where: { status: 'Active' } });
    if (!hospA) throw new Error('No active hospital found');

    const hospB = await prisma.hospital.findFirst({ where: { id: { not: hospA.id } } });

    // 1. Provision 9 synthetic accounts
    console.log('--- Step 1: Provisioning 9 Synthetic Role Accounts ---');
    const roles = [
      'super_admin',
      'hospital_admin',
      'doctor',
      'nurse',
      'receptionist',
      'pharmacist',
      'accountant',
      'insurance_staff',
      'patient',
    ];

    const usersByRole = {};

    for (const r of roles) {
      const email = `rbac.${r}.${ts}@hms-audit.org`;
      const u = await prisma.user.create({
        data: {
          email,
          name: `Auditor ${r}`,
          role: r,
          passwordHash,
          hospitalId: hospA.id,
          status: 'Active',
          isActive: true,
        },
      });
      cleanupUserIds.push(u.id);
      usersByRole[r] = { user: u, email, password: testPassword };
    }
    record('All 9 synthetic healthcare role accounts created in PostgreSQL', true, `Count: 9`);

    await browser.launch();

    // 2. Test Doctor Role: Authorized Consultation, Blocked from Billing
    console.log('\n--- Step 2: Testing Role "doctor" ---');
    await browser.navigate('http://localhost:3000/login', 2000);
    await browser.type('input[type="email"]', usersByRole['doctor'].email);
    await browser.type('input[type="password"]', testPassword);
    await browser.click('#btn-login-submit');
    await new Promise((r) => setTimeout(r, 3000));

    // Check doctor sidebar items (Consultation should exist, Billing should NOT exist)
    const doctorHasConsultation = await browser.evaluate('!!document.getElementById("nav-item-consultation")');
    const doctorHasBilling = await browser.evaluate('!!document.getElementById("nav-item-billing")');
    record('Doctor navigation includes clinical Consultation', doctorHasConsultation);
    record('Doctor navigation excludes financial Billing', !doctorHasBilling);

    // Direct URL navigation to unauthorized module #billing
    await browser.evaluate('window.location.hash = "#billing"');
    await new Promise((r) => setTimeout(r, 1500));
    const doctorAccessDenied = await browser.evaluate(`
      (() => {
        const text = document.body.innerText.toLowerCase();
        return text.includes("access denied") || text.includes("permission");
      })()
    `);
    record('Direct navigation by Doctor to #billing renders AccessDenied UI', doctorAccessDenied);

    // Backend API check for Doctor accessing /api/billing/invoices
    const doctorApiDenied = await browser.evaluate(`
      (async () => {
        const token = localStorage.getItem("inbox_hms_access_token");
        const res = await fetch("/api/billing/invoices", {
          headers: { Authorization: "Bearer " + token }
        });
        return res.status === 403;
      })()
    `);
    record('Server-side API strictly blocks Doctor from /api/billing/invoices (403 Forbidden)', doctorApiDenied);
    await browser.screenshot('phase4_doctor_rbac.png');

    // 3. Test Accountant Role: Authorized Billing, Blocked from Consultation
    console.log('\n--- Step 3: Testing Role "accountant" ---');
    await browser.evaluate('localStorage.removeItem("inbox_hms_access_token"); localStorage.removeItem("inbox_hms_auth"); window.location.reload();');
    await new Promise((r) => setTimeout(r, 2000));
    await browser.type('input[type="email"]', usersByRole['accountant'].email);
    await browser.type('input[type="password"]', testPassword);
    await browser.click('#btn-login-submit');
    await new Promise((r) => setTimeout(r, 3000));

    const accountantHasBilling = await browser.evaluate('!!document.getElementById("nav-item-billing")');
    const accountantHasConsultation = await browser.evaluate('!!document.getElementById("nav-item-consultation")');
    record('Accountant navigation includes Billing & Invoices', accountantHasBilling);
    record('Accountant navigation excludes Doctor Consultation', !accountantHasConsultation);

    // Direct navigation by Accountant to #consultation
    await browser.evaluate('window.location.hash = "#consultation"');
    await new Promise((r) => setTimeout(r, 1500));
    const accountantAccessDenied = await browser.evaluate(`
      (() => {
        const text = document.body.innerText.toLowerCase();
        return text.includes("access denied") || text.includes("permission");
      })()
    `);
    record('Direct navigation by Accountant to #consultation renders AccessDenied UI', accountantAccessDenied);
    await browser.screenshot('phase4_accountant_rbac.png');

    // 4. Test Patient Role: Personal Portal, Blocked from System Directory
    console.log('\n--- Step 4: Testing Role "patient" ---');
    await browser.evaluate('localStorage.removeItem("inbox_hms_access_token"); localStorage.removeItem("inbox_hms_auth"); window.location.hash = ""; window.location.href = "/login";');
    await new Promise((r) => setTimeout(r, 2000));
    await browser.type('input[type="email"]', usersByRole['patient'].email);
    await browser.type('input[type="password"]', testPassword);
    await browser.click('#btn-login-submit');
    await new Promise((r) => setTimeout(r, 3000));

    const patientIsPersonalPortal = await browser.evaluate(`
      (() => {
        const text = document.body.innerText;
        return text.includes("Personal Health Portal") || text.includes("My Profile") || text.includes("Patient Portal");
      })()
    `);
    record('Patient logged in into Personal Health Portal workstation', patientIsPersonalPortal);

    // Patient direct navigation to #settings
    await browser.evaluate('window.location.hash = "#settings"');
    await new Promise((r) => setTimeout(r, 1500));
    const patientSettingsDenied = await browser.evaluate(`
      (() => {
        const text = document.body.innerText.toLowerCase();
        return text.includes("access denied") || text.includes("permission");
      })()
    `);
    record('Direct navigation by Patient to #settings renders AccessDenied UI', patientSettingsDenied);

    // Patient API check accessing /api/users
    const patientUsersApiDenied = await browser.evaluate(`
      (async () => {
        const token = localStorage.getItem("inbox_hms_access_token");
        const res = await fetch("/api/users", {
          headers: { Authorization: "Bearer " + token }
        });
        return res.status === 403;
      })()
    `);
    record('Server-side API strictly blocks Patient from /api/users (403 Forbidden)', patientUsersApiDenied);
    await browser.screenshot('phase4_patient_rbac.png');

    // 5. Test Multi-Tenant Cross-Hospital Isolation
    console.log('\n--- Step 5: Testing Cross-Hospital Tenant Isolation ---');
    if (hospB) {
      const crossTenantDenied = await browser.evaluate(`
        (async () => {
          const token = localStorage.getItem("inbox_hms_access_token");
          const res = await fetch("/api/hospitals/${hospB.id}", {
            headers: { Authorization: "Bearer " + token }
          });
          return res.status === 403;
        })()
      `);
      record('Cross-tenant data access targeting Hospital B returns 403 Forbidden', crossTenantDenied);
    } else {
      record('Single hospital facility in database; multi-tenant check skipped safely', true);
    }

    console.log('\n================================================================');
    console.log(`PHASE 4 TOTAL VERIFICATIONS: ${verifications.length}`);
    console.log(`PASSED:                      ${verifications.filter((v) => v.passed).length}`);
    console.log(`FAILED:                      ${verifications.filter((v) => !v.passed).length}`);
    console.log('================================================================');
  } catch (err) {
    console.error('Phase 4 test error:', err);
  } finally {
    for (const uid of cleanupUserIds) {
      await prisma.user.delete({ where: { id: uid } }).catch(() => {});
    }
    console.log(`Cleaned up ${cleanupUserIds.length} synthetic role accounts from PostgreSQL.`);
    await prisma.$disconnect();
    await browser.close();
  }
}

runPhase4RBAC();
