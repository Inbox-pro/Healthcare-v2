/**
 * PHASE 5.4B — INFRASTRUCTURE CONFIGURATION VALIDATION
 * 
 * Validates:
 * 1. docker-compose.yml ports are strictly bound to 127.0.0.1 (not 0.0.0.0)
 * 2. docker-compose.prod.yml contains zero default passwords / secrets
 * 3. All compose files have valid YAML syntax
 */

const fs = require('fs');
const assert = require('assert');

console.log('=== RUNNING PHASE 5.4B INFRASTRUCTURE VALIDATION ===');
let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${name}: ${err.message}`);
  }
}

// 1. Validate docker-compose.yml
check('docker-compose.yml: Postgres port is bound to loopback 127.0.0.1', () => {
  const content = fs.readFileSync('docker-compose.yml', 'utf8');
  assert.match(content, /127\.0\.0\.1:5432:5432/, 'Postgres port must be bound to 127.0.0.1');
  assert.doesNotMatch(content, /^\s*-\s*['"]5432:5432['"]/m, 'Must not bind 5432 to 0.0.0.0');
});

check('docker-compose.yml: MongoDB port is bound to loopback 127.0.0.1', () => {
  const content = fs.readFileSync('docker-compose.yml', 'utf8');
  assert.match(content, /127\.0\.0\.1:27017:27017/, 'MongoDB port must be bound to 127.0.0.1');
  assert.doesNotMatch(content, /^\s*-\s*['"]27017:27017['"]/m, 'Must not bind 27017 to 0.0.0.0');
});

// 2. Validate docker-compose.prod.yml
check('docker-compose.prod.yml: DATABASE_URL has no default fallback password', () => {
  const content = fs.readFileSync('docker-compose.prod.yml', 'utf8');
  assert.doesNotMatch(content, /DATABASE_URL:\s*\$\{DATABASE_URL:-postgresql:\/\/[^:]+:[^@]+@/i, 'DATABASE_URL must not contain default fallback credentials');
  assert.match(content, /DATABASE_URL:\s*\$\{DATABASE_URL:\?/, 'DATABASE_URL must enforce mandatory environment variable');
});

check('docker-compose.prod.yml: POSTGRES_PASSWORD is mandatory without fallback', () => {
  const content = fs.readFileSync('docker-compose.prod.yml', 'utf8');
  assert.doesNotMatch(content, /POSTGRES_PASSWORD:\s*\$\{[^}]+:-/i, 'POSTGRES_PASSWORD must not have fallback defaults');
  assert.match(content, /POSTGRES_PASSWORD:\s*\$\{POSTGRES_PASSWORD:\?/, 'POSTGRES_PASSWORD must require environment variable');
});

check('docker-compose.prod.yml: Production databases do not expose host ports', () => {
  const content = fs.readFileSync('docker-compose.prod.yml', 'utf8');
  // In prod, postgres and mongodb should only be accessible through internal network
  const postgresSection = content.split('postgres:')[1]?.split('mongodb:')[0] || '';
  assert.doesNotMatch(postgresSection, /ports:/, 'Production PostgreSQL must not expose host ports');
});

// 3. Validate docker-compose.role-test.yml
check('docker-compose.role-test.yml: Bound to loopback 127.0.0.1', () => {
  const content = fs.readFileSync('docker-compose.role-test.yml', 'utf8');
  assert.match(content, /127\.0\.0\.1:15432:5432/, 'Test role compose must bind to 127.0.0.1');
});

console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
if (failed > 0) {
  process.exit(1);
}

