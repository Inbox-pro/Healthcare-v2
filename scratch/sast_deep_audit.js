const fs = require('fs');
const path = require('path');

const rules = [
  {
    id: 'CRIT-SQL-01',
    severity: 'CRITICAL',
    name: 'Raw SQL Injection via $queryRawUnsafe or $executeRawUnsafe',
    regex: /\$(?:queryRawUnsafe|executeRawUnsafe)\s*\(/g,
    rationale: 'Direct concatenation or unparameterized SQL execution bypasses Prisma parameterization.'
  },
  {
    id: 'CRIT-NOSQL-01',
    severity: 'CRITICAL',
    name: 'Unsanitized MongoDB $where or raw operator evaluation',
    regex: /\$where\s*:/g,
    rationale: 'MongoDB $where allows arbitrary JavaScript execution within database context.'
  },
  {
    id: 'CRIT-AUTH-01',
    severity: 'CRITICAL',
    name: 'Hardcoded JWT Secret Fallback',
    regex: /(?:jwt|secret|accessSecret|refreshSecret)\s*(?::|=)\s*process\.env\.[A-Z0-9_]+\s*\|\|\s*['"][^'"]+['"]/gi,
    rationale: 'Default fallback secrets permit token forgery if environment variables are missing.'
  },
  {
    id: 'CRIT-AUTH-02',
    severity: 'CRITICAL',
    name: 'Disabled Authentication Guard or Public Endpoint on Sensitive Route',
    regex: /@Public\s*\(\s*\)\s*@(Delete|Put|Patch|Post)\s*\(/g,
    rationale: 'Sensitive state-modifying endpoints flagged as public bypass authentication.'
  },
  {
    id: 'MAJ-SEC-01',
    severity: 'MAJOR',
    name: 'Client-Supplied hospitalId Trust / Tenant Spoofing Risk',
    regex: /(?:req\.body|body|dto)\.hospitalId/g,
    rationale: 'Relying directly on client-supplied hospitalId without validating against verified req.user.hospitalId allows cross-tenant access.'
  },
  {
    id: 'MAJ-SEC-02',
    severity: 'MAJOR',
    name: 'Weak Pseudo-Random Number Generation for Security Context',
    regex: /Math\.random\s*\(\s*\)/g,
    rationale: 'Math.random() is cryptographically insecure and predictable for tokens, OTPs, or IDs.'
  },
  {
    id: 'MAJ-SEC-03',
    severity: 'MAJOR',
    name: 'Wildcard CORS Configuration',
    regex: /origin\s*:\s*['"]\*['"]|cors\s*\(\s*\{\s*origin\s*:\s*true\s*\}\s*\)/g,
    rationale: 'Wildcard CORS allows any malicious domain to make cross-origin requests with credentials.'
  },
  {
    id: 'MAJ-SEC-04',
    severity: 'MAJOR',
    name: 'Insecure Frontend Token Storage in localStorage',
    regex: /localStorage\.(?:setItem|getItem)\s*\(\s*['"](?:token|accessToken|jwt|auth)['"]/gi,
    rationale: 'Storing tokens in localStorage exposes them to XSS exfiltration.'
  },
  {
    id: 'MAJ-SEC-05',
    severity: 'MAJOR',
    name: 'XSS Risk via dangerouslySetInnerHTML',
    regex: /dangerouslySetInnerHTML/g,
    rationale: 'Direct HTML rendering can execute malicious scripts if input contains unsanitized user content.'
  },
  {
    id: 'MAJ-BUG-01',
    severity: 'MAJOR',
    name: 'Unhandled Promise / Missing Error Handling in Controller Handler',
    regex: /@(Get|Post|Put|Delete|Patch)\s*\([^)]*\)\s*(?:@\w+\([^)]*\)\s*)*async\s+\w+\([^)]*\)\s*\{(?![^}]*try\s*\{)/g,
    rationale: 'Missing try-catch or global exception filter leads to unhandled rejection and 500 error leak.'
  },
  {
    id: 'MAJ-SEC-06',
    severity: 'MAJOR',
    name: 'Weak Password Hashing / Algorithm',
    regex: /createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)/gi,
    rationale: 'MD5 and SHA-1 are cryptographically broken algorithms.'
  },
  {
    id: 'MIN-QUAL-01',
    severity: 'MINOR',
    name: 'Broad TypeScript any Type Usage',
    regex: /:\s*any\b/g,
    rationale: 'Bypasses compiler type checks, leading to runtime undefined errors.'
  },
  {
    id: 'MIN-QUAL-02',
    severity: 'MINOR',
    name: 'Console Log in Production Code',
    regex: /console\.(?:log|warn|error|debug)\s*\(/g,
    rationale: 'Uncontrolled logging can leak PII or clutter system logs.'
  }
];

const findings = [];
let totalLinesScanned = 0;
let filesScanned = 0;

function auditFile(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    if (!['.ts', '.tsx', '.js', '.jsx', '.cjs', '.mjs', '.html'].includes(ext)) return;
    
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    totalLinesScanned += lines.length;
    filesScanned++;

    const isTest = filePath.includes('test') || filePath.includes('scratch') || filePath.includes('mock');
    const isBackendSrc = filePath.startsWith('backend/src') || filePath.startsWith('backend\\src');
    const isFrontendSrc = filePath.startsWith('frontend/src') || filePath.startsWith('frontend\\src');

    rules.forEach(rule => {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(content)) !== null) {
        // Calculate line number
        const pre = content.substring(0, match.index);
        const lineNum = pre.split('\n').length;
        const lineContent = lines[lineNum - 1]?.trim() || '';

        findings.push({
          ruleId: rule.id,
          severity: rule.severity,
          ruleName: rule.name,
          rationale: rule.rationale,
          file: filePath.replace(/\\/g, '/'),
          line: lineNum,
          snippet: lineContent.substring(0, 80),
          isTest: isTest,
          isBackendSrc: isBackendSrc,
          isFrontendSrc: isFrontendSrc
        });
      }
    });
  } catch (e) {}
}

function walk(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    if (['node_modules', '.git', 'dist', 'coverage'].includes(entry)) continue;
    const full = path.join(dir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walk(full);
    } else {
      auditFile(full);
    }
  }
}

walk('.');

console.log(`=== SAST SCAN AUDIT RESULTS ===`);
console.log(`Files scanned: ${filesScanned}`);
console.log(`Lines scanned: ${totalLinesScanned}`);
console.log(`Total rule matches: ${findings.length}`);

// Group by severity
const bySeverity = {};
const byRule = {};
const byCategory = {
  backendSrc: 0,
  frontendSrc: 0,
  testAndScratch: 0,
  other: 0
};

findings.forEach(f => {
  bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
  byRule[f.ruleId] = (byRule[f.ruleId] || 0) + 1;
  if (f.isBackendSrc) byCategory.backendSrc++;
  else if (f.isFrontendSrc) byCategory.frontendSrc++;
  else if (f.isTest) byCategory.testAndScratch++;
  else byCategory.other++;
});

console.log('\nBreakdown by Severity:');
console.table(bySeverity);

console.log('\nBreakdown by Codebase Section:');
console.table(byCategory);

console.log('\nBreakdown by Rule ID:');
console.table(byRule);

// Critical findings details
console.log('\n=== CRITICAL FINDINGS DETAILS ===');
const crit = findings.filter(f => f.severity === 'CRITICAL');
console.log(`Total Critical: ${crit.length}`);
crit.forEach((c, i) => {
  console.log(`[${i+1}] ${c.ruleId} (${c.file}:${c.line}): ${c.snippet}`);
});

// Major findings in Backend Src
console.log('\n=== MAJOR FINDINGS IN BACKEND/SRC ===');
const majBackend = findings.filter(f => f.severity === 'MAJOR' && f.isBackendSrc);
console.log(`Total Major in Backend/Src: ${majBackend.length}`);
majBackend.slice(0, 30).forEach((m, i) => {
  console.log(`[${i+1}] ${m.ruleId} (${m.file}:${m.line}): ${m.snippet}`);
});

// Major findings in Frontend Src
console.log('\n=== MAJOR FINDINGS IN FRONTEND/SRC ===');
const majFrontend = findings.filter(f => f.severity === 'MAJOR' && f.isFrontendSrc);
console.log(`Total Major in Frontend/Src: ${majFrontend.length}`);
majFrontend.slice(0, 30).forEach((m, i) => {
  console.log(`[${i+1}] ${m.ruleId} (${m.file}:${m.line}): ${m.snippet}`);
});

