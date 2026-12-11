import { Injectable, Logger } from '@nestjs/common';
import {
  HMS_MODULES,
  HmsModule,
  PermissionAction,
  normalizeModule,
} from './constants/permissions.constants';
import {
  FINAL_HMS_ROLES,
  OBSOLETE_ROLES,
  UserRole,
  isObsoleteRole,
  isValidRole,
} from './constants/roles.constants';
import { PERMISSION_MATRIX } from './constants/permission-matrix.constants';
import { RoleSeedData } from './interfaces/rbac.interface';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class RbacService {
  private readonly logger = new Logger(RbacService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Validates if a role is one of the 9 canonical HMS roles.
   */
  isValidRole(role: unknown): role is UserRole {
    return isValidRole(role);
  }

  /**
   * Checks if a role is a deprecated or obsolete role that must be rejected.
   */
  isObsoleteRole(role: unknown): boolean {
    return isObsoleteRole(role);
  }

  /**
   * Normalizes a module alias to its canonical 33-module HMS identifier.
   */
  normalizeModule(moduleName: string): string {
    return normalizeModule(moduleName);
  }

  /**
   * Evaluates if a given role satisfies the required roles check.
   */
  hasRole(userRole: unknown, requiredRoles: readonly UserRole[]): boolean {
    if (!this.isValidRole(userRole)) return false;
    if (this.isObsoleteRole(userRole)) return false;
    return requiredRoles.includes(userRole);
  }

  /**
   * Evaluates if a given role has permission to perform an action on a module.
   * Directly evaluates against the canonical 33-module × 9-role matrix.
   */
  hasPermission(
    userRole: unknown,
    moduleName: string,
    action: PermissionAction,
  ): boolean {
    // 1. Obsolete or invalid roles get immediate rejection
    if (!this.isValidRole(userRole)) return false;
    if (this.isObsoleteRole(userRole)) return false;

    // 2. Canonicalize module name (e.g. 'lab' -> 'laboratory', 'vitals' -> 'nursing')
    const canonicalModule = this.normalizeModule(moduleName) as HmsModule;
    const moduleMatrix = PERMISSION_MATRIX[canonicalModule];

    if (!moduleMatrix) {
      this.logger.warn(`Permission check for unrecognized module: ${moduleName}`);
      return false;
    }

    // 3. Super Admin always has full access per documented institutional rule
    if (userRole === 'super_admin') {
      const allowedActions = moduleMatrix['super_admin'] || [];
      return allowedActions.includes(action);
    }

    // 4. Role-specific evaluation
    const allowedActions = moduleMatrix[userRole] || [];
    return allowedActions.includes(action);
  }

  /**
   * Retrieves all permitted modules for a given role.
   */
  getAllowedModules(userRole: unknown): string[] {
    if (!this.isValidRole(userRole)) return [];
    return HMS_MODULES.filter((mod) => {
      const actions = PERMISSION_MATRIX[mod]?.[userRole] || [];
      return actions.length > 0;
    });
  }

  /**
   * Retrieves a structured list of all permissions for a role.
   */
  getRolePermissions(
    userRole: unknown,
  ): { module: string; actions: readonly PermissionAction[] }[] {
    if (!this.isValidRole(userRole)) return [];
    return HMS_MODULES.map((mod) => ({
      module: mod,
      actions: PERMISSION_MATRIX[mod]?.[userRole] || [],
    })).filter((item) => item.actions.length > 0);
  }

  /**
   * Seeds the 9 canonical roles and their canonical permissions idempotently.
   * Running multiple times will never create duplicate documents.
   */
  async seedRolesAndPermissions(): Promise<{
    rolesSeeded: number;
    permissionsSeeded: number;
  }> {
    const roleMetadata: Record<UserRole, RoleSeedData> = {
      super_admin: {
        code: 'super_admin',
        label: 'Super Admin',
        category: 'Administration',
        scope: 'ALL',
        description: 'Root system administration, audit compliance, and system-level RBAC.',
      },
      hospital_admin: {
        code: 'hospital_admin',
        label: 'Hospital Admin',
        category: 'Administration',
        scope: 'ALL',
        description: 'Facility operations, doctor management, bed allocations, and hospital billing.',
      },
      doctor: {
        code: 'doctor',
        label: 'Doctor',
        category: 'Clinical',
        scope: 'ASSIGNED',
        description: 'Clinical consultations, electronic prescriptions, IPD, and surgery.',
      },
      nurse: {
        code: 'nurse',
        label: 'Nurse',
        category: 'Clinical',
        scope: 'ASSIGNED',
        description: 'Inpatient ward nursing, vitals charting, bed updates, and patient intake.',
      },
      receptionist: {
        code: 'receptionist',
        label: 'Receptionist',
        category: 'Support',
        scope: 'ALL',
        description: 'Front desk intake, appointment scheduling, OPD queue, and intake billing.',
      },
      pharmacist: {
        code: 'pharmacist',
        label: 'Pharmacist',
        category: 'Clinical',
        scope: 'ALL',
        description: 'Prescription fulfillment, inventory stock control, and dispensing.',
      },
      accountant: {
        code: 'accountant',
        label: 'Accountant',
        category: 'Financial',
        scope: 'ALL',
        description: 'Invoice settlements, revenue ledgers, cashier reconciliations, and refunds.',
      },
      insurance_staff: {
        code: 'insurance_staff',
        label: 'Insurance Staff',
        category: 'Financial',
        scope: 'MINIMUM_CLAIM',
        description: 'TPA claims adjudication and pre-authorization. Patient creation denied.',
      },
      patient: {
        code: 'patient',
        label: 'Patient',
        category: 'Portal',
        scope: 'OWN',
        description: 'Self-service health portal for personal medical history and billing.',
      },
    };

    // 1. Seed Permissions
    let permissionsSeeded = 0;
    const allPermissionCodes: string[] = [];

    for (const moduleName of HMS_MODULES) {
      // Find all distinct actions across roles for this module
      const distinctActions = new Set<PermissionAction>();
      for (const role of FINAL_HMS_ROLES) {
        const actions = PERMISSION_MATRIX[moduleName][role];
        for (const act of actions) {
          distinctActions.add(act);
        }
      }

      for (const action of distinctActions) {
        const code = `${moduleName}:${action.toLowerCase()}`;
        allPermissionCodes.push(code);

        const permissionData = {
          module: moduleName,
          action,
          name: code,
          description: `Permission to ${action} ${moduleName}`,
        };
        await this.prisma.permission.upsert({
          where: { code },
          update: permissionData,
          create: { code, ...permissionData },
        });
        permissionsSeeded++;
      }
    }

    // 2. Seed Roles
    let rolesSeeded = 0;
    for (const roleCode of FINAL_HMS_ROLES) {
      const meta = roleMetadata[roleCode];
      const allowedModules = this.getAllowedModules(roleCode);

      // Collect specific permission codes for this role
      const rolePermCodes: string[] = [];
      for (const mod of allowedModules) {
        const actions = PERMISSION_MATRIX[mod as HmsModule][roleCode];
        for (const act of actions) {
          rolePermCodes.push(`${mod}:${act.toLowerCase()}`);
        }
      }

      const roleData = {
        name: meta.label,
        category: meta.category,
        scope: meta.scope,
        description: meta.description,
        allowedModules,
      };
      const role = await this.prisma.role.upsert({
        where: { code: roleCode },
        update: roleData,
        create: { code: roleCode, ...roleData },
      });

      // Replace the role's permission links with the current matrix.
      const permissions = await this.prisma.permission.findMany({
        where: { code: { in: rolePermCodes } },
        select: { id: true },
      });
      await this.prisma.$transaction([
        this.prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
        this.prisma.rolePermission.createMany({
          data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
          skipDuplicates: true,
        }),
      ]);
      rolesSeeded++;
    }

    // 3. Cleanup any obsolete roles if present
    await this.prisma.role.deleteMany({ where: { code: { in: [...OBSOLETE_ROLES] as string[] } } });

    this.logger.log(
      `RBAC Seed completed: ${rolesSeeded} roles and ${permissionsSeeded} permissions verified.`,
    );

    return { rolesSeeded, permissionsSeeded };
  }
}
