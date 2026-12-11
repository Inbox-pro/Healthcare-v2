import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

interface DiscoveredEndpoint {
  method: string;
  routePath: string;
  controller: string;
  handler: string;
  file: string;
  authRequired: boolean;
  requiredRoles: string[];
  tenantScope: string;
  queryParams: string[];
  bodyType: string;
  expectedStatus: number;
}

const controllersDir = path.resolve(__dirname, '../src');

function getControllerFiles(dir: string): string[] {
  let files: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(getControllerFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.controller.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

function parseController(filePath: string): DiscoveredEndpoint[] {
  const code = fs.readFileSync(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(
    filePath,
    code,
    ts.ScriptTarget.Latest,
    true
  );

  const endpoints: DiscoveredEndpoint[] = [];
  let controllerPrefix = '';
  let controllerRoles: string[] = [];
  let controllerHasAuth = false;

  function visit(node: ts.Node) {
    if (ts.isClassDeclaration(node) && node.name) {
      const className = node.name.text;
      
      // Check class decorators
      const classModifiers = ts.canHaveDecorators(node) ? ts.getDecorators(node) : [];
      if (classModifiers) {
        for (const dec of classModifiers) {
          const decText = dec.getText(sourceFile);
          if (decText.startsWith('@Controller')) {
            const match = decText.match(/@Controller\s*\(\s*['"`]?([^'"`\)]*)['"`]?\s*\)/);
            if (match && match[1]) {
              controllerPrefix = match[1].trim();
            }
          }
          if (decText.includes('AuthGuard') || decText.includes('JwtAuthGuard')) {
            controllerHasAuth = true;
          }
          if (decText.includes('Roles(')) {
            const roleMatch = decText.match(/Roles\s*\(([^)]+)\)/);
            if (roleMatch) {
              controllerRoles = roleMatch[1].split(',').map(r => r.replace(/['"`\s]/g, ''));
            }
          }
        }
      }

      // Check class members
      node.members.forEach(member => {
        if (ts.isMethodDeclaration(member) && member.name) {
          const methodName = member.name.getText(sourceFile);
          const methodModifiers = ts.canHaveDecorators(member) ? ts.getDecorators(member) : [];
          
          if (!methodModifiers) return;

          let httpMethod = '';
          let subPath = '';
          let methodHasAuth = controllerHasAuth;
          let methodRoles = [...controllerRoles];
          let isPublic = false;
          let expectedStatus = 200;
          const queryParams: string[] = [];
          let bodyType = '';

          for (const dec of methodModifiers) {
            const decText = dec.getText(sourceFile);

            const httpMatch = decText.match(/@(Get|Post|Put|Patch|Delete|Options|Head)\s*\(\s*(['"`]?([^'"`\)]*)['"`]?)?\s*\)/);
            if (httpMatch) {
              httpMethod = httpMatch[1].toUpperCase();
              subPath = httpMatch[3] ? httpMatch[3].trim() : '';
              expectedStatus = httpMethod === 'POST' ? 201 : 200;
            }

            if (decText.startsWith('@HttpCode')) {
              const codeMatch = decText.match(/@HttpCode\s*\(\s*([^\)]+)\s*\)/);
              if (codeMatch) {
                const codeStr = codeMatch[1].trim();
                if (codeStr.includes('HttpStatus.CREATED') || codeStr === '201') expectedStatus = 201;
                else if (codeStr.includes('HttpStatus.NO_CONTENT') || codeStr === '204') expectedStatus = 204;
                else if (codeStr.includes('HttpStatus.OK') || codeStr === '200') expectedStatus = 200;
                else {
                  const parsed = parseInt(codeStr, 10);
                  if (!isNaN(parsed)) expectedStatus = parsed;
                }
              }
            }

            if (decText.includes('Public()')) {
              isPublic = true;
              methodHasAuth = false;
            }
            if (decText.includes('AuthGuard') || decText.includes('JwtAuthGuard')) {
              methodHasAuth = true;
            }
            if (decText.includes('Roles(')) {
              const roleMatch = decText.match(/Roles\s*\(([^)]+)\)/);
              if (roleMatch) {
                methodRoles = roleMatch[1].split(',').map(r => r.replace(/['"`\s]/g, ''));
              }
            }
          }

          if (httpMethod) {
            // Check parameter decorators
            member.parameters.forEach(param => {
              const paramModifiers = ts.canHaveDecorators(param) ? ts.getDecorators(param) : [];
              if (paramModifiers) {
                paramModifiers.forEach(pDec => {
                  const pText = pDec.getText(sourceFile);
                  if (pText.startsWith('@Query')) {
                    const qMatch = pText.match(/@Query\s*\(\s*['"`]?([^'"`\)]*)['"`]?\s*\)/);
                    if (qMatch && qMatch[1]) {
                      queryParams.push(qMatch[1].trim());
                    } else if (param.type) {
                      queryParams.push(param.type.getText(sourceFile));
                    }
                  }
                  if (pText.startsWith('@Body')) {
                    if (param.type) {
                      bodyType = param.type.getText(sourceFile);
                    }
                  }
                });
              }
            });

            // Normalize full route path
            let fullPath = '/api';
            if (controllerPrefix) {
              fullPath += '/' + controllerPrefix.replace(/^\/+|\/+$/g, '');
            }
            if (subPath) {
              fullPath += '/' + subPath.replace(/^\/+|\/+$/g, '');
            }
            if (fullPath === '/api/' || fullPath === '/api') {
              fullPath = '/api';
            }

            // Determine tenant scope based on controller / route
            let tenantScope = 'FACILITY';
            if (fullPath.includes('/auth') || fullPath === '/api/health') {
              tenantScope = 'GLOBAL_OR_PUBLIC';
            } else if (methodRoles.includes('super_admin') && methodRoles.length === 1) {
              tenantScope = 'GLOBAL';
            }

            endpoints.push({
              method: httpMethod,
              routePath: fullPath,
              controller: className,
              handler: methodName,
              file: path.relative(path.resolve(__dirname, '../..'), filePath).replace(/\\/g, '/'),
              authRequired: methodHasAuth && !isPublic,
              requiredRoles: methodRoles,
              tenantScope,
              queryParams,
              bodyType,
              expectedStatus,
            });
          }
        }
      });
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return endpoints;
}

const controllerFiles = getControllerFiles(controllersDir);
console.log(`Found ${controllerFiles.length} controller files.`);

let allEndpoints: DiscoveredEndpoint[] = [];
for (const file of controllerFiles) {
  const eps = parseController(file);
  allEndpoints = allEndpoints.concat(eps);
}

// Sort alphabetically by routePath, then method
allEndpoints.sort((a, b) => {
  if (a.routePath === b.routePath) {
    return a.method.localeCompare(b.method);
  }
  return a.routePath.localeCompare(b.routePath);
});

console.log(`\n======================================================`);
console.log(`TOTAL UNIQUE DISCOVERED ENDPOINTS: ${allEndpoints.length}`);
console.log(`======================================================\n`);

const summaryByController: Record<string, number> = {};
allEndpoints.forEach(ep => {
  summaryByController[ep.controller] = (summaryByController[ep.controller] || 0) + 1;
});

Object.entries(summaryByController).sort((a, b) => b[1] - a[1]).forEach(([ctrl, count]) => {
  console.log(`- ${ctrl}: ${count} endpoints`);
});

fs.writeFileSync(
  path.resolve(__dirname, '../discovered-endpoints.json'),
  JSON.stringify(allEndpoints, null, 2),
  'utf8'
);

console.log(`\nWritten all discovered endpoints to backend/discovered-endpoints.json`);

