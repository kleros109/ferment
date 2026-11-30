import { useState, useMemo, useEffect, type ReactNode } from 'react';
import { Minus, Plus, Play, CheckCircle2, X, ChevronDown } from 'lucide-react';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { BakeSession, ProofMode, TempUnit } from '../types';
import {
  fahrenheitToCelsius,
  celsiusToFahrenheit,
  getGuideForTemperature,
  calculateStartingVolumeFromFlour,
  calculateTargetVolume,
  calculateDDTWaterTemp,
  calibrateTargetRiseForTemp,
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
import { BASE_RECIPE, buildRecipe, type Recipe } from '../utils/recipe';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Slider } from './ui/slider';
import { InfoTip } from './ui/info-tip';
import { SegmentedControl } from './ui/segmented-control';

type SpeedMode = 'auto' | 'manual';
type PlanBy = 'time' | 'starter';

interface CalculatorTabProps {
  tempUnit: TempUnit;
  roomTempF: number;
  onChangeRoomTempF: (tempF: number) => void;
  customDdt: { doughTempF: number; waterTempF: number } | null;
  onChangeCustomDdt: (next: { doughTempF: number; waterTempF: number } | null) => void;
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
    waterTempF?: number;
    useRoomTempWater?: boolean;
    flourGrams: number;
    startingVolumeMl: number;
    targetRisePercent: number;
    targetVolumeMl: number;
    starterPct: number;
    proofMode: ProofMode;
    recipe: Recipe;
    hydrationPct: number;
    starterHydrationPct: number;
    calibrationOffsetPercent?: number;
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
        type="button"
        variant="outline"
        size="icon"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(round(Math.max(min, value - step)))}
        className="w-9 h-9 rounded-xl"
      >
        <Minus className="w-4 h-4" />
      </Button>
      <span className="font-semibold tabular-nums text-[20px] text-[var(--ink-primary)] min-w-[4.75rem] text-center">
        {display}
      </span>
      <Button
        type="button"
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
    <div className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[15px] font-semibold text-[var(--ink-primary)]">
          {label} {tip && <InfoTip label={`About ${label}`}>{tip}</InfoTip>}
        </div>
        {children}
      </div>
    </div>
  );
}

function clockAfter(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

const g = (n: number) => `${Math.round(n)} g`;

function Stat({ label, value, sub, primary }: { label: ReactNode; value: ReactNode; sub?: ReactNode; primary?: boolean }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="text-[13px] font-medium text-[var(--ink-muted)]">{label}</div>
      <div
        className={`font-display font-bold tabular-nums leading-none tracking-[-0.02em] text-[var(--ink-primary)] ${
          primary ? 'text-[30px] sm:text-[34px]' : 'text-[20px]'
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-[13px] text-[var(--ink-muted)] tabular-nums">{sub}</div>}
    </div>
  );
}

export function CalculatorTab({
  tempUnit,
  roomTempF,
  onChangeRoomTempF,
  customDdt,
  onChangeCustomDdt,
  initialFlourGrams,
  initialStartingVolumeMl,
  logs = [],
  noticeMessage,
  onClearNotice,
  extraResult,
  onStartBakeWithValues,
}: CalculatorTabProps) {
  const [baseFlourG, setBaseFlourG] = usePersistentState<number>('ferment_base_flour_g', BASE_RECIPE.baseFlourG);
  const [baseWaterG, setBaseWaterG] = usePersistentState<number>('ferment_base_water_g', BASE_RECIPE.baseWaterG);
  const [saltPct, setSaltPct] = usePersistentState<number>('ferment_salt_pct', BASE_RECIPE.saltPct);
  const [startingVolumeMl, setStartingVolumeMl] = useState<number>(
    initialStartingVolumeMl ?? calculateStartingVolumeFromFlour(baseFlourG)
  );

  useEffect(() => {
    if (initialFlourGrams !== undefined) setBaseFlourG(initialFlourGrams);
  }, [initialFlourGrams]);
  useEffect(() => {
    if (initialStartingVolumeMl !== undefined) setStartingVolumeMl(initialStartingVolumeMl);
  }, [initialStartingVolumeMl]);

  const [planBy, setPlanBy] = usePersistentState<PlanBy>('ferment_plan_by', 'time');
  const [planHours, setPlanHours] = usePersistentState<number>('ferment_plan_hours', 12);
  const [starterPct, setStarterPct] = usePersistentState<number>('ferment_starter_pct', 20);
  const [proofMode, setProofMode] = usePersistentState<ProofMode>('ferment_proof_mode', 'fridge');
  const [proteinBand, setProteinBand] = usePersistentState<ProteinBandId>('ferment_protein_band', 'p12');
  const [speedMode, setSpeedMode] = usePersistentState<SpeedMode>('ferment_speed_mode', 'auto');
  const [manualSpeed, setManualSpeed] = usePersistentState<number>('ferment_manual_speed', 1);
  const [useCalibratedRise, setUseCalibratedRise] = useState<boolean>(true);
  const [starterHydrationPct, setStarterHydrationPct] = usePersistentState<number>(
    'ferment_starter_hydration_pct',
    BASE_RECIPE.starterHydrationPct
  );
  const [wholeWheatPct, setWholeWheatPct] = usePersistentState<number>('ferment_whole_wheat_pct', BASE_RECIPE.wholeWheatPct);
  const [showMore, setShowMore] = useState(false);

  const isCustomDdt = customDdt !== null;
  const doughTempF = isCustomDdt ? customDdt.doughTempF : roomTempF;

  const guide = useMemo(() => getGuideForTemperature(doughTempF), [doughTempF]);
  const calibration = useMemo(() => calibrateSpeedFactor(logs), [logs]);
  const riseCalibration = useMemo(
    () => (proofMode === 'fridge' ? calibrateTargetRiseForTemp(logs, doughTempF) : null),
    [logs, doughTempF, proofMode]
  );
  const speedFactor = speedMode === 'auto' ? calibration.factor : manualSpeed;

  const targetRise =
    proofMode === 'fridge'
      ? riseCalibration && useCalibratedRise
        ? riseCalibration.targetRise
        : guide.targetRise
      : BREAD_CODE_PROTEIN_TARGETS.find((b) => b.id === proteinBand)?.targetRise ?? 50;

  const suggestion = useMemo(
    () => suggestStarterPct({ doughTempF, availableHours: planHours, targetRisePct: targetRise, speedFactor }),
    [doughTempF, planHours, targetRise, speedFactor]
  );

  // The starter % the recipe uses: solved from the hours, or set directly.
  const usedStarterPct =
    planBy === 'starter'
      ? starterPct
      : suggestion.kind === 'ok'
        ? suggestion.starterPct
        : suggestion.kind === 'too-cold'
          ? suggestion.maxStarterPct
          : suggestion.minStarterPct;

  const estimate = useMemo(
    () => estimateBulkHours({ doughTempF, starterPct: usedStarterPct, targetRisePct: targetRise, speedFactor }),
    [doughTempF, usedStarterPct, targetRise, speedFactor]
  );
  const target = useMemo(() => calculateTargetVolume(startingVolumeMl, targetRise, 50), [startingVolumeMl, targetRise]);
  const recipe = useMemo(
    () =>
      buildRecipe({
        baseFlourG,
        baseStarterPct: BASE_RECIPE.baseStarterPct,
        baseWaterG,
        saltPct,
        starterPct: usedStarterPct,
        starterHydrationPct,
        wholeWheatPct,
      }),
    [baseFlourG, baseWaterG, saltPct, usedStarterPct, starterHydrationPct, wholeWheatPct]
  );

  const isF = tempUnit === 'F';
  const displayTemp = isF ? doughTempF : fahrenheitToCelsius(doughTempF);
  const setTempFromDisplay = (v: number) => {
    const nextF = isF ? v : celsiusToFahrenheit(v);
    if (isCustomDdt) {
      if (Math.round(nextF) === Math.round(roomTempF)) {
        onChangeCustomDdt(null);
      } else {
        const waterCalc = calculateDDTWaterTemp({
          desiredDoughTemp: nextF,
          airTemp: roomTempF,
          flourTemp: roomTempF,
          frictionFactor: 0,
          unit: 'F',
        });
        onChangeCustomDdt({ doughTempF: nextF, waterTempF: Math.round(waterCalc.waterTempF) });
      }
    } else {
      onChangeRoomTempF(nextF);
    }
  };
  const handleBaseFlour = (v: number) => {
    setBaseFlourG(v);
    setStartingVolumeMl(calculateStartingVolumeFromFlour(v));
  };

  const offTable =
    planBy === 'time' && suggestion.kind === 'too-cold'
      ? `Too cold for ${planHours}h: even ${suggestion.maxStarterPct}% starter takes ${formatHours(suggestion.shortestHours)}. Warm the dough or allow more time.`
      : planBy === 'time' && suggestion.kind === 'too-warm'
        ? `Too warm for ${planHours}h: even ${suggestion.minStarterPct}% starter is done in ${formatHours(suggestion.longestHours)}. Cool the dough or plan less time.`
        : null;

  // Bread Code & TSJ fridge-retard guardrails
  const fastBulkNote =
    estimate.hours < 7
      ? `Fast bulk (~${formatHours(estimate.hours)}). Lowering starter % stretches bulk into the 8-12h flavor and enzyme window.`
      : null;

  const lowStarterCarryoverNote =
    proofMode === 'fridge' && usedStarterPct <= 10
      ? `Low starter (${usedStarterPct}%): ferments slightly slower while chilling than TSJ's 20% baseline. Expect +5-10% more rise if your crumb reads underproofed.`
      : null;

  const hotKitchenNote =
    doughTempF >= 80 && proofMode === 'fridge'
      ? `Warm dough (${displayTemp}°${tempUnit}): cooling in the fridge risks overproofing. Lower starter %, cut bulk early, or proof on the counter.`
      : null;

  const recipeRows: [string, number][] = [
    ['Bread flour', recipe.breadFlourG],
    ['Whole wheat', recipe.wholeWheatG],
    ['Water', recipe.waterG],
    [`Starter (${starterHydrationPct}%)`, recipe.starterG],
    ['Salt', recipe.saltG],
  ];

  const handleStartBake = () => {
    if (!onStartBakeWithValues) return;
    onStartBakeWithValues({
      doughTempF,
      waterTempF: isCustomDdt ? customDdt.waterTempF : Math.round(roomTempF),
      useRoomTempWater: !isCustomDdt,
      flourGrams: Math.round(recipe.addedFlourG),
      startingVolumeMl,
      targetRisePercent: targetRise,
      targetVolumeMl: target.rounded,
      starterPct: usedStarterPct,
      proofMode,
      recipe,
      hydrationPct: Math.round(recipe.trueHydrationPct),
      starterHydrationPct,
      calibrationOffsetPercent: proofMode === 'fridge' ? targetRise - guide.targetRise : 0,
    });
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
        Plan your bulk fermentation
      </h1>

      {noticeMessage && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--surface-subtle)] text-[15px] font-medium text-[var(--ink-primary)]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {noticeMessage}
          </span>
          {onClearNotice && (
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={onClearNotice}
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer transition-colors duration-150"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-5 lg:gap-6 items-start">
        {/* Inputs */}
        <Card className="lg:col-span-6 lg:col-start-1 lg:row-start-1">
          <CardContent className="p-5 sm:p-6 divide-y divide-[var(--border-hairline)]">
            <div className="pb-4">
              <Row
                label={isCustomDdt ? 'Target dough temp' : 'Kitchen temp'}
                tip={
                  isCustomDdt
                    ? 'Overridden from the water calculator. Tap Match kitchen in the Answer card to return to room-temperature water.'
                    : 'Your kitchen air temperature. Using room-temperature water makes your dough match your kitchen automatically. If you use cold tap water, probe your real dough temp on Step 3.'
                }
              >
                <Stepper
                  value={displayTemp}
                  display={`${displayTemp}°${tempUnit}`}
                  onChange={setTempFromDisplay}
                  step={isF ? 1 : 0.5}
                  min={isF ? 60 : 15.5}
                  max={isF ? 85 : 29.5}
                  label={isCustomDdt ? 'target dough temperature' : 'kitchen temperature'}
                />
              </Row>
              <Slider
                min={isF ? 60 : 15.5}
                max={isF ? 85 : 29.5}
                step={isF ? 1 : 0.5}
                value={displayTemp}
                onValueChange={setTempFromDisplay}
                aria-label={isCustomDdt ? 'Target dough temperature' : 'Kitchen temperature'}
                className="mt-1"
              />
            </div>

            <div className="py-4 space-y-3.5">
              <SegmentedControl<PlanBy>
                ariaLabel="Plan by time or starter percentage"
                options={[
                  { value: 'time', label: 'Set the time' },
                  { value: 'starter', label: 'Set the starter %' },
                ]}
                value={planBy}
                onChange={setPlanBy}
              />
              {planBy === 'time' ? (
                <Row
                  label="Bulk time"
                  tip="Aim for 8-12 hours so enzymes have time to develop flavor and extensibility. Ferment solves the starter % that fits your kitchen temp."
                >
                  <Stepper
                    value={planHours}
                    display={`${planHours}h`}
                    onChange={setPlanHours}
                    step={0.5}
                    min={2}
                    max={24}
                    label="bulk hours"
                  />
                </Row>
              ) : (
                <div className="space-y-3">
                  <Row label="Starter" tip="Starter weight as a % of the flour you add.">
                    <Stepper
                      value={starterPct}
                      display={`${starterPct}%`}
                      onChange={setStarterPct}
                      step={1}
                      min={1}
                      max={30}
                      label="starter"
                    />
                  </Row>
                  <SegmentedControl<number>
                    ariaLabel="Starter percentage presets"
                    size="sm"
                    options={[5, 10, 15, 20].map((p) => ({ value: p, label: `${p}%` }))}
                    value={starterPct}
                    onChange={setStarterPct}
                  />
                </div>
              )}
            </div>

            <div className="pt-4 space-y-3">
              <Row
                label="Final proof"
                tip={
                  proofMode === 'fridge'
                    ? "Fridge: target rise comes from Tom Cucuzza's temperature table (and adapts to your logged crumb results)."
                    : 'Counter: uses the Bread Code target by flour protein. Proof about 2-3 hours on the counter.'
                }
              >
                <span />
              </Row>
              <SegmentedControl<ProofMode>
                ariaLabel="Final proof location"
                options={[
                  { value: 'fridge', label: 'Fridge' },
                  { value: 'counter', label: 'Counter' },
                ]}
                value={proofMode}
                onChange={setProofMode}
              />
              {proofMode === 'counter' && (
                <SegmentedControl<ProteinBandId>
                  ariaLabel="Flour protein range"
                  size="sm"
                  options={BREAD_CODE_PROTEIN_TARGETS.map((b) => ({ value: b.id, label: b.label }))}
                  value={proteinBand}
                  onChange={setProteinBand}
                />
              )}
            </div>
          </CardContent>
        </Card>

        {/* Live answer, water temp & scaled recipe (second on mobile, right column on desktop) */}
        <div className="lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-24 space-y-4">
          {/* Answer */}
          <Card className="border-[var(--border-strong)]">
            <CardContent className="p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-3 gap-4 items-start">
                <Stat
                  label="Starter"
                  primary={planBy === 'time'}
                  value={`${usedStarterPct}%`}
                  sub={planBy === 'time' ? 'to fit the time' : 'as set'}
                />
                <Stat
                  label={
                    <>
                      Bulk{' '}
                      <InfoTip label="About the time estimate">
                        From Tom Cucuzza's measured timetables (66-74°F, 5-20% starter)
                        {estimate.measured ? '.' : ', stretched beyond what he measured, so treat it as an estimate.'} End bulk on the mL
                        mark, not the clock.
                      </InfoTip>
                    </>
                  }
                  primary={planBy === 'starter'}
                  value={
                    <>
                      {formatHours(estimate.hours)}
                      {!estimate.measured && <span className="text-[15px] align-top">*</span>}
                    </>
                  }
                  sub={`done ~${clockAfter(estimate.hours)}`}
                />
                <Stat label="Stop at" value={`${target.rounded}`} sub={`mL, +${targetRise}%`} />
              </div>

              {riseCalibration && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] text-[13px]">
                  <span className="text-[var(--ink-secondary)]">
                    {useCalibratedRise
                      ? `Calibrated from your ${riseCalibration.basedOnDate} bake (+${riseCalibration.targetRise}% vs. +${guide.targetRise}% table)`
                      : `Using TSJ table (+${guide.targetRise}%) instead of your calibrated +${riseCalibration.targetRise}%`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUseCalibratedRise(!useCalibratedRise)}
                    className="font-semibold text-[var(--ink-primary)] underline-offset-4 hover:underline cursor-pointer shrink-0"
                  >
                    {useCalibratedRise ? 'Use table' : 'Use calibrated'}
                  </button>
                </div>
              )}

              {(offTable || fastBulkNote || lowStarterCarryoverNote || hotKitchenNote) && (
                <div className="space-y-2">
                  {offTable && (
                    <p className="text-[13px] font-semibold text-[var(--ink-primary)] bg-[var(--surface-subtle)] rounded-xl p-3">
                      {offTable}
                    </p>
                  )}
                  {fastBulkNote && (
                    <p className="text-[13px] text-[var(--ink-secondary)] bg-[var(--surface-subtle)] rounded-xl p-3">
                      {fastBulkNote}
                    </p>
                  )}
                  {lowStarterCarryoverNote && (
                    <p className="text-[13px] text-[var(--ink-secondary)] bg-[var(--surface-subtle)] rounded-xl p-3">
                      {lowStarterCarryoverNote}
                    </p>
                  )}
                  {hotKitchenNote && (
                    <p className="text-[13px] font-semibold text-[var(--ink-primary)] bg-[var(--surface-subtle)] rounded-xl p-3">
                      {hotKitchenNote}
                    </p>
                  )}
                </div>
              )}

              {extraResult && (
                <div className="pt-4 border-t border-[var(--border-hairline)]">
                  {extraResult(doughTempF)}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recipe */}
          <Card>
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                  Recipe{' '}
                  <InfoTip label="About the recipe">
                    Based on your house recipe at 20% starter: {Math.round(baseFlourG * (1 - wholeWheatPct / 100))} g bread flour,{' '}
                    {Math.round((baseFlourG * wholeWheatPct) / 100)} g whole wheat, {Math.round(baseFlourG * 0.2)} g starter, {baseWaterG} g
                    water. Other starter amounts keep the same total flour and water (starter's included), so the dough
                    stays the same size: less starter means more flour and water. Salt is {saltPct}% of the flour you add. Change the base in Fine-tune.
                  </InfoTip>
                </h2>
                <div className="text-[13px] text-[var(--ink-muted)] tabular-nums">
                  {recipe.trueHydrationPct.toFixed(1)}% hydration · {g(recipe.totalDoughG)} dough
                </div>
              </div>

              <div className="divide-y divide-[var(--border-hairline)]">
                {recipeRows.map(([name, grams]) => (
                  <div key={name} className="flex items-center justify-between py-2">
                    <span className="text-[15px] text-[var(--ink-secondary)]">{name}</span>
                    <span className="font-semibold tabular-nums text-[20px] text-[var(--ink-primary)]">
                      {name === 'Salt' ? `${grams.toFixed(1)} g` : g(grams)}
                    </span>
                  </div>
                ))}
              </div>

              {onStartBakeWithValues && (
                <Button type="button" size="lg" onClick={handleStartBake} className="w-full">
                  <Play className="w-4 h-4 fill-current" /> Start bake
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Fine-tuning: below recipe on mobile, tucked under inputs in left column on desktop */}
        <Card className="lg:col-span-6 lg:col-start-1 lg:row-start-2">
          <Collapsible open={showMore} onOpenChange={setShowMore}>
          <CollapsibleTrigger className="w-full px-5 py-4 flex items-center justify-between text-[15px] font-semibold text-[var(--ink-primary)] cursor-pointer touch-manipulation">
            <span>Fine-tune base recipe</span>
            <ChevronDown className="collapsible-chevron w-4 h-4 text-[var(--ink-muted)]" />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <CardContent className="px-5 pb-5 pt-0 divide-y divide-[var(--border-hairline)]">
              <div className="pb-3 text-[13px] text-[var(--ink-muted)]">Your house baseline at 20% starter</div>
              <Row label="Flour" tip="Bread flour plus whole wheat in the base recipe.">
                <Stepper value={baseFlourG} display={`${baseFlourG}g`} onChange={handleBaseFlour} step={50} min={100} max={4000} label="base flour" />
              </Row>
              <Row label="Water" tip="Water you add in the base recipe, not counting the starter's.">
                <Stepper value={baseWaterG} display={`${baseWaterG}g`} onChange={setBaseWaterG} step={5} min={0} max={4000} label="base water" />
              </Row>
              <Row label="Salt" tip="Percent of the flour you add (bread + whole wheat), not counting the starter's flour.">
                <Stepper value={saltPct} display={`${saltPct.toFixed(1)}%`} onChange={setSaltPct} step={0.1} min={0} max={4} label="salt" />
              </Row>
              <Row label="Starter hydration" tip="Water to flour in your starter. 70% means 100 g flour to 70 g water.">
                <Stepper
                  value={starterHydrationPct}
                  display={`${starterHydrationPct}%`}
                  onChange={setStarterHydrationPct}
                  step={5}
                  min={40}
                  max={150}
                  label="starter hydration"
                />
              </Row>
              <Row label="Whole wheat" tip="Share of the added flour. The rest is bread flour.">
                <Stepper value={wholeWheatPct} display={`${wholeWheatPct}%`} onChange={setWholeWheatPct} step={5} min={0} max={100} label="whole wheat" />
              </Row>
              <Row label="Starting volume" tip="Estimated as total flour × 1.5 mL. Use your measured volume if you have it.">
                <Stepper value={startingVolumeMl} display={`${startingVolumeMl}`} onChange={setStartingVolumeMl} step={25} min={100} max={6000} label="starting volume" />
              </Row>
              <div className="pt-3.5 space-y-3">
                <Row
                  label="Starter speed"
                  tip={
                    calibration.samples.length > 0
                      ? `From your last ${calibration.samples.length} logged bake${calibration.samples.length > 1 ? 's' : ''}. Below 1× means your starter is faster than Tom's.`
                      : 'No logged bakes with mix and bulk-end times yet, so this is 1×. Below 1× means faster.'
                  }
                >
                  {speedMode === 'manual' ? (
                    <Stepper
                      value={manualSpeed}
                      display={`${manualSpeed.toFixed(2)}×`}
                      onChange={setManualSpeed}
                      step={0.05}
                      min={0.3}
                      max={3}
                      label="starter speed"
                    />
                  ) : (
                    <span className="font-semibold tabular-nums text-[20px]">{speedFactor.toFixed(2)}×</span>
                  )}
                </Row>
                <SegmentedControl<SpeedMode>
                  ariaLabel="Starter speed source"
                  size="sm"
                  options={[
                    { value: 'auto', label: 'From log' },
                    { value: 'manual', label: 'Manual' },
                  ]}
                  value={speedMode}
                  onChange={setSpeedMode}
                />
              </div>
            </CardContent>
          </CollapsiblePanel>
          </Collapsible>
        </Card>
      </div>
    </div>
  );
}
