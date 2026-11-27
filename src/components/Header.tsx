import { type ComponentType } from 'react';
import { BookOpen, Sun, Moon } from 'lucide-react';
import { TempUnit } from '../types';
import { SourdoughLoafLogo } from './SourdoughLoafLogo';
import { Button } from './ui/button';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  tempUnit: TempUnit;
  setTempUnit: (unit: TempUnit) => void;
  hasActiveSession?: boolean;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  primaryTabs: readonly { id: string; label: string; icon: ComponentType<{ className?: string }> }[];
  activePrimary: string;
}

export function Header({
  currentTab,
  setCurrentTab,
  tempUnit,
  setTempUnit,
  hasActiveSession,
  theme,
  setTheme,
  primaryTabs,
  activePrimary,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-[var(--surface-page)]/90 backdrop-blur-md border-b border-[var(--border-hairline)] text-[var(--ink-primary)] transition-[background-color,border-color] duration-150">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Brand wordmark: noticeably stronger visual presence than nav links */}
          <button
            type="button"
            className="flex items-center gap-2.5 cursor-pointer group text-left transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none"
            onClick={() => setCurrentTab('plan')}
          >
            <SourdoughLoafLogo className="w-9 h-9" />
            <span className="font-display font-bold text-[22px] sm:text-[24px] tracking-[-0.03em] leading-none text-[var(--ink-primary)]">
              Ferment
            </span>
          </button>

          {/* Single-line desktop navigation */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1"
          >
            {primaryTabs.map((tab) => {
              const isActive = activePrimary === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCurrentTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex items-center gap-2 px-3.5 h-10 rounded-xl text-[15px] cursor-pointer transition-[background-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-semibold'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]/60 font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === 'bake' && hasActiveSession && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[var(--ink-primary)]"
                      aria-label="Bake in progress"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Utility controls: Help, Theme, Unit segmented control */}
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCurrentTab('references')}
              className={`w-9 h-9 rounded-xl ${
                currentTab === 'references'
                  ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
              title="Guides and references"
              aria-label="Guides and references"
            >
              <BookOpen className="w-4 h-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="w-9 h-9 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </Button>

            {/* Connected temperature unit segmented control */}
            <div
              role="radiogroup"
              aria-label="Temperature unit"
              className="inline-flex rounded-xl p-0.5 bg-[var(--surface-subtle)]"
            >
              {(['F', 'C'] as const).map((unit) => {
                const selected = tempUnit === unit;
                return (
                  <button
                    key={unit}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setTempUnit(unit)}
                    className={`px-2.5 h-8 text-[13px] font-semibold tabular-nums rounded-lg transition-[background-color,color,box-shadow] duration-150 touch-manipulation cursor-pointer ${
                      selected
                        ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    °{unit}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
