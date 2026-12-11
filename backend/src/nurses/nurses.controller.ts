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
import { CreateNurseDto, UpdateNurseDto } from './dto';
import { NursesService } from './nurses.service';

@Controller('nurses')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class NursesController {
  constructor(private readonly nursesService: NursesService) {}

  @Get()
  @RequirePermission('staff', 'VIEW')
  async listNurses(
    @Req() req: any,
    @Query('department') department?: string,
    @Query('assignedWard') assignedWard?: string,
    @Query('shift') shift?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.nursesService.listNurses(req.user, {
      department,
      assignedWard,
      shift,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
    });
  }

  @Get(':id')
  @RequirePermission('staff', 'VIEW')
  async getNurseById(@Req() req: any, @Param('id') id: string) {
    return this.nursesService.getNurseById(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('staff', 'CREATE')
  async createNurse(@Req() req: any, @Body() dto: CreateNurseDto) {
    return this.nursesService.createNurse(req.user, dto);
  }

  @Patch(':id')
  @RequirePermission('staff', 'EDIT')
  async updateNurse(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateNurseDto,
  ) {
    return this.nursesService.updateNurse(req.user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('staff', 'DELETE')
  async deleteNurse(@Req() req: any, @Param('id') id: string) {
    return this.nursesService.deleteNurse(req.user, id);
  }
}
