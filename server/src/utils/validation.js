const { SLOT_KEYS } = require('./slots');
const { isRealDate } = require('./dates');

function validateDateInput(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return 'Please choose a date.';
  }
  const date = String(raw).trim();
  if (!isRealDate(date)) {
    return 'Please enter a valid date (YYYY-MM-DD).';
  }
  return null;
}

function validateNotFuture(date, today) {
  if (date > today) return 'Date cannot be in the future.';
  return null;
}

function validateDate(raw, today) {
  return validateDateInput(raw) || validateNotFuture(String(raw).trim(), today);
}

function validateSlot(raw) {
  if (!raw || !SLOT_KEYS.includes(String(raw))) {
    return 'Please choose a valid time slot.';
  }
  return null;
}

function validateValue(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return 'Please enter a glucose value.';
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 40 || value > 600) {
    return 'Value must be between 40 and 600 mg/dl.';
  }
  return null;
}

function validateNotes(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return 'Notes must be text.';
  if (raw.length > 280) return 'Notes must be 280 characters or fewer.';
  return null;
}

module.exports = {
  validateDateInput,
  validateNotFuture,
  validateDate,
  validateSlot,
  validateValue,
  validateNotes,
};
