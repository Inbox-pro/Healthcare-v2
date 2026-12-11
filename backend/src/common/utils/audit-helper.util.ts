import { Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface AuditContextParams {
  user: any;
  action: string;
  module: string;
  details: string;
  ipAddress?: string;
  userAgent?: string;
  prisma?: PrismaService;
  logger?: Logger;
}

/**
 * Creates an immutable audit log entry in PostgreSQL. Failures are logged, never thrown,
 * so auditing can never break the business operation being audited.
 *
 * @param params Audit context parameters including caller user, action, module, details, and DB models.
 */
export async function recordModuleAuditLog(params: AuditContextParams): Promise<void> {
  const {
    user,
    action,
    module,
    details,
    ipAddress = '127.0.0.1',
    userAgent = 'HMS Core API',
    prisma,
    logger,
  } = params;

  const userId = user?.id || user?._id?.toString() || null;
  const userName = user?.name || 'System';
  const userRole = user?.role || 'system';
  const hospitalId = user?.hospitalId || null;

  if (prisma) {
    try {
      await prisma.auditLog.create({
        data: {
          hospitalId,
          userId,
          userName,
          userRole,
          action,
          module,
          details,
          ipAddress,
          userAgent,
        },
      });
    } catch (err: any) {
      if (logger) {
        logger.warn(`PostgreSQL audit log failed for ${module}.${action}: ${err.message}`);
      }
    }
  }
}

/**
 * Resolves the user tenant identity attributes used for audit records.
 *
 * @param user The authenticated user object from the request context.
 * @returns Normalized user identity attributes.
 */
export function resolveUserTenant(user: any): {
  userId: string | null;
  userName: string;
  userRole: string;
  hospitalId: string | null;
} {
  return {
    userId: user?.id || user?._id?.toString() || null,
    userName: user?.name || 'System',
    userRole: user?.role || 'system',
    hospitalId: user?.hospitalId || null,
  };
}

