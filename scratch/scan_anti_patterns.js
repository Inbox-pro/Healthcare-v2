const fs = require('fs');
const path = require('path');
const modulesDir = path.resolve(__dirname, '../frontend/src/components/modules');
const files = fs.readdirSync(modulesDir).filter(f => f.endsWith('.tsx'));

console.log('--- SCANNING MODULES FOR SILENT CATCHES & FALLBACKS ---');
files.forEach(f => {
  const content = fs.readFileSync(path.join(modulesDir, f), 'utf8');
  const lines = content.split('\n');
  lines.forEach((l, idx) => {
    if (l.includes('catch') && (lines[idx+1]?.includes('//') || lines[idx+1]?.trim() === '}' || lines[idx+1]?.includes('Fallback') || lines[idx+1]?.includes('console.warn'))) {
      console.log(`${f}:${idx+1} -> ${l.trim()} | next line: ${lines[idx+1]?.trim()}`);
    }
  });
});

