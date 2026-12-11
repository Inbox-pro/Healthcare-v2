const fs = require('fs');
const audit = JSON.parse(fs.readFileSync('scratch/backend_audit.json', 'utf8'));

console.log('=== VULNERABILITY SUMMARY TABLE ===');
const vulns = audit.vulnerabilities || {};
const results = [];

for (const [pkgName, details] of Object.entries(vulns)) {
  const direct = !details.isDirect ? false : true;
  const nodes = details.nodes || [];
  const via = details.via || [];
  
  for (const v of via) {
    if (typeof v === 'object') {
      results.push({
        package: pkgName,
        severity: v.severity,
        title: v.title,
        url: v.url,
        range: v.range,
        direct: direct,
        fixAvailable: details.fixAvailable,
        nodes: nodes
      });
    } else {
      results.push({
        package: pkgName,
        severity: details.severity,
        title: `Transitive via ${v}`,
        url: `N/A (dependency of ${v})`,
        range: details.range,
        direct: direct,
        fixAvailable: details.fixAvailable,
        nodes: nodes
      });
    }
  }
}

// Sort by severity: critical > high > moderate > low
const order = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
results.sort((a, b) => (order[a.severity] ?? 99) - (order[b.severity] ?? 99));

console.log(`Total advisory items: ${results.length}`);
results.forEach((r, idx) => {
  console.log(`\n[${idx + 1}] [${r.severity.toUpperCase()}] Package: ${r.package}`);
  console.log(`    Title: ${r.title}`);
  console.log(`    URL: ${r.url}`);
  console.log(`    Vulnerable range: ${r.range}`);
  console.log(`    Fix: ${typeof r.fixAvailable === 'object' ? JSON.stringify(r.fixAvailable) : r.fixAvailable}`);
  console.log(`    Nodes: ${r.nodes.join(' -> ')}`);
});

