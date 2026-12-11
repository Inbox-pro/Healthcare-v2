import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn } from 'class-validator';
import { normalizeConsultationStatus } from '../consultation-status';

/**
 * Accepts a consultation status in any common spelling (including the appointment-style
 * "In_Consultation") and stores the canonical value, restricted to `allowed`.
 */
export function IsConsultationStatus(allowed: readonly string[]) {
  return applyDecorators(
    Transform(({ value }) => normalizeConsultationStatus(value)),
    IsIn(allowed as string[], { message: `status must be one of: ${allowed.join(', ')}` }),
  );
}
