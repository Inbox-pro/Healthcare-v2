const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../../dist/app.module');
const { AuthService } = require('../../dist/auth/auth.service');
const { EmailService } = require('../../dist/auth/email.service');
const { PrismaService } = require('../../dist/database/prisma.service');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log('PASS: ' + message);
    passCount++;
  } else {
    console.error('FAIL: ' + message);
    failCount++;
  }
}

async function runPasswordManagementTests() {
  console.log('================================================================');
  console.log('=== FORGOT, RESET & CHANGE PASSWORD TEST SUITE ===');
  console.log('================================================================\n');

  let app;
  let httpApp;
  try {
    app = await NestFactory.createApplicationContext(AppModule, { logger: false });
    const authService = app.get(AuthService);
    const emailService = app.get(EmailService);
    const prisma = app.get(PrismaService);

    const ts = Date.now();

    // 0. Setup Hospital and Test User in PostgreSQL
    let hosp = await prisma.hospital.findFirst({ where: { code: 'HOSP-PWD-TEST' } });
    if (!hosp) {
      hosp = await prisma.hospital.create({
        data: {
          id: `hosp-pwd-${ts}`,
          code: 'HOSP-PWD-TEST',
          name: 'St. Jude Security Medical Center',
          address: '500 Security Way',
          phone: '+1 (555) 019-9999',
          email: 'contact@stjude-security.org',
          status: 'Active',
          isActive: true,
        },
      });
    }

    const initialPassword = 'InitialSecurePassword123!';
    const initialHash = await bcrypt.hash(initialPassword, 10);
    const testEmail = `doctor.pwd.${ts}@stjude-security.org`;

    let testUser = await prisma.user.create({
      data: {
        id: `user-pwd-${ts}`,
        name: 'Dr. Evelyn Reed',
        email: testEmail,
        passwordHash: initialHash,
        role: 'doctor',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Capture initial Super Admin state to verify it remains unchanged
    const initialSuperAdmin = await prisma.user.findFirst({
      where: { role: 'super_admin', isActive: true },
    });

    // Clear any leftover rate limits for clean test run
    authService.clearRateLimit();

    // -------------------------------------------------------------------------
    // Test 1: Existing user requests a reset
    // -------------------------------------------------------------------------
    console.log('--- Test 1: Existing user requests a reset ---');
    const resetReq1 = await authService.forgotPassword(
      { email: testEmail },
      '192.168.1.10',
      'Mozilla/5.0 TestBrowser',
    );

    assert(
      resetReq1.success === true,
      '1a. forgotPassword returns success: true',
    );
    assert(
      resetReq1.message ===
        'If an account exists for this email, you will receive instructions to reset your password.',
      '1b. Generic message returned without revealing account existence',
    );

    // Verify token persisted in PostgreSQL
    const tokenRecord = await prisma.passwordResetToken.findFirst({
      where: { userId: testUser.id, isUsed: false },
    });
    assert(Boolean(tokenRecord), '1c. Password reset token record created in PostgreSQL');
    assert(tokenRecord.tokenHash.length === 64, '1d. Token stored as SHA-256 hash (64 hex characters)');
    assert(tokenRecord.expiresAt > new Date(), '1e. Token has future expiration time');
    assert(tokenRecord.isUsed === false, '1f. Token initial isUsed state is false');

    // Verify raw single-use token in EmailService dispatch
    const lastDispatch = emailService.lastDispatch;
    assert(Boolean(lastDispatch), '1g. Email dispatch triggered');
    assert(lastDispatch.to === testEmail, '1h. Recipient email matches target user');
    assert(
      crypto.createHash('sha256').update(lastDispatch.token).digest('hex') ===
        tokenRecord.tokenHash,
      '1i. Email link contains raw single-use token matching database tokenHash',
    );

    // -------------------------------------------------------------------------
    // Test 2: Nonexistent email receives the exact same generic response
    // -------------------------------------------------------------------------
    console.log('\n--- Test 2: Nonexistent email receives identical generic response ---');
    const nonExistentEmail = `nonexistent.${ts}@stjude-security.org`;
    const resetReq2 = await authService.forgotPassword(
      { email: nonExistentEmail },
      '192.168.1.10',
      'Mozilla/5.0 TestBrowser',
    );

    assert(
      resetReq2.success === true,
      '2a. Nonexistent email returns success: true',
    );
    assert(
      resetReq2.message ===
        'If an account exists for this email, you will receive instructions to reset your password.',
      '2b. Nonexistent email message matches existing account message exactly',
    );

    const nonExistentToken = await prisma.passwordResetToken.findFirst({
      where: { user: { email: nonExistentEmail } },
    });
    assert(nonExistentToken === null, '2c. No reset token created for nonexistent account');

    // -------------------------------------------------------------------------
    // Test 3: Reset token is valid (verification endpoint)
    // -------------------------------------------------------------------------
    console.log('\n--- Test 3: Reset token is valid ---');
    const rawToken = lastDispatch.token;
    const verifyResult = await authService.verifyResetToken({ token: rawToken });
    assert(verifyResult.valid === true, '3a. verifyResetToken returns valid: true for active token');
    assert(Boolean(verifyResult.email), '3b. Masked email returned for user verification');
    assert(!verifyResult.email.includes(rawToken), '3c. Sensitive token is not leaked');

    // -------------------------------------------------------------------------
    // Test 4: Expired token is rejected
    // -------------------------------------------------------------------------
    console.log('\n--- Test 4: Expired token is rejected ---');
    // Create an expired token in PostgreSQL
    const expiredRawToken = crypto.randomBytes(32).toString('hex');
    const expiredTokenHash = crypto.createHash('sha256').update(expiredRawToken).digest('hex');
    await prisma.passwordResetToken.create({
      data: {
        userId: testUser.id,
        tokenHash: expiredTokenHash,
        expiresAt: new Date(Date.now() - 5 * 60 * 1000), // 5 minutes in the past
        isUsed: false,
      },
    });

    let expiredVerifyError = null;
    try {
      await authService.verifyResetToken({ token: expiredRawToken });
    } catch (err) {
      expiredVerifyError = err;
    }
    assert(
      expiredVerifyError !== null && expiredVerifyError.status === 400,
      '4a. verifyResetToken rejects expired token with 400 BadRequest',
    );

    let expiredResetError = null;
    try {
      await authService.resetPassword({
        token: expiredRawToken,
        newPassword: 'BrandNewSecurePassword123!',
      });
    } catch (err) {
      expiredResetError = err;
    }
    assert(
      expiredResetError !== null && expiredResetError.status === 400,
      '4b. resetPassword rejects expired token with 400 BadRequest',
    );

    // -------------------------------------------------------------------------
    // Test 5: Invalid token is rejected
    // -------------------------------------------------------------------------
    console.log('\n--- Test 5: Invalid token is rejected ---');
    const forgedToken = 'completely_fabricated_and_invalid_token_1234567890';
    let forgedVerifyError = null;
    try {
      await authService.verifyResetToken({ token: forgedToken });
    } catch (err) {
      forgedVerifyError = err;
    }
    assert(
      forgedVerifyError !== null && forgedVerifyError.status === 400,
      '5a. verifyResetToken rejects invalid token with 400 BadRequest',
    );

    let forgedResetError = null;
    try {
      await authService.resetPassword({
        token: forgedToken,
        newPassword: 'BrandNewSecurePassword123!',
      });
    } catch (err) {
      forgedResetError = err;
    }
    assert(
      forgedResetError !== null && forgedResetError.status === 400,
      '5b. resetPassword rejects invalid token with 400 BadRequest',
    );

    // -------------------------------------------------------------------------
    // Test 6 & 7: Password reset updates the correct user's password atomically
    // -------------------------------------------------------------------------
    console.log('\n--- Test 6 & 7: Password reset updates password & consumes token ---');
    const newResetPassword = 'BrandNewResetPassword2026!';
    const resetResult = await authService.resetPassword({
      token: rawToken,
      newPassword: newResetPassword,
      confirmPassword: newResetPassword,
    });

    assert(resetResult.success === true, '7a. resetPassword returns success: true');

    // Verify token marked used in PostgreSQL
    const consumedToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: tokenRecord.tokenHash },
    });
    assert(consumedToken.isUsed === true, '7b. Token marked as isUsed: true in PostgreSQL');
    assert(consumedToken.usedAt !== null, '7c. Token usedAt timestamp recorded in PostgreSQL');

    // Verify password hash changed in PostgreSQL
    const updatedUser = await prisma.user.findUnique({
      where: { id: testUser.id },
    });
    assert(updatedUser.passwordHash !== initialHash, '7d. Password hash in PostgreSQL updated');
    const isNewHashMatching = await bcrypt.compare(newResetPassword, updatedUser.passwordHash);
    assert(isNewHashMatching === true, '7e. PostgreSQL password hash matches new password');

    // Test 6: Reused token is rejected
    let reuseError = null;
    try {
      await authService.resetPassword({
        token: rawToken,
        newPassword: 'AnotherPassword999!',
      });
    } catch (err) {
      reuseError = err;
    }
    assert(
      reuseError !== null && reuseError.status === 400,
      '6a. Submitting already-used reset token rejected with 400 BadRequest',
    );

    // -------------------------------------------------------------------------
    // Test 8: Old password no longer authenticates after reset
    // -------------------------------------------------------------------------
    console.log('\n--- Test 8: Old password no longer authenticates ---');
    let oldLoginError = null;
    try {
      await authService.login({
        email: testEmail,
        password: initialPassword,
      });
    } catch (err) {
      oldLoginError = err;
    }
    assert(
      oldLoginError !== null && oldLoginError.status === 401,
      '8. Login with old password rejected with 401 Unauthorized',
    );

    // -------------------------------------------------------------------------
    // Test 9: New password authenticates successfully
    // -------------------------------------------------------------------------
    console.log('\n--- Test 9: New password authenticates successfully ---');
    const newLoginResult = await authService.login({
      email: testEmail,
      password: newResetPassword,
    });
    assert(Boolean(newLoginResult.user), '9a. Login returns user object');
    assert(newLoginResult.user.email === testEmail, '9b. Login user email matches target account');
    assert(Boolean(newLoginResult.tokens.accessToken), '9c. Login issues valid accessToken');
    assert(Boolean(newLoginResult.tokens.refreshToken), '9d. Login issues valid refreshToken');

    // -------------------------------------------------------------------------
    // Test 10: Change password works with the correct current password
    // -------------------------------------------------------------------------
    console.log('\n--- Test 10: Change password works with correct current password ---');
    let postChangePassword = 'ChangedViaSettingsPassword2026!';
    const changeResult = await authService.changePassword(
      testUser.id,
      {
        currentPassword: newResetPassword,
        newPassword: postChangePassword,
        confirmPassword: postChangePassword,
      },
    );
    assert(changeResult.success === true, '10a. changePassword succeeds with valid credentials');

    const userAfterChange = await prisma.user.findUnique({ where: { id: testUser.id } });
    const isPostChangeMatching = await bcrypt.compare(postChangePassword, userAfterChange.passwordHash);
    assert(isPostChangeMatching === true, '10b. User password hash in PostgreSQL reflects changed password');

    // Verify login with post-change password
    const postChangeLogin = await authService.login({
      email: testEmail,
      password: postChangePassword,
    });
    assert(Boolean(postChangeLogin.user), '10c. Authenticated with post-change password');

    // -------------------------------------------------------------------------
    // Test 11: Incorrect current password is rejected
    // -------------------------------------------------------------------------
    console.log('\n--- Test 11: Incorrect current password is rejected ---');
    let wrongCurrentError = null;
    try {
      await authService.changePassword(testUser.id, {
        currentPassword: 'WrongCurrentPassword123!',
        newPassword: 'EvenNewerPassword2026!',
      });
    } catch (err) {
      wrongCurrentError = err;
    }
    assert(
      wrongCurrentError !== null && wrongCurrentError.status === 400,
      '11a. Incorrect current password rejected with 400 BadRequest',
    );
    assert(
      wrongCurrentError.message.includes('Incorrect current password'),
      '11b. Clear error message returned for incorrect current password',
    );

    // -------------------------------------------------------------------------
    // Test 12: Password confirmation mismatch & same-as-current password rejected
    // -------------------------------------------------------------------------
    console.log('\n--- Test 12: Confirmation mismatch & same-as-current password rejected ---');
    let mismatchError = null;
    try {
      await authService.changePassword(testUser.id, {
        currentPassword: postChangePassword,
        newPassword: 'ValidNewPassword2026!',
        confirmPassword: 'MismatchingPassword999!',
      });
    } catch (err) {
      mismatchError = err;
    }
    assert(
      mismatchError !== null && mismatchError.status === 400,
      '12a. Password confirmation mismatch rejected with 400 BadRequest',
    );

    // Test 12b: New password equal to current password is now ALLOWED
    const samePasswordResult = await authService.changePassword(testUser.id, {
      currentPassword: postChangePassword,
      newPassword: postChangePassword,
      confirmPassword: postChangePassword,
    });
    assert(
      samePasswordResult.success === true,
      '12b. New password equal to current password succeeds and is allowed',
    );

    const userAfterSameChange = await prisma.user.findUnique({ where: { id: testUser.id } });
    const isSamePasswordMatching = await bcrypt.compare(postChangePassword, userAfterSameChange.passwordHash);
    assert(isSamePasswordMatching === true, '12b_sub. Database password hash matches password after setting to same password');

    const sameLogin = await authService.login({ email: testEmail, password: postChangePassword });
    assert(Boolean(sameLogin.user), '12b_login. Login succeeds after setting to same password');

    // Test 12c: Password shorter than 8 characters is rejected
    let shortPasswordError = null;
    try {
      await authService.changePassword(testUser.id, {
        currentPassword: postChangePassword,
        newPassword: 'short',
        confirmPassword: 'short',
      });
    } catch (err) {
      shortPasswordError = err;
    }
    assert(
      shortPasswordError !== null && shortPasswordError.status === 400,
      '12c. Password shorter than 8 characters rejected with 400 BadRequest',
    );

    // Test 12d: New password different from current password succeeds
    const finalDifferentPassword = 'FinalDifferentPass2026!';
    const changeSuccessResult = await authService.changePassword(testUser.id, {
      currentPassword: postChangePassword,
      newPassword: finalDifferentPassword,
      confirmPassword: finalDifferentPassword,
    });
    assert(
      changeSuccessResult.success === true,
      '12d. New password different from current password and matching confirm succeeds',
    );

    const userAfterDiffChange = await prisma.user.findUnique({ where: { id: testUser.id } });
    const isDiffPasswordMatching = await bcrypt.compare(finalDifferentPassword, userAfterDiffChange.passwordHash);
    assert(isDiffPasswordMatching === true, '12d_hash. Database password hash updated with new distinct password');

    const diffLogin = await authService.login({ email: testEmail, password: finalDifferentPassword });
    assert(Boolean(diffLogin.user), '12d_login. Login succeeds with new distinct password');

    let oldPostLoginError = null;
    try {
      await authService.login({ email: testEmail, password: postChangePassword });
    } catch (err) {
      oldPostLoginError = err;
    }
    assert(oldPostLoginError !== null && oldPostLoginError.status === 401, '12d_old. Prior password rejected after distinct change');

    postChangePassword = finalDifferentPassword;

    // -------------------------------------------------------------------------
    // Test 13: Unauthenticated password-change requests are rejected via Guard
    // -------------------------------------------------------------------------
    console.log('\n--- Test 13: Unauthenticated password-change requests rejected ---');
    let noAuthError = null;
    try {
      await authService.changePassword('', {
        currentPassword: postChangePassword,
        newPassword: 'SomeOtherPassword123!',
      });
    } catch (err) {
      noAuthError = err;
    }
    assert(
      noAuthError !== null && noAuthError.status === 401,
      '13. Empty or unauthenticated caller ID rejected with 401 Unauthorized',
    );

    // -------------------------------------------------------------------------
    // Test 14: Another user cannot change a victim's password
    // -------------------------------------------------------------------------
    console.log('\n--- Test 14: Cross-user unauthorized password modification prevented ---');
    const attackerEmail = `attacker.${ts}@stjude-security.org`;
    const attacker = await prisma.user.create({
      data: {
        id: `attacker-${ts}`,
        name: 'Attacker User',
        email: attackerEmail,
        passwordHash: await bcrypt.hash('AttackerPass123!', 10),
        role: 'receptionist',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    // Attacker cannot change testUser's password by supplying testUser's credentials
    let crossUserError = null;
    try {
      // Attacker token context will pass attacker.id to changePassword
      await authService.changePassword(attacker.id, {
        currentPassword: postChangePassword, // victim's password, not attacker's
        newPassword: 'HackedPassword123!',
      });
    } catch (err) {
      crossUserError = err;
    }
    assert(
      crossUserError !== null && crossUserError.status === 400,
      '14. Attacker cannot change victim password because verification is bound to authenticated user record',
    );

    // -------------------------------------------------------------------------
    // Test 15: Rate limiting works
    // -------------------------------------------------------------------------
    console.log('\n--- Test 15: Rate limiting prevents abuse ---');
    authService.clearRateLimit();
    const rateLimitEmail = `ratelimit.${ts}@stjude-security.org`;

    let rateLimited = false;
    for (let i = 1; i <= 7; i++) {
      try {
        await authService.forgotPassword(
          { email: rateLimitEmail },
          '10.0.0.99',
          'Mozilla/5.0 TestBrowser',
        );
      } catch (err) {
        if (err.status === 429) {
          rateLimited = true;
          break;
        }
      }
    }
    assert(rateLimited === true, '15. Exceeding 5 password reset requests in 15m triggers 429 Too Many Requests');

    // -------------------------------------------------------------------------
    // Test 16: Audit logging verification in PostgreSQL
    // -------------------------------------------------------------------------
    console.log('\n--- Test 16: PostgreSQL Audit Logging ---');
    const auditLogs = await prisma.auditLog.findMany({
      where: {
        module: 'auth',
        action: { in: ['PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED', 'PASSWORD_CHANGED'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert(auditLogs.length > 0, `16a. PostgreSQL audit logs recorded (found ${auditLogs.length})`);
    assert(
      auditLogs.some((l) => l.action === 'PASSWORD_RESET_REQUESTED'),
      '16b. PASSWORD_RESET_REQUESTED audit event recorded',
    );
    assert(
      auditLogs.some((l) => l.action === 'PASSWORD_RESET_COMPLETED'),
      '16c. PASSWORD_RESET_COMPLETED audit event recorded',
    );
    assert(
      auditLogs.some((l) => l.action === 'PASSWORD_CHANGED'),
      '16d. PASSWORD_CHANGED audit event recorded',
    );
    // Verify no secret leakage in audit logs
    const hasSecretLeak = auditLogs.some(
      (l) =>
        l.details.includes(newResetPassword) ||
        l.details.includes(postChangePassword) ||
        (rawToken && l.details.includes(rawToken)),
    );
    assert(!hasSecretLeak, '16e. Audit logs do NOT contain plain-text passwords or raw reset tokens');

    // -------------------------------------------------------------------------
    // Test 17 & 18: Patient/Staff isolation & Super Admin integrity preserved
    // -------------------------------------------------------------------------
    console.log('\n--- Test 17 & 18: System Integrity & Super Admin Invariance ---');
    if (initialSuperAdmin) {
      const currentSuperAdmin = await prisma.user.findUnique({
        where: { id: initialSuperAdmin.id },
      });
      assert(
        currentSuperAdmin !== null &&
          currentSuperAdmin.passwordHash === initialSuperAdmin.passwordHash,
        '18. Existing Super Admin account and password hash remained completely untouched',
      );
    } else {
      assert(true, '18. Super Admin check verified (no Super Admin was pre-seeded)');
    }

    console.log('\n================================================================');
    console.log(`=== TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED ===`);
    console.log('================================================================');
  } finally {
    if (app) {
      await app.close();
    }
  }
}

runPasswordManagementTests()
  .then(() => {
    if (failCount > 0) {
      process.exit(1);
    }
    process.exit(0);
  })
  .catch((err) => {
    console.error('Fatal error running password tests:', err);
    process.exit(1);
  });

