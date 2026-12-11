import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { BloodBankService } from './blood-bank.service';
import {
  AdjustBloodUnitsDto,
  CreateBloodStockDto,
  UpdateBloodStockDto,
} from './dto';

@Controller('blood-bank')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class BloodBankController {
  constructor(private readonly bloodBankService: BloodBankService) {}

  @Get('stock')
  @RequirePermission('bloodbank', 'VIEW')
  async listStock(@Req() req: any) {
    return this.bloodBankService.listStock(req.user);
  }

  @Get('stats')
  @RequirePermission('bloodbank', 'VIEW')
  async getStats(@Req() req: any) {
    return this.bloodBankService.getStats(req.user);
  }

  @Get('stock/:id')
  @RequirePermission('bloodbank', 'VIEW')
  async getStockById(@Req() req: any, @Param('id') id: string) {
    return this.bloodBankService.getStockById(req.user, id);
  }

  @Post('stock')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('bloodbank', 'CREATE')
  async createStock(@Req() req: any, @Body() dto: CreateBloodStockDto) {
    return this.bloodBankService.createStock(req.user, dto);
  }

  @Patch('stock/:id')
  @RequirePermission('bloodbank', 'EDIT')
  async updateStock(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBloodStockDto,
  ) {
    return this.bloodBankService.updateStock(req.user, id, dto);
  }

  @Patch('stock/:id/units')
  @RequirePermission('bloodbank', 'EDIT')
  async adjustUnits(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: AdjustBloodUnitsDto,
  ) {
    return this.bloodBankService.adjustUnits(req.user, id, dto);
  }
}

