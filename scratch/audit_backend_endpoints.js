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

const backendSrc = path.join(__dirname, '..', 'backend', 'src');
const files = walk(backendSrc);

const controllers = [];
const services = [];

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const rel = path.relative(path.join(__dirname, '..'), f);
  if (f.endsWith('.controller.ts')) {
    controllers.push({ path: rel, content });
  } else if (f.endsWith('.service.ts')) {
    services.push({ path: rel, content });
  }
});

console.log('Total Controllers:', controllers.length);
console.log('Total Services:', services.length);

// 1. Audit Controllers for Guards
console.log('\n=== CONTROLLERS GUARD AUDIT ===');
const unguardedControllers = [];
controllers.forEach(c => {
  const hasJwtGuard = c.content.includes('JwtAuthGuard') || c.content.includes('@UseGuards(');
  const hasPublicEndpoint = c.content.includes('@Public()');
  const controllerMatch = c.content.match(/@Controller\(['"]([^'"]*)['"]\)/);
  const routePrefix = controllerMatch ? controllerMatch[1] : 'unknown';

  if (!hasJwtGuard && !hasPublicEndpoint) {
    unguardedControllers.push({ file: c.path, route: routePrefix });
  }
});

console.log('Unguarded Controllers (no class-level @UseGuards):', unguardedControllers.length);
unguardedControllers.forEach(u => console.log(`  ${u.file} [route: /${u.route}]`));

// 2. Audit Controllers for Methods without Roles or Permissions Guards
console.log('\n=== CONTROLLERS ROLES / RBAC AUDIT ===');
const controllersLackingRoles = [];
controllers.forEach(c => {
  const hasRoles = c.content.includes('@Roles(') || c.content.includes('@RequirePermissions(') || c.content.includes('RolesGuard') || c.content.includes('PermissionsGuard');
  const controllerMatch = c.content.match(/@Controller\(['"]([^'"]*)['"]\)/);
  const routePrefix = controllerMatch ? controllerMatch[1] : 'unknown';
  if (!hasRoles) {
    controllersLackingRoles.push({ file: c.path, route: routePrefix });
  }
});
console.log('Controllers without explicit @Roles / @RequirePermissions:', controllersLackingRoles.length);
controllersLackingRoles.forEach(u => console.log(`  ${u.file} [route: /${u.route}]`));

// 3. Audit Services for Silent Error Swallowing / Mock Fallbacks
console.log('\n=== SERVICES ERROR SWALLOWING / MOCK CHECKS ===');
const suspiciousCatches = [];
services.forEach(s => {
  const lines = s.content.split('\n');
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('catch') && (lines[idx+1] && (lines[idx+1].includes('return []') || lines[idx+1].includes('return null') || lines[idx+1].includes('return {}')))) {
      suspiciousCatches.push({ file: s.path, line: idx + 1, snippet: `${trimmed} -> ${lines[idx+1].trim()}` });
    }
  });
});
console.log('Suspicious catch-and-return-empty patterns:', suspiciousCatches.length);
suspiciousCatches.slice(0, 20).forEach(sc => console.log(`  ${sc.file}:${sc.line}  ${sc.snippet}`));

// 4. Audit for Unsafe Raw SQL in Backend
console.log('\n=== RAW SQL AUDIT IN SERVICES ===');
const rawSqlUsages = [];
services.forEach(s => {
  const lines = s.content.split('\n');
  lines.forEach((line, idx) => {
    if (line.includes('$queryRaw') || line.includes('$executeRaw')) {
      rawSqlUsages.push({ file: s.path, line: idx + 1, code: line.trim() });
    }
  });
});
console.log('Raw SQL usages:', rawSqlUsages.length);
rawSqlUsages.forEach(r => console.log(`  ${r.file}:${r.line}  ${r.code}`));

