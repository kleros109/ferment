import { useState, useMemo, useEffect, type ReactNode } from 'react';
import { Minus, Plus, Play, CheckCircle2, X, ChevronDown, ChevronUp } from 'lucide-react';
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
import { BASE_RECIPE, buildRecipe, type Recipe } from '../utils/recipe';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Slider } from './ui/slider';
import { InfoTip } from './ui/info-tip';

type SpeedMode = 'auto' | 'manual';
type PlanBy = 'time' | 'starter';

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
    recipe: Recipe;
    hydrationPct: number;
    starterHydrationPct: number;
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

const g = (n: number) => `${Math.round(n)} g`;

function Stat({ label, value, sub, big }: { label: ReactNode; value: ReactNode; sub?: ReactNode; big?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-stone-500 dark:text-stone-400">{label}</div>
      <div className={`font-mono font-black leading-tight text-stone-950 dark:text-white ${big ? 'text-3xl' : 'text-xl'}`}>{value}</div>
      {sub && <div className="text-xs text-stone-500 dark:text-stone-400">{sub}</div>}
    </div>
  );
}

export function CalculatorTab({
  tempUnit,
  initialDoughTempF,
  initialFlourGrams,
  initialStartingVolumeMl,
  logs = [],
  noticeMessage,
  onClearNotice,
  extraResult,
  onStartBakeWithValues,
}: CalculatorTabProps) {
  const [doughTempF, setDoughTempF] = useState<number>(initialDoughTempF ?? 75);
  const [baseFlourG, setBaseFlourG] = usePersistentState<number>('ferment_base_flour_g', BASE_RECIPE.baseFlourG);
  const [baseWaterG, setBaseWaterG] = usePersistentState<number>('ferment_base_water_g', BASE_RECIPE.baseWaterG);
  const [saltPct, setSaltPct] = usePersistentState<number>('ferment_salt_pct', BASE_RECIPE.saltPct);
  const [startingVolumeMl, setStartingVolumeMl] = useState<number>(
    initialStartingVolumeMl ?? calculateStartingVolumeFromFlour(baseFlourG)
  );

  useEffect(() => {
    if (initialDoughTempF !== undefined) setDoughTempF(initialDoughTempF);
  }, [initialDoughTempF]);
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
  const [starterHydrationPct, setStarterHydrationPct] = usePersistentState<number>(
    'ferment_starter_hydration_pct',
    BASE_RECIPE.starterHydrationPct
  );
  const [wholeWheatPct, setWholeWheatPct] = usePersistentState<number>('ferment_whole_wheat_pct', BASE_RECIPE.wholeWheatPct);
  const [showMore, setShowMore] = useState(false);

  const guide = useMemo(() => getGuideForTemperature(doughTempF), [doughTempF]);
  const calibration = useMemo(() => calibrateSpeedFactor(logs), [logs]);
  const speedFactor = speedMode === 'auto' ? calibration.factor : manualSpeed;

  const targetRise =
    proofMode === 'fridge'
      ? guide.targetRise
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
  const setTempFromDisplay = (v: number) => setDoughTempF(isF ? v : celsiusToFahrenheit(v));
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

  const recipeRows: [string, number][] = [
    ['Bread flour', recipe.breadFlourG],
    ['Whole wheat', recipe.wholeWheatG],
    ['Water', recipe.waterG],
    [`Starter (${starterHydrationPct}%)`, recipe.starterG],
    ['Salt', recipe.saltG],
  ];

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {noticeMessage && (
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-semibold">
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
            <Row label="Dough temp" tip="Measure the center of the dough with a probe after the last fold.">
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

          <div className="py-3 space-y-3">
            <Chips<PlanBy>
              options={[
                { value: 'time' as PlanBy, label: 'Set the time' },
                { value: 'starter' as PlanBy, label: 'Set the starter %' },
              ]}
              value={planBy}
              onChange={setPlanBy}
            />
            {planBy === 'time' ? (
              <Row label="Bulk time" tip="The hours you have for bulk. The app works out the starter % that fits.">
                <Stepper value={planHours} display={`${planHours}h`} onChange={setPlanHours} step={0.5} min={2} max={24} label="bulk hours" />
              </Row>
            ) : (
              <div className="space-y-2">
                <Row label="Starter" tip="Starter weight as a % of the flour you add.">
                  <Stepper value={starterPct} display={`${starterPct}%`} onChange={setStarterPct} step={1} min={1} max={30} label="starter" />
                </Row>
                <Chips<number>
                  options={[5, 10, 15, 20].map((p) => ({ value: p, label: `${p}%` }))}
                  value={starterPct}
                  onChange={setStarterPct}
                />
              </div>
            )}
          </div>

          <div className="pt-3 space-y-2">
            <Row
              label="Final proof"
              tip={
                proofMode === 'fridge'
                  ? 'Fridge: target rise comes from Tom Cucuzza’s temperature table.'
                  : 'Counter: uses the Bread Code target by flour protein. Proof about 2–3 hours.'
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
              <Chips<ProteinBandId>
                options={BREAD_CODE_PROTEIN_TARGETS.map((b) => ({ value: b.id, label: b.label }))}
                value={proteinBand}
                onChange={setProteinBand}
              />
            )}
          </div>
        </CardContent>
      </Card>

      {/* Answer */}
      <Card className="border-stone-900 dark:border-stone-100">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Stat
              label="Starter"
              big={planBy === 'time'}
              value={`${usedStarterPct}%`}
              sub={planBy === 'time' ? 'to fit the time' : 'as set'}
            />
            <Stat
              label={
                <>
                  Bulk{' '}
                  <InfoTip label="About the time estimate">
                    From Tom Cucuzza’s measured timetables (66–74°F, 5–20% starter)
                    {estimate.measured ? '.' : ', stretched beyond what he measured, so treat it as a guess.'} End bulk on the mL
                    mark, not the clock.
                  </InfoTip>
                </>
              }
              big={planBy === 'starter'}
              value={
                <>
                  {formatHours(estimate.hours)}
                  {!estimate.measured && <span className="text-sm align-top">*</span>}
                </>
              }
              sub={`done ~${clockAfter(estimate.hours)}`}
            />
            <Stat label="Stop at" value={`${target.rounded}`} sub={`mL, +${targetRise}%`} />
          </div>
          {offTable && <p className="text-xs font-semibold">{offTable}</p>}
          {extraResult?.(doughTempF)}
        </CardContent>
      </Card>

      {/* Recipe */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-3">
          <div className="flex items-baseline justify-between">
            <div className="text-sm font-bold">
              Recipe{' '}
              <InfoTip label="About the recipe">
                Based on your house recipe at 20% starter: {Math.round(baseFlourG * (1 - wholeWheatPct / 100))} g bread flour,{' '}
                {Math.round((baseFlourG * wholeWheatPct) / 100)} g whole wheat, {Math.round(baseFlourG * 0.2)} g starter, {baseWaterG} g
                water. Other starter amounts keep the same total flour and water (starter’s included), so the dough
                stays the same size: less starter means more flour and water. Salt is {saltPct}% of all the flour, starter’s included, so it stays {recipe.saltG.toFixed(1)} g. Change the base in Fine-tune.
              </InfoTip>
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400">
              {recipe.trueHydrationPct.toFixed(1)}% hydration · {g(recipe.totalDoughG)} dough
            </div>
          </div>
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {recipeRows.map(([name, grams]) => (
              <div key={name} className="flex items-center justify-between py-2">
                <span className="text-sm">{name}</span>
                <span className="font-mono text-lg font-bold">{name === 'Salt' ? `${grams.toFixed(1)} g` : g(grams)}</span>
              </div>
            ))}
          </div>
          {onStartBakeWithValues && (
            <Button
              size="lg"
              onClick={() =>
                onStartBakeWithValues({
                  doughTempF,
                  flourGrams: Math.round(recipe.addedFlourG),
                  startingVolumeMl,
                  targetRisePercent: targetRise,
                  targetVolumeMl: target.rounded,
                  starterPct: usedStarterPct,
                  proofMode,
                  recipe,
                  hydrationPct: Math.round(recipe.trueHydrationPct),
                  starterHydrationPct,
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
          className="w-full p-4 flex items-center justify-between text-sm font-semibold cursor-pointer touch-manipulation"
        >
          <span>Fine-tune</span>
          {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showMore && (
          <CardContent className="px-4 pb-4 pt-0 divide-y divide-stone-100 dark:divide-stone-800">
            <div className="pb-2 text-xs text-stone-500 dark:text-stone-400">Your base recipe, at 20% starter</div>
            <Row label="Flour" tip="Bread flour plus whole wheat in the base recipe.">
              <Stepper value={baseFlourG} display={`${baseFlourG}g`} onChange={handleBaseFlour} step={50} min={100} max={4000} label="base flour" />
            </Row>
            <Row label="Water" tip="Water you add in the base recipe, not counting the starter’s.">
              <Stepper value={baseWaterG} display={`${baseWaterG}g`} onChange={setBaseWaterG} step={5} min={0} max={4000} label="base water" />
            </Row>
            <Row label="Salt" tip="Percent of all the flour, the starter’s included.">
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
            <div className="pt-3 space-y-2">
              <Row
                label="Starter speed"
                tip={
                  calibration.samples.length > 0
                    ? `From your last ${calibration.samples.length} logged bake${calibration.samples.length > 1 ? 's' : ''}. Below 1× means your starter is faster than Tom’s.`
                    : 'No logged bakes with mix and bulk-end times yet, so this is 1×. Below 1× means faster.'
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
          </CardContent>
        )}
      </Card>
    </div>
  );
}
