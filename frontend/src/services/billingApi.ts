import { apiClient, apiRequest, ApiError } from './apiClient';
import { Invoice } from '../types/hms';

export interface BillingQueryParams {
  patientId?: string;
  paymentStatus?: string;
  search?: string;
  limit?: number;
  skip?: number;
}

export interface CreateInvoicePayload {
  patientId: string;
  patientName?: string;
  admissionId?: string;
  issueDate?: string;
  dueDate?: string;
  items: Array<{
    description: string;
    category: string;
    quantity: number;
    unitPrice: number;
  }>;
  discountAmount?: number;
  taxAmount?: number;
  paymentMethod?: string;
  notes?: string;
}

export interface RecordPaymentPayload {
  amount: number;
  paymentMethod: string;
  transactionReference?: string;
  notes?: string;
}

/** Query filters accepted by GET /api/billing/payments (backend PaymentQueryDto). */
export interface PaymentQueryParams {
  limit?: number;
  skip?: number;
  invoiceId?: string;
  patientId?: string;
}

export const billingApi = {
  async getInvoices(params?: BillingQueryParams): Promise<{ invoices: Invoice[]; total: number }> {
    const query = new URLSearchParams();
    if (params?.patientId) query.set('patientId', params.patientId);
    if (params?.paymentStatus) query.set('paymentStatus', params.paymentStatus);
    if (params?.search) query.set('search', params.search);
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.skip) query.set('skip', params.skip.toString());

    const qs = query.toString();
    const endpoint = `/api/billing/invoices${qs ? `?${qs}` : ''}`;
    return apiRequest<{ invoices: Invoice[]; total: number }>(() => apiClient.get(endpoint));
  },

  async getInvoiceById(id: string): Promise<Invoice> {
    return apiRequest<Invoice>(() => apiClient.get(`/api/billing/invoices/${encodeURIComponent(id)}`));
  },

  async createInvoice(payload: CreateInvoicePayload): Promise<Invoice> {
    return apiRequest<Invoice>(() => apiClient.post('/api/billing/invoices', payload));
  },

  async recordPayment(invoiceId: string, payload: RecordPaymentPayload): Promise<any> {
    return apiRequest<any>(() => apiClient.post(`/api/billing/invoices/${encodeURIComponent(invoiceId)}/payments`, payload));
  },

  async voidInvoice(invoiceId: string, reason?: string): Promise<Invoice> {
    return apiRequest<Invoice>(() => apiClient.patch(`/api/billing/invoices/${encodeURIComponent(invoiceId)}/void`, { reason }));
  },

  async getPayments(params?: PaymentQueryParams): Promise<{ payments: any[]; total: number }> {
    return apiRequest<{ payments: any[]; total: number }>(() => apiClient.get('/api/billing/payments', { params }));
  },
};

