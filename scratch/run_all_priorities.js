const { execSync } = require('child_process');
const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });

const suites = [
  'backend/test-priority1-billing.cjs',
  'backend/test-priority2-emergency.cjs',
  'backend/test-priority3-audit.cjs',
  'backend/test-priority4-hospitals.cjs',
  'backend/test-priority5-bloodbank.cjs',
  'backend/test-priority6-ambulance.cjs',
  'backend/test-priority7-ot.cjs',
  'backend/test-priority8-documents.cjs',
  'backend/test-priority9-notifications.cjs',
  'backend/test-priority10-insurance.cjs',
  'backend/test-priority11-dashboard.cjs',
];

const results = [];

console.log('================================================================');
console.log('=== RUNNING ALL 11 PRIORITY REGRESSION SUITES ===');
console.log('================================================================\n');

for (const suite of suites) {
  const name = path.basename(suite);
  console.log(`\n>>> Executing ${name}...`);
  try {
    const output = execSync(`node ${suite}`, {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });

    // Parse counts from output
    const totalMatch = output.match(/TOTAL (?:TESTS|ASSERTIONS):\s+(\d+)/i);
    const passedMatch = output.match(/PASSED:\s+(\d+)/i);
    const failedMatch = output.match(/FAILED:\s+(\d+)/i);

    const total = totalMatch ? parseInt(totalMatch[1], 10) : 0;
    const passed = passedMatch ? parseInt(passedMatch[1], 10) : 0;
    const failed = failedMatch ? parseInt(failedMatch[1], 10) : 0;

    results.push({ name, total, passed, failed, success: failed === 0 });
    console.log(`✅ ${name}: ${passed}/${total} passed (failed: ${failed})`);
  } catch (err) {
    console.error(`❌ ${name} failed with exit error:`);
    console.error(err.stdout || err.message);
    results.push({ name, total: 0, passed: 0, failed: 1, success: false, error: err.message });
  }
}

console.log('\n================================================================');
console.log('=== PRIORITY SUITES EXECUTION SUMMARY ===');
console.log('================================================================');
let grandTotal = 0;
let grandPassed = 0;
let grandFailed = 0;

results.forEach((r) => {
  grandTotal += r.total;
  grandPassed += r.passed;
  grandFailed += r.failed;
  console.log(`${r.name.padEnd(40)} | Passed: ${String(r.passed).padStart(3)} / ${String(r.total).padStart(3)} | Status: ${r.success ? 'PASS' : 'FAIL'}`);
});

console.log('----------------------------------------------------------------');
console.log(`GRAND TOTAL ASSERTIONS: ${grandTotal}`);
console.log(`GRAND TOTAL PASSED:     ${grandPassed}`);
console.log(`GRAND TOTAL FAILED:     ${grandFailed}`);
console.log('================================================================');

if (grandFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}

