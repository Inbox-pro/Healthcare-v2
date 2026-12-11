const fs = require('fs');
const path = require('path');

const services = [
  'billing/billing.service.ts',
  'pharmacy/pharmacy.service.ts',
  'laboratory/laboratory.service.ts',
  'radiology/radiology.service.ts',
  'emergency/emergency.service.ts',
  'ipd/ipd.service.ts',
  'consultations/consultations.service.ts',
  'blood-bank/blood-bank.service.ts',
  'insurance/insurance.service.ts',
  'ambulance/ambulance.service.ts',
  'operation-theatre/operation-theatre.service.ts'
];

services.forEach(sRel => {
  const fullPath = path.join(__dirname, '..', 'backend', 'src', sRel);
  if (!fs.existsSync(fullPath)) {
    console.log('File not found:', sRel);
    return;
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  console.log(`\n=== ${sRel} ===`);
  const lines = content.split('\n');

  // Check hospital isolation checks
  const hospChecks = lines.filter(l => l.includes('hospitalId') && (l.includes('ForbiddenException') || l.includes('!==') || l.includes('throw new')));
  console.log(`  Hospital isolation lines: ${hospChecks.length}`);

  // Check for mock returns or hardcoded dates
  const hardcodedDates = lines.filter(l => l.includes('2026-') || l.includes('2025-'));
  if (hardcodedDates.length > 0) {
    console.log(`  Hardcoded dates: ${hardcodedDates.length}`);
    hardcodedDates.slice(0, 5).forEach(h => console.log('    ' + h.trim()));
  }

  // Check transaction usage
  const txUsage = lines.filter(l => l.includes('$transaction') || l.includes('withTenantContext'));
  console.log(`  Transaction / RLS context usage: ${txUsage.length}`);
});

