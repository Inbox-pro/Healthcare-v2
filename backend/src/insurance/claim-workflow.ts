/**
 * Insurance claim lifecycle.
 *
 *   Draft -> Submitted -> Under Review -> Approved -> Settled
 *                \-----------\--------> Rejected -> Under Review (appeal)
 *
 * Settled is final. Approval needs an approved amount (0 < approved <= claimed); a rejection
 * zeroes it.
 */
export const CLAIM_STATUSES = ['Draft', 'Submitted', 'Under Review', 'Approved', 'Rejected', 'Settled'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/** Statuses a claim may be created in. */
export const CLAIM_CREATE_STATUSES = ['Draft', 'Submitted'] as const;

export const CLAIM_TRANSITIONS: Record<string, readonly string[]> = {
  Draft: ['Submitted'],
  Submitted: ['Under Review', 'Approved', 'Rejected'],
  'Under Review': ['Approved', 'Rejected'],
  Approved: ['Settled', 'Rejected'],
  Rejected: ['Under Review'],
  Settled: [],
};

/** The claimed amount can only change before adjudication starts to produce a decision. */
export const CLAIM_AMOUNT_EDITABLE = ['Draft', 'Submitted', 'Under Review'];

/** Claims that never reached a decision with money attached may be deleted. */
export const CLAIM_DELETABLE = ['Draft', 'Submitted', 'Rejected'];

/** Largest claim accepted (a typo guard). */
export const MAX_CLAIM_AMOUNT = 100_000_000;

export function claimTransitionProblem(from: string, to: string): string | null {
  if (from === to) return null;
  const allowed = CLAIM_TRANSITIONS[from] ?? [];
  if (allowed.includes(to)) return null;
  return allowed.length
    ? `A claim cannot move from '${from}' to '${to}'. Allowed: ${allowed.join(', ')}`
    : `A claim in '${from}' status is final and cannot change status`;
}
