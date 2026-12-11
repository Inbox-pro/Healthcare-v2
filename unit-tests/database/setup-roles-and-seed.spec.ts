import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Static guards for setup_roles.sql, the Docker role init and prisma/seed.ts. The SQL was run
 * against PostgreSQL (PGlite) and the seed against an RLS-enforcing database as the
 * unprivileged role when written; these tests stop the reviewed defects coming back.
 */
describe('setup_roles.sql, docker role init and seed.ts', () => {
  const root = join(__dirname, '../..');
  const read = (p: string) => readFileSync(join(root, p), 'utf8');
  const setupRoles = read('backend/prisma/setup_roles.sql');
  const seed = read('backend/prisma/seed.ts');

  describe('setup_roles.sql', () => {
    it.each(['hms_app_password', 'app_user_password'])('refuses an empty or short %s before using it', (v) => {
      const check = setupRoles.indexOf(`SELECT length(:'${v}') >= 16 AS ${v}_ok \\gset`);
      const use = setupRoles.indexOf(`PASSWORD :'${v}'`);
      expect(check).toBeGreaterThan(-1);
      expect(check).toBeLessThan(use);
      expect(setupRoles).toContain(`RAISE EXCEPTION 'setup_roles: ${v} is empty or shorter than 16 characters'`);
    });

    it('revokes the app roles from _prisma_migrations after granting ALL TABLES', () => {
      const grant = setupRoles.indexOf('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO hms_app, app_user;');
      const revoke = setupRoles.indexOf('REVOKE ALL ON TABLE public._prisma_migrations FROM hms_app, app_user;');
      expect(grant).toBeGreaterThan(-1);
      expect(revoke).toBeGreaterThan(grant);
    });

    it('has a migration that removes non-owner access to the migration history', () => {
      const sql = read('backend/prisma/migrations/20261210140000_revoke_migration_history_access/migration.sql');
      expect(sql).toContain("to_regclass('public._prisma_migrations') IS NULL");
      expect(sql).toContain('a.grantee <> c.relowner');
      expect(sql).toContain('REVOKE ALL ON TABLE public._prisma_migrations FROM PUBLIC');
    });
  });

  it('docker role init refuses a login password shorter than 16 characters', () => {
    expect(read('docker/postgres-init/01-init-app-role.sh')).toContain('if [ "${#LOGIN_PASS}" -lt 16 ]; then');
  });

  describe('seed.ts', () => {
    it('runs every write in one transaction under the system tenant context', () => {
      expect(seed).toContain("set_config('app.current_user_role', 'super_admin', true)");
      expect(seed).toContain('await seed(tx, demoPassword)');
      // The seed body only receives the transaction client.
      expect(seed).toContain('async function seed(prisma: Prisma.TransactionClient, demoPassword: string)');
      expect(seed).not.toMatch(/const prisma = new PrismaClient\(\)/);
    });

    it('updates the same fields it creates for doctors, patients and users', () => {
      expect(seed).toMatch(/prisma\.doctor\.upsert\(\{[\s\S]*?update: profile,[\s\S]*?\.\.\.profile,/);
      expect(seed).toMatch(/prisma\.patient\.upsert\(\{[\s\S]*?update: profile,[\s\S]*?\.\.\.profile,/);
      expect(seed).toMatch(/prisma\.user\.upsert\(\{[\s\S]*?update: account,[\s\S]*?\.\.\.account,/);
      // Links a demo account must not have are cleared, not left as they were.
      expect(seed).toContain('doctorId: u.doctorId ?? null');
      expect(seed).toContain('patientId: u.patientId ?? null');
      expect(seed).toContain('hospitalId: u.isSuper ? null : hospital.id');
    });

    it('keys demo doctors by hospital and never overwrites another hospital\'s patient', () => {
      expect(seed).toContain('where: { hospitalId_customId: { hospitalId: hospital.id, customId: doc.customId } }');
      expect(seed).toContain("belongs to another hospital; refusing to overwrite it");
    });
  });
});
