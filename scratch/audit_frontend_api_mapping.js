const fs = require('fs');
const path = require('path');

const frontendServicesDir = path.join(__dirname, '..', 'frontend', 'src', 'services');
const backendSrcDir = path.join(__dirname, '..', 'backend', 'src');

const frontendFiles = fs.readdirSync(frontendServicesDir).filter(f => f.endsWith('.ts'));

const frontendEndpoints = [];

frontendFiles.forEach(ff => {
  const content = fs.readFileSync(path.join(frontendServicesDir, ff), 'utf8');
  // Match apiClient calls across multiple lines
  const regex = /apiClient\.(get|post|put|patch|delete)\s*<[^>]*>\s*\(\s*([`'"][^`'"]*[`'"]|`[^`]*`)/gs;
  let match;
  while ((match = regex.exec(content)) !== null) {
    let rawUrl = match[2].slice(1, -1);
    frontendEndpoints.push({
      file: ff,
      method: match[1].toUpperCase(),
      url: rawUrl
    });
  }
});

console.log(`Found ${frontendEndpoints.length} frontend API endpoint calls.`);

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const full = path.join(dir, file);
    if (fs.statSync(full).isDirectory()) {
      results = results.concat(walk(full));
    } else if (file.endsWith('.controller.ts')) {
      results.push(full);
    }
  });
  return results;
}

const backendControllers = walk(backendSrcDir);
const backendRoutes = [];

backendControllers.forEach(bc => {
  const content = fs.readFileSync(bc, 'utf8');
  const ctrlMatch = content.match(/@Controller\(['"]([^'"]*)['"]\)/);
  const base = ctrlMatch ? ctrlMatch[1] : '';

  const methodRegex = /@(Get|Post|Put|Patch|Delete)\s*\(\s*['"]?([^'"]*?)['"]?\s*\)/g;
  let m;
  while ((m = methodRegex.exec(content)) !== null) {
    const subRoute = m[2] || '';
    const fullRoute = ('/' + base + '/' + subRoute).replace(/\/+/g, '/').replace(/\/$/, '');
    backendRoutes.push({
      controller: path.basename(bc),
      method: m[1].toUpperCase(),
      route: fullRoute || '/'
    });
  }
});

console.log(`Found ${backendRoutes.length} backend controller routes.`);

frontendEndpoints.forEach(fe => {
  console.log(`  [${fe.file.padEnd(22)}] ${fe.method.padEnd(6)} ${fe.url}`);
});

