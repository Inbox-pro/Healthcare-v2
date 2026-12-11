import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import {
  CancelPrescriptionDto,
  CreatePrescriptionDto,
  PrescriptionQueryDto,
  UpdatePrescriptionDto,
  UpdatePrescriptionStatusDto,
} from './dto';
import { PrescriptionsService } from './prescriptions.service';

@Controller('prescriptions')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get()
  @RequirePermission('prescriptions', 'VIEW')
  async listPrescriptions(@Req() req: any, @Query() query: PrescriptionQueryDto) {
    return this.prescriptionsService.listPrescriptions(req.user, query);
  }

  @Get(':id')
  @RequirePermission('prescriptions', 'VIEW')
  async getPrescriptionById(@Req() req: any, @Param('id') id: string) {
    return this.prescriptionsService.getPrescriptionById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('prescriptions', 'CREATE')
  async createPrescription(@Req() req: any, @Body() dto: CreatePrescriptionDto) {
    return this.prescriptionsService.createPrescription(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('prescriptions', 'EDIT')
  async updatePrescription(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePrescriptionDto,
  ) {
    return this.prescriptionsService.updatePrescription(req.user, id, dto);
  }

  @Post(':id/issue')
  @RequirePermission('prescriptions', 'EDIT')
  async issuePrescription(@Req() req: any, @Param('id') id: string) {
    return this.prescriptionsService.issuePrescription(req.user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('prescriptions', 'EDIT')
  async cancelPrescription(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CancelPrescriptionDto,
  ) {
    return this.prescriptionsService.cancelPrescription(req.user, id, dto);
  }

  @Patch(':id/status')
  @RequirePermission('prescriptions', 'EDIT')
  async updatePrescriptionStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePrescriptionStatusDto,
  ) {
    return this.prescriptionsService.updatePrescriptionStatus(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('prescriptions', 'DELETE')
  async deletePrescription(@Req() req: any, @Param('id') id: string) {
    return this.prescriptionsService.deletePrescription(req.user, id);
  }
}
