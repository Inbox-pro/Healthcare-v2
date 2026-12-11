import { readFileSync } from 'fs';
import { join } from 'path';
import { codeLookupHospital, idOrCodeWhere } from '../../backend/src/common/utils/tenant-scope.util';

/**
 * Tenant-bound records must have a hospital, and typed-in codes are unique per hospital
 * (migration 20261210130000_tenant_bound_keys). The migration itself was run against a real
 * PostgreSQL engine when written; these tests stop the schema and lookups drifting back.
 */
describe('tenant-bound keys', () => {
  const prismaDir = join(__dirname, '../../backend/prisma');
  const schema = readFileSync(join(prismaDir, 'schema.prisma'), 'utf8');
  const models = [...schema.matchAll(/model (\w+) \{([\s\S]*?)\n\}/g)].map((m) => ({ name: m[1], body: m[2] }));
  const model = (name: string) => models.find((m) => m.name === name)!.body;

  it('requires hospitalId on every hospital-bound model except the global ones', () => {
    // Super admins, system events and the shared medicine and imaging catalogues have no hospital.
    const mayBeGlobal = ['User', 'AuditLog', 'Notification', 'Medicine', 'ImagingTest'];
    const nullable = models.filter((m) => /\n\s+hospitalId\s+String\?/.test(m.body)).map((m) => m.name);
    expect(nullable.sort()).toEqual([...mayBeGlobal].sort());
    for (const m of models.filter((x) => !mayBeGlobal.includes(x.name) && /\n\s+hospitalId\s/.test(x.body))) {
      expect(m.body).not.toMatch(/\n\s+hospital\s+Hospital\?/);
    }
  });

  it('makes typed-in codes unique within a hospital, not across all hospitals', () => {
    const perHospital: Record<string, string> = {
      Doctor: 'customId', Nurse: 'customId', Staff: 'customId', Bed: 'customId', Ambulance: 'vehicleNumber',
    };
    for (const [name, field] of Object.entries(perHospital)) {
      const body = model(name);
      expect(body).toContain(`@@unique([hospitalId, ${field}])`);
      expect(body).not.toMatch(new RegExp(`\\n\\s+${field}\\s+String\\??\\s+@unique`));
    }
    // User codes stay global: auth resolves users across hospitals by id or code.
    expect(model('User')).toMatch(/\n\s+customId\s+String\?\s+@unique/);
  });

  it('ships the change as a migration that refuses rows with no hospital', () => {
    const sql = readFileSync(join(prismaDir, 'migrations/20261210130000_tenant_bound_keys/migration.sql'), 'utf8');
    expect(sql).toContain('RAISE EXCEPTION');
    expect(sql.indexOf('RAISE EXCEPTION')).toBeLessThan(sql.indexOf('SET NOT NULL'));
    expect(sql.match(/SET NOT NULL/g)).toHaveLength(26);
    expect(sql).toContain('CREATE UNIQUE INDEX "doctors_hospitalId_customId_key"');
    expect(sql).toContain('CREATE UNIQUE INDEX "ambulances_hospitalId_vehicleNumber_key"');
  });

  describe('idOrCodeWhere', () => {
    it('matches an id anywhere but a code only inside the given hospital', () => {
      expect(idOrCodeWhere('DOC-1', 'h1')).toEqual({
        OR: [{ id: 'DOC-1' }, { customId: 'DOC-1', hospitalId: 'h1' }],
      });
    });

    it('scopes every code field', () => {
      expect(idOrCodeWhere('MED-1', 'h1', ['customId', 'vehicleNumber'])).toEqual({
        OR: [
          { id: 'MED-1' },
          { customId: 'MED-1', hospitalId: 'h1' },
          { vehicleNumber: 'MED-1', hospitalId: 'h1' },
        ],
      });
    });

    it('matches codes in any hospital when none is given (Super Admin)', () => {
      expect(idOrCodeWhere('DOC-1', null)).toEqual({ OR: [{ id: 'DOC-1' }, { customId: 'DOC-1' }] });
    });
  });

  describe('codeLookupHospital', () => {
    it("uses the caller's hospital", () => {
      expect(codeLookupHospital({ role: 'nurse', hospitalId: 'h1' })).toBe('h1');
    });

    it('gives staff with no hospital a hospital that matches nothing (fails closed)', () => {
      const hosp = codeLookupHospital({ role: 'doctor', hospitalId: null });
      expect(hosp).toBeTruthy();
      expect(idOrCodeWhere('DOC-1', hosp).OR[1]).toEqual({ customId: 'DOC-1', hospitalId: hosp });
    });

    it('leaves a Super Admin without a hospital unrestricted', () => {
      expect(codeLookupHospital({ role: 'super_admin', hospitalId: null })).toBeNull();
      expect(codeLookupHospital({ role: 'super_admin', hospitalId: 'h2' })).toBe('h2');
    });
  });
});
