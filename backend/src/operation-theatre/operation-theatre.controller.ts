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
import { OperationTheatreService } from './operation-theatre.service';
import {
  CreateOtDto,
  UpdateOtChecklistDto,
  UpdateOtDto,
  UpdateOtStatusDto,
} from './dto';

/**
 * Controller managing Operation Theatre (OT) scheduling, surgical cases, and safety checklists.
 * Secured by JWT authentication and RBAC permissions for the 'ot' module.
 */
@Controller('operation-theatre')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class OperationTheatreController {
  constructor(
    private readonly operationTheatreService: OperationTheatreService,
  ) {}

  /**
   * Retrieves scheduled surgical cases filtered by status, search string, or date.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param status - Optional status filter (e.g. SCHEDULED, IN_PROGRESS, COMPLETED)
   * @param search - Optional query matching surgery type or patient
   * @param date - Optional ISO date filter
   * @returns Array of OT surgical bookings
   */
  @Get()
  @RequirePermission('ot', 'VIEW')
  async listOT(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('date') date?: string,
  ) {
    return this.operationTheatreService.listOT(req.user, {
      status,
      search,
      date,
    });
  }

  /**
   * Returns operational statistics for the surgical department (utilization, active cases).
   *
   * @param req - Authenticated request containing tenant and user context
   * @returns OT utilization and performance metrics
   */
  @Get('stats')
  @RequirePermission('ot', 'VIEW')
  async getStats(@Req() req: any) {
    return this.operationTheatreService.getStats(req.user);
  }

  /**
   * Retrieves a single OT case by ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the OT booking
   * @returns OT booking record including surgical staff and checklists
   */
  @Get(':id')
  @RequirePermission('ot', 'VIEW')
  async getOTById(@Req() req: any, @Param('id') id: string) {
    return this.operationTheatreService.getOTById(req.user, id);
  }

  /**
   * Schedules a new surgical operation in an operating theatre.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Surgical scheduling payload
   * @returns Created OT case entity
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ot', 'CREATE')
  async createOT(@Req() req: any, @Body() dto: CreateOtDto) {
    return this.operationTheatreService.createOT(req.user, dto);
  }

  /**
   * Updates scheduling or clinical parameters of an OT case.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the OT case
   * @param dto - Updated OT case attributes
   * @returns Updated OT case entity
   */
  @Patch(':id')
  @RequirePermission('ot', 'EDIT')
  async updateOT(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOtDto,
  ) {
    return this.operationTheatreService.updateOT(req.user, id, dto);
  }

  /**
   * Updates the progress status of a surgical operation (e.g. IN_PROGRESS, COMPLETED, CANCELLED).
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the OT case
   * @param dto - Status payload and post-op surgical notes
   * @returns Updated OT case entity
   */
  @Patch(':id/status')
  @RequirePermission('ot', 'EDIT')
  async updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOtStatusDto,
  ) {
    return this.operationTheatreService.updateStatus(
      req.user,
      id,
      dto.status,
      dto.surgicalNotes,
    );
  }

  /**
   * Updates the WHO Surgical Safety Checklist for an operation.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the OT case
   * @param dto - Checklist sign-in, time-out, or sign-out responses
   * @returns Updated OT case entity
   */
  @Patch(':id/checklist')
  @RequirePermission('ot', 'EDIT')
  async updateChecklist(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOtChecklistDto,
  ) {
    return this.operationTheatreService.updateChecklist(req.user, id, dto);
  }

  /**
   * Cancels and deletes an unscheduled or erroneous OT entry.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the OT case
   * @returns Deletion confirmation
   */
  @Delete(':id')
  @RequirePermission('ot', 'DELETE')
  async deleteOT(@Req() req: any, @Param('id') id: string) {
    return this.operationTheatreService.deleteOT(req.user, id);
  }
}


