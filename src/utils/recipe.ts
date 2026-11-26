/**
 * Plan recipe, anchored to the house baseline at 20% starter:
 * 450 g bread flour, 50 g whole wheat, 100 g starter (70% hydration),
 * 375 g water. That fixes the dough's total flour (starter's included) and
 * total water, so the dough is the same size at any starter %. Less starter
 * means more added flour and water. Salt is 2% of the flour you add
 * (bread + whole wheat), so 10 g at the baseline and a little more when
 * less starter means more added flour.
 *
 * Starter % is starter weight / added flour (baker's %), the convention of
 * Tom Cucuzza's timetables, so it feeds the bulk-time estimator directly.
 */
export interface RecipeInput {
  baseFlourG: number; // added flour in the baseline (bread + whole wheat)
  baseStarterPct: number; // starter % of the baseline
  baseWaterG: number; // added water in the baseline
  saltPct: number; // of the flour you add (bread + whole wheat), not the starter's
  starterPct: number; // starter / added flour, for this bake
  starterHydrationPct: number; // water / flour inside the starter
  wholeWheatPct: number; // share of the added flour
}

export interface Recipe {
  breadFlourG: number;
  wholeWheatG: number;
  addedFlourG: number;
  waterG: number;
  starterG: number;
  saltG: number;
  totalDoughG: number;
  starterFlourG: number;
  starterWaterG: number;
  trueHydrationPct: number; // all water / all flour, starter included
}

export const BASE_RECIPE: Omit<RecipeInput, 'starterPct'> = {
  baseFlourG: 500,
  baseStarterPct: 20,
  baseWaterG: 375,
  saltPct: 2,
  starterHydrationPct: 70,
  wholeWheatPct: 10,
};

export function buildRecipe(r: RecipeInput): Recipe {
  const k = 1 + r.starterHydrationPct / 100; // starter grams per gram of its flour
  const waterShare = 1 - 1 / k; // water fraction of the starter
  const baseStarter = (r.baseStarterPct / 100) * r.baseFlourG;
  const totalFlour = r.baseFlourG + baseStarter / k;
  const totalWater = r.baseWaterG + baseStarter * waterShare;

  const p = r.starterPct / 100;
  const addedFlour = totalFlour / (1 + p / k);
  const starter = p * addedFlour;
  const starterFlour = starter / k;
  const starterWater = starter - starterFlour;
  const water = Math.max(0, totalWater - starterWater);
  const wholeWheat = (r.wholeWheatPct / 100) * addedFlour;
  const salt = (r.saltPct / 100) * addedFlour;
  return {
    breadFlourG: addedFlour - wholeWheat,
    wholeWheatG: wholeWheat,
    addedFlourG: addedFlour,
    waterG: water,
    starterG: starter,
    saltG: salt,
    totalDoughG: addedFlour + water + starter + salt,
    starterFlourG: starterFlour,
    starterWaterG: starterWater,
    trueHydrationPct: ((water + starterWater) / totalFlour) * 100,
  };
}
