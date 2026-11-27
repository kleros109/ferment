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
import { BakeSession, BulkFoldRound, TempUnit } from '../types';
import { calculateTargetVolume, fahrenheitToCelsius, getGuideForTemperature } from '../utils/fermentCalculations';
import { elapsedSinceMix, formatClockTime, formatDuration, formatElapsed } from '../utils/time';
import { CRUMB_DIAGNOSIS_DATA } from '../data/sourdoughData';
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

type BakeTimerPreset = 'lid-on' | 'lid-off' | 'cooldown';

interface NowScreenProps {
  session: BakeSession;
  setSession: Dispatch<SetStateAction<BakeSession>>;
  tempUnit: TempUnit;
  runtime: BakeRuntimeController;
  onSaveToLog: (session: BakeSession) => void;
  onOpenSteps: () => void;
  onOpenCheck?: () => void;
  onStartNewBake: () => void;
}

export function NowScreen({
  session,
  setSession,
  tempUnit,
  runtime,
  onSaveToLog,
  onOpenSteps,
  onOpenCheck,
  onStartNewBake,
}: NowScreenProps) {
  const [foldType, setFoldType] = useState<BulkFoldRound['type']>('Stretch and Fold');
  const [bakePreset, setBakePreset] = useState<BakeTimerPreset>('lid-on');
  const inProgress = session.status === 'in_progress';

  const [, setElapsedTick] = useState(0);
  useEffect(() => {
    if (!inProgress || runtime.timerRunning) return;
    const id = window.setInterval(() => setElapsedTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [inProgress, runtime.timerRunning]);

  const step = runtime.step;
  const startVolumeMl = session.startingVolumeMl;
  const cutoffMl = session.targetVolumeMl;
  const measuredMl = session.actualEndingVolumeMl ?? startVolumeMl;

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

  const applyDoughTemp = (next: Measurement) => {
    setSession((prev) => {
      const clamped = Math.min(
        TEMP_MAX_F,
        Math.max(TEMP_MIN_F, Math.round(typeof next === 'function' ? next(prev.endingDoughTemp) : next))
      );
      const guide = getGuideForTemperature(clamped);
      return {
        ...prev,
        endingDoughTemp: clamped,
        targetRisePercent: guide.targetRise,
        targetVolumeMl: calculateTargetVolume(prev.startingVolumeMl, guide.targetRise, 50).rounded,
      };
    });
  };

  const setRetardHours = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.coldRetardHours || 14;
      const clamped = Math.min(24, Math.max(4, Math.round(typeof next === 'function' ? next(current) : next)));
      return { ...prev, coldRetardHours: clamped };
    });
  };

  const setMeasuredVolume = (next: Measurement) => {
    setSession((prev) => {
      const current = prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
      const raw = typeof next === 'function' ? next(current) : next;
      return { ...prev, actualEndingVolumeMl: Math.max(prev.startingVolumeMl, Math.round(raw)) };
    });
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
      bulkEndTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }));
    runtime.nextStep();
  };

  const saveBake = () => {
    const completed: BakeSession = { ...session, status: 'completed' };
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

  const nextEvent =
    step === 1
      ? `Mark starting line at ${startVolumeMl} mL`
      : step === 2
        ? `Fold round ${session.handlingRounds.length + 1}, every 30 min`
        : step === 3
          ? 'Probe the center dough temperature'
          : step === 4
            ? `Watch rise toward ${cutoffMl} mL`
            : step === 5
              ? 'Preshape, then rest 25-30 min on bench'
              : step === 6
                ? `Cold retard for ${session.coldRetardHours || 14} hours`
                : step === 7
                  ? `Bake at ${showTemp(session.bakeTempF || 450)}`
                  : step === 8
                    ? 'Slice the cooled loaf and read the crumb'
                    : 'Save the bake to your log';

  const elapsedLabel = (() => {
    const elapsedMs = elapsedSinceMix(session.date, session.mixTime);
    return elapsedMs === null ? null : formatElapsed(elapsedMs);
  })();

  const lidOnMin = session.lidOnMinutes || 20;
  const lidOffMin = session.lidOffMinutes || 20;

  const startSelectedBakeTimer = () => {
    if (bakePreset === 'lid-on') {
      runtime.startTimer(lidOnMin, 'Bake: lid on (steam)');
    } else if (bakePreset === 'lid-off') {
      runtime.startTimer(lidOffMin, 'Bake: lid off (crust)');
    } else {
      runtime.startTimer(90, 'Cooling (wait before slicing)');
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Step header */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[24px] sm:text-[28px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
              {BAKE_STEPS[step - 1].title}
            </h1>
            <p className="text-[13px] text-[var(--ink-muted)] tabular-nums mt-0.5">
              Step {step} of {TOTAL_STEPS}
              {elapsedLabel ? ` · ${elapsedLabel} since mix` : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 pt-1">
            {onOpenCheck && (
              <button
                type="button"
                onClick={onOpenCheck}
                className="text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer py-1"
              >
                Ready?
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
            <ReadoutRow
              value={`${startVolumeMl}`}
              unit="mL"
              caption={`${session.totalFlourWeight} g flour is roughly ${Math.round(session.totalFlourWeight * 1.5)} mL`}
              onDecrease={() => setStartingVolume((current) => current - VOLUME_STEP_ML)}
              onIncrease={() => setStartingVolume((current) => current + VOLUME_STEP_ML)}
            />
            <Slider
              className="py-0"
              min={250}
              max={Math.max(1500, Math.round((startVolumeMl * 1.3) / 25) * 25)}
              step={VOLUME_STEP_ML}
              value={startVolumeMl}
              onValueChange={setStartingVolume}
              aria-label="Marked starting volume in millilitres"
            />
            <Button
              type="button"
              size="lg"
              className="w-full h-14"
              onClick={() => {
                runtime.startTimer(30, 'Next stretch & fold');
                runtime.nextStep();
              }}
            >
              Bulk started, begin folds
            </Button>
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
              caption={`Target rise +${session.targetRisePercent}%, cutoff ${cutoffMl} mL`}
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
            <ReadoutRow
              value={`${tempUnit === 'F' ? session.endingDoughTemp : fahrenheitToCelsius(session.endingDoughTemp)}`}
              unit={`°${tempUnit}`}
              caption={`Two-factor table: +${session.targetRisePercent}% rise at this temperature`}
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
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Mark the container at {cutoffMl} mL with tape before the dough rises past it.
            </p>
          </>
        )}

        {step === 4 && (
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
              Shaped, into the fridge
            </Button>
          </>
        )}

        {step === 6 && (
          <>
            <ReadoutRow
              value={`${session.coldRetardHours || 14}`}
              unit="h"
              caption={`Fridge at ${showTemp(session.fridgeTempF || 39)}`}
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
        )}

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
              options={[
                { value: 'lid-on', label: `Lid on (${lidOnMin}m)` },
                { value: 'lid-off', label: `Lid off (${lidOffMin}m)` },
                { value: 'cooldown', label: 'Cooldown (90m)' },
              ]}
              value={bakePreset}
              onChange={setBakePreset}
            />
            <Button type="button" size="lg" className="w-full h-14" onClick={startSelectedBakeTimer}>
              {bakePreset === 'lid-on'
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
                      crumbOutcome: diagnosis.status as BakeSession['crumbOutcome'],
                    }))
                  }
                  className={cn(
                    'w-full px-5 py-4 text-left touch-manipulation flex items-center justify-between gap-3 cursor-pointer transition-[background-color] duration-150 first:rounded-t-2xl last:rounded-b-2xl',
                    isSelected ? 'bg-[var(--surface-subtle)]' : 'hover:bg-[var(--surface-subtle)]/50'
                  )}
                >
                  <span className="min-w-0 space-y-1">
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
                {session.crumbOutcome === 'underproofed' && ` → +${session.targetRisePercent + 10}%`}
                {session.crumbOutcome === 'overproofed' && ` → +${Math.max(20, session.targetRisePercent - 10)}%`}
              </div>
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                {session.crumbOutcome === 'perfect'
                  ? 'Locked in. Repeat these same conditions next time.'
                  : session.crumbOutcome
                    ? `Keep everything else identical and move the target ${session.crumbOutcome === 'underproofed' ? 'up' : 'down'} 10%.`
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

      <p className="text-[13px] text-[var(--ink-muted)] px-1">{BAKE_STEPS[step - 1].hint}</p>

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
