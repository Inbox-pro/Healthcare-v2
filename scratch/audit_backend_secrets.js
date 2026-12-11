const fs = require('fs');
const path = require('path');

function scanBackendSrc(dir) {
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      scanBackendSrc(full);
    } else if (entry.endsWith('.ts') || entry.endsWith('.js')) {
      const content = fs.readFileSync(full, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        // Check for process.env.JWT_SECRET || 'fallback'
        if (line.match(/(?:JWT_SECRET|SECRET|PASSWORD|TOKEN)\s*\|\|\s*['"][^'"]+['"]/i)) {
          console.log(`Fallback Secret in ${full}:${idx + 1}: ${line.trim()}`);
        }
        // Check for hardcoded secret assignments
        if (line.match(/secretOrKey\s*:\s*['"][^'"]+['"]/i)) {
          console.log(`Hardcoded secretOrKey in ${full}:${idx + 1}: ${line.trim()}`);
        }
        // Check for hardcoded passwords
        if (line.match(/password\s*:\s*['"][^'"]{6,}['"]/i) && !full.includes('dto')) {
          console.log(`Hardcoded password in ${full}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
  }
}

console.log('=== AUDITING BACKEND/SRC FOR HARDCODED SECRETS / FALLBACKS ===');
scanBackendSrc('backend/src');
console.log('Audit completed.');

