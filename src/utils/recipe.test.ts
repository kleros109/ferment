import { describe, expect, test } from 'bun:test';
import { BASE_RECIPE, buildRecipe } from './recipe';

describe('buildRecipe', () => {
  test('dough size stays constant as starter % changes', () => {
    const a = buildRecipe({ ...BASE_RECIPE, starterPct: 20 });
    const b = buildRecipe({ ...BASE_RECIPE, starterPct: 5 });
    expect(a.totalDoughG).toBeCloseTo(885, 6);
    expect(b.totalDoughG).toBeCloseTo(885, 6);
    expect(b.addedFlourG).toBeGreaterThan(a.addedFlourG);
    expect(b.waterG).toBeGreaterThan(a.waterG);
  });

  test('70% starter at 20%: hand-checked numbers', () => {
    const r = buildRecipe({ ...BASE_RECIPE, starterPct: 20 });
    // added flour = 500 / (1 + 0.2/1.7) = 447.37
    expect(r.addedFlourG).toBeCloseTo(447.37, 1);
    expect(r.starterG).toBeCloseTo(89.47, 1);
    expect(r.starterFlourG + r.addedFlourG).toBeCloseTo(500, 6);
    expect(r.waterG).toBeCloseTo(375 - 36.84, 1);
    expect(r.wholeWheatG).toBeCloseTo(44.74, 1);
    expect(r.saltG).toBe(10);
  });

  test('true hydration holds for any starter hydration', () => {
    for (const sh of [50, 70, 100, 125]) {
      const r = buildRecipe({ ...BASE_RECIPE, starterPct: 15, starterHydrationPct: sh });
      const flour = r.addedFlourG + r.starterFlourG;
      const water = r.waterG + r.starterWaterG;
      expect(flour).toBeCloseTo(500, 6);
      expect((water / flour) * 100).toBeCloseTo(75, 6);
      expect(r.starterG / r.addedFlourG).toBeCloseTo(0.15, 6);
    }
  });
});
