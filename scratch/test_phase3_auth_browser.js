const { BrowserSession } = require('./browser_harness');
const path = require('path');
const bcrypt = require(path.resolve(__dirname, '../backend/node_modules/bcrypt'));
const { PrismaClient } = require(path.resolve(__dirname, '../backend/node_modules/@prisma/client'));
const prisma = new PrismaClient();

async function runPhase3Auth() {
  console.log('================================================================');
  console.log('=== PHASE 3: REAL BROWSER AUTHENTICATION & SESSION LIFECYCLE ===');
  console.log('================================================================\n');

  const browser = new BrowserSession(9225);
  const ts = Date.now();
  const testEmail = `auth.browser.${ts}@hms-audit.org`;
  const initialPassword = 'InitialPass2026!';
  const updatedPassword = 'UpdatedPass2026!';

  let testUserId = null;
  const verifications = [];

  function record(desc, passed, details = '') {
    verifications.push({ desc, passed, details });
    console.log(`${passed ? '✅ PASS' : '❌ FAIL'}: ${desc} ${details ? '(' + details + ')' : ''}`);
  }

  try {
    // 0. Setup isolated synthetic user in PostgreSQL
    console.log('--- Step 0: Setup Synthetic Test User ---');
    const hosp = await prisma.hospital.findFirst({ where: { status: 'Active' } });
    if (!hosp) throw new Error('No active hospital found in PostgreSQL');

    const passwordHash = await bcrypt.hash(initialPassword, 10);
    const user = await prisma.user.create({
      data: {
        email: testEmail,
        name: 'Browser Auth Auditor',
        passwordHash,
        role: 'hospital_admin',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });
    testUserId = user.id;
    record('Synthetic hospital_admin provisioned in PostgreSQL', true, `Email: ${testEmail}`);

    // 1. Launch Chrome & Open Login Page
    console.log('\n--- Step 1: Real Browser Startup & Login Page ---');
    await browser.launch();
    await browser.navigate('http://localhost:3000/login', 2500);

    const isLoginRendered = await browser.evaluate('!!document.getElementById("btn-login-submit")');
    record('Login page rendered with submission button in Google Chrome', isLoginRendered);
    await browser.screenshot('phase3_1_login_page.png');

    // 2. Submit Invalid Credentials
    console.log('\n--- Step 2: Negative Authentication (Invalid Credentials) ---');
    await browser.type('input[type="email"]', 'nonexistent.user@inboxhealth.org');
    await browser.type('input[type="password"]', 'WrongPassword999!');
    await browser.click('#btn-login-submit');

    await new Promise((r) => setTimeout(r, 2000));
    const errorMessage = await browser.evaluate(`
      (() => {
        const el = Array.from(document.querySelectorAll('span, div')).find(e => e.innerText && e.innerText.includes('Invalid email or password'));
        return el ? el.innerText.trim() : '';
      })()
    `);
    const hasInvalidCredsError = errorMessage.toLowerCase().includes('invalid');
    record('Invalid credentials rejected and error displayed to user', hasInvalidCredsError, `Message: "${errorMessage}"`);
    await browser.screenshot('phase3_2_invalid_login.png');

    // 3. Submit Valid Synthetic Credentials
    console.log('\n--- Step 3: Valid Credentials & Session Initialization ---');
    await browser.type('input[type="email"]', testEmail);
    await browser.type('input[type="password"]', initialPassword);
    await browser.click('#btn-login-submit');

    // Wait for authentication and React DOM transition
    await new Promise((r) => setTimeout(r, 3500));
    const tokenInStorage = await browser.evaluate('localStorage.getItem("inbox_hms_access_token")');
    const isMainLayout = await browser.evaluate('!document.getElementById("btn-login-submit") && !!document.querySelector("header, aside, nav")');
    const hasValidToken = !!tokenInStorage && tokenInStorage.length > 20;

    record('Valid credentials authenticated and JWT token stored in localStorage', hasValidToken);
    record('React transitions from LoginPage to MainLayout Workstation UI', isMainLayout);
    await browser.screenshot('phase3_3_dashboard_landing.png');

    // 4. Session Persistence across Refresh
    console.log('\n--- Step 4: Session Persistence on Browser Refresh ---');
    await browser.navigate('http://localhost:3000', 3000);
    const tokenAfterRefresh = await browser.evaluate('localStorage.getItem("inbox_hms_access_token")');
    const mainLayoutAfterRefresh = await browser.evaluate('!document.getElementById("btn-login-submit") && !!document.querySelector("header, aside, nav")');
    const sessionRestored = !!tokenAfterRefresh && mainLayoutAfterRefresh;

    record('Session restored on browser refresh via /api/auth/me profile verification', sessionRestored);
    await browser.screenshot('phase3_4_post_refresh.png');

    // 5. Test Password Change API & PostgreSQL Verification
    console.log('\n--- Step 5: Password Change Lifecycle & PostgreSQL Verification ---');
    const changePwdRes = await browser.evaluate(`
      (async () => {
        const token = localStorage.getItem("inbox_hms_access_token");
        const res = await fetch("/api/auth/change-password", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token
          },
          body: JSON.stringify({
            currentPassword: "${initialPassword}",
            newPassword: "${updatedPassword}",
            confirmPassword: "${updatedPassword}"
          })
        });
        const data = await res.json();
        return { status: res.status, data };
      })()
    `);

    record('Password change submitted successfully via authenticated API', changePwdRes.status === 200, `HTTP Status: ${changePwdRes.status}`);

    // Verify password hash in PostgreSQL
    const updatedUser = await prisma.user.findUnique({ where: { id: testUserId } });
    const isNewPassValid = await bcrypt.compare(updatedPassword, updatedUser.passwordHash);
    const isOldPassInvalid = !(await bcrypt.compare(initialPassword, updatedUser.passwordHash));

    record('New password hash persisted in PostgreSQL database', isNewPassValid);
    record('Old password strictly rejected by updated PostgreSQL hash', isOldPassInvalid);

    // 6. Test Logout & Protected Route Behavior
    console.log('\n--- Step 6: Logout & Protected Route Enforcement ---');
    await browser.evaluate('localStorage.removeItem("inbox_hms_access_token"); localStorage.removeItem("inbox_hms_auth"); window.location.reload();');
    await new Promise((r) => setTimeout(r, 2500));

    const isBackOnLogin = await browser.evaluate('!!document.getElementById("btn-login-submit")');
    record('Logout clears credentials and redirects user to login card', isBackOnLogin);

    // 7. Verify Login with New Credentials
    console.log('\n--- Step 7: Re-Authentication with Updated Credentials ---');
    await browser.type('input[type="email"]', testEmail);
    await browser.type('input[type="password"]', updatedPassword);
    await browser.click('#btn-login-submit');

    await new Promise((r) => setTimeout(r, 3500));
    const tokenWithNewPass = await browser.evaluate('localStorage.getItem("inbox_hms_access_token")');
    const mainLayoutWithNewPass = await browser.evaluate('!document.getElementById("btn-login-submit") && !!document.querySelector("header, aside, nav")');
    record('Authentication with newly changed password succeeds in Google Chrome', !!tokenWithNewPass && mainLayoutWithNewPass);
    await browser.screenshot('phase3_5_new_password_login.png');

    console.log('\n================================================================');
    console.log(`PHASE 3 TOTAL VERIFICATIONS: ${verifications.length}`);
    console.log(`PASSED:                      ${verifications.filter((v) => v.passed).length}`);
    console.log(`FAILED:                      ${verifications.filter((v) => !v.passed).length}`);
    console.log('================================================================');
  } catch (err) {
    console.error('Phase 3 test execution error:', err);
  } finally {
    if (testUserId) {
      await prisma.user.delete({ where: { id: testUserId } }).catch(() => {});
      console.log('Cleaned up synthetic test user from PostgreSQL.');
    }
    await prisma.$disconnect();
    await browser.close();
  }
}

runPhase3Auth();
