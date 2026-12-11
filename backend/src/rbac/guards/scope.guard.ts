import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { User } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { findLiveUser } from '../../auth/live-user-lookup';
import { DEFAULT_ROLE_SCOPES, RoleScope } from '../constants/scopes.constants';
import { ISOLATION_OPTIONS_KEY, SCOPE_KEY, ScopeOptions } from '../decorators/scope.decorator';
import { OwnershipService } from '../services/ownership.service';

@Injectable()
export class ScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly ownershipService: OwnershipService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const tokenUser = request.user;

    if (!tokenUser || !tokenUser.id) {
      throw new UnauthorizedException('Authentication required to access this resource');
    }

    // Resolve live user from database to ensure current roles and references
    // 1. Check PostgreSQL as primary source of truth within tenant context
    // Same query as before; reused from earlier in this request only if identical.
    // Lookup failure is treated as "user not found" below.
    const liveUser: any = await findLiveUser(
      this.prisma,
      request,
      {
        OR: [
          { id: tokenUser.id },
          ...(tokenUser.email ? [{ email: tokenUser.email }] : []),
        ],
      },
      {
        role: tokenUser.role,
        hospitalId: tokenUser.hospitalId,
        userId: tokenUser.id,
      },
    );

    if (!liveUser) {
      throw new UnauthorizedException('User account no longer exists');
    }

    // Account status verification
    if (!liveUser.isActive || liveUser.status === 'Inactive') {
      throw new ForbiddenException('Account is inactive. Access denied.');
    }
    if (liveUser.isLocked || liveUser.status === 'Locked') {
      throw new ForbiddenException('Account is locked. Access denied.');
    }
    if (liveUser.status === 'Suspended') {
      throw new ForbiddenException('Account is suspended. Access denied.');
    }

    // Attach fresh live user references to request for downstream handlers
    request.user = {
      ...request.user,
      id: liveUser.id || (liveUser._id ? liveUser._id.toString() : tokenUser.id),
      role: liveUser.role,
      // Live value only: falling back to the token's hospitalId would keep a user who was
      // removed from a hospital scoped to it until their access token expires.
      hospitalId: liveUser.hospitalId ? liveUser.hospitalId.toString() : undefined,
      // Live values only, for the same reason: an account unlinked from its doctor or patient
      // record must lose that record's access now, not when the access token expires. An
      // empty value is kept empty rather than filled in from the token.
      doctorId: liveUser.doctorId ? liveUser.doctorId.toString() : undefined,
      patientId: liveUser.patientId ? liveUser.patientId.toString() : undefined,
      doctorCode: liveUser.doctorCode || undefined,
      patientCode: liveUser.patientCode || undefined,
      status: liveUser.status,
      // Scope of the live role (the token's role may be out of date).
      scope: DEFAULT_ROLE_SCOPES[liveUser.role as keyof typeof DEFAULT_ROLE_SCOPES] || 'NONE',
    };

    const userScope: RoleScope = request.user.scope;

    // Route/controller metadata from @RequireScope and the isolation decorators.
    const targets = [context.getHandler(), context.getClass()];
    const requiredScope = this.reflector.getAllAndOverride<RoleScope | undefined>(SCOPE_KEY, targets);
    // Options only ever add checks, so class- and handler-level options are merged.
    const isolationOptions: ScopeOptions =
      this.reflector.getAllAndMerge<ScopeOptions>(ISOLATION_OPTIONS_KEY, targets) || {};

    // 0. REQUIRED SCOPE BOUNDARY
    if (requiredScope && !scopeSatisfies(userScope, requiredScope)) {
      throw new ForbiddenException(
        `Access denied: This resource requires ${requiredScope} scope.`,
      );
    }

    // The patient, hospital and doctor checks below are baseline invariants and always run;
    // decorator options can add checks but never switch these off.

    // 1. PATIENT ISOLATION (OWN SCOPE)
    // If the authenticated user is a patient, enforce strict patient isolation across all inputs
    if (liveUser.role === 'patient') {
      this.enforcePatientDataIsolation(request, liveUser);
    }

    // 2. HOSPITAL-WIDE TENANT ISOLATION
    // Every non-super-admin is bounded to their own hospital. A user with no hospital
    // assignment is not exempt: any hospital they target is rejected (fail closed).
    if (liveUser.role !== 'super_admin') {
      this.enforceHospitalDataIsolation(request, liveUser);
    }

    // 3. DOCTOR ASSIGNMENT SCOPE
    if (liveUser.role === 'doctor') {
      this.enforceDoctorAssignmentScope(request, liveUser);
    }

    // 3b. NURSE WARD ASSIGNMENT (routes opting in via @EnforceNurseWardAssignment)
    if (liveUser.role === 'nurse' && isolationOptions.checkNurseWardAssignment) {
      await this.enforceNurseWardScope(request, liveUser);
    }

    // 4. INSURANCE STAFF MINIMUM CLAIM SCOPE
    if (liveUser.role === 'insurance_staff') {
      // Ensure insurance staff cannot create patients
      if (
        request.method === 'POST' &&
        (request.path?.includes('/patients') || request.url?.includes('/patients'))
      ) {
        throw new ForbiddenException('Access denied: Insurance staff cannot create patients');
      }
    }

    return true;
  }

  /**
   * Enforces patient data isolation across URL params, query strings, and request bodies.
   */
  private enforcePatientDataIsolation(request: any, liveUser: User): void {
    const params = request.params || {};
    const query = request.query || {};
    const body = request.body || {};

    // Collect all candidate target patient identifiers submitted by the client
    const candidateTargets = [
      params.patientId,
      params.patientCustomId,
      params.patientCode,
      query.patientId,
      query.patientCustomId,
      query.patientCode,
      body.patientId,
      body.patientCustomId,
      body.patientCode,
    ].filter(Boolean);

    // If route is a /patients/:id route, params.id could represent a patient ID
    if (params.id && (request.path?.includes('/patients') || request.url?.includes('/patients'))) {
      candidateTargets.push(params.id);
    }

    // Verify all candidate targets against the authenticated user's legitimate identity
    for (const target of candidateTargets) {
      this.ownershipService.enforcePatientIsolation(liveUser, target);
    }

    // Hardening against request body manipulation:
    // Automatically bind the immutable authenticated patient ID and Code to request.body
    if (request.body && typeof request.body === 'object') {
      if (liveUser.patientId) {
        request.body.patientId = liveUser.patientId.toString();
      }
      if (liveUser.patientCode) {
        request.body.patientCustomId = liveUser.patientCode;
        request.body.patientCode = liveUser.patientCode;
      }
    }
  }

  /**
   * Enforces hospital isolation across URL params, query strings, and request bodies.
   */
  private enforceHospitalDataIsolation(request: any, liveUser: User): void {
    const params = request.params || {};
    const query = request.query || {};
    const body = request.body || {};

    const candidateHospitalIds = [
      params.hospitalId,
      query.hospitalId,
      body.hospitalId,
    ].filter(Boolean);

    for (const hospId of candidateHospitalIds) {
      this.ownershipService.enforceHospitalIsolation(liveUser, hospId);
    }
  }

  /**
   * Enforces doctor assignment boundaries when a specific doctor target is provided.
   */
  private enforceDoctorAssignmentScope(request: any, liveUser: User): void {
    const params = request.params || {};
    const query = request.query || {};
    const body = request.body || {};

    const candidateDocIds = [
      params.doctorId,
      params.doctorCode,
      params.doctorCustomId,
      query.doctorId,
      query.doctorCode,
      body.doctorId,
      body.doctorCode,
    ].filter(Boolean);

    for (const docId of candidateDocIds) {
      this.ownershipService.enforceDoctorAssignment(liveUser, docId);
    }
  }

  /**
   * Enforces nurse ward assignment when the request targets a specific ward.
   * The assigned ward lives on the Nurse record (linked by userId), not on User.
   */
  private async enforceNurseWardScope(request: any, liveUser: User): Promise<void> {
    const params = request.params || {};
    const query = request.query || {};
    const body = request.body || {};

    const candidateWards = [
      params.ward,
      params.wardType,
      query.ward,
      query.wardType,
      body.ward,
      body.wardType,
    ].filter(Boolean);

    // Only look the nurse up when there is something to check.
    if (candidateWards.length === 0) return;

    let assignedWard: string | null = null;
    try {
      const nurse = await this.prisma.withTenantContext(
        { role: liveUser.role, hospitalId: liveUser.hospitalId, userId: liveUser.id },
        (tx) =>
          tx.nurse.findFirst({
            where: { userId: liveUser.id },
            select: { assignedWard: true },
          }),
      );
      assignedWard = nurse?.assignedWard ?? null;
    } catch {
      // Lookup failure leaves assignedWard null, which is denied below (fail closed).
    }

    const nurseUser = { ...liveUser, assignedWard };
    for (const ward of candidateWards) {
      this.ownershipService.enforceNurseWardAssignment(nurseUser, ward);
    }
  }
}

/**
 * Breadth of each scope. A user satisfies a required scope when their own scope is at
 * least as broad. MINIMUM_CLAIM is a separate, restricted view: only ALL, HOSPITAL_WIDE
 * and MINIMUM_CLAIM itself satisfy it, and it satisfies nothing else.
 */
const SCOPE_BREADTH: Record<RoleScope, number> = {
  ALL: 4,
  HOSPITAL_WIDE: 3,
  ASSIGNED: 2,
  OWN: 1,
  MINIMUM_CLAIM: 0,
  NONE: -1,
};

export function scopeSatisfies(userScope: RoleScope, requiredScope: RoleScope): boolean {
  if (userScope === requiredScope) return true;
  if (userScope === 'NONE' || userScope === 'MINIMUM_CLAIM') return false;
  if (requiredScope === 'MINIMUM_CLAIM') {
    return userScope === 'ALL' || userScope === 'HOSPITAL_WIDE';
  }
  return SCOPE_BREADTH[userScope] >= SCOPE_BREADTH[requiredScope];
}
