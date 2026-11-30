import { describe, expect, it } from 'bun:test';
import {
  calculateDomeVolume,
  calibrateTargetRiseForTemp,
  estimateStartingVolumeFromDough,
  getActualRisePercent,
  getCalibratedTargetRise,
  getCalibrationDelta,
  getTotalBulkMinutes,
  isUserCalibratableFridgeBake,
  resolveTargetRiseForDoughTemp,
} from './fermentCalculations';
import type { BakeSession } from '../types';

function makeSession(overrides: Partial<BakeSession> = {}): BakeSession {
  return {
    id: 'bake-1',
    date: '2026-11-20',
    title: 'Country loaf',
    flour1Name: 'Bread flour',
    flour1Weight: 450,
    flour2Name: 'Whole wheat',
    flour2Weight: 50,
    flour3Name: '',
    flour3Weight: 0,
    totalFlourWeight: 500,
    starterWeight: 100,
    starterHydration: 70,
    waterWeight: 375,
    saltWeight: 10,
    calculatedHydration: 75,
    initialDoughTemp: 70,
    endingDoughTemp: 70,
    tempUnit: 'F',
    startingVolumeMl: 750,
    targetRisePercent: 75,
    targetVolumeMl: 1300,
    mixTime: '08:00',
    handlingRounds: [],
    status: 'completed',
    crumbOutcome: 'underproofed',
    proofMode: 'fridge',
    ...overrides,
  };
}

describe('TSJ 5-stage crumb calibration', () => {
  it('maps all five outcomes to proportional target rise deltas', () => {
    expect(getCalibrationDelta('severely_underproofed')).toBe(15);
    expect(getCalibrationDelta('underproofed')).toBe(10);
    expect(getCalibrationDelta('perfect')).toBe(0);
    expect(getCalibrationDelta('overproofed')).toBe(-10);
    expect(getCalibrationDelta('severely_overproofed')).toBe(-15);
    expect(getCalibrationDelta(undefined)).toBe(0);
  });

  it('clamps calibrated target rise between 20% and 130%', () => {
    expect(getCalibratedTargetRise(25, 'severely_overproofed')).toBe(20);
    expect(getCalibratedTargetRise(125, 'severely_underproofed')).toBe(130);
    expect(getCalibratedTargetRise(75, 'underproofed')).toBe(85);
    expect(getCalibratedTargetRise(50, 'overproofed')).toBe(40);
  });
});

describe('calibrateTargetRiseForTemp', () => {
  it('ignores the built-in sample log and counter-proof logs', () => {
    const sample = makeSession({ id: 'bake-sample-1', endingDoughTemp: 70, crumbOutcome: 'underproofed' });
    const counter = makeSession({ id: 'bake-counter', endingDoughTemp: 70, proofMode: 'counter', crumbOutcome: 'underproofed' });
    expect(calibrateTargetRiseForTemp([sample, counter], 70)).toBeNull();
  });

  it('uses the most recent completed fridge bake within 1F', () => {
    const older = makeSession({ id: 'b1', date: '2026-11-10', endingDoughTemp: 70, targetRisePercent: 75, crumbOutcome: 'underproofed' });
    const newer = makeSession({ id: 'b2', date: '2026-11-18', endingDoughTemp: 71, targetRisePercent: 85, crumbOutcome: 'perfect' });
    const result = calibrateTargetRiseForTemp([older, newer], 70);
    expect(result).not.toBeNull();
    expect(result?.targetRise).toBe(85);
    expect(result?.deltaFromTable).toBe(10);
    expect(result?.basedOnDate).toBe('2026-11-18');
  });

  it('returns null when no completed bake is near the planned temperature', () => {
    const warm = makeSession({ id: 'b3', endingDoughTemp: 78, targetRisePercent: 40, crumbOutcome: 'overproofed' });
    expect(calibrateTargetRiseForTemp([warm], 70)).toBeNull();
  });
});

describe('calculateDomeVolume', () => {
  it('averages wall low point and dome crown apex', () => {
    expect(calculateDomeVolume(1150, 1350)).toBe(1250);
    expect(calculateDomeVolume(1200, 1200)).toBe(1200);
  });
});

describe('log outcome helpers', () => {
  it('computes actual rise percent from starting and ending volumes', () => {
    expect(getActualRisePercent(makeSession({ startingVolumeMl: 750, actualEndingVolumeMl: 1050 }))).toBe(40);
    expect(getActualRisePercent(makeSession({ actualEndingVolumeMl: undefined }))).toBeNull();
  });

  it('computes total bulk minutes from mix and cutoff clock times', () => {
    expect(getTotalBulkMinutes(makeSession({ mixTime: '08:19', bulkEndTime: '17:22' }))).toBe(543);
    expect(getTotalBulkMinutes(makeSession({ mixTime: '08:19 AM', bulkEndTime: '05:22 PM' }))).toBe(543);
    expect(getTotalBulkMinutes(makeSession({ mixTime: '22:00', bulkEndTime: '01:30' }))).toBe(210);
    expect(getTotalBulkMinutes(makeSession({ bulkEndTime: undefined }))).toBeNull();
  });
});

describe('resolveTargetRiseForDoughTemp', () => {
  it('preserves active calibration offset when nudging temp without a log at the new temp', () => {
    // At 70F table is 75%; with +10% offset at 68F (table 85%), stays 95%
    const res = resolveTargetRiseForDoughTemp([], 68, 10);
    expect(res.targetRise).toBe(95);
    expect(res.offsetFromTable).toBe(10);
    expect(res.calibrated).toBe(true);
  });

  it('prefers a matching logged fridge calibration over fallback offset', () => {
    const logged = makeSession({
      id: 'b-72',
      date: '2026-11-22',
      endingDoughTemp: 72,
      targetRisePercent: 65,
      crumbOutcome: 'overproofed',
    });
    const res = resolveTargetRiseForDoughTemp([logged], 72, 10);
    expect(res.targetRise).toBe(55);
    expect(res.offsetFromTable).toBe(-10);
    expect(res.calibrated).toBe(true);
  });

  it('ignores sample and counter logs in isUserCalibratableFridgeBake', () => {
    expect(isUserCalibratableFridgeBake(makeSession({ id: 'bake-sample-1' }))).toBe(false);
    expect(isUserCalibratableFridgeBake(makeSession({ proofMode: 'counter' }))).toBe(false);
    expect(isUserCalibratableFridgeBake(makeSession({ status: 'in_progress' }))).toBe(false);
    expect(isUserCalibratableFridgeBake(makeSession())).toBe(true);
  });
});

describe('estimateStartingVolumeFromDough', () => {
  it('keeps starting volume stable across starter percentages for fixed-weight dough', () => {
    // 20% starter house baseline = 985 g; 5% starter = 987 g -> both ~750 mL
    expect(estimateStartingVolumeFromDough(985)).toBe(750);
    expect(estimateStartingVolumeFromDough(987)).toBe(750);
    expect(estimateStartingVolumeFromDough(1970)).toBe(1500);
  });
});
