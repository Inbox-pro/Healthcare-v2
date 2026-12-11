const fs = require('fs');

function parseAudit(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(raw);
    return data;
  } catch (e) {
    console.error(`Error reading ${file}:`, e.message);
    return null;
  }
}

const backend = parseAudit('scratch/backend_audit.json');
const frontend = parseAudit('scratch/frontend_audit.json');

console.log('=== BACKEND AUDIT METRICS ===');
if (backend && backend.metadata) {
  console.log('Total dependencies:', backend.metadata.totalDependencies);
  console.log('Vulnerabilities:', JSON.stringify(backend.metadata.vulnerabilities, null, 2));
}

console.log('\n=== FRONTEND AUDIT METRICS ===');
if (frontend && frontend.metadata) {
  console.log('Total dependencies:', frontend.metadata.totalDependencies);
  console.log('Vulnerabilities:', JSON.stringify(frontend.metadata.vulnerabilities, null, 2));
}

function summarizeAdvisories(auditData, label) {
  console.log(`\n=== ${label} DETAILED FINDINGS ===`);
  if (!auditData) return;
  
  // npm audit v7+ uses auditReportVersion 2 with "vulnerabilities" object
  if (auditData.vulnerabilities) {
    const vulns = Object.entries(auditData.vulnerabilities);
    console.log(`Found ${vulns.length} vulnerable package entries:`);
    
    for (const [pkg, info] of vulns) {
      console.log(`\nPackage: ${pkg}`);
      console.log(`  Severity: ${info.severity}`);
      console.log(`  Range: ${info.range}`);
      console.log(`  Fix available: ${JSON.stringify(info.fixAvailable)}`);
      if (info.via && Array.isArray(info.via)) {
        for (const item of info.via) {
          if (typeof item === 'object') {
            console.log(`  - Title: ${item.title}`);
            console.log(`    URL: ${item.url}`);
            console.log(`    Range: ${item.range}`);
            console.log(`    Severity: ${item.severity}`);
          } else {
            console.log(`  - Via dependency: ${item}`);
          }
        }
      }
      if (info.nodes) {
        console.log(`  Nodes (${info.nodes.length}):`, info.nodes.slice(0, 3));
      }
    }
  }
}

summarizeAdvisories(backend, 'BACKEND');
summarizeAdvisories(frontend, 'FRONTEND');

