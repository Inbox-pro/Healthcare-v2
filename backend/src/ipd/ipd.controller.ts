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
import { EnforceNurseWardAssignment } from '../rbac/decorators/scope.decorator';
import {
  AssignBedDto,
  CreateAdmissionDto,
  CreateDischargeSummaryDto,
  IpdQueryDto,
  TransferPatientDto,
  UpdateAdmissionDto,
  UpdateAdmissionStatusDto,
  UpdateDischargeStatusDto,
  UpdateDischargeSummaryDto,
  UpdateIpdVitalsDto,
  CreateBedDto,
  UpdateBedDto,
  UpdateBedStatusDto,
  CreateRoomDto,
  UpdateRoomDto,
} from './dto';
import { IpdService } from './ipd.service';

/**
 * Controller managing In-Patient Department (IPD) admissions, bed allocation, vitals, and discharge workflows.
 * Secured by JWT authentication and RBAC permissions for the 'ipd' module.
 */
@Controller('ipd')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
@EnforceNurseWardAssignment()
export class IpdController {
  constructor(private readonly ipdService: IpdService) {}

  // =========================================================================
  // 1. IPD ADMISSIONS
  // =========================================================================

  /**
   * Retrieves a paginated list of IPD admissions matching optional status, patient, or date filters.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Admission query parameters
   * @returns List of admission records
   */
  @Get('admissions')
  @RequirePermission('ipd', 'VIEW')
  async listAdmissions(
    @Req() req: any,
    @Query() query: IpdQueryDto,
  ): Promise<any> {
    return this.ipdService.listAdmissions(req.user, query);
  }

  /**
   * Retrieves detailed admission information by admission ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique admission identifier
   * @returns Full admission entity including room, bed, and attending doctor
   */
  @Get('admissions/:id')
  @RequirePermission('ipd', 'VIEW')
  async getAdmissionById(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<any> {
    return this.ipdService.getAdmissionById(req.user, id);
  }

  /**
   * Admits a patient to the In-Patient Department.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Admission creation payload
   * @returns Created admission record
   */
  @Post('admissions')
  @RequirePermission('ipd', 'CREATE')
  async createAdmission(
    @Req() req: any,
    @Body() dto: CreateAdmissionDto,
  ): Promise<any> {
    return this.ipdService.createAdmission(req.user, dto);
  }

  /**
   * Updates clinical or administrative details of an ongoing admission.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param dto - Updated admission fields
   * @returns Updated admission record
   */
  @Patch('admissions/:id')
  @RequirePermission('ipd', 'EDIT')
  async updateAdmission(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAdmissionDto,
  ): Promise<any> {
    return this.ipdService.updateAdmission(req.user, id, dto);
  }

  /**
   * Updates the lifecycle status of an admission (e.g. ADMITTED, DISCHARGED, TRANSFERRED).
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param dto - Status payload
   * @returns Updated admission record
   */
  @Patch('admissions/:id/status')
  @RequirePermission('ipd', 'EDIT')
  async updateAdmissionStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateAdmissionStatusDto,
  ): Promise<any> {
    return this.ipdService.updateAdmissionStatus(req.user, id, dto);
  }

  // =========================================================================
  // 2. BEDS & ROOMS
  // =========================================================================

  /**
   * Lists hospital beds across wards with availability status.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Ward or availability filter query
   * @returns List of bed records
   */
  @Get('beds')
  @RequirePermission('ipd', 'VIEW')
  async listBeds(
    @Req() req: any,
    @Query() query: IpdQueryDto,
  ): Promise<any> {
    return this.ipdService.listBeds(req.user, query);
  }

  /**
   * Retrieves single hospital bed by ID or bed number.
   */
  @Get('beds/:id')
  @RequirePermission('ipd', 'VIEW')
  async getBedById(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.ipdService.getBedById(req.user, id);
  }

  /**
   * Creates and registers a new hospital bed with initial status and room assignment.
   */
  @Post('beds')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ipd', 'CREATE')
  async createBed(@Req() req: any, @Body() dto: CreateBedDto): Promise<any> {
    return this.ipdService.createBed(req.user, dto);
  }

  /**
   * Updates an existing hospital bed configuration.
   */
  @Patch('beds/:id')
  @RequirePermission('ipd', 'EDIT')
  async updateBed(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBedDto,
  ): Promise<any> {
    return this.ipdService.updateBed(req.user, id, dto);
  }

  /**
   * Updates hospital bed operational status (Available, Cleaning, Maintenance).
   */
  @Patch('beds/:id/status')
  @RequirePermission('ipd', 'EDIT')
  async updateBedStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBedStatusDto,
  ): Promise<any> {
    return this.ipdService.updateBedStatus(req.user, id, dto);
  }

  /**
   * Deletes an unoccupied hospital bed.
   */
  @Delete('beds/:id')
  @RequirePermission('ipd', 'DELETE')
  async deleteBed(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.ipdService.deleteBed(req.user, id);
  }

  /**
   * Assigns a specific bed to an admitted patient.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param dto - Bed assignment payload
   * @returns Updated admission with newly assigned bed
   */
  @Post('admissions/:id/bed')
  @RequirePermission('ipd', 'EDIT')
  async assignBed(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: AssignBedDto,
  ): Promise<any> {
    return this.ipdService.assignBed(req.user, id, dto);
  }

  /**
   * Transfers an admitted patient to another room, bed, or department.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param dto - Bed transfer payload
   * @returns Updated admission and transfer audit event
   */
  @Post('admissions/:id/transfer')
  @RequirePermission('ipd', 'EDIT')
  async transferPatient(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: TransferPatientDto,
  ): Promise<any> {
    return this.ipdService.transferPatient(req.user, id, dto);
  }

  /**
   * Lists available hospital rooms and room categories.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Room filter query
   * @returns List of hospital rooms
   */
  @Get('rooms')
  @RequirePermission('ipd', 'VIEW')
  async listRooms(
    @Req() req: any,
    @Query() query: IpdQueryDto,
  ): Promise<any> {
    return this.ipdService.listRooms(req.user, query);
  }

  /**
   * Retrieves single hospital room by ID or room number.
   */
  @Get('rooms/:id')
  @RequirePermission('ipd', 'VIEW')
  async getRoomById(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.ipdService.getRoomById(req.user, id);
  }

  /**
   * Creates a new hospital room.
   */
  @Post('rooms')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ipd', 'CREATE')
  async createRoom(@Req() req: any, @Body() dto: CreateRoomDto): Promise<any> {
    return this.ipdService.createRoom(req.user, dto);
  }

  /**
   * Updates an existing hospital room.
   */
  @Patch('rooms/:id')
  @RequirePermission('ipd', 'EDIT')
  async updateRoom(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateRoomDto,
  ): Promise<any> {
    return this.ipdService.updateRoom(req.user, id, dto);
  }

  /**
   * Deletes a hospital room if it has no occupied beds.
   */
  @Delete('rooms/:id')
  @RequirePermission('ipd', 'DELETE')
  async deleteRoom(@Req() req: any, @Param('id') id: string): Promise<any> {
    return this.ipdService.deleteRoom(req.user, id);
  }

  // =========================================================================
  // 3. IPD VITALS
  // =========================================================================

  /**
   * Lists vital signs recordings for an admitted patient.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param query - Vitals query filter
   * @returns Array of recorded vitals entries
   */
  @Get('admissions/:id/vitals')
  @RequirePermission('ipd', 'VIEW')
  async listVitals(
    @Req() req: any,
    @Param('id') id: string,
    @Query() query: IpdQueryDto,
  ): Promise<any> {
    return this.ipdService.listVitals(req.user, id, query);
  }

  /**
   * Records a new vital signs entry for an admitted patient.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param dto - Vitals payload (blood pressure, temperature, pulse, SpO2)
   * @returns Recorded vitals entity
   */
  @Post('admissions/:id/vitals')
  @RequirePermission('ipd', 'CREATE')
  async recordVitals(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateIpdVitalsDto,
  ): Promise<any> {
    return this.ipdService.recordVitals(req.user, id, dto);
  }

  /**
   * Updates an existing vitals recording.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Vitals record identifier
   * @param dto - Updated vitals payload
   * @returns Updated vitals entity
   */
  @Patch('vitals/:id')
  @RequirePermission('ipd', 'EDIT')
  async updateVital(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateIpdVitalsDto,
  ): Promise<any> {
    return this.ipdService.updateVital(req.user, id, dto);
  }

  // =========================================================================
  // 4. DISCHARGE SUMMARY & WORKFLOW
  // =========================================================================

  /**
   * Retrieves the clinical discharge summary for an admission.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @returns Discharge summary record
   */
  @Get('admissions/:id/discharge')
  @RequirePermission('ipd', 'VIEW')
  async getDischargeSummary(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<any> {
    return this.ipdService.getDischargeSummary(req.user, id);
  }

  /**
   * Authors and creates a clinical discharge summary.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Admission identifier
   * @param dto - Discharge summary payload (instructions, follow-up, medications)
   * @returns Created discharge summary
   */
  @Post('admissions/:id/discharge')
  @RequirePermission('ipd', 'CREATE')
  async createDischargeSummary(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CreateDischargeSummaryDto,
  ): Promise<any> {
    return this.ipdService.createDischargeSummary(req.user, id, dto);
  }

  /**
   * Modifies an existing discharge summary prior to final approval.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Discharge summary identifier
   * @param dto - Updated summary payload
   * @returns Updated discharge summary
   */
  @Patch('discharge/:id')
  @RequirePermission('ipd', 'EDIT')
  async updateDischargeSummary(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDischargeSummaryDto,
  ): Promise<any> {
    return this.ipdService.updateDischargeSummary(req.user, id, dto);
  }

  /**
   * Approves or finalizes a discharge summary, marking patient ready for discharge.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Discharge summary identifier
   * @param dto - Approval status and remarks
   * @returns Finalized discharge summary
   */
  @Patch('discharge/:id/status')
  @RequirePermission('ipd', 'APPROVE')
  async updateDischargeStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateDischargeStatusDto,
  ): Promise<any> {
    return this.ipdService.updateDischargeStatus(req.user, id, dto);
  }
}

