/**
 * Consultation lifecycle statuses, the one vocabulary for consultation records.
 *
 * Appointments have their own enum (`In_Consultation`, shown as "In Consultation"); a
 * consultation in progress is "In Progress". AppointmentsService used to write the appointment
 * spelling into consultation rows, so legacy rows may hold `In_Consultation`: it is read, filtered
 * and accepted as "In Progress".
 */
export const CONSULTATION_STATUSES = ['Draft', 'In Progress', 'Completed', 'Cancelled'] as const;
export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];

/** Stored spellings that mean "In Progress" (current first). */
export const IN_PROGRESS_STORED_VALUES = ['In Progress', 'In_Consultation', 'In Consultation'];

const BY_KEY: Record<string, ConsultationStatus> = {
  draft: 'Draft',
  inprogress: 'In Progress',
  inconsultation: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  canceled: 'Cancelled',
};

/**
 * Maps any accepted spelling ("in_progress", "In_Consultation", "COMPLETED", …) to its canonical
 * status. Unknown values are returned unchanged so validation can reject them by name.
 */
export function normalizeConsultationStatus<T>(value: T): T | ConsultationStatus {
  if (typeof value !== 'string') return value;
  const key = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  return BY_KEY[key] ?? value;
}

/** Prisma filter matching a canonical status, including legacy spellings of "In Progress". */
export function consultationStatusFilter(status: string): string | { in: string[] } {
  const canonical = normalizeConsultationStatus(status);
  return canonical === 'In Progress' ? { in: IN_PROGRESS_STORED_VALUES } : canonical;
}
