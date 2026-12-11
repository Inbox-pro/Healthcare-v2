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
import { ConsultationsService } from './consultations.service';
import {
  ConsultationQueryDto,
  CreateConsultationDto,
  UpdateConsultationDto,
  UpdateConsultationStatusDto,
} from './dto';

@Controller('consultations')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class ConsultationsController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Get()
  @RequirePermission('consultation', 'VIEW')
  async listConsultations(@Req() req: any, @Query() query: ConsultationQueryDto) {
    return this.consultationsService.listConsultations(req.user, query);
  }

  @Get(':id')
  @RequirePermission('consultation', 'VIEW')
  async getConsultationById(@Req() req: any, @Param('id') id: string) {
    return this.consultationsService.getConsultationById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('consultation', 'CREATE')
  async createConsultation(@Req() req: any, @Body() dto: CreateConsultationDto) {
    return this.consultationsService.createConsultation(req.user, dto);
  }

  @Post('finalize')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('consultation', 'CREATE')
  async finalizeConsultation(@Req() req: any, @Body() dto: CreateConsultationDto) {
    return this.consultationsService.finalizeConsultation(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('consultation', 'EDIT')
  async updateConsultation(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateConsultationDto,
  ) {
    return this.consultationsService.updateConsultation(req.user, id, dto);
  }

  @Patch(':id/status')
  @RequirePermission('consultation', 'EDIT')
  async updateConsultationStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateConsultationStatusDto,
  ) {
    return this.consultationsService.updateConsultationStatus(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('consultation', 'DELETE')
  async deleteConsultation(@Req() req: any, @Param('id') id: string) {
    return this.consultationsService.deleteConsultation(req.user, id);
  }
}
