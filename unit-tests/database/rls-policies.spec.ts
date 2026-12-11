import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Static guards for the RLS policy scripts. The policies themselves were exercised against a
 * real PostgreSQL engine when written; these tests stop the three copies drifting apart and
 * stop the reviewed defects from coming back.
 */
describe('RLS policy scripts', () => {
  const prismaDir = join(__dirname, '../../backend/prisma');
  const read = (p: string) => readFileSync(join(prismaDir, p), 'utf8');
  const canonical = read('rls_policies.sql');
  const schema = read('schema.prisma');

  it('rls_policies.sql, apply_rls.sql and the newest RLS migration are identical', () => {
    expect(read('apply_rls.sql')).toBe(canonical);
    expect(read('migrations/20261210120000_rls_write_policies/migration.sql')).toBe(canonical);
  });

  it('separates reading from writing on clinical tables (patients read, staff write)', () => {
    // The clinical loop must not grant patient writes through one FOR ALL policy again.
    const clinicalLoop = canonical.split('FOREACH t IN ARRAY clinical_tables LOOP')[1].split('END LOOP;')[0];
    expect(clinicalLoop).not.toMatch(/FOR ALL/);
    expect(clinicalLoop).toContain('FOR SELECT');
    // Patient self-service writes are an explicit, short list.
    const patientWrites = canonical.split('patient_writes TEXT[][] := ARRAY[')[1].split('];')[0];
    expect(patientWrites.match(/\['\w+',\s*'(INSERT|UPDATE|DELETE)'\]/g)).toEqual([
      "['appointments',       'INSERT']",
      "['appointments',       'UPDATE']",
      "['hospital_documents', 'INSERT']",
    ]);
  });

  it('gives users, audit logs, patients and child tables per-command policies', () => {
    for (const name of ['user_read_policy', 'user_insert_policy', 'user_update_policy', 'user_delete_policy',
      'audit_read_policy', 'audit_insert_policy', 'patient_master_read_policy', 'patient_master_update_policy',
      'child_read_policy', 'child_staff_write_policy']) {
      expect(canonical).toContain(`CREATE POLICY ${name}`);
    }
    expect(canonical).toContain('CREATE TRIGGER users_guard_privileged_columns');
  });

  it('puts hospitals, RBAC tables, sessions and reset tokens under RLS', () => {
    const globalList = canonical.split('global_tables TEXT[] := ARRAY[')[1].split('];')[0];
    for (const t of ['hospitals', 'roles', 'permissions', 'role_permissions', 'auth_sessions', 'password_reset_tokens']) {
      expect(globalList).toContain(`'${t}'`);
    }
  });

  it('checks the lowercase super_admin role only', () => {
    expect(canonical).not.toMatch(/SUPER_ADMIN/);
    expect(canonical).toContain("'super_admin'");
  });

  it('treats empty settings as NULL in every context reader', () => {
    for (const setting of ['current_hospital_id', 'current_user_role', 'current_patient_id', 'current_user_id']) {
      expect(canonical).toContain(`NULLIF(current_setting('app.${setting}', true), '')`);
    }
  });

  it('never lets a missing role or context grant access', () => {
    expect(canonical).not.toMatch(/current_app_user_role\(\) IS NULL\s+OR/);
    expect(canonical).not.toMatch(/current_app_hospital_id\(\) IS NULL/);
    expect(canonical).not.toMatch(/OR "hospitalId" IS NULL/);
  });

  it('forces RLS on the managed tables', () => {
    expect(canonical).toContain("ALTER TABLE %I FORCE ROW LEVEL SECURITY");
  });

  it('covers every table with a hospitalId, and puts patient-owned ones under privacy rules', () => {
    const models = [...schema.matchAll(/model \w+ \{([\s\S]*?)\n\}/g)].map((m) => ({
      table: (m[1].match(/@@map\("(\w+)"\)/) || [])[1],
      hasHospital: /\n\s+hospitalId\s/.test(m[1]),
      hasPatient: /\n\s+patientId\s/.test(m[1]),
    }));
    const clinicalList = canonical.split('clinical_tables TEXT[] := ARRAY[')[1].split('];')[0];
    // Tables with their own dedicated patient-aware policy.
    const dedicated = ['users', 'beds', 'audit_logs'];

    const uncovered = models.filter((m) => m.hasHospital && m.table && !canonical.includes(`'${m.table}'`));
    expect(uncovered.map((m) => m.table)).toEqual([]);

    // Every mapped table is managed, not only those with a hospitalId.
    const unmanaged = models.filter((m) => m.table && !canonical.includes(`'${m.table}'`));
    expect(unmanaged.map((m) => m.table)).toEqual([]);

    const unprotected = models.filter(
      (m) => m.hasHospital && m.hasPatient && !dedicated.includes(m.table!) && !clinicalList.includes(`'${m.table}'`),
    );
    expect(unprotected.map((m) => m.table)).toEqual([]);
  });
});
