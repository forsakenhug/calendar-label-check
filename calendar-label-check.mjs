import { readFileSync } from 'node:fs';

const format = (locale, date, options) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('date must be YYYY-MM-DD');
  }
  const date = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) {
    throw new Error('date does not exist');
  }
  return date;
}
function check(trace) {
  if (!trace || typeof trace.locale !== 'string' ||
      Intl.DateTimeFormat.supportedLocalesOf([trace.locale]).length !== 1) {
    throw new Error('locale must be supported by this Node/ICU runtime');
  }
  const { locale, firstWeekday, observed } = trace;
  if (!Number.isInteger(firstWeekday) || firstWeekday < 0 || firstWeekday > 6) {
    throw new Error('firstWeekday must be an integer from Sunday (0) to Saturday (6)');
  }
  if (!observed || !['month', 'selected', 'dayLabel'].every(k => typeof observed[k] === 'string') ||
      !Array.isArray(observed.weekdays) || observed.weekdays.length !== 7 ||
      !observed.weekdays.every(text => typeof text === 'string')) {
    throw new Error('observed must provide month, selected, dayLabel and seven weekdays');
  }
  const date = isoDate(trace.date);
  const expected = {
    month: format(locale, date, { month: 'long', year: 'numeric' }),
    selected: format(locale, date, { dateStyle: 'medium' }),
    dayLabel: format(locale, date, { dateStyle: 'full' }),
    weekdays: Array.from({ length: 7 }, (_, i) =>
      format(locale, new Date(Date.UTC(2000, 0, 2 + (firstWeekday + i) % 7, 12)), { weekday: 'short' })),
  };
  const normalize = text => text.normalize('NFC');
  return ['month', 'selected', 'dayLabel', 'weekdays'].filter(key => {
    if (key === 'weekdays') return expected[key].some((text, i) => normalize(text) !== normalize(observed[key][i]));
    return normalize(expected[key]) !== normalize(observed[key]);
  }).map(key => ({ field: key, expected: expected[key], actual: observed[key] }));
}

try {
  if (process.argv.length !== 3) throw new Error('usage: node calendar-label-check.mjs capture.json');
  const differences = check(JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '')));
  console.log(JSON.stringify({ differences }, null, 2));
  process.exitCode = differences.length ? 1 : 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
