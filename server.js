import { createServer } from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LEAVE } from './public/calc.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const YEAR = 365 * 24 * 3600;
const PUBLIC = join(import.meta.dirname, 'public');
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache',
};
const FAIL_MAX = 10, FAIL_WINDOW = 15 * 60 * 1000;

const minute = v => Number.isInteger(v) && v >= 0 && v < 1440;
export function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
}
// Släpper bara igenom kända fält med rimliga värden. null = ogiltig dag.
export function cleanDay(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const out = {};
  for (const k of ['s', 'e', 'b', 'i', 'o']) if (d[k] != null) { if (!minute(d[k])) return null; out[k] = d[k]; }
  if (d.r != null) {
    if (!Array.isArray(d.r) || d.r.length > 20) return null;
    for (const p of d.r) if (!Array.isArray(p) || p.length !== 2 || !minute(p[0]) || !(p[1] === null || minute(p[1]))) return null;
    if (d.r.length) out.r = d.r;
  }
  for (const k of ['c', 'ce']) if (d[k] != null) { if (d[k] !== 'plus' && d[k] !== 'nej') return null; out[k] = d[k]; }
  if (d.bq) out.bq = true;
  if (d.l != null) { if (!Object.hasOwn(LEAVE, d.l)) return null; out.l = d.l; }
  if (d.h != null) { if (!['hel', 'halv', 'vanlig'].includes(d.h)) return null; out.h = d.h; }
  return out.s == null && out.i == null && !out.l && !out.h ? null : out;
}
export function cleanTemplates(t) {
  return Array.isArray(t) && t.length <= 50 && t.every(x => Array.isArray(x) && x.length === 3 && x.every(minute)) ? t : null;
}

export function createApp({ password, dataDir, defaultBreak = 60 }) {
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'klockrent.db'));
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS days (date TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  const getMeta = db.prepare('SELECT value FROM meta WHERE key = ?');
  const setMeta = db.prepare('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value');
  const allDays = db.prepare('SELECT date, data FROM days');
  const setDay = db.prepare('INSERT INTO days VALUES (?, ?) ON CONFLICT (date) DO UPDATE SET data = excluded.data');
  const delDay = db.prepare('DELETE FROM days WHERE date = ?');
  if (!getMeta.get('secret')) setMeta.run('secret', randomBytes(32).toString('hex'));
  if (!getMeta.get('templates')) setMeta.run('templates', JSON.stringify([[360, 900, defaultBreak], [420, 960, defaultBreak], [840, 1380, defaultBreak]]));

  // Nyckeln bygger på lösenordet, så byte av lösenord loggar ut alla telefoner.
  const key = createHmac('sha256', getMeta.get('secret').value).update(password).digest();
  const mac = v => createHmac('sha256', key).update(v).digest();
  const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
  const authed = req => {
    const m = /(?:^|;\s*)klockrent=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
    return !!m && +m[1] > Date.now() / 1000 && same(Buffer.from(m[2], 'base64url'), mac('session:' + m[1]));
  };
  const cookie = (req, value, age) => `klockrent=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}` + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');
  const login = req => { const exp = Math.floor(Date.now() / 1000) + YEAR; return cookie(req, exp + '.' + mac('session:' + exp).toString('base64url'), YEAR); };

  const files = new Map();
  for (const f of readdirSync(PUBLIC, { recursive: true, withFileTypes: true })) if (f.isFile()) {
    const p = join(f.parentPath, f.name);
    files.set(p.slice(PUBLIC.length).replaceAll('\\', '/'), { body: readFileSync(p), type: MIME[extname(p)] || 'application/octet-stream' });
  }
  files.set('/', files.get('/index.html'));

  // Öppna sidor som får veta när något ändras
  const listeners = new Set();
  const changed = () => { for (const res of listeners) res.write('data: changed\n\n'); };
  const beat = setInterval(() => { for (const res of listeners) res.write(': ping\n\n'); }, 25000);
  beat.unref();

  const fails = new Map();
  const failed = ip => { const f = fails.get(ip); if (f && f.until < Date.now()) { fails.delete(ip); return 0; } return f?.n || 0; };
  const addFail = ip => {
    if (fails.size > 1000) for (const [k, f] of fails) if (f.until < Date.now()) fails.delete(k);
    fails.set(ip, { n: failed(ip) + 1, until: Date.now() + FAIL_WINDOW });
  };

  const send = (res, code, body, extra = {}) => { res.writeHead(code, { ...HEADERS, 'Content-Type': 'application/json', ...extra }); res.end(JSON.stringify(body)); };
  const readJson = async req => {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw 415;
    let s = '', n = 0;
    req.setEncoding('utf8');
    for await (const c of req) { n += c.length; if (n > 65536) throw 413; s += c; }
    try { return JSON.parse(s); } catch { throw 400; }
  };

  async function handle(req, res) {
    const path = req.url.split('?')[0], m = req.method;
    if (path === '/healthz') { db.prepare('SELECT 1').get(); return send(res, 200, { ok: true }); }
    if (!path.startsWith('/api/')) {
      const f = files.get(path);
      if (!f || (m !== 'GET' && m !== 'HEAD')) return send(res, 404, { error: 'not found' });
      res.writeHead(200, { ...HEADERS, 'Content-Type': f.type, 'Content-Length': f.body.length });
      return res.end(m === 'HEAD' ? undefined : f.body);
    }
    if (path === '/api/login' && m === 'POST') {
      const ip = req.socket.remoteAddress;
      if (failed(ip) >= FAIL_MAX) return send(res, 429, { error: 'too many attempts' });
      const body = await readJson(req);
      if (typeof body?.password !== 'string' || !same(mac('pw:' + body.password), mac('pw:' + password))) { addFail(ip); return send(res, 401, { error: 'wrong password' }); }
      fails.delete(ip);
      return send(res, 200, { ok: true }, { 'Set-Cookie': login(req) });
    }
    if (!authed(req)) return send(res, 401, { error: 'login required' });
    if (path === '/api/logout' && m === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, '', 0) });
    if (path === '/api/data' && m === 'GET')
      return send(res, 200, { days: Object.fromEntries(allDays.all().map(x => [x.date, JSON.parse(x.data)])), tpl: JSON.parse(getMeta.get('templates').value), rast: defaultBreak, aftnar: getMeta.get('eves')?.value || '' }, { 'Set-Cookie': login(req) });
    if (path === '/api/events' && m === 'GET') {
      if (listeners.size >= 50) return send(res, 503, { error: 'too many listeners' });
      // X-Accel-Buffering gör att nginx skickar vidare direkt
      res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      listeners.add(res);
      res.on('close', () => listeners.delete(res));
      return;
    }
    if (path === '/api/settings' && m === 'PUT') {
      const x = await readJson(req);
      if (!['', 'halv', 'hel'].includes(x?.aftnar)) return send(res, 400, { error: 'invalid settings' });
      setMeta.run('eves', x.aftnar);
      changed();
      return send(res, 200, { ok: true });
    }
    if (path === '/api/templates' && m === 'PUT') {
      const t = cleanTemplates(await readJson(req));
      if (!t) return send(res, 400, { error: 'invalid templates' });
      setMeta.run('templates', JSON.stringify(t));
      changed();
      return send(res, 200, { ok: true });
    }
    const date = /^\/api\/days\/([\d-]+)$/.exec(path)?.[1];
    if (date && validDate(date)) {
      if (m === 'DELETE') { delDay.run(date); changed(); return send(res, 200, { ok: true }); }
      if (m === 'PUT') {
        const d = cleanDay(await readJson(req));
        if (!d) return send(res, 400, { error: 'invalid day' });
        setDay.run(date, JSON.stringify(d));
        changed();
        return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: 'not found' });
  }

  const server = createServer((req, res) => handle(req, res).catch(e => {
    if (typeof e !== 'number') console.error(e);
    if (!res.headersSent) send(res, typeof e === 'number' ? e : 500, { error: 'request failed' }, { Connection: 'close' });
  }));
  server.on('close', () => { clearInterval(beat); db.close(); });
  return server;
}

if (import.meta.main) {
  const password = process.env.KLOCKRENT_PASSWORD || '', port = +(process.env.PORT || 8080), rast = Number(process.env.KLOCKRENT_RAST || 60);
  if (password.length < 8 || password === 'byt-mig-nu') { console.error('Sätt KLOCKRENT_PASSWORD till ett eget lösenord med minst 8 tecken. / Set KLOCKRENT_PASSWORD to your own password, at least 8 characters.'); process.exit(1); }
  if (!minute(rast)) { console.error('KLOCKRENT_RAST ska vara minuter, till exempel 60. / KLOCKRENT_RAST must be minutes, such as 60.'); process.exit(1); }
  const server = createApp({ password, dataDir: process.env.DATA_DIR || './data', defaultBreak: rast });
  server.listen(port, () => console.log(`Klockrent lyssnar på port ${port}`));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
}
