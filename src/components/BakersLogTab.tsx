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
  AlertCircle
} from 'lucide-react';
import { BakeSession, TempUnit } from '../types';
import { fahrenheitToCelsius } from '../utils/fermentCalculations';
import { calibrateSpeedFactor } from '../utils/bulkTimeEstimator';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Alert, AlertDescription } from './ui/alert';
import { InfoTip } from './ui/info-tip';

interface BakersLogTabProps {
  logs: BakeSession[];
  onSelectSessionToEdit: (session: BakeSession) => void;
  onDeleteSession: (id: string) => void;
  onCalibrateNewBake: (previousSession: BakeSession) => void;
  tempUnit: TempUnit;
  onExportLogs: () => void;
  onImportLogs: (sessions: BakeSession[]) => void;
}

export function BakersLogTab({
  logs,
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
            !!s && typeof s === 'object' && typeof (s as BakeSession).id === 'string' && typeof (s as BakeSession).date === 'string'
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

  const handleCopyMarkdown = (session: BakeSession) => {
    const text = `# Sourdough Journey Baking Worksheet
Date: ${session.date}
Recipe: ${session.title}
Flour: ${session.totalFlourWeight}g (${session.flour1Name}: ${session.flour1Weight}g, ${session.flour2Name}: ${session.flour2Weight}g)
Water: ${session.waterWeight}g
Starter: ${session.starterWeight}g
Salt: ${session.saltWeight}g
Hydration: ${session.calculatedHydration}%

TWO-FACTOR MEASUREMENTS:
Dough Temperature: ${session.endingDoughTemp}°F (${fahrenheitToCelsius(session.endingDoughTemp)}°C)
Starting Volume: ${session.startingVolumeMl} mL
Target % Rise: +${session.targetRisePercent}%
Target Volume: ${session.targetVolumeMl} mL
Actual Ending Volume: ${session.actualEndingVolumeMl || 'N/A'} mL

HANDLING:
${session.handlingRounds.map((r) => `- Round ${r.roundNumber} (${r.time}): ${r.type} at ${r.doughTemp || session.endingDoughTemp}°F`).join('\n')}

PROOF & BAKE:
Cold Retard: ${session.coldRetardHours || 14} hours in fridge
Bake: 500°F Preheat, 450°F (20m lid on, 20m lid off)

ASSESSMENT:
Outcome: ${session.crumbOutcome || 'Not assessed'}
Notes: ${session.crumbNotes || 'None'}
Calibration: ${session.calibrationAdjustmentPercent ? `${session.calibrationAdjustmentPercent > 0 ? '+' : ''}${session.calibrationAdjustmentPercent}% on next bake` : 'None'}
`;
    navigator.clipboard.writeText(text);
    setCopiedId(session.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Sleek Log Header */}
      <div className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 rounded-2xl p-4 sm:p-5 border border-stone-200/90 dark:border-stone-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
              Baking Log ({logs.length})
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportLogs}
              className="gap-1.5 text-xs font-semibold h-8"
              title="Download all bakes as JSON backup"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              Backup
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5 text-xs font-semibold h-8"
              title="Restore bakes from a JSON backup"
            >
              <Upload className="w-3.5 h-3.5 text-amber-500" />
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
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription>{importError}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Calibration Insights */}
      <CalibrationInsights logs={completedLogs} tempUnit={tempUnit} />

      {/* Logs List */}
      <div className="space-y-4">
        {logs.length === 0 ? (
          <Card className="p-12 text-center border-stone-200 dark:border-stone-800 shadow-sm space-y-3">
            <ScrollText className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto" />
            <CardTitle className="font-bold text-stone-800 dark:text-stone-200 text-base">No Bakes Recorded Yet</CardTitle>
            <CardDescription className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
              Complete your first bake in the Active Bake tab or duplicate Tom Cucuzza's sample worksheet to explore.
            </CardDescription>
          </Card>
        ) : (
          logs.map((session, idx) => {
            const isExpanded = expandedId === session.id;
            const badgeVariant =
              session.crumbOutcome === 'perfect'
                ? 'emerald'
                : session.crumbOutcome === 'underproofed'
                ? 'amber'
                : 'destructive';

            return (
              <Card
                key={session.id}
                className="border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden transition-all"
              >
                {/* Collapsed Header */}
                <div
                  onClick={() => toggleExpand(session.id)}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-stone-50/70 dark:hover:bg-stone-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-100/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-center justify-center font-bold text-sm">
                      #{logs.length - idx}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-stone-900 dark:text-white text-base">{session.title}</h3>
                        {session.crumbOutcome && (
                          <Badge variant={badgeVariant} className="text-[10px] uppercase font-mono">
                            {session.crumbOutcome}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-stone-500 dark:text-stone-400 font-mono mt-0.5">
                        <span>{session.date}</span>
                        <span>•</span>
                        <span>
                          {tempUnit === 'F' ? `${session.endingDoughTemp}°F` : `${fahrenheitToCelsius(session.endingDoughTemp)}°C`}
                        </span>
                        <span>•</span>
                        <span>Target: +{session.targetRisePercent}% ({session.targetVolumeMl} mL)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto mt-2 sm:mt-0">
                    <Button
                      type="button"
                      variant="amber"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCalibrateNewBake(session);
                      }}
                      className="gap-1.5 text-xs font-semibold"
                      title="Calibrate next bake based on these results"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Calibrate Next Bake
                    </Button>
                    <div className="p-2 text-stone-400 dark:text-stone-500">
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5" />
                      ) : (
                        <ChevronDown className="w-5 h-5" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Expanded Full Worksheet View (Matching Appendix 2) */}
                {isExpanded && (
                  <CardContent className="p-5 sm:p-6 border-t border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/50 space-y-6">
                    {/* Ingredients Breakdown */}
                    <div>
                      <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider mb-2">
                        Ingredients & Formula
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                        <div className="p-2.5 bg-white dark:bg-stone-800 rounded-lg border border-stone-200 dark:border-stone-700">
                          <span className="text-[10px] text-stone-400 dark:text-stone-500 block">{session.flour1Name || 'Flour 1'}</span>
                          <span className="font-bold text-stone-800 dark:text-stone-100">{session.flour1Weight}g ({session.totalFlourWeight ? Math.round((session.flour1Weight / session.totalFlourWeight) * 100) : 0}%)</span>
                        </div>
                        <div className="p-2.5 bg-white dark:bg-stone-800 rounded-lg border border-stone-200 dark:border-stone-700">
                          <span className="text-[10px] text-stone-400 dark:text-stone-500 block">{session.flour2Name || 'Flour 2'}</span>
                          <span className="font-bold text-stone-800 dark:text-stone-100">{session.flour2Weight}g ({session.totalFlourWeight ? Math.round((session.flour2Weight / session.totalFlourWeight) * 100) : 0}%)</span>
                        </div>
                        <div className="p-2.5 bg-white dark:bg-stone-800 rounded-lg border border-stone-200 dark:border-stone-700">
                          <span className="text-[10px] text-stone-400 dark:text-stone-500 block">Water / Hydration</span>
                          <span className="font-bold text-stone-800 dark:text-stone-100">{session.waterWeight}g ({session.calculatedHydration}%)</span>
                        </div>
                        <div className="p-2.5 bg-white dark:bg-stone-800 rounded-lg border border-stone-200 dark:border-stone-700">
                          <span className="text-[10px] text-stone-400 dark:text-stone-500 block">Starter / Leaven</span>
                          <span className="font-bold text-stone-800 dark:text-stone-100">{session.starterWeight}g ({session.totalFlourWeight ? Math.round((session.starterWeight / session.totalFlourWeight) * 100) : 0}%)</span>
                        </div>
                      </div>
                    </div>

                    {/* Fermentation Protocol Metrics */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700">
                        <div className="text-[10px] text-stone-400 dark:text-stone-500 uppercase font-mono">Initial Volume</div>
                        <div className="text-base font-bold text-stone-900 dark:text-stone-100 font-mono mt-0.5">
                          {session.startingVolumeMl} mL
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">Mixed at {session.mixTime}</div>
                      </div>

                      <div className="p-3 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700">
                        <div className="text-[10px] text-stone-400 dark:text-stone-500 uppercase font-mono">Cutoff Target</div>
                        <div className="text-base font-bold text-amber-700 dark:text-amber-400 font-mono mt-0.5">
                          +{session.targetRisePercent}% ({session.targetVolumeMl} mL)
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                          Ending temp: {session.endingDoughTemp}°F
                        </div>
                      </div>

                      <div className="p-3 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700">
                        <div className="text-[10px] text-stone-400 dark:text-stone-500 uppercase font-mono">Cold Retard & Bake</div>
                        <div className="text-base font-bold text-sky-800 dark:text-sky-300 font-mono mt-0.5">
                          {session.coldRetardHours || 14}h in fridge
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">450°F (20m lid on, 20m off)</div>
                      </div>
                    </div>

                    {/* Handling Rounds Log */}
                    {session.handlingRounds.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider mb-2">
                          Handling & Fold Rounds
                        </h4>
                        <div className="divide-y divide-stone-200 dark:divide-stone-700 border border-stone-200 dark:border-stone-700 rounded-xl overflow-hidden bg-white dark:bg-stone-800 text-xs">
                          {session.handlingRounds.map((rd) => (
                            <div key={rd.id} className="p-2.5 flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-stone-400 dark:text-stone-500">Round {rd.roundNumber}:</span>
                                <span className="font-semibold text-stone-800 dark:text-stone-200">{rd.type}</span>
                                {rd.notes && <span className="text-stone-500 dark:text-stone-400 italic">({rd.notes})</span>}
                              </div>
                              <div className="font-mono text-stone-600 dark:text-stone-400">
                                {rd.time} {rd.doughTemp ? `• ${rd.doughTemp}°F` : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Assessment & Calibration Notes */}
                    <Alert variant="amber">
                      <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                      <div>
                        <div className="font-bold text-amber-950 dark:text-amber-200 mb-1">
                          Crumb Assessment & Calibration Notes:
                        </div>
                        <p className="text-stone-800 dark:text-stone-200 leading-relaxed font-sans text-xs">
                          {session.crumbNotes || 'No specific notes recorded for this bake.'}
                        </p>
                      </div>
                    </Alert>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200/60 dark:border-stone-700/60">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyMarkdown(session)}
                        className="gap-1.5"
                      >
                        {copiedId === session.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            Copied Markdown
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
                            Copy Worksheet
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteSession(session.id)}
                        className="text-rose-600 dark:text-rose-400 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Log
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
  if (logs.length === 0) return null;

  // Latest bake at each ending dough temp, and the ±10% rule for the next one.
  const byTempF = new Map<number, { target: number; outcome?: string }>();
  for (const s of [...logs].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    byTempF.set(Math.round(s.endingDoughTemp), { target: s.targetRisePercent, outcome: s.crumbOutcome });
  }
  const rows = [...byTempF.entries()].sort((a, b) => a[0] - b[0]);
  const speed = calibrateSpeedFactor(logs);

  return (
    <Card className="p-4 space-y-2">
      <div className="text-sm font-bold">
        Next time{' '}
        <InfoTip label="About these suggestions">
          From your latest bake at each dough temperature: underproofed → aim 10% higher, overproofed → 10% lower, perfect → same.
          Starter speed compares your bulk times with Tom Cucuzza’s timetables (below 1× = faster); the Plan screen uses it.
        </InfoTip>
      </div>
      <ul className="text-sm space-y-1">
        {rows.map(([tempF, r]) => {
          const next = r.outcome === 'underproofed' ? r.target + 10 : r.outcome === 'overproofed' ? Math.max(20, r.target - 10) : r.target;
          return (
            <li key={tempF} className="flex justify-between font-mono">
              <span>{tempUnit === 'F' ? `${tempF}°F` : `${fahrenheitToCelsius(tempF)}°C`}</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">aim +{next}%</span>
            </li>
          );
        })}
        <li className="flex justify-between font-mono text-stone-600 dark:text-stone-400">
          <span>Starter speed</span>
          <span>{speed.samples.length ? `${speed.factor.toFixed(2)}×` : 'needs a logged bake'}</span>
        </li>
      </ul>
    </Card>
  );
}
