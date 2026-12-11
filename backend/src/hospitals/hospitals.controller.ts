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
  CreateHospitalDto,
  HospitalQueryDto,
  UpdateHospitalDto,
} from './dto';
import { HospitalsService } from './hospitals.service';

@Controller('hospitals')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class HospitalsController {
  constructor(private readonly hospitalsService: HospitalsService) {}

  @Get()
  @RequirePermission('settings', 'VIEW')
  async listHospitals(@Req() req: any, @Query() query: HospitalQueryDto) {
    return this.hospitalsService.listHospitals(req.user, query);
  }

  @Get('current/settings')
  @RequirePermission('settings', 'VIEW')
  async getCurrentSettings(@Req() req: any) {
    return this.hospitalsService.getCurrentSettings(req.user);
  }

  @Patch('current/settings')
  @RequirePermission('settings', 'EDIT')
  async updateCurrentSettings(@Req() req: any, @Body() dto: UpdateHospitalDto) {
    return this.hospitalsService.updateCurrentSettings(req.user, dto);
  }

  @Get(':id')
  @RequirePermission('settings', 'VIEW')
  async getHospitalById(@Req() req: any, @Param('id') id: string) {
    return this.hospitalsService.getHospitalById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('settings', 'CREATE')
  async createHospital(@Req() req: any, @Body() dto: CreateHospitalDto) {
    return this.hospitalsService.createHospital(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('settings', 'EDIT')
  async updateHospital(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateHospitalDto,
  ) {
    return this.hospitalsService.updateHospital(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('settings', 'DELETE')
  async deleteHospital(@Req() req: any, @Param('id') id: string) {
    return this.hospitalsService.deleteHospital(req.user, id);
  }
}
