import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';

/**
 * Strongly-typed Tenant Context representing the verified institutional identity
 * for the current asynchronous execution chain.
 */
export interface TenantContext {
  readonly hospitalId: string | null;
  readonly role: string | null;
  readonly userId: string | null;
  readonly patientId: string | null;
  readonly isSuperAdmin: boolean;
  readonly isPatient: boolean;
  readonly isUnauthenticated: boolean;
  readonly isSystemOperation: boolean;
}

const DEFAULT_UNAUTHENTICATED_CONTEXT: TenantContext = Object.freeze({
  hospitalId: null,
  role: null,
  userId: null,
  patientId: null,
  isSuperAdmin: false,
  isPatient: false,
  isUnauthenticated: true,
  isSystemOperation: false,
});

@Injectable()
export class TenantContextService {
  private readonly logger = new Logger(TenantContextService.name);
  private static readonly storage = new AsyncLocalStorage<TenantContext>();

  /**
   * Retrieves the current asynchronous tenant context.
   * Returns undefined if called outside of an active TenantContext execution chain.
   */
  getContext(): TenantContext | undefined {
    return TenantContextService.storage.getStore();
  }

  /**
   * Retrieves the current context or throws an UnauthorizedException if unauthenticated,
   * or ForbiddenException if context is missing.
   */
  getRequiredContext(): TenantContext {
    const ctx = this.getContext();
    if (!ctx || ctx.isUnauthenticated) {
      throw new UnauthorizedException('Authentication required: Tenant context is not established');
    }
    return ctx;
  }

  /**
   * Helper to retrieve verified hospitalId. Throws ForbiddenException if non-super-admin
   * user lacks a valid hospital assignment.
   */
  getHospitalId(): string | null {
    const ctx = this.getContext();
    if (!ctx) return null;
    if (ctx.isSuperAdmin || ctx.isSystemOperation) {
      return ctx.hospitalId;
    }
    if (!ctx.hospitalId) {
      throw new ForbiddenException('Access denied: User is not assigned to an active hospital facility');
    }
    return ctx.hospitalId;
  }

  /**
   * Returns true if the active execution chain is authorized with Super Administrator privileges.
   */
  isSuperAdmin(): boolean {
    const ctx = this.getContext();
    return Boolean(ctx?.isSuperAdmin || ctx?.isSystemOperation);
  }

  /**
   * Runs an asynchronous callback within a specified TenantContext boundary.
   * Guarantees context isolation across concurrent asynchronous operations.
   */
  run<T>(context: TenantContext, fn: () => T | Promise<T>): T | Promise<T> {
    return TenantContextService.storage.run(context, fn);
  }

  /**
   * Runs an asynchronous callback within an authorized system operation context
   * (e.g. database migrations, bootstrap scripts, internal background maintenance).
   */
  runSystemContext<T>(fn: () => T | Promise<T>): T | Promise<T> {
    const systemContext: TenantContext = Object.freeze({
      hospitalId: null,
      // 'super_admin', not 'system': this role is what reaches the database. PrismaService
      // skips the SET LOCAL ROLE app_user switch only for super_admin, and the RLS policies
      // exempt only app.current_user_role = 'super_admin', so a 'system' role ran as app_user
      // with no hospital and every RLS-protected query returned 0 rows. isSystemOperation
      // still tells a system operation apart from a signed-in Super Admin.
      role: 'super_admin',
      userId: 'system',
      patientId: null,
      isSuperAdmin: true,
      isPatient: false,
      isUnauthenticated: false,
      isSystemOperation: true,
    });
    return this.run(systemContext, fn);
  }

  /**
   * Safely constructs an immutable TenantContext strictly from a verified user object
   * populated by JwtAuthGuard / ScopeGuard.
   *
   * SECURITY INVARIANT:
   * Never extracts or trusts tenant parameters from raw HTTP request headers, query strings,
   * URL route parameters, or request bodies.
   */
  createFromVerifiedUser(user?: any): TenantContext {
    if (!user || (!user.id && !user._id)) {
      return DEFAULT_UNAUTHENTICATED_CONTEXT;
    }

    const userId = (user.id || user._id)?.toString().trim() || null;
    const role = user.role ? String(user.role).trim().toLowerCase() : null;
    const isSuperAdmin = role === 'super_admin';
    const isPatient = role === 'patient';

    // Normalize hospitalId from verified database identity
    let hospitalId: string | null = null;
    if (user.hospitalId) {
      hospitalId = String(user.hospitalId).trim();
    }

    // Normalize patientId from verified database identity
    let patientId: string | null = null;
    if (user.patientId) {
      patientId = String(user.patientId).trim();
    }

    return Object.freeze({
      hospitalId,
      role,
      userId,
      patientId,
      isSuperAdmin,
      isPatient,
      isUnauthenticated: false,
      isSystemOperation: false,
    });
  }
}

