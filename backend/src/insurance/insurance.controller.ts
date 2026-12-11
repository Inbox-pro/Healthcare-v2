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
import { InsuranceService } from './insurance.service';
import {
  CreateClaimDto,
  UpdateClaimDto,
  UpdateClaimStatusDto,
} from './dto';

/**
 * Controller managing healthcare insurance policies, patient claims, and adjudication.
 * Secured by JWT authentication and RBAC permissions for the 'insurance' module.
 */
@Controller('insurance')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class InsuranceController {
  constructor(private readonly insuranceService: InsuranceService) {}

  /**
   * Retrieves a filtered list of insurance claims for the hospital tenant.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param status - Optional claim status filter (e.g. SUBMITTED, APPROVED, REJECTED)
   * @param patientId - Optional filter by patient ID
   * @param search - Optional search string matching policy or claim number
   * @param company - Optional insurer company name filter
   * @returns Array of claim records
   */
  @Get('claims')
  @RequirePermission('insurance', 'VIEW')
  async listClaims(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('patientId') patientId?: string,
    @Query('search') search?: string,
    @Query('company') company?: string,
  ) {
    return this.insuranceService.listClaims(req.user, {
      status,
      patientId,
      search,
      company,
    });
  }

  /**
   * Returns insurance metrics and claim approval statistics for dashboard display.
   *
   * @param req - Authenticated request containing tenant and user context
   * @returns Aggregated statistics for insurance claims
   */
  @Get('claims/stats')
  @RequirePermission('insurance', 'VIEW')
  async getClaimsStats(@Req() req: any) {
    return this.insuranceService.getStats(req.user);
  }

  /**
   * Root statistics endpoint alias for insurance dashboard metrics.
   *
   * @param req - Authenticated request containing tenant and user context
   * @returns Aggregated statistics for insurance claims
   */
  @Get('stats')
  @RequirePermission('insurance', 'VIEW')
  async getStats(@Req() req: any) {
    return this.insuranceService.getStats(req.user);
  }

  /**
   * Retrieves detailed information for a single insurance claim by ID.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the claim
   * @returns Detailed insurance claim record
   */
  @Get('claims/:id')
  @RequirePermission('insurance', 'VIEW')
  async getClaimById(@Req() req: any, @Param('id') id: string) {
    return this.insuranceService.getClaimById(req.user, id);
  }

  /**
   * Creates and submits a new insurance claim on behalf of a patient.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Claim creation payload (patient, insurer, amounts, diagnosis codes)
   * @returns Created insurance claim entity
   */
  @Post('claims')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('insurance', 'CREATE')
  async createClaim(@Req() req: any, @Body() dto: CreateClaimDto) {
    return this.insuranceService.createClaim(req.user, dto);
  }

  /**
   * Updates the adjudication status of an insurance claim (e.g. APPROVED, DENIED).
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the claim
   * @param dto - Adjudication status and approved settlement amounts
   * @returns Updated insurance claim record
   */
  @Patch('claims/:id/status')
  @RequirePermission('insurance', 'EDIT')
  async updateClaimStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateClaimStatusDto,
  ) {
    return this.insuranceService.updateClaimStatus(req.user, id, dto);
  }

  /**
   * Updates general claim details and attached documentation references.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the claim
   * @param dto - Updated claim fields
   * @returns Updated insurance claim entity
   */
  @Patch('claims/:id')
  @RequirePermission('insurance', 'EDIT')
  async updateClaim(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateClaimDto,
  ) {
    return this.insuranceService.updateClaim(req.user, id, dto);
  }

  /**
   * Deletes or withdraws an unsubmitted insurance claim.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the claim
   * @returns Deletion status confirmation
   */
  @Delete('claims/:id')
  @RequirePermission('insurance', 'DELETE')
  async deleteClaim(@Req() req: any, @Param('id') id: string) {
    return this.insuranceService.deleteClaim(req.user, id);
  }

  // Root aliases for convenience

  /**
   * Root path alias for retrieving insurance claims.
   */
  @Get()
  @RequirePermission('insurance', 'VIEW')
  async listRootClaims(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('patientId') patientId?: string,
    @Query('search') search?: string,
    @Query('company') company?: string,
  ) {
    return this.insuranceService.listClaims(req.user, {
      status,
      patientId,
      search,
      company,
    });
  }

  /**
   * Root path alias for submitting a new insurance claim.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('insurance', 'CREATE')
  async createRootClaim(@Req() req: any, @Body() dto: CreateClaimDto) {
    return this.insuranceService.createClaim(req.user, dto);
  }

  /**
   * Root path alias for retrieving a claim by ID.
   */
  @Get(':id')
  @RequirePermission('insurance', 'VIEW')
  async getRootClaimById(@Req() req: any, @Param('id') id: string) {
    return this.insuranceService.getClaimById(req.user, id);
  }

  /**
   * Root path alias for updating a claim.
   */
  @Patch(':id')
  @RequirePermission('insurance', 'EDIT')
  async updateRootClaim(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateClaimDto,
  ) {
    return this.insuranceService.updateClaim(req.user, id, dto);
  }

  /**
   * Root path alias for deleting a claim.
   */
  @Delete(':id')
  @RequirePermission('insurance', 'DELETE')
  async deleteRootClaim(@Req() req: any, @Param('id') id: string) {
    return this.insuranceService.deleteClaim(req.user, id);
  }
}


