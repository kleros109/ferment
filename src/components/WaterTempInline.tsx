import { TempUnit } from '../types';
import { calculateDDTWaterTemp, fahrenheitToCelsius } from '../utils/fermentCalculations';
import { usePersistentState } from '../lib/usePersistentState';
import { Stepper } from './CalculatorTab';
import { InfoTip } from './ui/info-tip';

/** Water temp for the planned dough temp, inline on Plan. Hand mix, flour at room temp. */
export function WaterTempInline({
  doughTempF,
  tempUnit,
  onOpenDetails,
}: {
  doughTempF: number;
  tempUnit: TempUnit;
  onOpenDetails?: () => void;
}) {
  const [roomF, setRoomF] = usePersistentState<number>('ferment_room_temp_f', 70);
  const r = calculateDDTWaterTemp({ desiredDoughTemp: doughTempF, airTemp: roomF, flourTemp: roomF, frictionFactor: 0, unit: 'F' });
  const fmt = (f: number) => (tempUnit === 'F' ? `${Math.round(f)}°F` : `${fahrenheitToCelsius(f)}°C`);
  const warn =
    r.waterTempF <= 34
      ? 'Use ice water.'
      : r.waterTempF > 105
        ? 'Too hot for the starter. Warm the room or flour instead.'
        : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[13px] font-medium text-[var(--ink-muted)] flex items-center gap-1">
            Water temp
            <InfoTip label="About water temp">
              Water = 3 × dough temp - room - flour, with flour at room temp and hand mixing. For a mixer, starter, or
              different flour temps, open the full water calculator.
            </InfoTip>
          </div>
          <div className="font-display text-[20px] font-bold tabular-nums text-[var(--ink-primary)] leading-tight mt-0.5">
            {fmt(r.waterTempF)}
          </div>
        </div>
        <div className="text-right space-y-1">
          <div className="text-[13px] text-[var(--ink-muted)]">Room temp</div>
          <Stepper value={roomF} display={fmt(roomF)} onChange={setRoomF} step={1} min={50} max={95} label="room temp" />
        </div>
      </div>

      {warn && <p className="text-[13px] font-semibold text-[var(--ink-primary)]">{warn}</p>}

      {onOpenDetails && (
        <button
          type="button"
          onClick={onOpenDetails}
          className="text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors duration-150 cursor-pointer"
        >
          Adjust mixer, starter, or flour temp ›
        </button>
      )}
    </div>
  );
}
