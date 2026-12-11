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
  CreatePatientDto,
  CreatePortalAccountDto,
  PatientQueryDto,
  UpdatePatientDto,
  UpdatePatientStatusDto,
} from './dto';
import { PatientsService } from './patients.service';

/**
 * Controller managing patient profiles, demographics, registrations, and portal account access.
 * Secured by JWT authentication and RBAC permissions for the 'patients' module.
 */
@Controller('patients')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  /**
   * Retrieves a paginated list of patient records for the authenticated tenant.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Patient query parameters (search, status, gender, bloodGroup)
   * @returns Paginated list of patient records
   */
  @Get()
  @RequirePermission('patients', 'VIEW')
  async listPatients(@Req() req: any, @Query() query: PatientQueryDto) {
    return this.patientsService.listPatients(req.user, query);
  }

  /**
   * Retrieves a specific patient record by patient ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier or custom patient ID
   * @returns Detailed patient record including medical history and allergies
   */
  @Get(':id')
  @RequirePermission('patients', 'VIEW')
  async getPatientById(@Req() req: any, @Param('id') id: string) {
    return this.patientsService.getPatientById(req.user, id);
  }

  /**
   * Registers a new patient within the hospital tenant.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Patient demographic and medical information
   * @returns Created patient record
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('patients', 'CREATE')
  async createPatient(@Req() req: any, @Body() dto: CreatePatientDto) {
    return this.patientsService.createPatient(req.user, dto);
  }

  /**
   * Provisions a patient portal login account with an optional temporary password.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the patient
   * @param dto - Optional password override (otherwise CSPRNG generated)
   * @returns Portal credentials summary
   */
  @Post(':id/portal-account')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('patients', 'CREATE')
  async createPortalAccount(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CreatePortalAccountDto,
  ) {
    return this.patientsService.createPatientPortalAccount(req.user, id, dto);
  }

  /**
   * Updates an existing patient profile and demographic details.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the patient
   * @param dto - Updated patient fields
   * @returns Updated patient entity
   */
  @Patch(':id')
  @RequirePermission('patients', 'EDIT')
  async updatePatient(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePatientDto,
  ) {
    return this.patientsService.updatePatient(req.user, id, dto);
  }

  /**
   * Updates the active/inactive status of a patient.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the patient
   * @param dto - New status payload
   * @returns Updated patient entity
   */
  @Patch(':id/status')
  @RequirePermission('patients', 'EDIT')
  async updatePatientStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePatientStatusDto,
  ) {
    return this.patientsService.updatePatientStatus(req.user, id, dto);
  }

  /**
   * Soft-deletes or archives a patient record.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the patient
   * @returns Deletion status confirmation
   */
  @Delete(':id')
  @RequirePermission('patients', 'DELETE')
  async deletePatient(@Req() req: any, @Param('id') id: string) {
    return this.patientsService.deletePatient(req.user, id);
  }
}

