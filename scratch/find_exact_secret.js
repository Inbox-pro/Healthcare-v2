const fs = require('fs');
const { execSync } = require('child_process');

const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean);
const secretRegex = /(?:JWT_SECRET|API_KEY|SECRET_KEY)\s*[:=]\s*['"][^'"]+['"]/i;

files.forEach(f => {
  if (!fs.existsSync(f)) return;
  const content = fs.readFileSync(f, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    if (secretRegex.test(line)) {
      console.log(`${f}:${idx + 1} -> ${line.trim()}`);
    }
  });
});

