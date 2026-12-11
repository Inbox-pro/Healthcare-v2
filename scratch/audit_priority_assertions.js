const fs = require('fs');
const path = require('path');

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

for (const s of suites) {
  const content = fs.readFileSync(path.resolve(s), 'utf8');
  console.log(`\n=== ${s} ===`);
  const lines = content.split('\n');
  let testNum = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.includes('recordResult') || l.includes('assert(') || l.includes('verify(') || l.includes('console.log(\'  ✅ PASS:') || l.includes('console.log(\'✅ [')) {
      console.log(`  L${i + 1}: ${l.trim()}`);
    }
  }
}

