const { spawnSync } = require('child_process');
const path = require('path');

const suites = [
  { name: 'Priority 1: Billing & Invoices', file: 'test-priority1-billing.cjs' },
  { name: 'Priority 2: Emergency & Trauma', file: 'test-priority2-emergency.cjs' },
  { name: 'Priority 3: Audit Logs', file: 'test-priority3-audit.cjs' },
  { name: 'Priority 4: Hospitals & Settings', file: 'test-priority4-hospitals.cjs' },
  { name: 'Priority 5: Blood Bank', file: 'test-priority5-bloodbank.cjs' },
  { name: 'Priority 6: Ambulances', file: 'test-priority6-ambulance.cjs' },
  { name: 'Priority 7: Operation Theatre', file: 'test-priority7-ot.cjs' },
  { name: 'Priority 8: Documents', file: 'test-priority8-documents.cjs' },
  { name: 'Priority 9: Notifications', file: 'test-priority9-notifications.cjs' },
  { name: 'Priority 10: Insurance & Claims', file: 'test-priority10-insurance.cjs' },
  { name: 'Priority 11: Dashboard & KPIs', file: 'test-priority11-dashboard.cjs' },
];

console.log('========================================================================');
console.log('  EXECUTING FULL REGRESSION AUDIT: ALL 11 PRIORITY SUITES');
console.log('========================================================================\n');

const results = [];
let grandTotalTests = 0;
let grandTotalPassed = 0;
let grandTotalFailed = 0;

for (const suite of suites) {
  process.stdout.write(`Running ${suite.name} (${suite.file})... `);
  const startTime = Date.now();
  const proc = spawnSync('node', [suite.file], {
    cwd: __dirname,
    encoding: 'utf8',
    timeout: 60000,
  });
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);

  const output = (proc.stdout || '') + '\n' + (proc.stderr || '');

  // Extract totals using regex patterns found in each script
  let total = 0;
  let passed = 0;
  let failed = 0;

  const totalMatch = output.match(/TOTAL TESTS:\s*(\d+)/i);
  const passedMatch = output.match(/PASSED:\s*(\d+)/i);
  const failedMatch = output.match(/FAILED:\s*(\d+)/i);

  if (totalMatch) total = parseInt(totalMatch[1], 10);
  if (passedMatch) passed = parseInt(passedMatch[1], 10);
  if (failedMatch) failed = parseInt(failedMatch[1], 10);

  const isSuccess = proc.status === 0 && failed === 0;

  results.push({
    name: suite.name,
    file: suite.file,
    exitCode: proc.status,
    total,
    passed,
    failed,
    duration: `${duration}s`,
    success: isSuccess,
  });

  grandTotalTests += total;
  grandTotalPassed += passed;
  grandTotalFailed += failed;

  if (isSuccess) {
    console.log(`✅ PASSED (${passed}/${total} in ${duration}s)`);
  } else {
    console.log(`❌ FAILED (Exit: ${proc.status}, ${failed} failed in ${duration}s)`);
    console.log('--- STDERR/OUTPUT ---');
    console.log(output.slice(-800));
  }
}

console.log('\n========================================================================');
console.log('  AUDIT RESULTS SUMMARY TABLE');
console.log('========================================================================');
console.table(
  results.map((r) => ({
    Suite: r.name,
    File: r.file,
    'Exit Code': r.exitCode,
    Total: r.total,
    Passed: r.passed,
    Failed: r.failed,
    Duration: r.duration,
    Status: r.success ? 'PASSED' : 'FAILED',
  }))
);

console.log('------------------------------------------------------------------------');
console.log(`GRAND TOTALS: ${grandTotalTests} tests | ${grandTotalPassed} passed | ${grandTotalFailed} failed`);
console.log('------------------------------------------------------------------------\n');

if (grandTotalFailed === 0 && results.every((r) => r.success)) {
  console.log('🎉 ALL 11 PRIORITY TEST SUITES VERIFIED AND 100% PASSING!');
  process.exit(0);
} else {
  console.error('❌ REGRESSION DETECTED IN PRIORITY SUITES');
  process.exit(1);
}

