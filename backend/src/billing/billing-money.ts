import { randomBytes } from 'crypto';

/**
 * Money is stored as Float columns; all arithmetic is done in whole cents so that sums,
 * balances and comparisons are exact (0.1 + 0.2 never leaves a 0.00000004 balance).
 */
export const toCents = (amount: number): number => Math.round((Number(amount) || 0) * 100);
export const fromCents = (cents: number): number => cents / 100;
export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

/** Stored invoice statuses. "Partially_Paid" was written by older code and means "Partial". */
export const INVOICE_STATUSES = ['Pending', 'Partial', 'Paid', 'Cancelled', 'Refunded'] as const;
export const LEGACY_PARTIAL_STATUS = 'Partially_Paid';
export const INVOICE_STATUS_FILTERS = [...INVOICE_STATUSES, LEGACY_PARTIAL_STATUS] as const;

export function normalizeInvoiceStatus(status: string | null | undefined): string {
  return status === LEGACY_PARTIAL_STATUS ? 'Partial' : status || 'Pending';
}

/** Prisma filter for a status, matching the legacy spelling of "Partial" too. */
export function invoiceStatusFilter(status: string): string | { in: string[] } {
  const canonical = normalizeInvoiceStatus(status);
  return canonical === 'Partial' ? { in: ['Partial', LEGACY_PARTIAL_STATUS] } : canonical;
}

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O, U

/** `length` random base32 characters from a CSPRNG (5 bits each: 40 bits for 8 characters). */
export function randomCode(length = 8): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % 32];
  return out;
}

export const yyyymmdd = (d = new Date()): string => d.toISOString().slice(0, 10).replace(/-/g, '');
