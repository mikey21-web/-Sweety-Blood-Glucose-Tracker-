import { SLOTS, formatGlucose, glucoseTone } from '../utils.js';

export default function SlotProgress({ readings, unit, target, onPick }) {
  const bySlot = new Map(readings.map((reading) => [reading.slot, reading]));

  return (
    <ol className="slot-progress" aria-label="Readings for this day">
      {SLOTS.map((slot) => {
        const reading = bySlot.get(slot.key);
        return (
          <li key={slot.key}>
            <button
              type="button"
              className={reading ? 'slot-chip filled' : 'slot-chip'}
              onClick={() => onPick(slot.key)}
              aria-label={
                reading
                  ? `Edit ${slot.label} reading, ${formatGlucose(reading.value, unit)}`
                  : `Log ${slot.label} reading`
              }
            >
              <span className="slot-chip-name">{slot.short}</span>
              <span className={`slot-chip-value ${reading ? `tone-${glucoseTone(reading.value, target)}` : ''}`}>
                {reading ? formatGlucose(reading.value, unit) : 'Add'}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
