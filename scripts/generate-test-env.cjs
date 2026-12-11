const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const rootPw = crypto.randomBytes(24).toString('hex');
const appPw = crypto.randomBytes(24).toString('hex');
const pgPw = crypto.randomBytes(24).toString('hex');
const jwtAccess = crypto.randomBytes(32).toString('hex');
const jwtRefresh = crypto.randomBytes(32).toString('hex');
const bootstrapToken = crypto.randomBytes(32).toString('hex');

const envContent = [
  '# Auto-generated isolated test credentials for Phase 23D',
  'MONGO_ROOT_USER=admin_test_root',
  `MONGO_ROOT_PASSWORD=${rootPw}`,
  'MONGO_APP_USER=hms_test_app',
  `MONGO_APP_PASSWORD=${appPw}`,
  'MONGO_APP_DB=inbox_health_hms',
  'POSTGRES_USER=postgres_test',
  `POSTGRES_PASSWORD=${pgPw}`,
  'POSTGRES_DB=inbox_health_hms_test',
  `JWT_ACCESS_SECRET=${jwtAccess}`,
  `JWT_REFRESH_SECRET=${jwtRefresh}`,
  `BOOTSTRAP_TOKEN=${bootstrapToken}`,
  'FRONTEND_URL=http://localhost:8081',
  'CORS_ORIGIN=http://localhost:8081'
].join('\n') + '\n';

fs.writeFileSync(path.resolve(__dirname, '.env.test.local'), envContent, { mode: 0o600 });
console.log('SUCCESS: .env.test.local created securely with mode 0600 (zero secrets printed).');

