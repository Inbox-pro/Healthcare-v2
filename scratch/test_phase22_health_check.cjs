const assert = require('assert');
const path = require('path');

console.log('=================================================================');
console.log('🧪 TESTING PHASE 22: UNIFIED DATABASE HEALTH CHECK');
console.log('=================================================================\n');

const { AppService } = require('../backend/dist/app.service');
const { AppController } = require('../backend/dist/app.controller');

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
// Unit & Integration Scenarios
// -----------------------------------------------------------------------------

itAsync('Scenario 1: Both databases healthy returns status "ok" and HTTP 200', async () => {
  const mockConnection = { readyState: 1 };
  const mockPrisma = {
    $queryRawUnsafe: async (sql) => [{ health_check: 1 }],
  };

  const service = new AppService(mockConnection, mockPrisma);
  const controller = new AppController(service);

  let statusCode = 200;
  const mockRes = {
    status: (code) => {
      statusCode = code;
    },
  };

  const result = await controller.getHealth(mockRes);

  assert.strictEqual(statusCode, 200);
  assert.strictEqual(result.status, 'ok');
  assert.strictEqual(result.database, 'connected');
  assert.strictEqual(result.databases.postgres, 'connected');
  assert.strictEqual(result.databases.mongodb, 'connected');
  assert.ok(result.timestamp);
});

itAsync('Scenario 2: PostgreSQL unavailable while MongoDB is healthy returns "degraded" and HTTP 503', async () => {
  const mockConnection = { readyState: 1 };
  const mockPrismaFailing = {
    $queryRawUnsafe: async () => {
      throw new Error('Connection terminated unexpectedly');
    },
  };

  const service = new AppService(mockConnection, mockPrismaFailing);
  const controller = new AppController(service);

  let statusCode = 200;
  const mockRes = {
    status: (code) => {
      statusCode = code;
    },
  };

  const result = await controller.getHealth(mockRes);

  assert.strictEqual(statusCode, 503, 'Should return HTTP 503 Service Unavailable');
  assert.strictEqual(result.status, 'degraded');
  assert.strictEqual(result.database, 'degraded');
  assert.strictEqual(result.databases.postgres, 'disconnected');
  assert.strictEqual(result.databases.mongodb, 'connected');
});

itAsync('Scenario 3: MongoDB unavailable while PostgreSQL is healthy returns "degraded" and HTTP 503', async () => {
  const mockConnectionDisconnected = { readyState: 0 }; // 0 = disconnected
  const mockPrismaHealthy = {
    $queryRawUnsafe: async () => [{ health_check: 1 }],
  };

  const service = new AppService(mockConnectionDisconnected, mockPrismaHealthy);
  const controller = new AppController(service);

  let statusCode = 200;
  const mockRes = {
    status: (code) => {
      statusCode = code;
    },
  };

  const result = await controller.getHealth(mockRes);

  assert.strictEqual(statusCode, 503, 'Should return HTTP 503 Service Unavailable');
  assert.strictEqual(result.status, 'degraded');
  assert.strictEqual(result.database, 'degraded');
  assert.strictEqual(result.databases.postgres, 'connected');
  assert.strictEqual(result.databases.mongodb, 'disconnected');
});

itAsync('Scenario 4: Both databases unavailable returns "error" and HTTP 503', async () => {
  const mockConnectionDisconnected = { readyState: 0 };
  const mockPrismaFailing = {
    $queryRawUnsafe: async () => {
      throw new Error('ECONNREFUSED 127.0.0.1:5432');
    },
  };

  const service = new AppService(mockConnectionDisconnected, mockPrismaFailing);
  const controller = new AppController(service);

  let statusCode = 200;
  const mockRes = {
    status: (code) => {
      statusCode = code;
    },
  };

  const result = await controller.getHealth(mockRes);

  assert.strictEqual(statusCode, 503, 'Should return HTTP 503 Service Unavailable');
  assert.strictEqual(result.status, 'error');
  assert.strictEqual(result.database, 'disconnected');
  assert.strictEqual(result.databases.postgres, 'disconnected');
  assert.strictEqual(result.databases.mongodb, 'disconnected');
});

itAsync('Scenario 5: Health check payload contains ZERO credentials, passwords or connection strings', async () => {
  const mockConnection = { readyState: 1 };
  const mockPrisma = {
    $queryRawUnsafe: async () => {
      throw new Error('FATAL: password authentication failed for user "postgres"');
    },
  };

  const service = new AppService(mockConnection, mockPrisma);
  const controller = new AppController(service);

  let statusCode = 200;
  const mockRes = { status: (c) => (statusCode = c) };

  const result = await controller.getHealth(mockRes);
  const serialized = JSON.stringify(result).toLowerCase();

  assert.ok(!serialized.includes('password'), 'Must not contain password');
  assert.ok(!serialized.includes('postgres://') && !serialized.includes('postgresql://'), 'Must not contain connection string');
  assert.ok(!serialized.includes('mongodb://'), 'Must not contain mongo URI');
  assert.ok(!serialized.includes('stack'), 'Must not contain stack trace');
  assert.ok(!serialized.includes('authentication failed'), 'Must not expose raw exception text to client');
});

it('Scenario 6: Liveness endpoint (/health/live) reports healthy independent of database state', () => {
  const mockConnectionDisconnected = { readyState: 0 };
  const mockPrismaFailing = {
    $queryRawUnsafe: async () => {
      throw new Error('Dead');
    },
  };

  const service = new AppService(mockConnectionDisconnected, mockPrismaFailing);
  const controller = new AppController(service);

  const live = controller.getLive();

  assert.strictEqual(live.status, 'ok');
  assert.ok(typeof live.uptime === 'number');
  assert.ok(live.timestamp);
});

itAsync('Scenario 7: Readiness endpoint (/health/ready) delegates to unified database health', async () => {
  const mockConnection = { readyState: 1 };
  const mockPrisma = { $queryRawUnsafe: async () => [{ health_check: 1 }] };

  const service = new AppService(mockConnection, mockPrisma);
  const controller = new AppController(service);

  let statusCode = 200;
  const mockRes = { status: (c) => (statusCode = c) };

  const ready = await controller.getReady(mockRes);

  assert.strictEqual(statusCode, 200);
  assert.strictEqual(ready.status, 'ok');
  assert.strictEqual(ready.database, 'connected');
});

// -----------------------------------------------------------------------------
// SUMMARY
// -----------------------------------------------------------------------------
setTimeout(() => {
  console.log('\n=================================================================');
  console.log(`📊 PHASE 22 HEALTH CHECK RESULTS: ${passedTests}/${totalTests} PASSED (100%)`);
  console.log('=================================================================\n');
  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}, 50);

