import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { PrescriptionsService } from './prescriptions.service';

@Controller('medications')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class MedicationsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get()
  @RequirePermission('pharmacy', 'VIEW')
  async listMedications(@Req() req: any, @Query() query: any) {
    return this.prescriptionsService.listMedications(req.user, query);
  }

  @Get(':id')
  @RequirePermission('pharmacy', 'VIEW')
  async getMedicationById(@Req() req: any, @Param('id') id: string) {
    return this.prescriptionsService.getMedicationById(req.user, id);
  }
}

