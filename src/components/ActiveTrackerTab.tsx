import { useState, useEffect, Dispatch, SetStateAction } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  ChevronRight,
  Save,
  Plus,
  Minus,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Check,
  Clock,
} from 'lucide-react';
import { BakeSession, BulkFoldRound, TempUnit } from '../types';
import { BakeRuntimeController, BAKE_STEPS, TOTAL_STEPS } from '../hooks/useBakeRuntime';
import {
  fahrenheitToCelsius,
  calculateTargetVolume,
  calculateDomeVolume,
  getCalibrationDelta,
  getCalibratedTargetRise,
  resolveTargetRiseForDoughTemp,
} from '../utils/fermentCalculations';
import { CRUMB_DIAGNOSIS_DATA } from '../data/sourdoughData';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Progress } from './ui/progress';
import { Input } from './ui/input';
import { SegmentedControl } from './ui/segmented-control';

interface ActiveTrackerTabProps {
  session: BakeSession;
  setSession: Dispatch<SetStateAction<BakeSession>>;
  logs?: BakeSession[];
  tempUnit: TempUnit;
  runtime: BakeRuntimeController;
  onSaveToLog: (session: BakeSession) => void;
  onOpenBulkOMatic: () => void;
  onStartNewBake?: () => void;
  onResetBake?: () => void;
  onAbandonBake?: () => void;
}

type TimerQuickPreset = 'fold' | 'rest' | 'steam';

function toHHMM(d: Date): string {
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function toTimeInputValue(clockStr?: string): string {
  if (!clockStr) return '';
  const m = /^(\d{1,2}):(\d{2})(?:\s*([AP])\.?\s*M\.?)?$/i.exec(clockStr.trim());
  if (!m) return '';
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (minutes > 59) return '';
  if (m[3]) {
    if (hours < 1 || hours > 12) return '';
    hours = (hours % 12) + (m[3].toUpperCase() === 'P' ? 12 : 0);
  } else if (hours > 23) {
    return '';
  }
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

function clampDomeVolumes(prev: BakeSession): BakeSession {
  const minVol = Math.max(100, prev.startingVolumeMl);
  const nextLow = Math.max(minVol, prev.domeLowPointMl ?? minVol);
  const nextHigh = Math.max(nextLow, prev.domeHighPointMl ?? nextLow);
  return {
    ...prev,
    isDomed: true,
    domeLowPointMl: nextLow,
    domeHighPointMl: nextHigh,
    actualEndingVolumeMl: calculateDomeVolume(nextLow, nextHigh),
  };
}

export function ActiveTrackerTab({
  session,
  setSession,
  logs = [],
  tempUnit,
  runtime,
  onSaveToLog,
  onOpenBulkOMatic,
  onStartNewBake,
  onResetBake,
  onAbandonBake,
}: ActiveTrackerTabProps) {
  const currentStep = runtime.step;
  const setCurrentStep = runtime.setStep;

  const [roundType, setRoundType] = useState<'Stretch and Fold' | 'Coil Fold'>('Stretch and Fold');
  const [roundTempF, setRoundTempF] = useState<number>(session.endingDoughTemp || 75);
  const [saltTempF, setSaltTempF] = useState<number>(session.saltDoughTempF ?? session.endingDoughTemp ?? 75);
  const [roundNote, setRoundNote] = useState<string>('');
  const [quickPreset, setQuickPreset] = useState<TimerQuickPreset>('fold');
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const domeLow = session.domeLowPointMl ?? session.actualEndingVolumeMl ?? session.startingVolumeMl;
  const domeHigh = session.domeHighPointMl ?? Math.max(domeLow, session.actualEndingVolumeMl ?? session.startingVolumeMl);
  const currentCheckVolume = session.isDomed
    ? calculateDomeVolume(domeLow, domeHigh)
    : session.actualEndingVolumeMl ?? session.startingVolumeMl;
  const [showCoolingCurve, setShowCoolingCurve] = useState<boolean>(false);

  useEffect(() => {
    if (session.endingDoughTemp) {
      setRoundTempF(session.endingDoughTemp);
    }
  }, [session.endingDoughTemp]);

  const handleAddFoldRound = () => {
    const safeTempF = Math.min(95, Math.max(55, Math.round(roundTempF || session.endingDoughTemp || 75)));
    setRoundTempF(safeTempF);
    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newRound: BulkFoldRound = {
      id: Date.now().toString(),
      roundNumber: session.handlingRounds.length + 1,
      time: nowStr,
      type: roundType,
      doughTemp: safeTempF,
      notes: roundNote.trim() || undefined,
    };
    setSession((prev) => {
      if (prev.proofMode === 'counter') {
        return {
          ...prev,
          handlingRounds: [...prev.handlingRounds, newRound],
          endingDoughTemp: safeTempF,
        };
      }
      const resolved = resolveTargetRiseForDoughTemp(logs, safeTempF, prev.calibrationOffsetPercent ?? 0);
      const targetCalc = calculateTargetVolume(prev.startingVolumeMl, resolved.targetRise, 50);
      return {
        ...prev,
        handlingRounds: [...prev.handlingRounds, newRound],
        endingDoughTemp: safeTempF,
        targetRisePercent: resolved.targetRise,
        targetVolumeMl: targetCalc.rounded,
        calibrationOffsetPercent: resolved.offsetFromTable,
      };
    });
    setRoundNote('');
    runtime.startTimer(30, `Round ${newRound.roundNumber + 1} fold`);
  };

  // Update target rise based on measured temperature (fridge cold retard only, preserving calibration)
  const handleUpdateDoughTemp = (newTempF: number) => {
    setSession((prev) => {
      if (prev.proofMode === 'counter') {
        return { ...prev, endingDoughTemp: newTempF };
      }
      const resolved = resolveTargetRiseForDoughTemp(logs, newTempF, prev.calibrationOffsetPercent ?? 0);
      const targetCalc = calculateTargetVolume(prev.startingVolumeMl, resolved.targetRise, 50);
      return {
        ...prev,
        endingDoughTemp: newTempF,
        targetRisePercent: resolved.targetRise,
        targetVolumeMl: targetCalc.rounded,
        calibrationOffsetPercent: resolved.offsetFromTable,
      };
    });
  };

  const applyQuickPreset = (preset: TimerQuickPreset) => {
    setQuickPreset(preset);
    if (preset === 'fold') runtime.startTimer(30, 'Stretch & fold (30m)');
    else if (preset === 'rest') runtime.startTimer(25, 'Bench rest (25m)');
    else runtime.startTimer(20, 'Bake steam (20m)');
  };

  const stepsList = BAKE_STEPS.map((step, index) => ({ num: index + 1, title: step.title }));

  const renderTimerCard = () => (
    <Card className="border-[var(--border-strong)]">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
            Interval timer
          </h2>
          <span className="text-[13px] text-[var(--ink-muted)] truncate max-w-[160px]">{runtime.timerLabel}</span>
        </div>

        <div className="py-3 text-center rounded-xl bg-[var(--surface-subtle)] font-display text-[36px] font-bold tabular-nums tracking-[-0.03em] text-[var(--ink-primary)]">
          {runtime.remainingLabel}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            onClick={runtime.toggleTimer}
            variant={runtime.timerRunning ? 'secondary' : 'default'}
            className="flex-1"
          >
            {runtime.timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {runtime.timerRunning ? 'Pause timer' : 'Start timer'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={runtime.resetTimer}
            aria-label="Reset interval timer"
            title="Reset interval timer"
          >
            <RotateCcw className="w-4 h-4" />
          </Button>
        </div>

        <SegmentedControl<TimerQuickPreset>
          ariaLabel="Timer quick presets"
          size="sm"
          options={[
            { value: 'fold', label: '30m fold' },
            { value: 'rest', label: '25m rest' },
            { value: 'steam', label: '20m steam' },
          ]}
          value={quickPreset}
          onChange={applyQuickPreset}
        />
      </CardContent>
    </Card>
  );

  if (session.status !== 'in_progress') {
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
        {onStartNewBake && (
          <Button type="button" size="lg" className="w-full" onClick={onStartNewBake}>
            Plan a bake
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
              {session.title || 'Sourdough country loaf'}
            </h1>
            <p className="text-[15px] text-[var(--ink-muted)] mt-1 tabular-nums">
              Started {session.date} at {session.mixTime} · {session.totalFlourWeight} g flour · {session.calculatedHydration}% hydration
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] rounded-xl bg-[var(--surface-card)] border border-[var(--border-hairline)] py-2.5 px-2 text-center tabular-nums shrink-0">
            <div className="px-3">
              <div className="text-[13px] text-[var(--ink-muted)]">Dough</div>
              <div className="text-[15px] font-semibold text-[var(--ink-primary)]">
                {tempUnit === 'F' ? `${session.endingDoughTemp}°F` : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
              </div>
            </div>
            <div className="px-3">
              <div className="text-[13px] text-[var(--ink-muted)]">Rise</div>
              <div className="text-[15px] font-semibold text-[var(--ink-primary)]">+{session.targetRisePercent}%</div>
            </div>
            <div className="px-3">
              <div className="text-[13px] text-[var(--ink-muted)]">Cutoff</div>
              <div className="text-[15px] font-semibold text-[var(--ink-primary)]">{session.targetVolumeMl} mL</div>
            </div>
          </div>
        </div>

        {/* Mobile step selector */}
        <div className="md:hidden space-y-2.5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentStep <= 1}
              onClick={runtime.prevStep}
              aria-label="Previous step"
            >
              <ChevronLeft className="w-4 h-4" />
              Prev
            </Button>
            <div className="relative flex-1">
              <select
                value={currentStep}
                onChange={(e) => setCurrentStep(Number(e.target.value))}
                aria-label="Select baking step"
                className="w-full appearance-none bg-[var(--surface-card)] text-[var(--ink-primary)] font-semibold text-[13px] h-9 px-3 pr-8 rounded-lg border border-[var(--border-hairline)] cursor-pointer"
              >
                {stepsList.map((st) => (
                  <option key={st.num} value={st.num}>
                    {st.num}. {st.title}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] w-4 h-4" />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={currentStep >= TOTAL_STEPS}
              onClick={runtime.nextStep}
              aria-label="Next step"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <Progress value={(currentStep / TOTAL_STEPS) * 100} className="h-1.5" />
        </div>

        {/* Desktop 9-step strip */}
        <div className="hidden md:block overflow-x-auto no-scrollbar pb-1">
          <div className="flex items-center min-w-max gap-1.5">
            {stepsList.map((st) => {
              const isCurrent = currentStep === st.num;
              const isPast = currentStep > st.num;
              return (
                <button
                  key={st.num}
                  type="button"
                  onClick={() => setCurrentStep(st.num)}
                  className={`flex items-center gap-1.5 px-3 h-9 rounded-lg text-[13px] cursor-pointer transition-[background-color,color] duration-150 ${
                    isCurrent
                      ? 'bg-amber-600 text-white dark:text-stone-950 font-semibold'
                      : isPast
                        ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-medium'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]/60 font-medium'
                  }`}
                >
                  <span className="tabular-nums">{isPast ? '✓' : `${st.num}.`}</span>
                  <span>{st.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile timer */}
      <div className="block lg:hidden">{renderTimerCard()}</div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active step worksheet */}
        <div className="lg:col-span-8">
          {currentStep === 1 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    1. Mix, 30 min fermentolyse, and add salt
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    Mix flour, water, and starter first (starting the bulk clock). Rest 30 minutes, then mix in {session.saltWeight} g salt.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[var(--border-hairline)]">
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      Mix started time
                    </label>
                    <Input
                      type="time"
                      value={toTimeInputValue(session.mixTime)}
                      onChange={(e) => setSession((prev) => ({ ...prev, mixTime: e.target.value }))}
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      Salt added time
                    </label>
                    <Input
                      type="time"
                      value={toTimeInputValue(session.saltAddedTime)}
                      onChange={(e) => setSession((prev) => ({ ...prev, saltAddedTime: e.target.value || undefined }))}
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      Dough temp at salt (°{tempUnit})
                    </label>
                    <Input
                      type="number"
                      step={tempUnit === 'F' ? 1 : 0.5}
                      value={tempUnit === 'F' ? saltTempF : fahrenheitToCelsius(saltTempF)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        const tempF = tempUnit === 'F' ? val : Math.round(val * 1.8 + 32);
                        setSaltTempF(tempF);
                        setSession((prev) => ({ ...prev, saltDoughTempF: tempF }));
                      }}
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      Starting volume (mL)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          const val = Math.max(100, session.startingVolumeMl - 25);
                          const targetCalc = calculateTargetVolume(val, session.targetRisePercent, 50);
                          setSession((prev) => ({ ...prev, startingVolumeMl: val, targetVolumeMl: targetCalc.rounded }));
                        }}
                        aria-label="Decrease starting volume"
                      >
                        <Minus className="w-4 h-4" />
                      </Button>
                      <Input
                        type="number"
                        min={100}
                        max={5000}
                        value={session.startingVolumeMl}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10) || 0;
                          const targetCalc = calculateTargetVolume(val, session.targetRisePercent, 50);
                          setSession((prev) => ({ ...prev, startingVolumeMl: val, targetVolumeMl: targetCalc.rounded }));
                        }}
                        onBlur={() => {
                          setSession((prev) => {
                            const clamped = Math.min(5000, Math.max(100, prev.startingVolumeMl || 100));
                            if (clamped === prev.startingVolumeMl) return prev;
                            const targetCalc = calculateTargetVolume(clamped, prev.targetRisePercent, 50);
                            return { ...prev, startingVolumeMl: clamped, targetVolumeMl: targetCalc.rounded };
                          });
                        }}
                        className="text-center font-semibold tabular-nums"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          const val = session.startingVolumeMl + 25;
                          const targetCalc = calculateTargetVolume(val, session.targetRisePercent, 50);
                          setSession((prev) => ({ ...prev, startingVolumeMl: val, targetVolumeMl: targetCalc.rounded }));
                        }}
                        aria-label="Increase starting volume"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                <p className="text-[13px] text-[var(--ink-muted)]">
                  Rule of thumb: 500 g flour at 75% hydration starts near 750 mL (~1.5× dry flour weight).
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => runtime.startTimer(30, 'Fermentolyse: add salt')}
                  >
                    Start 30m fermentolyse timer
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(2)}>
                    Continue to folds
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 2 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    2. Build strength with folds
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    Log 3 to 5 fold rounds spaced 30 minutes apart. Take dough temperature on your final round.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[13px] font-semibold text-[var(--ink-muted)] tabular-nums">
                    Completed rounds ({session.handlingRounds.length})
                  </div>
                  {session.handlingRounds.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[var(--surface-subtle)] text-[15px] text-[var(--ink-muted)]">
                      No fold rounds recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
                      {session.handlingRounds.map((rd) => (
                        <div key={rd.id} className="py-3 flex items-center justify-between gap-3 text-[15px]">
                          <div>
                            <span className="font-semibold text-[var(--ink-primary)]">
                              Round {rd.roundNumber}: {rd.type}
                            </span>
                            {rd.notes && <span className="text-[13px] text-[var(--ink-muted)] ml-2">{rd.notes}</span>}
                          </div>
                          <div className="text-[13px] text-[var(--ink-muted)] tabular-nums shrink-0">
                            {rd.time}
                            {rd.doughTemp
                              ? ` · ${tempUnit === 'F' ? `${rd.doughTemp}°F` : `${fahrenheitToCelsius(rd.doughTemp)}°C`}`
                              : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[var(--surface-subtle)] space-y-3.5">
                  <div className="text-[15px] font-semibold text-[var(--ink-primary)]">
                    Log fold round {session.handlingRounds.length + 1}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[13px] text-[var(--ink-muted)] block mb-1">Technique</label>
                      <select
                        value={roundType}
                        onChange={(e) => setRoundType(e.target.value as 'Stretch and Fold' | 'Coil Fold')}
                        className="w-full h-10 px-3 border border-[var(--border-hairline)] rounded-xl text-[15px] bg-[var(--surface-card)] text-[var(--ink-primary)]"
                      >
                        <option value="Stretch and Fold">Stretch and fold</option>
                        <option value="Coil Fold">Coil fold</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[13px] text-[var(--ink-muted)] block mb-1">
                        Probe temp (°{tempUnit})
                      </label>
                      <Input
                        type="number"
                        min={tempUnit === 'F' ? 55 : 13}
                        max={tempUnit === 'F' ? 95 : 35}
                        step={tempUnit === 'F' ? 1 : 0.5}
                        value={tempUnit === 'F' ? roundTempF : fahrenheitToCelsius(roundTempF)}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (Number.isNaN(val)) {
                            setRoundTempF(0);
                            return;
                          }
                          setRoundTempF(tempUnit === 'F' ? val : Math.round(val * 1.8 + 32));
                        }}
                        onBlur={() => {
                          setRoundTempF((cur) => Math.min(95, Math.max(55, Math.round(cur || session.endingDoughTemp || 75))));
                        }}
                        className="tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[13px] text-[var(--ink-muted)] block mb-1">Notes</label>
                      <Input
                        type="text"
                        placeholder="Tension, feel"
                        value={roundNote}
                        onChange={(e) => setRoundNote(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button type="button" variant="secondary" onClick={handleAddFoldRound} className="bg-[var(--surface-card)]">
                    <Plus className="w-4 h-4" />
                    Record round and start 30m timer
                  </Button>
                </div>

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(1)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(3)}>
                    Set temperature cutoff
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 3 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    3. Measure dough temperature and lock cutoff
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    Immediately after your last fold, probe the center of the dough.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[var(--border-hairline)]">
                  <span className="text-[15px] font-semibold text-[var(--ink-primary)]">Center dough temperature</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => handleUpdateDoughTemp(Math.max(60, session.endingDoughTemp - 1))}
                      aria-label="Decrease dough temperature"
                    >
                      <Minus className="w-4 h-4" />
                    </Button>
                    <div className="min-w-[110px] text-center font-display text-[24px] font-bold tabular-nums text-[var(--ink-primary)]">
                      {tempUnit === 'F' ? `${session.endingDoughTemp}°F` : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => handleUpdateDoughTemp(Math.min(86, session.endingDoughTemp + 1))}
                      aria-label="Increase dough temperature"
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-4 rounded-xl bg-[var(--surface-subtle)] text-center tabular-nums">
                  <div>
                    <div className="text-[13px] text-[var(--ink-muted)]">Target rise</div>
                    <div className="font-display text-[24px] font-bold text-[var(--ink-primary)]">+{session.targetRisePercent}%</div>
                  </div>
                  <div>
                    <div className="text-[13px] text-[var(--ink-muted)]">Vessel cutoff mark</div>
                    <div className="font-display text-[24px] font-bold text-[var(--ink-primary)]">{session.targetVolumeMl} mL</div>
                  </div>
                </div>

                <p className="text-[15px] text-[var(--ink-secondary)]">
                  Mark your container with tape or a dry-erase line at <strong className="tabular-nums">{session.targetVolumeMl} mL</strong>.
                </p>

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(2)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(4)}>
                    Monitor rise
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 4 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                      4. Watch the rise and check dome midpoint
                    </h2>
                    <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                      Watch the dough, not the clock. Bulk ends when volume reaches {session.targetVolumeMl} mL.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenBulkOMatic}
                    className="text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline-offset-4 hover:underline cursor-pointer"
                  >
                    Open 9-sign readiness check ›
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-hairline)]">
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      Low point at wall (mL)
                    </label>
                    <Input
                      type="number"
                      min={session.startingVolumeMl}
                      value={domeLow}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10) || 0;
                        setSession((prev) => {
                          const hi = prev.domeHighPointMl ?? prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
                          return {
                            ...prev,
                            isDomed: true,
                            domeLowPointMl: val,
                            domeHighPointMl: hi,
                            actualEndingVolumeMl: calculateDomeVolume(val, Math.max(val, hi)),
                          };
                        });
                      }}
                      onBlur={() => setSession(clampDomeVolumes)}
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      High point at dome apex (mL)
                    </label>
                    <Input
                      type="number"
                      min={domeLow}
                      value={domeHigh}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10) || 0;
                        setSession((prev) => {
                          const lo = prev.domeLowPointMl ?? prev.actualEndingVolumeMl ?? prev.startingVolumeMl;
                          return {
                            ...prev,
                            isDomed: true,
                            domeLowPointMl: lo,
                            domeHighPointMl: val,
                            actualEndingVolumeMl: calculateDomeVolume(Math.min(lo, val), val),
                          };
                        });
                      }}
                      onBlur={() => setSession(clampDomeVolumes)}
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                      Kitchen air temp at cutoff (°{tempUnit})
                    </label>
                    <Input
                      type="number"
                      step={tempUnit === 'F' ? 1 : 0.5}
                      placeholder="Optional"
                      value={
                        session.finalAirTempF === undefined
                          ? ''
                          : tempUnit === 'F'
                            ? session.finalAirTempF
                            : fahrenheitToCelsius(session.finalAirTempF)
                      }
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setSession((prev) => ({
                          ...prev,
                          finalAirTempF: Number.isNaN(val)
                            ? undefined
                            : tempUnit === 'F'
                              ? val
                              : Math.round(val * 1.8 + 32),
                        }));
                      }}
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[var(--surface-subtle)] space-y-2.5 tabular-nums">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13px] text-[var(--ink-muted)]">Calculated midpoint volume</span>
                    <span className="font-display text-[20px] font-bold text-[var(--ink-primary)]">{currentCheckVolume} mL</span>
                  </div>
                  {session.targetVolumeMl > session.startingVolumeMl && (
                    <>
                      <Progress
                        value={Math.min(
                          100,
                          Math.max(
                            0,
                            ((currentCheckVolume - session.startingVolumeMl) /
                              (session.targetVolumeMl - session.startingVolumeMl)) *
                              100
                          )
                        )}
                        className="h-2"
                      />
                      <div className="flex justify-between text-[13px] text-[var(--ink-muted)]">
                        <span>Start {session.startingVolumeMl} mL</span>
                        <span>Target {session.targetVolumeMl} mL</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(3)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const now = toHHMM(new Date());
                      setSession((prev) => ({
                        ...prev,
                        actualEndingVolumeMl: currentCheckVolume,
                        bulkEndTime: now,
                      }));
                      setCurrentStep(5);
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Cut off bulk and shape
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 5 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    5. Preshape and rest on the bench
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    Bulk ended at {session.bulkEndTime || 'now'}. Preshape gently, rest 25-30 minutes uncovered, then shape.
                  </p>
                </div>

                <ul className="list-disc pl-5 space-y-1.5 text-[15px] text-[var(--ink-secondary)] max-w-[65ch]">
                  <li>Tip dough onto a lightly floured surface without deflating.</li>
                  <li>Round loosely into a boule and rest uncovered for 25-30 minutes.</li>
                  <li>Perform final shaping and transfer into a floured banneton.</li>
                </ul>

                <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-hairline)]">
                  <span className="text-[15px] text-[var(--ink-secondary)]">Bench rest interval</span>
                  <Button type="button" variant="secondary" size="sm" onClick={() => runtime.startTimer(30, 'Bench rest')}>
                    Start 30m timer
                  </Button>
                </div>

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(4)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(6)}>
                    {session.proofMode === 'counter' ? 'Continue to counter proof' : 'Continue to cold retard'}
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 6 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                {session.proofMode === 'counter' ? (
                  <>
                    <div>
                      <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        6. Counter final proof
                      </h2>
                      <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                        Proof shaped dough on the counter for 2 to 3 hours until a light poke springs back slowly halfway.
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[var(--border-hairline)]">
                      <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                        Counter proof duration (hours)
                      </label>
                      <Input
                        type="number"
                        step={0.5}
                        min={1}
                        max={4.5}
                        value={session.counterProofHours ?? 2.5}
                        onChange={(e) =>
                          setSession((prev) => ({ ...prev, counterProofHours: parseFloat(e.target.value) || 2.5 }))
                        }
                        className="tabular-nums max-w-[180px]"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        6. Cold retard in the fridge
                      </h2>
                      <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                        Cover the banneton and chill 8-16 hours at 37-39°F (3-4°C).
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border-hairline)]">
                      <div>
                        <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                          Retard duration (hours)
                        </label>
                        <Input
                          type="number"
                          value={session.coldRetardHours || 14}
                          onChange={(e) => setSession((prev) => ({ ...prev, coldRetardHours: parseInt(e.target.value) || 12 }))}
                          className="tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                          Fridge temperature (°{tempUnit})
                        </label>
                        <Input
                          type="number"
                          step={tempUnit === 'F' ? 1 : 0.5}
                          value={tempUnit === 'F' ? session.fridgeTempF || 39 : fahrenheitToCelsius(session.fridgeTempF || 39)}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 4;
                            setSession((prev) => ({
                              ...prev,
                              fridgeTempF: tempUnit === 'F' ? Math.round(val) : Math.round(val * 1.8 + 32),
                            }));
                          }}
                          className="tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowCoolingCurve(!showCoolingCurve)}
                        className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <span>Why 8-16 hours works the same</span>
                        {showCoolingCurve ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                      {showCoolingCurve && (
                        <p className="mt-2 text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[65ch]">
                          Warm shaped dough takes 8 to 10 hours to cool to 39°F (4°C). Once the core reaches 39°F, yeast
                          fermentation pauses, so 10 hours and 14 hours proof almost identically.
                        </p>
                      )}
                    </div>
                  </>
                )}

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(5)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(7)}>
                    Ready to bake
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 7 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    7. Preheat, score, and bake
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    {session.proofMode === 'counter'
                      ? 'Preheat the Dutch oven 30-45 minutes before scoring and loading the proofed loaf.'
                      : 'Preheat the Dutch oven 30-45 minutes, then bake cold straight from the fridge.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)] rounded-xl bg-[var(--surface-subtle)] text-center tabular-nums">
                  <div className="p-4">
                    <div className="text-[13px] text-[var(--ink-muted)]">Preheat Dutch oven</div>
                    <div className="font-display text-[20px] font-bold text-[var(--ink-primary)] mt-0.5">
                      {tempUnit === 'F' ? `${session.preheatTempF || 500}°F` : `${fahrenheitToCelsius(session.preheatTempF || 500)}°C`}
                    </div>
                    <div className="text-[13px] text-[var(--ink-muted)] mt-0.5">30-45 min</div>
                  </div>
                  <div className="p-4">
                    <div className="text-[13px] text-[var(--ink-muted)]">Lid on (steam)</div>
                    <div className="font-display text-[20px] font-bold text-[var(--ink-primary)] mt-0.5">
                      {tempUnit === 'F' ? `${session.bakeTempF || 450}°F` : `${fahrenheitToCelsius(session.bakeTempF || 450)}°C`} ·{' '}
                      {session.lidOnMinutes || 20} min
                    </div>
                    <div className="text-[13px] text-[var(--ink-muted)] mt-0.5">Oven spring</div>
                  </div>
                  <div className="p-4">
                    <div className="text-[13px] text-[var(--ink-muted)]">Lid off (crust)</div>
                    <div className="font-display text-[20px] font-bold text-[var(--ink-primary)] mt-0.5">
                      {tempUnit === 'F' ? `${session.bakeTempF || 450}°F` : `${fahrenheitToCelsius(session.bakeTempF || 450)}°C`} ·{' '}
                      {session.lidOffMinutes || 20} min
                    </div>
                    <div className="text-[13px] text-[var(--ink-muted)] mt-0.5">Deep mahogany crust</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => runtime.startTimer(45, 'Preheat Dutch oven')}>
                    Start 45m preheat
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => runtime.startTimer(session.lidOnMinutes || 20, 'Bake: lid on (steam)')}>
                    Start {session.lidOnMinutes || 20}m lid on
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => runtime.startTimer(session.lidOffMinutes || 20, 'Bake: lid off (crust)')}>
                    Start {session.lidOffMinutes || 20}m lid off
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={() => runtime.startTimer(90, 'Cooling (wait before slicing)')}>
                    Start 90m cooldown
                  </Button>
                </div>

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(6)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(8)}>
                    Read the crumb
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 8 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    8. Assess the cooled crumb
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    Wait 90 minutes before slicing through the center, then select what matches your loaf.
                  </p>
                </div>

                <div className="divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
                  {CRUMB_DIAGNOSIS_DATA.map((diag) => {
                    const isSelected = session.crumbOutcome === diag.status;
                    return (
                      <button
                        key={diag.status}
                        type="button"
                        onClick={() =>
                          setSession((prev) => ({ ...prev, crumbOutcome: diag.status as BakeSession['crumbOutcome'] }))
                        }
                        className={`w-full py-4 px-3 text-left flex items-start justify-between gap-3 cursor-pointer transition-[background-color] duration-150 ${
                          isSelected ? 'bg-[var(--surface-subtle)]' : 'hover:bg-[var(--surface-subtle)]/50'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="text-[15px] font-semibold text-[var(--ink-primary)]">{diag.label}</div>
                          <p className="text-[13px] text-[var(--ink-muted)] leading-snug">{diag.rootCause}</p>
                          <div className="text-[13px] font-medium text-[var(--ink-secondary)]">Remedy: {diag.remedy}</div>
                        </div>
                        {isSelected && <Check className="w-5 h-5 shrink-0 text-[var(--ink-primary)] mt-0.5" />}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="text-[13px] font-semibold text-[var(--ink-primary)] block mb-1.5">
                    Crumb and flavor notes
                  </label>
                  <textarea
                    rows={3}
                    value={session.crumbNotes || ''}
                    onChange={(e) => setSession((prev) => ({ ...prev, crumbNotes: e.target.value }))}
                    placeholder="Bubble structure, softness, ear height, crust blistering, acidity..."
                    className="w-full px-3.5 py-2.5 border border-[var(--border-hairline)] rounded-xl text-[15px] bg-[var(--surface-card)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                  />
                </div>

                <div className="flex justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(7)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button type="button" onClick={() => setCurrentStep(9)}>
                    Calibrate next bake
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {currentStep === 9 && (
            <Card>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    9. Calibrate for your next bake
                  </h2>
                  <p className="text-[15px] text-[var(--ink-muted)] mt-1">
                    Keep flour, water, and dough temperature identical and adjust only the target rise.
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-[var(--surface-subtle)] space-y-2">
                  <div className="text-[13px] text-[var(--ink-muted)]">Recommended next target</div>

                  {session.crumbOutcome === 'perfect' && (
                    <>
                      <div className="font-display text-[24px] font-bold tabular-nums text-[var(--ink-primary)]">
                        {session.targetRisePercent}% (locked in)
                      </div>
                      <p className="text-[15px] text-[var(--ink-secondary)] max-w-[60ch]">
                        You hit the sweet spot for this formula and temperature. Plan will reuse this target next time.
                      </p>
                    </>
                  )}

                  {session.crumbOutcome && session.crumbOutcome !== 'perfect' && (() => {
                    const delta = getCalibrationDelta(session.crumbOutcome);
                    const nextRise = getCalibratedTargetRise(session.targetRisePercent, session.crumbOutcome);
                    return (
                      <>
                        <div className="font-display text-[24px] font-bold tabular-nums text-[var(--ink-primary)]">
                          {session.targetRisePercent}% → {nextRise}% ({delta > 0 ? `+${delta}%` : `${delta}%`})
                        </div>
                        <p className="text-[15px] text-[var(--ink-secondary)] max-w-[60ch]">
                          {delta > 0 ? 'Raise' : 'Lower'} your target rise by {Math.abs(delta)}% next time at{' '}
                          {tempUnit === 'F' ? `${session.endingDoughTemp}°F` : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}.
                          {delta < 0 ? ' Confirm your fridge stays at 39°F (4°C) or cooler.' : ''}
                        </p>
                      </>
                    );
                  })()}

                  {!session.crumbOutcome && (
                    <p className="text-[15px] text-[var(--ink-muted)]">
                      Select a crumb outcome in step 8 to receive calibration advice.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--border-hairline)]">
                  <Button type="button" variant="ghost" onClick={() => setCurrentStep(8)}>
                    <ChevronLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => {
                      const completed: BakeSession = {
                        ...session,
                        calibrationAdjustmentPercent: getCalibrationDelta(session.crumbOutcome),
                        status: 'completed',
                      };
                      setSession(completed);
                      onSaveToLog(completed);
                    }}
                  >
                    <Save className="w-4 h-4" />
                    Save bake to log
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Desktop timer & principle note */}
        <div className="hidden lg:block lg:col-span-4 space-y-4">
          {renderTimerCard()}

          <Card className="p-5 space-y-2.5">
            <h3 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
              Why warm dough stops early
            </h3>
            <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed">
              Total fermentation equals bulk fermentation plus cold retard fermentation. Warm dough keeps fermenting for
              8-10 hours while chilling in the fridge, so it stops at 30-40% rise instead of 75-100%.
            </p>
            <div className="text-[13px] text-[var(--ink-muted)] pt-2 border-t border-[var(--border-hairline)]">
              Tom Cucuzza, The Sourdough Journey (2024)
            </div>
          </Card>
        </div>
      </div>

      {session.status === 'in_progress' && (onResetBake || onAbandonBake) && (
        <div className="pt-2 border-t border-[var(--border-hairline)]">
          {!confirmClear ? (
            <Button
              type="button"
              variant="outline"
              size="default"
              className="text-[var(--ink-secondary)]"
              onClick={() => setConfirmClear(true)}
            >
              <RotateCcw className="w-4 h-4" />
              Clear bake &amp; start over
            </Button>
          ) : (
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Start over?</div>
                <p className="text-[13px] text-[var(--ink-muted)]">
                  Reset to step 1 with the same recipe, or clear this bake and return to Plan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
                {onResetBake && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setConfirmClear(false);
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
                    size="sm"
                    onClick={() => {
                      setConfirmClear(false);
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
