const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('=== PHASE 5.5 DEPENDENCY AUDIT ===\n');

function runAudit(dir) {
  let jsonOutput = '';
  try {
    jsonOutput = execSync('npm audit --json', { cwd: dir, encoding: 'utf8' });
  } catch (err) {
    jsonOutput = err.stdout;
  }
  return JSON.parse(jsonOutput);
}

// Backend audit
const backendDir = path.resolve(process.cwd(), 'backend');
const backendPkg = JSON.parse(fs.readFileSync(path.join(backendDir, 'package.json'), 'utf8'));
const backendAudit = runAudit(backendDir);

console.log('--- BACKEND AUDIT METRICS ---');
console.log('Metadata:', JSON.stringify(backendAudit.metadata?.vulnerabilities, null, 2));

const vulns = backendAudit.vulnerabilities || {};
const highAndCrit = [];

for (const [pkgName, v] of Object.entries(vulns)) {
  const isDirect = backendPkg.dependencies?.[pkgName] || backendPkg.devDependencies?.[pkgName];
  const isDev = Boolean(backendPkg.devDependencies?.[pkgName]);
  
  for (const item of (v.via || [])) {
    if (typeof item === 'object') {
      highAndCrit.push({
        package: pkgName,
        severity: item.severity,
        title: item.title,
        url: item.url,
        range: item.range,
        direct: Boolean(isDirect),
        isDev: isDev,
        nodes: v.nodes || [],
        fixAvailable: v.fixAvailable
      });
    } else {
      // String reference (transitive parent)
      highAndCrit.push({
        package: pkgName,
        severity: v.severity,
        title: `Transitive dependency via ${item}`,
        url: 'N/A',
        range: v.range,
        direct: Boolean(isDirect),
        isDev: isDev,
        nodes: v.nodes || [],
        fixAvailable: v.fixAvailable
      });
    }
  }
}

// Deduplicate by package + title
const uniqueMap = new Map();
highAndCrit.forEach(item => {
  const key = `${item.package}-${item.title}`;
  if (!uniqueMap.has(key)) {
    uniqueMap.set(key, item);
  }
});

const sorted = Array.from(uniqueMap.values()).sort((a, b) => {
  const order = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
  return (order[a.severity] ?? 99) - (order[b.severity] ?? 99);
});

console.log(`\nTotal unique vulnerability advisories in backend: ${sorted.length}`);
sorted.forEach((item, idx) => {
  console.log(`\n[${idx + 1}] [${item.severity.toUpperCase()}] Package: ${item.package}`);
  console.log(`    Title: ${item.title}`);
  console.log(`    URL: ${item.url}`);
  console.log(`    Vulnerable Range: ${item.range}`);
  console.log(`    Type: ${item.isDev ? 'Development / Build-time' : 'Production Runtime'}`);
  console.log(`    Dependency Path: ${item.nodes.join(' -> ')}`);
  console.log(`    Fix: ${typeof item.fixAvailable === 'object' ? JSON.stringify(item.fixAvailable) : item.fixAvailable}`);
});

// Frontend audit
const frontendDir = path.resolve(process.cwd(), 'frontend');
const frontendAudit = runAudit(frontendDir);
console.log('\n--- FRONTEND AUDIT METRICS ---');
console.log('Metadata:', JSON.stringify(frontendAudit.metadata?.vulnerabilities, null, 2));

