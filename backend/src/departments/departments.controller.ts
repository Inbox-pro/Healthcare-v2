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
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto';

@Controller('departments')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Get()
  async listDepartments(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.departmentsService.listDepartments(req.user, {
      search,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
    });
  }

  @Get(':id')
  async getDepartmentById(@Req() req: any, @Param('id') id: string) {
    return this.departmentsService.getDepartmentById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('staff', 'CREATE')
  async createDepartment(@Req() req: any, @Body() dto: CreateDepartmentDto) {
    return this.departmentsService.createDepartment(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('staff', 'EDIT')
  async updateDepartment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentsService.updateDepartment(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('staff', 'DELETE')
  async deleteDepartment(@Req() req: any, @Param('id') id: string) {
    return this.departmentsService.deleteDepartment(req.user, id);
  }
}
