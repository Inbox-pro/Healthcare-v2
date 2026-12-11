const fs = require('fs');
const path = require('path');

const RESTRICTIVE_LICENSES = [
  'GPL', 'AGPL', 'LGPL', 'SSPL', 'BUSL', 'BSL', 'CC-BY-NC', 'EUPL', 'OSL', 'MPL', 'CPAL'
];

function isRestrictive(licenseStr) {
  if (!licenseStr) return false;
  const upper = String(licenseStr).toUpperCase();
  return RESTRICTIVE_LICENSES.some(r => upper.includes(r));
}

function scanLicenses(nodeModulesDir, label) {
  const results = [];
  if (!fs.existsSync(nodeModulesDir)) return results;

  function walk(currentDir, depth = 0) {
    if (depth > 3) return;
    try {
      const items = fs.readdirSync(currentDir);
      for (const item of items) {
        if (item.startsWith('.')) continue;
        const full = path.join(currentDir, item);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
          if (item.startsWith('@')) {
            walk(full, depth + 1);
          } else {
            const pkgJsonPath = path.join(full, 'package.json');
            if (fs.existsSync(pkgJsonPath)) {
              try {
                const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
                let license = pkg.license;
                if (!license && pkg.licenses) {
                  license = Array.isArray(pkg.licenses) ? pkg.licenses.map(l => l.type || l).join(', ') : JSON.stringify(pkg.licenses);
                }
                if (isRestrictive(license)) {
                  results.push({
                    location: label,
                    name: pkg.name || item,
                    version: pkg.version,
                    license: license,
                    path: full.replace(/\\/g, '/')
                  });
                }
              } catch (e) {}
            }
          }
        }
      }
    } catch (e) {}
  }

  walk(nodeModulesDir);
  return results;
}

const backendLicenses = scanLicenses('backend/node_modules', 'backend');
const frontendLicenses = scanLicenses('frontend/node_modules', 'frontend');
const all = [...backendLicenses, ...frontendLicenses];

// Deduplicate by package name + version
const unique = [];
const seen = new Set();
for (const item of all) {
  const key = `${item.name}@${item.version}`;
  if (!seen.has(key)) {
    seen.add(key);
    unique.push(item);
  }
}

console.log(`=== RESTRICTIVE LICENSE SCAN RESULTS ===`);
console.log(`Total detected packages with copyleft/restrictive licenses: ${unique.length}`);
unique.forEach((u, idx) => {
  console.log(`${idx + 1}. [${u.license}] ${u.name}@${u.version} (${u.location})`);
});

