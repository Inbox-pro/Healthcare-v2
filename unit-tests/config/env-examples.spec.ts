import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const yaml = require('../../backend/node_modules/js-yaml');

/**
 * Keeps .env.example (read by docker compose) and backend/.env.example (read by the backend)
 * complete and consistent with what the code and compose files actually read.
 */
describe('.env.example files', () => {
  const root = join(__dirname, '../..');
  const read = (p: string) => readFileSync(join(root, p), 'utf8');
  const vars = (text: string) => new Set([...text.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
  const rootExample = read('.env.example');
  const backendExample = read('backend/.env.example');
  const rootVars = vars(rootExample);
  const backendVars = vars(backendExample);

  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return sourceFiles(full);
      return /\.ts$/.test(name) && !/\.spec\.ts$/.test(name) ? [full] : [];
    });
  const readByBackend = new Set<string>();
  for (const file of [...sourceFiles(join(root, 'backend/src')), join(root, 'backend/prisma/seed.ts')]) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)|(?:configService|config)\.get(?:<[^>]*>)?\(\s*['"]([A-Z][A-Z0-9_]+)['"]/g)) {
      readByBackend.add(m[1] || m[2]);
    }
  }

  it('backend/.env.example documents every variable the backend reads', () => {
    expect([...readByBackend].filter((v) => !backendVars.has(v)).sort()).toEqual([]);
  });

  it('backend/.env.example documents the least-privilege role and the shared optional settings', () => {
    for (const v of ['POSTGRES_APP_USER', 'POSTGRES_APP_PASSWORD', 'APP_TIMEZONE', 'DOCUMENT_STORAGE_HOSTS']) {
      expect(backendVars.has(v)).toBe(true);
    }
  });

  it('documents the same variables in both files, apart from those only one side reads', () => {
    const composeOnly = ['BACKUP_RETENTION_DAYS'];
    const backendOnly = ['ALLOW_PRODUCTION_SEED', 'DB_ALWAYS_SCOPE_TENANT_TX', 'SEED_DEMO_DATA', 'SEED_DEMO_PASSWORD'];
    expect([...rootVars].filter((v) => !backendVars.has(v)).sort()).toEqual(composeOnly);
    expect([...backendVars].filter((v) => !rootVars.has(v)).sort()).toEqual(backendOnly);
  });

  it('uses the same IPv4 loopback host for local databases in both files', () => {
    for (const text of [rootExample, backendExample]) {
      expect(text).not.toMatch(/^[A-Z_]*DATABASE_URL=.*@localhost[:/]/m);
      for (const v of ['DATABASE_URL', 'TEST_DATABASE_URL', 'SHADOW_DATABASE_URL']) {
        expect(text).toMatch(new RegExp(`^${v}=postgresql://[^@]+@127\\.0\\.0\\.1:5432/`, 'm'));
      }
    }
  });

  it('ships no live SMTP host placeholder (it would reach production through compose)', () => {
    expect(rootExample).toMatch(/^SMTP_HOST=$/m);
    expect(backendExample).toMatch(/^SMTP_HOST=$/m);
  });

  it('uses placeholder app-role passwords long enough for setup_roles.sql and docker init', () => {
    for (const text of [rootExample, backendExample]) {
      expect((text.match(/^POSTGRES_APP_PASSWORD=(.*)$/m) || ['', ''])[1].length).toBeGreaterThanOrEqual(16);
    }
  });

  it('forwards every backend setting in the root .env to the production backend container', () => {
    const compose = yaml.load(read('docker-compose.prod.yml'));
    const env = Object.keys(compose.services.backend.environment);
    // Root variables that are for compose itself or other services, not the backend.
    const notForBackend = ['POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_DB', 'POSTGRES_APP_USER',
      'POSTGRES_APP_PASSWORD', 'BACKUP_RETENTION_DAYS', 'TEST_DATABASE_URL', 'SHADOW_DATABASE_URL',
      'NODE_ENV', 'PORT'];
    const missing = [...rootVars].filter((v) => !notForBackend.includes(v) && !env.includes(v));
    expect(missing.sort()).toEqual([]);
  });
});
