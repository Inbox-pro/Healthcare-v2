import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditQueryDto } from './dto/audit-query.dto';

/** Numeric query value, or the fallback when it is missing or not a finite number. */
function toInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/**
 * Parses a date filter. A date-only value (YYYY-MM-DD) covers the whole UTC day, so an end
 * date includes that day. Anything that is not a real date is a 400, never an Invalid Date
 * passed to Prisma.
 */
export function parseAuditDateBound(value: string | undefined, field: string, endOfDay: boolean): Date | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const text = String(value).trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  let d: Date;
  if (dateOnly) {
    d = new Date(`${text}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
    // Reject roll-overs such as 2026-02-30 (which Date would turn into March 2).
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text) {
      throw new BadRequestException(`${field} is not a valid calendar date`);
    }
  } else {
    d = new Date(text);
    if (!/^\d{4}-\d{2}-\d{2}T/.test(text) || Number.isNaN(d.getTime())) {
      throw new BadRequestException(`${field} must be a date (YYYY-MM-DD) or an ISO 8601 date-time`);
    }
  }
  return d;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Hospital filter, or null when the caller may see nothing. Outside Super Admin a user
   * without a hospital used to get no filter at all, i.e. every hospital's audit trail.
   */
  private hospitalScope(user: any): Record<string, any> | null {
    if (user?.role === 'super_admin') return {};
    if (!user?.hospitalId) return null;
    return { hospitalId: user.hospitalId.toString() };
  }

  async listLogs(user: any, query: AuditQueryDto) {
    // Validated by the DTO; parsed defensively too, so NaN can never reach Prisma.
    const limit = Math.min(Math.max(toInt(query.limit, 100), 1), 500);
    const skip = Math.max(toInt(query.skip, 0), 0);

    const from = parseAuditDateBound(query.startDate, 'startDate', false);
    const to = parseAuditDateBound(query.endDate, 'endDate', true);
    if (from && to && from > to) {
      throw new BadRequestException('startDate must be on or before endDate');
    }

    const scope = this.hospitalScope(user);
    if (!scope) return { logs: [], total: 0, limit, skip };
    const where: any = { ...scope };

    if (query.module && query.module !== 'all') {
      where.module = { equals: query.module, mode: 'insensitive' };
    }

    if (query.userRole && query.userRole !== 'all') {
      where.userRole = { equals: query.userRole, mode: 'insensitive' };
    }

    if (query.action) {
      where.action = { contains: query.action, mode: 'insensitive' };
    }

    if (query.userId) {
      where.userId = query.userId;
    }

    if (query.search) {
      where.OR = [
        { action: { contains: query.search, mode: 'insensitive' } },
        { userName: { contains: query.search, mode: 'insensitive' } },
        { details: { contains: query.search, mode: 'insensitive' } },
        { module: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = from;
      if (to) where.createdAt.lte = to;
    }

    const [rawLogs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const logs = rawLogs.map((l) => ({
      id: l.id,
      hospitalId: l.hospitalId,
      userId: l.userId,
      userName: l.userName || 'System',
      role: l.userRole || 'system',
      userRole: l.userRole || 'system',
      action: l.action,
      module: l.module,
      details: l.details,
      ipAddress: l.ipAddress || '127.0.0.1',
      userAgent: l.userAgent || '',
      timestamp: l.createdAt.toISOString().replace('T', ' ').slice(0, 19),
      createdAt: l.createdAt,
    }));

    return { logs, total, limit, skip };
  }

  async getStats(user: any) {
    const where = this.hospitalScope(user);
    if (!where) return { total: 0, byModule: {} };

    const total = await this.prisma.auditLog.count({ where });

    // Group by module
    const moduleCounts = await this.prisma.auditLog.groupBy({
      by: ['module'],
      where,
      _count: { id: true },
    });

    const byModule: Record<string, number> = {};
    for (const item of moduleCounts) {
      byModule[item.module] = item._count.id;
    }

    return {
      total,
      byModule,
    };
  }
}

