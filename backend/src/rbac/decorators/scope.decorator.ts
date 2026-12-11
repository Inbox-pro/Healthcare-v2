import { SetMetadata } from '@nestjs/common';
import { RoleScope } from '../constants/scopes.constants';

export const SCOPE_KEY = 'rbac_scope';
export const ISOLATION_OPTIONS_KEY = 'rbac_isolation_options';

export interface ScopeOptions {
  scope?: RoleScope;
  checkPatientIsolation?: boolean;
  checkHospitalIsolation?: boolean;
  checkDoctorAssignment?: boolean;
  checkNurseWardAssignment?: boolean;
}

/**
 * Decorator to require a minimum scope boundary on a route. ScopeGuard rejects users whose
 * role scope is narrower than the one required (see SCOPE_BREADTH in ScopeGuard).
 */
export const RequireScope = (scope: RoleScope) => SetMetadata(SCOPE_KEY, scope);

/**
 * Merges isolation options into any already present on the same target, so stacking
 * several isolation decorators on one route or controller adds their checks together
 * instead of the last one silently replacing the others.
 */
const mergeIsolationOptions =
  (options: ScopeOptions): ClassDecorator & MethodDecorator =>
  (target: any, _key?: string | symbol, descriptor?: PropertyDescriptor) => {
    const metadataTarget = descriptor ? descriptor.value : target;
    const existing: ScopeOptions = Reflect.getMetadata(ISOLATION_OPTIONS_KEY, metadataTarget) || {};
    Reflect.defineMetadata(ISOLATION_OPTIONS_KEY, { ...existing, ...options }, metadataTarget);
    return descriptor ?? target;
  };

/**
 * Decorator enforcing patient data isolation on a route.
 * (Patient isolation is always enforced by ScopeGuard; this makes the intent explicit.)
 */
export const EnforcePatientIsolation = () => mergeIsolationOptions({ checkPatientIsolation: true });

/**
 * Decorator enforcing multi-hospital tenant isolation on a route.
 * (Hospital isolation is always enforced by ScopeGuard; this makes the intent explicit.)
 */
export const EnforceHospitalIsolation = () => mergeIsolationOptions({ checkHospitalIsolation: true });

/**
 * Decorator restricting nurses to their assigned ward on a route: any ward or wardType
 * the request targets must match the nurse's assigned ward.
 */
export const EnforceNurseWardAssignment = () =>
  mergeIsolationOptions({ checkNurseWardAssignment: true });
