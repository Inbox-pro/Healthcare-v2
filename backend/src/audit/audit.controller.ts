import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @RequirePermission('audit', 'VIEW')
  async listLogs(@Req() req: any, @Query() query: AuditQueryDto) {
    return this.auditService.listLogs(req.user, query);
  }

  @Get('stats')
  @RequirePermission('audit', 'VIEW')
  async getStats(@Req() req: any) {
    return this.auditService.getStats(req.user);
  }
}

