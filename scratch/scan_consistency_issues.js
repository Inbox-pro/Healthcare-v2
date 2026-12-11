const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(full));
    } else if (file.endsWith('.ts')) {
      results.push(full);
    }
  });
  return results;
}

const files = walk(path.join(__dirname, '..', 'backend', 'src'));
console.log('Scanning', files.length, 'files...');

const objectIdLengthChecks = [];
const dualWriteWithoutRollback = [];

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const rel = path.relative(path.join(__dirname, '..'), f);
  const lines = content.split('\n');

  lines.forEach((line, i) => {
    if (line.includes('length === 24') || line.includes('length !== 24')) {
      objectIdLengthChecks.push({ file: rel, line: i + 1, code: line.trim() });
    }
    if ((line.includes('prisma.') || line.includes('this.prisma.')) && line.includes('create') && content.includes('.save()')) {
      // dual write candidate
    }
  });
});

console.log('=== ObjectId length === 24 Checks (' + objectIdLengthChecks.length + ') ===');
objectIdLengthChecks.forEach(c => console.log(`${c.file}:${c.line}  ${c.code}`));

