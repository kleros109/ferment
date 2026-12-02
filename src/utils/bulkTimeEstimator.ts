import type { BakeSession } from '../types';

/**
 * Bulk fermentation time estimator.
 *
 * Base data: The Sourdough Journey, Appendix 6 "Bulk Fermentation Timetables" V1.0 (Dec 2022).
 * Measured hours from adding starter to a 75% and 100% rise, 60+ controlled batches.
 * Recipe: 90% bread flour / 10% whole wheat, 2% salt, starter fed 1:2:2 and used near peak.
 * Starter % = starter weight / flour weight.
 *
 * Inside the measured grid (66-74F, 5-20% starter) we interpolate the measured values.
 * Outside it we scale from the nearest grid edge with a formula fitted to the grid
 * (least squares on log hours), and flag the result as an estimate.
 */

export const GRID_TEMPS_F = [66, 68, 70, 72, 74] as const;
export const GRID_STARTER_PCT = [5, 10, 15, 20] as const;

// Rows follow GRID_TEMPS_F, columns follow GRID_STARTER_PCT.
export const TSJ_HOURS_75: number[][] = [
  [18.5, 17.0, 14.5, 13.0], // 66F
  [18.0, 15.5, 13.5, 12.0], // 68F
  [17.5, 15.0, 13.0, 11.5], // 70F
  [16.5, 14.0, 12.5, 10.5], // 72F
  [14.0, 12.5, 10.5, 8.5], // 74F
];

export const TSJ_HOURS_100: number[][] = [
  [20.0, 18.5, 16.5, 14.5], // 66F
  [19.5, 17.5, 15.5, 14.0], // 68F
  [19.0, 17.0, 15.0, 13.0], // 70F
  [17.5, 15.0, 13.5, 11.5], // 72F
  [15.5, 14.0, 11.5, 9.5], // 74F
];

/** Fitted to the 20 grid points: hours = a * e^(b * °C) * starter%^c */
const FIT_75 = { a: 119.9, b: -0.069, c: -0.298 };
const FIT_100 = { a: 134.45, b: -0.0727, c: -0.27 };

const fToC = (f: number) => ((f - 32) * 5) / 9;

function fitted(fit: { a: number; b: number; c: number }, tempF: number, starterPct: number): number {
  return fit.a * Math.exp(fit.b * fToC(tempF)) * Math.pow(starterPct, fit.c);
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Index of the lower bracketing point and the 0..1 weight toward the upper one. */
function bracket(points: readonly number[], v: number): [number, number] {
  for (let i = 0; i < points.length - 1; i++) {
    if (v <= points[i + 1]) {
      return [i, (v - points[i]) / (points[i + 1] - points[i])];
    }
  }
  return [points.length - 2, 1];
}

/** Bilinear interpolation in (°F, ln starter%) on ln(hours). Inputs must be inside the grid. */
function interpolateGrid(table: number[][], tempF: number, starterPct: number): number {
  const [ti, tw] = bracket(GRID_TEMPS_F, tempF);
  const logS = GRID_STARTER_PCT.map((s) => Math.log(s));
  const [si, sw] = bracket(logS, Math.log(starterPct));
  const l = (r: number, c: number) => Math.log(table[r][c]);
  const low = l(ti, si) * (1 - sw) + l(ti, si + 1) * sw;
  const high = l(ti + 1, si) * (1 - sw) + l(ti + 1, si + 1) * sw;
  return Math.exp(low * (1 - tw) + high * tw);
}

function gridOrScaled(
  table: number[][],
  fit: { a: number; b: number; c: number },
  tempF: number,
  starterPct: number
): number {
  const tC = clamp(tempF, GRID_TEMPS_F[0], GRID_TEMPS_F[GRID_TEMPS_F.length - 1]);
  const sC = clamp(starterPct, GRID_STARTER_PCT[0], GRID_STARTER_PCT[GRID_STARTER_PCT.length - 1]);
  const edge = interpolateGrid(table, tC, sC);
  if (tC === tempF && sC === starterPct) return edge;
  return edge * (fitted(fit, tempF, starterPct) / fitted(fit, tC, sC));
}

export interface BulkEstimate {
  /** Hours to the requested rise, after the starter speed factor. */
  hours: number;
  hoursTo75: number;
  hoursTo100: number;
  targetRisePct: number;
  /** True when temperature, starter % and rise are all inside what Tom measured. */
  measured: boolean;
  /** Plain-language reasons the result is an estimate. */
  notes: string[];
}

export interface EstimateInput {
  doughTempF: number;
  starterPct: number;
  targetRisePct: number;
  /** Multiplier from your own bakes. 1 = Tom's test starter; 0.8 = 20% faster. */
  speedFactor?: number;
}

/**
 * Average exponent of the rise curve t(R) ∝ R^k across the grid (range 0.20-0.54).
 * Used only outside 75-100%, so noise in single cells does not bend the curve.
 */
const RISE_CURVE_K = 0.362;

/**
 * Hours to a given rise. Between 75% and 100% we interpolate Tom's two measured
 * points in log space. Below 75% or above 100% we extend from the nearer point
 * with t(R) = t_ref * (R / ref)^k. Checked against TSJ's 2024 temping guide
 * (20% starter): see the tests for the four cross-checks.
 */
export function estimateBulkHours({ doughTempF, starterPct, targetRisePct, speedFactor = 1 }: EstimateInput): BulkEstimate {
  if (!Number.isFinite(doughTempF) || !Number.isFinite(starterPct) || !Number.isFinite(targetRisePct)) {
    return {
      hours: NaN,
      hoursTo75: NaN,
      hoursTo100: NaN,
      targetRisePct,
      measured: false,
      notes: ['Invalid numeric input.'],
    };
  }
  const s = Math.max(0.5, starterPct);
  const t75 = gridOrScaled(TSJ_HOURS_75, FIT_75, doughTempF, s);
  const t100 = Math.max(t75, gridOrScaled(TSJ_HOURS_100, FIT_100, doughTempF, s));
  const rise = Math.max(5, targetRisePct);
  let raw: number;
  if (rise < 75) {
    raw = t75 * Math.pow(rise / 75, RISE_CURVE_K);
  } else if (rise > 100) {
    raw = t100 * Math.pow(rise / 100, RISE_CURVE_K);
  } else if (t100 === t75) {
    raw = t75;
  } else {
    const w = Math.log(rise / 75) / Math.log(100 / 75);
    raw = Math.min(t100, Math.max(t75, Math.exp(Math.log(t75) * (1 - w) + Math.log(t100) * w)));
  }

  const notes: string[] = [];
  if (doughTempF < GRID_TEMPS_F[0] || doughTempF > GRID_TEMPS_F[GRID_TEMPS_F.length - 1]) {
    notes.push(`Tom measured 66–74°F; ${Math.round(doughTempF)}°F is extrapolated.`);
  }
  if (starterPct < GRID_STARTER_PCT[0] || starterPct > GRID_STARTER_PCT[GRID_STARTER_PCT.length - 1]) {
    notes.push(`Tom measured 5–20% starter; ${Math.round(s * 10) / 10}% is extrapolated.`);
  }
  if (rise < 75 || rise > 100) {
    notes.push(`Tom timed 75% and 100% rises; +${Math.round(rise)}% is extrapolated from them.`);
  }

  const f = Number.isFinite(speedFactor) && speedFactor > 0 ? speedFactor : 1;
  return {
    hours: raw * f,
    hoursTo75: t75 * f,
    hoursTo100: t100 * f,
    targetRisePct: rise,
    measured: notes.length === 0,
    notes,
  };
}

export type StarterSuggestion =
  | { kind: 'ok'; starterPct: number; estimate: BulkEstimate }
  | { kind: 'too-cold'; maxStarterPct: number; shortestHours: number }
  | { kind: 'too-warm'; minStarterPct: number; longestHours: number };

export const SUGGEST_MIN_STARTER = 1;
export const SUGGEST_MAX_STARTER = 30;

/**
 * Reverse mode (Bread Code style): given temperature, the hours you have and
 * the target rise, find the starter % that lands bulk on time.
 */
export function suggestStarterPct(params: {
  doughTempF: number;
  availableHours: number;
  targetRisePct: number;
  speedFactor?: number;
}): StarterSuggestion {
  const { doughTempF, availableHours, targetRisePct, speedFactor = 1 } = params;
  const hoursAt = (pct: number) =>
    estimateBulkHours({ doughTempF, starterPct: pct, targetRisePct, speedFactor }).hours;

  const shortest = hoursAt(SUGGEST_MAX_STARTER);
  if (
    !Number.isFinite(doughTempF) ||
    !Number.isFinite(availableHours) ||
    !Number.isFinite(targetRisePct) ||
    availableHours <= 0 ||
    !Number.isFinite(shortest) ||
    shortest > availableHours
  ) {
    return { kind: 'too-cold', maxStarterPct: SUGGEST_MAX_STARTER, shortestHours: shortest };
  }
  const longest = hoursAt(SUGGEST_MIN_STARTER);
  if (longest < availableHours) {
    return { kind: 'too-warm', minStarterPct: SUGGEST_MIN_STARTER, longestHours: longest };
  }

  // Hours fall as starter rises, so bisect on ln(starter%).
  let lo = Math.log(SUGGEST_MIN_STARTER);
  let hi = Math.log(SUGGEST_MAX_STARTER);
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (hoursAt(Math.exp(mid)) > availableHours) lo = mid;
    else hi = mid;
  }
  const pct = Math.round(Math.exp((lo + hi) / 2) * 2) / 2; // nearest 0.5%
  return {
    kind: 'ok',
    starterPct: pct,
    estimate: estimateBulkHours({ doughTempF, starterPct: pct, targetRisePct, speedFactor }),
  };
}

/** Parses "14:05", "2:05 PM", "02:05 pm" into minutes after midnight. */
export function parseClockMinutes(value?: string): number | null {
  if (!value) return null;
  const m = value.trim().match(/^(\d{1,2}):(\d{2})(?::[0-5]\d)?\s*([AaPp]\.?\s*[Mm]\.?)?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (min > 59 || h > 23) return null;
  const ampm = m[3]?.toLowerCase().replace(/[\s.]/g, '');
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm === 'pm' && h !== 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
  }
  return h * 60 + min;
}

/** Bulk hours from mix to bulk end, wrapping past midnight. */
export function bulkHoursFromSession(session: Pick<BakeSession, 'mixTime' | 'bulkEndTime'>): number | null {
  const start = parseClockMinutes(session.mixTime);
  const end = parseClockMinutes(session.bulkEndTime);
  if (start === null || end === null) return null;
  let diff = end - start;
  if (diff === 0) return null;
  if (diff < 0) diff += 24 * 60;
  return diff / 60;
}

export function starterPctFromSession(session: Pick<BakeSession, 'starterWeight' | 'totalFlourWeight'>): number | null {
  if (
    !Number.isFinite(session.totalFlourWeight) ||
    session.totalFlourWeight <= 0 ||
    !Number.isFinite(session.starterWeight) ||
    session.starterWeight <= 0
  ) {
    return null;
  }
  return (session.starterWeight / session.totalFlourWeight) * 100;
}

function achievedRisePct(session: BakeSession): number | null {
  if (!Number.isFinite(session.startingVolumeMl) || session.startingVolumeMl <= 0) return null;
  let endVol = session.actualEndingVolumeMl;
  if (
    session.isDomed &&
    typeof session.domeLowPointMl === 'number' &&
    Number.isFinite(session.domeLowPointMl) &&
    session.domeLowPointMl > 0 &&
    typeof session.domeHighPointMl === 'number' &&
    Number.isFinite(session.domeHighPointMl) &&
    session.domeHighPointMl > 0
  ) {
    endVol = (session.domeLowPointMl + session.domeHighPointMl) / 2;
  }
  if (endVol === undefined || endVol === null) {
    return typeof session.targetRisePercent === 'number' &&
      Number.isFinite(session.targetRisePercent) &&
      session.targetRisePercent > 0
      ? session.targetRisePercent
      : null;
  }
  if (!Number.isFinite(endVol) || endVol <= 0) return null;
  const rise = ((endVol - session.startingVolumeMl) / session.startingVolumeMl) * 100;
  return rise > 0 ? rise : null;
}

export interface SpeedCalibration {
  /** Median of actual ÷ predicted hours. 1 when there is no usable bake. */
  factor: number;
  samples: { id: string; date: string; ratio: number }[];
}

export const SAMPLE_LOG_IDS = new Set(['bake-sample-1']);

/**
 * Starter speed from completed bakes: each bake's actual bulk hours divided by what
 * Tom's table predicts for its ending temperature, starter % and achieved rise.
 * Uses the five most recent usable bakes and takes the median, so one odd bake
 * does not swing it.
 */
export function calibrateSpeedFactor(logs: BakeSession[], maxSamples = 5): SpeedCalibration {
  const samples: SpeedCalibration['samples'] = [];
  const sorted = [...logs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  for (const s of sorted) {
    if (samples.length >= maxSamples) break;
    if (SAMPLE_LOG_IDS.has(s.id) || s.status !== 'completed') continue;
    const hours = bulkHoursFromSession(s);
    const pct = starterPctFromSession(s);
    const rise = achievedRisePct(s);
    const temp = s.endingDoughTemp || s.initialDoughTemp;
    if (!hours || hours < 1 || hours > 30 || !pct || !rise || typeof temp !== 'number' || !Number.isFinite(temp) || temp <= 0) continue;
    const predicted = estimateBulkHours({ doughTempF: temp, starterPct: pct, targetRisePct: rise }).hours;
    if (!Number.isFinite(predicted) || predicted <= 0) continue;
    const ratio = hours / predicted;
    if (ratio < 0.25 || ratio > 4) continue; // almost certainly a typo in the log
    samples.push({ id: s.id, date: s.date, ratio });
  }
  if (samples.length === 0) return { factor: 1, samples };
  const ratios = samples.map((x) => x.ratio).sort((a, b) => a - b);
  const mid = Math.floor(ratios.length / 2);
  const median = ratios.length % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
  return { factor: clamp(median, 0.3, 3), samples };
}

/** Bread Code (The Sourdough Framework) aliquot targets by flour protein. Not tied to proof method. */
export const BREAD_CODE_PROTEIN_TARGETS = [
  { id: 'p8', label: '8–10%', targetRise: 25 },
  { id: 'p10', label: '10–12%', targetRise: 50 },
  { id: 'p12', label: '12–15%', targetRise: 100 },
  { id: 'p15', label: '>15%', targetRise: 100 },
] as const;

export type ProteinBandId = (typeof BREAD_CODE_PROTEIN_TARGETS)[number]['id'];

export function formatHours(hours: number): string {
  const totalMin = Math.round(hours * 4) * 15; // nearest 15 minutes
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
