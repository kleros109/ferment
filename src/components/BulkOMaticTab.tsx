import { useState } from 'react';
import { CheckCircle2, Circle, RotateCcw, Info } from 'lucide-react';
import { BULK_O_MATIC_CRITERIA } from '../data/sourdoughData';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { InfoTip } from './ui/info-tip';

interface BulkOMaticTabProps {
  onProceedToShape?: () => void;
}

/** Tom Cucuzza's nine Bulk-o-Matic signs as a tick list. Details sit behind the ⓘ on each row. */
export function BulkOMaticTab({ onProceedToShape }: BulkOMaticTabProps) {
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = (id: string) =>
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const score = checkedIds.length;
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
            {score > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Reset checklist"
                onClick={() => setCheckedIds([])}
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
          const on = checkedIds.includes(c.id);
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
                  <span className={`text-[15px] ${on ? 'font-semibold text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'}`}>
                    {c.title}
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
