import { describe, expect, test } from 'bun:test';
import type { BakeSession } from '../types';
import {
  GRID_STARTER_PCT,
  GRID_TEMPS_F,
  TSJ_HOURS_100,
  TSJ_HOURS_75,
  bulkHoursFromSession,
  calibrateSpeedFactor,
  estimateBulkHours,
  formatHours,
  parseClockMinutes,
  suggestStarterPct,
} from './bulkTimeEstimator';

describe('Tom measured grid', () => {
  GRID_TEMPS_F.forEach((tempF, r) => {
    GRID_STARTER_PCT.forEach((pct, c) => {
      test(`${tempF}F ${pct}% hits the table exactly`, () => {
        const e75 = estimateBulkHours({ doughTempF: tempF, starterPct: pct, targetRisePct: 75 });
        const e100 = estimateBulkHours({ doughTempF: tempF, starterPct: pct, targetRisePct: 100 });
        expect(e75.hours).toBeCloseTo(TSJ_HOURS_75[r][c], 6);
        expect(e100.hours).toBeCloseTo(TSJ_HOURS_100[r][c], 6);
        expect(e75.measured).toBe(true);
      });
    });
  });

  test('between grid points the value sits between its neighbours', () => {
    const e = estimateBulkHours({ doughTempF: 71, starterPct: 12, targetRisePct: 75 });
    expect(e.hours).toBeLessThan(15.0); // 70F 10%
    expect(e.hours).toBeGreaterThan(12.5); // 72F 15%
  });

  test('more starter or warmer dough is always faster', () => {
    for (let t = 60; t <= 84; t += 2) {
      let prev = Infinity;
      for (const s of [1, 2, 5, 8, 10, 15, 20, 25, 30]) {
        const h = estimateBulkHours({ doughTempF: t, starterPct: s, targetRisePct: 75 }).hours;
        expect(h).toBeLessThan(prev);
        prev = h;
      }
    }
    for (const s of [3, 10, 25]) {
      let prev = Infinity;
      for (let t = 60; t <= 84; t++) {
        const h = estimateBulkHours({ doughTempF: t, starterPct: s, targetRisePct: 50 }).hours;
        expect(h).toBeLessThan(prev);
        prev = h;
      }
    }
  });

  test('no jump at the edge of the measured grid', () => {
    const inside = estimateBulkHours({ doughTempF: 74, starterPct: 20, targetRisePct: 75 }).hours;
    const outside = estimateBulkHours({ doughTempF: 74.01, starterPct: 20.01, targetRisePct: 75 }).hours;
    expect(Math.abs(inside - outside)).toBeLessThan(0.02);
  });

  test('outside the grid is flagged as an estimate', () => {
    const e = estimateBulkHours({ doughTempF: 80, starterPct: 25, targetRisePct: 30 });
    expect(e.measured).toBe(false);
    expect(e.notes.length).toBe(3);
  });
});

describe('cross-check against TSJ 2024 temping guide (20% starter)', () => {
  // Guide: 80F → 5.5 h to 30%; 75F → 7 h to 50%; 70F → 12 h to 75%; 65F → 16+ h to 100%.
  const cases: [number, number, number, number][] = [
    [80, 30, 5.5, 1.0],
    [75, 50, 7, 1.5],
    [70, 75, 12, 1.0],
    [65, 100, 16, 1.5],
  ];
  for (const [t, rise, guide, tol] of cases) {
    test(`${t}F to +${rise}% is within ${tol} h of ${guide} h`, () => {
      const h = estimateBulkHours({ doughTempF: t, starterPct: 20, targetRisePct: rise }).hours;
      expect(Math.abs(h - guide)).toBeLessThanOrEqual(tol);
    });
  }
});

describe('speed factor', () => {
  test('scales all outputs', () => {
    const base = estimateBulkHours({ doughTempF: 70, starterPct: 20, targetRisePct: 75 });
    const fast = estimateBulkHours({ doughTempF: 70, starterPct: 20, targetRisePct: 75, speedFactor: 0.8 });
    expect(fast.hours).toBeCloseTo(base.hours * 0.8, 6);
    expect(fast.hoursTo100).toBeCloseTo(base.hoursTo100 * 0.8, 6);
  });
});

describe('suggestStarterPct', () => {
  test('round trips with the estimator', () => {
    const r = suggestStarterPct({ doughTempF: 70, availableHours: 13, targetRisePct: 75 });
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') {
      expect(r.starterPct).toBeCloseTo(15, 0);
      expect(Math.abs(r.estimate.hours - 13)).toBeLessThan(0.3);
    }
  });

  test('cold dough with little time says too cold', () => {
    const r = suggestStarterPct({ doughTempF: 62, availableHours: 3, targetRisePct: 100 });
    expect(r.kind).toBe('too-cold');
  });

  test('warm dough with lots of time says too warm', () => {
    const r = suggestStarterPct({ doughTempF: 82, availableHours: 30, targetRisePct: 30 });
    expect(r.kind).toBe('too-warm');
  });
});

describe('clock parsing', () => {
  test('formats', () => {
    expect(parseClockMinutes('08:00')).toBe(480);
    expect(parseClockMinutes('5:30 PM')).toBe(17 * 60 + 30);
    expect(parseClockMinutes('12:15 am')).toBe(15);
    expect(parseClockMinutes('12:00 PM')).toBe(720);
    expect(parseClockMinutes('nonsense')).toBeNull();
  });
  test('wraps midnight', () => {
    expect(bulkHoursFromSession({ mixTime: '21:00', bulkEndTime: '07:30 AM' })).toBeCloseTo(10.5, 6);
  });
});

function bake(partial: Partial<BakeSession>): BakeSession {
  return {
    id: Math.random().toString(36),
    date: '2026-11-01',
    title: 't',
    flour1Name: '',
    flour1Weight: 500,
    flour2Name: '',
    flour2Weight: 0,
    flour3Name: '',
    flour3Weight: 0,
    totalFlourWeight: 500,
    starterWeight: 100,
    starterHydration: 100,
    waterWeight: 375,
    saltWeight: 10,
    calculatedHydration: 77,
    initialDoughTemp: 70,
    endingDoughTemp: 70,
    tempUnit: 'F',
    startingVolumeMl: 750,
    targetRisePercent: 75,
    targetVolumeMl: 1313,
    actualEndingVolumeMl: 1312.5,
    mixTime: '08:00',
    handlingRounds: [],
    status: 'completed',
    ...partial,
  };
}

describe('calibrateSpeedFactor', () => {
  test('no usable bakes → 1', () => {
    expect(calibrateSpeedFactor([]).factor).toBe(1);
    expect(calibrateSpeedFactor([bake({ id: 'bake-sample-1', bulkEndTime: '17:00' })]).factor).toBe(1);
  });

  test('a starter that runs 20% faster than Tom reads 0.8', () => {
    // 70F, 20%, 75% rise → Tom 11.5 h; 0.8 × 11.5 = 9.2 h → 08:00 to 17:12
    const logs = [bake({ bulkEndTime: '17:12' }), bake({ bulkEndTime: '5:12 PM', date: '2026-11-02' })];
    const cal = calibrateSpeedFactor(logs);
    expect(cal.samples.length).toBe(2);
    expect(cal.factor).toBeCloseTo(0.8, 2);
  });

  test('median ignores one odd bake', () => {
    const logs = [
      bake({ bulkEndTime: '17:12', date: '2026-11-01' }),
      bake({ bulkEndTime: '17:12', date: '2026-11-02' }),
      bake({ bulkEndTime: '23:30', date: '2026-11-03' }),
    ];
    expect(calibrateSpeedFactor(logs).factor).toBeCloseTo(0.8, 2);
  });

  test('ignores equal-time wrap, zero ending volume, negative starter, and negative temp', () => {
    const logs = [
      bake({ bulkEndTime: '08:00', date: '2026-11-01' }), // equal to mixTime -> null
      bake({ bulkEndTime: '17:00', actualEndingVolumeMl: 0, date: '2026-11-02' }),
      bake({ bulkEndTime: '17:00', starterWeight: -50, date: '2026-11-03' }),
      bake({ bulkEndTime: '17:00', endingDoughTemp: -10, initialDoughTemp: -10, date: '2026-11-04' }),
    ];
    expect(bulkHoursFromSession({ mixTime: '08:00', bulkEndTime: '08:00' })).toBeNull();
    expect(calibrateSpeedFactor(logs).samples.length).toBe(0);
    expect(calibrateSpeedFactor(logs).factor).toBe(1);
  });
});

describe('edge cases and formatting', () => {
  test('NaN inputs return measured: false and non-ok starter suggestion', () => {
    const est = estimateBulkHours({ doughTempF: NaN, starterPct: 20, targetRisePct: 75 });
    expect(est.measured).toBe(false);
    expect(Number.isNaN(est.hours)).toBe(true);

    const sug = suggestStarterPct({ doughTempF: 70, availableHours: NaN, targetRisePct: 75 });
    expect(sug.kind).not.toBe('ok');
  });

  test('hoursTo100 is never less than hoursTo75 at ultra-low starter %', () => {
    const est = estimateBulkHours({ doughTempF: 72, starterPct: 0.5, targetRisePct: 85 });
    expect(est.hoursTo100).toBeGreaterThanOrEqual(est.hoursTo75);
    expect(est.hours).toBeGreaterThanOrEqual(est.hoursTo75);
    expect(est.hours).toBeLessThanOrEqual(est.hoursTo100);
  });

  test('parseClockMinutes handles spaced periods and rejects invalid seconds', () => {
    expect(parseClockMinutes('5:12 p. m.')).toBe(17 * 60 + 12);
    expect(parseClockMinutes('08:00:65')).toBeNull();
  });

  test('formatHours formats hours and 15m increments', () => {
    expect(formatHours(0.5)).toBe('30m');
    expect(formatHours(12)).toBe('12h');
    expect(formatHours(12.26)).toBe('12h 15m');
  });
});
