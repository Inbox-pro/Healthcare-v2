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
import { CreateStaffDto, UpdateStaffDto } from './dto';
import { StaffService } from './staff.service';

@Controller('staff')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  @RequirePermission('staff', 'VIEW')
  async listStaff(
    @Req() req: any,
    @Query('role') role?: string,
    @Query('department') department?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.staffService.listStaff(req.user, {
      role,
      department,
      status,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
    });
  }

  @Get(':id')
  @RequirePermission('staff', 'VIEW')
  async getStaffById(@Req() req: any, @Param('id') id: string) {
    return this.staffService.getStaffById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('staff', 'CREATE')
  async createStaff(@Req() req: any, @Body() dto: CreateStaffDto) {
    return this.staffService.createStaff(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('staff', 'EDIT')
  async updateStaff(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.updateStaff(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('staff', 'DELETE')
  async deleteStaff(@Req() req: any, @Param('id') id: string) {
    return this.staffService.deleteStaff(req.user, id);
  }
}
