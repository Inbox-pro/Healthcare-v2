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
import { AmbulanceService } from './ambulance.service';
import {
  CreateAmbulanceDto,
  DispatchAmbulanceDto,
  UpdateAmbulanceDto,
  UpdateAmbulanceStatusDto,
} from './dto';

/**
 * Controller managing ambulance emergency dispatch, fleet telemetry, and vehicle inventory.
 * Enforces JWT authentication, granular RBAC permissions, and hospital tenant data isolation.
 */
@Controller('ambulances')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class AmbulanceController {
  constructor(private readonly ambulanceService: AmbulanceService) {}

  /**
   * Retrieves a filtered list of ambulance units belonging to the caller's hospital facility.
   *
   * @param req Authenticated HTTP request containing JWT user context.
   * @param status Optional fleet status filter ('Available', 'Dispatched', 'Maintenance').
   * @param search Optional search query matching vehicle registration or driver name.
   * @returns List of ambulance records scoped to caller's facility.
   */
  @Get()
  @RequirePermission('ambulance', 'VIEW')
  async listAmbulances(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.ambulanceService.listAmbulances(req.user, { status, search });
  }

  /**
   * Aggregates fleet operational metrics including total, available, dispatched, and maintenance units.
   *
   * @param req Authenticated HTTP request containing user facility scope.
   * @returns Fleet statistics summary object.
   */
  @Get('stats')
  @RequirePermission('ambulance', 'VIEW')
  async getStats(@Req() req: any) {
    return this.ambulanceService.getStats(req.user);
  }

  /**
   * Fetches full telemetry and crew assignment details for a specific ambulance unit.
   *
   * @param req Authenticated HTTP request.
   * @param id Unique identifier (UUID or customId) of the ambulance unit.
   * @throws NotFoundException if unit does not exist in caller's facility.
   * @returns Detailed ambulance record.
   */
  @Get(':id')
  @RequirePermission('ambulance', 'VIEW')
  async getAmbulanceById(@Req() req: any, @Param('id') id: string) {
    return this.ambulanceService.getAmbulanceById(req.user, id);
  }

  /**
   * Registers a new emergency response vehicle into the hospital fleet.
   *
   * @param req Authenticated HTTP request.
   * @param dto New ambulance configuration payload.
   * @throws ForbiddenException if cross-tenant creation is attempted.
   * @throws ConflictException if vehicle registration number already exists.
   * @returns Created ambulance entity.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ambulance', 'CREATE')
  async createAmbulance(@Req() req: any, @Body() dto: CreateAmbulanceDto) {
    return this.ambulanceService.createAmbulance(req.user, dto);
  }

  /**
   * Updates ambulance operational configuration, crew assignments, or equipment level.
   *
   * @param req Authenticated HTTP request.
   * @param id Unique vehicle identifier.
   * @param dto Fields to update.
   * @returns Updated ambulance entity.
   */
  @Patch(':id')
  @RequirePermission('ambulance', 'EDIT')
  async updateAmbulance(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAmbulanceDto,
  ) {
    return this.ambulanceService.updateAmbulance(req.user, id, dto);
  }

  /**
   * Updates real-time dispatch status and GPS/bay location for an ambulance unit.
   *
   * @param req Authenticated HTTP request.
   * @param id Unique vehicle identifier.
   * @param dto New status and location payload.
   * @returns Updated ambulance entity with audit trail recorded.
   */
  @Patch(':id/status')
  @RequirePermission('ambulance', 'EDIT')
  async updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAmbulanceStatusDto,
  ) {
    return this.ambulanceService.updateStatus(
      req.user,
      id,
      dto.status,
      dto.location,
    );
  }

  /**
   * Dispatches an ambulance to an emergency scene with priority, caller, and destination details.
   *
   * @param req Authenticated HTTP request.
   * @param id Unique vehicle identifier.
   * @param dto Dispatch details including pickup address, emergency type, and crew notes.
   * @returns Dispatched ambulance entity.
   */
  @Post(':id/dispatch')
  @RequirePermission('ambulance', 'EDIT')
  async dispatchAmbulance(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: DispatchAmbulanceDto,
  ) {
    return this.ambulanceService.dispatchAmbulance(req.user, id, dto);
  }

  /**
   * Decommissions an ambulance unit from active service with audit logging.
   *
   * @param req Authenticated HTTP request.
   * @param id Unique vehicle identifier.
   * @returns Confirmation of decommissioning.
   */
  @Delete(':id')
  @RequirePermission('ambulance', 'DELETE')
  async deleteAmbulance(@Req() req: any, @Param('id') id: string) {
    return this.ambulanceService.deleteAmbulance(req.user, id);
  }
}

