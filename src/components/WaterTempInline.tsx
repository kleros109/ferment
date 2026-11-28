import { TempUnit } from '../types';
import { fahrenheitToCelsius } from '../utils/fermentCalculations';
import { InfoTip } from './ui/info-tip';

/**
 * Water temperature summary inside the Plan answer card.
 *
 * Default (Bread Code model): dough temp equals kitchen room temp, so water is
 * simply room temperature. Only when the baker explicitly overrides dough temp
 * via the DDT calculator do we show a custom heated/chilled water target and a
 * one-tap reset back to room temperature.
 */
export function WaterTempInline({
  doughTempF,
  roomTempF,
  customWaterTempF,
  tempUnit,
  onMatchRoomTemp,
  onOpenDetails,
}: {
  doughTempF: number;
  roomTempF: number;
  customWaterTempF: number | null;
  tempUnit: TempUnit;
  onMatchRoomTemp?: () => void;
  onOpenDetails?: () => void;
}) {
  const fmt = (f: number) => (tempUnit === 'F' ? `${Math.round(f)}°F` : `${fahrenheitToCelsius(f)}°C`);
  const isCustom = customWaterTempF !== null;

  if (!isCustom) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <div className="text-[var(--ink-secondary)] tabular-nums">
          Water: <strong className="text-[var(--ink-primary)] font-semibold">{fmt(roomTempF)} (room temp)</strong>{' '}
          <InfoTip label="How to get room-temp water">
            Leave a jar of water on the counter ahead of time (when you feed your starter), or run the tap until it
            reads {fmt(roomTempF)}. Used cold tap water instead? No problem: just probe your dough on Step 3 and Ferment
            will adjust your target rise.
          </InfoTip>
        </div>
        {onOpenDetails && (
          <button
            type="button"
            onClick={onOpenDetails}
            className="font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer"
          >
            Target a different dough temp ›
          </button>
        )}
      </div>
    );
  }

  const warn =
    customWaterTempF <= 34
      ? 'Use ice water.'
      : customWaterTempF > 105
        ? 'Too hot for the starter. Warm the room or flour instead.'
        : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[13px] text-[var(--ink-secondary)] tabular-nums">
          Water: <strong className="text-[var(--ink-primary)] font-semibold">{fmt(customWaterTempF)}</strong>{' '}
          <span>
            (for {fmt(doughTempF)} dough in a {fmt(roomTempF)} room)
          </span>
        </div>
        <div className="flex items-center gap-3 text-[13px]">
          {onMatchRoomTemp && (
            <button
              type="button"
              onClick={onMatchRoomTemp}
              className="font-semibold text-[var(--ink-primary)] underline-offset-4 hover:underline cursor-pointer"
            >
              Match kitchen
            </button>
          )}
          {onOpenDetails && (
            <button
              type="button"
              onClick={onOpenDetails}
              className="font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer"
            >
              Edit ›
            </button>
          )}
        </div>
      </div>
      {warn && <p className="text-[13px] font-semibold text-[var(--ink-primary)]">{warn}</p>}
    </div>
  );
}
