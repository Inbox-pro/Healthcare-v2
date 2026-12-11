const fs = require('fs');

const bPkg = JSON.parse(fs.readFileSync('backend/package.json', 'utf8'));
const fPkg = JSON.parse(fs.readFileSync('frontend/package.json', 'utf8'));

console.log('=== BACKEND DEPENDENCIES ===');
console.log('prod deps:', Object.keys(bPkg.dependencies || {}).length);
console.log('dev deps:', Object.keys(bPkg.devDependencies || {}).length);
console.log(JSON.stringify(bPkg.dependencies, null, 2));

console.log('\n=== FRONTEND DEPENDENCIES ===');
console.log('prod deps:', Object.keys(fPkg.dependencies || {}).length);
console.log('dev deps:', Object.keys(fPkg.devDependencies || {}).length);
console.log(JSON.stringify(fPkg.dependencies, null, 2));

