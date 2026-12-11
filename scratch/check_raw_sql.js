const fs = require('fs');
const path = require('path');

function checkDir(dir) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      checkDir(full);
    } else if (item.endsWith('.ts') || item.endsWith('.js')) {
      const content = fs.readFileSync(full, 'utf8');
      if (content.includes('$queryRaw') || content.includes('$executeRaw')) {
        console.log(`MATCH: ${full}`);
        const lines = content.split('\n');
        lines.forEach((l, idx) => {
          if (l.includes('$queryRaw') || l.includes('$executeRaw')) {
            console.log(`   Line ${idx + 1}: ${l.trim()}`);
          }
        });
      }
    }
  }
}

console.log('=== CHECKING BACKEND/SRC FOR RAW SQL ===');
checkDir('backend/src');
console.log('Done checking backend/src.');

