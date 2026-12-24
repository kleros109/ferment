import { useState, useEffect, Dispatch, SetStateAction } from 'react';
import {
  Minus,
  Plus,
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Save,
  Clock,
  Check,
} from 'lucide-react';
import { BakeSession, BulkFoldRound, CrumbOutcome, TempUnit } from '../types';
import {
  calculateDomeVolume,
  calculateTargetVolume,
  estimateStartingVolumeFromDough,
  fahrenheitToCelsius,
  getCalibratedTargetRise,
  getCalibrationDelta,
  resolveTargetRiseForDoughTemp,
} from '../utils/fermentCalculations';
import { elapsedSinceMix, formatClockTime, formatDuration, formatElapsed } from '../utils/time';
import { BULK_O_MATIC_CRITERIA, CRUMB_DIAGNOSIS_DATA } from '../data/sourdoughData';
import { BakeRuntimeController, BAKE_STEPS, TOTAL_STEPS } from '../hooks/useBakeRuntime';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { Slider } from './ui/slider';
import { SegmentedControl } from './ui/segmented-control';
import { cn } from '../lib/utils';

/**
 * One-screen bake surface for the counter.
 *
 * Every control here is a button, segmented radio, or range slider (never text
 * or number inputs) because index.html sets user-scalable=no, so a focused
 * input below 16px triggers iOS auto-zoom. Nothing on the common path needs the
 * software keyboard.
 */

const VOLUME_STEP_ML = 25;
const TEMP_MIN_F = 60;
const TEMP_MAX_F = 86;

type BakeTimerPreset = 'preheat' | 'lid-on' | 'lid-off' | 'cooldown';
type MeasureMode = 'flat' | 'domed';

interface NowScreenProps {
  session: BakeSession;
  setSession: Dispatch<SetStateAction<BakeSession>>;
  logs?: BakeSession[];
  tempUnit: TempUnit;
  runtime: BakeRuntimeController;
  onSaveToLog: (session: BakeSession) => void;
  onOpenSteps: () => void;
  onOpenCheck?: () => void;
  onStartNewBake: () => void;
  onResetBake?: () => void;
  onAbandonBake?: () => void;
}

function toHHMM(d: Date): string {
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function formatClockDisplay(clockStr?: string): string {
  if (!clockStr) return '';
  const m = /^(\d{1,2}):(\d{2})(?:\s*([AP])\.?\s*M\.?)?$/i.exec(clockStr.trim());
  if (!m) return clockStr;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (minutes > 59) return clockStr;
  if (m[3]) {
    if (hours < 1 || hours > 12) return clockStr;
    hours = (hours % 12) + (m[3].toUpperCase() === 'P' ? 12 : 0);
  } else if (hours > 23) {
    return clockStr;
  }
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function clockMinutesAgo(minutesAgo: number): string {
  return toHHMM(new Date(Date.now() - minutesAgo * 60_000));
}

function shiftClockTime(clockStr: string, deltaMinutes: number): string {
  const m = /^(\d{1,2}):(\d{2})(?:\s*([AP])\.?\s*M\.?)?$/i.exec(clockStr.trim());
  if (!m) return clockMinutesAgo(0);
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (m[3]) {
    hours = (hours % 12) + (m[3].toUpperCase() === 'P' ? 12 : 0);
  }
  const d = new Date();
  d.setHours(hours, minutes + deltaMinutes, 0, 0);
  return toHHMM(d);
}

export function NowScreen({
  session,
  setSession,
  logs = [],
  tempUnit,
  runtime,
  onSaveToLog,
  onOpenSteps,
  onOpenCheck,
  onStartNewBake,
  onResetBake,
  onAbandonBake,
}: NowScreenProps) {
  const [foldType, setFoldType] = useState<BulkFoldRound['type']>('Stretch and Fold');
  const [bakePreset, setBakePreset] = useState<BakeTimerPreset>('preheat');
  const [mixOffsetMin, setMixOffsetMin] = useState<number>(0);
  const [confirmDiscard, setConfirmDiscard] = useState<boolean>(false);
  const inProgress = session.status === 'in_progress';
  const isCounterProof = session.proofMode === 'counter';

  const [, setElapsedTick] = useState(0);
  useEffect(() => {
    if (!inProgress || runtime.timerRunning) return;
    const bump = () => setElapsedTick((t) => t + 1);
    const id = window.setInterval(bump, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') bump();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [inProgress, runtime.timerRunning]);

  const step = runtime.step;
  const startVolumeMl = session.startingVolumeMl;
  const cutoffMl = session.targetVolumeMl;
  const measureMode: MeasureMode = session.isDomed ? 'domed' : 'flat';
  const domeLowMl = session.domeLowPointMl ?? session.actualEndingVolumeMl ?? startVolumeMl;
  const domeHighMl = session.domeHighPointMl ?? Math.max(domeLowMl, session.actualEndingVolumeMl ?? startVolumeMl);
  const measuredMl = session.isDomed
    ? calculateDomeVolume(domeLowMl, domeHighMl)
    : session.actualEndingVolumeMl ?? startVolumeMl;

  const risePercent = startVolumeMl > 0 ? Math.round(((measuredMl - startVolumeMl) / startVolumeMl) * 100) : 0;
  const cutoffProgress =
    cutoffMl > startVolumeMl ? Math.min(100, Math.max(0, ((measuredMl - startVolumeMl) / (cutoffMl - startVolumeMl)) * 100)) : 0;

  const showTemp = (fahrenheit: number) =>
    tempUnit === 'F' ? `${Math.round(fahrenheit)}°F` : `${fahrenheitToCelsius(fahrenheit)}°C`;

  type Measurement = number | ((current: number) => number);

  const setStartingVolume = (next: Measurement) => {
    setSession((prev) => {
      const clamped = Math.max(100, Math.round(typeof next === 'function' ? next(prev.startingVolumeMl) : next));
      return {
        ...prev,
        startingVolumeMl: clamped,
        targetVolumeMl: calculateTargetVolume(clamped, prev.targetRisePercent, 50).rounded,
      };
    });
  };

  /**
   * For fridge cold retard, dough temp updates target rise while preserving your
   * logged or active calibration offset. For counter final proof, target rise
   * stays anchored to flour protein.
   */
  const applyDoughTemp = (next: Measurement) => {
    setSession((prev) => {
      const clamped = Math.min(
        TEMP_MAX_F,
        Math.max(TEMP_MIN_F, Math.round(typeof next === 'function' ? next(prev.endingDoughTemp) : next))
      );
      if (prev.proofMode === 'counter') {
        return { ...prev, endingDoughTemp: clamped };
      }
      const resolved = resolveTargetRiseForDoughTemp(logs, clamped, prev.calibrationOffsetPercent ?? 0);
      return {
        ...prev,
        endingDoughTemp: clamped,
        targetRisePercent: resolved.targetRise,
        targetVolumeMl: calculateTargetVolume(prev.startingVolumeMl, resolved.targetRise, 50).rounded,
        calibrationOffsetPercent: resolved.offsetFromTable,
      };
    });
  };

  const setFridgeTemp = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.fridgeTempF ?? 39;
      const clamped = Math.min(46, Math.max(34, Math.round(typeof next === 'function' ? next(current) : next)));
      return { ...prev, fridgeTempF: clamped };
    });
  };

  /** Kitchen air temp recorded with the finish values at bulk cutoff; defaults to dough temp until set. */
  const setFinalAirTemp = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.finalAirTempF ?? prev.endingDoughTemp;
      const clamped = Math.min(110, Math.max(35, Math.round(typeof next === 'function' ? next(current) : next)));
      return { ...prev, finalAirTempF: clamped };
    });
  };

  const setRetardHours = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.coldRetardHours || 14;
      const clamped = Math.min(24, Math.max(4, Math.round(typeof next === 'function' ? next(current) : next)));
      return { ...prev, coldRetardHours: clamped };
    });
  };

  const setCounterProofHours = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.counterProofHours ?? 2.5;
      const raw = typeof next === 'function' ? next(current) : next;
      const clamped = Math.min(4.5, Math.max(1, Math.round(raw * 2) / 2));
      return { ...prev, counterProofHours: clamped };
    });
  };

  const setMeasuredVolume = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
      const raw = typeof next === 'function' ? next(current) : next;
      return { ...prev, isDomed: false, actualEndingVolumeMl: Math.max(prev.startingVolumeMl, Math.round(raw)) };
    });
  };

  const setMeasureMode = (mode: MeasureMode) => {
    setSession((prev) => {
      if (mode === 'flat') {
        return { ...prev, isDomed: false };
      }
      const base = prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
      const low = prev.domeLowPointMl ?? base;
      const high = prev.domeHighPointMl ?? base;
      return {
        ...prev,
        isDomed: true,
        domeLowPointMl: low,
        domeHighPointMl: Math.max(low, high),
        actualEndingVolumeMl: calculateDomeVolume(low, Math.max(low, high)),
      };
    });
  };

  const setDomeLow = (next: Measurement) => {
    setSession((prev) => {
      const curLow = prev.domeLowPointMl ?? prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
      const curHigh = prev.domeHighPointMl ?? curLow;
      const nextLow = Math.max(prev.startingVolumeMl, Math.round(typeof next === 'function' ? next(curLow) : next));
      const nextHigh = Math.max(nextLow, curHigh);
      return {
        ...prev,
        isDomed: true,
        domeLowPointMl: nextLow,
        domeHighPointMl: nextHigh,
        actualEndingVolumeMl: calculateDomeVolume(nextLow, nextHigh),
      };
    });
  };

  const setDomeHigh = (next: Measurement) => {
    setSession((prev) => {
      const curLow = prev.domeLowPointMl ?? prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
      const curHigh = prev.domeHighPointMl ?? curLow;
      const nextHigh = Math.max(curLow, Math.round(typeof next === 'function' ? next(curHigh) : next));
      return {
        ...prev,
        isDomed: true,
        domeLowPointMl: curLow,
        domeHighPointMl: nextHigh,
        actualEndingVolumeMl: calculateDomeVolume(curLow, nextHigh),
      };
    });
  };

  const startFermentolyse = () => {
    const stamped = clockMinutesAgo(mixOffsetMin);
    setSession((prev) => ({
      ...prev,
      date: new Date(Date.now() - mixOffsetMin * 60_000).toISOString().split('T')[0],
      mixTime: stamped,
      saltAddedTime: undefined,
    }));
    runtime.startTimer(Math.max(1, 30 - mixOffsetMin), 'Fermentolyse: add salt');
  };

  const confirmSaltAdded = () => {
    const nowTime = clockMinutesAgo(0);
    setSession((prev) => ({
      ...prev,
      saltAddedTime: nowTime,
      // Like a fold round, the salt event carries the dough temp probed at the time.
      saltDoughTempF: prev.endingDoughTemp,
    }));
    runtime.startTimer(30, 'Next stretch & fold');
    runtime.nextStep();
  };

  const nudgeMixTime = (deltaMinutes: number) => {
    setSession((prev) => ({
      ...prev,
      mixTime: shiftClockTime(prev.mixTime, deltaMinutes),
    }));
  };

  const logFoldRound = () => {
    const roundNumber = session.handlingRounds.length + 1;
    const round: BulkFoldRound = {
      id: Date.now().toString(),
      roundNumber,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: foldType,
      doughTemp: session.endingDoughTemp,
    };
    setSession((prev) => ({ ...prev, handlingRounds: [...prev.handlingRounds, round] }));
    runtime.startTimer(30, `Round ${roundNumber + 1} fold`);
  };

  const commitTargetHit = () => {
    setSession((prev) => ({
      ...prev,
      actualEndingVolumeMl: measuredMl,
      bulkEndTime: clockMinutesAgo(0),
    }));
    runtime.nextStep();
  };

  const saveBake = () => {
    const delta = getCalibrationDelta(session.crumbOutcome);
    const completed: BakeSession = {
      ...session,
      calibrationAdjustmentPercent: delta,
      status: 'completed',
    };
    setSession(completed);
    onSaveToLog(completed);
  };

  if (!inProgress) {
    return (
      <div className="max-w-md mx-auto py-12 text-center space-y-5">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-primary)]">
          <Clock className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-[26px] font-bold tracking-[-0.03em] text-[var(--ink-primary)]">
            No bake in progress
          </h1>
          <p className="text-[15px] text-[var(--ink-muted)] max-w-[40ch] mx-auto">
            Set your dough temperature and timing on Plan, then start a bake to track folds, rise, and timers here.
          </p>
        </div>
        <Button type="button" size="lg" className="w-full" onClick={onStartNewBake}>
          Plan a bake
        </Button>
      </div>
    );
  }

  const counterHours = session.counterProofHours ?? 2.5;
  const lidOnMin = session.lidOnMinutes || 20;
  const lidOffMin = session.lidOffMinutes || 20;

  const stepTitle =
    step === 6 ? (isCounterProof ? 'Counter final proof' : 'Cold retard') : BAKE_STEPS[step - 1].title;
  const stepHint =
    step === 6
      ? isCounterProof
        ? 'Proof shaped dough on the counter until a gentle poke springs back slowly halfway.'
        : 'Shaped dough finishes fermenting slowly in the fridge at 37-39°F (3-4°C).'
      : step === 7 && isCounterProof
        ? 'Preheat the Dutch oven 30-45 min, score, and bake once counter proof is ready.'
        : BAKE_STEPS[step - 1].hint;

  const nextEvent =
    step === 1
      ? !session.mixTime
        ? 'Mix flour, water, and starter (hold back salt)'
        : !session.saltAddedTime
          ? `Fermentolyse 30 min, then mix in ${session.saltWeight} g salt`
          : `Salt added at ${formatClockDisplay(session.saltAddedTime)}, ready for folds`
      : step === 2
        ? `Fold round ${session.handlingRounds.length + 1}, every 30 min`
        : step === 3
          ? 'Move to vessel, probe center, and mark tape'
          : step === 4
            ? `Watch rise toward ${cutoffMl} mL`
            : step === 5
              ? 'Preshape, then rest 25-30 min on bench'
              : step === 6
                ? isCounterProof
                  ? `Proof on counter for ~${counterHours} hours`
                  : `Cold retard for ${session.coldRetardHours || 14} hours`
                : step === 7
                  ? `Preheat ${showTemp(session.preheatTempF || 500)}, bake at ${showTemp(session.bakeTempF || 450)}`
                  : step === 8
                    ? 'Slice the cooled loaf and read the crumb'
                    : 'Save the bake to your log';

  const elapsedLabel = (() => {
    const elapsedMs = elapsedSinceMix(session.date, session.mixTime);
    return elapsedMs === null ? null : formatElapsed(elapsedMs);
  })();

  const startSelectedBakeTimer = () => {
    if (bakePreset === 'preheat') {
      runtime.startTimer(45, 'Preheat Dutch oven');
    } else if (bakePreset === 'lid-on') {
      runtime.startTimer(lidOnMin, 'Bake: lid on (steam)');
    } else if (bakePreset === 'lid-off') {
      runtime.startTimer(lidOffMin, 'Bake: lid off (crust)');
    } else {
      runtime.startTimer(90, 'Cooling (wait before slicing)');
    }
  };

  // Count persisted readiness signs (auto-counting c9 when cutoff reached)
  const storedCriteria = session.checkedBulkCriteria ?? [];
  const volumeSynced = measuredMl >= cutoffMl && cutoffMl > startVolumeMl;
  const readyCount = new Set(volumeSynced ? [...storedCriteria, 'c9'] : storedCriteria).size;
  const isWarmDough = session.endingDoughTemp >= 76;

  const calibrationDelta = getCalibrationDelta(session.crumbOutcome);
  const nextCalibratedRise = getCalibratedTargetRise(session.targetRisePercent, session.crumbOutcome);

  const isRoomTempWater =
    session.useRoomTempWater === true ||
    (session.waterTempF !== undefined && Math.round(session.waterTempF) === Math.round(session.initialDoughTemp));

  const fermentolyseRows: [string, string][] = [
    [session.flour1Name || 'Bread flour', `${session.flour1Weight} g`],
    ...(session.flour2Weight > 0 ? ([[session.flour2Name || 'Whole wheat', `${session.flour2Weight} g`]] as [string, string][]) : []),
    [
      session.waterTempF
        ? isRoomTempWater
          ? `Water (${showTemp(session.waterTempF)}, room temp)`
          : `Water (${showTemp(session.waterTempF)})`
        : 'Water',
      `${session.waterWeight} g`,
    ],
    [`Starter (${session.starterHydration}%)`, `${session.starterWeight} g`],
  ];

  const mixSheetRows: [string, string][] = [...fermentolyseRows, ['Salt', `${session.saltWeight} g`]];

  const totalDoughG = Math.round(
    session.totalFlourWeight + session.waterWeight + session.starterWeight + session.saltWeight
  );
  const estimatedStartingMl = estimateStartingVolumeFromDough(totalDoughG);
  const hasCalibrationOffset = !isCounterProof && (session.calibrationOffsetPercent ?? 0) !== 0;
  const fridgeTempF = session.fridgeTempF ?? 39;

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Step header */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[24px] sm:text-[28px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
              {stepTitle}
            </h1>
            <p className="text-[13px] text-[var(--ink-muted)] tabular-nums mt-0.5">
              Step {step} of {TOTAL_STEPS}
              {elapsedLabel ? ` · ${elapsedLabel} since mix` : ' · bulk clock not started'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 pt-1">
            {onOpenCheck && (
              <button
                type="button"
                onClick={onOpenCheck}
                className="text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer py-1 tabular-nums"
              >
                Ready? ({readyCount}/{BULK_O_MATIC_CRITERIA.length})
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSteps}
              className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer py-1"
            >
              All steps
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <Progress value={(step / TOTAL_STEPS) * 100} className="h-1.5" />
      </div>

      {/* Timer & next action */}
      <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] leading-snug text-[var(--ink-primary)]">
            {nextEvent}
          </h2>
          <span className="shrink-0 text-[13px] text-[var(--ink-muted)] tabular-nums">
            {runtime.timerLabel}
          </span>
        </div>

        <div className="text-center py-2">
          <div
            className={cn(
              'font-display font-bold tabular-nums leading-none tracking-[-0.04em] text-[52px] text-[var(--ink-primary)]',
              runtime.isDue && 'underline decoration-2 underline-offset-8'
            )}
          >
            {runtime.isDue ? 'Due now' : runtime.remainingLabel}
          </div>
          <p className="text-[13px] text-[var(--ink-muted)] tabular-nums mt-2">
            {runtime.isDue
              ? `${runtime.timerLabel} is ready`
              : runtime.timerRunning && runtime.timerEndsAt !== null
                ? `Due at ${formatClockTime(runtime.timerEndsAt)}`
                : `Paused at ${formatDuration(runtime.remainingMs)}`}
          </p>
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button
            type="button"
            size="lg"
            variant={runtime.timerRunning ? 'secondary' : 'default'}
            className="h-12"
            onClick={runtime.toggleTimer}
          >
            {runtime.timerRunning ? (
              <>
                <Pause className="w-4 h-4" />
                Pause timer
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                {runtime.remainingMs > 0 && runtime.remainingMs < runtime.timerDurationMs ? 'Resume timer' : 'Start timer'}
              </>
            )}
          </Button>
          <Button
            type="button"
            size="icon-lg"
            variant="outline"
            onClick={runtime.resetTimer}
            aria-label="Reset interval timer"
            className="h-12 w-12"
          >
            <RotateCcw className="w-4 h-4" />
          </Button>
        </div>

        {/* Glanceable targets integrated cleanly via top hairline */}
        <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] pt-4 border-t border-[var(--border-hairline)] text-center tabular-nums">
          <div>
            <div className="text-[13px] text-[var(--ink-muted)]">Dough</div>
            <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">{showTemp(session.endingDoughTemp)}</div>
          </div>
          <div>
            <div className="text-[13px] text-[var(--ink-muted)]">Target rise</div>
            <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">+{session.targetRisePercent}%</div>
          </div>
          <div>
            <div className="text-[13px] text-[var(--ink-muted)]">Cutoff</div>
            <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">{cutoffMl} mL</div>
          </div>
        </div>
      </section>

      {/* Active step control */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] p-5 space-y-4">
        {step === 1 && (
          <>
            {!session.mixTime ? (
              <>
                {/* Phase 1A: Mix flour, water, and starter; hold back salt */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Mix now (fermentolyse)</h3>
                    <span className="text-[13px] text-[var(--ink-muted)] tabular-nums">
                      {session.calculatedHydration}% hydration
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)] rounded-xl bg-[var(--surface-subtle)] px-4">
                    {fermentolyseRows.map(([label, amount]) => (
                      <div key={label} className="flex items-center justify-between py-2 text-[15px]">
                        <span className="text-[var(--ink-secondary)]">{label}</span>
                        <span className="font-semibold tabular-nums text-[var(--ink-primary)]">{amount}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-dashed border-[var(--border-hairline)] text-[15px]">
                    <span className="text-[var(--ink-muted)]">Hold back for 30 min: salt</span>
                    <span className="font-semibold tabular-nums text-[var(--ink-primary)]">{session.saltWeight} g</span>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
                  <div className="text-[13px] text-[var(--ink-muted)]">When did starter hit the flour?</div>
                  <SegmentedControl<number>
                    ariaLabel="When starter was mixed in"
                    size="sm"
                    options={[
                      { value: 0, label: 'Now' },
                      { value: 15, label: '15m ago' },
                      { value: 30, label: '30m ago' },
                      { value: 45, label: '45m ago' },
                    ]}
                    value={mixOffsetMin}
                    onChange={setMixOffsetMin}
                  />
                  <Button type="button" size="lg" className="w-full h-14" onClick={startFermentolyse}>
                    {mixOffsetMin === 0
                      ? 'Start 30 min fermentolyse'
                      : `Start fermentolyse (${mixOffsetMin}m ago)`}
                  </Button>
                </div>
              </>
            ) : !session.saltAddedTime ? (
              <>
                {/* Phase 1B: 30 min fermentolyse running; ready to add salt */}
                <div className="p-4 rounded-xl bg-[var(--surface-subtle)] space-y-1.5 text-center">
                  <div className="text-[13px] text-[var(--ink-muted)]">Add after 30 min fermentolyse</div>
                  <div className="font-display text-[32px] font-bold tabular-nums leading-none text-[var(--ink-primary)]">
                    {session.saltWeight} <span className="text-[15px] font-semibold text-[var(--ink-muted)]">g salt</span>
                  </div>
                  <p className="text-[13px] text-[var(--ink-secondary)]">
                    Pinch and fold salt thoroughly into the rested dough.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                  <span className="text-[15px] text-[var(--ink-secondary)] tabular-nums">
                    Bulk started at <strong className="text-[var(--ink-primary)]">{formatClockDisplay(session.mixTime)}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button type="button" variant="outline" size="sm" onClick={() => nudgeMixTime(-15)}>
                      -15m
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => nudgeMixTime(15)}>
                      +15m
                    </Button>
                  </div>
                </div>

                <Button type="button" size="lg" className="w-full h-14" onClick={confirmSaltAdded}>
                  Salt mixed in, begin folds
                </Button>
              </>
            ) : (
              <>
                {/* Phase 1C: Completed mix + salt */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Mix sheet</h3>
                    <span className="text-[13px] text-[var(--ink-muted)] tabular-nums">
                      {session.calculatedHydration}% hydration
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)] rounded-xl bg-[var(--surface-subtle)] px-4">
                    {mixSheetRows.map(([label, amount]) => (
                      <div key={label} className="flex items-center justify-between py-2 text-[15px]">
                        <span className="text-[var(--ink-secondary)]">{label}</span>
                        <span className="font-semibold tabular-nums text-[var(--ink-primary)]">{amount}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] text-[var(--ink-secondary)] tabular-nums">
                      Mixed <strong className="text-[var(--ink-primary)]">{formatClockDisplay(session.mixTime)}</strong> · salt{' '}
                      <strong className="text-[var(--ink-primary)]">{formatClockDisplay(session.saltAddedTime)}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button type="button" variant="outline" size="sm" onClick={() => nudgeMixTime(-15)}>
                        -15m
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => nudgeMixTime(15)}>
                        +15m
                      </Button>
                    </div>
                  </div>
                  <Button type="button" size="lg" className="w-full h-14" onClick={runtime.nextStep}>
                    Continue to folds
                  </Button>
                </div>
              </>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <SegmentedControl<BulkFoldRound['type']>
              ariaLabel="Fold technique"
              options={[
                { value: 'Stretch and Fold', label: 'Stretch & fold' },
                { value: 'Coil Fold', label: 'Coil fold' },
              ]}
              value={foldType}
              onChange={setFoldType}
            />
            <ReadoutRow
              value={`${tempUnit === 'F' ? session.endingDoughTemp : fahrenheitToCelsius(session.endingDoughTemp)}`}
              unit={`°${tempUnit}`}
              caption={
                isCounterProof
                  ? `Counter proof target +${session.targetRisePercent}%, cutoff ${cutoffMl} mL`
                  : `Target rise +${session.targetRisePercent}%${hasCalibrationOffset ? ' (calibrated)' : ''}, cutoff ${cutoffMl} mL`
              }
              onDecrease={() => applyDoughTemp((current) => current - 1)}
              onIncrease={() => applyDoughTemp((current) => current + 1)}
            />
            <Button type="button" size="lg" className="w-full h-14" onClick={logFoldRound}>
              Log round {session.handlingRounds.length + 1} {foldType === 'Coil Fold' ? 'coil fold' : 'stretch & fold'}
            </Button>
            <p className="text-[13px] text-center text-[var(--ink-muted)]">
              Logging a round starts the 30 minute rest timer.
            </p>
          </>
        )}

        {step === 3 && (
          <>
            <div className="space-y-3">
              <div className="text-[13px] font-medium text-[var(--ink-muted)]">Starting volume in straight-sided vessel</div>
              <ReadoutRow
                value={`${startVolumeMl}`}
                unit="mL"
                caption={`~${totalDoughG} g dough is roughly ${estimatedStartingMl} mL`}
                onDecrease={() => setStartingVolume((current) => current - VOLUME_STEP_ML)}
                onIncrease={() => setStartingVolume((current) => current + VOLUME_STEP_ML)}
              />
            </div>

            <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
              <div className="text-[13px] font-medium text-[var(--ink-muted)]">Post-fold center dough temperature</div>
              <ReadoutRow
                value={`${tempUnit === 'F' ? session.endingDoughTemp : fahrenheitToCelsius(session.endingDoughTemp)}`}
                unit={`°${tempUnit}`}
                caption={
                  isCounterProof
                    ? `Counter proof: +${session.targetRisePercent}% target rise`
                    : `${hasCalibrationOffset ? 'Calibrated target' : 'Two-factor table'}: +${session.targetRisePercent}% rise at this temperature`
                }
                onDecrease={() => applyDoughTemp((current) => current - 1)}
                onIncrease={() => applyDoughTemp((current) => current + 1)}
              />
              <Slider
                className="py-0"
                min={TEMP_MIN_F}
                max={TEMP_MAX_F}
                step={1}
                value={Math.round(session.endingDoughTemp)}
                onValueChange={applyDoughTemp}
                aria-label="Dough center temperature in Fahrenheit"
              />
            </div>

            <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-3 rounded-xl bg-[var(--surface-subtle)] text-center tabular-nums">
              <div>
                <div className="text-[13px] text-[var(--ink-muted)]">Target rise</div>
                <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">+{session.targetRisePercent}%</div>
              </div>
              <div>
                <div className="text-[13px] text-[var(--ink-muted)]">Vessel cutoff</div>
                <div className="text-[20px] font-display font-bold text-[var(--ink-primary)]">{cutoffMl} mL</div>
              </div>
            </div>

            <Button type="button" size="lg" className="w-full h-14" onClick={runtime.nextStep}>
              Mark tape at {cutoffMl} mL and watch rise
            </Button>
          </>
        )}

        {step === 4 && (
          <>
            {/* Live dough temp check: re-probing mid-bulk updates cutoff immediately */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Current dough temp</div>
                <div className="text-[13px] text-[var(--ink-muted)]">
                  {isCounterProof ? 'Counter proof target stays fixed' : 'Updates target rise if temp shifts'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => applyDoughTemp((current) => current - 1)}
                  aria-label="Decrease current dough temperature"
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <span className="font-semibold tabular-nums text-[20px] min-w-[3.75rem] text-center text-[var(--ink-primary)]">
                  {showTemp(session.endingDoughTemp)}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => applyDoughTemp((current) => current + 1)}
                  aria-label="Increase current dough temperature"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Kitchen air temp: saved with the finish values when bulk is cut off */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Kitchen air temp</div>
                <div className="text-[13px] text-[var(--ink-muted)]">
                  Recorded at cutoff for the log
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => setFinalAirTemp((current) => current - 1)}
                  aria-label="Decrease kitchen air temperature"
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <span className="font-semibold tabular-nums text-[20px] min-w-[3.75rem] text-center text-[var(--ink-primary)]">
                  {showTemp(session.finalAirTempF ?? session.endingDoughTemp)}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={() => setFinalAirTemp((current) => current + 1)}
                  aria-label="Increase kitchen air temperature"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Flat vs Domed (TSJ midpoint correction) */}
            <SegmentedControl<MeasureMode>
              ariaLabel="Surface measurement mode"
              size="sm"
              options={[
                { value: 'flat', label: 'Flat reading' },
                { value: 'domed', label: 'Domed (wall & crown)' },
              ]}
              value={measureMode}
              onChange={setMeasureMode}
            />

            {measureMode === 'flat' ? (
              <>
                <ReadoutRow
                  value={`${measuredMl}`}
                  unit="mL"
                  caption={`+${risePercent}% rise · target +${session.targetRisePercent}%`}
                  onDecrease={() => setMeasuredVolume((current) => current - VOLUME_STEP_ML)}
                  onIncrease={() => setMeasuredVolume((current) => current + VOLUME_STEP_ML)}
                />
                <Slider
                  className="py-0"
                  min={startVolumeMl}
                  max={Math.max(Math.round((cutoffMl * 1.15) / 25) * 25, startVolumeMl + VOLUME_STEP_ML)}
                  step={VOLUME_STEP_ML}
                  value={measuredMl}
                  onValueChange={setMeasuredVolume}
                  aria-label="Measured dough volume in millilitres"
                />
              </>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="text-[13px] font-medium text-[var(--ink-muted)] text-center">Wall low point</div>
                  <ReadoutRow
                    value={`${domeLowMl}`}
                    unit="mL"
                    caption="Where dough touches container wall"
                    onDecrease={() => setDomeLow((c) => c - VOLUME_STEP_ML)}
                    onIncrease={() => setDomeLow((c) => c + VOLUME_STEP_ML)}
                  />
                </div>
                <div className="space-y-1 pt-2 border-t border-[var(--border-hairline)]">
                  <div className="text-[13px] font-medium text-[var(--ink-muted)] text-center">Center crown apex</div>
                  <ReadoutRow
                    value={`${domeHighMl}`}
                    unit="mL"
                    caption={`Midpoint ${measuredMl} mL · +${risePercent}% rise`}
                    onDecrease={() => setDomeHigh((c) => c - VOLUME_STEP_ML)}
                    onIncrease={() => setDomeHigh((c) => c + VOLUME_STEP_ML)}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex justify-between text-[13px] tabular-nums text-[var(--ink-muted)]">
                <span>{startVolumeMl} mL</span>
                <span className={cn(cutoffProgress >= 100 && 'font-semibold text-[var(--ink-primary)]')}>
                  {Math.round(cutoffProgress)}% to cutoff
                </span>
                <span>{cutoffMl} mL</span>
              </div>
              <Progress value={cutoffProgress} className="h-2.5" />
            </div>

            {onOpenCheck && (
              <button
                type="button"
                onClick={onOpenCheck}
                className="w-full p-3 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-90 transition-opacity duration-150"
              >
                <span className="text-[13px] text-[var(--ink-secondary)]">
                  {isWarmDough
                    ? `Warm dough (${showTemp(session.endingDoughTemp)}): confirm visual signs alongside volume`
                    : 'Verify sensory readiness signs (Bulk-o-Matic)'}
                </span>
                <span className="text-[13px] font-semibold text-[var(--ink-primary)] tabular-nums shrink-0">
                  {readyCount}/{BULK_O_MATIC_CRITERIA.length} ›
                </span>
              </button>
            )}

            <Button type="button" size="lg" className="w-full h-14" onClick={commitTargetHit}>
              Cut off bulk at {measuredMl} mL
            </Button>
          </>
        )}

        {step === 5 && (
          <>
            <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed">
              Tip the dough out without deflating, round it loosely, rest uncovered on the bench, then shape and drop into a floured banneton.
            </p>
            <Button
              type="button"
              size="lg"
              variant="secondary"
              className="w-full h-12"
              onClick={() => runtime.startTimer(30, 'Bench rest')}
            >
              Start 30 min bench rest timer
            </Button>
            <Button type="button" size="lg" className="w-full h-14" onClick={runtime.nextStep}>
              {isCounterProof ? 'Shaped, start counter proof' : 'Shaped, into the fridge'}
            </Button>
          </>
        )}

        {step === 6 &&
          (isCounterProof ? (
            <>
              <ReadoutRow
                value={`${counterHours}`}
                unit="h"
                caption="Counter proof (typically 2-3 hours until poke returns slowly halfway)"
                onDecrease={() => setCounterProofHours((current) => current - 0.5)}
                onIncrease={() => setCounterProofHours((current) => current + 0.5)}
              />
              <Slider
                className="py-0"
                min={1}
                max={4.5}
                step={0.5}
                value={counterHours}
                onValueChange={setCounterProofHours}
                aria-label="Counter proof hours"
              />
              <Button
                type="button"
                size="lg"
                className="w-full h-14"
                onClick={() => runtime.startTimer(counterHours * 60, `${counterHours}h counter proof`)}
              >
                Start {counterHours} hour counter proof timer
              </Button>
            </>
          ) : (
            <>
              <ReadoutRow
                value={`${session.coldRetardHours || 14}`}
                unit="h"
                caption="8-16 hours proof similarly once core hits 39°F (4°C)"
                onDecrease={() => setRetardHours((current) => current - 1)}
                onIncrease={() => setRetardHours((current) => current + 1)}
              />
              <Slider
                className="py-0"
                min={8}
                max={20}
                step={1}
                value={session.coldRetardHours || 14}
                onValueChange={setRetardHours}
                aria-label="Cold retard hours"
              />
              <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[var(--ink-muted)]">Fridge temperature</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Decrease fridge temperature"
                      onClick={() => setFridgeTemp((current) => current - 1)}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </Button>
                    <span className="text-[15px] font-semibold tabular-nums min-w-[3.5rem] text-center text-[var(--ink-primary)]">
                      {showTemp(fridgeTempF)}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Increase fridge temperature"
                      onClick={() => setFridgeTemp((current) => current + 1)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                {fridgeTempF >= 41 && (
                  <p className="text-[13px] font-medium text-[var(--ink-primary)] bg-[var(--surface-subtle)] rounded-xl p-3">
                    Fridge above {showTemp(40)}: yeast stays active all night. Chill colder or cut bulk earlier next time.
                  </p>
                )}
              </div>
              <Button
                type="button"
                size="lg"
                className="w-full h-14"
                onClick={() => {
                  const hours = session.coldRetardHours || 14;
                  runtime.startTimer(hours * 60, `${hours}h cold retard`);
                }}
              >
                Start {session.coldRetardHours || 14} hour retard timer
              </Button>
            </>
          ))}

        {step === 7 && (
          <>
            <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] py-3 rounded-xl bg-[var(--surface-subtle)] text-center tabular-nums">
              <div>
                <div className="text-[13px] text-[var(--ink-muted)]">Preheat</div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">
                  {showTemp(session.preheatTempF || 500)}
                </div>
              </div>
              <div>
                <div className="text-[13px] text-[var(--ink-muted)]">Lid on</div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">{lidOnMin} min</div>
              </div>
              <div>
                <div className="text-[13px] text-[var(--ink-muted)]">Lid off</div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">{lidOffMin} min</div>
              </div>
            </div>
            <SegmentedControl<BakeTimerPreset>
              ariaLabel="Bake timer stage"
              size="sm"
              options={[
                { value: 'preheat', label: 'Preheat' },
                { value: 'lid-on', label: `Lid on` },
                { value: 'lid-off', label: `Lid off` },
                { value: 'cooldown', label: 'Cool' },
              ]}
              value={bakePreset}
              onChange={setBakePreset}
            />
            <Button type="button" size="lg" className="w-full h-14" onClick={startSelectedBakeTimer}>
              {bakePreset === 'preheat'
                ? 'Start 45 min Dutch oven preheat'
                : bakePreset === 'lid-on'
                  ? `Start ${lidOnMin} min lid-on timer`
                  : bakePreset === 'lid-off'
                    ? `Start ${lidOffMin} min lid-off timer`
                    : 'Start 90 min cooldown timer'}
            </Button>
          </>
        )}

        {step === 8 && (
          <div className="divide-y divide-[var(--border-hairline)] -mx-5 -my-5">
            {CRUMB_DIAGNOSIS_DATA.map((diagnosis) => {
              const isSelected = session.crumbOutcome === diagnosis.status;
              return (
                <button
                  key={diagnosis.status}
                  type="button"
                  onClick={() =>
                    setSession((prev) => ({
                      ...prev,
                      crumbOutcome: diagnosis.status as CrumbOutcome,
                    }))
                  }
                  className={cn(
                    'w-full px-5 py-3.5 text-left touch-manipulation flex items-center justify-between gap-3 cursor-pointer transition-[background-color] duration-150 first:rounded-t-2xl last:rounded-b-2xl',
                    isSelected ? 'bg-[var(--surface-subtle)]' : 'hover:bg-[var(--surface-subtle)]/50'
                  )}
                >
                  <span className="min-w-0 space-y-0.5">
                    <span className="block font-semibold text-[15px] text-[var(--ink-primary)]">{diagnosis.label}</span>
                    <span className="block text-[13px] text-[var(--ink-muted)] leading-snug">{diagnosis.remedy}</span>
                  </span>
                  {isSelected && <Check className="w-5 h-5 shrink-0 text-[var(--ink-primary)]" />}
                </button>
              );
            })}
          </div>
        )}

        {step === 9 && (
          <>
            <div className="p-4 rounded-xl bg-[var(--surface-subtle)] space-y-1.5">
              <div className="text-[13px] text-[var(--ink-muted)]">Next bake target</div>
              <div className="font-display text-[24px] font-bold tabular-nums text-[var(--ink-primary)]">
                +{session.targetRisePercent}%
                {calibrationDelta !== 0 && ` → +${nextCalibratedRise}%`}
              </div>
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                {session.crumbOutcome === 'perfect'
                  ? isCounterProof
                    ? 'Locked in. Keep this bulk target and counter proof duration next time.'
                    : 'Locked in. Plan will reuse this target at the same dough temperature.'
                  : session.crumbOutcome
                    ? isCounterProof
                      ? `Adjust bulk target ${calibrationDelta > 0 ? 'up' : 'down'} ${Math.abs(calibrationDelta)}% or tune counter proof duration next time.`
                      : `Keep everything else identical and move target ${calibrationDelta > 0 ? 'up' : 'down'} ${Math.abs(calibrationDelta)}%. Plan will apply this automatically next time.`
                    : 'Pick a crumb outcome in step 8 for calibration guidance.'}
              </p>
            </div>
            <Button type="button" size="lg" className="w-full h-14" onClick={saveBake}>
              <Save className="w-4 h-4" />
              Save bake to log
            </Button>
          </>
        )}
      </section>

      <p className="text-[13px] text-[var(--ink-muted)] px-1">{stepHint}</p>

      {/* Step navigation */}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-14 flex-1"
          disabled={step <= 1}
          onClick={runtime.prevStep}
        >
          <ChevronLeft className="w-5 h-5" />
          Back
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-14 flex-1"
          disabled={step >= TOTAL_STEPS}
          onClick={runtime.nextStep}
        >
          Next step
          <ChevronRight className="w-5 h-5" />
        </Button>
      </div>

      {session.handlingRounds.length > 0 && (
        <p className="text-[13px] text-[var(--ink-muted)] tabular-nums text-center">
          {session.handlingRounds.length} fold round{session.handlingRounds.length === 1 ? '' : 's'} logged · last at{' '}
          {session.handlingRounds[session.handlingRounds.length - 1].time}
        </p>
      )}

      {/* Two-step clear / restart bake action */}
      {(onAbandonBake || onResetBake) && (
        <div className="pt-2">
          {!confirmDiscard ? (
            <Button
              type="button"
              variant="outline"
              size="default"
              className="w-full h-11 text-[var(--ink-secondary)]"
              onClick={() => setConfirmDiscard(true)}
            >
              <RotateCcw className="w-4 h-4" />
              Clear bake &amp; start over
            </Button>
          ) : (
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold text-[var(--ink-primary)]">Start over?</span>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <p className="text-[13px] text-[var(--ink-muted)] leading-snug">
                Reset this bake to step 1 with the same recipe, or clear it and go back to Plan.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onResetBake && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="default"
                    className="h-11"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onResetBake();
                    }}
                  >
                    Reset to step 1
                  </Button>
                )}
                {onAbandonBake && (
                  <Button
                    type="button"
                    variant="default"
                    size="default"
                    className="h-11"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onAbandonBake();
                    }}
                  >
                    Clear &amp; plan new
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface ReadoutRowProps {
  value: string;
  unit: string;
  caption: string;
  onDecrease: () => void;
  onIncrease: () => void;
}

function ReadoutRow({ value, unit, caption, onDecrease, onIncrease }: ReadoutRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          size="icon-lg"
          variant="outline"
          onClick={onDecrease}
          aria-label="Decrease"
          className="shrink-0"
        >
          <Minus className="w-5 h-5" />
        </Button>
        <div className="flex-1 text-center">
          <div className="font-display text-[32px] font-bold tabular-nums leading-none text-[var(--ink-primary)]">
            {value}
            <span className="text-[15px] font-semibold text-[var(--ink-muted)] ml-1">{unit}</span>
          </div>
        </div>
        <Button
          type="button"
          size="icon-lg"
          variant="outline"
          onClick={onIncrease}
          aria-label="Increase"
          className="shrink-0"
        >
          <Plus className="w-5 h-5" />
        </Button>
      </div>
      <div className="text-[13px] text-center text-[var(--ink-muted)] tabular-nums">{caption}</div>
    </div>
  );
}
