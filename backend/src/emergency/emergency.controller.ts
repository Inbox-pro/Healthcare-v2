import {
  Body,
  Controller,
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
  CreateEmergencyDto,
  EmergencyQueryDto,
  TransferEmergencyDto,
  UpdateEmergencyStatusDto,
  UpdateEmergencyTriageDto,
} from './dto';
import { EmergencyService } from './emergency.service';

/**
 * Controller managing emergency department encounters, triage scoring, and transfers.
 * Secured by JWT authentication and RBAC permissions for the 'emergency' module.
 */
@Controller('emergency')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class EmergencyController {
  constructor(private readonly emergencyService: EmergencyService) {}

  /**
   * Retrieves active and historical emergency department cases with optional status/severity filters.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Query filter parameters for emergency cases
   * @returns Array of matching emergency case records
   */
  @Get('cases')
  @RequirePermission('emergency', 'VIEW')
  async listCases(@Req() req: any, @Query() query: EmergencyQueryDto) {
    return this.emergencyService.listCases(req.user, query);
  }

  /**
   * Returns high-level statistics for the emergency department (occupancy, waiting count, acuity breakdown).
   *
   * @param req - Authenticated request containing tenant and user context
   * @returns Real-time emergency department metrics
   */
  @Get('stats')
  @RequirePermission('emergency', 'VIEW')
  async getStats(@Req() req: any) {
    return this.emergencyService.getStats(req.user);
  }

  /**
   * Retrieves an emergency case by ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the emergency case
   * @returns Emergency case entity with vitals and triage history
   */
  @Get('cases/:id')
  @RequirePermission('emergency', 'VIEW')
  async getCaseById(@Req() req: any, @Param('id') id: string) {
    return this.emergencyService.getCaseById(req.user, id);
  }

  /**
   * Creates and admits a new emergency department case.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Emergency case admission payload (patient, triage acuity, chief complaint)
   * @returns Created emergency case entity
   */
  @Post('cases')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('emergency', 'CREATE')
  async createCase(@Req() req: any, @Body() dto: CreateEmergencyDto) {
    return this.emergencyService.createCase(req.user, dto);
  }

  /**
   * Updates the workflow status of an emergency encounter (e.g. triaged, in-treatment, discharged).
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the emergency case
   * @param dto - New status payload and disposition notes
   * @returns Updated emergency case entity
   */
  @Patch('cases/:id/status')
  @RequirePermission('emergency', 'EDIT')
  async updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateEmergencyStatusDto,
  ) {
    return this.emergencyService.updateStatus(req.user, id, dto);
  }

  /**
   * Updates the clinical triage acuity level or vitals for an emergency case.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the emergency case
   * @param dto - Updated triage acuity level and notes
   * @returns Updated emergency case record
   */
  @Patch('cases/:id/triage')
  @RequirePermission('emergency', 'EDIT')
  async updateTriage(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateEmergencyTriageDto,
  ) {
    return this.emergencyService.updateTriage(req.user, id, dto);
  }

  /**
   * Initiates patient transfer from emergency to IPD ward or external facility.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the emergency case
   * @param dto - Destination ward/hospital and transfer justification
   * @returns Transfer event record and updated case
   */
  @Post('cases/:id/transfer')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('emergency', 'EDIT')
  async transferCase(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: TransferEmergencyDto,
  ) {
    return this.emergencyService.transferCase(req.user, id, dto);
  }
}


