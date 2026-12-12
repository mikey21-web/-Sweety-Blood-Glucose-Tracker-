const MMOL_PER_MGDL = 18.0182;

function mgdlToMmol(value) {
  return Math.round((value / MMOL_PER_MGDL) * 10) / 10;
}

function mmolToMgdl(value) {
  return Math.round(value * MMOL_PER_MGDL);
}

module.exports = { MMOL_PER_MGDL, mgdlToMmol, mmolToMgdl };
