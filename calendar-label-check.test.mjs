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
