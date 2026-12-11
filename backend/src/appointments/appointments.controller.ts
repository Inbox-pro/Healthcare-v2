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
import { AppointmentsService } from './appointments.service';
import {
  AppointmentQueryDto,
  CreateAppointmentDto,
  UpdateAppointmentDto,
  UpdateAppointmentStatusDto,
} from './dto';

@Controller('appointments')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  @RequirePermission('appointments', 'VIEW')
  async listAppointments(@Req() req: any, @Query() query: AppointmentQueryDto) {
    return this.appointmentsService.listAppointments(req.user, query);
  }

  @Get(':id')
  @RequirePermission('appointments', 'VIEW')
  async getAppointmentById(@Req() req: any, @Param('id') id: string) {
    return this.appointmentsService.getAppointmentById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('appointments', 'CREATE')
  async createAppointment(@Req() req: any, @Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.createAppointment(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('appointments', 'EDIT')
  async updateAppointment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentDto,
  ) {
    return this.appointmentsService.updateAppointment(req.user, id, dto);
  }

  @Patch(':id/status')
  @RequirePermission('appointments', 'EDIT')
  async updateAppointmentStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    return this.appointmentsService.updateAppointmentStatus(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('appointments', 'DELETE')
  async deleteAppointment(@Req() req: any, @Param('id') id: string) {
    return this.appointmentsService.deleteAppointment(req.user, id);
  }
}
