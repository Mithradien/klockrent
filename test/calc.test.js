import test from 'node:test';
import assert from 'node:assert/strict';
import { calc, parse, planned, shift, historyDates, exportTable, readShift, applyShift } from '../public/calc.js';

const day = { s: 420, e: 960, b: 60 };
const pick = (d, now) => { const { early, work, after, plus, minus, tot } = calc(d, now); return { early, work, after, plus, minus, tot }; };

test('instämpling 06:58 räknas från 07:00', () => assert.deepEqual(pick({ ...day, i: 418, o: 960 }), { early: 2, work: 480, after: 0, plus: 0, minus: 0, tot: 480 }));
test('tid efter sluttid är plustid bara när det är valt', () => {
  assert.equal(calc({ ...day, i: 420, o: 985, c: 'plus' }).tot, 505);
  assert.equal(calc({ ...day, i: 420, o: 985, c: 'nej' }).tot, 480);
  assert.equal(calc({ ...day, i: 420, o: 985 }).ask, true);
});
test('stämplad rast ersätter den inlagda', () => assert.equal(calc({ ...day, i: 420, o: 960, r: [[720, 750]] }).tot, 510));
test('rast efter sluttid dras från plustiden', () => assert.deepEqual(pick({ ...day, i: 420, o: 1020, c: 'plus', r: [[950, 980]] }), { early: 0, work: 530, after: 40, plus: 40, minus: 0, tot: 570 }));
test('minustid visas när man går tidigare', () => assert.equal(calc({ ...day, i: 420, o: 930 }).minus, 30));
test('nattpass över midnatt', () => assert.equal(calc({ s: 1320, e: 360, b: 30, i: 1315, o: 375, r: [[1430, 20]], c: 'plus' }).tot, 465));
test('instämpling efter midnatt på nattpass', () => assert.equal(calc({ s: 1320, e: 360, b: 0, i: 10, o: 360 }).tot, 350));
test('utan schema räknas all stämplad tid', () => assert.equal(calc({ i: 418, o: 985 }).tot, 567));
test('bara starttid', () => assert.equal(calc({ s: 420, i: 418, o: 900, b: 0 }).tot, 480));
test('pågående pass räknas fram till nu', () => assert.equal(calc({ ...day, i: 418 }, 480).work, 60));
test('tolkar tider', () => {
  assert.deepEqual(['7', '0700', '7:00', '7.30', '1600', ''].map(parse), [420, 420, 420, 450, 960, null]);
  for (const x of ['25', '0790', 'abc']) assert.ok(Number.isNaN(parse(x)));
});
test('schemat hör till dagen', () => {
  assert.equal(shift({ s: 420, e: 960 }), '07:00–16:00');
  assert.equal(shift({ s: 420 }), '07:00');
  assert.equal(shift({ i: 420 }), '');
  assert.equal(planned({ s: 420, e: 960, b: 60 }), 480);
  assert.equal(planned({ s: 1320, e: 360, b: 30 }), 450);
  assert.equal(planned({ s: 420 }), 0);
});
const days = {
  '2026-05-04': { s: 420, e: 960, b: 60, i: 418, o: 985, c: 'plus' }, '2026-05-11': { s: 540, e: 1080, b: 30, i: 540, o: 1050 },
  '2026-05-12': { s: 360, e: 900, b: 60 }, '2026-05-13': { i: 480, o: 720 }, '2026-05-14': { s: 420, e: 960, b: 60, i: 420 },
  '2026-05-20': { s: 420, e: 960, b: 60 }, '2026-05-21': { s: 420, e: 960, b: 60 }, '2026-06-01': { s: 420, e: 960, i: 420, o: 960 },
};
test('historiken har passerade scheman men inte dagens och framtidens', () => assert.deepEqual(historyDates(days, '2026-05', '2026-05-20'), ['2026-05-04', '2026-05-11', '2026-05-12', '2026-05-13', '2026-05-14']));
test('exporten visar varje dags eget schema', () => assert.deepEqual(exportTable(days, '2026-05', '2026-05-20', ';').split('\r\n'), [
  'Datum;Schemalagt pass;Schema start;Schema slut;Schemalagd min;In;Ut;Rast min;Räknad min;Plustid min;Minustid min',
  '2026-05-04;07:00–16:00;07:00;16:00;480;06:58;16:25;60;505;25;0',
  '2026-05-11;09:00–18:00;09:00;18:00;510;09:00;17:30;30;480;0;30',
  '2026-05-12;06:00–15:00;06:00;15:00;480;;;;;;',
  '2026-05-13;;;;;08:00;12:00;0;240;0;0',
  '2026-05-14;07:00–16:00;07:00;16:00;480;07:00;;;;;',
]));
test('veckoplanerarens rader', () => {
  const row = (s, e, b = '', off = false) => readShift({ s, e, b, off }, 60);
  assert.deepEqual(row('0700', '16:00', '45'), { s: 420, e: 960, b: 45 });
  assert.deepEqual(row('7', ''), { s: 420, e: null, b: 60 });
  assert.deepEqual(row('22', '6', '0'), { s: 1320, e: 360, b: 0 });
  assert.deepEqual(row('', ''), { s: null, e: null, b: null });
  assert.deepEqual(row('0700', '1600', '45', true), { s: null, e: null, b: null });
  for (const x of [row('', '1600'), row('0790', '1600'), row('7', '16', 'x'), row('7', '8', '60')]) assert.ok(x.err);
});
test('nytt schema eller ledig dag rör inte stämplingarna', () => {
  const d = { s: 420, e: 960, b: 60, i: 418, o: 985, r: [[720, 750]], c: 'plus' };
  assert.deepEqual(applyShift(d, { s: 480, e: 1020, b: 30 }), { ...d, s: 480, e: 1020, b: 30 });
  assert.deepEqual(applyShift(d, { s: null }), { b: 60, i: 418, o: 985, r: [[720, 750]], c: 'plus' });
  assert.deepEqual(applyShift({ s: 420, e: 960, b: 60 }, { s: null }), {});
  assert.equal(d.s, 420);
});
