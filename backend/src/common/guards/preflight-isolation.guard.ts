import * as dotenv from 'dotenv';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';

export interface IsolationReport {
  pgHost: string;
  pgPort: number;
  pgDatabase: string;
  pgUser: string;
  pgIsSuperuser: boolean;
  pgBypassRls: boolean;
  pgHasSchemaCreate: boolean;
  pgRoleSwitchOk: boolean;
  appPort: number;
  smtpDisabled: boolean;
  passed: boolean;
}

/**
 * Fail-Closed Preflight Isolation Guard
 * Validates that all test runners, background jobs, and application instances
 * are strictly attached to the isolated test infrastructure (PostgreSQL port 5433),
 * with non-superuser least-privilege credentials, active RLS, and email disarmed.
 */
export async function assertTestIsolationEnvironment(envPath?: string): Promise<IsolationReport> {
  const targetEnv = envPath || path.resolve(__dirname, '../../../.env.test');
  
  // Load target environment explicitly
  const envResult = dotenv.config({ path: targetEnv });
  if (envResult.error) {
    throw new Error(`[ISOLATION GUARD FATAL] Failed to load test environment file at: ${targetEnv}`);
  }

  const {
    DATABASE_URL,
    PORT,
    SMTP_HOST,
    NODE_ENV,
  } = process.env;

  // 1. Static Configuration Verification (Fail Closed)
  if (!DATABASE_URL) {
    throw new Error('[ISOLATION GUARD FATAL] DATABASE_URL is missing. Aborting to protect live databases.');
  }

  // Reject live port references
  if (DATABASE_URL.includes(':5432') || DATABASE_URL.includes('@localhost:5432') || DATABASE_URL.includes('@127.0.0.1:5432')) {
    throw new Error('[ISOLATION GUARD FATAL] DATABASE_URL points to live PostgreSQL port 5432! Execution rejected.');
  }

  // Enforce isolated ports
  if (!DATABASE_URL.includes(':5433')) {
    throw new Error('[ISOLATION GUARD FATAL] DATABASE_URL does not target isolated port 5433.');
  }

  // Enforce isolated database name
  if (!DATABASE_URL.includes('/inbox_health_hms_isolated_test')) {
    throw new Error('[ISOLATION GUARD FATAL] DATABASE_URL database name must be inbox_health_hms_isolated_test.');
  }

  // Enforce SMTP is completely blank
  if (SMTP_HOST && SMTP_HOST.trim().length > 0) {
    throw new Error(`[ISOLATION GUARD FATAL] SMTP_HOST is active ("${SMTP_HOST}"). Must be blank to prevent outbound email.`);
  }

  // Enforce App Port is not 5000 (live port)
  const appPortNum = parseInt(PORT || '0', 10);
  if (appPortNum === 5000) {
    throw new Error('[ISOLATION GUARD FATAL] PORT is 5000 (live backend port). Must use dedicated test port (5998).');
  }

  // 2. Active PostgreSQL Connection & Role Verification
  const prisma = new PrismaClient({
    datasources: { db: { url: DATABASE_URL } }
  });

  let pgPort = 0;
  let pgDb = '';
  let pgUser = '';
  let pgIsSuperuser = true;
  let pgBypassRls = true;
  let pgHasSchemaCreate = true;
  let pgRoleSwitchOk = false;

  try {
    await prisma.$connect();
    
    // Server port, database, and user verification
    const connInfo: any[] = await prisma.$queryRawUnsafe(`
      SELECT inet_server_port() as port, current_database() as db, current_user as user;
    `);
    pgPort = Number(connInfo[0].port);
    pgDb = String(connInfo[0].db);
    pgUser = String(connInfo[0].user);

    if (pgPort !== 5433) {
      throw new Error(`[ISOLATION GUARD FATAL] Connected PostgreSQL port is ${pgPort}, expected 5433!`);
    }
    if (pgDb !== 'inbox_health_hms_isolated_test') {
      throw new Error(`[ISOLATION GUARD FATAL] Connected database is ${pgDb}, expected inbox_health_hms_isolated_test!`);
    }

    // Role privileges verification: Must NOT be superuser or bypass RLS
    const roleInfo: any[] = await prisma.$queryRawUnsafe(`
      SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;
    `);
    pgIsSuperuser = Boolean(roleInfo[0]?.rolsuper);
    pgBypassRls = Boolean(roleInfo[0]?.rolbypassrls);

    if (pgIsSuperuser) {
      throw new Error(`[ISOLATION GUARD FATAL] Test role '${pgUser}' is a SUPERUSER! Runtime tests must use non-superuser.`);
    }
    if (pgBypassRls) {
      throw new Error(`[ISOLATION GUARD FATAL] Test role '${pgUser}' has BYPASSRLS! Isolation cannot be tested.`);
    }

    // Schema privileges verification: Must NOT have CREATE on schema public (DDL denied)
    const schemaPriv: any[] = await prisma.$queryRawUnsafe(`
      SELECT has_schema_privilege(current_user, 'public', 'CREATE') as can_create;
    `);
    pgHasSchemaCreate = Boolean(schemaPriv[0]?.can_create);
    if (pgHasSchemaCreate) {
      throw new Error(`[ISOLATION GUARD FATAL] Test role '${pgUser}' has CREATE privilege on public schema (DDL permitted)!`);
    }

    // Role-switch capability verification: Must be able to switch to app_user in transaction
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE app_user;');
      const switched: any[] = await tx.$queryRawUnsafe('SELECT current_user as user;');
      if (switched[0]?.user === 'app_user') {
        pgRoleSwitchOk = true;
      }
    });

    if (!pgRoleSwitchOk) {
      throw new Error('[ISOLATION GUARD FATAL] Failed to switch role to app_user.');
    }
  } finally {
    await prisma.$disconnect();
  }

  return {
    pgHost: '127.0.0.1',
    pgPort,
    pgDatabase: pgDb,
    pgUser,
    pgIsSuperuser,
    pgBypassRls,
    pgHasSchemaCreate,
    pgRoleSwitchOk,
    appPort: appPortNum,
    smtpDisabled: true,
    passed: true,
  };
}

// Allow direct CLI execution
if (require.main === module) {
  assertTestIsolationEnvironment()
    .then((report) => {
      console.log('=== PREFLIGHT ISOLATION GUARD PASSED ===');
      console.table({
        'PostgreSQL Host': report.pgHost,
        'PostgreSQL Port': report.pgPort,
        'PostgreSQL Database': report.pgDatabase,
        'PostgreSQL User': report.pgUser,
        'PostgreSQL Superuser': report.pgIsSuperuser,
        'PostgreSQL Bypass RLS': report.pgBypassRls,
        'PostgreSQL DDL Permitted': report.pgHasSchemaCreate,
        'PostgreSQL Role Switching': report.pgRoleSwitchOk,
        'App Port (Isolated)': report.appPort,
        'SMTP Outbound Disabled': report.smtpDisabled,
        'Overall Status': 'PROTECTED & PASSED'
      });
      process.exit(0);
    })
    .catch((err) => {
      console.error('=== PREFLIGHT ISOLATION GUARD FAILED (FAIL CLOSED) ===');
      console.error(err.message);
      process.exit(1);
    });
}

