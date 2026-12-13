const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const PAGE = { width: 595.28, height: 841.89, margin: 42 };
const COLORS = {
  ink: rgb(0.14, 0.09, 0.09),
  muted: rgb(0.46, 0.39, 0.37),
  accent: rgb(0.7, 0.12, 0.3),
  grid: rgb(0.93, 0.87, 0.85),
  target: rgb(0.85, 0.94, 0.87),
  band: rgb(0.97, 0.89, 0.92),
  median: rgb(0.7, 0.12, 0.3),
};

function toY(topY) {
  return PAGE.height - topY;
}

function drawText(page, text, { x, y, size = 9, font, color = COLORS.ink }) {
  page.drawText(String(text), { x, y: toY(y + size), size, font, color });
}

function drawMetricTable(page, fonts, x, y, summary) {
  const rows = [
    ['Average glucose', summary.average === null ? '-' : `${summary.average} mg/dl`],
    ['GMI (estimated A1c)', summary.gmi === null ? '-' : `${summary.gmi} %`],
    ['Variability (CV)', summary.coefficientOfVariation === null ? '-' : `${summary.coefficientOfVariation} % (goal <= 36%)`],
    ['GRI', `${summary.gri.score} (zone ${summary.gri.zone})`],
    ['MAGE', summary.mage === null ? '-' : `${summary.mage} mg/dl`],
    ['Readings', String(summary.count)],
  ];

  drawText(page, 'GLUCOSE METRICS', { x, y, font: fonts.bold, color: COLORS.muted });
  let cursor = y + 16;
  for (const [label, value] of rows) {
    drawText(page, label, { x, y: cursor, font: fonts.regular, color: COLORS.muted });
    drawText(page, value, { x: x + 150, y: cursor, font: fonts.regular });
    cursor += 14;
  }
  return cursor;
}

function drawRangeBar(page, fonts, x, y, width, percent) {
  const segments = [
    ['veryLow', rgb(0.64, 0.09, 0.1)],
    ['low', rgb(0.81, 0.29, 0.05)],
    ['inRange', rgb(0.18, 0.56, 0.32)],
    ['high', rgb(0.72, 0.53, 0)],
    ['veryHigh', rgb(0.48, 0.25, 0.7)],
  ];

  let cursor = x;
  for (const [key, color] of segments) {
    const segmentWidth = (percent[key] / 100) * width;
    if (segmentWidth <= 0) continue;
    page.drawRectangle({ x: cursor, y: toY(y + 10), width: segmentWidth, height: 10, color });
    cursor += segmentWidth;
  }
  page.drawRectangle({
    x,
    y: toY(y + 10),
    width,
    height: 10,
    borderColor: COLORS.grid,
    borderWidth: 0.6,
  });

  drawText(page, `Very low ${percent.veryLow}%  Low ${percent.low}%  In range ${percent.inRange}%`, {
    x,
    y: y + 16,
    font: fonts.regular,
  });
  drawText(page, `High ${percent.high}%  Very high ${percent.veryHigh}%`, {
    x,
    y: y + 28,
    font: fonts.regular,
  });
  return y + 46;
}

function interpolateAt(rows, hour, key) {
  const exact = rows.find((row) => row.hour === hour);
  if (exact) return exact[key];
  const before = [...rows].reverse().find((row) => row.hour < hour && row[key] !== null);
  const after = rows.find((row) => row.hour > hour && row[key] !== null);
  if (!before && !after) return null;
  if (!before) return after[key];
  if (!after) return before[key];
  const ratio = (hour - before.hour) / (after.hour - before.hour);
  return before[key] + (after[key] - before[key]) * ratio;
}

function drawAgpChart(page, fonts, x, y, width, height, profile, maxValue = 350) {
  const left = x + 30;
  const top = y + 16;
  const plotWidth = width - 38;
  const plotHeight = height - 40;
  const toX = (hour) => left + (hour / 23) * plotWidth;
  const toYPlot = (value) => top + plotHeight - (Math.min(value, maxValue) / maxValue) * plotHeight;

  drawText(page, 'AMBULATORY GLUCOSE PROFILE (percentile bands)', {
    x,
    y,
    font: fonts.bold,
    color: COLORS.muted,
  });

  page.drawRectangle({
    x: left,
    y: toY(top + plotHeight),
    width: plotWidth,
    height: plotHeight,
    color: rgb(1, 0.99, 0.99),
    borderColor: COLORS.grid,
    borderWidth: 0.7,
  });

  for (let value = 0; value <= maxValue; value += 50) {
    const lineY = toY(toYPlot(value));
    page.drawLine({
      start: { x: left, y: lineY },
      end: { x: left + plotWidth, y: lineY },
      thickness: 0.4,
      color: COLORS.grid,
    });
    drawText(page, String(value), { x: x + 2, y: toYPlot(value) - 4, font: fonts.regular, color: COLORS.muted });
  }
  for (let hour = 0; hour < 24; hour += 3) {
    page.drawLine({
      start: { x: toX(hour), y: toY(top) },
      end: { x: toX(hour), y: toY(top + plotHeight) },
      thickness: 0.4,
      color: COLORS.grid,
    });
    drawText(page, `${hour}:00`, { x: toX(hour) - 8, y: top + plotHeight + 6, font: fonts.regular, color: COLORS.muted });
  }

  const rows = profile.filter((row) => row.p50 !== null);
  if (rows.length < 2) {
    drawText(page, 'Not enough data for an AGP yet.', { x: left + 10, y: top + 20, font: fonts.regular, color: COLORS.muted });
    return y + height;
  }

  page.drawRectangle({
    x: left,
    y: toY(toYPlot(70)),
    width: plotWidth,
    height: toYPlot(180) - toYPlot(70),
    color: COLORS.target,
    opacity: 0.7,
  });

  // Fill the bands with thin vertical strips interpolated between the hourly rows.
  const step = 2;
  for (let px = 0; px <= plotWidth; px += step) {
    const hour = (px / plotWidth) * 23;
    const p5 = interpolateAt(rows, hour, 'p5');
    const p25 = interpolateAt(rows, hour, 'p25');
    const p75 = interpolateAt(rows, hour, 'p75');
    const p95 = interpolateAt(rows, hour, 'p95');
    if (p5 === null) continue;

    page.drawRectangle({
      x: left + px,
      y: toY(toYPlot(p95)),
      width: step,
      height: toYPlot(p5) - toYPlot(p95),
      color: COLORS.band,
    });
    page.drawRectangle({
      x: left + px,
      y: toY(toYPlot(p75)),
      width: step,
      height: toYPlot(p25) - toYPlot(p75),
      color: rgb(0.95, 0.76, 0.83),
    });
  }

  for (let index = 1; index < rows.length; index += 1) {
    page.drawLine({
      start: { x: toX(rows[index - 1].hour), y: toY(toYPlot(rows[index - 1].p50)) },
      end: { x: toX(rows[index].hour), y: toY(toYPlot(rows[index].p50)) },
      thickness: 1.6,
      color: COLORS.median,
    });
  }

  return y + height;
}

async function buildAgpPdf({ user, agp, metrics }) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([PAGE.width, PAGE.height]);
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  const x = PAGE.margin;
  let y = 40;

  drawText(page, 'Sweety', { x, y, size: 20, font: fonts.bold });
  y += 26;
  drawText(page, 'Ambulatory Glucose Profile report', { x, y, size: 11, font: fonts.regular, color: COLORS.accent });
  y += 18;
  drawText(
    page,
    `Patient: ${user.name}  |  ${agp.range.start} to ${agp.range.end}  |  ${agp.daysWithData} of ${agp.days} days with data`,
    { x, y, font: fonts.regular, color: COLORS.muted }
  );
  y += 13;
  drawText(page, `Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, {
    x,
    y,
    font: fonts.regular,
    color: COLORS.muted,
  });
  y += 20;

  page.drawLine({
    start: { x, y: toY(y) },
    end: { x: PAGE.width - PAGE.margin, y: toY(y) },
    thickness: 0.7,
    color: COLORS.grid,
  });
  y += 16;

  const afterTable = drawMetricTable(page, fonts, x, y, metrics.summary);
  const afterBar = drawRangeBar(page, fonts, x + 300, y + 16, 210, metrics.summary.timeInRange.percent);
  y = Math.max(afterTable, afterBar) + 24;

  y = drawAgpChart(page, fonts, x, y, PAGE.width - PAGE.margin * 2, 250, agp.profile);
  y += 24;

  drawText(page, 'PERCENTILES', { x, y, font: fonts.bold, color: COLORS.muted });
  y += 14;
  drawText(
    page,
    metrics.summary.percentiles.map((entry) => `p${entry.p}: ${entry.value === null ? '-' : entry.value}`).join('    '),
    { x, y, font: fonts.regular }
  );

  drawText(
    page,
    'This report is informational only and is not a medical device. Discuss results with your care team before changing treatment.',
    { x, y: PAGE.height - 70, font: fonts.regular, color: COLORS.muted }
  );

  return Buffer.from(await pdf.save());
}

module.exports = { buildAgpPdf };
