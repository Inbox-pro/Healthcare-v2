const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '../backend/src');

function walk(dir) {
  let files = [];
  for (const item of fs.readdirSync(dir)) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      files = files.concat(walk(fullPath));
    } else if (stat.isFile() && item.endsWith('.controller.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

const controllers = walk(srcDir).sort();
const endpoints = [];

for (const cPath of controllers) {
  const relPath = path.relative(srcDir, cPath).replace(/\\/g, '/');
  const content = fs.readFileSync(cPath, 'utf8');

  // Find controller prefix
  const ctrlMatch = content.match(/@Controller\s*\(\s*(?:['"`](.*?)['"`])?\s*\)/);
  const ctrlPrefix = ctrlMatch && ctrlMatch[1] ? ctrlMatch[1].trim() : '';

  // Class name
  const classMatch = content.match(/export\s+class\s+(\w+)/);
  const className = classMatch ? classMatch[1] : path.basename(cPath, '.ts');

  // Check class-level decorators
  const beforeClass = content.slice(0, content.indexOf(className));
  const classGuardsMatch = beforeClass.match(/@UseGuards\s*\(([\s\S]*?)\)/);
  const classRolesMatch = beforeClass.match(/@Roles\s*\(([\s\S]*?)\)/);
  const classGuards = classGuardsMatch ? classGuardsMatch[1].replace(/\s+/g, ' ').trim() : '';
  const classRoles = classRolesMatch ? classRolesMatch[1].replace(/\s+/g, ' ').trim() : '';

  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.match(/^@(Get|Post|Put|Patch|Delete|All)\s*\(/)) {
      let fullDec = line;
      let j = i;
      while (!fullDec.includes(')') && j < lines.length - 1) {
        j++;
        fullDec += ' ' + lines[j].trim();
      }

      // Check if argument is an array or string or empty
      const arrayMatch = fullDec.match(/@(Get|Post|Put|Patch|Delete|All)\s*\(\s*\[([\s\S]*?)\]\s*\)/);
      const singleMatch = fullDec.match(/@(Get|Post|Put|Patch|Delete|All)\s*\(\s*(?:['"`](.*?)['"`])?\s*\)/);

      let subPaths = [''];
      let httpMethod = 'GET';

      if (arrayMatch) {
        httpMethod = arrayMatch[1].toUpperCase();
        subPaths = arrayMatch[2]
          .split(',')
          .map(s => s.replace(/['"`\s]/g, ''))
          .filter(Boolean);
      } else if (singleMatch) {
        httpMethod = singleMatch[1].toUpperCase();
        subPaths = [singleMatch[2] !== undefined ? singleMatch[2].trim() : ''];
      }

      // Collect preceding and succeeding decorators
      let methodDecorators = [];
      let p = i - 1;
      while (p >= 0 && lines[p].trim().startsWith('@')) {
        methodDecorators.unshift(lines[p].trim());
        p--;
      }

      let k = j + 1;
      let methodName = '';
      while (k < lines.length) {
        const l = lines[k].trim();
        if (l.startsWith('@')) {
          methodDecorators.push(l);
        } else if (l.match(/(?:async\s+)?(\w+)\s*\(/)) {
          const m = l.match(/(?:async\s+)?(\w+)\s*\(/);
          methodName = m[1];
          break;
        }
        k++;
      }

      for (const subPath of subPaths) {
        let fullRoute = '/' + [ctrlPrefix, subPath].filter(Boolean).join('/').replace(/\/+/g, '/');
        if (fullRoute.length > 1 && fullRoute.endsWith('/')) {
          fullRoute = fullRoute.slice(0, -1);
        }
        if (fullRoute === '') fullRoute = '/';

        endpoints.push({
          controllerFile: relPath,
          controllerClass: className,
          httpMethod,
          subPath,
          fullRoute,
          methodName,
          classGuards,
          classRoles,
          methodDecorators: methodDecorators.join(' '),
        });
      }
    }
  }
}

console.log('Total Controllers:', controllers.length);
console.log('Total Endpoints Discovered:', endpoints.length);
fs.writeFileSync(path.resolve(__dirname, 'discovered-endpoints.json'), JSON.stringify(endpoints, null, 2));

const byController = {};
for (const ep of endpoints) {
  byController[ep.controllerClass] = (byController[ep.controllerClass] || 0) + 1;
}
console.log('Endpoints per controller:');
for (const [cls, count] of Object.entries(byController)) {
  console.log(`  ${cls}: ${count}`);
}
