import { LAB_ORDER_STATUSES } from '../database/constants/hms.constants';

/**
 * Laboratory workflow vocabulary. "Normal" and "Routine" are the same priority (the UI sends
 * "Normal", consultations send "Routine"); "Urgent" and "STAT" mark the order urgent.
 */
export const LAB_PRIORITIES = ['Routine', 'Normal', 'Urgent', 'STAT'] as const;
export type LabPriority = (typeof LAB_PRIORITIES)[number];

export function urgencyForPriority(priority: string): 'Urgent' | 'Routine' {
  return priority === 'Urgent' || priority === 'STAT' ? 'Urgent' : 'Routine';
}

export { LAB_ORDER_STATUSES };

/**
 * Allowed order status moves. Repeating the current status is always allowed (the UI re-sends
 * "Sample Collected" right after collecting the sample). Verified and Cancelled are final.
 */
export const LAB_ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  Ordered: ['Sample Pending', 'Sample Collected', 'Cancelled'],
  'Sample Pending': ['Sample Collected', 'Cancelled'],
  'Sample Collected': ['Processing', 'In Analysis', 'Cancelled'],
  Processing: ['In Analysis', 'Result Ready', 'Completed', 'Cancelled'],
  'In Analysis': ['Processing', 'Result Ready', 'Completed', 'Cancelled'],
  'Result Ready': ['Reviewed', 'Verified', 'Completed'],
  Completed: ['Reviewed', 'Verified'],
  Reviewed: ['Verified', 'Completed'],
  Verified: [],
  Cancelled: [],
};

/** Order statuses in which a sample may still be collected. */
export const LAB_SAMPLE_COLLECTABLE = ['Ordered', 'Sample Pending', 'Sample Collected'];

/** Order statuses in which results may be entered. */
export const LAB_RESULT_ENTERABLE = ['Sample Collected', 'Processing', 'In Analysis', 'Result Ready', 'Completed', 'Reviewed'];

export const LAB_RESULT_STATUSES = ['Draft', 'Result Ready', 'Reviewed', 'Verified', 'Finalized', 'Cancelled'] as const;
export type LabResultStatus = (typeof LAB_RESULT_STATUSES)[number];

/** Allowed result status moves; Finalized and Cancelled are final. */
export const LAB_RESULT_TRANSITIONS: Record<string, readonly string[]> = {
  Draft: ['Result Ready', 'Cancelled'],
  'Result Ready': ['Draft', 'Reviewed', 'Verified', 'Cancelled'],
  Reviewed: ['Result Ready', 'Verified', 'Cancelled'],
  Verified: ['Finalized'],
  Finalized: [],
  Cancelled: [],
};

/**
 * Throws a message (returned, not thrown, so callers pick the exception) when `to` is not a
 * permitted move from `from`. Unknown legacy statuses may move to any valid status.
 */
export function transitionProblem(
  kind: string,
  table: Record<string, readonly string[]>,
  valid: readonly string[],
  from: string,
  to: string,
): string | null {
  if (!valid.includes(to)) return `status must be one of: ${valid.join(', ')}`;
  if (from === to) return null;
  const allowed = table[from];
  if (!allowed) return null;
  if (allowed.includes(to)) return null;
  return allowed.length
    ? `Cannot move a ${kind} from ${from} to ${to}; allowed next: ${allowed.join(', ')}`
    : `${kind[0].toUpperCase()}${kind.slice(1)} is ${from} and can no longer change status`;
}
