import test from 'node:test';
import assert from 'node:assert/strict';
import { calc, parse } from '../public/calc.js';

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
