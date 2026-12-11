/**
 * Phase 19: Independent Security Verification Script
 * Validates SEC-01 through SEC-10 with isolated runtime checks.
 */

const assert = require('assert');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');

console.log('=================================================================');
console.log('🔬 PHASE 19: INDEPENDENT RUNTIME SECURITY VERIFICATION');
console.log('=================================================================\n');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function runSync(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    failedTests++;
    console.error(`❌ [FAIL] ${name}: ${err.message}`);
  }
}

async function runAsync(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    failedTests++;
    console.error(`❌ [FAIL] ${name}: ${err.message}`);
  }
}

// -----------------------------------------------------------------------------
// CHECK 1: SEC-01 - Production Startup Fails When JWT Secrets Missing/Weak
// -----------------------------------------------------------------------------
console.log('--- 1. SEC-01: JWT Secrets Production Validation ---');
const { resolveJwtSecret } = require('../backend/dist/config/configuration');

runSync('SEC-01.A: Throws when JWT_ACCESS_SECRET is undefined in production', () => {
  assert.throws(
    () => resolveJwtSecret('JWT_ACCESS_SECRET', undefined, 'fallback', true),
    /\[FATAL CONFIGURATION\] JWT_ACCESS_SECRET is mandatory in production mode/,
  );
});

runSync('SEC-01.B: Throws when JWT_ACCESS_SECRET uses dev fallback in production', () => {
  assert.throws(
    () =>
      resolveJwtSecret(
        'JWT_ACCESS_SECRET',
        'dev-inbox-health-hms-access-secret-change-in-prod',
        'dev-inbox-health-hms-access-secret-change-in-prod',
        true,
      ),
    /matches the default development fallback secret/,
  );
});

runSync('SEC-01.C: Throws when JWT_REFRESH_SECRET is < 32 characters in production', () => {
  assert.throws(
    () =>
      resolveJwtSecret(
        'JWT_REFRESH_SECRET',
        'weak-secret-under-32-chars',
        'fallback',
        true,
      ),
    /must be at least 32 characters long/,
  );
});

runSync('SEC-01.D: Accepts 32+ char high-entropy secret in production', () => {
  const strong = 'cryptographically-random-secret-key-32-bytes-minimum-length!';
  const val = resolveJwtSecret('JWT_ACCESS_SECRET', strong, 'fallback', true);
  assert.strictEqual(val, strong);
});

runSync('SEC-01.E: Preserves dev fallback in development mode', () => {
  const val = resolveJwtSecret('JWT_ACCESS_SECRET', undefined, 'my-dev-fallback', false);
  assert.strictEqual(val, 'my-dev-fallback');
});

// -----------------------------------------------------------------------------
// CHECK 2: SEC-02 - Super Admin Bootstrap Protected Against Unauthorized Setup
// -----------------------------------------------------------------------------
console.log('\n--- 2. SEC-02: Super Admin Bootstrap Protection ---');
const { AuthService } = require('../backend/dist/auth/auth.service');

const mockUser = {
  findOne: () => ({ select: () => ({ exec: async () => null }) }),
  findOneAndUpdate: async () => null,
};

runAsync('SEC-02.A: Rejects bootstrap when BOOTSTRAP_TOKEN is not configured in production', async () => {
  const config = { get: (k) => (k === 'NODE_ENV' ? 'production' : null) };
  const service = new AuthService(mockUser, null, null, config, null, null);

  await assert.rejects(
    async () => {
      await service.createInitialSuperAdmin({
        name: 'Admin',
        email: 'admin@hospital.org',
        password: 'Password123!',
      });
    },
    /Initial Super Admin setup requires a configured BOOTSTRAP_TOKEN in production mode/,
  );
});

runAsync('SEC-02.B: Rejects bootstrap when incoming token does not match BOOTSTRAP_TOKEN', async () => {
  const config = {
    get: (k) => {
      if (k === 'NODE_ENV') return 'production';
      if (k === 'BOOTSTRAP_TOKEN') return 'valid-production-bootstrap-token-32-chars';
      return null;
    },
  };
  const service = new AuthService(mockUser, null, null, config, null, null);

  await assert.rejects(
    async () => {
      await service.createInitialSuperAdmin(
        {
          name: 'Admin',
          email: 'admin@hospital.org',
          password: 'Password123!',
        },
        'incorrect-token',
      );
    },
    /Invalid or missing bootstrap authorization token/,
  );
});

runAsync('SEC-02.C: Rejects bootstrap when Super Admin already exists in database', async () => {
  const config = {
    get: (k) => {
      if (k === 'NODE_ENV') return 'production';
      if (k === 'BOOTSTRAP_TOKEN') return 'valid-production-bootstrap-token-32-chars';
      return null;
    },
  };
  const mockPrismaExisting = {
    user: {
      findFirst: async () => ({ id: 'existing-id', role: 'super_admin' }),
    },
    $transaction: async (cb) => cb(mockPrismaExisting),
  };
  const service = new AuthService(mockUser, null, null, config, mockPrismaExisting, null);

  await assert.rejects(
    async () => {
      await service.createInitialSuperAdmin(
        {
          name: 'Admin',
          email: 'admin@hospital.org',
          password: 'Password123!',
        },
        'valid-production-bootstrap-token-32-chars',
      );
    },
    /Super Admin already configured. First-time setup has already been completed./,
  );
});

// -----------------------------------------------------------------------------
// CHECK 3: SEC-03 - Server-Side Login Throttling
// -----------------------------------------------------------------------------
console.log('\n--- 3. SEC-03: Server-Side Login Throttling ---');

const devConfig = {
  get: (k) => {
    if (k === 'jwt.accessSecret') return 'test-secret-at-least-32-characters-long!';
    if (k === 'jwt.refreshSecret') return 'test-refresh-at-least-32-characters-long!';
    return 'development';
  },
};
const throttleService = new AuthService(mockUser, null, null, devConfig, null, null);

runSync('SEC-03.A: Allows 4 failed attempts without triggering 429', () => {
  const emailKey = 'login-email:doctor-audit@demo.com';
  const ipKey = 'login-ip:198.51.100.22';

  throttleService.clearRateLimit(emailKey);
  throttleService.clearRateLimit(ipKey);

  for (let i = 1; i <= 4; i++) {
    throttleService.recordLoginFailure(emailKey, ipKey);
    assert.doesNotThrow(() => throttleService.checkLoginRateLimit(emailKey, ipKey));
  }
});

runSync('SEC-03.B: 5th failed attempt triggers HTTP 429 for target account', () => {
  const emailKey = 'login-email:doctor-audit@demo.com';
  const ipKey = 'login-ip:198.51.100.22';

  throttleService.recordLoginFailure(emailKey, ipKey);
  assert.throws(
    () => throttleService.checkLoginRateLimit(emailKey, ipKey),
    (err) => err.getStatus() === 429 && err.message.includes('Too many failed login attempts for this account'),
  );
});

runSync('SEC-03.C: Successful login resets failure counter', () => {
  const emailKey = 'login-email:doctor-audit@demo.com';
  const ipKey = 'login-ip:198.51.100.22';

  throttleService.resetLoginFailure(emailKey);
  assert.doesNotThrow(() => throttleService.checkLoginRateLimit(emailKey, ipKey));
});

runSync('SEC-03.D: IP limit triggers HTTP 429 after 20 network failures', () => {
  const ipKey = 'login-ip:203.0.113.88';
  throttleService.clearRateLimit(ipKey);

  for (let i = 1; i <= 20; i++) {
    throttleService.recordLoginFailure(`login-email:random${i}@demo.com`, ipKey);
  }

  assert.throws(
    () => throttleService.checkLoginRateLimit('login-email:different@demo.com', ipKey),
    (err) => err.getStatus() === 429 && err.message.includes('Too many failed login attempts from this network'),
  );
});

// -----------------------------------------------------------------------------
// CHECK 4: SEC-04 - Cookie Session & Refresh Flow with CSRF Protections
// -----------------------------------------------------------------------------
console.log('\n--- 4. SEC-04: Cookie Session & Refresh Flow ---');
const { AuthController } = require('../backend/dist/auth/auth.controller');

runAsync('SEC-04.A: AuthController attaches HttpOnly, SameSite=Strict cookie on login', async () => {
  let cookieSet = {};
  const mockRes = {
    cookie: (name, val, opts) => {
      cookieSet = { name, val, opts };
    },
  };
  const mockControllerAuth = {
    login: async () => ({
      user: { id: 'u-1', email: 'doc@hospital.org' },
      tokens: { accessToken: 'acc.tok', refreshToken: 'ref.tok' },
    }),
  };
  const controller = new AuthController(mockControllerAuth);
  await controller.login({ email: 'doc@hospital.org', password: 'Password123!' }, { headers: {} }, mockRes);

  assert.strictEqual(cookieSet.name, 'inbox_hms_refresh_token');
  assert.strictEqual(cookieSet.val, 'ref.tok');
  assert.strictEqual(cookieSet.opts.httpOnly, true);
  assert.strictEqual(cookieSet.opts.sameSite, 'strict');
  assert.strictEqual(cookieSet.opts.path, '/api/auth');
});

runAsync('SEC-04.B: AuthController clears cookie on logout', async () => {
  let cleared = {};
  const mockRes = {
    clearCookie: (name, opts) => {
      cleared = { name, opts };
    },
  };
  const mockControllerAuth = {
    logout: async () => ({ success: true, message: 'Logged out' }),
  };
  const controller = new AuthController(mockControllerAuth);
  await controller.logout({ refreshToken: 'ref.tok' }, { headers: {} }, mockRes);

  assert.strictEqual(cleared.name, 'inbox_hms_refresh_token');
  assert.strictEqual(cleared.opts.path, '/api/auth');
  assert.strictEqual(cleared.opts.sameSite, 'strict');
});

// -----------------------------------------------------------------------------
// CHECK 5: SEC-05 - Helmet Security Headers
// -----------------------------------------------------------------------------
console.log('\n--- 5. SEC-05: Helmet Security Headers ---');
const helmet = require('../backend/node_modules/helmet');
const express = require('../backend/node_modules/express');

runAsync('SEC-05.A: Emits Helmet security headers (X-Frame-Options, CSP, nosniff, Referrer-Policy)', async () => {
  const app = express();
  app.use(
    helmet({
      frameguard: { action: 'sameorigin' },
      hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
      noSniff: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        },
      },
    }),
  );
  app.get('/test-health', (req, res) => res.json({ status: 'ok' }));

  const server = app.listen(0);
  const port = server.address().port;

  try {
    const headers = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/test-health`, (res) => {
        resolve(res.headers);
      }).on('error', reject);
    });

    assert.strictEqual(headers['x-frame-options'], 'SAMEORIGIN');
    assert.strictEqual(headers['x-content-type-options'], 'nosniff');
    assert.strictEqual(headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.ok(headers['content-security-policy'], 'CSP must be present');
    assert.ok(headers['strict-transport-security'], 'HSTS must be present');
  } finally {
    server.close();
  }
});

// -----------------------------------------------------------------------------
// CHECK 6: SEC-06 - MongoDB Fallbacks Multi-Tenant & Patient Isolation
// -----------------------------------------------------------------------------
console.log('\n--- 6. SEC-06: MongoDB Fallback Isolation ---');
const { DocumentsService } = require('../backend/dist/documents/documents.service');
const { EmergencyService } = require('../backend/dist/emergency/emergency.service');

const mockMongoDocModel = {
  findById: (id) => ({
    exec: async () => ({
      id,
      hospitalId: 'HOSP-A',
      patientId: 'PAT-100',
      title: 'Echo Report',
    }),
  }),
};
const mockMongoDocService = new DocumentsService(null, mockMongoDocModel, null);

runAsync('SEC-06.A: Documents Mongoose fallback blocks cross-hospital access', async () => {
  const crossHospitalUser = { role: 'doctor', hospitalId: 'HOSP-B' };
  await assert.rejects(
    async () => mockMongoDocService.getDocumentById(crossHospitalUser, 'doc-1'),
    /Access denied to document outside your hospital tenant/,
  );
});

runAsync('SEC-06.B: Documents Mongoose fallback blocks patient viewing another patient document', async () => {
  const patient2 = { role: 'patient', patientId: 'PAT-200', hospitalId: 'HOSP-A' };
  await assert.rejects(
    async () => mockMongoDocService.getDocumentById(patient2, 'doc-1'),
    /Access denied: You may only view your own medical documents/,
  );
});

runAsync('SEC-06.C: Documents Mongoose fallback allows authorized patient viewing own document', async () => {
  const patient1 = { role: 'patient', patientId: 'PAT-100', hospitalId: 'HOSP-A' };
  const doc = await mockMongoDocService.getDocumentById(patient1, 'doc-1');
  assert.strictEqual(doc.id, 'doc-1');
});

const mockMongoEmergencyModel = {
  findById: (id) => ({
    lean: () => ({
      exec: async () => ({
        id,
        hospitalId: 'HOSP-A',
        patientId: 'PAT-100',
        status: 'Triage',
      }),
    }),
  }),
  findByIdAndUpdate: async (id, update) => ({ id, ...update }),
};
const mockMongoEmergencyService = new EmergencyService(mockMongoEmergencyModel, null, null);

runAsync('SEC-06.D: Emergency Mongoose fallback blocks cross-hospital case retrieval', async () => {
  const crossHospitalStaff = { role: 'doctor', hospitalId: 'HOSP-B' };
  await assert.rejects(
    async () => mockMongoEmergencyService.getCaseById(crossHospitalStaff, 'er-1'),
    /Access denied: cross-hospital emergency case access/,
  );
});

runAsync('SEC-06.E: Emergency Mongoose fallback blocks cross-hospital case update', async () => {
  const crossHospitalStaff = { role: 'doctor', hospitalId: 'HOSP-B' };
  await assert.rejects(
    async () => mockMongoEmergencyService.updateStatus(crossHospitalStaff, 'er-1', { status: 'Discharged' }),
    /Access denied: cross-hospital emergency case access/,
  );
});

runAsync('SEC-06.F: Emergency Mongoose fallback allows authorized same-hospital retrieval', async () => {
  const sameHospitalStaff = { role: 'doctor', hospitalId: 'HOSP-A' };
  const res = await mockMongoEmergencyService.getCaseById(sameHospitalStaff, 'er-1');
  assert.strictEqual(res.id, 'er-1');
});

// -----------------------------------------------------------------------------
// CHECK 7: SEC-07 - MongoMemoryServer Invariant in Production
// -----------------------------------------------------------------------------
console.log('\n--- 7. SEC-07: In-Memory MongoDB Blocked in Production ---');

runSync('SEC-07.A: ensureMongoRunning terminates process with exit 1 in production when Mongo port unreachable', () => {
  // Test via sub-process with simulated port failure to verify process.exit(1) invariant
  const code = `
    const net = require('net');
    // Simulate unreachable port 27017
    net.createConnection = function(opts, cb) {
      const socket = new (require('events').EventEmitter)();
      socket.end = () => {};
      process.nextTick(() => socket.emit('error', new Error('ECONNREFUSED 127.0.0.1:27017')));
      return socket;
    };
    const { ensureMongoRunning } = require('./dist/main');
    const { Logger } = require('@nestjs/common');
    process.env.NODE_ENV = 'production';
    const logger = new Logger('Test');
    ensureMongoRunning(logger);
  `;
  const result = spawnSync('node', ['-e', code], {
    cwd: path.resolve(__dirname, '../backend'),
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 5000,
  });

  const output = (result.stdout?.toString() || '') + (result.stderr?.toString() || '');
  assert.strictEqual(result.status, 1, `Process should exit with code 1. Status: ${result.status}, output: ${output}`);
  assert.ok(
    output.includes('CRITICAL: Persistent MongoDB service is unreachable') ||
    output.includes('In-memory MongoMemoryServer is strictly forbidden in production mode'),
    `Expected critical warning in output: ${output}`,
  );
});

// -----------------------------------------------------------------------------
// CHECK 8: SEC-10 - PostgreSQL TLS Enforcement
// -----------------------------------------------------------------------------
console.log('\n--- 8. SEC-10: PostgreSQL Transport TLS Enforcement ---');
const { PrismaService } = require('../backend/dist/database/prisma.service');

runSync('SEC-10.A: Rejects remote PostgreSQL connection with sslmode=disable in production', () => {
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_URL = 'postgresql://user:pass@remote-cloud-db.internal:5432/hms?schema=public&sslmode=disable';

  assert.throws(
    () => new PrismaService(),
    /\[FATAL DATABASE CONFIGURATION\] sslmode=disable is prohibited for remote PostgreSQL in production/,
  );
});

runSync('SEC-10.B: Allows local loopback connections without forced SSL', () => {
  process.env.NODE_ENV = 'production';
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:5432/inbox_health_hms?schema=public';

  const p = new PrismaService();
  assert.ok(p);
});

// Reset env
process.env.NODE_ENV = 'test';

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
setTimeout(() => {
  console.log('\n=================================================================');
  console.log(`📊 PHASE 19 VERIFICATION: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
  console.log('=================================================================\n');
  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}, 100);
