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
function calendarElapsed(trace) {
  const { since, asOf, timeZone, observedDays } = trace;
  if (typeof timeZone !== 'string' || !timeZone || /^[+-]/.test(timeZone)) {
    throw new Error('timeZone must be an IANA timezone name');
  }
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone, calendar: 'gregory',
    numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit' });
  const instant = typeof asOf === 'string' &&
    /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(asOf);
  if (!instant || !Number.isFinite(Date.parse(asOf))) throw new Error('asOf must include a timezone offset or Z');
  isoDate(instant[1]);
  if (!Number.isSafeInteger(observedDays) || observedDays < 0) {
    throw new Error('observedDays must be a non-negative safe integer');
  }
  const parts = Object.fromEntries(formatter.formatToParts(new Date(asOf)).map(x => [x.type, x.value]));
  const localDate = [parts.year.padStart(4,'0'), parts.month, parts.day].join('-');
  if ([since, localDate, instant[1]].some(x => typeof x !== 'string' || !/^[1-9]\d{3}-/.test(x))) {
    throw new Error('calendar elapsed dates must be in years 1000 to 9999');
  }
  const expected = Math.max(0, (+isoDate(localDate) - +isoDate(since)) / 86400000);
  return observedDays === expected ? [] : [{ field:'observedDays', expected, actual:observedDays }];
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
  const trace = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  const differences = trace?.kind === 'calendar-elapsed' ? calendarElapsed(trace) : check(trace);
  console.log(JSON.stringify({ differences }, null, 2));
  process.exitCode = differences.length ? 1 : 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
