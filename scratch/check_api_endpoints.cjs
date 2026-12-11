const fs = require('fs');
const path = require('path');

function getBackendRoutes() {
  const backendSrc = path.resolve(__dirname, '../backend/src');
  const files = fs.readdirSync(backendSrc, { recursive: true });
  const controllers = files.filter(f => f.endsWith('.controller.ts'));
  const routes = [];

  for (const cFile of controllers) {
    const fullPath = path.join(backendSrc, cFile);
    const content = fs.readFileSync(fullPath, 'utf8');

    // Extract @Controller('prefix')
    const cMatch = content.match(/@Controller\((?:['"`](.*?)['"`])?\)/);
    const prefix = cMatch ? (cMatch[1] || '') : '';

    // Extract route handlers: @Get('path'), @Post('path'), etc.
    const methodRegex = /@(Get|Post|Put|Patch|Delete)\((?:['"`](.*?)['"`])?\)/g;
    let match;
    while ((match = methodRegex.exec(content)) !== null) {
      const httpMethod = match[1].toUpperCase();
      const subPath = match[2] || '';
      const fullRoute = `/api/${prefix}/${subPath}`.replace(/\/+/g, '/').replace(/\/$/, '');
      routes.push({ file: cFile, httpMethod, route: fullRoute });
    }
  }
  return routes;
}

function getFrontendCalls() {
  const frontendServices = path.resolve(__dirname, '../frontend/src/services');
  const files = fs.readdirSync(frontendServices);
  const calls = [];

  for (const sFile of files) {
    if (!sFile.endsWith('.ts')) continue;
    const fullPath = path.join(frontendServices, sFile);
    const content = fs.readFileSync(fullPath, 'utf8');

    // Match apiClient.get('/...'), apiClient.post('/...'), etc.
    const callRegex = /apiClient\.(get|post|put|patch|delete)(?:<.*?>)?\(\s*['"`](.*?)['"`]/g;
    let match;
    while ((match = callRegex.exec(content)) !== null) {
      const httpMethod = match[1].toUpperCase();
      const rawPath = match[2];
      const normalizedPath = `/api/${rawPath.replace(/^\/api\/?/, '')}`.replace(/\/+/g, '/').replace(/\/$/, '');
      calls.push({ file: sFile, httpMethod, rawPath, normalizedPath });
    }
  }
  return calls;
}

const backendRoutes = getBackendRoutes();
const frontendCalls = getFrontendCalls();

console.log(`Extracted ${backendRoutes.length} backend routes and ${frontendCalls.length} frontend API calls.`);

// Check frontend calls against backend routes
const unmatched = [];
for (const call of frontendCalls) {
  // Convert parameterized routes: /api/patients/:id vs /api/patients/${id}
  const callBasePattern = call.normalizedPath
    .replace(/\$\{[^}]+\}/g, '[^/]+')
    .replace(/:[a-zA-Z0-9_]+/g, '[^/]+');
  const regex = new RegExp(`^${callBasePattern}$`);

  const hasMatch = backendRoutes.some(br => {
    const routePattern = br.route.replace(/:[a-zA-Z0-9_]+/g, '[^/]+');
    return new RegExp(`^${routePattern}$`).test(call.normalizedPath) || regex.test(br.route);
  });

  if (!hasMatch) {
    unmatched.push({
      service: call.file,
      method: call.httpMethod,
      path: call.rawPath,
      normalized: call.normalizedPath
    });
  }
}

console.log('Unmatched frontend API calls count:', unmatched.length);
if (unmatched.length > 0) {
  console.log('Unmatched sample:', JSON.stringify(unmatched.slice(0, 15), null, 2));
}

