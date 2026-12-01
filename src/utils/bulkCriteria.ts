import { BULK_O_MATIC_CRITERIA } from '../data/sourdoughData';
import type { BakeSession } from '../types';

const CRITERIA_IDS = BULK_O_MATIC_CRITERIA.map((c) => c.id);

/**
 * Coerce an untrusted value (a storage payload or an imported backup file)
 * into the canonical Bulk-O-Matic checklist state: only known criterion ids
 * (c1-c9), deduped, in criteria order. Anything else is dropped, so a
 * malformed value can never inflate the readiness score or break toggling.
 */
export function normalizeCheckedBulkCriteria(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const present = new Set(value.filter((v): v is string => typeof v === 'string'));
  return CRITERIA_IDS.filter((id) => present.has(id));
}

/**
 * Return the session with its recorded Bulk-O-Matic signs normalized.
 * Sessions without the field, or already in canonical form, are returned
 * unchanged (same object), so this is safe to run on every load and import.
 */
export function normalizeBakeSessionBulkCriteria<T extends BakeSession>(session: T): T {
  if (!session || session.checkedBulkCriteria === undefined) return session;
  const normalized = normalizeCheckedBulkCriteria(session.checkedBulkCriteria);
  const current = session.checkedBulkCriteria;
  if (current.length === normalized.length && current.every((id, i) => id === normalized[i])) {
    return session;
  }
  return { ...session, checkedBulkCriteria: normalized };
}
