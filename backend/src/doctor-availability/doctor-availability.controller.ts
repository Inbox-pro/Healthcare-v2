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
import { DoctorAvailabilityService } from './doctor-availability.service';
import {
  CreateDoctorAvailabilityDto,
  UpdateDoctorAvailabilityDto,
} from './dto';

@Controller('doctors/:doctorId/availability')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class DoctorAvailabilityController {
  constructor(
    private readonly availabilityService: DoctorAvailabilityService,
  ) {}

  @Get()
  @RequirePermission('doctor_availability', 'VIEW')
  async getAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
  ) {
    return this.availabilityService.getAvailability(req.user, doctorId);
  }

  @Get('slots')
  @RequirePermission('doctor_availability', 'VIEW')
  async getAvailableSlots(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
    @Query('date') date: string,
    @Query('tz') tz?: string,
  ) {
    return this.availabilityService.getAvailableSlots(req.user, doctorId, date, tz);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @RequirePermission('doctor_availability', 'EDIT')
  async setAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
    @Body() dto: CreateDoctorAvailabilityDto,
  ) {
    return this.availabilityService.setAvailability(req.user, doctorId, dto);
  }

  @Patch()
  @RequirePermission('doctor_availability', 'EDIT')
  async updateAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
    @Body() dto: UpdateDoctorAvailabilityDto,
  ) {
    return this.availabilityService.updateAvailability(req.user, doctorId, dto);
  }

  @Patch('deactivate')
  @RequirePermission('doctor_availability', 'EDIT')
  async deactivateAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
  ) {
    return this.availabilityService.deactivateAvailability(req.user, doctorId);
  }

  @Delete()
  @RequirePermission('doctor_availability', 'DELETE')
  async deleteAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
  ) {
    return this.availabilityService.deleteAvailability(req.user, doctorId);
  }
}

@Controller('doctor-availability')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class DoctorAvailabilityGlobalController {
  constructor(
    private readonly availabilityService: DoctorAvailabilityService,
  ) {}

  @Get()
  @RequirePermission('doctor_availability', 'VIEW')
  async listAvailabilities(@Req() req: any, @Query() query: any) {
    return this.availabilityService.listAvailabilities(req.user, query);
  }

  @Get(':doctorId')
  @RequirePermission('doctor_availability', 'VIEW')
  async getAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
  ) {
    return this.availabilityService.getAvailability(req.user, doctorId);
  }

  @Get(':doctorId/slots')
  @RequirePermission('doctor_availability', 'VIEW')
  async getAvailableSlots(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
    @Query('date') date: string,
    @Query('tz') tz?: string,
  ) {
    return this.availabilityService.getAvailableSlots(req.user, doctorId, date, tz);
  }

  @Post(':doctorId')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('doctor_availability', 'EDIT')
  async setAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
    @Body() dto: CreateDoctorAvailabilityDto,
  ) {
    return this.availabilityService.setAvailability(req.user, doctorId, dto);
  }

  @Patch(':doctorId')
  @RequirePermission('doctor_availability', 'EDIT')
  async updateAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
    @Body() dto: UpdateDoctorAvailabilityDto,
  ) {
    return this.availabilityService.updateAvailability(req.user, doctorId, dto);
  }

  @Patch(':doctorId/deactivate')
  @RequirePermission('doctor_availability', 'EDIT')
  async deactivateAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
  ) {
    return this.availabilityService.deactivateAvailability(req.user, doctorId);
  }

  @Delete(':doctorId')
  @RequirePermission('doctor_availability', 'DELETE')
  async deleteAvailability(
    @Req() req: any,
    @Param('doctorId') doctorId: string,
  ) {
    return this.availabilityService.deleteAvailability(req.user, doctorId);
  }
}
