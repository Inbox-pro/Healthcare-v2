const fs = require('fs');
const path = require('path');

const SECRET_PATTERNS = [
  { name: 'JWT Token', regex: /eyJ[A-Za-z0-9-_=]{10,}\.eyJ[A-Za-z0-9-_=]{10,}\.[A-Za-z0-9-_.+/=]{10,}/g },
  { name: 'Bcrypt Hash', regex: /\$2[abxy]\$\d{2}\$[A-Za-z0-9./]{53}/g },
  { name: 'Private Key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Connection String (PostgreSQL)', regex: /postgres(?:ql)?:\/\/[^:]+:[^@]+@[^\s"']+/g },
  { name: 'Connection String (MongoDB)', regex: /mongodb(?:\+srv)?:\/\/[^:]+:[^@]+@[^\s"']+/g },
  { name: 'Hardcoded Password Assignment', regex: /(?:password|passwd|secret|jwt_secret)\s*[:=]\s*['"][^'"]{6,}['"]/gi },
  { name: 'Bearer Token Header', regex: /Bearer\s+[A-Za-z0-9-_=]{20,}/gi },
  { name: 'Generic API Key / Secret', regex: /(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*['"][A-Za-z0-9-_]{16,}['"]/gi },
];

const findings = [];

function scanFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, lineIndex) => {
      for (const pat of SECRET_PATTERNS) {
        // Reset regex state if global
        pat.regex.lastIndex = 0;
        let match;
        while ((match = pat.regex.exec(line)) !== null) {
          // Check whether synthetic test or genuine
          const isScratchOrTest = filePath.includes('scratch') || filePath.includes('test') || filePath.includes('.example');
          const isBackupDump = filePath.includes('mongo_dump') || filePath.includes('backups');
          const isDocumentation = filePath.endsWith('.md');
          
          findings.push({
            patternName: pat.name,
            file: filePath.replace(/\\/g, '/'),
            line: lineIndex + 1,
            matchLength: match[0].length,
            matchPrefix: match[0].substring(0, 8) + '...',
            context: isBackupDump ? 'Backup JSON dump' : (isScratchOrTest ? 'Test / Scratch harness' : (isDocumentation ? 'Documentation markdown' : 'Production source code')),
            isSynthetic: isScratchOrTest || isDocumentation,
            isBackup: isBackupDump
          });
        }
      }
    });
  } catch (e) {
    // skip binary or unreadable
  }
}

function walkDir(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    if (['node_modules', '.git', 'dist'].includes(entry)) continue;
    const full = path.join(dir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walkDir(full);
    } else {
      scanFile(full);
    }
  }
}

walkDir('.');

console.log(`=== SECRET SCAN FINDINGS ===`);
console.log(`Total secret finding occurrences: ${findings.length}`);

// Group by patternName
const byPattern = {};
const byContext = {};
const byFile = {};

findings.forEach(f => {
  byPattern[f.patternName] = (byPattern[f.patternName] || 0) + 1;
  byContext[f.context] = (byContext[f.context] || 0) + 1;
  byFile[f.file] = (byFile[f.file] || 0) + 1;
});

console.log('\nBreakdown by Pattern:');
console.table(byPattern);

console.log('\nBreakdown by Context:');
console.table(byContext);

console.log('\nTop 20 Files with Secret Findings:');
const sortedFiles = Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 25);
sortedFiles.forEach(([f, count], i) => {
  console.log(`${i+1}. [${count} findings] ${f}`);
});

// Check if any finding is in production source code (backend/src or frontend/src)
const prodFindings = findings.filter(f => f.context === 'Production source code');
console.log(`\nFindings in Production Source Code (backend/src or frontend/src): ${prodFindings.length}`);
prodFindings.forEach(pf => {
  console.log(`  File: ${pf.file}:${pf.line} - Type: ${pf.patternName} (${pf.matchPrefix})`);
});

