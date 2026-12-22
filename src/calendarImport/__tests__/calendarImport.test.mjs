// Run: npm run test:calendar
// The PDFs in fixtures/ are made-up calendars from Word, Excel and web page
// layouts. They all hold the same events, so they must all read the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findEvents, guessCategory } from '../findEvents.js';
import { readCalendar } from '../readCalendar.js';
import { changesFrom, compareEvents, rowProblem } from '../compare.js';

const load = name => ({ name, bytes: new Uint8Array(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url))) });
const SEPTEMBER = new Date(2027, 8, 7);
const EXPECTED = [
  '2027-09-11 Harvest Parade',
  '2027-09-13>2027-09-17 Fall Break',
  '2027-09-21 Leadership Lab 3',
  '2027-09-22 Leadership Lab 4',
  '2027-09-22 Rocket Club Regionals Depart',
  '2027-09-27>2027-09-28 Fitness Challenge Part 1',
  '2027-10-02 Autumn Ball at the Maple Street Hall, formal dress required',
  '2027-10-11>2027-10-15 Science Testing',
  '2027-10-20>2027-10-22 Camp Birchwood',
  "2027-10-27 Director's Review",
  '2027-11-11 Veterans Day - No School',
  '2027-11-16 Battalion Awards Night',
  "2027-11-18 Juniors' Last Day",
  '2027-11-20 Maple High Concert 1900',
  '2027-11-23 Battalion Picnic Day',
  '2027-11-24 Last Day of Quarter',
].sort();
const show = e => `${e.date}${e.endDate ? `>${e.endDate}` : ''} ${e.title}`;

for (const name of [
  'word_months.pdf', 'word_table.pdf', 'months.chrome.pdf', 'excel_merged.pdf', 'excel_side.pdf', 'quarter_continuous.chrome.pdf',
  'bars.chrome.pdf', 'list_mil.chrome.pdf', 'list_headed.lo.pdf', 'table_startend.lo.pdf',
]) {
  test(`reads ${name}`, () => {
    const { events, problem } = readCalendar(load(name), SEPTEMBER);
    assert.equal(problem, undefined);
    assert.deepEqual(events.map(show).sort(), EXPECTED);
  });
}

// Boxes with no weekday names above them, class-day letters beside the numbers
// ("4: B"), days of the neighbouring month, shaded breaks and wrapped lines.
test('reads a ruled training calendar without weekday names', () => {
  const { events, problem } = readCalendar(load('ruled_no_weekdays.pdf'), new Date(2026, 11, 21));
  assert.equal(problem, undefined);
  assert.deepEqual(events.map(show).sort(), [
    '2027-01-31 Duty Platoon: 5/C',
    '2027-02-02 LATE START: PLC',
    '2027-02-02>2027-02-03 Leadership Lab 4: Squad Drill',
    '2027-02-03 0830-1500: Reading Day @ Elm School (Care Tm)',
    '2027-02-05 End Q2',
    '2027-02-06 SAT',
    '2027-02-07>2027-02-11 Camp-TBD?',
    '2027-02-07 Duty Platoon: 6/C',
    '2027-02-09>2027-02-11 AP Testing',
    '2027-02-10 8th Graders’ Visit',
    '2027-02-10 1900: CG- Jazz Band (4/C:P)',
    '2027-02-12>2027-02-13 President’s Day Weekend - No School',
    '2027-02-15 President’s Day - No School',
    '2027-02-26 Senior’s Last Day',
    '2027-02-26 Senior Walk',
    '2027-02-28 Spring Sports Begin',
    '2027-03-07>2027-03-13 City Schools Spring Break',
    '2027-03-19 Holiday OR Snow Make-Up Day, If Needed - No School',
  ].sort());
});

test('says plainly why a PDF can\'t be read', () => {
  assert.match(readCalendar(load('scan.pdf')).problem, /scan or a picture/);
  assert.match(readCalendar(load('locked.pdf')).problem, /locked/);
  assert.match(readCalendar({ name: 'x.pdf', bytes: new Uint8Array([1, 2, 3]) }).problem, /isn't a PDF/);
});

// A page made from plain lines of text.
const page = lines => ({
  width: 612, height: 792, boxes: [], hasImage: false, unreadable: 0,
  words: lines.flatMap((l, i) => { let x = 40; return l.split(' ').map((str) => { const w = { str, x0: x, x1: x + str.length * 5, y: 60 + i * 24, size: 10 }; x = w.x1 + 3; return w; }); }),
});
const read = (lines, today = new Date(2026, 11, 21)) => findEvents({ pages: [page(lines)] }, { today }).map(show);

test('reads the ways people write dates', () => {
  assert.deepEqual(read(['Jan 5, 2027 - Drill Meet']), ['2027-01-05 Drill Meet']);
  assert.deepEqual(read(['15 JAN 27 Raider Practice']), ['2027-01-15 Raider Practice']);
  assert.deepEqual(read(['1/15/27 Raider Practice']), ['2027-01-15 Raider Practice']);
  assert.deepEqual(read(['January 15th 2027: Raider Practice']), ['2027-01-15 Raider Practice']);
  assert.deepEqual(read(['Dec 21 - Jan 1 Winter Break']), ['2026-12-21>2027-01-01 Winter Break']);
  assert.deepEqual(read(['28 Jan - 2 Feb JCLC']), ['2027-01-28>2027-02-02 JCLC']);
  assert.deepEqual(read(['2027-02-03 Inspection']), ['2027-02-03 Inspection']);
});

test('picks the year from the school year, or the months ahead', () => {
  assert.deepEqual(read(['Maple Battalion SY26-27', 'Oct 3 Drill Meet', 'Mar 6 Drill State']), ['2026-10-03 Drill Meet', '2027-03-06 Drill State']);
  assert.deepEqual(read(['Feb 10 Ball']), ['2027-02-10 Ball']);
});

test('leaves out notes, headings and dates that don\'t exist', () => {
  assert.deepEqual(read(['Updated 7 April 2026', 'Date Event', 'Feb 30 Nothing', 'Feb 3 Parade']), ['2027-02-03 Parade']);
});

test('sorts events into types', () => {
  assert.equal(guessCategory('Memorial Day - No School'), 'holiday');
  assert.equal(guessCategory('Leadership Lab 16'), 'training');
  assert.equal(guessCategory('Raider Nationals'), 'competition');
  assert.equal(guessCategory('Military Ball'), 'ceremony');
  assert.equal(guessCategory('Picnic'), 'event');
});

// ─── Uploading again ────────────────────────────────────────────────────────
const TODAY = '2026-04-01';
const ev = (date, title, more) => ({ date, title, category: 'event', ...more });
// What the calendar holds after publishing these rows.
function publish(existing, rows) {
  const { save, remove } = changesFrom(rows);
  const map = new Map(existing.map(e => [e.id, e]));
  for (const { id, data } of save) map.set(id, { ...map.get(id), ...data, id });
  remove.forEach(id => map.delete(id));
  return [...map.values()];
}

test('the same PDF twice changes nothing', () => {
  const pdf = [ev('2026-04-04', 'Parade'), ev('2026-04-06', 'Break', { endDate: '2026-04-10' }), ev('2026-04-08', 'Lab'), ev('2026-04-15', 'Lab')];
  const once = publish([], compareEvents(pdf, [], TODAY));
  assert.equal(once.length, 4);
  const again = compareEvents(pdf, once, TODAY);
  assert.deepEqual(again.map(r => r.status), ['same', 'same', 'same', 'same']);
  assert.deepEqual(changesFrom(again), { save: [], remove: [] });
});

test('an updated PDF moves, adds and removes', () => {
  const once = publish([], compareEvents([ev('2026-04-04', 'Parade'), ev('2026-04-14', 'Ball'), ev('2026-04-20', 'Picnic')], [], TODAY));
  const next = compareEvents([ev('2026-04-04', 'Parade'), ev('2026-04-18', 'Ball'), ev('2026-04-21', 'Review')], once, TODAY);
  assert.deepEqual(next.map(r => [r.status, r.title]), [['same', 'Parade'], ['changed', 'Ball'], ['gone', 'Picnic'], ['new', 'Review']]);
  assert.deepEqual(publish(once, next).map(e => `${e.date} ${e.title}`).sort(), ['2026-04-04 Parade', '2026-04-18 Ball', '2026-04-21 Review']);
});

test('fixes an admin made are kept the next time', () => {
  const rows = compareEvents([ev('2026-04-04', 'Prade'), ev('2026-04-14', 'Ball')], [], TODAY);
  Object.assign(rows[0], { title: 'Parade', category: 'ceremony' });
  Object.assign(rows[1], { date: '2026-04-15' });
  const once = publish([], rows);
  const again = compareEvents([ev('2026-04-04', 'Prade'), ev('2026-04-14', 'Ball')], once, TODAY);
  assert.deepEqual(again.map(r => [r.status, r.title, r.date]), [['same', 'Parade', '2026-04-04'], ['same', 'Ball', '2026-04-15']]);
});

test('events typed in by hand are matched but never removed', () => {
  const byHand = [{ id: 'a', ...ev('2026-04-04', 'parade!') }, { id: 'b', ...ev('2026-04-09', 'Staff meeting') }];
  const rows = compareEvents([ev('2026-04-04', 'Parade'), ev('2026-04-14', 'Ball')], byHand, TODAY);
  assert.deepEqual(rows.map(r => r.status), ['same', 'new']);
});

test('past events are not removed, and unticked rows are left alone', () => {
  const old = [{ id: 'a', source: 'pdf', ...ev('2026-03-20', 'Old') }, { id: 'b', source: 'pdf', ...ev('2026-04-09', 'Dropped') }];
  const rows = compareEvents([ev('2026-03-01', 'X'), ev('2026-04-14', 'Ball')], old, TODAY);
  assert.deepEqual(rows.filter(r => r.status === 'gone').map(r => r.id), ['b']);
  rows.forEach((r) => { r.on = false; });
  assert.deepEqual(changesFrom(rows), { save: [], remove: [] });
});

test('bad dates are caught before publishing', () => {
  const row = { title: 'Ball', date: '2026-04-14', endDate: '' };
  assert.equal(rowProblem(row), null);
  assert.ok(rowProblem({ ...row, title: ' ' }));
  assert.ok(rowProblem({ ...row, date: '4/14' }));
  assert.ok(rowProblem({ ...row, date: '2026-02-30' }));
  assert.ok(rowProblem({ ...row, endDate: '2026-04-13' }));
});
