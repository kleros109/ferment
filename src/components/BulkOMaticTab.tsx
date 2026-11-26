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
  const status = score >= 8 ? 'Ready to shape' : score >= 5 ? 'Close' : 'Not yet';

  return (
    <div className="max-w-xl mx-auto space-y-3">
      <Card className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-bold">
            Ready to shape?{' '}
            <InfoTip label="About the readiness check">
              Tom Cucuzza’s Bulk-o-Matic: nine signs of a finished bulk. Eight or more means shape now. Tap ⓘ on a sign to see how to check it.
              Video: youtu.be/YdaBZfzT-QQ
            </InfoTip>
          </h1>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold">
              {score}/{total}
            </span>
            {score > 0 && (
              <Button variant="ghost" size="icon-sm" aria-label="Reset" onClick={() => setCheckedIds([])} className="w-7 h-7">
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
        <Progress
          value={(score / total) * 100}
          className="h-2"
          indicatorClassName={score >= 8 ? 'bg-emerald-500' : score >= 5 ? 'bg-amber-500' : 'bg-stone-400'}
        />
        <div className={`text-sm font-semibold ${score >= 8 ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-600 dark:text-stone-400'}`}>
          {status}
        </div>
      </Card>

      <Card className="divide-y divide-stone-100 dark:divide-stone-800">
        {BULK_O_MATIC_CRITERIA.map((c) => {
          const on = checkedIds.includes(c.id);
          return (
            <div key={c.id} className="p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggle(c.id)}
                  className="flex-1 flex items-center gap-3 text-left cursor-pointer touch-manipulation min-h-[36px]"
                >
                  {on ? (
                    <CheckCircle2 className="w-6 h-6 shrink-0 text-amber-600" />
                  ) : (
                    <Circle className="w-6 h-6 shrink-0 text-stone-300 dark:text-stone-600" />
                  )}
                  <span className={`text-sm ${on ? 'font-semibold' : ''}`}>{c.title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`How to check ${c.title}`}
                  aria-expanded={openId === c.id}
                  onClick={() => setOpenId(openId === c.id ? null : c.id)}
                  className={`w-8 h-8 shrink-0 flex items-center justify-center rounded-full cursor-pointer ${openId === c.id ? 'text-amber-700 bg-amber-500/15' : 'text-stone-400'}`}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
              {openId === c.id && (
                <div className="mt-2 ml-9 p-2.5 rounded-lg bg-stone-100 dark:bg-stone-800/80 text-[12px] leading-relaxed text-stone-700 dark:text-stone-300 space-y-1">
                  <p>{c.description}</p>
                  <p>{c.instruction}</p>
                </div>
              )}
            </div>
          );
        })}
      </Card>

      {score >= 8 && onProceedToShape && (
        <Button variant="emerald" size="lg" onClick={onProceedToShape} className="w-full">
          Shape now
        </Button>
      )}
    </div>
  );
}
