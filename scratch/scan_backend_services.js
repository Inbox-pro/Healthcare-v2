const fs = require('fs');
const path = require('path');
const servicesDir = path.resolve(__dirname, '../backend/src');

function walk(dir) {
  let results = [];
  fs.readdirSync(dir).forEach(file => {
    const full = path.join(dir, file);
    if (fs.statSync(full).isDirectory()) {
      results = results.concat(walk(full));
    } else if (file.endsWith('.service.ts')) {
      results.push(full);
    }
  });
  return results;
}

const serviceFiles = walk(servicesDir);
console.log('--- SCANNING BACKEND SERVICES FOR TRANSACTION BOUNDARIES & ERROR HANDLING ---');
let servicesWithTx = 0;
let totalServices = serviceFiles.length;

serviceFiles.forEach(f => {
  const rel = path.relative(servicesDir, f);
  const content = fs.readFileSync(f, 'utf8');
  const hasTx = content.includes('$transaction') || content.includes('session.withTransaction');
  if (hasTx) servicesWithTx++;
  const hasCatch = content.includes('catch');
  const hasThrow = content.includes('throw new');
  console.log(`${rel.padEnd(35)} | Tx: ${hasTx ? 'YES' : ' NO'} | Catch: ${hasCatch ? 'YES' : ' NO'} | Throws: ${hasThrow ? 'YES' : ' NO'}`);
});

console.log(`\nTotal services: ${totalServices}, Services using transactions: ${servicesWithTx}`);

