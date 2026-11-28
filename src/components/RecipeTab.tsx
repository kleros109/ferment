import { useState, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { calculateTrueHydration, calculateStartingVolumeFromFlour } from '../utils/fermentCalculations';
import { VESSEL_RECOMMENDATIONS } from '../data/sourdoughData';
import { BASE_RECIPE } from '../utils/recipe';
import { usePersistentState } from '../lib/usePersistentState';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { SegmentedControl } from './ui/segmented-control';

interface RecipeTabProps {
  onLoadRecipeIntoCalculator: (flourGrams: number, startingVolumeMl: number, initialMode?: 'two-factor' | 'ddt') => void;
}

export function RecipeTab({ onLoadRecipeIntoCalculator }: RecipeTabProps) {
  const [loafCount, setLoafCount] = useState<number>(1);
  const [wholeWheatPct] = usePersistentState<number>('ferment_whole_wheat_pct', BASE_RECIPE.wholeWheatPct);
  const [starterHydrationPct] = usePersistentState<number>(
    'ferment_starter_hydration_pct',
    BASE_RECIPE.starterHydrationPct
  );
  const [saltPct] = usePersistentState<number>('ferment_salt_pct', BASE_RECIPE.saltPct);
  const [baseWaterG] = usePersistentState<number>('ferment_base_water_g', BASE_RECIPE.baseWaterG);
  const [baseFlourG] = usePersistentState<number>('ferment_base_flour_g', BASE_RECIPE.baseFlourG);

  const flour2Pct = wholeWheatPct;
  const flour1Pct = Math.max(0, 100 - flour2Pct);
  const waterPct = baseFlourG > 0 ? Math.round((baseWaterG / baseFlourG) * 100) : 75;
  const starterPct = BASE_RECIPE.baseStarterPct;

  const totalFlourGrams = baseFlourG * loafCount;

  const flour1Grams = Math.round((totalFlourGrams * flour1Pct) / 100);
  const flour2Grams = Math.round((totalFlourGrams * flour2Pct) / 100);
  const waterGrams = Math.round(baseWaterG * loafCount);
  const starterGrams = Math.round((totalFlourGrams * starterPct) / 100);
  const saltGrams = Math.round(((totalFlourGrams * saltPct) / 100) * 10) / 10;
  const totalDoughGrams = Math.round(totalFlourGrams + waterGrams + starterGrams + saltGrams);

  const startingVolumeMl = calculateStartingVolumeFromFlour(totalFlourGrams);

  const hydration = useMemo(() => {
    return calculateTrueHydration(totalFlourGrams, waterGrams, starterGrams, starterHydrationPct);
  }, [totalFlourGrams, waterGrams, starterGrams, starterHydrationPct]);

  const vesselRec = useMemo(() => {
    return (
      VESSEL_RECOMMENDATIONS.find((v) => v.loaves === loafCount) || {
        loaves: loafCount,
        flourWeightGrams: totalFlourGrams,
        startingVolumeMl,
        warmVesselSize: `${((startingVolumeMl * 1.6) / 1000).toFixed(1)} L`,
        coolVesselSize: `${((startingVolumeMl * 2.2) / 1000).toFixed(1)} L`,
      }
    );
  }, [loafCount, totalFlourGrams, startingVolumeMl]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
            Country loaf formula and vessel sizing
          </h1>
          <p className="text-[15px] text-[var(--ink-muted)] mt-1">
            Baseline 90/10 country sourdough scaled for your batch size.
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[320px]">
          <SegmentedControl<number>
            ariaLabel="Number of loaves"
            options={[1, 2, 3, 4].map((count) => ({
              value: count,
              label: `${count} ${count === 1 ? 'loaf' : 'loaves'}`,
            }))}
            value={loafCount}
            onChange={setLoafCount}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Formula table */}
        <Card className="lg:col-span-7">
          <CardContent className="p-5 sm:p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                Baker's percentages and weights
              </h2>
              <span className="text-[13px] font-semibold text-[var(--ink-muted)] tabular-nums">
                Total {totalDoughGrams} g
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[15px] tabular-nums">
                <thead className="border-b border-[var(--border-hairline)] text-[13px] font-semibold text-[var(--ink-muted)]">
                  <tr>
                    <th className="py-2.5 pr-3">Ingredient</th>
                    <th className="py-2.5 px-3">Baker's %</th>
                    <th className="py-2.5 pl-3 text-right">Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  <tr>
                    <td className="py-3 pr-3 font-medium text-[var(--ink-primary)]">Bread flour</td>
                    <td className="py-3 px-3 text-[var(--ink-muted)]">{flour1Pct}%</td>
                    <td className="py-3 pl-3 text-right font-semibold text-[var(--ink-primary)]">{flour1Grams} g</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-medium text-[var(--ink-primary)]">Whole wheat</td>
                    <td className="py-3 px-3 text-[var(--ink-muted)]">{flour2Pct}%</td>
                    <td className="py-3 pl-3 text-right font-semibold text-[var(--ink-primary)]">{flour2Grams} g</td>
                  </tr>
                  <tr className="bg-[var(--surface-subtle)]/70">
                    <td className="py-3 px-2 font-semibold text-[var(--ink-primary)]">Total flour</td>
                    <td className="py-3 px-3 font-semibold text-[var(--ink-primary)]">100%</td>
                    <td className="py-3 px-2 text-right font-semibold text-[var(--ink-primary)]">{totalFlourGrams} g</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-medium text-[var(--ink-primary)]">
                      <div className="flex flex-wrap items-center gap-3">
                        <span>Water</span>
                        <button
                          type="button"
                          onClick={() => onLoadRecipeIntoCalculator(totalFlourGrams, startingVolumeMl, 'ddt')}
                          className="text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] underline-offset-4 hover:underline cursor-pointer transition-colors duration-150"
                        >
                          Calculate water temp ›
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[var(--ink-muted)]">{waterPct}%</td>
                    <td className="py-3 pl-3 text-right font-semibold text-[var(--ink-primary)]">{waterGrams} g</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-medium text-[var(--ink-primary)]">Starter ({starterHydrationPct}% hydration)</td>
                    <td className="py-3 px-3 text-[var(--ink-muted)]">{starterPct}%</td>
                    <td className="py-3 pl-3 text-right font-semibold text-[var(--ink-primary)]">{starterGrams} g</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-medium text-[var(--ink-primary)]">Salt</td>
                    <td className="py-3 px-3 text-[var(--ink-muted)]">{saltPct.toFixed(1)}%</td>
                    <td className="py-3 pl-3 text-right font-semibold text-[var(--ink-primary)]">{saltGrams.toFixed(1)} g</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Estimated starting volume</div>
                <div className="text-[13px] text-[var(--ink-muted)] tabular-nums">
                  {totalFlourGrams} g flour × 1.5 = {startingVolumeMl} mL
                </div>
              </div>
              <Button
                type="button"
                size="lg"
                onClick={() => onLoadRecipeIntoCalculator(totalFlourGrams, startingVolumeMl)}
                className="w-full sm:w-auto"
              >
                Use in Plan
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right: Hydration & Vessel sizing */}
        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardContent className="p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                Hydration breakdown
              </h2>
              <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-3 rounded-xl bg-[var(--surface-subtle)] text-center tabular-nums">
                <div>
                  <div className="text-[13px] text-[var(--ink-muted)]">Baker's</div>
                  <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">
                    {hydration.bakersHydration}%
                  </div>
                </div>
                <div>
                  <div className="text-[13px] text-[var(--ink-muted)]">True (with starter)</div>
                  <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">
                    {hydration.trueHydration}%
                  </div>
                </div>
              </div>
              <p className="text-[13px] text-[var(--ink-muted)]">
                {starterHydrationPct}% hydration starter adds {hydration.starterWater} g water and {hydration.starterFlour} g flour (synced with Plan Fine-tune).
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                  Fermentation vessel sizing
                </h2>
                <p className="text-[13px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                  For {loafCount} {loafCount === 1 ? 'loaf' : 'loaves'} ({totalFlourGrams} g flour)
                </p>
              </div>

              <div className="divide-y divide-[var(--border-hairline)]">
                <div className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Warm ferment (75-80°F)</div>
                    <div className="text-[13px] text-[var(--ink-muted)]">Target rise 30%-50%</div>
                  </div>
                  <div className="text-[20px] font-display font-bold tabular-nums text-[var(--ink-primary)]">
                    {vesselRec.warmVesselSize}
                  </div>
                </div>

                <div className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Cool ferment (under 75°F)</div>
                    <div className="text-[13px] text-[var(--ink-muted)]">Target rise 75%-100%+</div>
                  </div>
                  <div className="text-[20px] font-display font-bold tabular-nums text-[var(--ink-primary)]">
                    {vesselRec.coolVesselSize}
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-[var(--ink-muted)]">
                100 g water equals 100 mL. Calibrate straight-sided clear containers with a scale and marker.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
