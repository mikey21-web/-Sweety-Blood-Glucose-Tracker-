const SLOTS = [
  { key: 'morning', label: 'Morning (fasting)', short: 'Morning', hour: 7 },
  { key: 'after_breakfast', label: 'After breakfast', short: 'Breakfast', hour: 9 },
  { key: 'after_lunch', label: 'After lunch', short: 'Lunch', hour: 14 },
  { key: 'after_dinner', label: 'After dinner', short: 'Dinner', hour: 20 },
];

const SLOT_KEYS = SLOTS.map((slot) => slot.key);

const SLOT_LABELS = Object.fromEntries(SLOTS.map((slot) => [slot.key, slot.label]));

// Fingerstick readings only carry a date and a slot. For the AGP we assume a
// typical clock time per slot so readings can be folded into a 24-hour profile.
const SLOT_HOURS = Object.fromEntries(SLOTS.map((slot) => [slot.key, slot.hour]));

function slotLabel(key) {
  return SLOT_LABELS[key] || String(key);
}

function slotIndex(key) {
  return SLOT_KEYS.indexOf(key);
}

module.exports = { SLOTS, SLOT_KEYS, SLOT_HOURS, slotLabel, slotIndex };
