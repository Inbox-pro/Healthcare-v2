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
import { BillingService } from './billing.service';
import { BillingQueryDto, CreateInvoiceDto, PaymentQueryDto, RecordPaymentDto } from './dto';

/**
 * Controller exposing billing, invoicing, and payment reconciliation endpoints.
 * Governed by JWT authentication and RBAC permissions for the 'billing' module.
 */
@Controller('billing')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  /**
   * Retrieves a paginated list of invoices matching optional search, status, and date filters.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Query filter parameters (pagination, status, patientId, search)
   * @returns List of matching invoices with pagination metadata
   */
  @Get('invoices')
  @RequirePermission('billing', 'VIEW')
  async listInvoices(@Req() req: any, @Query() query: BillingQueryDto) {
    return this.billingService.listInvoices(req.user, query);
  }

  /**
   * Retrieves a single invoice by its unique identifier.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier or invoice number
   * @returns Detailed invoice record including line items and payments
   */
  @Get('invoices/:id')
  @RequirePermission('billing', 'VIEW')
  async getInvoiceById(@Req() req: any, @Param('id') id: string) {
    return this.billingService.getInvoiceById(req.user, id);
  }

  /**
   * Creates a new billing invoice for a patient encounter or service.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param dto - Invoice creation parameters (patient, line items, discounts, tax)
   * @returns Created invoice entity
   */
  @Post('invoices')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('billing', 'CREATE')
  async createInvoice(@Req() req: any, @Body() dto: CreateInvoiceDto) {
    return this.billingService.createInvoice(req.user, dto);
  }

  /**
   * Records a payment against an existing invoice.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the target invoice
   * @param dto - Payment details (amount, payment method, reference, notes)
   * @returns Updated invoice record reflecting newly registered payment
   */
  @Post('invoices/:id/payments')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('billing', 'EDIT')
  async recordPayment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.billingService.recordPayment(req.user, id, dto);
  }

  /**
   * Voids an invoice and audits the cancellation reason.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param id - Unique identifier of the invoice to void
   * @param reason - Optional explanation for voiding the invoice
   * @returns Voided invoice entity
   */
  @Patch('invoices/:id/void')
  @RequirePermission('billing', 'DELETE')
  async voidInvoice(
    @Req() req: any,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.billingService.voidInvoice(req.user, id, reason);
  }

  /**
   * Retrieves payment transaction history for the tenant.
   *
   * @param req - Authenticated request containing tenant and user context
   * @param query - Query filter parameters for payments
   * @returns List of recorded payment transactions
   */
  @Get('payments')
  @RequirePermission('billing', 'VIEW')
  async listPayments(@Req() req: any, @Query() query: PaymentQueryDto) {
    return this.billingService.listPayments(req.user, query);
  }
}


