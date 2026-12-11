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
import { DoctorsService } from './doctors.service';
import { BlockDoctorDto, CreateDoctorDto, UpdateDoctorDto } from './dto';

@Controller('doctors')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get()
  @RequirePermission('doctors', 'VIEW')
  async listDoctors(
    @Req() req: any,
    @Query('department') department?: string,
    @Query('isAvailable') isAvailable?: string,
    @Query('isBlocked') isBlocked?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.doctorsService.listDoctors(req.user, {
      department,
      isAvailable: isAvailable !== undefined ? isAvailable === 'true' : undefined,
      isBlocked: isBlocked !== undefined ? isBlocked === 'true' : undefined,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
    });
  }

  @Get(':id')
  @RequirePermission('doctors', 'VIEW')
  async getDoctorById(@Req() req: any, @Param('id') id: string) {
    return this.doctorsService.getDoctorById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('doctors', 'CREATE')
  async createDoctor(@Req() req: any, @Body() dto: CreateDoctorDto) {
    return this.doctorsService.createDoctor(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('doctors', 'EDIT')
  async updateDoctor(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDoctorDto,
  ) {
    return this.doctorsService.updateDoctor(req.user, id, dto);
  }

  @Patch(':id/block')
  @RequirePermission('doctors', 'BLOCK')
  async blockDoctor(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: BlockDoctorDto,
  ) {
    return this.doctorsService.setDoctorBlockStatus(
      req.user,
      id,
      dto.isBlocked,
      dto.blockReason,
    );
  }

  @Delete(':id')
  @RequirePermission('doctors', 'DELETE')
  async deleteDoctor(@Req() req: any, @Param('id') id: string) {
    return this.doctorsService.deleteDoctor(req.user, id);
  }
}
