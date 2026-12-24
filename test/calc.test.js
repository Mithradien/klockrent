import test from 'node:test';
import assert from 'node:assert/strict';
import { calc, parse, planned, shift, historyDates, exportTable, readShift, applyShift, settle, signed, leaveDates, applyLeave } from '../public/calc.js';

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
test('historiken har passerade scheman men inte dagens och framtidens', () => assert.deepEqual(historyDates(days, '2026-05', '2026-05-20'), ['2026-05-01', '2026-05-04', '2026-05-11', '2026-05-12', '2026-05-13', '2026-05-14']));
test('exporten visar varje dags eget schema', () => assert.deepEqual(exportTable(days, '2026-05', '2026-05-20', ';').split('\r\n'), [
  'Datum;Schemalagt pass;Schema start;Schema slut;Schemalagd min;In;Ut;Rast min;Räknad min;Plustid min;Minustid min;Ledighet;Ledighet min;Saldo min;Helgdag',
  '2026-05-01;;;;;;;;;;;Helgdag;0;0;Första maj',
  '2026-05-04;07:00–16:00;07:00;16:00;480;06:58;16:25;60;505;25;0;;;25;',
  '2026-05-11;09:00–18:00;09:00;18:00;510;09:00;17:30;30;480;0;30;;;-30;',
  '2026-05-12;06:00–15:00;06:00;15:00;480;;;;;;;;;;',
  '2026-05-13;;;;;08:00;12:00;0;240;0;0;;;0;',
  '2026-05-14;07:00–16:00;07:00;16:00;480;07:00;;;;;;Helgdag;480;0;Kristi himmelsfärdsdag',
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

const december = {
  '2026-12-08': { ...day, i: 420, o: 1050, c: 'plus' }, // 90 min plustid
  '2026-12-09': { ...day, i: 420, o: 930 }, // går 30 min tidigare
  '2026-12-10': { ...day }, '2026-12-11': { s: 360, e: 840, b: 30 },
};
test('betald ledighet 10–11 december kvittar mot schemat utan minustid', () => {
  const days = structuredClone(december), before = settle(Object.values(days).map(d => calc(d)));
  const dates = leaveDates(days, '2026-12-10', '2026-12-11');
  assert.deepEqual(dates, ['2026-12-10', '2026-12-11']);
  for (const q of dates) days[q] = applyLeave(days[q], 'betald');
  const leave = settle(dates.map(q => calc(days[q])));
  assert.deepEqual(leave, { plan: 930, tot: 0, plus: 0, minus: 0, leave: 930, open: 0, types: { betald: 930 }, saldo: 0, left: 0 });
  const all = settle(Object.values(days).map(d => calc(d)));
  assert.equal(all.saldo, 60);
  assert.equal(all.saldo, before.saldo, 'ledigheten ändrar inte saldot');
  assert.equal(before.open, 930);
});
test('tidig hemgång kvittas mot plustid', () => {
  const x = settle([december['2026-12-08'], december['2026-12-09']].map(d => calc(d)));
  assert.deepEqual([x.plus, x.minus, x.saldo, x.left], [90, 30, 60, 60]);
  const y = settle([calc(december['2026-12-09'])]);
  assert.deepEqual([y.saldo, y.left], [-30, 0]);
  assert.deepEqual([90, 0, -30].map(signed), ['+1 h 30 min', '0 min', '−30 min']);
});
test('ledighet del av dag fyller ut resten av schemat', () => {
  for (const l of ['betald', 'semester', 'sjuk', 'obetald']) {
    const r = calc({ ...day, b: 0, l, i: 420, o: 600 });
    assert.deepEqual([r.work, r.leave, r.minus], [180, 360, 0], l);
  }
  const over = calc({ ...day, l: 'betald', i: 420, o: 1020, c: 'plus' });
  assert.deepEqual([over.plus, over.leave, over.minus], [60, 0, 0]);
  assert.equal(calc({ ...day, l: 'sjuk', i: 420 }, 480).leave, 0, 'pågående pass räknas inte som ledigt');
});
test('perioden hoppar över helger utan arbetstid', () => {
  const days = { '2026-12-12': { ...day } };
  assert.deepEqual(leaveDates(days, '2026-12-11', '2026-12-14'), ['2026-12-11', '2026-12-12', '2026-12-14']);
  assert.deepEqual(leaveDates({}, '2026-12-13', '2026-12-13'), ['2026-12-13']);
  assert.equal(leaveDates({}, '2026-03-27', '2026-03-31').length, 3, 'sommartid');
});
test('ledighet ändrar bara ledigheten, och nytt schema behåller den', () => {
  const d = { ...day, i: 418, o: 930, r: [[720, 750]] };
  assert.deepEqual(applyLeave(applyLeave(d, 'semester'), ''), d);
  assert.deepEqual(applyShift({ ...day, l: 'semester' }, { s: null }), { l: 'semester' });
  assert.deepEqual(historyDates({ '2026-12-30': { l: 'semester' } }, '2026-12', '2026-12-23'), ['2026-12-30']);
  assert.match(exportTable({ '2026-12-10': { ...day, l: 'betald' } }, '2026-12', '2026-12-23', ';'), /;480;;;;;;;Betald ledighet;480;0;$/);
});

test('tidig instämpling: schema 08:00, start 07:45', () => {
  const d = { s: 480, e: 1020, b: 60, i: 465, o: 1020 };
  const yes = calc({ ...d, ce: 'plus' }), no = calc({ ...d, ce: 'nej' }), later = calc(d);
  assert.deepEqual([yes.work, yes.plus, yes.tot, yes.minus], [480, 15, 495, 0], 'Ja ger +15 min');
  assert.deepEqual([no.work, no.plus, no.tot, no.from], [480, 0, 480, 480], 'Nej räknar från 08:00');
  assert.deepEqual([settle([yes]).saldo, settle([no]).saldo], [15, 0]);
  assert.deepEqual([yes.askEarly, no.askEarly, later.askEarly, later.tot], [false, false, true, 480], 'utan val räknas inget');
  assert.match(exportTable({ '2026-05-04': { ...d, ce: 'plus' } }, '2026-05-04', '2026-05-05', ';'), /;495;15;0;;;15;$/);
});
test('frågan om tidig instämpling', () => {
  const d = { s: 480, e: 1020, b: 60, i: 465 };
  assert.deepEqual([calc(d, 465).ahead, calc(d, 465).askEarly], [15, true], 'redan vid stämplingen');
  assert.equal(calc({ ...d, ce: 'plus' }, 475).tot, 10, 'räknas medan den går');
  for (const x of [{ ...d, i: 480 }, { ...d, i: 490 }, { i: 465 }, { s: 480, e: 1020 }]) assert.ok(!calc(x, 500).askEarly);
  assert.equal(calc({ s: 1320, e: 360, i: 10, o: 360 }).ahead, 0, 'sen ankomst till nattpass');
  assert.equal(calc({ s: 1320, e: 360, b: 0, i: 1305, o: 360, ce: 'plus' }).plus, 15, 'nattpass');
});
test('tidigt och sent, var sitt val, och rast före starttid', () => {
  const d = { s: 480, e: 1020, b: 60, i: 465, o: 1050 };
  assert.deepEqual([['plus', 'plus'], ['plus', 'nej'], ['nej', 'plus'], ['nej', 'nej']].map(([ce, c]) => calc({ ...d, ce, c }).plus), [45, 15, 30, 0]);
  assert.equal(calc({ ...d, i: 420, o: 1020, r: [[430, 450]], ce: 'plus' }).plus, 40);
  assert.equal(settle([calc({ ...d, o: 1005, ce: 'plus' })]).saldo, 0, 'kvittas mot tidig hemgång');
});
