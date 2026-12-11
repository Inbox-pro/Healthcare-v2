const fs = require('fs');

const RESTRICTIVE_KEYWORDS = [
  'GPL', 'AGPL', 'LGPL', 'SSPL', 'BUSL', 'BSL', 'CC-BY-NC', 'EUPL', 'OSL', 'MPL', 'CPAL', 'SEE LICENSE IN LICENSE', 'UNLICENSED'
];

function isRestrictive(licenseStr) {
  if (!licenseStr) return false;
  const upper = String(licenseStr).toUpperCase();
  // Exclude permissive like MIT, Apache, BSD, ISC
  if (upper === 'MIT' || upper === 'APACHE-2.0' || upper === 'BSD-3-CLAUSE' || upper === 'BSD-2-CLAUSE' || upper === 'ISC' || upper === '0BSD' || upper === 'CC0-1.0') {
    return false;
  }
  return RESTRICTIVE_KEYWORDS.some(r => upper.includes(r));
}

function scanLockfile(file, label) {
  const results = [];
  if (!fs.existsSync(file)) return results;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const packages = data.packages || {};

  for (const [pkgPath, info] of Object.entries(packages)) {
    if (!pkgPath) continue; // root package
    let license = info.license;
    if (!license && info.licenses) {
      license = Array.isArray(info.licenses) ? info.licenses.map(l => l.type || l).join(', ') : JSON.stringify(info.licenses);
    }
    if (isRestrictive(license)) {
      results.push({
        source: label,
        packagePath: pkgPath,
        name: pkgPath.replace(/^.*node_modules\//, ''),
        version: info.version,
        license: license
      });
    }
  }
  return results;
}

const bLock = scanLockfile('backend/package-lock.json', 'backend');
const fLock = scanLockfile('frontend/package-lock.json', 'frontend');
const combined = [...bLock, ...fLock];

console.log(`=== LOCKFILE LICENSE AUDIT ===`);
console.log(`Total restrictive/non-permissive license instances: ${combined.length}`);

// Group by license type
const byLicense = {};
combined.forEach(c => {
  byLicense[c.license] = (byLicense[c.license] || 0) + 1;
});
console.log('\nBreakdown by License:');
console.table(byLicense);

console.log('\nList of packages:');
combined.forEach((c, idx) => {
  console.log(`${idx + 1}. [${c.license}] ${c.name}@${c.version} (${c.source})`);
});

