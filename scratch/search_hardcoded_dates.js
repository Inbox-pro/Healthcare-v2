const fs = require('fs');
const path = require('path');

function searchDates(dir) {
  const matches = [];
  function walk(current) {
    for (const item of fs.readdirSync(current, { withFileTypes: true })) {
      if (['node_modules', 'dist', '.git'].includes(item.name)) continue;
      const full = path.join(current, item.name);
      if (item.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(item.name) && !full.includes('mockData.ts')) {
        const content = fs.readFileSync(full, 'utf8');
        const lines = content.split('\n');
        lines.forEach((l, idx) => {
          const match = l.match(/['"]202[0-9]-[0-9]{2}-[0-9]{2}['"]/);
          if (match) {
            matches.push({ file: path.relative(path.resolve(__dirname, '..'), full), line: idx + 1, date: match[0], text: l.trim().substring(0, 80) });
          }
        });
      }
    }
  }
  walk(dir);
  return matches;
}

const dates = searchDates(path.resolve(__dirname, '../frontend/src'));
console.log('Found hardcoded dates:', dates.length);
dates.forEach(d => console.log(`${d.file}:${d.line} -> ${d.date} | ${d.text}`));

