const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'frontend', 'src', 'services');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.ts'));

console.log('Auditing', files.length, 'services for mock/fallback data...');

const mockFindings = [];

files.forEach(f => {
  const content = fs.readFileSync(path.join(dir, f), 'utf8');
  const lines = content.split('\n');

  lines.forEach((line, idx) => {
    const l = line.trim();
    if (l.includes('mock') || l.includes('Mock') || l.includes('synthetic') || l.includes('DUMMY') || l.includes('dummy') || l.includes('fake') || l.includes('INITIAL_')) {
      mockFindings.push({ file: f, line: idx + 1, code: l });
    }
    if (l.startsWith('catch') && (lines[idx+1] && (lines[idx+1].includes('return []') || lines[idx+1].includes('return null') || lines[idx+1].includes('return {}')))) {
      mockFindings.push({ file: f, line: idx + 1, code: `EMPTY CATCH: ${l} -> ${lines[idx+1].trim()}` });
    }
  });
});

console.log(`Found ${mockFindings.length} potential mock/fallback usages:`);
mockFindings.forEach(m => console.log(`  [${m.file}:${m.line}] ${m.code}`));

