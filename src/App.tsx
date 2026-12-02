import { useState, useEffect } from 'react';
import { Flame, Clock, ScrollText, ChevronLeft } from 'lucide-react';
import { Header } from './components/Header';
import { CalculatorTab } from './components/CalculatorTab';
import { DDTCalculator } from './components/DDTCalculator';
import { ActiveTrackerTab } from './components/ActiveTrackerTab';
import { NowScreen } from './components/NowScreen';
import { BulkOMaticTab } from './components/BulkOMaticTab';
import { RecipeTab } from './components/RecipeTab';
import { BakersLogTab } from './components/BakersLogTab';
import { ReferencesTab } from './components/ReferencesTab';
import { useBakeRuntime } from './hooks/useBakeRuntime';
import { readPersisted, usePersistentState, writePersisted } from './lib/usePersistentState';
import { BakeSession, ProofMode, TempUnit } from './types';
import {
  calculateTargetVolume,
  calibrateTargetRiseForTemp,
  fahrenheitToCelsius,
  getCalibratedTargetRise,
  getGuideForTemperature,
} from './utils/fermentCalculations';
import { normalizeBakeSessionBulkCriteria } from './utils/bulkCriteria';
import { WaterTempInline } from './components/WaterTempInline';
import type { Recipe } from './utils/recipe';

/** Three screens: plan a bake, run it, look back. Everything else opens from one of them. */
const PRIMARY_TABS = [
  { id: 'plan', label: 'Plan', icon: Flame },
  { id: 'bake', label: 'Bake', icon: Clock },
  { id: 'log', label: 'Log', icon: ScrollText },
] as const;

/** Sub-screens and the primary tab they belong to (for Back and nav highlight). */
const SUB_SCREENS: Record<string, { parent: string; title: string }> = {
  tracker: { parent: 'bake', title: 'All steps' },
  'bulk-o-matic': { parent: 'bake', title: 'Ready to shape?' },
  ddt: { parent: 'plan', title: 'Water temp' },
  recipe: { parent: 'plan', title: 'Recipe' },
  references: { parent: 'plan', title: 'Help' },
};

/** Old hashes from before the three-screen layout. */
const LEGACY_TABS: Record<string, string> = { calculator: 'plan', now: 'bake' };

const VALID_TABS = [...PRIMARY_TABS.map((t) => t.id as string), ...Object.keys(SUB_SCREENS)];

const resolveTab = (hash: string): string | null => {
  const id = LEGACY_TABS[hash] ?? hash;
  return VALID_TABS.includes(id) ? id : null;
};

/** Matches the `md:hidden` breakpoint the mobile dock uses. */
const MOBILE_VIEWPORT_QUERY = '(max-width: 767px)';

// Initial sample bake based on Appendix 2 from Tom Cucuzza's guide
const INITIAL_LOGS: BakeSession[] = [
  {
    id: 'bake-sample-1',
    date: '2024-01-01',
    title: 'Tartine Country Loaf (Appendix 2 Sample)',
    flour1Name: "Bob's Red Mill Artisan Bread Flour",
    flour1Weight: 450,
    flour2Name: 'Central Milling Whole Wheat',
    flour2Weight: 50,
    flour3Name: '',
    flour3Weight: 0,
    totalFlourWeight: 500,
    waterWeight: 375,
    starterWeight: 100,
    starterHydration: 100,
    saltWeight: 10,
    calculatedHydration: 77,
    initialDoughTemp: 72,
    endingDoughTemp: 70,
    tempUnit: 'F',
    startingVolumeMl: 750,
    targetRisePercent: 75,
    targetVolumeMl: 1313,
    actualEndingVolumeMl: 1300,
    isDomed: true,
    domeLowPointMl: 1200,
    domeHighPointMl: 1400,
    mixTime: '08:00',
    handlingRounds: [
      { id: 'r1', roundNumber: 1, time: '09:00', type: 'Stretch and Fold', doughTemp: 72 },
      { id: 'r2', roundNumber: 2, time: '09:30', type: 'Stretch and Fold', doughTemp: 71 },
      { id: 'r3', roundNumber: 3, time: '10:00', type: 'Coil Fold', doughTemp: 71 },
      { id: 'r4', roundNumber: 4, time: '10:30', type: 'Coil Fold', doughTemp: 70 },
    ],
    bulkEndTime: '17:00',
    totalFermentDuration: '9 hours',
    coldRetardHours: 14.5,
    fridgeTempF: 39,
    preheatTempF: 500,
    bakeTempF: 450,
    lidOnMinutes: 20,
    lidOffMinutes: 20,
    crumbOutcome: 'underproofed',
    crumbNotes: 'Loaf was slightly underproofed with mild density at bottom. Will repeat exact same recipe at 70°F and target 85% rise (+10%) on next bake.',
    calibrationAdjustmentPercent: 10,
    status: 'completed',
  },
];

const DEFAULT_ACTIVE_SESSION: BakeSession = {
  id: `bake-${Date.now()}`,
  date: new Date().toISOString().split('T')[0],
  title: 'Fresh Sourdough Country Loaf',
  flour1Name: 'Bread Flour (12.7% protein)',
  flour1Weight: 450,
  flour2Name: 'Whole Wheat Flour',
  flour2Weight: 50,
  flour3Name: '',
  flour3Weight: 0,
  totalFlourWeight: 500,
  waterWeight: 375,
  starterWeight: 100,
  starterHydration: 100,
  saltWeight: 10,
  calculatedHydration: 77,
  initialDoughTemp: 75,
  endingDoughTemp: 75,
  tempUnit: 'F',
  startingVolumeMl: 750,
  targetRisePercent: 50,
  targetVolumeMl: 1125,
  mixTime: '09:00',
  handlingRounds: [],
  coldRetardHours: 14,
  fridgeTempF: 39,
  preheatTempF: 500,
  bakeTempF: 450,
  lidOnMinutes: 20,
  lidOffMinutes: 20,
  // A fresh visit has no bake running: Bake shows "Plan a bake" until one is started.
  status: 'planning',
};

/** The untouched demo bake older versions saved as in progress on first visit. */
const isStaleDemoBake = (s: BakeSession) =>
  s.status === 'in_progress' &&
  s.title === DEFAULT_ACTIVE_SESSION.title &&
  s.mixTime === '09:00' &&
  (s.handlingRounds?.length ?? 0) === 0 &&
  !s.bulkEndTime &&
  s.actualEndingVolumeMl === undefined;

export default function App() {
  // Declared before the tab below: a mobile launch with a bake in progress
  // lands on the Now screen rather than the calculator.
  const [activeSession, setActiveSession] = useState<BakeSession>(() => {
    const saved = readPersisted('ferment_active_session');
    if (saved) {
      try {
        const parsed: unknown = JSON.parse(saved);
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          typeof (parsed as BakeSession).id === 'string'
        ) {
          const session = normalizeBakeSessionBulkCriteria(parsed as BakeSession);
          return isStaleDemoBake(session) ? { ...session, status: 'planning' } : session;
        }
      } catch {
        // ignore
      }
    }
    return DEFAULT_ACTIVE_SESSION;
  });

  const [currentTab, setCurrentTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const fromHash = resolveTab(window.location.hash.replace(/^#/, ''));
      if (fromHash) return fromHash;
      if (window.matchMedia(MOBILE_VIEWPORT_QUERY).matches && activeSession.status === 'in_progress') {
        return 'bake';
      }
    }
    return 'plan';
  });
  const [tempUnit, setTempUnit] = useState<TempUnit>(() => {
    return readPersisted('ferment_temp_unit') === 'C' ? 'C' : 'F';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = readPersisted('ferment_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  useEffect(() => {
    const handleHashChange = () => {
      const tab = resolveTab(window.location.hash.replace(/^#/, ''));
      if (tab) setCurrentTab(tab);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash.replace(/^#/, '') !== currentTab) {
      window.location.hash = currentTab;
    }
    window.scrollTo?.(0, 0);
  }, [currentTab]);

  useEffect(() => {
    writePersisted('ferment_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    writePersisted('ferment_temp_unit', tempUnit);
  }, [tempUnit]);

  // Load / save active session and log history from persistent storage
  const [logs, setLogs] = useState<BakeSession[]>(() => {
    const saved = readPersisted('ferment_bake_logs');
    if (saved) {
      try {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return (parsed as BakeSession[]).map(normalizeBakeSessionBulkCriteria);
        }
      } catch {
        // ignore
      }
    }
    return INITIAL_LOGS;
  });

  // Step and interval timer for the bake in progress: deadline-backed, so a
  // reload, screen lock, or re-open from the home screen keeps both.
  const runtime = useBakeRuntime(activeSession.id);

  const mobileBakeTab = () => 'bake';

  useEffect(() => {
    writePersisted('ferment_active_session', JSON.stringify(activeSession));
  }, [activeSession]);

  useEffect(() => {
    writePersisted('ferment_bake_logs', JSON.stringify(logs));
  }, [logs]);

  // Handler: Start a bake from the Calculator tab
  const handleStartBakeFromCalculator = (data: {
    doughTempF: number;
    waterTempF?: number;
    useRoomTempWater?: boolean;
    flourGrams: number;
    startingVolumeMl: number;
    targetRisePercent: number;
    targetVolumeMl: number;
    starterPct: number;
    proofMode: ProofMode;
    recipe: Recipe;
    hydrationPct: number;
    starterHydrationPct: number;
    calibrationOffsetPercent?: number;
  }) => {
    const r = data.recipe;
    const bread = Math.round(r.breadFlourG);
    const ww = Math.round(r.wholeWheatG);
    const newSession: BakeSession = {
      ...DEFAULT_ACTIVE_SESSION,
      id: `bake-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      // Clock starts on Step 1 when starter hits the flour, not while weighing.
      mixTime: '',
      saltAddedTime: undefined,
      flour1Name: 'Bread flour',
      flour1Weight: bread,
      flour2Name: 'Whole wheat',
      flour2Weight: ww,
      totalFlourWeight: bread + ww,
      waterWeight: Math.round(r.waterG),
      waterTempF: data.waterTempF,
      useRoomTempWater: data.useRoomTempWater,
      starterWeight: Math.round(r.starterG),
      starterHydration: data.starterHydrationPct,
      saltWeight: Math.round(r.saltG * 10) / 10,
      calculatedHydration: data.hydrationPct,
      proofMode: data.proofMode,
      counterProofHours: 2.5,
      initialDoughTemp: data.doughTempF,
      endingDoughTemp: data.doughTempF,
      startingVolumeMl: data.startingVolumeMl,
      targetRisePercent: data.targetRisePercent,
      targetVolumeMl: data.targetVolumeMl,
      calibrationOffsetPercent: data.calibrationOffsetPercent ?? 0,
      actualEndingVolumeMl: undefined,
      isDomed: false,
      domeLowPointMl: undefined,
      domeHighPointMl: undefined,
      checkedBulkCriteria: [],
      handlingRounds: [],
      status: 'in_progress',
    };
    setActiveSession(newSession);
    setCurrentTab(mobileBakeTab());
  };

  // Handler: Abandon / clear an active bake without saving and return to Plan
  const handleAbandonBake = () => {
    setActiveSession({
      ...DEFAULT_ACTIVE_SESSION,
      id: `bake-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      mixTime: '',
      saltAddedTime: undefined,
      handlingRounds: [],
      checkedBulkCriteria: [],
      status: 'planning',
    });
    setCurrentTab('plan');
  };

  // Handler: Restart the current bake from Step 1, keeping recipe & targets
  const handleResetBake = () => {
    setActiveSession((prev) => ({
      ...prev,
      id: `bake-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      mixTime: '',
      saltAddedTime: undefined,
      saltDoughTempF: undefined,
      endingDoughTemp: prev.initialDoughTemp,
      actualEndingVolumeMl: undefined,
      finalAirTempF: undefined,
      isDomed: false,
      domeLowPointMl: undefined,
      domeHighPointMl: undefined,
      checkedBulkCriteria: [],
      handlingRounds: [],
      bulkEndTime: undefined,
      crumbOutcome: undefined,
      calibrationAdjustmentPercent: undefined,
      crumbNotes: undefined,
      status: 'in_progress',
    }));
    setCurrentTab('bake');
  };

  // Handler: Export full bake log as JSON download
  const handleExportLogs = () => {
    const payload = {
      app: 'ferment',
      version: 1,
      exportedAt: new Date().toISOString(),
      tempUnit,
      sessions: logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ferment-bakes-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Handler: Import bake log from JSON file (merges by id, replaces same ids)
  const handleImportLogs = (imported: BakeSession[]) => {
    setLogs((prev) => {
      const byId = new Map<string, BakeSession>(prev.map((s) => [s.id, s] as const));
      for (const s of imported) {
        byId.set(s.id, normalizeBakeSessionBulkCriteria(s));
      }
      return [...byId.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
    });
  };

  // Handler: Save completed bake into logs
  const handleSaveToLog = (session: BakeSession) => {
    setLogs((prev) => [session, ...prev.filter((item) => item.id !== session.id)]);
    setCurrentTab('log');
  };

  // Handler: Delete log
  const handleDeleteSession = (id: string) => {
    setLogs((prev) => prev.filter((item) => item.id !== id));
  };

  // Handler: Update a logged session in place (e.g. crumb grade set from the log detail)
  const handleUpdateSession = (updated: BakeSession) => {
    setLogs((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  // Handler: Calibrate new bake from a past bake
  const handleCalibrateNewBake = (prevSession: BakeSession) => {
    const calibratedRise = getCalibratedTargetRise(prevSession.targetRisePercent, prevSession.crumbOutcome);
    const targetCalc = calculateTargetVolume(prevSession.startingVolumeMl, calibratedRise, 50);
    const tableRise = getGuideForTemperature(prevSession.endingDoughTemp).targetRise;

    const newSession: BakeSession = {
      ...prevSession,
      id: `bake-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      mixTime: '',
      saltAddedTime: undefined,
      saltDoughTempF: undefined,
      targetRisePercent: calibratedRise,
      targetVolumeMl: targetCalc.rounded,
      calibrationOffsetPercent: prevSession.proofMode === 'counter' ? 0 : calibratedRise - tableRise,
      actualEndingVolumeMl: undefined,
      finalAirTempF: undefined,
      isDomed: false,
      domeLowPointMl: undefined,
      domeHighPointMl: undefined,
      checkedBulkCriteria: [],
      bulkEndTime: undefined,
      handlingRounds: [],
      crumbOutcome: undefined,
      calibrationAdjustmentPercent: undefined,
      crumbNotes: `Calibrated from bake ${prevSession.date}: adjusted target rise to ${calibratedRise}%.`,
      status: 'in_progress',
    };

    setActiveSession(newSession);
    setCurrentTab(mobileBakeTab());
  };

  // Shared state for Plan and Water Temp (DDT) screens.
  // Default Bread Code model: dough temp equals kitchen room temp (room-temp water).
  const isCustomDdtValue = (v: unknown): v is { doughTempF: number; waterTempF: number } | null =>
    v === null ||
    (typeof v === 'object' &&
      v !== null &&
      !Array.isArray(v) &&
      typeof (v as { doughTempF?: unknown }).doughTempF === 'number' &&
      Number.isFinite((v as { doughTempF: number }).doughTempF) &&
      typeof (v as { waterTempF?: unknown }).waterTempF === 'number' &&
      Number.isFinite((v as { waterTempF: number }).waterTempF));

  const [roomTempF, setRoomTempF] = usePersistentState<number>('ferment_room_temp_f', 70);
  const [customDdt, setCustomDdt] = usePersistentState<{ doughTempF: number; waterTempF: number } | null>(
    'ferment_custom_ddt',
    null,
    isCustomDdtValue
  );
  const [calculatorFlourGrams, setCalculatorFlourGrams] = useState<number>(500);
  const [calculatorStartingVolumeMl, setCalculatorStartingVolumeMl] = useState<number>(750);
  const [ddtAppliedNotice, setDdtAppliedNotice] = useState<string | null>(null);

  const activeDoughTempF = customDdt ? customDdt.doughTempF : roomTempF;

  // Handler: Transfer recipe data to calculator
  const handleLoadRecipeIntoCalculator = (
    flourGrams: number,
    startingVolumeMl: number,
    initialMode: 'two-factor' | 'ddt' = 'two-factor'
  ) => {
    setCalculatorFlourGrams(flourGrams);
    setCalculatorStartingVolumeMl(startingVolumeMl);
    setCurrentTab(initialMode === 'ddt' ? 'ddt' : 'plan');
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] text-[var(--ink-primary)] flex flex-col font-sans transition-[background-color,color] duration-150">
      {/* App Header & Navigation */}
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        tempUnit={tempUnit}
        setTempUnit={setTempUnit}
        hasActiveSession={activeSession.status === 'in_progress'}
        theme={theme}
        setTheme={setTheme}
        primaryTabs={PRIMARY_TABS}
        activePrimary={SUB_SCREENS[currentTab]?.parent ?? currentTab}
      />

      {/* Main Content Area */}
      <main key={currentTab} className="view-in flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-32 md:pb-12">
        {SUB_SCREENS[currentTab] && (
          <button
            type="button"
            onClick={() => setCurrentTab(SUB_SCREENS[currentTab].parent)}
            className="mb-4 -ml-1 inline-flex items-center gap-1 text-[15px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            {PRIMARY_TABS.find((t) => t.id === SUB_SCREENS[currentTab].parent)?.label}
          </button>
        )}

        {currentTab === 'plan' && (
          <div className="space-y-6">
            <CalculatorTab
              tempUnit={tempUnit}
              roomTempF={roomTempF}
              onChangeRoomTempF={setRoomTempF}
              customDdt={customDdt}
              onChangeCustomDdt={setCustomDdt}
              initialFlourGrams={calculatorFlourGrams}
              initialStartingVolumeMl={calculatorStartingVolumeMl}
              logs={logs}
              onStartBakeWithValues={handleStartBakeFromCalculator}
              onNavigateToDDT={() => setCurrentTab('ddt')}
              noticeMessage={ddtAppliedNotice}
              onClearNotice={() => setDdtAppliedNotice(null)}
              extraResult={(doughTempF) => (
                <WaterTempInline
                  doughTempF={doughTempF}
                  roomTempF={roomTempF}
                  customWaterTempF={customDdt?.waterTempF ?? null}
                  tempUnit={tempUnit}
                  onMatchRoomTemp={() => setCustomDdt(null)}
                  onOpenDetails={() => setCurrentTab('ddt')}
                />
              )}
            />
            <div className="flex items-center justify-center sm:justify-start gap-6 pt-2 text-[13px] font-semibold text-[var(--ink-secondary)]">
              <button
                type="button"
                className="cursor-pointer hover:text-[var(--ink-primary)] transition-colors duration-150"
                onClick={() => setCurrentTab('recipe')}
              >
                Recipe &amp; vessel sizing ›
              </button>
              <button
                type="button"
                className="cursor-pointer hover:text-[var(--ink-primary)] transition-colors duration-150"
                onClick={() => setCurrentTab('references')}
              >
                Guides &amp; references ›
              </button>
            </div>
          </div>
        )}

        {currentTab === 'ddt' && (
          <DDTCalculator
            tempUnit={tempUnit}
            roomTempF={roomTempF}
            defaultDDT={activeDoughTempF}
            onApplyDDTToDoughTemp={(val, waterTempF, airTempF) => {
              const roundedAir = Math.round(airTempF);
              const roundedDdt = Math.round(val);
              const roundedWater = Math.round(waterTempF);
              setRoomTempF(roundedAir);
              if (roundedDdt === roundedAir && roundedWater === roundedAir) {
                setCustomDdt(null);
              } else {
                setCustomDdt({ doughTempF: roundedDdt, waterTempF: roundedWater });
              }
              const displayVal = tempUnit === 'F' ? `${roundedDdt}°F` : `${fahrenheitToCelsius(roundedDdt)}°C`;
              const loggedCal = calibrateTargetRiseForTemp(logs, roundedDdt);
              const nextRise = loggedCal ? loggedCal.targetRise : getGuideForTemperature(roundedDdt).targetRise;
              setDdtAppliedNotice(
                `Applied ${displayVal} as target dough temperature. Fridge target rise set to +${nextRise}%${loggedCal ? ' (calibrated)' : ''}.`
              );
              setTimeout(() => setDdtAppliedNotice(null), 6000);
              setCurrentTab('plan');
            }}
          />
        )}

        {currentTab === 'bake' && (
          <NowScreen
            session={activeSession}
            setSession={setActiveSession}
            logs={logs}
            tempUnit={tempUnit}
            runtime={runtime}
            onSaveToLog={handleSaveToLog}
            onOpenSteps={() => setCurrentTab('tracker')}
            onOpenCheck={() => setCurrentTab('bulk-o-matic')}
            onStartNewBake={() => setCurrentTab('plan')}
            onResetBake={handleResetBake}
            onAbandonBake={handleAbandonBake}
          />
        )}

        {currentTab === 'tracker' && (
          <ActiveTrackerTab
            session={activeSession}
            setSession={setActiveSession}
            logs={logs}
            tempUnit={tempUnit}
            runtime={runtime}
            onSaveToLog={handleSaveToLog}
            onOpenBulkOMatic={() => setCurrentTab('bulk-o-matic')}
            onStartNewBake={() => setCurrentTab('plan')}
            onResetBake={handleResetBake}
            onAbandonBake={handleAbandonBake}
          />
        )}

        {currentTab === 'bulk-o-matic' && (
          <BulkOMaticTab
            session={activeSession}
            setSession={setActiveSession}
            onProceedToShape={() => {
              const now = new Date();
              const hhmm = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
              setActiveSession((prev) => ({
                ...prev,
                bulkEndTime: prev.bulkEndTime || hhmm,
              }));
              if (runtime.step < 5) runtime.setStep(5);
              setCurrentTab('bake');
            }}
          />
        )}

        {currentTab === 'recipe' && (
          <RecipeTab
            onLoadRecipeIntoCalculator={handleLoadRecipeIntoCalculator}
          />
        )}

        {currentTab === 'log' && (
          <BakersLogTab
            logs={logs}
            onSelectSessionToEdit={(s) => {
              setActiveSession(s);
              setCurrentTab(s.status === 'in_progress' ? mobileBakeTab() : 'tracker');
            }}
            onUpdateSession={handleUpdateSession}
            onDeleteSession={handleDeleteSession}
            onCalibrateNewBake={handleCalibrateNewBake}
            tempUnit={tempUnit}
            onExportLogs={handleExportLogs}
            onImportLogs={handleImportLogs}
          />
        )}

        {currentTab === 'references' && <ReferencesTab />}
      </main>

      {/* Mobile dock: the three screens */}
      <nav
        aria-label="Primary"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[var(--surface-page)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 flex items-stretch gap-2"
      >
        {PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = (SUB_SCREENS[currentTab]?.parent ?? currentTab) === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCurrentTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex-1 h-12 rounded-xl flex items-center justify-center gap-2 transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] touch-manipulation cursor-pointer ${
                active
                  ? 'bg-amber-600 text-white dark:text-stone-950 font-semibold'
                  : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[13px] font-semibold">{tab.label}</span>
              {tab.id === 'bake' && activeSession.status === 'in_progress' && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white dark:bg-stone-950' : 'bg-[var(--ink-primary)]'}`}
                  aria-label="Bake in progress"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <footer className="hidden md:block py-6 border-t border-[var(--border-hairline)] text-center text-[13px] text-[var(--ink-muted)]">
        Based on{' '}
        <a
          href="https://thesourdoughjourney.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--ink-primary)] underline-offset-4 hover:underline"
        >
          The Sourdough Journey
        </a>{' '}
        (Tom Cucuzza) and{' '}
        <a
          href="https://www.the-sourdough-framework.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--ink-primary)] underline-offset-4 hover:underline"
        >
          The Bread Code
        </a>{' '}
        (Hendrik Kleinwächter)
      </footer>
    </div>
  );
}
