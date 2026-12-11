const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(full));
    } else if (file.endsWith('.service.ts')) {
      results.push(full);
    }
  });
  return results;
}

const services = walk(path.join(__dirname, '..', 'backend', 'src'));

console.log('Auditing', services.length, 'services for tenant scoping and IDOR guards...');

const findings = [];

services.forEach(s => {
  const content = fs.readFileSync(s, 'utf8');
  const rel = path.relative(path.join(__dirname, '..'), s);

  // Check if service handles data that is tenant-scoped
  const hasHospitalId = content.includes('hospitalId');
  const hasCurrentUser = content.includes('currentUser') || content.includes('user: any');

  // Check findOne / getById methods
  const methods = content.match(/async\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)/g) || [];
  methods.forEach(m => {
    // If method takes an id but does not take currentUser or user
    if ((m.includes('ById') || m.includes('findOne') || m.includes('update') || m.includes('delete') || m.includes('remove')) &&
        m.includes('id:') && !m.includes('User') && !m.includes('user') && !m.includes('actor')) {
      findings.push({ service: rel, method: m, type: 'MISSING_ACTOR_CONTEXT_IN_METHOD' });
    }
  });
});

console.log(`Found ${findings.length} methods missing user context:`);
findings.forEach(f => console.log(`  [${f.service}] ${f.method}`));

