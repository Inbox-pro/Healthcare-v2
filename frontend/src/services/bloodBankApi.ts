import { apiClient, apiRequest } from './apiClient';
import { BloodUnit } from '../types/hms';

export interface BloodStockItem {
  /** null for a group this hospital has never stocked (a zero-unit placeholder). */
  id: string | null;
  hospitalId: string;
  bloodGroup: string;
  unitsAvailable: number;
  expiryDate?: string;
  donorId?: string;
  storageLocation: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Client-side id for a group with no stock record yet; see isUnstockedBloodId. */
export const UNSTOCKED_BLOOD_ID_PREFIX = 'unstocked:';
export const isUnstockedBloodId = (id: string) => id.startsWith(UNSTOCKED_BLOOD_ID_PREFIX);

/** Units in records expiring within this many days are flagged in expiryWarningCount. */
export const BLOOD_EXPIRY_WARNING_DAYS = 7;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** True when the record's expiry date has passed (the API refuses to adjust such records). */
const isExpiredRecord = (r: { expiryDate?: string | null }, today = isoDay(new Date())) =>
  Boolean(r.expiryDate) && String(r.expiryDate).slice(0, 10) < today;

/**
 * Combines the API's stock records into one entry per blood group (per hospital, for a
 * super admin who sees several). A group can have several records, e.g. one per expiry date.
 * - unitsAvailable counts only unexpired units, since expired ones cannot be issued.
 * - expiryWarningCount counts unexpired units expiring within BLOOD_EXPIRY_WARNING_DAYS days.
 * - stockRecords keeps the per-record split that planBloodStockChange needs.
 */
export function aggregateBloodStock(raw: BloodStockItem[], now = new Date()): BloodUnit[] {
  const today = isoDay(now);
  const warnUntil = isoDay(new Date(now.getTime() + BLOOD_EXPIRY_WARNING_DAYS * 86400000));
  const groups = new Map<string, { records: BloodStockItem[]; donors: Set<string> }>();
  for (const r of raw) {
    const key = `${r.hospitalId ?? ''}|${r.bloodGroup}`;
    const group = groups.get(key) ?? { records: [], donors: new Set<string>() };
    group.records.push(r);
    if (r.donorId) group.donors.add(r.donorId);
    groups.set(key, group);
  }

  return Array.from(groups.values()).map(({ records, donors }) => {
    const stocked = records.filter((r) => r.id);
    const usable = stocked.filter((r) => !isExpiredRecord(r, today));
    const units = (list: BloodStockItem[]) => list.reduce((sum, r) => sum + (Number(r.unitsAvailable) || 0), 0);
    const expiringSoon = usable.filter((r) => r.expiryDate && String(r.expiryDate).slice(0, 10) <= warnUntil);
    const lastUpdate = stocked
      .map((r) => r.updatedAt || r.createdAt || '')
      .filter(Boolean)
      .sort()
      .pop();
    const bloodGroup = records[0].bloodGroup;
    return {
      // The first real record's id identifies the group; an unstocked group keeps the placeholder id.
      id: stocked[0]?.id ?? `${UNSTOCKED_BLOOD_ID_PREFIX}${bloodGroup}`,
      bloodGroup: bloodGroup as any,
      unitsAvailable: units(usable),
      unitsReserved: 0,
      lastDonationDate: lastUpdate ? lastUpdate.slice(0, 10) : '',
      donorCount: donors.size,
      expiryWarningCount: units(expiringSoon),
      stockRecords: stocked.map((r) => ({
        id: r.id as string,
        unitsAvailable: Number(r.unitsAvailable) || 0,
        expiryDate: r.expiryDate ?? null,
      })),
    };
  });
}

export type BloodStockStep = { kind: 'adjust'; id: string; delta: number } | { kind: 'create'; bloodGroup: string; units: number };

/**
 * Turns a change to a group's total into API calls, since the API adjusts one record at a time
 * and refuses expired ones:
 * - Issuing (negative) takes from the unexpired records that expire first (first-expiry,
 *   first-out), across as many records as needed.
 * - Adding goes to the unexpired record that expires last, or creates the group's first record.
 * Throws when not enough unexpired units are in stock.
 */
export function planBloodStockChange(unit: BloodUnit, change: number, now = new Date()): BloodStockStep[] {
  if (!Number.isInteger(change) || change === 0) return [];
  const today = isoDay(now);
  const usable = (unit.stockRecords ?? []).filter((r) => !isExpiredRecord(r, today));
  // Earliest expiry first; records without an expiry date last.
  const byExpiry = [...usable].sort((a, b) =>
    String(a.expiryDate ?? '9999-12-31').localeCompare(String(b.expiryDate ?? '9999-12-31'))
  );

  if (change > 0) {
    const target = byExpiry[byExpiry.length - 1];
    return target
      ? [{ kind: 'adjust', id: target.id, delta: change }]
      : [{ kind: 'create', bloodGroup: unit.bloodGroup, units: change }];
  }

  let needed = -change;
  const steps: BloodStockStep[] = [];
  for (const r of byExpiry) {
    if (needed === 0) break;
    const take = Math.min(r.unitsAvailable, needed);
    if (take > 0) {
      steps.push({ kind: 'adjust', id: r.id, delta: -take });
      needed -= take;
    }
  }
  if (needed > 0) {
    throw new Error(`Insufficient ${unit.bloodGroup} units: ${-change - needed} unexpired in stock, ${-change} requested`);
  }
  return steps;
}

export const bloodBankApi = {
  async listStock(): Promise<BloodUnit[]> {
    const raw = await apiRequest<BloodStockItem[]>(() => apiClient.get('/api/blood-bank/stock'));
    return aggregateBloodStock(raw);
  },

  /** Registers stock for a group (used for the first donation to a group with no record). */
  async createStock(bloodGroup: string, unitsAvailable: number): Promise<any> {
    return apiRequest<any>(() => apiClient.post('/api/blood-bank/stock', { bloodGroup, unitsAvailable }));
  },

  async adjustUnits(id: string, delta: number, reason?: string): Promise<any> {
    return apiRequest<any>(() =>
      apiClient.patch(`/api/blood-bank/stock/${encodeURIComponent(id)}/units`, { delta, reason })
    );
  },

  async getStats(): Promise<{ totalUnits: number; criticalGroups: number; byGroup: Record<string, number> }> {
    return apiRequest<any>(() => apiClient.get('/api/blood-bank/stats'));
  },
};

