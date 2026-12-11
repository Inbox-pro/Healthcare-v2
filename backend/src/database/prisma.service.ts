import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { TenantContextService } from './tenant-context.service';

function enforceSecurePostgresUrl(
  rawUrl: string | undefined,
  isProd: boolean,
  logger: Logger,
): string | undefined {
  if (!rawUrl || !isProd) {
    return rawUrl;
  }

  const isLocal =
    rawUrl.includes('127.0.0.1') ||
    rawUrl.includes('localhost') ||
    rawUrl.includes('@postgres:') ||
    rawUrl.includes('@postgres/') ||
    rawUrl.includes('host.docker.internal');

  if (!isLocal) {
    if (rawUrl.includes('sslmode=disable')) {
      logger.error(
        'CRITICAL: Insecure remote PostgreSQL connection (sslmode=disable) is prohibited in production mode.',
      );
      throw new Error(
        '[FATAL DATABASE CONFIGURATION] sslmode=disable is prohibited for remote PostgreSQL in production.',
      );
    }

    if (!rawUrl.includes('sslmode=')) {
      logger.log(
        'Enforcing encrypted transport for remote PostgreSQL database (appending sslmode=require)',
      );
      const separator = rawUrl.includes('?') ? '&' : '?';
      return `${rawUrl}${separator}sslmode=require`;
    }
  }

  return rawUrl;
}

/**
 * Option flag (stripped before reaching Prisma) for transactions that set their own tenant
 * scope: the per-query extension and withTenantContext.
 */
export const SKIP_AMBIENT_SCOPE = Symbol('skipAmbientTenantScope');

type TenantScope = {
  hospitalId?: string | null;
  role?: string | null;
  userId?: string | null;
  patientId?: string | null;
};

/**
 * Core database service extending PrismaClient.
 * Provides resilient PostgreSQL connection pooling, SSL transport enforcement,
 * and multi-tenant transaction scoping for PostgreSQL Row-Level Security (RLS).
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private _isAvailable = false;
  private _extendedClient: any;
  /**
   * Connection-role facts used to decide whether to SET LOCAL ROLE app_user. Cached only
   * after a successful read: a transient error leaves it null and the next tenant
   * transaction reads it again. (Before, any error, even a dropped connection at startup,
   * permanently disabled the switch, so every later query ran as superuser and bypassed RLS.)
   */
  private _roleInfo: { isSuperuser: boolean; hasAppUser: boolean } | null = null;
  private _warnedMissingAppUser = false;
  private _rlsCannotApply = false;

  /**
   * Indicates whether the PostgreSQL database connection is established and healthy.
   */
  get isAvailable(): boolean {
    return this._isAvailable;
  }

  /**
   * True only when PostgreSQL itself guarantees that Row-Level Security policies can never
   * apply to this connection: the connection role has BYPASSRLS and is not a superuser (so the
   * code never switches to the app_user role). In that case the per-query tenant transaction
   * (BEGIN, set_config, query, COMMIT) has no effect on any result; it only adds three
   * database round trips to every query. The app_* settings are read only by RLS policy
   * functions (prisma/migrations/*enable_row_level_security*), never by application code.
   *
   * Defaults to false (keep the tenant transaction) and stays false if detection fails or
   * DB_ALWAYS_SCOPE_TENANT_TX=true. With a production role that does not bypass RLS, nothing
   * changes.
   */
  get rlsCannotApply(): boolean {
    return this._rlsCannotApply;
  }

  /**
   * Reads the connection role's attributes and decides rlsCannotApply. Fail-safe.
   */
  async detectRlsApplicability(): Promise<void> {
    this._rlsCannotApply = false;
    if (process.env.DB_ALWAYS_SCOPE_TENANT_TX === 'true') {
      this.logger.log('Tenant transaction kept for every query (DB_ALWAYS_SCOPE_TENANT_TX=true).');
      return;
    }
    try {
      const rows: any[] = await this.$queryRawUnsafe(
        'SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;',
      );
      const role = rows?.[0];
      this._rlsCannotApply = Boolean(role && role.rolbypassrls === true && role.rolsuper === false);
      this.logger.log(
        this._rlsCannotApply
          ? 'Database role bypasses Row-Level Security and is not a superuser: RLS policies cannot apply to this connection, so queries run without the per-query tenant transaction. Hospital isolation is enforced by application guards and service filters.'
          : 'Row-Level Security can apply to this connection: every query runs in its tenant transaction.',
      );
    } catch (err: any) {
      this._rlsCannotApply = false;
      this.logger.warn(`Could not read database role attributes (${err.message}); keeping tenant transactions.`);
    }
  }

  constructor(
    @Optional() private readonly tenantContextService?: TenantContextService,
  ) {
    const isProd = process.env.NODE_ENV === 'production';
    const isTest = process.env.NODE_ENV === 'test';
    const rawDatabaseUrl =
      isTest && process.env.TEST_DATABASE_URL
        ? process.env.TEST_DATABASE_URL
        : process.env.DATABASE_URL;
    const logger = new Logger(PrismaService.name);
    const databaseUrl = enforceSecurePostgresUrl(rawDatabaseUrl, isProd, logger);

    super({
      datasources: databaseUrl
        ? {
            db: {
              url: databaseUrl,
            },
          }
        : undefined,
      log: isProd
        ? ['error', 'warn']
        : isTest
        ? ['error']
        : [
            { emit: 'event', level: 'query' },
            { emit: 'stdout', level: 'info' },
            { emit: 'stdout', level: 'warn' },
            { emit: 'stdout', level: 'error' },
          ],
    });

    const self = this;
    const explicitServiceMembers = new Set([
      'withTenantContext',
      'applyTenantContext',
      'isAvailable',
      'rlsCannotApply',
      '_rlsCannotApply',
      'detectRlsApplicability',
      'onModuleInit',
      'onModuleDestroy',
      'logger',
      '_isAvailable',
      'tenantContextService',
      '_extendedClient',
      '$connect',
      '$disconnect',
      '$transaction',
      '$queryRaw',
      '$queryRawUnsafe',
      '$executeRaw',
      '$executeRawUnsafe',
    ]);

    this._extendedClient = this.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const ctx = tenantContextService?.getContext();
            if (!ctx || ctx.isUnauthenticated) {
              return query(args);
            }
            // RLS provably cannot apply to this connection (see rlsCannotApply): the tenant
            // transaction would not change the result, only add three round trips.
            if (self._rlsCannotApply) {
              return query(args);
            }

            const modelKey = model.charAt(0).toLowerCase() + model.slice(1);
            return self.$transaction(
              async (tx: any) => {
                await self.scopeTransaction(tx, ctx);
                return tx[modelKey][operation](args);
              },
              // This transaction scopes itself; the $transaction override must not do it again.
              { maxWait: 10000, timeout: 15000, [SKIP_AMBIENT_SCOPE]: true } as any,
            );
          },
        },
      },
    });

    return new Proxy(this, {
      get(target: any, prop: string | symbol, receiver: any) {
        if (typeof prop === 'string' && explicitServiceMembers.has(prop)) {
          const val = target[prop];
          return typeof val === 'function' ? val.bind(target) : val;
        }
        if (typeof prop === 'string' && target._extendedClient && prop in target._extendedClient) {
          return target._extendedClient[prop];
        }
        const val = Reflect.get(target, prop, receiver);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });
  }

  /**
   * NestJS lifecycle hook: establishes connection to PostgreSQL on application bootstrap.
   */
  async onModuleInit() {
    const hasConfiguredUrl = !!(
      process.env.DATABASE_URL ||
      (process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL)
    );

    if (!hasConfiguredUrl) {
      // PostgreSQL is the only database: the API cannot serve anything without it.
      throw new Error('DATABASE_URL is not configured. PostgreSQL is required to start the HMS backend.');
    }

    // Prisma reconnects lazily on the next query, so a database that is briefly unreachable at
    // boot must not leave the service marked unavailable for the life of the process.
    this._isAvailable = true;
    try {
      await this.$connect();
      this.logger.log('✅ PostgreSQL connection established via Prisma Client');
      await this.detectRlsApplicability();
    } catch (err: any) {
      this.logger.warn(
        `⚠️ Could not immediately connect to PostgreSQL (${err.message}). Queries will retry the connection.`,
      );
    }
  }

  /**
   * NestJS lifecycle hook: gracefully closes database connections on application shutdown.
   */
  async onModuleDestroy() {
    if (this._isAvailable) {
      this._isAvailable = false;
      await this.$disconnect();
      this.logger.log('PostgreSQL connection disconnected cleanly');
    }
  }


  /**
   * Applies transaction-local session variables for PostgreSQL Row-Level Security (RLS).
   * Transaction-local variables (set_config with is_local = true) automatically reset
   * on transaction commit/rollback, preventing cross-tenant leakage in connection pools.
   */
  async applyTenantContext(
    tx: Prisma.TransactionClient,
    context?: {
      hospitalId?: string | null;
      role?: string | null;
      userId?: string | null;
      patientId?: string | null;
    },
  ): Promise<void> {
    const activeCtx = this.tenantContextService?.getContext();
    const hospitalId =
      context?.hospitalId !== undefined
        ? context.hospitalId || ''
        : activeCtx?.hospitalId || '';
    const role =
      context?.role !== undefined
        ? context.role || ''
        : activeCtx?.role || '';
    const userId =
      context?.userId !== undefined
        ? context.userId || ''
        : activeCtx?.userId || '';
    const patientId =
      context?.patientId !== undefined
        ? context.patientId || ''
        : activeCtx?.patientId || '';

    await this.scopeTransaction(tx, { hospitalId, role, userId, patientId });
  }

  /**
   * Reads (and caches) whether the connection role is a superuser and whether app_user
   * exists. Errors propagate and nothing is cached, so a transient failure is retried by the
   * next transaction instead of being remembered as "cannot switch".
   */
  private async getRoleInfo(tx: any): Promise<{ isSuperuser: boolean; hasAppUser: boolean }> {
    if (this._roleInfo) return this._roleInfo;
    const rows: any[] = await tx.$queryRawUnsafe(
      `SELECT r.rolsuper AS is_superuser,
              EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') AS has_app_user
         FROM pg_roles r
        WHERE r.rolname = current_user;`,
    );
    const row = rows?.[0];
    if (!row || typeof row.is_superuser !== 'boolean') {
      throw new Error('[RLS] Could not determine the database connection role; refusing to run the tenant query.');
    }
    this._roleInfo = { isSuperuser: row.is_superuser, hasAppUser: row.has_app_user === true };
    return this._roleInfo;
  }

  /**
   * Superusers bypass Row-Level Security, so a non-super_admin tenant transaction on a
   * superuser connection switches to the unprivileged app_user role (transaction-local,
   * reset on commit/rollback). Fails closed: if the switch errors, the error propagates and
   * the transaction aborts; it never carries on as superuser. A superuser connection without
   * an app_user role is refused in production (RLS could not apply) and warned about once
   * elsewhere (run prisma/setup_roles.sql).
   */
  private async switchToAppUser(tx: any): Promise<void> {
    const info = await this.getRoleInfo(tx);
    if (!info.isSuperuser) return; // RLS already applies to the login role itself.
    if (!info.hasAppUser) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          '[RLS] Connected as a PostgreSQL superuser but the app_user role does not exist, so Row-Level Security cannot be enforced. Refusing tenant queries; run prisma/setup_roles.sql or connect as a non-superuser role.',
        );
      }
      if (!this._warnedMissingAppUser) {
        this._warnedMissingAppUser = true;
        this.logger.warn(
          'Connected as a PostgreSQL superuser without an app_user role: Row-Level Security is NOT enforced in this environment (refused in production). Run prisma/setup_roles.sql to enable it.',
        );
      }
      return;
    }
    await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
  }

  /** Applies the RLS role switch and transaction-local settings for a tenant scope. */
  private async scopeTransaction(tx: any, scope: TenantScope): Promise<void> {
    const role = scope.role || '';
    if (role && role.toLowerCase() !== 'super_admin') {
      await this.switchToAppUser(tx);
    }
    await tx.$queryRawUnsafe(
      `SELECT set_config('app.current_hospital_id', $1, true),
              set_config('app.current_user_role', $2, true),
              set_config('app.current_user_id', $3, true),
              set_config('app.current_patient_id', $4, true);`,
      scope.hospitalId || '',
      role,
      scope.userId || '',
      scope.patientId || '',
    );
  }

  /**
   * Interactive transactions opened directly with prisma.$transaction(async (tx) => ...)
   * get the caller's tenant scope (from the request's AsyncLocalStorage context) before the
   * callback runs. `tx` is a plain transaction client that the per-query extension does
   * not reach, so these transactions used to run with no RLS settings at all unless the
   * caller remembered applyTenantContext. A later explicit applyTenantContext in the same
   * transaction still overrides the values. Batch (array) transactions are passed through.
   */
  $transaction<R>(
    fn: (tx: Prisma.TransactionClient) => Promise<R>,
    options?: { maxWait?: number; timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<R>;
  $transaction<P extends Prisma.PrismaPromise<any>[]>(
    queries: [...P],
    options?: { isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<{ [K in keyof P]: Awaited<P[K]> }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  $transaction(arg: any, options?: any): any {
    let prismaOptions = options;
    let skipScope = false;
    if (options && typeof options === 'object' && options[SKIP_AMBIENT_SCOPE]) {
      skipScope = true;
      const { maxWait, timeout, isolationLevel } = options;
      prismaOptions = Object.fromEntries(
        Object.entries({ maxWait, timeout, isolationLevel }).filter(([, v]) => v !== undefined),
      );
    }
    const base = (fn: any, opts?: any) => (super.$transaction as any).call(this, fn, opts);
    if (typeof arg !== 'function' || skipScope) {
      return base(arg, prismaOptions);
    }
    return base(async (tx: any) => {
      const ctx = this.tenantContextService?.getContext();
      if (ctx && !ctx.isUnauthenticated && !this._rlsCannotApply) {
        await this.scopeTransaction(tx, ctx);
      }
      return arg(tx);
    }, prismaOptions);
  }

  /**
   * Executes a database operation within a scoped PostgreSQL transaction that sets
   * transaction-local session variables for PostgreSQL Row-Level Security (RLS).
   *
   * Automatically resolves context from TenantContextService (AsyncLocalStorage)
   * if not explicitly passed as the first argument.
   */
  async withTenantContext<T>(
    contextOrFn:
      | {
          hospitalId?: string | null;
          role?: string | null;
          userId?: string | null;
          patientId?: string | null;
        }
      | ((tx: Prisma.TransactionClient) => Promise<T>),
    maybeFn?: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    let context:
      | {
          hospitalId?: string | null;
          role?: string | null;
          userId?: string | null;
          patientId?: string | null;
        }
      | undefined;
    let fn: (tx: Prisma.TransactionClient) => Promise<T>;

    if (typeof contextOrFn === 'function') {
      fn = contextOrFn;
      context = undefined; // Will default to tenantContextService in applyTenantContext
    } else {
      context = contextOrFn;
      fn = maybeFn!;
    }

    return this.$transaction(
      async (tx) => {
        // The transaction is always kept (callers may run several statements that must be
        // atomic). The RLS settings are skipped only when RLS provably cannot apply.
        if (!this._rlsCannotApply) {
          await this.applyTenantContext(tx, context);
        }
        return fn(tx);
      },
      // Scoped explicitly above (with the caller's context, if given).
      { maxWait: 10000, timeout: 15000, [SKIP_AMBIENT_SCOPE]: true } as any,
    );
  }
}
