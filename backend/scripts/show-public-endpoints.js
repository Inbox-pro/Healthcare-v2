const fs = require('fs');
const path = require('path');

const endpoints = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../discovered-endpoints.json'), 'utf8')
);

const publicEps = endpoints.filter((e) => !e.authRequired);
console.log('Public Endpoints (count=' + publicEps.length + '):');
publicEps.forEach((e) => console.log(`${e.method.padEnd(6)} ${e.routePath} (${e.controller}.${e.handler})`));

