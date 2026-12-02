import { describe, expect, test } from 'bun:test';
import { BASE_RECIPE, buildRecipe } from './recipe';

describe('buildRecipe', () => {
  test('20% starter reproduces the house baseline exactly', () => {
    const r = buildRecipe({ ...BASE_RECIPE, starterPct: 20 });
    expect(r.breadFlourG).toBeCloseTo(450, 6);
    expect(r.wholeWheatG).toBeCloseTo(50, 6);
    expect(r.starterG).toBeCloseTo(100, 6);
    expect(r.waterG).toBeCloseTo(375, 6);
    // 2% of added flour: 0.02 × 500
    expect(r.saltG).toBeCloseTo(10, 6);
    expect(r.totalDoughG).toBeCloseTo(985, 6);
  });

  test('5% starter keeps the dough at 985 g: hand-checked numbers', () => {
    const r = buildRecipe({ ...BASE_RECIPE, starterPct: 5 });
    // total flour = 500 + 100/1.7 = 558.82; added = 558.82 / (1 + 0.05/1.7) = 542.86
    expect(r.addedFlourG).toBeCloseTo(542.86, 1);
    expect(r.starterG).toBeCloseTo(27.14, 1);
    expect(r.waterG).toBeCloseTo(405.0, 1);
    // 2% of added flour: 0.02 × 542.86
    expect(r.saltG).toBeCloseTo(10.86, 2);
    expect(r.totalDoughG).toBeCloseTo(975 + r.saltG, 6);
  });

  test('total flour, total water and starter % hold at any starter %', () => {
    const base = buildRecipe({ ...BASE_RECIPE, starterPct: 20 });
    for (const pct of [1, 5, 10, 15, 25, 30]) {
      const r = buildRecipe({ ...BASE_RECIPE, starterPct: pct });
      expect(r.addedFlourG + r.starterFlourG).toBeCloseTo(base.addedFlourG + base.starterFlourG, 6);
      expect(r.waterG + r.starterWaterG).toBeCloseTo(base.waterG + base.starterWaterG, 6);
      expect(r.trueHydrationPct).toBeCloseTo(base.trueHydrationPct, 6);
      expect(r.saltG / r.addedFlourG).toBeCloseTo(0.02, 6);
      expect(r.starterG / r.addedFlourG).toBeCloseTo(pct / 100, 6);
    }
    expect(base.trueHydrationPct).toBeCloseTo(74.5, 1);
  });

  test('custom starterHydrationPct, wholeWheatPct, and base weights preserve flour and water', () => {
    const inputBase = {
      baseFlourG: 600,
      baseStarterPct: 15,
      baseWaterG: 420,
      saltPct: 2.2,
      starterHydrationPct: 100,
      wholeWheatPct: 25,
    };
    const atBase = buildRecipe({ ...inputBase, starterPct: 15 });
    const atLow = buildRecipe({ ...inputBase, starterPct: 5 });

    expect(atLow.addedFlourG + atLow.starterFlourG).toBeCloseTo(atBase.addedFlourG + atBase.starterFlourG, 6);
    expect(atLow.waterG + atLow.starterWaterG).toBeCloseTo(atBase.waterG + atBase.starterWaterG, 6);
    expect(atLow.trueHydrationPct).toBeCloseTo(atBase.trueHydrationPct, 6);
    expect(atLow.wholeWheatG / atLow.addedFlourG).toBeCloseTo(0.25, 6);
    expect(atLow.saltG / atLow.addedFlourG).toBeCloseTo(0.022, 6);
  });

  test('clamps added water to 0 when starterWater exceeds totalWater', () => {
    const clamped = buildRecipe({
      ...BASE_RECIPE,
      baseWaterG: 0,
      starterHydrationPct: 150,
      starterPct: 30,
    });
    expect(clamped.waterG).toBe(0);
    expect(clamped.totalDoughG).toBeCloseTo(
      clamped.addedFlourG + clamped.starterG + clamped.saltG,
      6
    );
  });
});
