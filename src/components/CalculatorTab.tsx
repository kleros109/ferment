import { useState, useMemo, useEffect, type ReactNode } from 'react';
import { Minus, Plus, Play, CheckCircle2, X, ChevronDown, ChevronUp, Waves } from 'lucide-react';
import { BakeSession, ProofMode, TempUnit } from '../types';
import {
  fahrenheitToCelsius,
  celsiusToFahrenheit,
  getGuideForTemperature,
  calculateStartingVolumeFromFlour,
  calculateTargetVolume,
} from '../utils/fermentCalculations';
import {
  BREAD_CODE_PROTEIN_TARGETS,
  type ProteinBandId,
  calibrateSpeedFactor,
  estimateBulkHours,
  formatHours,
  suggestStarterPct,
} from '../utils/bulkTimeEstimator';
import { usePersistentState } from '../lib/usePersistentState';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Slider } from './ui/slider';
import { InfoTip } from './ui/info-tip';

type SpeedMode = 'auto' | 'manual';

interface CalculatorTabProps {
  tempUnit: TempUnit;
  initialDoughTempF?: number;
  initialFlourGrams?: number;
  initialStartingVolumeMl?: number;
  logs?: BakeSession[];
  noticeMessage?: string | null;
  onClearNotice?: () => void;
  onNavigateToDDT?: () => void;
  /** Optional slot under the answer (the Plan screen puts water temp here). */
  extraResult?: (doughTempF: number) => ReactNode;
  onStartBakeWithValues?: (data: {
    doughTempF: number;
    flourGrams: number;
    startingVolumeMl: number;
    targetRisePercent: number;
    targetVolumeMl: number;
    starterPct: number;
    proofMode: ProofMode;
  }) => void;
}

export function Stepper({
  value,
  display,
  onChange,
  step,
  min,
  max,
  label,
}: {
  value: number;
  display: string;
  onChange: (v: number) => void;
  step: number;
  min: number;
  max: number;
  label: string;
}) {
  const round = (v: number) => Math.round(v * 100) / 100;
  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="outline"
        size="icon"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(round(Math.max(min, value - step)))}
        className="w-9 h-9 rounded-xl"
      >
        <Minus className="w-4 h-4" />
      </Button>
      <span className="font-mono font-black text-lg text-stone-900 dark:text-stone-100 min-w-[4.5rem] text-center">{display}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(round(Math.min(max, value + step)))}
        className="w-9 h-9 rounded-xl"
      >
        <Plus className="w-4 h-4" />
      </Button>
    </div>
  );
}

export function Row({ label, tip, children }: { label: string; tip?: ReactNode; children: ReactNode }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold text-stone-800 dark:text-stone-200">
          {label} {tip && <InfoTip label={`About ${label}`}>{tip}</InfoTip>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Chips<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => unknown;
}) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <Button
          key={String(o.value)}
          size="sm"
          variant={o.value === value ? 'default' : 'secondary'}
          onClick={() => onChange(o.value)}
          className="h-8 text-xs font-semibold"
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}

function clockAfter(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function CalculatorTab({
  tempUnit,
  initialDoughTempF,
  initialFlourGrams,
  initialStartingVolumeMl,
  logs = [],
  noticeMessage,
  onClearNotice,
  onNavigateToDDT,
  extraResult,
  onStartBakeWithValues,
}: CalculatorTabProps) {
  const [doughTempF, setDoughTempF] = useState<number>(initialDoughTempF ?? 75);
  const [flourGrams, setFlourGrams] = useState<number>(initialFlourGrams ?? 500);
  const [startingVolumeMl, setStartingVolumeMl] = useState<number>(initialStartingVolumeMl ?? 750);

  useEffect(() => {
    if (initialDoughTempF !== undefined) setDoughTempF(initialDoughTempF);
  }, [initialDoughTempF]);
  useEffect(() => {
    if (initialFlourGrams !== undefined) setFlourGrams(initialFlourGrams);
  }, [initialFlourGrams]);
  useEffect(() => {
    if (initialStartingVolumeMl !== undefined) setStartingVolumeMl(initialStartingVolumeMl);
  }, [initialStartingVolumeMl]);

  const [starterPct, setStarterPct] = usePersistentState<number>('ferment_starter_pct', 20);
  const [proofMode, setProofMode] = usePersistentState<ProofMode>('ferment_proof_mode', 'fridge');
  const [proteinBand, setProteinBand] = usePersistentState<ProteinBandId>('ferment_protein_band', 'p12');
  const [speedMode, setSpeedMode] = usePersistentState<SpeedMode>('ferment_speed_mode', 'auto');
  const [manualSpeed, setManualSpeed] = usePersistentState<number>('ferment_manual_speed', 1);
  const [planHours, setPlanHours] = usePersistentState<number>('ferment_plan_hours', 12);
  const [showMore, setShowMore] = useState(false);

  const guide = useMemo(() => getGuideForTemperature(doughTempF), [doughTempF]);
  const calibration = useMemo(() => calibrateSpeedFactor(logs), [logs]);
  const speedFactor = speedMode === 'auto' ? calibration.factor : manualSpeed;

  const targetRise =
    proofMode === 'fridge'
      ? guide.targetRise
      : BREAD_CODE_PROTEIN_TARGETS.find((b) => b.id === proteinBand)?.targetRise ?? 50;

  const target = useMemo(() => calculateTargetVolume(startingVolumeMl, targetRise, 50), [startingVolumeMl, targetRise]);
  const estimate = useMemo(
    () => estimateBulkHours({ doughTempF, starterPct, targetRisePct: targetRise, speedFactor }),
    [doughTempF, starterPct, targetRise, speedFactor]
  );
  const suggestion = useMemo(
    () => suggestStarterPct({ doughTempF, availableHours: planHours, targetRisePct: targetRise, speedFactor }),
    [doughTempF, planHours, targetRise, speedFactor]
  );

  const isF = tempUnit === 'F';
  const displayTemp = isF ? doughTempF : fahrenheitToCelsius(doughTempF);
  const fmtTemp = (f: number) => (isF ? `${f}°F` : `${fahrenheitToCelsius(f)}°C`);

  const setTempFromDisplay = (v: number) => setDoughTempF(isF ? v : celsiusToFahrenheit(v));
  const handleFlour = (g: number) => {
    setFlourGrams(g);
    setStartingVolumeMl(calculateStartingVolumeFromFlour(g));
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {noticeMessage && (
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {noticeMessage}
          </span>
          {onClearNotice && (
            <button type="button" aria-label="Dismiss" onClick={onClearNotice} className="p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Inputs */}
      <Card>
        <CardContent className="p-4 sm:p-5 divide-y divide-stone-100 dark:divide-stone-800">
          <div className="pb-3">
            <Row
              label="Dough temp"
              tip="Measure the center of the dough with a probe after the last fold. If it drifts, use the ending temperature."
            >
              <Stepper
                value={displayTemp}
                display={`${displayTemp}°${tempUnit}`}
                onChange={setTempFromDisplay}
                step={isF ? 1 : 0.5}
                min={isF ? 60 : 15.5}
                max={isF ? 85 : 29.5}
                label="dough temperature"
              />
            </Row>
            <Slider
              min={isF ? 60 : 15.5}
              max={isF ? 85 : 29.5}
              step={isF ? 1 : 0.5}
              value={displayTemp}
              onValueChange={setTempFromDisplay}
              aria-label="Dough temperature"
              className="mt-1"
            />
          </div>

          <Row label="Flour" tip="Starting volume is estimated as flour grams × 1.5 mL. 500 g flour ≈ 750 mL.">
            <Stepper value={flourGrams} display={`${flourGrams}g`} onChange={handleFlour} step={50} min={100} max={4000} label="flour" />
          </Row>

          <div className="py-3 space-y-2">
            <Row label="Starter" tip={`Starter weight as a % of flour. ${Math.round((flourGrams * starterPct) / 100)} g starter for ${flourGrams} g flour.`}>
              <Stepper value={starterPct} display={`${starterPct}%`} onChange={setStarterPct} step={1} min={1} max={30} label="starter" />
            </Row>
            <Chips<number>
              options={[5, 10, 15, 20].map((p) => ({ value: p, label: `${p}%` }))}
              value={starterPct}
              onChange={setStarterPct}
            />
          </div>

          <div className="pt-3 space-y-2">
            <Row
              label="Final proof"
              tip={
                proofMode === 'fridge'
                  ? 'Fridge: target rise comes from Tom Cucuzza’s temperature table. Warm dough stops earlier because it keeps rising while it chills.'
                  : 'Counter: Tom’s targets assume a fridge proof, so this uses the Bread Code target by flour protein. Proof about 2–3 hours.'
              }
            >
              <span />
            </Row>
            <Chips<ProofMode>
              options={[
                { value: 'fridge' as ProofMode, label: 'Fridge' },
                { value: 'counter' as ProofMode, label: 'Counter' },
              ]}
              value={proofMode}
              onChange={setProofMode}
            />
            {proofMode === 'counter' && (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs text-stone-500 dark:text-stone-400">Flour protein</div>
                <Chips<ProteinBandId>
                  options={BREAD_CODE_PROTEIN_TARGETS.map((b) => ({ value: b.id, label: b.label }))}
                  value={proteinBand}
                  onChange={setProteinBand}
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Answer */}
      <Card className="border-amber-300/70 dark:border-amber-700/60">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-stone-500 dark:text-stone-400">Stop bulk at</div>
              <div className="font-mono text-3xl font-black text-emerald-700 dark:text-emerald-400 leading-tight">
                {target.rounded}
                <span className="text-sm font-semibold ml-1">mL</span>
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-300">
                +{targetRise}% from {startingVolumeMl} mL
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500 dark:text-stone-400">
                Takes about{' '}
                <InfoTip label="About the time estimate">
                  From Tom Cucuzza’s measured timetables (66–74°F, 5–20% starter)
                  {estimate.measured ? '.' : ', stretched beyond what he measured, so treat it as a guess.'} To +75%:{' '}
                  {formatHours(estimate.hoursTo75)}, to +100%: {formatHours(estimate.hoursTo100)}. End bulk on the mL mark, not the clock.
                </InfoTip>
              </div>
              <div className="font-mono text-3xl font-black text-sky-800 dark:text-sky-300 leading-tight">
                {formatHours(estimate.hours)}
                {!estimate.measured && <span className="text-base align-top">*</span>}
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-300">done ~{clockAfter(estimate.hours)}</div>
            </div>
          </div>

          {extraResult ? (
            extraResult(doughTempF)
          ) : (
            onNavigateToDDT && (
              <button
                type="button"
                onClick={onNavigateToDDT}
                className="w-full flex items-center justify-between text-xs text-amber-700 dark:text-amber-400 font-semibold cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5" /> Water temp for {fmtTemp(doughTempF)}
                </span>
                <span>›</span>
              </button>
            )
          )}

          {onStartBakeWithValues && (
            <Button
              size="lg"
              onClick={() =>
                onStartBakeWithValues({
                  doughTempF,
                  flourGrams,
                  startingVolumeMl,
                  targetRisePercent: targetRise,
                  targetVolumeMl: target.rounded,
                  starterPct,
                  proofMode,
                })
              }
              className="w-full gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> Start bake
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Fine-tuning, folded away */}
      <Card>
        <button
          type="button"
          onClick={() => setShowMore(!showMore)}
          className="w-full p-4 flex items-center justify-between text-sm font-semibold text-stone-700 dark:text-stone-300 cursor-pointer touch-manipulation"
        >
          <span>Fine-tune</span>
          {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showMore && (
          <CardContent className="px-4 pb-4 pt-0 divide-y divide-stone-100 dark:divide-stone-800">
            <Row label="Starting volume" tip="If you measured the dough in your container, enter that instead of the flour × 1.5 estimate.">
              <Stepper
                value={startingVolumeMl}
                display={`${startingVolumeMl}`}
                onChange={setStartingVolumeMl}
                step={25}
                min={100}
                max={6000}
                label="starting volume"
              />
            </Row>

            <div className="py-3 space-y-2">
              <Row
                label="Starter speed"
                tip={
                  calibration.samples.length > 0
                    ? `From your last ${calibration.samples.length} logged bake${calibration.samples.length > 1 ? 's' : ''}. Below 1× means your starter is faster than Tom’s test starter.`
                    : 'No logged bakes with mix and bulk-end times yet, so this is 1× (Tom’s test starter). Below 1× means faster.'
                }
              >
                {speedMode === 'manual' ? (
                  <Stepper value={manualSpeed} display={`${manualSpeed.toFixed(2)}×`} onChange={setManualSpeed} step={0.05} min={0.3} max={3} label="starter speed" />
                ) : (
                  <span className="font-mono font-black text-lg">{speedFactor.toFixed(2)}×</span>
                )}
              </Row>
              <Chips<SpeedMode>
                options={[
                  { value: 'auto' as SpeedMode, label: 'From log' },
                  { value: 'manual' as SpeedMode, label: 'Manual' },
                ]}
                value={speedMode}
                onChange={setSpeedMode}
              />
            </div>

            <div className="pt-3 space-y-2">
              <Row label="Hours I have" tip="Works backwards: the starter % that finishes bulk in this many hours.">
                <Stepper value={planHours} display={`${planHours}h`} onChange={setPlanHours} step={0.5} min={2} max={24} label="hours available" />
              </Row>
              {suggestion.kind === 'ok' && (
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    Use <strong className="font-mono">{suggestion.starterPct}%</strong> starter
                    {!suggestion.estimate.measured && '*'}
                  </span>
                  <Button size="sm" variant="amber" onClick={() => setStarterPct(suggestion.starterPct)}>
                    Use
                  </Button>
                </div>
              )}
              {suggestion.kind === 'too-cold' && (
                <p className="text-sm text-amber-800 dark:text-amber-300">
                  Too cold: even {suggestion.maxStarterPct}% takes {formatHours(suggestion.shortestHours)}. Warm the dough.
                </p>
              )}
              {suggestion.kind === 'too-warm' && (
                <p className="text-sm text-amber-800 dark:text-amber-300">
                  Too warm: even {suggestion.minStarterPct}% is done in {formatHours(suggestion.longestHours)}. Cool the dough.
                </p>
              )}
            </div>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
