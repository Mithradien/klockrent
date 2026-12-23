import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, cleanDay, validDate } from '../server.js';

async function start(t, password = 'hemligt-123', dir = mkdtempSync(join(tmpdir(), 'klockrent-'))) {
  const srv = createApp({ password, dataDir: dir });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const stop = () => new Promise(r => { srv.close(r); srv.closeAllConnections(); });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const call = (method, path, body, cookie, headers = {}) => fetch(url + path, { method, headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { cookie }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const login = async () => (await call('POST', '/api/login', { password })).headers.get('set-cookie').split(';')[0];
  return { call, login, stop, dir };
}

test('kräver inloggning', async t => {
  const a = await start(t);
  assert.equal((await a.call('GET', '/api/data')).status, 401);
  assert.equal((await a.call('PUT', '/api/days/2026-01-02', { s: 420 })).status, 401);
  assert.equal((await a.call('GET', '/api/data', undefined, 'klockrent=9999999999.AAAA')).status, 401);
  assert.equal((await a.call('GET', '/healthz')).status, 200);
  await a.stop();
});
test('sparar, läser, tar bort och överlever omstart', async t => {
  const a = await start(t), c = await a.login(), d = { s: 420, e: 960, b: 30, i: 418, o: 985, r: [[720, 750]], c: 'plus' };
  assert.equal((await a.call('PUT', '/api/days/2026-01-02', d, c)).status, 200);
  assert.equal((await a.call('PUT', '/api/days/2026-01-03', { s: 420 }, c)).status, 200);
  assert.equal((await a.call('DELETE', '/api/days/2026-01-03', undefined, c)).status, 200);
  await a.stop();
  const b = await start(t, 'hemligt-123', a.dir);
  const x = await (await b.call('GET', '/api/data', undefined, c)).json();
  assert.deepEqual(x.days, { '2026-01-02': d });
  assert.equal(x.tpl.length, 3);
  await b.stop();
  const e = await start(t, 'nytt-losen-1', a.dir);
  assert.equal((await e.call('GET', '/api/data', undefined, c)).status, 401, 'byte av lösenord loggar ut');
  await e.stop();
});
test('nekar trasig data', async t => {
  const a = await start(t), c = await a.login();
  assert.equal((await a.call('PUT', '/api/days/2026-01-02', { s: '<b>' }, c)).status, 400);
  assert.equal((await a.call('PUT', '/api/days/2026-02-30', { s: 420 }, c)).status, 404);
  assert.equal((await a.call('PUT', '/api/templates', [[1, 2]], c)).status, 400);
  assert.equal((await a.call('PUT', '/api/days/2026-01-02', { s: 420, x: 'y'.repeat(70000) }, c)).status, 413);
  assert.equal((await a.call('PUT', '/api/days/2026-01-02', { s: 420 }, c, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await a.call('GET', '/../server.js')).status, 404);
  await a.stop();
});
test('spärrar efter tio fel lösenord', async t => {
  const a = await start(t);
  for (let i = 0; i < 10; i++) assert.equal((await a.call('POST', '/api/login', { password: 'fel' })).status, 401);
  assert.equal((await a.call('POST', '/api/login', { password: 'hemligt-123' })).status, 429);
  await a.stop();
});
test('Secure-kaka bakom https', async t => {
  const a = await start(t);
  const on = await a.call('POST', '/api/login', { password: 'hemligt-123' }, undefined, { 'X-Forwarded-Proto': 'https' });
  assert.match(on.headers.get('set-cookie'), /HttpOnly; SameSite=Strict.*Secure/);
  await a.stop();
});
test('cleanDay och validDate', () => {
  assert.deepEqual(cleanDay({ s: 1, hej: 2, bq: true }), { s: 1, bq: true });
  assert.equal(cleanDay({ b: 60 }), null);
  assert.equal(cleanDay({ s: 1440 }), null);
  assert.deepEqual(cleanDay({ s: 480, i: 465, ce: 'plus' }), { s: 480, i: 465, ce: 'plus' });
  assert.equal(cleanDay({ s: 480, i: 465, ce: 'ja' }), null);
  assert.deepEqual(cleanDay({ l: 'betald' }), { l: 'betald' });
  for (const l of ['toString', 'annat', 1]) assert.equal(cleanDay({ s: 420, l }), null);
  assert.equal(validDate('2026-13-01'), false);
});
test('andra enheter får veta när något ändras', async t => {
  const a = await start(t), c = await a.login();
  assert.equal((await a.call('GET', '/api/events')).status, 401);
  const ev = await a.call('GET', '/api/events', undefined, c), rd = ev.body.getReader();
  assert.equal(ev.headers.get('x-accel-buffering'), 'no');
  await rd.read();
  await a.call('PUT', '/api/days/2026-01-02', { s: 420 }, c);
  assert.match(new TextDecoder().decode((await rd.read()).value), /data: changed/);
  await rd.cancel();
  await a.stop();
});
test('nytt schema skriver inte över andra dagars', async t => {
  const a = await start(t), c = await a.login(), put = (p, b) => a.call('PUT', p, b, c);
  const old = { s: 420, e: 960, b: 60, i: 418, o: 960 };
  await put('/api/days/2026-01-05', old);
  await put('/api/days/2026-01-12', { s: 540, e: 1080, b: 30 });
  await put('/api/days/2026-01-12', { s: 600, e: 1140, b: 30 });
  await put('/api/templates', [[300, 600, 0]]);
  const x = await (await a.call('GET', '/api/data', undefined, c)).json();
  assert.deepEqual(x.days, { '2026-01-05': old, '2026-01-12': { s: 600, e: 1140, b: 30 } });
  await a.stop();
});
test('inställningen för aftnar sparas', async t => {
  const a = await start(t), c = await a.login(), get = async () => (await (await a.call('GET', '/api/data', undefined, c)).json()).aftnar;
  assert.equal(await get(), '');
  assert.equal((await a.call('PUT', '/api/settings', { aftnar: 'halv' })).status, 401);
  assert.equal((await a.call('PUT', '/api/settings', { aftnar: 'annat' }, c)).status, 400);
  assert.equal((await a.call('PUT', '/api/settings', { aftnar: 'halv' }, c)).status, 200);
  assert.equal(await get(), 'halv');
  assert.deepEqual(cleanDay({ h: 'vanlig' }), { h: 'vanlig' });
  assert.equal(cleanDay({ s: 420, h: 'annat' }), null);
  await a.stop();
});
