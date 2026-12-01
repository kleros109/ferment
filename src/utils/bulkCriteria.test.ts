import { describe, expect, it } from 'bun:test';
import { normalizeBakeSessionBulkCriteria, normalizeCheckedBulkCriteria } from './bulkCriteria';
import type { BakeSession } from '../types';

function makeSession(overrides: Partial<BakeSession> = {}): BakeSession {
  return {
    id: 'bake-1',
    date: '2026-11-20',
    title: 'Country loaf',
    flour1Name: 'Bread flour',
    flour1Weight: 450,
    flour2Name: 'Whole wheat',
    flour2Weight: 50,
    flour3Name: '',
    flour3Weight: 0,
    totalFlourWeight: 500,
    starterWeight: 100,
    starterHydration: 70,
    waterWeight: 375,
    saltWeight: 10,
    calculatedHydration: 75,
    initialDoughTemp: 70,
    endingDoughTemp: 70,
    tempUnit: 'F',
    startingVolumeMl: 750,
    targetRisePercent: 75,
    targetVolumeMl: 1300,
    mixTime: '08:00',
    handlingRounds: [],
    status: 'completed',
    proofMode: 'fridge',
    ...overrides,
  };
}

describe('normalizeCheckedBulkCriteria', () => {
  it('keeps valid ids, deduped and in criteria order', () => {
    expect(normalizeCheckedBulkCriteria(['c3', 'c1', 'c3', 'c9'])).toEqual(['c1', 'c3', 'c9']);
    expect(normalizeCheckedBulkCriteria(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'])).toEqual([
      'c1',
      'c2',
      'c3',
      'c4',
      'c5',
      'c6',
      'c7',
      'c8',
      'c9',
    ]);
  });

  it('drops unknown ids and non-string entries', () => {
    expect(normalizeCheckedBulkCriteria(['c2', 'bogus', 'c10', 4, null, 'c5'])).toEqual(['c2', 'c5']);
  });

  it('returns an empty list for non-array values', () => {
    expect(normalizeCheckedBulkCriteria(undefined)).toEqual([]);
    expect(normalizeCheckedBulkCriteria('c1')).toEqual([]);
    expect(normalizeCheckedBulkCriteria(null)).toEqual([]);
    expect(normalizeCheckedBulkCriteria({ 0: 'c1' })).toEqual([]);
  });
});

describe('normalizeBakeSessionBulkCriteria', () => {
  it('preserves the recorded signs through an export/import JSON round-trip', () => {
    const session = makeSession({ checkedBulkCriteria: ['c1', 'c3', 'c4', 'c9'] });
    // The backup export ships full session objects; import parses them back.
    const exported = JSON.stringify({ app: 'ferment', version: 1, sessions: [session] });
    const imported = (JSON.parse(exported).sessions as BakeSession[]).map(normalizeBakeSessionBulkCriteria);
    expect(imported[0].checkedBulkCriteria).toEqual(['c1', 'c3', 'c4', 'c9']);
    expect(imported[0].id).toBe('bake-1');
  });

  it('cleans a malformed checklist on import instead of carrying it into the record', () => {
    const dirty = makeSession({
      checkedBulkCriteria: ['c3', 'junk', 'c3', 'c1'] as string[],
    });
    const cleaned = normalizeBakeSessionBulkCriteria(dirty);
    expect(cleaned.checkedBulkCriteria).toEqual(['c1', 'c3']);
  });

  it('returns the same object when the checklist is already canonical or absent', () => {
    const clean = makeSession({ checkedBulkCriteria: ['c1', 'c3'] });
    expect(normalizeBakeSessionBulkCriteria(clean)).toBe(clean);
    const absent = makeSession();
    expect(normalizeBakeSessionBulkCriteria(absent)).toBe(absent);
  });
});
