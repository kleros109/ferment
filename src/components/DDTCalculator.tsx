import { useState, useMemo, useEffect } from 'react';
import {
  ArrowRight,
  SlidersHorizontal,
  Minus,
  Plus,
  ChevronDown,
} from 'lucide-react';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { TempUnit } from '../types';
import {
  calculateDDTWaterTemp,
  fahrenheitToCelsius,
  celsiusToFahrenheit,
} from '../utils/fermentCalculations';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { SegmentedControl } from './ui/segmented-control';

interface DDTCalculatorProps {
  tempUnit: TempUnit;
  roomTempF?: number;
  onApplyDDTToDoughTemp?: (ddtInF: number, waterTempF: number, airTempF: number) => void;
  className?: string;
  defaultDDT?: number;
}

const STATUS_LABEL: Record<string, string> = {
  optimal: 'Optimal range',
  warm: 'Warm water',
  cool: 'Cool water',
  ice_required: 'Ice water needed',
  hot_warning: 'Hot water caution',
  danger_hot: 'Too hot for starter',
};

export function DDTCalculator({
  tempUnit,
  roomTempF = 70,
  onApplyDDTToDoughTemp,
  className = '',
  defaultDDT,
}: DDTCalculatorProps) {
  const [ddtF, setDdtF] = useState<number>(defaultDDT ?? roomTempF);
  const [airTempF, setAirTempF] = useState<number>(roomTempF);
  const [flourTempF, setFlourTempF] = useState<number>(roomTempF);
  const [starterTempF, setStarterTempF] = useState<number>(roomTempF);
  const [includeStarter, setIncludeStarter] = useState<boolean>(false);
  const [customFrictionF, setCustomFrictionF] = useState<number>(0);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [showBreakdown, setShowBreakdown] = useState<boolean>(false);
  const [showTips, setShowTips] = useState<boolean>(false);

  useEffect(() => {
    setAirTempF(roomTempF);
    setFlourTempF(roomTempF);
    setStarterTempF(roomTempF);
  }, [roomTempF]);

  const step = tempUnit === 'F' ? 1 : 0.5;
  const roundVal = (val: number) => (tempUnit === 'F' ? Math.round(val) : Math.round(val * 2) / 2);

  const activeDDT = tempUnit === 'F' ? ddtF : fahrenheitToCelsius(ddtF);
  const activeAir = tempUnit === 'F' ? airTempF : fahrenheitToCelsius(airTempF);
  const activeFlour = tempUnit === 'F' ? flourTempF : fahrenheitToCelsius(flourTempF);
  const activeStarter = tempUnit === 'F' ? starterTempF : fahrenheitToCelsius(starterTempF);
  const activeFriction = tempUnit === 'F' ? customFrictionF : Math.round(((customFrictionF * 5) / 9) * 10) / 10;

  const calculation = useMemo(() => {
    return calculateDDTWaterTemp({
      desiredDoughTemp: activeDDT,
      airTemp: activeAir,
      flourTemp: activeFlour,
      starterTemp: includeStarter ? activeStarter : undefined,
      includeStarter,
      frictionFactor: activeFriction,
      unit: tempUnit,
    });
  }, [activeDDT, activeAir, activeFlour, activeStarter, includeStarter, activeFriction, tempUnit]);

  const handleDdtChange = (val: number) => setDdtF(tempUnit === 'F' ? val : celsiusToFahrenheit(val));
  const handleAirChange = (val: number) => setAirTempF(tempUnit === 'F' ? val : celsiusToFahrenheit(val));
  const handleFlourChange = (val: number) => setFlourTempF(tempUnit === 'F' ? val : celsiusToFahrenheit(val));
  const handleStarterChange = (val: number) => setStarterTempF(tempUnit === 'F' ? val : celsiusToFahrenheit(val));

  const presets =
    tempUnit === 'F'
      ? [
          { label: '72°F', value: 72 },
          { label: '75°F', value: 75 },
          { label: '78°F', value: 78 },
          { label: '80°F', value: 80 },
        ]
      : [
          { label: '22°C', value: 22.2 },
          { label: '24°C', value: 24 },
          { label: '25.5°C', value: 25.5 },
          { label: '27°C', value: 26.7 },
        ];

  const matchedPreset = presets.find((p) => Math.abs(activeDDT - p.value) < 0.3)?.value ?? -1;

  return (
    <div className={`space-y-6 ${className}`}>
      <div>
        <h1 className="font-display text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink-primary)]">
          Water temperature calculator
        </h1>
        <p className="text-[15px] text-[var(--ink-muted)] mt-1 max-w-[65ch]">
          Match dough temp to room temp for room-temperature water and accurate aliquot tracking. Use this calculator
          when your kitchen is unusually cold or hot (hand mixing uses 0°{tempUnit} friction).
        </p>
      </div>

      <Card>
        <CardContent className="p-5 sm:p-6 space-y-6">
          {/* Quick target presets */}
          <div className="space-y-2">
            <div className="text-[13px] font-medium text-[var(--ink-muted)]">Target dough temperature presets</div>
            <SegmentedControl<number>
              ariaLabel="Desired dough temperature presets"
              options={presets}
              value={matchedPreset}
              onChange={handleDdtChange}
            />
          </div>

          {/* Inputs: flattened with hairline spacing instead of nested card cages */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-5 border-t border-[var(--border-hairline)]">
            <TempInputField
              label="Desired dough temp"
              unit={tempUnit}
              value={activeDDT}
              step={step}
              onChange={handleDdtChange}
              onDecrease={() => handleDdtChange(roundVal(activeDDT - step))}
              onIncrease={() => handleDdtChange(roundVal(activeDDT + step))}
            />
            <TempInputField
              label="Room air temp"
              unit={tempUnit}
              value={activeAir}
              step={step}
              onChange={handleAirChange}
              onDecrease={() => handleAirChange(roundVal(activeAir - step))}
              onIncrease={() => handleAirChange(roundVal(activeAir + step))}
            />
            <TempInputField
              label="Flour temp"
              unit={tempUnit}
              value={activeFlour}
              step={step}
              onChange={handleFlourChange}
              onDecrease={() => handleFlourChange(roundVal(activeFlour - step))}
              onIncrease={() => handleFlourChange(roundVal(activeFlour + step))}
              actionLabel="Match air"
              onAction={() => handleFlourChange(activeAir)}
            />
          </div>

          {/* 4th factor & mixer friction */}
          <Collapsible
            open={showAdvanced}
            onOpenChange={setShowAdvanced}
            className="pt-5 border-t border-[var(--border-hairline)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2.5 cursor-pointer text-[15px] font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={includeStarter}
                  onChange={(e) => setIncludeStarter(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent-fill)] rounded cursor-pointer"
                />
                <span>Include starter temperature (4-factor formula)</span>
              </label>

              <CollapsibleTrigger className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showAdvanced ? 'Hide mixer friction' : 'Stand mixer friction'}</span>
              </CollapsibleTrigger>
            </div>

            {includeStarter && (
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Starter temperature</div>
                  <div className="text-[13px] text-[var(--ink-muted)]">
                    Starter refreshed on the counter usually matches room air temperature.
                  </div>
                </div>
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => handleStarterChange(roundVal(activeStarter - step))}
                    aria-label="Decrease starter temperature"
                  >
                    <Minus className="w-4 h-4" />
                  </Button>
                  <div className="relative w-24">
                    <Input
                      type="number"
                      step={step}
                      value={activeStarter}
                      onChange={(e) => handleStarterChange(parseFloat(e.target.value) || 0)}
                      className="text-center font-semibold tabular-nums pr-7"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] text-[var(--ink-muted)] pointer-events-none">
                      °{tempUnit}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => handleStarterChange(roundVal(activeStarter + step))}
                    aria-label="Increase starter temperature"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleStarterChange(activeAir)}
                    className="h-10"
                  >
                    Match room
                  </Button>
                </div>
              </div>
            )}

            <CollapsiblePanel>
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Mixing friction factor</div>
                  <div className="text-[13px] text-[var(--ink-muted)]">
                    Hand mixing adds 0° friction. Stand mixers typically add 5°F to 10°F.
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative w-28">
                    <Input
                      type="number"
                      step={tempUnit === 'F' ? 1 : 0.5}
                      value={activeFriction}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value) || 0;
                        setCustomFrictionF(tempUnit === 'F' ? v : Math.round((v * 9) / 5));
                      }}
                      className="font-semibold tabular-nums pr-8"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] text-[var(--ink-muted)]">
                      °{tempUnit}
                    </span>
                  </div>
                  {customFrictionF !== 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomFrictionF(0)}
                      className="text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </CollapsiblePanel>
          </Collapsible>
        </CardContent>
      </Card>

      {/* Result panel */}
      <Card className="border-[var(--border-strong)]">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-[32px] sm:text-[36px] font-bold tabular-nums leading-none tracking-[-0.03em] text-[var(--ink-primary)]">
                {calculation.waterTemp}°{tempUnit}
                <span className="text-[15px] font-sans font-medium text-[var(--ink-muted)] ml-2.5">
                  ({tempUnit === 'F' ? `${calculation.waterTempC}°C` : `${calculation.waterTempF}°F`})
                </span>
              </h2>
              <p className="text-[15px] text-[var(--ink-secondary)]">
                Water temperature for {activeDDT}°{tempUnit} dough ·{' '}
                <span className="font-semibold text-[var(--ink-primary)]">
                  {STATUS_LABEL[calculation.status] ?? 'Optimal range'}
                </span>
              </p>
            </div>

            {onApplyDDTToDoughTemp && (
              <Button
                type="button"
                size="lg"
                onClick={() => onApplyDDTToDoughTemp(ddtF, calculation.waterTempF, airTempF)}
                className="w-full sm:w-auto shrink-0"
              >
                <span>Apply {activeDDT}°{tempUnit} to Plan</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>

          <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-[65ch]">
            {calculation.statusMessage}
          </p>

          <Collapsible
            open={showBreakdown}
            onOpenChange={setShowBreakdown}
            className="pt-3 border-t border-[var(--border-hairline)] space-y-2"
          >
            <CollapsibleTrigger className="flex items-center justify-between w-full text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] py-1 cursor-pointer transition-colors duration-150">
              <span>Formula breakdown ({calculation.factorsCount}-factor)</span>
              <span className="inline-flex items-center gap-1">
                {showBreakdown ? 'Hide' : 'Show'}
                <ChevronDown className="collapsible-chevron w-4 h-4" />
              </span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] text-[13px] tabular-nums leading-relaxed text-[var(--ink-secondary)]">
                <div>
                  Water = ({calculation.factorsCount} × {activeDDT}°) - ({activeAir}° air + {activeFlour}° flour
                  {includeStarter ? ` + ${activeStarter}° starter` : ''}
                  {activeFriction ? ` + ${activeFriction}° friction` : ''})
                </div>
                <div className="font-semibold text-[var(--ink-primary)] mt-1">
                  = {calculation.totalTempSum}° - {calculation.subtotalKnown}° = {calculation.waterTemp}°{tempUnit}
                </div>
              </div>
            </CollapsiblePanel>
          </Collapsible>
        </CardContent>
      </Card>

      {/* Collapsible tips */}
      <Card>
        <Collapsible open={showTips} onOpenChange={setShowTips}>
        <CollapsibleTrigger className="flex items-center justify-between w-full px-5 py-4 text-[15px] font-semibold text-[var(--ink-primary)] cursor-pointer">
          <span>Tips for blending tap water and protecting starter</span>
          <ChevronDown className="collapsible-chevron w-4 h-4 text-[var(--ink-muted)]" />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <CardContent className="px-5 pb-5 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-5 border-t border-[var(--border-hairline)]">
            <div className="pt-4 space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Blending tap water</h3>
              <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed">
                Blend hot and cold tap water in a pitcher and stir with a digital probe thermometer before weighing into your bowl.
              </p>
            </div>
            <div className="pt-4 space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Protecting starter microbes</h3>
              <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed">
                If water exceeds 100°F (38°C) to warm chilly flour, mix water and flour first, then add starter once dough drops below 90°F.
              </p>
            </div>
          </CardContent>
        </CollapsiblePanel>
        </Collapsible>
      </Card>
    </div>
  );
}

function TempInputField({
  label,
  unit,
  value,
  step,
  onChange,
  onDecrease,
  onIncrease,
  actionLabel,
  onAction,
}: {
  label: string;
  unit: TempUnit;
  value: number;
  step: number;
  onChange: (v: number) => void;
  onDecrease: () => void;
  onIncrease: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[13px] font-semibold text-[var(--ink-primary)]">{label}</label>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="text-[13px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] underline-offset-4 hover:underline cursor-pointer transition-colors duration-150"
          >
            {actionLabel}
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <Button type="button" variant="outline" size="icon" onClick={onDecrease} aria-label={`Decrease ${label}`}>
          <Minus className="w-4 h-4" />
        </Button>
        <div className="relative flex-1">
          <Input
            type="number"
            step={step}
            value={value}
            onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
            className="text-center font-semibold tabular-nums text-[20px] pr-8"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px] text-[var(--ink-muted)] pointer-events-none">
            °{unit}
          </span>
        </div>
        <Button type="button" variant="outline" size="icon" onClick={onIncrease} aria-label={`Increase ${label}`}>
          <Plus className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
