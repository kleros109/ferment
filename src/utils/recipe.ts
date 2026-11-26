/**
 * Plan recipe: total flour (including the flour inside the starter), true
 * hydration and salt stay fixed, so the dough is the same size whatever the
 * starter %. Less starter means more added flour and water.
 *
 * Starter % is starter weight / added flour (baker's %), the convention of
 * Tom Cucuzza's timetables, so it feeds the bulk-time estimator directly.
 */
export interface RecipeInput {
  totalFlourG: number; // all flour, starter's included
  hydrationPct: number; // all water / all flour
  saltPct: number; // of total flour
  starterPct: number; // starter / added flour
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
}

export const BASE_RECIPE: Omit<RecipeInput, 'starterPct'> = {
  totalFlourG: 500,
  hydrationPct: 75,
  saltPct: 2,
  starterHydrationPct: 70,
  wholeWheatPct: 10,
};

export function buildRecipe(r: RecipeInput): Recipe {
  const p = r.starterPct / 100;
  const k = 1 + r.starterHydrationPct / 100; // starter grams per gram of its flour
  const addedFlour = r.totalFlourG / (1 + p / k);
  const starter = p * addedFlour;
  const starterFlour = starter / k;
  const starterWater = starter - starterFlour;
  const water = Math.max(0, (r.hydrationPct / 100) * r.totalFlourG - starterWater);
  const salt = (r.saltPct / 100) * r.totalFlourG;
  const wholeWheat = (r.wholeWheatPct / 100) * addedFlour;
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
  };
}
