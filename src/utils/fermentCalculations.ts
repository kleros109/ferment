import { DOUGH_TEMP_GUIDE } from '../data/sourdoughData';
import { BakeSession, CrumbOutcome, TempGuideEntry } from '../types';
import { parseClockTimeMinutes } from './time';

export const CALIBRATION_MIN_RISE = 20;
export const CALIBRATION_MAX_RISE = 130;
const SAMPLE_CALIBRATION_IDS = new Set(['bake-sample-1']);

export function getCalibrationDelta(outcome?: CrumbOutcome): number {
  switch (outcome) {
    case 'severely_underproofed':
      return 15;
    case 'underproofed':
      return 10;
    case 'overproofed':
      return -10;
    case 'severely_overproofed':
      return -15;
    case 'perfect':
    default:
      return 0;
  }
}

export function getCalibratedTargetRise(currentTarget: number, outcome?: CrumbOutcome): number {
  const next = currentTarget + getCalibrationDelta(outcome);
  return Math.min(CALIBRATION_MAX_RISE, Math.max(CALIBRATION_MIN_RISE, Math.round(next)));
}

export interface TargetRiseCalibration {
  targetRise: number;
  deltaFromTable: number;
  basedOnDate: string;
  basedOnTempF: number;
  outcome: CrumbOutcome;
}

export function isUserCalibratableFridgeBake(session: BakeSession): boolean {
  return (
    session.status === 'completed' &&
    !SAMPLE_CALIBRATION_IDS.has(session.id) &&
    session.proofMode !== 'counter' &&
    !!session.crumbOutcome &&
    typeof session.endingDoughTemp === 'number'
  );
}

/**
 * Closes the TSJ calibration loop for Plan: finds the most recent completed
 * fridge-proof bake within ±1°F of `doughTempF` (ignoring built-in sample data)
 * and returns its calibrated target rise for the next bake.
 */
export function calibrateTargetRiseForTemp(
  logs: BakeSession[],
  doughTempF: number
): TargetRiseCalibration | null {
  const roundedTargetTemp = Math.round(doughTempF);
  const candidates = logs
    .filter(
      (s) =>
        isUserCalibratableFridgeBake(s) &&
        Math.abs(Math.round(s.endingDoughTemp) - roundedTargetTemp) <= 1
    )
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      const distA = Math.abs(Math.round(a.endingDoughTemp) - roundedTargetTemp);
      const distB = Math.abs(Math.round(b.endingDoughTemp) - roundedTargetTemp);
      return distA - distB;
    });

  const latest = candidates[0];
  if (!latest || !latest.crumbOutcome) return null;

  const targetRise = getCalibratedTargetRise(latest.targetRisePercent, latest.crumbOutcome);
  const tableTarget = getGuideForTemperature(doughTempF).targetRise;
  return {
    targetRise,
    deltaFromTable: targetRise - tableTarget,
    basedOnDate: latest.date,
    basedOnTempF: Math.round(latest.endingDoughTemp),
    outcome: latest.crumbOutcome,
  };
}

/**
 * Resolves the fridge-proof target rise when dough temperature changes mid-bake.
 * Uses a logged fridge calibration near `doughTempF` if available; otherwise keeps
 * the active bake's `fallbackOffset` relative to the TSJ table so nudging temp
 * never silently erases the baker's calibration.
 */
export function resolveTargetRiseForDoughTemp(
  logs: BakeSession[],
  doughTempF: number,
  fallbackOffset = 0
): { targetRise: number; offsetFromTable: number; calibrated: boolean } {
  const tableRise = getGuideForTemperature(doughTempF).targetRise;
  const fromLogs = calibrateTargetRiseForTemp(logs, doughTempF);
  if (fromLogs) {
    return {
      targetRise: fromLogs.targetRise,
      offsetFromTable: fromLogs.deltaFromTable,
      calibrated: fromLogs.deltaFromTable !== 0,
    };
  }
  const adjusted = Math.min(
    CALIBRATION_MAX_RISE,
    Math.max(CALIBRATION_MIN_RISE, Math.round(tableRise + fallbackOffset))
  );
  return {
    targetRise: adjusted,
    offsetFromTable: adjusted - tableRise,
    calibrated: adjusted !== tableRise,
  };
}

/**
 * Estimates starting vessel volume (mL) from total dough mass (g) so fixed-weight
 * scaling across starter percentages stays invariant (~985 g dough -> 750 mL).
 */
export function estimateStartingVolumeFromDough(totalDoughGrams: number): number {
  if (totalDoughGrams <= 0) return 0;
  return Math.round((totalDoughGrams * 0.76) / 25) * 25;
}

export function fahrenheitToCelsius(f: number): number {
  return Math.round(((f - 32) * 5) / 9 * 10) / 10;
}

export function celsiusToFahrenheit(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}

/**
 * Looks up target percentage rise and planning window based on dough temperature.
 * Uses exact table entries from The Sourdough Journey.
 */
export function getGuideForTemperature(tempF: number): TempGuideEntry {
  const roundedF = Math.round(tempF);
  
  if (roundedF >= 80) {
    return DOUGH_TEMP_GUIDE[0]; // 80°F -> 30%
  }
  if (roundedF <= 65) {
    return DOUGH_TEMP_GUIDE[DOUGH_TEMP_GUIDE.length - 1]; // 65°F -> 100%
  }
  
  const match = DOUGH_TEMP_GUIDE.find((entry) => entry.tempF === roundedF);
  if (match) return match;
  
  // Fallback linear estimation between points
  const lower = DOUGH_TEMP_GUIDE.find((e) => e.tempF <= roundedF) || DOUGH_TEMP_GUIDE[0];
  return lower;
}

/**
 * Shorthand starting volume estimation:
 * Weight of dry flour (in grams) x 1.5 = Mixed dough volume (in milliliters)
 */
export function calculateStartingVolumeFromFlour(flourGrams: number): number {
  if (!flourGrams || flourGrams <= 0) return 0;
  return Math.round(flourGrams * 1.5);
}

/**
 * Calculates target volume given starting volume and target % rise.
 * Example: 750ml * 1.75 = 1,313ml.
 */
export function calculateTargetVolume(
  startingVolumeMl: number,
  targetRisePercent: number,
  roundToStep: number = 25
): { exact: number; rounded: number } {
  if (!startingVolumeMl || startingVolumeMl <= 0) {
    return { exact: 0, rounded: 0 };
  }
  const multiplier = 1 + targetRisePercent / 100;
  const exact = Math.round(startingVolumeMl * multiplier);
  const rounded = roundToStep > 0 ? Math.round(exact / roundToStep) * roundToStep : exact;
  return { exact, rounded };
}

/**
 * Sourdough Journey Dome Correction:
 * Low point: where dough touches container side wall.
 * High point: center crown of the dome.
 * Effective volume = (Low + High) / 2.
 */
export function calculateDomeVolume(lowPointMl: number, highPointMl: number): number {
  if (!lowPointMl && !highPointMl) return 0;
  if (!highPointMl) return lowPointMl;
  if (!lowPointMl) return highPointMl;
  return Math.round((lowPointMl + highPointMl) / 2);
}

/**
 * True hydration calculation considering standard 100% hydration sourdough starter
 * (50% water, 50% flour by weight).
 */
export function calculateTrueHydration(
  flourTotalGrams: number,
  waterGrams: number,
  starterGrams: number = 0,
  starterHydrationPercent: number = 100
): {
  bakersHydration: number;
  trueHydration: number;
  starterFlour: number;
  starterWater: number;
  totalFlour: number;
  totalWater: number;
} {
  const starterFlour = starterGrams / (1 + starterHydrationPercent / 100);
  const starterWater = starterGrams - starterFlour;

  const totalFlour = flourTotalGrams + starterFlour;
  const totalWater = waterGrams + starterWater;

  const bakersHydration = flourTotalGrams > 0 ? (waterGrams / flourTotalGrams) * 100 : 0;
  const trueHydration = totalFlour > 0 ? (totalWater / totalFlour) * 100 : 0;

  return {
    bakersHydration: Math.round(bakersHydration * 10) / 10,
    trueHydration: Math.round(trueHydration * 10) / 10,
    starterFlour: Math.round(starterFlour),
    starterWater: Math.round(starterWater),
    totalFlour: Math.round(totalFlour),
    totalWater: Math.round(totalWater),
  };
}

/**
 * Actual percent rise achieved at bulk cutoff, from starting and ending
 * volumes. Null when either volume is missing (older logs predate the field).
 */
export function getActualRisePercent(session: BakeSession): number | null {
  if (!session.actualEndingVolumeMl || !session.startingVolumeMl || session.startingVolumeMl <= 0) {
    return null;
  }
  return Math.round(((session.actualEndingVolumeMl - session.startingVolumeMl) / session.startingVolumeMl) * 100);
}

/**
 * Total bulk fermentation time in minutes, from mix time to bulk cutoff.
 * Both are wall-clock strings; a cutoff after midnight rolls forward a day.
 * Null when either time is missing or unparseable.
 */
export function getTotalBulkMinutes(session: BakeSession): number | null {
  if (!session.mixTime || !session.bulkEndTime) return null;
  const start = parseClockTimeMinutes(session.mixTime);
  const end = parseClockTimeMinutes(session.bulkEndTime);
  if (start === null || end === null) return null;
  const diff = end - start;
  return diff >= 0 ? diff : diff + 1440;
}

/**
 * Format minutes into "Xh Ym"
 */
export function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export interface DDTCalculationResult {
  waterTemp: number;
  waterTempF: number;
  waterTempC: number;
  factorsCount: number; // 3 or 4
  totalTempSum: number;
  subtotalKnown: number;
  frictionFactor: number;
  status: 'optimal' | 'cool' | 'ice_required' | 'warm' | 'hot_warning' | 'danger_hot';
  statusMessage: string;
}

/**
 * Desired Dough Temperature (DDT) Water Calculator
 * For hand-mixed sourdough dough, friction factor = 0.
 *
 * 3-Factor Formula:
 * Implied Water Temp = (3 × DDT) - (Air Temp + Flour Temp + Friction)
 *
 * 4-Factor Formula (with Sourdough Starter / Preferment):
 * Implied Water Temp = (4 × DDT) - (Air Temp + Flour Temp + Starter Temp + Friction)
 */
export function calculateDDTWaterTemp(params: {
  desiredDoughTemp: number;
  airTemp: number;
  flourTemp: number;
  starterTemp?: number;
  includeStarter?: boolean;
  frictionFactor?: number;
  unit?: 'F' | 'C';
}): DDTCalculationResult {
  const {
    desiredDoughTemp,
    airTemp,
    flourTemp,
    starterTemp,
    includeStarter = false,
    frictionFactor = 0, // Hand mixed assumption: 0
    unit = 'F',
  } = params;

  const factorsCount = includeStarter && starterTemp !== undefined ? 4 : 3;
  const totalTempSum = factorsCount * desiredDoughTemp;
  
  const subtotalKnown =
    airTemp +
    flourTemp +
    (factorsCount === 4 && starterTemp !== undefined ? starterTemp : 0) +
    frictionFactor;

  const rawWaterTemp = totalTempSum - subtotalKnown;
  const waterTemp = Math.round(rawWaterTemp * 10) / 10;

  // Convert for unified status threshold checking
  const waterTempF = unit === 'F' ? waterTemp : Math.round((waterTemp * 9) / 5 + 32);
  const waterTempC = unit === 'C' ? waterTemp : Math.round(((waterTemp - 32) * 5) / 9 * 10) / 10;

  let status: DDTCalculationResult['status'] = 'optimal';
  let statusMessage = 'Water is in a comfortable warm range for active fermentation.';

  if (waterTempF <= 34) {
    status = 'ice_required';
    statusMessage = `Water temp is near or below freezing (${waterTemp}°${unit}). Use ice cubes or refrigerated water to avoid overheating the dough.`;
  } else if (waterTempF < 60) {
    status = 'cool';
    statusMessage = `Chilled water required (${waterTemp}°${unit}). Use cold refrigerated tap water to slow fermentation.`;
  } else if (waterTempF >= 60 && waterTempF <= 88) {
    status = 'optimal';
    statusMessage = `Comfortable lukewarm / room temperature water (${waterTemp}°${unit}). Ideal for easy hand incorporation.`;
  } else if (waterTempF > 88 && waterTempF <= 105) {
    status = 'warm';
    statusMessage = `Pleasantly warm water (${waterTemp}°${unit}). Helps kickstart fermentation in a cool kitchen.`;
  } else if (waterTempF > 105 && waterTempF <= 118) {
    status = 'hot_warning';
    statusMessage = `Caution: Water is quite hot (${waterTemp}°${unit}). Wild yeast and lactic acid bacteria may get stressed if mixed directly. Dissolve starter carefully or pre-mix water with flour first (autolyse).`;
  } else {
    status = 'danger_hot';
    statusMessage = `Danger: Water above 118°F / 48°C (${waterTemp}°${unit}) will kill wild yeast and damage gluten proteins. Warm your flour or ambient proofing station instead of using scalding water.`;
  }

  return {
    waterTemp,
    waterTempF,
    waterTempC,
    factorsCount,
    totalTempSum: Math.round(totalTempSum * 10) / 10,
    subtotalKnown: Math.round(subtotalKnown * 10) / 10,
    frictionFactor,
    status,
    statusMessage,
  };
}
