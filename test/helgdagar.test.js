import test from 'node:test';
import assert from 'node:assert/strict';
import { calc, easter, holidays, holiday, holidayPart, settle, leaveDates, historyDates, exportTable } from '../public/calc.js';

const iso = t => new Date(t).toISOString().slice(0, 10);
const red = y => Object.entries(holidays(y)).filter(([, h]) => h.red).map(([q]) => q.slice(5)).sort();

test('påskdagen över flera år', () => {
  const dates = ['2005-03-27', '2008-03-23', '2011-04-24', '2016-03-27', '2020-04-12', '2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2032-03-28', '2038-04-25', '2049-04-18', '2100-03-28'];
  for (const q of dates) assert.equal(iso(easter(+q.slice(0, 4))), q);
});
// Nyår, trettondedag, långfredag, påskdag, annandag påsk, första maj, Kristi himmelsfärd, pingst, nationaldag, midsommar, alla helgon, jul, annandag jul
const facit = {
  2024: ['01-01', '01-06', '03-29', '03-31', '04-01', '05-01', '05-09', '05-19', '06-06', '06-22', '11-02', '12-25', '12-26'], // skottår
  2025: ['01-01', '01-06', '04-18', '04-20', '04-21', '05-01', '05-29', '06-06', '06-08', '06-21', '11-01', '12-25', '12-26'],
  2026: ['01-01', '01-06', '04-03', '04-05', '04-06', '05-01', '05-14', '05-24', '06-06', '06-20', '10-31', '12-25', '12-26'],
  2027: ['01-01', '01-06', '03-26', '03-28', '03-29', '05-01', '05-06', '05-16', '06-06', '06-26', '11-06', '12-25', '12-26'],
  2028: ['01-01', '01-06', '04-14', '04-16', '04-17', '05-01', '05-25', '06-04', '06-06', '06-24', '11-04', '12-25', '12-26'], // skottår
};
for (const [y, dates] of Object.entries(facit)) test('röda dagar ' + y, () => assert.deepEqual(red(+y), dates));
test('aftnar är inte röda dagar', () => {
  for (const [q, name] of [['2026-12-24', 'Julafton'], ['2026-12-31', 'Nyårsafton'], ['2026-06-19', 'Midsommarafton'], ['2028-06-23', 'Midsommarafton']]) assert.deepEqual(holiday(q), { name, red: false });
  assert.equal(holiday('2026-12-23'), null);
  assert.equal(holiday('2028-02-29'), null);
});
test('två helgdagar på samma dag', () => assert.deepEqual(holiday('2008-05-01'), { name: 'Första maj och Kristi himmelsfärdsdag', red: true }));

const day = { s: 420, e: 960, b: 60 }, part = (q, d = day, eves = '') => holidayPart(q, d, eves);
const count = (q, d, eves) => { const { plan, work, plus, minus, leave } = calc(d, undefined, part(q, d, eves)); return [plan, work, plus, minus, leave]; };
test('helgdag ger ingen minustid', () => {
  assert.deepEqual(count('2026-12-25', day), [480, 0, 0, 0, 480]);
  const x = settle([calc(day, undefined, part('2026-12-25'))]);
  assert.deepEqual([x.saldo, x.open, x.types], [0, 0, { helgdag: 480 }]);
  assert.deepEqual(count('2026-12-25', { ...day, i: 420, o: 600, b: 0 }), [540, 0, 180, 0, 540], 'kort pass blir plus, aldrig minus');
});
test('arbete på en helgdag är plustid', () => {
  assert.deepEqual(count('2026-12-25', { ...day, i: 418, o: 960 }), [480, 0, 480, 0, 480]);
  assert.deepEqual(count('2026-12-25', { i: 480, o: 720 }), [0, 0, 240, 0, 0], 'utan schema');
  assert.equal(calc({ ...day, i: 420, o: 990 }, undefined, 1).ask, true, 'tid efter sluttid väljs som vanligt');
  assert.equal(calc({ ...day, i: 420, o: 990, c: 'plus' }, undefined, 1).tot, 510);
});
test('eget val på dagen går före kalendern', () => {
  assert.deepEqual(count('2026-12-25', { ...day, h: 'vanlig', i: 420, o: 930 }), [480, 450, 0, 30, 0]);
  assert.deepEqual(count('2026-12-25', { ...day, l: 'semester' }), [480, 0, 0, 0, 480]);
  assert.equal(part('2026-12-24', { ...day, h: 'hel' }), 1);
  assert.equal(part('2026-12-22', { ...day, h: 'hel' }), 0, 'gäller bara helgdagar och aftnar');
});
test('aftnar följer inställningen', () => {
  const worked = { ...day, i: 420, o: 720, b: 60 }; // 4 h
  assert.deepEqual(['', 'halv', 'hel'].map(v => part('2026-12-24', day, v)), [0, .5, 1]);
  assert.deepEqual(count('2026-12-24', worked, ''), [480, 240, 0, 240, 0]);
  assert.deepEqual(count('2026-12-24', worked, 'halv'), [480, 240, 0, 0, 240]);
  assert.deepEqual(count('2026-12-24', { ...worked, o: 660 }, 'halv'), [480, 180, 0, 60, 240]);
  assert.deepEqual(count('2026-12-24', { ...worked, o: 780 }, 'halv'), [480, 240, 60, 0, 240]);
  assert.deepEqual(count('2026-12-24', worked, 'hel'), [480, 0, 240, 0, 480]);
});
test('semesterperiod hoppar över röda dagar', () => {
  assert.deepEqual(leaveDates({}, '2026-12-23', '2026-12-28', ''), ['2026-12-23', '2026-12-24', '2026-12-28']);
  assert.deepEqual(leaveDates({}, '2026-12-23', '2026-12-28', 'hel'), ['2026-12-23', '2026-12-28']);
  assert.deepEqual(leaveDates({}, '2026-12-25', '2026-12-25', ''), ['2026-12-25']);
});
test('rapporten och exporten visar helgdagen', () => {
  assert.deepEqual(historyDates({}, '2026-12', '2026-12-25'), ['2026-12-25']);
  assert.match(exportTable({ '2026-12-25': day }, '2026-12', '2026-12-25', ';'), /;Helgdag;480;0;Juldagen$/);
});
