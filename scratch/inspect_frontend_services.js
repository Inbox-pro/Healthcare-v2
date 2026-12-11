const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'frontend', 'src', 'services');
const files = fs.readdirSync(dir);

files.forEach(f => {
  const content = fs.readFileSync(path.join(dir, f), 'utf8');
  const lines = content.split('\n');
  const methods = lines.filter(l => l.includes('async ') || l.includes('apiClient') || l.includes('fetch(') || l.includes('axios'));
  console.log(`\n=== ${f} (${lines.length} lines) ===`);
  methods.slice(0, 10).forEach(m => console.log('  ' + m.trim()));
});

