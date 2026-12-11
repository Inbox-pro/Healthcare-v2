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
const prismaFiles = [];

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const rel = path.relative(path.join(__dirname, '..'), f);
  if (content.includes('PrismaService') || content.includes('@prisma/client') || content.includes('prisma.')) {
    prismaFiles.push(rel);
  }
});

console.log('--- PRISMA / POSTGRESQL FILES (' + prismaFiles.length + ') ---');
prismaFiles.forEach(f => console.log('  ' + f));

