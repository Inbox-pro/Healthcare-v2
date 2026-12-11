const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

// 1. Prisma Models
const prismaSchema = fs.readFileSync(path.join(root, 'backend/prisma/schema.prisma'), 'utf8');
const models = [];
const enumList = [];
const modelRegex = /^model\s+(\w+)\s+\{/gm;
const enumRegex = /^enum\s+(\w+)\s+\{/gm;
let match;
while ((match = modelRegex.exec(prismaSchema)) !== null) {
  models.push(match[1]);
}
while ((match = enumRegex.exec(prismaSchema)) !== null) {
  enumList.push(match[1]);
}

// 2. Prisma Migrations
const migrationsDir = path.join(root, 'backend/prisma/migrations');
const migrations = fs.existsSync(migrationsDir) ? fs.readdirSync(migrationsDir).filter(f => fs.statSync(path.join(migrationsDir, f)).isDirectory()) : [];

// 3. Backend Modules, Controllers, Services
const backendSrc = path.join(root, 'backend/src');
function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(full));
    } else {
      results.push(full);
    }
  });
  return results;
}

const backendFiles = walk(backendSrc);
const controllers = backendFiles.filter(f => f.endsWith('.controller.ts')).map(f => path.relative(root, f));
const services = backendFiles.filter(f => f.endsWith('.service.ts')).map(f => path.relative(root, f));
const modules = backendFiles.filter(f => f.endsWith('.module.ts')).map(f => path.relative(root, f));

// 4. Frontend Pages and Components
const frontendSrc = path.join(root, 'frontend/src');
const frontendFiles = walk(frontendSrc);
const frontendPages = frontendFiles.filter(f => f.includes(path.sep + 'pages' + path.sep) || f.includes('/pages/')).map(f => path.relative(root, f));
const frontendComponents = frontendFiles.filter(f => f.includes(path.sep + 'components' + path.sep) || f.includes('/components/')).map(f => path.relative(root, f));

console.log('--- REPOSITORY INVENTORY ---');
console.log(`Prisma Models (${models.length}):`, models.join(', '));
console.log(`Prisma Enums (${enumList.length}):`, enumList.join(', '));
console.log(`Prisma Migrations (${migrations.length}):`, migrations.join(', '));
console.log(`Backend Modules (${modules.length}):`, modules.length);
console.log(`Backend Controllers (${controllers.length}):`, controllers.length);
console.log(`Backend Services (${services.length}):`, services.length);
console.log(`Frontend Pages (${frontendPages.length}):`, frontendPages.length);
console.log(`Frontend Components (${frontendComponents.length}):`, frontendComponents.length);

fs.writeFileSync(path.join(__dirname, 'repo_inventory.json'), JSON.stringify({
  models,
  enumList,
  migrations,
  modules,
  controllers,
  services,
  frontendPages,
  frontendComponents
}, null, 2));

