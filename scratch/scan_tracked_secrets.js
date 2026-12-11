const fs = require('fs');
const { execSync } = require('child_process');

const SECRET_PATTERNS = [
  { name: 'JWT Token / Bearer', regex: /(?:Bearer\s+)?eyJ[A-Za-z0-9-_=]{10,}\.eyJ[A-Za-z0-9-_=]{10,}\.[A-Za-z0-9-_.+/=]{10,}/g },
  { name: 'Bcrypt Hash', regex: /\$2[abxy]\$\d{2}\$[A-Za-z0-9./]{53}/g },
  { name: 'Private Key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'PostgreSQL URI with Credentials', regex: /postgres(?:ql)?:\/\/[a-zA-Z0-9_-]+:[^@\s"']+@[^\s"']+/g },
  { name: 'MongoDB URI with Credentials', regex: /mongodb(?:\+srv)?:\/\/[a-zA-Z0-9_-]+:[^@\s"']+@[^\s"']+/g },
  { name: 'Hardcoded Password in Test/Code', regex: /(?:password|passwd|secret|jwt_secret)\s*[:=]\s*['"][^'"]{6,}['"]/gi },
  { name: 'Hardcoded Secret / API Key', regex: /(?:JWT_SECRET|API_KEY|SECRET_KEY)\s*[:=]\s*['"][^'"]+['"]/gi }
];

const trackedFiles = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);

const findings = [];

for (const filePath of trackedFiles) {
  try {
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, idx) => {
      for (const pat of SECRET_PATTERNS) {
        pat.regex.lastIndex = 0;
        let match;
        while ((match = pat.regex.exec(line)) !== null) {
          const isBackup = filePath.includes('backups') || filePath.includes('mongo_dump');
          const isTestOrScratch = filePath.includes('test') || filePath.includes('scratch');
          const isDoc = filePath.endsWith('.md');
          const isExample = filePath.includes('.example');

          findings.push({
            pattern: pat.name,
            file: filePath,
            line: idx + 1,
            length: match[0].length,
            sample: match[0].substring(0, 10) + '...',
            category: isBackup ? 'Database Backup Dump' : (isTestOrScratch ? 'Test Fixture / Harness' : (isDoc ? 'Documentation' : (isExample ? 'Example Configuration' : 'Repository Config/Source')))
          });
        }
      }
    });
  } catch (e) {}
}

console.log(`=== TRACKED FILES SECRET SCAN (Commit 87ae111) ===`);
console.log(`Total findings in git-tracked files: ${findings.length}`);

const byCat = {};
const byPat = {};
const byFile = {};

findings.forEach(f => {
  byCat[f.category] = (byCat[f.category] || 0) + 1;
  byPat[f.pattern] = (byPat[f.pattern] || 0) + 1;
  byFile[f.file] = (byFile[f.file] || 0) + 1;
});

console.log('\nBreakdown by Category:');
console.table(byCat);

console.log('\nBreakdown by Pattern:');
console.table(byPat);

console.log('\nFiles with findings in "Repository Config/Source":');
findings.filter(f => f.category === 'Repository Config/Source').forEach(f => {
  console.log(`  ${f.file}:${f.line} [${f.pattern}] (${f.sample})`);
});