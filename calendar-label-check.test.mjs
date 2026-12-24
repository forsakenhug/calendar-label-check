import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./calendar-label-check.mjs', import.meta.url));
const ja = {
  locale: 'ja-JP', date: '2026-12-14', firstWeekday: 0,
  observed: { month: '2026年12月', selected: '2026/12/14', dayLabel: '2026年12月14日月曜日',
    weekdays: ['日','月','火','水','木','金','土'] },
};
const en = {
  month: 'December 2026', selected: 'Dec 14, 2026', dayLabel: 'Monday, December 14, 2026',
  weekdays: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],
};
function run(snapshot, status) {
  const folder = mkdtempSync(join(tmpdir(), 'calendar-label-check-'));
  try {
    const fixture = join(folder, 'capture.json');
    writeFileSync(fixture, JSON.stringify(snapshot));
    const out = spawnSync(process.execPath, [cli, fixture], { encoding: 'utf8' });
    assert.equal(out.status, status, out.stderr || out.stdout);
    return status === 2 ? out.stderr : JSON.parse(out.stdout).differences.map(x => x.field);
  } finally {
    rmSync(join(folder, 'capture.json'));
    // The test folder contains no other files.
    rmdirSync(folder);
  }
}
test('English fallback conflicts with app locale in four fields', () => {
  assert.deepEqual(run({ ...ja, observed: en }, 1), ['month','selected','dayLabel','weekdays']);
});
test('Japanese snapshot with Sunday-first override', () => assert.deepEqual(run(ja, 0), []));
test('English snapshot with English app locale', () =>
  assert.deepEqual(run({ ...ja, locale: 'en-US', observed: en }, 0), []));
test('explicit Monday start requires a matching row order', () => {
  assert.deepEqual(run({ ...ja, firstWeekday: 1 }, 1), ['weekdays']);
  assert.deepEqual(run({ ...ja, firstWeekday: 1, observed: { ...ja.observed,
    weekdays: ['月','火','水','木','金','土','日'] } }, 0), []);
});
test('localized visual strings cannot hide an untranslated aria label', () =>
  assert.deepEqual(run({ ...ja, observed: { ...ja.observed, dayLabel: en.dayLabel } }, 1), ['dayLabel']));
test('invalid date and unsupported locale are invalid input', () => {
  assert.match(run({ ...ja, date: '2026-02-30' }, 2), /does not exist/);
  assert.match(run({ ...ja, locale: 'zz-ZZ' }, 2), /supported/);
});
test('malformed weekday rows are invalid input', () =>
  assert.match(run({ ...ja, observed: { ...ja.observed, weekdays: ['月'] } }, 2), /seven weekdays/));

test('calendar elapsed changes at board midnight, not at UTC midnight', () => {
  const trace = {kind:'calendar-elapsed', since:'2026-12-23', timeZone:'America/Fortaleza'};
  assert.deepEqual(run({...trace, asOf:'2026-12-24T02:59:59Z', observedDays:0}, 0), []);
  assert.deepEqual(run({...trace, asOf:'2026-12-24T03:00:00Z', observedDays:0}, 1), ['observedDays']);
  assert.deepEqual(run({...trace, asOf:'2026-12-24T00:00:00-03:00', observedDays:1}, 0), []);
});
test('spring and autumn clock shifts still count civil dates', () => {
  const trace = {kind:'calendar-elapsed', timeZone:'America/New_York'};
  assert.deepEqual(run({...trace,since:'2026-03-08',asOf:'2026-03-09T04:00:00Z',observedDays:1},0), []);
  assert.deepEqual(run({...trace,since:'2026-11-01',asOf:'2026-11-02T04:00:00Z',observedDays:0},0), []);
  assert.deepEqual(run({...trace,since:'2026-11-01',asOf:'2026-11-02T05:00:00Z',observedDays:1},0), []);
});
test('future dates clamp to zero; invalid dates, missing offsets and zones fail', () => {
  const trace = {kind:'calendar-elapsed',since:'2026-12-25',asOf:'2026-12-24T03:00:00Z',timeZone:'America/Fortaleza',observedDays:0};
  assert.deepEqual(run(trace,0), []);
  assert.match(run({...trace,since:'2026-02-30'},2), /does not exist/);
  assert.match(run({...trace,asOf:'2026-12-24T03:00:00'},2), /offset/);
  assert.match(run({...trace,asOf:'2026-02-30T03:00:00Z'},2), /does not exist/);
  assert.match(run({...trace,timeZone:'No/Such_Zone'},2), /time zone/i);
});
