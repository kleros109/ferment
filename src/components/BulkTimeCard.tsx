import { useMemo } from 'react';
import { Clock, Minus, Plus, Refrigerator, Sun, Gauge, CalendarClock, Info, AlertTriangle } from 'lucide-react';
import type { ProofMode, TempUnit } from '../types';
import {
  BREAD_CODE_PROTEIN_TARGETS,
  type ProteinBandId,
  type BulkEstimate,
  type SpeedCalibration,
  formatHours,
  suggestStarterPct,
} from '../utils/bulkTimeEstimator';
import { fahrenheitToCelsius } from '../utils/fermentCalculations';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Alert, AlertDescription } from './ui/alert';
import { usePersistentState } from '../lib/usePersistentState';

export type SpeedMode = 'auto' | 'manual';

interface BulkTimeCardProps {
  tempUnit: TempUnit;
  doughTempF: number;
  flourGrams: number;
  starterPct: number;
  setStarterPct: (v: number) => void;
  proofMode: ProofMode;
  setProofMode: (v: ProofMode) => void;
  proteinBand: ProteinBandId;
  setProteinBand: (v: ProteinBandId) => void;
  targetRisePct: number;
  estimate: BulkEstimate;
  calibration: SpeedCalibration;
  speedMode: SpeedMode;
  setSpeedMode: (v: SpeedMode) => void;
  manualSpeed: number;
  setManualSpeed: (v: number) => void;
  speedFactor: number;
}

const STARTER_PRESETS = [5, 10, 15, 20];

function clockAfter(hours: number): string {
  const d = new Date(Date.now() + hours * 3600 * 1000);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function Stepper({
  value,
  onChange,
  step,
  min,
  max,
  label,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min: number;
  max: number;
  label: string;
  suffix: string;
}) {
  const round = (v: number) => Math.round(v * 100) / 100;
  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(round(Math.max(min, value - step)))}
        className="w-8 h-8 rounded-lg"
      >
        <Minus className="w-3.5 h-3.5" />
      </Button>
      <span className="font-mono font-black text-base text-stone-900 dark:text-stone-100 min-w-[4rem] text-center">
        {value}
        {suffix}
      </span>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(round(Math.min(max, value + step)))}
        className="w-8 h-8 rounded-lg"
      >
        <Plus className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}

export function BulkTimeCard({
  tempUnit,
  doughTempF,
  flourGrams,
  starterPct,
  setStarterPct,
  proofMode,
  setProofMode,
  proteinBand,
  setProteinBand,
  targetRisePct,
  estimate,
  calibration,
  speedMode,
  setSpeedMode,
  manualSpeed,
  setManualSpeed,
  speedFactor,
}: BulkTimeCardProps) {
  const [planHours, setPlanHours] = usePersistentState<number>('ferment_plan_hours', 12);
  const [showPlanner, setShowPlanner] = usePersistentState<boolean>('ferment_show_planner', false);

  const suggestion = useMemo(
    () => suggestStarterPct({ doughTempF, availableHours: planHours, targetRisePct, speedFactor }),
    [doughTempF, planHours, targetRisePct, speedFactor]
  );

  const tempLabel = tempUnit === 'F' ? `${doughTempF}°F` : `${fahrenheitToCelsius(doughTempF)}°C`;
  const starterGrams = Math.round((flourGrams * starterPct) / 100);
  const speedPctLabel =
    Math.abs(speedFactor - 1) < 0.005
      ? 'same speed as Tom’s test starter'
      : speedFactor < 1
      ? `${Math.round((1 - speedFactor) * 100)}% faster than Tom’s test starter`
      : `${Math.round((speedFactor - 1) * 100)}% slower than Tom’s test starter`;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 shrink-0 shadow-2xs">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <CardTitle className="text-sm sm:text-base">Bulk Time Estimate</CardTitle>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              From Tom Cucuzza’s measured timetables (Appendix 6)
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Starter % */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
              Starter % of flour
              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                = {starterGrams}g starter for {flourGrams}g flour
              </span>
            </label>
            <Stepper value={starterPct} onChange={setStarterPct} step={1} min={1} max={30} label="starter percent" suffix="%" />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {STARTER_PRESETS.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={starterPct === p ? 'default' : 'secondary'}
                onClick={() => setStarterPct(p)}
                className="h-8 font-mono text-xs font-bold"
              >
                {p}%
              </Button>
            ))}
          </div>
        </div>

        {/* Proof mode */}
        <div className="space-y-2 pt-1 border-t border-stone-100 dark:border-stone-800">
          <div className="text-xs font-medium text-stone-700 dark:text-stone-300 pt-3">Final proof</div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              size="sm"
              variant={proofMode === 'fridge' ? 'default' : 'secondary'}
              onClick={() => setProofMode('fridge')}
              className="h-9 text-xs gap-1.5"
            >
              <Refrigerator className="w-3.5 h-3.5" /> Fridge (cold retard)
            </Button>
            <Button
              size="sm"
              variant={proofMode === 'counter' ? 'default' : 'secondary'}
              onClick={() => setProofMode('counter')}
              className="h-9 text-xs gap-1.5"
            >
              <Sun className="w-3.5 h-3.5" /> Counter
            </Button>
          </div>
          {proofMode === 'counter' && (
            <div className="space-y-2">
              <Alert variant="amber">
                <AlertTriangle className="w-4 h-4" />
                <AlertDescription className="text-[11px]">
                  Tom’s temperature-based rise targets assume a fridge proof, so they would leave a counter-proofed loaf
                  underproofed. This uses the Bread Code target by flour protein instead. Proof on the counter about 2–3 hours.
                </AlertDescription>
              </Alert>
              <div className="text-[11px] text-stone-600 dark:text-stone-300">Flour protein</div>
              <div className="grid grid-cols-4 gap-1.5">
                {BREAD_CODE_PROTEIN_TARGETS.map((b) => (
                  <Button
                    key={b.id}
                    size="sm"
                    variant={proteinBand === b.id ? 'default' : 'secondary'}
                    onClick={() => setProteinBand(b.id)}
                    className="h-auto py-1.5 flex-col text-[11px] font-mono leading-tight"
                  >
                    <span className="font-bold">{b.label}</span>
                    <span className="opacity-80">+{b.targetRise}%</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Estimate */}
        <div className="p-3.5 bg-sky-50/80 dark:bg-sky-950/30 rounded-2xl border border-sky-200/80 dark:border-sky-800/60 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs text-stone-600 dark:text-stone-300">
                Bulk to +{Math.round(targetRisePct)}% at {tempLabel}, {starterPct}% starter
              </div>
              <div className="font-mono text-3xl font-black text-sky-800 dark:text-sky-300 leading-tight">
                ~{formatHours(estimate.hours)}
              </div>
              <div className="text-[11px] text-stone-600 dark:text-stone-400">
                Add starter now → bulk ends around <strong className="font-mono">{clockAfter(estimate.hours)}</strong>
              </div>
            </div>
            <Badge variant={estimate.measured ? 'emerald' : 'amber'} className="text-[10px] shrink-0">
              {estimate.measured ? 'Measured range' : 'Estimate'}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-stone-700 dark:text-stone-300">
            <div>To +75%: {formatHours(estimate.hoursTo75)}</div>
            <div>To +100%: {formatHours(estimate.hoursTo100)}</div>
          </div>
          {estimate.notes.length > 0 && (
            <ul className="text-[10px] text-amber-800 dark:text-amber-300 list-disc pl-4 space-y-0.5">
              {estimate.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <p className="text-[10px] text-stone-500 dark:text-stone-400 flex gap-1">
            <Info className="w-3 h-3 shrink-0 mt-px" />
            Time is a planning guide. End bulk on the rise in your container, not the clock.
          </p>
        </div>

        {/* Starter speed */}
        <div className="space-y-2 pt-1 border-t border-stone-100 dark:border-stone-800">
          <div className="flex items-center justify-between pt-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-stone-300">
              <Gauge className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> My starter speed
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant={speedMode === 'auto' ? 'default' : 'secondary'} onClick={() => setSpeedMode('auto')} className="h-7 text-[11px]">
                From log
              </Button>
              <Button size="sm" variant={speedMode === 'manual' ? 'default' : 'secondary'} onClick={() => setSpeedMode('manual')} className="h-7 text-[11px]">
                Manual
              </Button>
            </div>
          </div>
          {speedMode === 'auto' ? (
            <p className="text-[11px] text-stone-600 dark:text-stone-300">
              <span className="font-mono font-bold">{speedFactor.toFixed(2)}×</span>{' '}
              {calibration.samples.length > 0
                ? `from your last ${calibration.samples.length} logged bake${calibration.samples.length > 1 ? 's' : ''}, ${speedPctLabel}.`
                : 'No completed bakes with mix and bulk-end times yet, so this uses Tom’s starter. Log a few bakes to calibrate.'}
            </p>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-stone-600 dark:text-stone-300">
                Below 1 = faster than Tom’s starter.
                <span className="block">{speedPctLabel}</span>
              </p>
              <Stepper value={manualSpeed} onChange={setManualSpeed} step={0.05} min={0.3} max={3} label="starter speed" suffix="×" />
            </div>
          )}
        </div>

        {/* Reverse planner */}
        <div className="pt-1 border-t border-stone-100 dark:border-stone-800">
          <button
            type="button"
            onClick={() => setShowPlanner(!showPlanner)}
            className="w-full pt-3 flex items-center justify-between text-left text-xs font-medium text-stone-700 dark:text-stone-300 cursor-pointer touch-manipulation"
          >
            <span className="flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Plan backwards: how much starter for my schedule?
            </span>
            <span className="text-amber-700 dark:text-amber-400 text-[11px] font-semibold">{showPlanner ? 'Hide' : 'Open'}</span>
          </button>
          {showPlanner && (
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-stone-600 dark:text-stone-300">
                  Hours I have for bulk
                  <span className="block font-mono text-[10px]">ends ~{clockAfter(planHours)} if I mix now</span>
                </label>
                <Stepper value={planHours} onChange={setPlanHours} step={0.5} min={2} max={24} label="hours available" suffix="h" />
              </div>
              {suggestion.kind === 'ok' && (
                <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
                  <div className="text-xs text-emerald-950 dark:text-emerald-100">
                    Use about <strong className="font-mono text-base">{suggestion.starterPct}%</strong> starter (
                    {Math.round((flourGrams * suggestion.starterPct) / 100)}g)
                    {!suggestion.estimate.measured && <span className="block text-[10px] text-amber-800 dark:text-amber-300">Outside Tom’s measured range, so treat as a guess.</span>}
                  </div>
                  <Button size="sm" variant="emerald" onClick={() => setStarterPct(suggestion.starterPct)} className="text-xs shrink-0">
                    Use this
                  </Button>
                </div>
              )}
              {suggestion.kind === 'too-cold' && (
                <Alert variant="amber">
                  <AlertDescription className="text-[11px]">
                    Even {suggestion.maxStarterPct}% starter needs about {formatHours(suggestion.shortestHours)} at {tempLabel}. Warm the dough
                    (Calculate Water Temp) or allow more time.
                  </AlertDescription>
                </Alert>
              )}
              {suggestion.kind === 'too-warm' && (
                <Alert variant="amber">
                  <AlertDescription className="text-[11px]">
                    Even {suggestion.minStarterPct}% starter finishes in about {formatHours(suggestion.longestHours)} at {tempLabel}. Use cooler
                    water, or bulk part of the time in the fridge.
                  </AlertDescription>
                </Alert>
              )}
              <p className="text-[10px] text-stone-500 dark:text-stone-400">
                The Bread Code aims for an 8–12 hour bulk so the enzymes have time to build flavor, and picks the starter % to fit.
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
