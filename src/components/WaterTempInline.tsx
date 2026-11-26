import { Waves } from 'lucide-react';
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
    r.waterTempF <= 34 ? 'Use ice water.' : r.waterTempF > 105 ? 'Too hot for the starter. Warm the room or flour instead.' : null;

  return (
    <div className="rounded-xl bg-sky-500/10 border border-sky-500/20 p-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 flex items-center gap-1">
            <Waves className="w-3.5 h-3.5" /> Water temp
            <InfoTip label="About water temp">
              Water = 3 × dough temp − room − flour, with flour at room temp and hand mixing. For a mixer, starter or
              different flour temps, open the full calculator.
            </InfoTip>
          </div>
          <div className="font-mono text-2xl font-black text-sky-800 dark:text-sky-300 leading-tight">{fmt(r.waterTempF)}</div>
        </div>
        <div className="text-right space-y-1">
          <div className="text-[11px] text-stone-500 dark:text-stone-400">Room</div>
          <Stepper value={roomF} display={fmt(roomF)} onChange={setRoomF} step={1} min={50} max={95} label="room temp" />
        </div>
      </div>
      {warn && <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">{warn}</p>}
      {onOpenDetails && (
        <button type="button" onClick={onOpenDetails} className="text-xs font-semibold text-amber-700 dark:text-amber-400 cursor-pointer">
          Mixer, starter or flour temps ›
        </button>
      )}
    </div>
  );
}
