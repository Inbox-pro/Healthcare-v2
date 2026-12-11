import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { recordModuleAuditLog } from '../common';
import {
  CreateClaimDto,
  UpdateClaimDto,
  UpdateClaimStatusDto,
} from './dto';
import { formatMoney, randomCode, toCents, yyyymmdd } from '../billing/billing-money';
import {
  CLAIM_AMOUNT_EDITABLE,
  CLAIM_DELETABLE,
  claimTransitionProblem,
} from './claim-workflow';

/** Statuses whose claims carry an approved amount; every other status has 0. */
const APPROVED_STATUSES = ['Approved', 'Settled'];
const ID_ATTEMPTS = 3;

const DEFAULT_CLAIMS = [
  {
    claimNumber: 'CLM-TPA-9001',
    insuranceCompany: 'BlueCross MediShield',
    policyNumber: 'POL-77101',
    treatmentType: 'IPD Surgeries',
    claimAmount: 1850,
    approvedAmount: 1572,
    status: 'Approved',
    tpaRemarks: 'Pre-authorized procedure verified under clause 4.2.',
  },
  {
    claimNumber: 'CLM-TPA-9002',
    insuranceCompany: 'Aetna Health Guard',
    policyNumber: 'POL-77102',
    treatmentType: 'Emergency',
    claimAmount: 730,
    approvedAmount: 0,
    status: 'Submitted',
    tpaRemarks: 'Awaiting clinical discharge summary verification.',
  },
  {
    claimNumber: 'CLM-TPA-9003',
    insuranceCompany: 'Cigna Global Care',
    policyNumber: 'POL-77103',
    treatmentType: 'OPD',
    claimAmount: 1290,
    approvedAmount: 0,
    status: 'Under Review',
    tpaRemarks: 'Under review by medical adjudicator.',
  },
  {
    claimNumber: 'CLM-TPA-9004',
    insuranceCompany: 'UnitedHealth Premier',
    policyNumber: 'POL-77104',
    treatmentType: 'IPD Surgeries',
    claimAmount: 2380,
    approvedAmount: 2380,
    status: 'Settled',
    tpaRemarks: 'EFT payment dispatched.',
  },
  {
    claimNumber: 'CLM-TPA-9005',
    insuranceCompany: 'Kaiser WellCare',
    policyNumber: 'POL-77105',
    treatmentType: 'Maternity',
    claimAmount: 3100,
    approvedAmount: 0,
    status: 'Rejected',
    tpaRemarks: 'Non-covered pre-existing waiting period constraint.',
  },
];

@Injectable()
export class InsuranceService {
  private readonly logger = new Logger(InsuranceService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private resolveHospitalId(user: any): string | null {
    return user?.hospitalId || null;
  }

  /**
   * The patient record linked to a patient login. Only the explicit link counts: guessing by
   * email or user id could attach a login to someone else's record.
   */
  private async getPatientIdForUser(user: any): Promise<string | null> {
    return user?.patientId ? user.patientId.toString() : null;
  }

  /** Raw claim lookup plus fail-closed hospital and patient checks. */
  private async findClaimOrThrow(user: any, id: string) {
    const c = await this.prisma.insuranceClaim.findFirst({
      where: { OR: [{ id }, { customId: id }, { claimNumber: id }] },
      include: { patient: true },
    });
    if (!c) {
      throw new NotFoundException(`Insurance claim '${id}' not found`);
    }
    if (user?.role !== 'super_admin') {
      const userHosp = user?.hospitalId ? user.hospitalId.toString() : '';
      if (!userHosp || !c.hospitalId || c.hospitalId !== userHosp) {
        throw new ForbiddenException('Access denied to claim outside your hospital tenant');
      }
    }
    if (user?.role === 'patient') {
      const patientId = await this.getPatientIdForUser(user);
      if (!patientId || c.patientId !== patientId) {
        throw new ForbiddenException('Access denied: You may only view your own insurance claims');
      }
    }
    return c;
  }

  /**
   * Validates a change of status and/or amounts against the claim lifecycle and returns the
   * fields to write. Throws 400 on anything the lifecycle does not allow.
   */
  private planClaimChange(
    existing: any,
    change: { status?: string; claimAmount?: number; approvedAmount?: number; reason?: string },
  ): Record<string, any> {
    const from = existing.status || 'Submitted';
    const to = change.status ?? from;
    const problem = claimTransitionProblem(from, to);
    if (problem) throw new BadRequestException(problem);

    const data: Record<string, any> = {};
    if (to !== from) data.status = to;

    const currentClaimCents = toCents(existing.claimAmount);
    let claimCents = currentClaimCents;
    if (change.claimAmount !== undefined && toCents(change.claimAmount) !== currentClaimCents) {
      if (!CLAIM_AMOUNT_EDITABLE.includes(from)) {
        throw new BadRequestException(`The claimed amount cannot be changed once a claim is ${from}`);
      }
      claimCents = toCents(change.claimAmount);
      if (claimCents <= 0) throw new BadRequestException('claimAmount must be greater than zero');
      data.claimAmount = claimCents / 100;
    }

    const currentApprovedCents = toCents(existing.approvedAmount || 0);
    let approvedCents: number;
    if (APPROVED_STATUSES.includes(to)) {
      approvedCents = change.approvedAmount !== undefined ? toCents(change.approvedAmount) : currentApprovedCents;
      if (from === 'Settled' && approvedCents !== currentApprovedCents) {
        throw new BadRequestException('A settled claim is final: its approved amount cannot change');
      }
      if (approvedCents <= 0) {
        throw new BadRequestException(`An approved amount greater than zero is required for a claim to be ${to}`);
      }
      if (approvedCents > claimCents) {
        throw new BadRequestException(
          `approvedAmount (${formatMoney(approvedCents)}) cannot exceed the claimed amount (${formatMoney(claimCents)})`,
        );
      }
    } else {
      // Only approved and settled claims carry an approved amount.
      approvedCents = 0;
    }
    if (approvedCents !== currentApprovedCents) data.approvedAmount = approvedCents / 100;

    if (to === 'Rejected' && from !== 'Rejected') {
      const reason = (change.reason || '').trim();
      if (!reason) {
        throw new BadRequestException('A reason (denialReason or tpaRemarks) is required to reject a claim');
      }
      data.denialReason = reason;
    }
    if (to === 'Settled' && from !== 'Settled') {
      data.settlementDate = new Date().toISOString().slice(0, 10);
    }
    return data;
  }

  /**
   * Writes a planned change only if the claim is still in the status it was validated in, so
   * two reviewers acting at once cannot both move it.
   */
  private async writeClaimChange(existing: any, data: Record<string, any>) {
    const res = await this.prisma.insuranceClaim.updateMany({
      where: { id: existing.id, status: existing.status },
      data,
    });
    if (res.count !== 1) {
      throw new ConflictException(`Claim ${existing.claimNumber} was changed by someone else; reload and try again`);
    }
    const updated = await this.prisma.insuranceClaim.findUnique({
      where: { id: existing.id },
      include: { patient: true },
    });
    if (!updated) throw new NotFoundException(`Insurance claim '${existing.id}' not found`);
    return updated;
  }

  private async createAuditLog(user: any, action: string, details: string) {
    return recordModuleAuditLog({
      user,
      action,
      module: 'Insurance',
      details,
      userAgent: 'HMS Insurance Claims Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  private formatClaim(c: any, patientNameFallback?: string) {
    const id = c.id || c._id?.toString();
    const patientName =
      c.patientName ||
      (c.patient
        ? `${c.patient.firstName || ''} ${c.patient.lastName || ''}`.trim()
        : null) ||
      patientNameFallback ||
      'Patient Record';

    const insuranceCompany =
      c.insuranceCompany || c.insuranceProvider || 'Health Insurance Corp';
    const treatmentType =
      c.treatmentType ||
      c.notes?.match(/\[Treatment:\s*([^\]]+)\]/)?.[1] ||
      'IPD Surgeries';
    const tpaRemarks =
      c.tpaRemarks ||
      c.denialReason ||
      c.notes?.replace(/\[Treatment:\s*[^\]]+\]/g, '').trim() ||
      null;

    return {
      id,
      customId: c.customId || null,
      claimNumber: c.claimNumber,
      patientId: c.patientId ? c.patientId.toString() : null,
      patientName,
      insuranceCompany,
      insuranceProvider: insuranceCompany,
      policyNumber: c.policyNumber,
      treatmentType,
      claimAmount: c.claimAmount,
      approvedAmount: c.approvedAmount || 0,
      submissionDate: c.submissionDate,
      settlementDate: c.settlementDate || null,
      status: c.status || 'Submitted',
      tpaRemarks,
      denialReason: c.denialReason || null,
      invoiceId: c.invoiceId ? c.invoiceId.toString() : null,
      hospitalId: c.hospitalId ? c.hospitalId.toString() : null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }

  private async ensureDefaultClaims(hospitalId: string | null) {
    if (process.env.SEED_DEMO_DATA !== 'true') return;
    // These records belong to a hospital, so there is nothing to seed without one.
    if (!hospitalId) return;
    // Demo claims are only ever seeded into a specific hospital.
    if (!hospitalId) return;
    try {
      const count = await this.prisma.insuranceClaim.count({
        where: hospitalId ? { hospitalId } : {},
      });
      if (count === 0) {
        let patient = await this.prisma.patient.findFirst({
          where: hospitalId ? { hospitalId } : {},
        });
        if (!patient) {
          patient = await this.prisma.patient.create({
            data: {
              customId: `PAT-INS-${Date.now().toString().slice(-4)}-${randomBytes(3).toString('hex').slice(0, 4)}`,
              hospitalId,
              firstName: 'Margaret',
              lastName: 'Thatcher',
              email: `margaret.thatcher.${Date.now()}.${randomBytes(3).toString('hex').slice(0, 4)}@example.com`,
              phone: '+1-555-0188',
              dateOfBirth: '1975-10-13',
              age: 51,
              address: '10 Downing Medical Suites',
              emergencyContactName: 'Denis Thatcher',
              emergencyContactPhone: '+1-555-0189',
              insuranceProvider: 'BlueCross MediShield',
              insurancePolicyNumber: 'POL-77100',
            },
          });
        }

        const today = new Date().toISOString().slice(0, 10);
        const patientFullName = `${patient.firstName} ${patient.lastName}`.trim();

        for (const item of DEFAULT_CLAIMS) {
          const suffix = hospitalId ? `-${hospitalId.replace(/[^a-zA-Z0-9]/g, '').slice(-6)}` : '';
          let uniqueClaimNum = `${item.claimNumber}${suffix}`;
          const exists = await this.prisma.insuranceClaim.findUnique({
            where: { hospitalId_claimNumber: { hospitalId, claimNumber: uniqueClaimNum } },
          });
          if (exists) {
            uniqueClaimNum = `${item.claimNumber}${suffix}-${randomBytes(3).toString('hex').slice(0, 4)}`;
          }
          await this.prisma.insuranceClaim.create({
            data: {
              customId: `CLM-${Date.now().toString().slice(-4)}-${randomBytes(3).toString('hex').slice(0, 4)}`,
              hospitalId,
              patientId: patient.id,
              patientName: patientFullName,
              claimNumber: uniqueClaimNum,
              insuranceProvider: item.insuranceCompany,
              policyNumber: item.policyNumber,
              claimAmount: item.claimAmount,
              approvedAmount: item.approvedAmount,
              submissionDate: today,
              status: item.status,
              notes: `[Treatment: ${item.treatmentType}] ${item.tpaRemarks}`,
              denialReason:
                item.status === 'Rejected' ? item.tpaRemarks : null,
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not seed default claims: ${err.message}`);
    }
  }

  async listClaims(
    user: any,
    query?: {
      status?: string;
      patientId?: string;
      search?: string;
      company?: string;
    },
  ) {
    const hospitalId = this.resolveHospitalId(user);
    if (user?.role !== 'super_admin' && !hospitalId) {
      return { claims: [], total: 0 };
    }

    await this.ensureDefaultClaims(hospitalId);

    const where: any = {};
    if (user?.role !== 'super_admin') {
      where.hospitalId = hospitalId;
    }
    if (query?.status) {
      where.status = query.status;
    }
    if (user?.role === 'patient') {
      const patientId = await this.getPatientIdForUser(user);
      if (patientId) {
        where.patientId = patientId;
      } else {
        return { claims: [], total: 0 };
      }
    } else if (query?.patientId) {
      where.patientId = query.patientId;
    }
    if (query?.company) {
      where.insuranceProvider = {
        contains: query.company,
        mode: 'insensitive',
      };
    }
    if (query?.search) {
      where.OR = [
        { claimNumber: { contains: query.search, mode: 'insensitive' } },
        { policyNumber: { contains: query.search, mode: 'insensitive' } },
        { insuranceProvider: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const list = await this.prisma.insuranceClaim.findMany({
      where,
      include: { patient: true },
      orderBy: { createdAt: 'desc' },
    });

    return {
      claims: list.map((c) => this.formatClaim(c)),
      total: list.length,
    };
  }

  async getClaimById(user: any, id: string) {
    return this.formatClaim(await this.findClaimOrThrow(user, id));
  }

  async createClaim(user: any, dto: CreateClaimDto) {
    let hospitalId = this.resolveHospitalId(user);
    if (user?.role !== 'super_admin') {
      if (!hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      if (dto.hospitalId && dto.hospitalId !== hospitalId) {
        throw new ForbiddenException('Cannot create insurance claims for another hospital tenant');
      }
    } else if (dto.hospitalId) {
      hospitalId = dto.hospitalId;
    }

    const patient = await this.prisma.patient.findFirst({
      where: {
        OR: [{ id: dto.patientId }, { customId: dto.patientId }],
        ...(user?.role !== 'super_admin' ? { hospitalId } : {}),
      },
    });
    if (!patient) {
      throw new NotFoundException(`Patient '${dto.patientId}' not found`);
    }
    // A Super Admin without a chosen hospital files the claim in the patient's hospital.
    hospitalId = hospitalId || patient.hospitalId || null;
    if (!hospitalId || !patient.hospitalId || patient.hospitalId !== hospitalId) {
      throw new ForbiddenException('Patient belongs to a different hospital facility');
    }

    const claimCents = toCents(dto.claimAmount);
    if (!Number.isFinite(dto.claimAmount) || claimCents <= 0) {
      throw new BadRequestException('claimAmount must be greater than zero');
    }
    if (dto.approvedAmount && toCents(dto.approvedAmount) !== 0) {
      throw new BadRequestException('approvedAmount is set when the claim is approved, not when it is created');
    }
    const status = dto.status || 'Submitted';
    if (status !== 'Draft' && status !== 'Submitted') {
      throw new BadRequestException("A new claim's status must be Draft or Submitted");
    }

    if (dto.invoiceId) {
      const invoice = await this.prisma.invoice.findFirst({
        where: { id: dto.invoiceId, hospitalId, patientId: patient.id },
      });
      if (!invoice) {
        throw new BadRequestException('invoiceId does not refer to an invoice of this patient in this hospital');
      }
      if (claimCents > toCents(invoice.netAmount)) {
        throw new BadRequestException(
          `claimAmount (${formatMoney(claimCents)}) cannot exceed the invoice total (${formatMoney(toCents(invoice.netAmount))})`,
        );
      }
    }

    const treatmentType = dto.treatmentType || 'IPD Surgeries';
    const insuranceCompany = dto.insuranceCompany || dto.insuranceProvider || 'General Health TPA';
    const patientFullName = `${patient.firstName || ''} ${patient.lastName || ''}`.trim();
    const submissionDate = dto.submissionDate || new Date().toISOString().slice(0, 10);

    const notes = [
      `[Treatment: ${treatmentType}]`,
      dto.tpaRemarks || dto.notes || '',
    ]
      .filter(Boolean)
      .join(' ');

    let created: any;
    for (let attempt = 1; ; attempt++) {
      // Random, not clock-based: claims filed in the same millisecond cannot collide.
      const claimNumber = `CLM-TPA-${yyyymmdd()}-${randomCode(8)}`;
      try {
        created = await this.prisma.insuranceClaim.create({
          data: {
            hospitalId,
            patientId: patient.id,
            patientName: patientFullName,
            claimNumber,
            insuranceProvider: insuranceCompany,
            policyNumber: dto.policyNumber,
            claimAmount: claimCents / 100,
            approvedAmount: 0,
            submissionDate,
            status,
            notes,
            invoiceId: dto.invoiceId || undefined,
          },
          include: { patient: true },
        });
        break;
      } catch (err: any) {
        if (err?.code !== 'P2002' || attempt >= ID_ATTEMPTS) throw err;
        this.logger.warn(`Claim number collided; retrying (attempt ${attempt + 1})`);
      }
    }

    await this.createAuditLog(
      user,
      'CLAIM_SUBMITTED',
      `Submitted insurance claim ${created.claimNumber} for ${formatMoney(claimCents)} (${insuranceCompany}) on patient ${patientFullName}`,
    );

    return this.formatClaim(created);
  }

  async updateClaimStatus(user: any, id: string, dto: UpdateClaimStatusDto) {
    const existing = await this.findClaimOrThrow(user, id);
    const current = this.formatClaim(existing);

    const data = this.planClaimChange(existing, {
      status: dto.status,
      approvedAmount: dto.approvedAmount,
      reason: dto.denialReason || dto.tpaRemarks,
    });
    if (dto.denialReason && !data.denialReason) {
      data.denialReason = dto.denialReason;
    }
    if (dto.tpaRemarks) {
      data.notes = [`[Treatment: ${current.treatmentType}]`, dto.tpaRemarks].filter(Boolean).join(' ');
    }

    const updated = Object.keys(data).length ? await this.writeClaimChange(existing, data) : existing;

    await this.createAuditLog(
      user,
      'CLAIM_STATUS_UPDATED',
      `Insurance claim ${updated.claimNumber} updated from ${existing.status} to ${updated.status} (Approved: ${formatMoney(toCents(updated.approvedAmount || 0))})`,
    );

    return this.formatClaim(updated);
  }

  async updateClaim(user: any, id: string, dto: UpdateClaimDto) {
    const existing = await this.findClaimOrThrow(user, id);
    const current = this.formatClaim(existing);

    // Status and amounts follow the same lifecycle rules as the status endpoint.
    const data: any = this.planClaimChange(existing, {
      status: dto.status,
      claimAmount: dto.claimAmount,
      approvedAmount: dto.approvedAmount,
      reason: dto.tpaRemarks || dto.notes,
    });
    if (existing.status === 'Settled' && (dto.insuranceCompany || dto.policyNumber)) {
      throw new BadRequestException('A settled claim is final: its insurer and policy cannot change');
    }
    if (dto.insuranceCompany) data.insuranceProvider = dto.insuranceCompany;
    if (dto.policyNumber) data.policyNumber = dto.policyNumber;
    if (dto.treatmentType || dto.tpaRemarks || dto.notes) {
      const treatment = dto.treatmentType || current.treatmentType;
      const remarks = dto.tpaRemarks || dto.notes || current.tpaRemarks || '';
      data.notes = `[Treatment: ${treatment}] ${remarks}`.trim();
    }

    const updated = Object.keys(data).length ? await this.writeClaimChange(existing, data) : existing;

    await this.createAuditLog(
      user,
      'CLAIM_UPDATED',
      `Updated claim details for ${updated.claimNumber}`,
    );

    return this.formatClaim(updated);
  }

  async deleteClaim(user: any, id: string) {
    const existing = await this.findClaimOrThrow(user, id);

    if (!CLAIM_DELETABLE.includes(existing.status)) {
      throw new BadRequestException(
        `Claim ${existing.claimNumber} is ${existing.status} and cannot be deleted; only ${CLAIM_DELETABLE.join(', ')} claims can be`,
      );
    }
    // Conditional: a claim approved between the check and the delete is not removed.
    const res = await this.prisma.insuranceClaim.deleteMany({
      where: { id: existing.id, status: { in: CLAIM_DELETABLE } },
    });
    if (res.count !== 1) {
      throw new ConflictException(`Claim ${existing.claimNumber} was changed by someone else; reload and try again`);
    }

    await this.createAuditLog(
      user,
      'CLAIM_DELETED',
      `Deleted insurance claim ${existing.claimNumber} (${existing.status})`,
    );

    return {
      success: true,
      message: `Claim ${existing.claimNumber} deleted successfully`,
    };
  }

  async getStats(user: any) {
    const listRes = await this.listClaims(user);
    const claims = listRes.claims;

    let totalClaimedAmount = 0;
    let totalApprovedAmount = 0;
    let submittedCount = 0;
    let underReviewCount = 0;
    let approvedCount = 0;
    let settledCount = 0;
    let rejectedCount = 0;

    for (const c of claims) {
      totalClaimedAmount += c.claimAmount;
      totalApprovedAmount += c.approvedAmount;

      switch (c.status) {
        case 'Submitted':
          submittedCount++;
          break;
        case 'Under Review':
          underReviewCount++;
          break;
        case 'Approved':
          approvedCount++;
          break;
        case 'Settled':
          settledCount++;
          break;
        case 'Rejected':
          rejectedCount++;
          break;
        default:
          break;
      }
    }

    return {
      totalClaims: claims.length,
      totalClaimedAmount,
      totalApprovedAmount,
      submittedCount,
      underReviewCount,
      approvedCount,
      settledCount,
      rejectedCount,
    };
  }
}
