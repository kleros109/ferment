import { useState, Dispatch, SetStateAction } from 'react';
import { CheckCircle2, Circle, RotateCcw, Info } from 'lucide-react';
import { BULK_O_MATIC_CRITERIA } from '../data/sourdoughData';
import { BakeSession } from '../types';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { InfoTip } from './ui/info-tip';

interface BulkOMaticTabProps {
  session?: BakeSession;
  setSession?: Dispatch<SetStateAction<BakeSession>>;
  onProceedToShape?: () => void;
}

/**
 * Tom Cucuzza's nine Bulk-o-Matic signs as a tick list.
 * Persists checked signs onto the active bake session and auto-checks
 * Criterion #9 (Temp & Volume Synchronization) once cutoff volume is reached.
 */
export function BulkOMaticTab({ session, setSession, onProceedToShape }: BulkOMaticTabProps) {
  const [localChecked, setLocalChecked] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const isLinkedToBake = Boolean(session && setSession && session.status === 'in_progress');
  const storedIds = isLinkedToBake ? (session?.checkedBulkCriteria ?? []) : localChecked;

  const volumeSynced = Boolean(
    isLinkedToBake &&
      session &&
      session.actualEndingVolumeMl !== undefined &&
      session.targetVolumeMl > session.startingVolumeMl &&
      session.actualEndingVolumeMl >= session.targetVolumeMl
  );

  const effectiveIds = volumeSynced && !storedIds.includes('c9') ? [...storedIds, 'c9'] : storedIds;

  const setIds = (updater: (prev: string[]) => string[]) => {
    if (isLinkedToBake && setSession) {
      setSession((prev) => ({ ...prev, checkedBulkCriteria: updater(prev.checkedBulkCriteria ?? []) }));
    } else {
      setLocalChecked(updater);
    }
  };

  const toggle = (id: string) =>
    setIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const score = effectiveIds.length;
  const total = BULK_O_MATIC_CRITERIA.length;
  const status = score >= 8 ? 'Ready to shape' : score >= 5 ? 'Getting close' : 'Not ready yet';

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
            Ready to shape?{' '}
            <InfoTip label="About the readiness check">
              Tom Cucuzza's Bulk-o-Matic: nine sensory signs of a finished bulk. Eight or more means shape now. Tap the
              info icon on any sign to see how to check it.
            </InfoTip>
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-display text-[20px] font-bold tabular-nums text-[var(--ink-primary)]">
              {score}/{total}
            </span>
            {storedIds.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Reset checklist"
                onClick={() => setIds(() => [])}
              >
                <RotateCcw className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
        <Progress value={(score / total) * 100} className="h-2" />
        <p className="text-[15px] font-semibold text-[var(--ink-secondary)]">{status}</p>
      </div>

      <Card className="divide-y divide-[var(--border-hairline)]">
        {BULK_O_MATIC_CRITERIA.map((c) => {
          const on = effectiveIds.includes(c.id);
          const autoMet = c.id === 'c9' && volumeSynced;
          return (
            <div key={c.id} className="px-4 py-3.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggle(c.id)}
                  className="flex-1 flex items-center gap-3 text-left cursor-pointer touch-manipulation min-h-[40px]"
                >
                  {on ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 text-[var(--ink-primary)]" />
                  ) : (
                    <Circle className="w-5 h-5 shrink-0 text-[var(--ink-muted)]" />
                  )}
                  <span className="min-w-0">
                    <span
                      className={`block text-[15px] ${on ? 'font-semibold text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'}`}
                    >
                      {c.title}
                    </span>
                    {autoMet && (
                      <span className="block text-[13px] text-[var(--ink-muted)] tabular-nums">
                        Met from bake volume ({session?.actualEndingVolumeMl} / {session?.targetVolumeMl} mL)
                      </span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`How to check ${c.title}`}
                  aria-expanded={openId === c.id}
                  onClick={() => setOpenId(openId === c.id ? null : c.id)}
                  className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-full cursor-pointer transition-[background-color,color] duration-150 ${
                    openId === c.id
                      ? 'text-[var(--ink-primary)] bg-[var(--surface-subtle)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
              {openId === c.id && (
                <div className="mt-2.5 ml-8 p-3.5 rounded-xl bg-[var(--surface-subtle)] text-[15px] leading-relaxed text-[var(--ink-secondary)] space-y-1.5 max-w-[65ch]">
                  <p>{c.description}</p>
                  <p>{c.instruction}</p>
                </div>
              )}
            </div>
          );
        })}
      </Card>

      {score >= 8 && onProceedToShape && (
        <Button type="button" size="lg" onClick={onProceedToShape} className="w-full h-14">
          Shape now
        </Button>
      )}
    </div>
  );
}
