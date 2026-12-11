/**
 * Operation theatre statuses and time handling.
 *
 * Times are stored as display strings ("08:30 AM"), as the UI and existing rows use them.
 * The booking form sends a range ("08:00 AM - 11:30 AM") as the start time; 24-hour
 * "HH:mm" is accepted too.
 */
export const OT_STATUSES = ['Scheduled', 'In Preparation', 'In Progress', 'Completed', 'Cancelled'] as const;
export type OtStatus = (typeof OT_STATUSES)[number];

/** Statuses whose theatre booking no longer holds the room. */
export const OT_RELEASED_STATUSES: readonly string[] = ['Cancelled'];

/** Allowed status moves; a completed surgery is final, a cancelled one can only be re-booked. */
export const OT_TRANSITIONS: Record<string, readonly string[]> = {
  Scheduled: ['In Preparation', 'In Progress', 'Cancelled'],
  'In Preparation': ['Scheduled', 'In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: ['Scheduled'],
};

export const DEFAULT_OT_DURATION_MINUTES = 120;

const CLOCK_12H = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*([AaPp][Mm])$/;
const CLOCK_24H = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** Minutes after midnight for "h:mm AM/PM" or "HH:mm"; null if not a valid time. */
export function parseOtClock(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  let m = CLOCK_12H.exec(v);
  if (m) {
    const h = (parseInt(m[1], 10) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
    return h * 60 + parseInt(m[2], 10);
  }
  m = CLOCK_24H.exec(v);
  if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  return null;
}

/** "08:30 AM" display form of minutes after midnight. */
export function formatOtClock(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const mm = String(minutes % 60).padStart(2, '0');
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mm} ${suffix}`;
}

/** Splits "08:00 AM - 11:30 AM" into its two ends; a single time gives no end. */
export function splitOtRange(value: unknown): { start?: string; end?: string } {
  if (typeof value !== 'string') return {};
  const parts = value.split(/\s+(?:-|–|to)\s+/i);
  if (parts.length === 2) return { start: parts[0].trim(), end: parts[1].trim() };
  return { start: value.trim() };
}

/** True when the value is a time or a time range this module understands. */
export function isOtTimeOrRange(value: unknown): boolean {
  const { start, end } = splitOtRange(value);
  if (parseOtClock(start) === null) return false;
  return end === undefined || parseOtClock(end) !== null;
}

export interface OtSlot {
  startMin: number;
  endMin: number;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

/**
 * Resolves a booking's slot. The end comes from, in order: an explicit end time, the end of
 * a range given as the start, the duration, or the default length. Returns an error message
 * instead of a slot when the times are unusable. Surgeries do not cross midnight.
 */
export function resolveOtSlot(input: {
  startTime?: string;
  endTime?: string;
  durationMinutes?: number | null;
}): OtSlot | string {
  const range = splitOtRange(input.startTime);
  const startMin = parseOtClock(range.start);
  if (startMin === null) return `Invalid start time '${input.startTime}'; use e.g. 08:30 AM or 08:30`;

  let endMin: number | null = null;
  const endText = input.endTime ?? range.end;
  if (endText !== undefined && endText !== null && endText !== '') {
    endMin = parseOtClock(endText);
    if (endMin === null) return `Invalid end time '${endText}'; use e.g. 11:30 AM or 11:30`;
  } else {
    endMin = startMin + (input.durationMinutes || DEFAULT_OT_DURATION_MINUTES);
  }

  if (endMin <= startMin) return 'The surgery must end after it starts (on the same day)';
  if (endMin > 24 * 60) return 'The surgery must end by midnight; split longer bookings';

  return {
    startMin,
    endMin,
    startTime: formatOtClock(startMin),
    endTime: formatOtClock(endMin),
    durationMinutes: endMin - startMin,
  };
}

/** Theatre names compare without case or surrounding/double spaces. */
export function theatreKey(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : '';
}
