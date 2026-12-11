const fs = require('fs');
const path = require('path');

const endpoints = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../discovered-endpoints.json'), 'utf8')
);

const grouped = {};
endpoints.forEach((ep) => {
  if (!grouped[ep.controller]) grouped[ep.controller] = [];
  grouped[ep.controller].push(`${ep.method.padEnd(6)} ${ep.routePath} -> ${ep.handler}`);
});

Object.keys(grouped).sort().forEach((ctrl) => {
  console.log(`\n=== ${ctrl} (${grouped[ctrl].length} endpoints) ===`);
  grouped[ctrl].forEach((r) => console.log('  ' + r));
});

