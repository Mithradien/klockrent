import test from 'node:test';
import assert from 'node:assert/strict';
import { tolka } from '../public/tal.js';
import { hm } from '../public/calc.js';

const visa = (t, känt) => { const r = tolka(t, känt); return [r.s == null ? '' : hm(r.s), r.e == null ? '' : hm(r.e), r.b ?? ''].join('|'); };
const fall = (namn, rader) => test(namn, () => { for (const [text, väntat, känt] of rader) assert.equal(visa(text, känt), väntat, text); });

fall('börjar', [
  ['börjar 07:30', '07:30||'], ['börjar sju trettio', '07:30||'], ['startar 7', '07:00||'], ['Börjar klockan sju.', '07:00||'],
  ['börjar 0730', '07:30||'], ['började 7.15', '07:15||'], ['börjar noll sju trettio', '07:30||'], ['börjar nollsju noll noll', '07:00||'],
  ['börjar halv åtta', '07:30||'], ['börjar kvart över sju', '07:15||'], ['börjar kvart i åtta', '07:45||'], ['börjar fem i halv åtta', '07:25||'],
  ['börjar fem över halv åtta', '07:35||'], ['börjar tio över sex', '06:10||'], ['börjar sju tjugofem', '07:25||'], ['börjar sju tjugo fem', '07:25||'],
  ['börjar två', '14:00||'], ['börjar två på natten', '02:00||'], ['börjar 02:00', '02:00||'], ['börjar tjugotvå', '22:00||'], ['börjar 7 nej börjar 8', '08:00||'],
]);
fall('slutar', [
  ['slutar 16:00', '|16:00|'], ['slutar fyra', '|16:00|'], ['slutar halv fem', '|16:30|'], ['slutar 4:30', '|16:30|'], ['slutar sexton noll noll', '|16:00|'],
  ['slutar sexton och trettio', '|16:30|'], ['slutar fyra', '|16:00|', { s: 420 }], ['slutar elva', '|23:00|', { s: 840 }], ['slutar elva', '|11:00|', { s: 420 }],
  ['slutar sex', '|06:00|', { s: 1320 }], ['slutar 06:00', '|06:00|', { s: 1320 }], ['slutar sju på kvällen', '|19:00|'],
]);
fall('rast', [
  ['rast 30', '||30'], ['rast 30 minuter', '||30'], ['rast 45 min', '||45'], ['rast fyrtiofem minuter', '||45'], ['rast en timme', '||60'],
  ['rast en halvtimme', '||30'], ['rast en halv timme', '||30'], ['rast en kvart', '||15'], ['rast tre kvart', '||45'], ['rast en och en halv timme', '||90'],
  ['ingen rast', '||0'], ['utan rast', '||0'], ['30 minuters rast', '||30'], ['trettio minuter rast', '||30'], ['en halvtimmes rast', '||30'], ['en timmes lunch', '||60'], ['rast en timme och 15 minuter', '||75'],
]);
fall('flera i samma mening', [
  ['börjar 07:00 slutar 16:00 rast 30 minuter', '07:00|16:00|30'], ['Börjar sju, slutar halv fem, rast en halvtimme.', '07:00|16:30|30'],
  ['rast 45 min börjar 6 slutar 3', '06:00|15:00|45'], ['jag jobbar från sju till fyra med 30 minuters rast', '07:00|16:00|30'], ['7 till 16', '07:00|16:00|'],
  ['börjar tio på kvällen slutar sex rast 30', '22:00|06:00|30'], ['började åtta slutade fem utan rast', '08:00|17:00|0'], ['börjar 7 30 slutar 16 15', '07:30|16:15|'],
]);
fall('det som inte går att tolka', [['hej på dig', '||'], ['', '||'], ['börjar snart', '||'], ['börjar 27:00', '||'], ['slutar 16:75', '||'], ['fyra', '||']]);
