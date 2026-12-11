import { describe, expect, it } from 'vitest';
import { aggregateBloodStock, planBloodStockChange, BloodStockItem } from '../services/bloodBankApi';

const NOW = new Date('2026-12-10T09:00:00Z');
const rec = (id: string | null, units: number, expiryDate?: string, extra: Partial<BloodStockItem> = {}): BloodStockItem => ({
  id,
  hospitalId: 'h1',
  bloodGroup: 'O+',
  unitsAvailable: units,
  expiryDate,
  storageLocation: 'Fridge 1',
  status: 'Available',
  ...extra,
});

describe('aggregateBloodStock', () => {
  it('merges several records of one group into one entry, without expired units', () => {
    const [unit, ...rest] = aggregateBloodStock(
      [rec('a', 3, '2026-12-12', { donorId: 'd1' }), rec('b', 10, '2027-01-20', { donorId: 'd2' }), rec('c', 4, '2026-12-01')],
      NOW,
    );
    expect(rest).toHaveLength(0);
    expect(unit.unitsAvailable).toBe(13); // c expired on 1 Dec
    expect(unit.expiryWarningCount).toBe(3); // a expires within 7 days
    expect(unit.donorCount).toBe(2);
    expect(unit.stockRecords).toHaveLength(3);
  });

  it('warns on expiry dates, not on low stock', () => {
    const [unit] = aggregateBloodStock([rec('a', 2, '2027-06-01')], NOW);
    expect(unit.expiryWarningCount).toBe(0);
  });

  it('keeps the placeholder id for a group the hospital never stocked', () => {
    const [unit] = aggregateBloodStock([rec(null, 0)], NOW);
    expect(unit.id).toBe('unstocked:O+');
    expect(unit.unitsAvailable).toBe(0);
  });
});

describe('planBloodStockChange', () => {
  const unit = aggregateBloodStock(
    [rec('soon', 3, '2026-12-12'), rec('later', 10, '2027-01-20'), rec('expired', 4, '2026-12-01')],
    NOW,
  )[0];

  it('issues from the earliest-expiring unexpired records first, across records', () => {
    expect(planBloodStockChange(unit, -5, NOW)).toEqual([
      { kind: 'adjust', id: 'soon', delta: -3 },
      { kind: 'adjust', id: 'later', delta: -2 },
    ]);
  });

  it('refuses to issue more than the unexpired stock', () => {
    expect(() => planBloodStockChange(unit, -14, NOW)).toThrow(/13 unexpired/);
  });

  it('adds to the latest-expiring record, or creates one when all are expired', () => {
    expect(planBloodStockChange(unit, 2, NOW)).toEqual([{ kind: 'adjust', id: 'later', delta: 2 }]);
    const expiredOnly = aggregateBloodStock([rec('old', 4, '2026-11-01')], NOW)[0];
    expect(planBloodStockChange(expiredOnly, 2, NOW)).toEqual([{ kind: 'create', bloodGroup: 'O+', units: 2 }]);
  });
});
