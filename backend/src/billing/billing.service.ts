import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { BillingQueryDto, CreateInvoiceDto, PaymentQueryDto, RecordPaymentDto } from './dto';
import { recordModuleAuditLog } from '../common';
import {
  formatMoney,
  fromCents,
  invoiceStatusFilter,
  normalizeInvoiceStatus,
  randomCode,
  toCents,
  yyyymmdd,
} from './billing-money';

/** Numeric query value, or the fallback when it is missing or not a finite number. */
function toInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** How many times to retry when a generated number collides with an existing one. */
const ID_ATTEMPTS = 3;

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async createAuditLog(
    user: any,
    action: string,
    details: string,
  ) {
    return recordModuleAuditLog({
      user,
      action,
      module: 'Billing',
      details,
      userAgent: 'HMS Billing Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  // ------------------------------------------------------------
  // Access helpers (all fail closed)
  // ------------------------------------------------------------

  /**
   * Base filter for list queries, or null when the caller may see nothing: staff without a
   * hospital, and patient logins without a patient record (which used to fall through to
   * every invoice in the hospital).
   */
  private scopeWhere(user: any): Record<string, any> | null {
    const where: Record<string, any> = {};
    if (user?.role !== 'super_admin') {
      if (!user?.hospitalId) return null;
      where.hospitalId = user.hospitalId.toString();
    }
    if (user?.role === 'patient') {
      if (!user.patientId) return null;
      where.patientId = user.patientId.toString();
    }
    return where;
  }

  private assertCanAccess(user: any, record: { hospitalId?: string | null; patientId?: string | null }, message: string) {
    if (user?.role !== 'super_admin') {
      const userHosp = user?.hospitalId ? user.hospitalId.toString() : '';
      if (!userHosp || !record.hospitalId || record.hospitalId !== userHosp) {
        throw new ForbiddenException(message);
      }
    }
    if (user?.role === 'patient') {
      if (!user.patientId || record.patientId !== user.patientId.toString()) {
        throw new ForbiddenException('Access denied: cannot view other patients invoices');
      }
    }
  }

  private withStatus<T extends { paymentStatus?: string | null }>(invoice: T): T {
    return invoice ? { ...invoice, paymentStatus: normalizeInvoiceStatus(invoice.paymentStatus) } : invoice;
  }

  private isUniqueViolation(err: any): boolean {
    return err?.code === 'P2002';
  }

  /** Runs `create` with fresh generated numbers, retrying on the (unlikely) collision. */
  private async withGeneratedIds<T>(create: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await create();
      } catch (err: any) {
        if (!this.isUniqueViolation(err) || attempt >= ID_ATTEMPTS) throw err;
        this.logger.warn(`Generated billing number collided; retrying (attempt ${attempt + 1})`);
      }
    }
  }

  private findInvoiceWhere(invoiceId: string) {
    return { OR: [{ id: invoiceId }, { customId: invoiceId }, { invoiceNumber: invoiceId }] };
  }

  // ------------------------------------------------------------
  // Invoices
  // ------------------------------------------------------------

  async listInvoices(user: any, query: BillingQueryDto) {
    // Validated by the DTO; parsed defensively too, so a bad value can never reach Prisma as NaN.
    const limit = Math.min(Math.max(toInt(query.limit, 50), 1), 100);
    const skip = Math.max(toInt(query.skip, 0), 0);

    const isPatient = user?.role === 'patient';
    if (isPatient && query.patientId && query.patientId !== user.patientId) {
      throw new ForbiddenException('Patients can only view their own invoices');
    }

    const scope = this.scopeWhere(user);
    if (!scope) return { invoices: [], total: 0, limit, skip };
    const where: any = { ...scope };

    if (!isPatient && query.patientId) {
      where.patientId = query.patientId;
    }

    if (query.paymentStatus) {
      where.paymentStatus = invoiceStatusFilter(query.paymentStatus);
    }

    if (query.search) {
      const s = query.search.trim();
      where.OR = [
        { invoiceNumber: { contains: s, mode: 'insensitive' } },
        { customId: { contains: s, mode: 'insensitive' } },
        { patientName: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [invoices, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { items: true, payments: true },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip,
      }),
      this.prisma.invoice.count({ where }),
    ]);

    return { invoices: invoices.map((i) => this.withStatus(i)), total, limit, skip };
  }

  async getInvoiceById(user: any, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: this.findInvoiceWhere(id),
      include: { items: true, payments: true },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${id} not found`);
    }

    this.assertCanAccess(user, invoice, 'Access denied: cross-hospital invoice access');

    return this.withStatus(invoice);
  }

  async createInvoice(user: any, dto: CreateInvoiceDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('An invoice must have at least one line item');
    }
    if (user?.role !== 'super_admin' && !user?.hospitalId) {
      throw new ForbiddenException('Staff user does not have an assigned hospital ID');
    }

    const patientId = dto.patientId;
    const patient = await this.prisma.withTenantContext(
      {
        role: user?.role || 'super_admin',
        hospitalId: user?.hospitalId || null,
      },
      async (tx) => {
        return tx.patient.findUnique({
          where: { id: patientId },
        });
      },
    );
    if (!patient) {
      throw new NotFoundException(`Patient ${patientId} not found`);
    }

    // The invoice belongs to the patient's hospital; outside Super Admin it must be the caller's.
    const hospitalId: string | null = user?.role === 'super_admin'
      ? patient.hospitalId || user?.hospitalId || null
      : user.hospitalId.toString();
    if (!hospitalId || !patient.hospitalId || patient.hospitalId !== hospitalId) {
      throw new ForbiddenException('Cannot create invoice for a patient from another hospital');
    }
    const patientName = `${patient.firstName} ${patient.lastName}`.trim() || dto.patientName || 'Patient';

    if (dto.admissionId) {
      const admission = await this.prisma.iPDAdmission.findFirst({
        where: { id: dto.admissionId, patientId: patient.id, hospitalId },
      });
      if (!admission) {
        throw new BadRequestException('admissionId does not refer to an admission of this patient in this hospital');
      }
    }

    // Totals in whole cents (exact).
    let subtotalCents = 0;
    const validatedItems = dto.items.map((item) => {
      const totalCents = item.quantity * toCents(item.unitPrice);
      subtotalCents += totalCents;
      return {
        description: item.description,
        category: item.category,
        quantity: item.quantity,
        unitPrice: fromCents(toCents(item.unitPrice)),
        totalPrice: fromCents(totalCents),
      };
    });

    const discountCents = toCents(dto.discountAmount || 0);
    const taxCents = toCents(dto.taxAmount || 0);
    // The discount applies to the line items only: it can never eat into the tax.
    if (discountCents > subtotalCents) {
      throw new BadRequestException(
        `discountAmount (${formatMoney(discountCents)}) cannot exceed the line-item total (${formatMoney(subtotalCents)})`,
      );
    }
    const netCents = subtotalCents - discountCents + taxCents;
    const netAmount = fromCents(netCents);
    const issueDate = dto.issueDate || new Date().toISOString().slice(0, 10);
    if (dto.dueDate && dto.dueDate < issueDate) {
      throw new BadRequestException('dueDate cannot be before issueDate');
    }

    const result = await this.withGeneratedIds(() => {
      // Random, not time-based: two invoices created in the same millisecond cannot collide.
      const invoiceNumber = `INV-${yyyymmdd()}-${randomCode(8)}`;
      const customId = `INV-${randomCode(10)}`;
      return this.prisma.$transaction(async (tx) => {
        await this.prisma.applyTenantContext(tx, {
          role: user?.role || 'super_admin',
          hospitalId,
        });
        return tx.invoice.create({
          data: {
            customId,
            invoiceNumber,
            hospitalId,
            patientId: patient.id,
            patientName,
            admissionId: dto.admissionId || null,
            issueDate,
            dueDate: dto.dueDate || null,
            totalAmount: fromCents(subtotalCents),
            discountAmount: fromCents(discountCents),
            taxAmount: fromCents(taxCents),
            netAmount,
            paidAmount: 0,
            balanceAmount: netAmount,
            paymentStatus: netCents === 0 ? 'Paid' : 'Pending',
            paymentMethod: dto.paymentMethod || 'Cash',
            notes: dto.notes || null,
            items: {
              create: validatedItems,
            },
          },
          include: { items: true, payments: true },
        });
      });
    });

    await this.createAuditLog(
      user,
      'INVOICE_CREATED',
      `Invoice ${result.invoiceNumber} created for patient ${patientName} (${formatMoney(netCents)})`,
    );

    return result;
  }

  /**
   * Locks the invoice row for the rest of the transaction and returns its current state.
   * Payments and voids on the same invoice are serialised by this lock, so neither can act
   * on a stale balance.
   */
  private async lockInvoice(tx: any, invoiceId: string) {
    await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${invoiceId} FOR UPDATE`;
    const fresh = await tx.invoice.findFirst({ where: { id: invoiceId } });
    if (!fresh) throw new NotFoundException(`Invoice ${invoiceId} not found`);
    return fresh;
  }

  async recordPayment(user: any, invoiceId: string, dto: RecordPaymentDto) {
    const amountCents = toCents(dto.amount);
    if (!dto.amount || amountCents <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    const found = await this.prisma.invoice.findFirst({ where: this.findInvoiceWhere(invoiceId) });
    if (!found) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }
    this.assertCanAccess(user, found, 'Access denied: cross-hospital invoice payment');

    const updated = await this.withGeneratedIds(() => {
      const code = randomCode(10);
      const receiptNumber = `REC-${yyyymmdd()}-${code}`;
      const customId = `PAY-${code}`;
      return this.prisma.$transaction(async (tx) => {
        await this.prisma.applyTenantContext(tx, {
          role: user?.role || 'super_admin',
          hospitalId: found.hospitalId,
        });
        // All checks run on the locked, current invoice, not the copy read above.
        const invoice = await this.lockInvoice(tx, found.id);

        if (invoice.paymentStatus === 'Cancelled') {
          throw new BadRequestException('Cannot record payment for a cancelled invoice');
        }
        const netCents = toCents(invoice.netAmount);
        const paidCents = toCents(invoice.paidAmount);
        const balanceCents = netCents - paidCents;
        if (balanceCents <= 0) {
          throw new BadRequestException('Invoice is already fully paid');
        }
        if (amountCents > balanceCents) {
          throw new BadRequestException(
            `Payment amount (${formatMoney(amountCents)}) exceeds outstanding balance (${formatMoney(balanceCents)})`,
          );
        }

        const payment = await tx.payment.create({
          data: {
            customId,
            receiptNumber,
            hospitalId: invoice.hospitalId,
            invoiceId: invoice.id,
            patientId: invoice.patientId,
            amount: fromCents(amountCents),
            paymentMethod: dto.paymentMethod,
            transactionReference: dto.transactionReference || null,
            receivedBy: user?.name || 'Staff',
            notes: dto.notes || null,
          },
        });

        const newPaidCents = paidCents + amountCents;
        const newBalanceCents = Math.max(netCents - newPaidCents, 0);
        const updatedInvoice = await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: fromCents(newPaidCents),
            balanceAmount: fromCents(newBalanceCents),
            paymentStatus: newBalanceCents === 0 ? 'Paid' : 'Partial',
          },
          include: { items: true, payments: true },
        });

        return { payment, invoice: updatedInvoice, receiptNumber };
      });
    });

    await this.createAuditLog(
      user,
      'PAYMENT_RECORDED',
      `Payment of ${formatMoney(amountCents)} received for invoice ${found.invoiceNumber} (Receipt: ${updated.receiptNumber})`,
    );

    return { payment: updated.payment, invoice: updated.invoice };
  }

  async voidInvoice(user: any, invoiceId: string, reason?: string) {
    const found = await this.prisma.invoice.findFirst({ where: this.findInvoiceWhere(invoiceId) });
    if (!found) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }
    this.assertCanAccess(user, found, 'Access denied: cross-hospital invoice');

    const voidNote = `Voided: ${reason || 'No reason provided'}`;
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: user?.role || 'super_admin',
        hospitalId: found.hospitalId,
      });
      // Locked: a payment cannot land between this check and the void, and a second void
      // sees the first one.
      const invoice = await this.lockInvoice(tx, found.id);

      if (invoice.paymentStatus === 'Cancelled') {
        throw new ConflictException(`Invoice ${invoice.invoiceNumber} is already voided`);
      }
      if (toCents(invoice.paidAmount) > 0) {
        throw new BadRequestException('Cannot void an invoice with recorded payments. Issue a refund first.');
      }

      return tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paymentStatus: 'Cancelled',
          balanceAmount: 0,
          notes: invoice.notes ? `${invoice.notes} [${voidNote}]` : voidNote,
        },
      });
    });

    await this.createAuditLog(
      user,
      'INVOICE_VOIDED',
      `Invoice ${found.invoiceNumber} voided by ${user?.name || 'User'}. Reason: ${reason || 'N/A'}`,
    );

    return updated;
  }

  // ------------------------------------------------------------
  // Payments
  // ------------------------------------------------------------

  async listPayments(user: any, query: PaymentQueryDto) {
    const limit = Math.min(Math.max(toInt(query?.limit, 50), 1), 100);
    const skip = Math.max(toInt(query?.skip, 0), 0);

    const scope = this.scopeWhere(user);
    if (!scope) return { payments: [], total: 0, limit, skip };
    const where: any = { ...scope };
    if (user?.role !== 'patient' && query?.patientId) where.patientId = query.patientId;
    if (query?.invoiceId) where.invoiceId = query.invoiceId;

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: { invoice: true },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip,
      }),
      this.prisma.payment.count({ where }),
    ]);

    return { payments, total, limit, skip };
  }
}
