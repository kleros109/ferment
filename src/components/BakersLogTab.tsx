import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ScrollText,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Download,
  Upload,
  Trash2,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
import { BakeSession, CrumbOutcome, TempUnit } from '../types';
import {
  fahrenheitToCelsius,
  formatMinutes,
  getActualRisePercent,
  getCalibratedTargetRise,
  getCalibrationDelta,
  getTotalBulkMinutes,
  isUserCalibratableFridgeBake,
} from '../utils/fermentCalculations';
import { calibrateSpeedFactor } from '../utils/bulkTimeEstimator';
import { BULK_O_MATIC_CRITERIA } from '../data/sourdoughData';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Alert, AlertDescription } from './ui/alert';
import { InfoTip } from './ui/info-tip';

interface BakersLogTabProps {
  logs: BakeSession[];
  onSelectSessionToEdit: (session: BakeSession) => void;
  onUpdateSession: (session: BakeSession) => void;
  onDeleteSession: (id: string) => void;
  onCalibrateNewBake: (previousSession: BakeSession) => void;
  tempUnit: TempUnit;
  onExportLogs: () => void;
  onImportLogs: (sessions: BakeSession[]) => void;
}

const OUTCOME_LABEL: Record<string, string> = {
  severely_underproofed: 'Significantly underproofed',
  underproofed: 'Slightly underproofed',
  perfect: 'Nicely proofed',
  overproofed: 'Slightly overproofed',
  severely_overproofed: 'Significantly overproofed',
};

/** The TSJ 5-stage crumb grade, same scale the tracker flow captures. */
const CRUMB_GRADE_OPTIONS: { value: CrumbOutcome; label: string }[] = [
  { value: 'severely_underproofed', label: 'Very under' },
  { value: 'underproofed', label: 'Slightly under' },
  { value: 'perfect', label: 'On target' },
  { value: 'overproofed', label: 'Slightly over' },
  { value: 'severely_overproofed', label: 'Very over' },
];

export function BakersLogTab({
  logs,
  onUpdateSession,
  onDeleteSession,
  onCalibrateNewBake,
  tempUnit,
  onExportLogs,
  onImportLogs,
}: BakersLogTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const completedLogs = useMemo(
    () => logs.filter((s) => s.crumbOutcome && s.status === 'completed'),
    [logs]
  );

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const sessions: unknown = Array.isArray(parsed) ? parsed : parsed?.sessions;
        if (!Array.isArray(sessions)) {
          setImportError('File does not contain a Ferment bake log.');
          setTimeout(() => setImportError(null), 5000);
          return;
        }
        const valid = sessions.filter(
          (s): s is BakeSession =>
            !!s &&
            typeof s === 'object' &&
            typeof (s as BakeSession).id === 'string' &&
            typeof (s as BakeSession).date === 'string'
        );
        if (valid.length === 0) {
          setImportError('No valid bake sessions found in file.');
          setTimeout(() => setImportError(null), 5000);
          return;
        }
        onImportLogs(valid);
      } catch {
        setImportError('Could not read file as JSON.');
        setTimeout(() => setImportError(null), 5000);
      }
    };
    reader.readAsText(file);
  };

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  /** Grade (or un-grade) a logged bake in place; feeds the same calibration loop as the tracker flow. */
  const handleGrade = (session: BakeSession, outcome: CrumbOutcome | undefined) => {
    onUpdateSession({
      ...session,
      crumbOutcome: outcome,
      calibrationAdjustmentPercent: outcome ? getCalibrationDelta(outcome) : undefined,
      ...(outcome ? { status: 'completed' as const } : {}),
    });
  };

  const handleCopyMarkdown = (session: BakeSession) => {
    const actualRise = getActualRisePercent(session);
    const totalBulkMinutes = getTotalBulkMinutes(session);
    const proofLine =
      session.proofMode === 'counter'
        ? `Counter Final Proof: ${session.counterProofHours ?? 2.5} hours at room temp`
        : `Cold Retard: ${session.coldRetardHours || 14} hours in fridge at ${session.fridgeTempF || 39}°F`;
    const bakeLine = `Bake: ${session.preheatTempF || 500}°F Preheat, ${session.bakeTempF || 450}°F (${session.lidOnMinutes || 20}m lid on, ${session.lidOffMinutes || 20}m lid off)`;
    const text = `# Ferment Baking Worksheet
Date: ${session.date}
Recipe: ${session.title}
Flour: ${session.totalFlourWeight}g (${session.flour1Name}: ${session.flour1Weight}g, ${session.flour2Name}: ${session.flour2Weight}g)
Water: ${session.waterWeight}g
Starter: ${session.starterWeight}g (${session.starterHydration}% hydration)
Salt: ${session.saltWeight}g
Hydration: ${session.calculatedHydration}%

TWO-FACTOR MEASUREMENTS:
Dough Temperature: ${session.endingDoughTemp}°F (${fahrenheitToCelsius(session.endingDoughTemp)}°C)
Starting Volume: ${session.startingVolumeMl} mL
Target % Rise: +${session.targetRisePercent}%
Target Volume: ${session.targetVolumeMl} mL
Actual Ending Volume: ${session.actualEndingVolumeMl || 'N/A'} mL
Actual % Rise: ${actualRise !== null ? `+${actualRise}%` : 'N/A'} (target +${session.targetRisePercent}%)
Total Bulk: ${totalBulkMinutes !== null ? formatMinutes(totalBulkMinutes) : session.totalFermentDuration || 'N/A'}
Final Air Temp: ${session.finalAirTempF !== undefined ? `${session.finalAirTempF}°F` : 'N/A'}

HANDLING:
${session.saltAddedTime ? `- Salt at ${session.saltAddedTime}${session.saltDoughTempF !== undefined ? ` (dough ${session.saltDoughTempF}°F)` : ''}\n` : ''}${session.handlingRounds.map((r) => `- Round ${r.roundNumber} (${r.time}): ${r.type} at ${r.doughTemp || session.endingDoughTemp}°F`).join('\n')}

PROOF & BAKE:
${proofLine}
${bakeLine}

ASSESSMENT:
Bulk-O-Matic Signs: ${(() => { const met = BULK_O_MATIC_CRITERIA.filter((c) => (session.checkedBulkCriteria ?? []).includes(c.id)); return met.length ? `${met.length}/9 (${met.map((c) => c.title).join(', ')})` : 'None recorded'; })()}
Outcome: ${session.crumbOutcome || 'Not assessed'}
Notes: ${session.crumbNotes || 'None'}
Calibration: ${session.calibrationAdjustmentPercent ? `${session.calibrationAdjustmentPercent > 0 ? '+' : ''}${session.calibrationAdjustmentPercent}% on next bake` : 'None'}
`;
    navigator.clipboard.writeText(text);
    setCopiedId(session.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Direct page heading + utility actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
            Baking log
          </h1>
          <p className="text-[15px] text-[var(--ink-muted)] mt-1 tabular-nums">
            {logs.length} recorded {logs.length === 1 ? 'bake' : 'bakes'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportLogs}
            className="gap-1.5"
            title="Download all bakes as JSON backup"
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="gap-1.5"
            title="Restore bakes from a JSON backup"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {importError && (
        <Alert variant="destructive">
          <AlertCircle className="w-4 h-4" />
          <AlertDescription>{importError}</AlertDescription>
        </Alert>
      )}

      {/* Calibration insights */}
      <CalibrationInsights logs={completedLogs} tempUnit={tempUnit} />

      {/* Logs list */}
      <div className="space-y-4">
        {logs.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <ScrollText className="w-10 h-10 text-[var(--ink-muted)] mx-auto" />
            <h2 className="font-display text-[20px] font-bold text-[var(--ink-primary)]">No bakes recorded yet</h2>
            <p className="text-[15px] text-[var(--ink-muted)] max-w-[44ch] mx-auto">
              Complete a bake on the Bake screen and save it here to track your fermentation targets over time.
            </p>
          </Card>
        ) : (
          logs.map((session) => {
            const isExpanded = expandedId === session.id;
            const outcomeLabel = session.crumbOutcome ? OUTCOME_LABEL[session.crumbOutcome] ?? session.crumbOutcome : null;
            const actualRise = getActualRisePercent(session);
            const totalBulkMinutes = getTotalBulkMinutes(session);
            const checkedCriteria = BULK_O_MATIC_CRITERIA.filter((c) =>
              (session.checkedBulkCriteria ?? []).includes(c.id)
            );
            const gradeDelta = session.crumbOutcome ? getCalibrationDelta(session.crumbOutcome) : 0;
            const nextRise = session.crumbOutcome
              ? getCalibratedTargetRise(session.targetRisePercent, session.crumbOutcome)
              : null;

            return (
              <Card key={session.id} className="overflow-hidden">
                {/* Summary row */}
                <div
                  onClick={() => toggleExpand(session.id)}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-[var(--surface-subtle)]/50 transition-colors duration-150"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2 className="font-display font-bold text-[20px] tracking-[-0.02em] text-[var(--ink-primary)]">
                        {session.title}
                      </h2>
                      {outcomeLabel && (
                        <span className="text-[13px] font-semibold text-[var(--ink-secondary)]">
                          {outcomeLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-[var(--ink-muted)] tabular-nums">
                      <span>{session.date}</span>
                      <span>·</span>
                      <span>
                        {tempUnit === 'F' ? `${session.endingDoughTemp}°F` : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
                      </span>
                      <span>·</span>
                      <span>
                        Target +{session.targetRisePercent}% ({session.targetVolumeMl} mL)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCalibrateNewBake(session);
                      }}
                      className="gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Calibrate next bake
                    </Button>
                    <button
                      type="button"
                      aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                      aria-expanded={isExpanded}
                      className="p-2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Expanded worksheet: flattened with hairlines and subtle tint (no nested cards) */}
                {isExpanded && (
                  <CardContent className="p-5 sm:p-6 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 space-y-6">
                    {/* Ingredients */}
                    <div className="space-y-3">
                      <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Ingredients and formula</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1 tabular-nums">
                        <div>
                          <div className="text-[13px] text-[var(--ink-muted)]">{session.flour1Name || 'Flour 1'}</div>
                          <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">
                            {session.flour1Weight} g ({session.totalFlourWeight ? Math.round((session.flour1Weight / session.totalFlourWeight) * 100) : 0}%)
                          </div>
                        </div>
                        <div>
                          <div className="text-[13px] text-[var(--ink-muted)]">{session.flour2Name || 'Flour 2'}</div>
                          <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">
                            {session.flour2Weight} g ({session.totalFlourWeight ? Math.round((session.flour2Weight / session.totalFlourWeight) * 100) : 0}%)
                          </div>
                        </div>
                        <div>
                          <div className="text-[13px] text-[var(--ink-muted)]">Water and hydration</div>
                          <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">
                            {session.waterWeight} g ({session.calculatedHydration}%)
                          </div>
                        </div>
                        <div>
                          <div className="text-[13px] text-[var(--ink-muted)]">Starter</div>
                          <div className="text-[15px] font-semibold text-[var(--ink-primary)] mt-0.5">
                            {session.starterWeight} g ({session.totalFlourWeight ? Math.round((session.starterWeight / session.totalFlourWeight) * 100) : 0}%)
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Fermentation metrics */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[var(--border-hairline)] tabular-nums">
                      <div>
                        <div className="text-[13px] text-[var(--ink-muted)]">Initial volume</div>
                        <div className="text-[20px] font-display font-bold text-[var(--ink-primary)] mt-0.5">
                          {session.startingVolumeMl} mL
                        </div>
                        <div className="text-[13px] text-[var(--ink-muted)]">
                          Mixed at {session.mixTime}
                          {session.saltAddedTime
                            ? ` · Salt at ${session.saltAddedTime}${
                                session.saltDoughTempF !== undefined
                                  ? ` (${tempUnit === 'F' ? `${session.saltDoughTempF}°F` : `${fahrenheitToCelsius(session.saltDoughTempF)}°C`})`
                                  : ''
                              }`
                            : ''}
                        </div>
                      </div>

                      <div>
                        <div className="text-[13px] text-[var(--ink-muted)]">Cutoff target</div>
                        <div className="text-[20px] font-display font-bold text-[var(--ink-primary)] mt-0.5">
                          +{session.targetRisePercent}% ({session.targetVolumeMl} mL)
                        </div>
                        <div className="text-[13px] text-[var(--ink-muted)]">
                          Ending temp{' '}
                          {tempUnit === 'F' ? `${session.endingDoughTemp}°F` : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
                        </div>
                      </div>

                      <div>
                        <div className="text-[13px] text-[var(--ink-muted)]">
                          {session.proofMode === 'counter' ? 'Final proof and bake' : 'Cold retard and bake'}
                        </div>
                        <div className="text-[20px] font-display font-bold text-[var(--ink-primary)] mt-0.5">
                          {session.proofMode === 'counter'
                            ? `${session.counterProofHours ?? 2.5}h on counter`
                            : `${session.coldRetardHours || 14}h in fridge`}
                        </div>
                        <div className="text-[13px] text-[var(--ink-muted)]">
                          {tempUnit === 'F'
                            ? `${session.bakeTempF || 450}°F`
                            : `${fahrenheitToCelsius(session.bakeTempF || 450)}°C`}{' '}
                          ({session.lidOnMinutes || 20}m lid on, {session.lidOffMinutes || 20}m off)
                        </div>
                      </div>
                    </div>

                    {/* Bulk outcome: what the bake actually did, judged against the plan */}
                    {actualRise !== null && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-5 border-t border-[var(--border-hairline)] tabular-nums">
                        <div>
                          <div className="text-[13px] text-[var(--ink-muted)]">Actual rise</div>
                          <div className="text-[20px] font-display font-bold text-[var(--ink-primary)] mt-0.5">
                            +{actualRise}%
                          </div>
                          <div className="text-[13px] text-[var(--ink-muted)]">
                            Target +{session.targetRisePercent}% · ended at {session.actualEndingVolumeMl} mL
                          </div>
                        </div>

                        <div>
                          <div className="text-[13px] text-[var(--ink-muted)]">Total bulk</div>
                          <div className="text-[20px] font-display font-bold text-[var(--ink-primary)] mt-0.5">
                            {totalBulkMinutes !== null
                              ? formatMinutes(totalBulkMinutes)
                              : session.totalFermentDuration ?? 'Not recorded'}
                          </div>
                          <div className="text-[13px] text-[var(--ink-muted)]">
                            Mixed {session.mixTime}
                            {session.bulkEndTime ? ` · cut off ${session.bulkEndTime}` : ''}
                          </div>
                        </div>

                        {session.finalAirTempF !== undefined && (
                          <div>
                            <div className="text-[13px] text-[var(--ink-muted)]">Air temp at cutoff</div>
                            <div className="text-[20px] font-display font-bold text-[var(--ink-primary)] mt-0.5">
                              {tempUnit === 'F'
                                ? `${session.finalAirTempF}°F`
                                : `${fahrenheitToCelsius(session.finalAirTempF)}°C`}
                            </div>
                            <div className="text-[13px] text-[var(--ink-muted)]">
                              Dough ended at{' '}
                              {tempUnit === 'F'
                                ? `${session.endingDoughTemp}°F`
                                : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bulk-O-Matic signs recorded on the bake during bulk */}
                    {checkedCriteria.length > 0 && (
                      <div className="pt-5 border-t border-[var(--border-hairline)] space-y-2.5">
                        <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Bulk-O-Matic signs</h3>
                        <div className="flex flex-wrap gap-1.5">
                          {checkedCriteria.map((c) => (
                            <span
                              key={c.id}
                              className="h-9 px-3 inline-flex items-center rounded-lg text-[13px] font-semibold border bg-[var(--surface-card)] text-[var(--ink-secondary)] border-[var(--border-hairline)]"
                            >
                              {c.title}
                            </span>
                          ))}
                        </div>
                        <p className="text-[13px] text-[var(--ink-muted)] tabular-nums">
                          {checkedCriteria.length} of {BULK_O_MATIC_CRITERIA.length} signs recorded at cutoff
                        </p>
                      </div>
                    )}

                    {/* Handling rounds */}
                    {session.handlingRounds.length > 0 && (
                      <div className="pt-5 border-t border-[var(--border-hairline)] space-y-2.5">
                        <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Handling and fold rounds</h3>
                        <div className="divide-y divide-[var(--border-hairline)]">
                          {session.handlingRounds.map((rd) => (
                            <div key={rd.id} className="py-2 flex items-center justify-between gap-3 text-[15px]">
                              <div className="flex items-baseline gap-2.5 min-w-0">
                                <span className="text-[13px] text-[var(--ink-muted)] tabular-nums">Round {rd.roundNumber}</span>
                                <span className="font-medium text-[var(--ink-primary)]">{rd.type}</span>
                                {rd.notes && <span className="text-[13px] text-[var(--ink-muted)]">({rd.notes})</span>}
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
                      </div>
                    )}

                    {/* Crumb grade: settable here so a bake that never ran through the tracker still feeds calibration */}
                    <div className="pt-5 border-t border-[var(--border-hairline)] space-y-3">
                      <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Crumb grade and notes</h3>
                      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Crumb grade">
                        {CRUMB_GRADE_OPTIONS.map((option) => {
                          const selected = session.crumbOutcome === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => handleGrade(session, selected ? undefined : option.value)}
                              className={`h-9 px-3 rounded-lg text-[13px] font-semibold touch-manipulation cursor-pointer transition-colors duration-150 border ${
                                selected
                                  ? 'bg-amber-600 text-white dark:text-stone-950 border-transparent'
                                  : 'bg-[var(--surface-card)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]'
                              }`}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                      {session.crumbOutcome && nextRise !== null ? (
                        session.proofMode === 'counter' ? (
                          <p className="text-[13px] text-[var(--ink-muted)] max-w-[65ch]">
                            Graded for the record. Rise calibration applies to fridge-proof bakes, so no target
                            adjustment is derived from a counter-proof grade.
                          </p>
                        ) : (
                          <p className="text-[15px] text-[var(--ink-secondary)] tabular-nums">
                            Next bake at{' '}
                            {tempUnit === 'F'
                              ? `${Math.round(session.endingDoughTemp)}°F`
                              : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
                            : aim <strong className="text-[var(--ink-primary)]">+{nextRise}%</strong> (
                            {gradeDelta > 0 ? `+${gradeDelta}` : gradeDelta} points from this bake's +
                            {session.targetRisePercent}%). Plan applies this automatically.
                          </p>
                        )
                      ) : (
                        <p className="text-[13px] text-[var(--ink-muted)] max-w-[65ch]">
                          Not graded yet. Grade the sliced crumb and this bake starts feeding calibration, even if
                          it was logged without the tracker.
                        </p>
                      )}
                      <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[65ch]">
                        {session.crumbNotes || 'No notes recorded for this bake.'}
                      </p>
                    </div>

                    {/* Footer actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[var(--border-hairline)]">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyMarkdown(session)}
                        className="gap-1.5"
                      >
                        {copiedId === session.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied worksheet
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy worksheet
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteSession(session.id)}
                        className="gap-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete log
                      </Button>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

interface CalibrationInsightsProps {
  logs: BakeSession[];
  tempUnit: TempUnit;
}

function CalibrationInsights({ logs, tempUnit }: CalibrationInsightsProps) {
  const fridgeLogs = logs.filter(isUserCalibratableFridgeBake);
  const speed = calibrateSpeedFactor(logs);
  if (fridgeLogs.length === 0 && speed.samples.length === 0) return null;

  const byTempF = new Map<number, { target: number; outcome?: BakeSession['crumbOutcome'] }>();
  for (const s of [...fridgeLogs].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    byTempF.set(Math.round(s.endingDoughTemp), { target: s.targetRisePercent, outcome: s.crumbOutcome });
  }
  const rows = [...byTempF.entries()].sort((a, b) => a[0] - b[0]);

  return (
    <Card className="p-5 sm:p-6 space-y-3">
      <h2 className="font-display text-[20px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
        Next time{' '}
        <InfoTip label="About these suggestions">
          From your latest bake at each dough temperature: slightly under/overproofed adjusts by 10%, significantly
          under/overproofed adjusts by 15%, and nicely proofed locks in the same target. Plan applies your logged
          calibration automatically.
        </InfoTip>
      </h2>
      <ul className="divide-y divide-[var(--border-hairline)] text-[15px] tabular-nums">
        {rows.map(([tempF, r]) => {
          const next = getCalibratedTargetRise(r.target, r.outcome);
          return (
            <li key={tempF} className="py-2.5 flex justify-between">
              <span className="text-[var(--ink-secondary)]">
                {tempUnit === 'F' ? `${tempF}°F` : `${fahrenheitToCelsius(tempF)}°C`}
              </span>
              <span className="font-semibold text-[var(--ink-primary)]">Aim +{next}%</span>
            </li>
          );
        })}
        <li className="py-2.5 flex justify-between">
          <span className="text-[var(--ink-muted)]">Starter speed</span>
          <span className="font-semibold text-[var(--ink-primary)]">
            {speed.samples.length ? `${speed.factor.toFixed(2)}×` : 'Needs a logged bake'}
          </span>
        </li>
      </ul>
    </Card>
  );
}
