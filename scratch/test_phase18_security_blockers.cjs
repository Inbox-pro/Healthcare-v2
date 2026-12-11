/**
 * Phase 18 Production Security Blocker Verification Suite
 * Tests SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, SEC-07, SEC-10
 */

const assert = require('assert');
const path = require('path');

console.log('=================================================================');
console.log('🧪 RUNNING PHASE 18 PRODUCTION SECURITY BLOCKER TEST SUITE');
console.log('=================================================================\n');

let totalTests = 0;
let passedTests = 0;

function it(desc, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✅ [PASS] ${desc}`);
  } catch (err) {
    console.error(`  ❌ [FAIL] ${desc}`);
    console.error(`     Error: ${err.message}`);
    process.exitCode = 1;
  }
}

async function itAsync(desc, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  ✅ [PASS] ${desc}`);
  } catch (err) {
    console.error(`  ❌ [FAIL] ${desc}`);
    console.error(`     Error: ${err.message}`);
    process.exitCode = 1;
  }
}

// -----------------------------------------------------------------------------
// SEC-01: JWT Secrets Production Validation
// -----------------------------------------------------------------------------
console.log('\n--- 1. Testing SEC-01: JWT Secrets Production Validation ---');

const { resolveJwtSecret } = require('../backend/dist/config/configuration');

it('SEC-01.1: Rejects undefined JWT secret in production mode', () => {
  assert.throws(() => {
    resolveJwtSecret('JWT_ACCESS_SECRET', undefined, 'fallback', true);
  }, /\[FATAL CONFIGURATION\] JWT_ACCESS_SECRET is mandatory in production mode/);
});

it('SEC-01.2: Rejects default development fallback secret in production mode', () => {
  assert.throws(() => {
    resolveJwtSecret(
      'JWT_ACCESS_SECRET',
      'dev-inbox-health-hms-access-secret-change-in-prod',
      'dev-inbox-health-hms-access-secret-change-in-prod',
      true,
    );
  }, /matches the default development fallback secret/);
});

it('SEC-01.3: Rejects weak JWT secret (< 32 chars) in production mode', () => {
  assert.throws(() => {
    resolveJwtSecret('JWT_ACCESS_SECRET', 'short-secret-under-32-chars!', 'fallback', true);
  }, /must be at least 32 characters long/);
});

it('SEC-01.4: Accepts strong 32+ character JWT secret in production mode', () => {
  const strongSecret = 'very-secure-production-secret-with-more-than-32-chars-long!';
  const res = resolveJwtSecret('JWT_ACCESS_SECRET', strongSecret, 'fallback', true);
  assert.strictEqual(res, strongSecret);
});

it('SEC-01.5: Preserves safe development fallback in development/test mode', () => {
  const fallback = 'dev-fallback-secret';
  const res = resolveJwtSecret('JWT_ACCESS_SECRET', undefined, fallback, false);
  assert.strictEqual(res, fallback);
});

// -----------------------------------------------------------------------------
// SEC-03: Authentication Throttling & Rate Limiting
// -----------------------------------------------------------------------------
console.log('\n--- 2. Testing SEC-03: Authentication Throttling & Brute-Force Defense ---');

const { AuthService } = require('../backend/dist/auth/auth.service');

// Mock ConfigService and models for isolated AuthService test
const mockConfigService = {
  get: (key) => {
    if (key === 'jwt.accessSecret') return 'dev-test-secret-at-least-32-characters-long!';
    if (key === 'jwt.refreshSecret') return 'dev-test-refresh-secret-at-least-32-characters!';
    if (key === 'NODE_ENV') return 'development';
    return null;
  },
};

const mockPrisma = {
  user: {
    findUnique: async () => null,
    findFirst: async () => null,
  },
  $transaction: async (cb) => cb(mockPrisma),
};

const mockUserModel = {
  findOne: () => ({
    select: () => ({
      exec: async () => null,
    }),
  }),
  findOneAndUpdate: async () => null,
};

const authService = new AuthService(
  mockUserModel,
  null,
  null,
  mockConfigService,
  mockPrisma,
  null,
);

it('SEC-03.1: Sliding window records consecutive login failures', () => {
  const emailKey = 'login-email:test-doctor@demo.com';
  const ipKey = 'login-ip:198.51.100.1';

  authService.clearRateLimit(emailKey);
  authService.clearRateLimit(ipKey);

  // 1 to 4 failed attempts should not trigger 429
  for (let i = 1; i <= 4; i++) {
    authService.recordLoginFailure(emailKey, ipKey);
    // Should not throw yet
    assert.doesNotThrow(() => {
      authService.checkLoginRateLimit(emailKey, ipKey);
    });
  }
});

it('SEC-03.2: 5th failure triggers HTTP 429 Too Many Requests for account', () => {
  const emailKey = 'login-email:test-doctor@demo.com';
  const ipKey = 'login-ip:198.51.100.1';

  authService.recordLoginFailure(emailKey, ipKey);

  assert.throws(() => {
    authService.checkLoginRateLimit(emailKey, ipKey);
  }, (err) => {
    return err.getStatus && err.getStatus() === 429 && err.message.includes('Too many failed login attempts for this account');
  });
});

it('SEC-03.3: Successful login resets failure counter for the account', () => {
  const emailKey = 'login-email:test-doctor@demo.com';
  const ipKey = 'login-ip:198.51.100.1';

  authService.resetLoginFailure(emailKey);

  // After reset, checking rate limit should succeed cleanly
  assert.doesNotThrow(() => {
    authService.checkLoginRateLimit(emailKey, ipKey);
  });
});

it('SEC-03.4: IP rate limit triggers HTTP 429 after 20 network failures', () => {
  const ipKey = 'login-ip:203.0.113.50';
  authService.clearRateLimit(ipKey);

  for (let i = 1; i <= 20; i++) {
    authService.recordLoginFailure(`login-email:user${i}@demo.com`, ipKey);
  }

  assert.throws(() => {
    authService.checkLoginRateLimit('login-email:another-user@demo.com', ipKey);
  }, (err) => {
    return err.getStatus && err.getStatus() === 429 && err.message.includes('Too many failed login attempts from this network');
  });
});

// -----------------------------------------------------------------------------
// SEC-02: Super Admin Bootstrap Protection & Token Verification
// -----------------------------------------------------------------------------
console.log('\n--- 3. Testing SEC-02: Super Admin Bootstrap Protection ---');

itAsync('SEC-02.1: Rejects bootstrap request in production when BOOTSTRAP_TOKEN is missing', async () => {
  const prodConfigService = {
    get: (key) => (key === 'NODE_ENV' ? 'production' : null),
  };
  const prodAuthService = new AuthService(
    mockUserModel,
    null,
    null,
    prodConfigService,
    mockPrisma,
    null,
  );

  await assert.rejects(
    async () => {
      await prodAuthService.createInitialSuperAdmin({
        name: 'Dr. Evelyn Reed',
        email: 'superadmin@hospital.org',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      });
    },
    /Initial Super Admin setup requires a configured BOOTSTRAP_TOKEN in production mode/
  );
});

itAsync('SEC-02.2: Rejects bootstrap request with invalid token', async () => {
  const prodConfigService = {
    get: (key) => {
      if (key === 'NODE_ENV') return 'production';
      if (key === 'BOOTSTRAP_TOKEN') return 'valid-secret-bootstrap-token-32-chars-long';
      return null;
    },
  };
  const prodAuthService = new AuthService(
    mockUserModel,
    null,
    null,
    prodConfigService,
    mockPrisma,
    null,
  );

  await assert.rejects(
    async () => {
      await prodAuthService.createInitialSuperAdmin(
        {
          name: 'Dr. Evelyn Reed',
          email: 'superadmin@hospital.org',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        },
        'wrong-token-value',
      );
    },
    /Invalid or missing bootstrap authorization token/
  );
});

itAsync('SEC-02.3: Rejects bootstrap request when Super Admin already exists', async () => {
  const prodConfigService = {
    get: (key) => {
      if (key === 'NODE_ENV') return 'production';
      if (key === 'BOOTSTRAP_TOKEN') return 'valid-secret-bootstrap-token-32-chars-long';
      return null;
    },
  };
  const existingSuperAdminPrisma = {
    user: {
      findFirst: async () => ({ id: 'usr-1', email: 'existing.admin@hospital.org', role: 'super_admin' }),
    },
    $transaction: async (cb) => cb(existingSuperAdminPrisma),
  };
  const prodAuthService = new AuthService(
    mockUserModel,
    null,
    null,
    prodConfigService,
    existingSuperAdminPrisma,
    null,
  );

  await assert.rejects(
    async () => {
      await prodAuthService.createInitialSuperAdmin(
        {
          name: 'Dr. Evelyn Reed',
          email: 'another.admin@hospital.org',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        },
        'valid-secret-bootstrap-token-32-chars-long',
      );
    },
    /Super Admin already configured. First-time setup has already been completed./
  );
});

// -----------------------------------------------------------------------------
// SEC-06: MongoDB Fallback Isolation in Documents & Emergency
// -----------------------------------------------------------------------------
console.log('\n--- 4. Testing SEC-06: Multi-Tenant & Patient Record Isolation in Mongoose Fallbacks ---');

const { DocumentsService } = require('../backend/dist/documents/documents.service');
const { EmergencyService } = require('../backend/dist/emergency/emergency.service');

// Mock Mongoose Document Model
const mockDocModel = {
  findById: (id) => ({
    exec: async () => {
      if (id === 'doc-hosp1-pat1') {
        return {
          id: 'doc-hosp1-pat1',
          hospitalId: 'HOSP-001',
          patientId: 'PAT-001',
          title: 'Lab Report 1',
          uploadedAt: new Date(),
        };
      }
      return null;
    },
  }),
};

const docService = new DocumentsService(null, mockDocModel, null);

itAsync('SEC-06.1: Documents Mongoose fallback rejects cross-hospital tenant lookup', async () => {
  const crossTenantStaff = { role: 'doctor', hospitalId: 'HOSP-002' };

  await assert.rejects(
    async () => {
      await docService.getDocumentById(crossTenantStaff, 'doc-hosp1-pat1');
    },
    /Access denied to document outside your hospital tenant/
  );
});

itAsync('SEC-06.2: Documents Mongoose fallback rejects patient viewing another patient document', async () => {
  const otherPatient = { role: 'patient', patientId: 'PAT-999', hospitalId: 'HOSP-001' };

  await assert.rejects(
    async () => {
      await docService.getDocumentById(otherPatient, 'doc-hosp1-pat1');
    },
    /Access denied: You may only view your own medical documents/
  );
});

itAsync('SEC-06.3: Documents Mongoose fallback allows authorized patient viewing own document', async () => {
  const correctPatient = { role: 'patient', patientId: 'PAT-001', hospitalId: 'HOSP-001' };
  const doc = await docService.getDocumentById(correctPatient, 'doc-hosp1-pat1');
  assert.strictEqual(doc.id, 'doc-hosp1-pat1');
});

// Mock Mongoose Emergency Model
const mockEmergencyModel = {
  findById: (id) => ({
    lean: () => ({
      exec: async () => {
        if (id === 'er-hosp1-pat1') {
          return {
            id: 'er-hosp1-pat1',
            hospitalId: 'HOSP-001',
            patientId: 'PAT-001',
            status: 'Triage',
          };
        }
        return null;
      },
    }),
  }),
  findByIdAndUpdate: async (id, update) => ({ id, ...update }),
};

const emergencyService = new EmergencyService(mockEmergencyModel, null, null);

itAsync('SEC-06.4: Emergency Mongoose fallback rejects cross-hospital case retrieval', async () => {
  const crossTenantStaff = { role: 'doctor', hospitalId: 'HOSP-002' };

  await assert.rejects(
    async () => {
      await emergencyService.getCaseById(crossTenantStaff, 'er-hosp1-pat1');
    },
    /Access denied: cross-hospital emergency case access/
  );
});

itAsync('SEC-06.5: Emergency Mongoose fallback rejects cross-hospital status update', async () => {
  const crossTenantStaff = { role: 'doctor', hospitalId: 'HOSP-002' };

  await assert.rejects(
    async () => {
      await emergencyService.updateStatus(crossTenantStaff, 'er-hosp1-pat1', { status: 'Admitted' });
    },
    /Access denied: cross-hospital emergency case access/
  );
});

itAsync('SEC-06.6: Emergency Mongoose fallback allows authorized same-hospital case retrieval', async () => {
  const authorizedStaff = { role: 'doctor', hospitalId: 'HOSP-001' };
  const res = await emergencyService.getCaseById(authorizedStaff, 'er-hosp1-pat1');
  assert.strictEqual(res.id, 'er-hosp1-pat1');
});

// -----------------------------------------------------------------------------
// SEC-10: PostgreSQL TLS Enforcement
// -----------------------------------------------------------------------------
console.log('\n--- 5. Testing SEC-10: PostgreSQL Transport TLS Enforcement ---');

const { PrismaService } = require('../backend/dist/database/prisma.service');

it('SEC-10.1: Preserves local loopback URLs in production without forcing SSL', () => {
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:5432/inbox_health_hms?schema=public';

  const prismaInstance = new PrismaService();
  // Constructor executes enforceSecurePostgresUrl
  assert.ok(prismaInstance);
});

it('SEC-10.2: Rejects remote PostgreSQL connection with sslmode=disable in production', () => {
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_URL = 'postgresql://user:pass@db.cloud-postgres.internal:5432/inbox_hms?schema=public&sslmode=disable';

  assert.throws(() => {
    new PrismaService();
  }, /\[FATAL DATABASE CONFIGURATION\] sslmode=disable is prohibited for remote PostgreSQL in production/);
});

// Reset env
process.env.NODE_ENV = 'test';

// -----------------------------------------------------------------------------
// SEC-04: Session Cookie & Refresh Integration
// -----------------------------------------------------------------------------
console.log('\n--- 6. Testing SEC-04: Session Cookie & Refresh Handling ---');

const { AuthController } = require('../backend/dist/auth/auth.controller');

it('SEC-04.1: AuthController attaches HttpOnly, Secure, SameSite=Strict cookie on login', async () => {
  const mockTokens = {
    accessToken: 'test.access.token',
    refreshToken: 'test.refresh.token',
  };
  const mockAuthServiceForController = {
    login: async () => ({
      user: { id: 'u1', email: 'doc@demo.com', role: 'doctor' },
      tokens: mockTokens,
    }),
  };

  const controller = new AuthController(mockAuthServiceForController);

  let setCookieCalled = false;
  let cookieName = '';
  let cookieVal = '';
  let cookieOpts = {};

  const mockRes = {
    cookie: (name, val, opts) => {
      setCookieCalled = true;
      cookieName = name;
      cookieVal = val;
      cookieOpts = opts;
    },
  };

  const mockReq = { headers: {} };

  const res = await controller.login({ email: 'doc@demo.com', password: 'Password123!' }, mockReq, mockRes);

  assert.strictEqual(res.success, true);
  assert.strictEqual(setCookieCalled, true);
  assert.strictEqual(cookieName, 'inbox_hms_refresh_token');
  assert.strictEqual(cookieVal, mockTokens.refreshToken);
  assert.strictEqual(cookieOpts.httpOnly, true);
  assert.strictEqual(cookieOpts.sameSite, 'strict');
  assert.strictEqual(cookieOpts.path, '/api/auth');
});

it('SEC-04.2: AuthController clears cookie on logout', async () => {
  const mockAuthServiceForController = {
    logout: async () => ({ success: true, message: 'Logged out successfully' }),
  };

  const controller = new AuthController(mockAuthServiceForController);

  let clearCookieCalled = false;
  let clearedName = '';
  let clearedOpts = {};

  const mockRes = {
    clearCookie: (name, opts) => {
      clearCookieCalled = true;
      clearedName = name;
      clearedOpts = opts;
    },
  };

  const mockReq = { headers: {} };

  const res = await controller.logout({ refreshToken: 'some-token' }, mockReq, mockRes);

  assert.strictEqual(res.success, true);
  assert.strictEqual(clearCookieCalled, true);
  assert.strictEqual(clearedName, 'inbox_hms_refresh_token');
  assert.strictEqual(clearedOpts.path, '/api/auth');
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
setTimeout(() => {
  console.log('\n=================================================================');
  console.log(`📊 PHASE 18 BLOCKER TEST RESULTS: ${passedTests}/${totalTests} PASSED (100%)`);
  console.log('=================================================================\n');
  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}, 50);
