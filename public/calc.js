// All tidsräkning. Tider är minuter efter midnatt.
// En dag: { s: start, e: slut, b: rast i minuter, i: in, o: ut, r: [[rast från, rast till]], c: 'plus' | 'nej' för tid efter sluttid, ce: samma val för tid före starttid, bq: rasten är inte ifylld, l: typ av ledighet, h: 'hel' | 'halv' | 'vanlig' när man själv valt hur en helgdag räknas }
// Ledighet fyller ut det som saknas mot dagens schema, så dagen ger aldrig minustid.
export const LEAVE = { betald: 'Betald ledighet', semester: 'Semester', sjuk: 'Sjuk/VAB', obetald: 'Obetald ledighet' };
export const pad = n => String(n).padStart(2, '0');
export const hm = m => m == null ? '' : pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
export const dur = m => { const h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };

// Namn på alla typer i avräkningen
export const KIND = { ...LEAVE, helgdag: 'Helgdag' };

// Svenska helgdagar enligt lagen om allmänna helgdagar, uträknade utan nät. Gäller från 2005, då nationaldagen blev helgdag.
// Vanliga söndagar räknas inte hit. Aftnarna är inte röda dagar, så där väljer man själv hur de räknas.
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
const years = new Map();
export function holidays(y) {
  if (years.has(y)) return years.get(y);
  const DAY = 864e5, on = (m, d) => Date.UTC(y, m - 1, d), list = {};
  const saturday = t => t + (6 - new Date(t).getUTCDay()) * DAY; // första lördagen från och med t
  const put = (t, name, red = true) => {
    const q = new Date(t).toISOString().slice(0, 10), old = list[q];
    list[q] = old ? { name: old.name + ' och ' + name, red: old.red || red } : { name, red };
  };
  const p = easter(y), mid = saturday(on(6, 20));
  put(on(1, 1), 'Nyårsdagen');
  put(on(1, 6), 'Trettondedag jul');
  put(p - 2 * DAY, 'Långfredagen');
  put(p, 'Påskdagen');
  put(p + DAY, 'Annandag påsk');
  put(on(5, 1), 'Första maj');
  put(p + 39 * DAY, 'Kristi himmelsfärdsdag');
  put(p + 49 * DAY, 'Pingstdagen');
  put(on(6, 6), 'Nationaldagen');
  put(mid - DAY, 'Midsommarafton', false);
  put(mid, 'Midsommardagen');
  put(saturday(on(10, 31)), 'Alla helgons dag');
  put(on(12, 24), 'Julafton', false);
  put(on(12, 25), 'Juldagen');
  put(on(12, 26), 'Annandag jul');
  put(on(12, 31), 'Nyårsafton', false);
  years.set(y, list);
  return list;
}
export const holiday = q => holidays(+q.slice(0, 4))[q] || null;

// Hur stor del av dagen som är ledig för helgdagen: 1, 0.5 eller 0. Eget val på dagen går först, och inlagd ledighet ersätter helgdagen.
// eves är inställningen för aftnar: 'hel', 'halv' eller tom.
export function holidayPart(q, d, eves) {
  const h = holiday(q);
  if (!h || d.l) return 0;
  return { hel: 1, halv: .5 }[d.h || (h.red ? 'hel' : eves)] || 0;
}

// '7', '0700', '7:00' och '7.30' blir minuter. null = tomt, NaN = fel.
export function parse(v) {
  v = v.trim();
  if (!v) return null;
  const m = v.match(/^(\d{1,2})[:. ](\d{2})$/) || v.match(/^(\d{1,2})(\d{2})$/) || v.match(/^(\d{1,2})$/);
  if (!m) return NaN;
  const h = +m[1], n = +(m[2] || 0);
  return h < 24 && n < 60 ? h * 60 + n : NaN;
}

export const isOpen = d => d.i != null && d.o == null;
export const onBreak = d => isOpen(d) && d.r?.length > 0 && d.r.at(-1)[1] == null;
export const crossesMidnight = d => d.s != null && d.e != null && d.e <= d.s;

// `out` är klockan just nu och används för ett pågående pass. `free` är svaret från holidayPart.
// Den lediga delen av schemat är redan uppfylld på en helgdag, så arbete utöver resten är plustid.
export function calc(d, out, free = 0) {
  let { s, e, b = 0, i, o } = d;
  o = o ?? out;
  const r = { early: 0, ahead: 0, extra: 0, after: 0, plus: 0, work: 0, minus: 0, tot: 0, br: 0, rs: [], done: d.i != null && d.o != null, plan: 0, leave: 0, type: d.l };
  if (s != null && e != null && e <= s) e += 1440;
  r.s = s; r.e = e;
  if (s != null && e != null) r.plan = Math.max(0, e - s - (b || 0));
  if (free && (free === 1 || r.plan)) { r.type = 'helgdag'; r.leave = Math.round(r.plan * free); }
  if (i == null) { if (d.l) r.leave = r.plan; return r; }
  // Instämpling efter midnatt på ett nattpass
  if (s != null && e > 1440 && i < e - 1440) i += 1440;
  if (o == null) o = i;
  while (o < i) o += 1440;
  r.i = i; r.o = o;
  r.rs = (d.r || []).map(([x, y]) => {
    if (x < i) x += 1440;
    if (y == null) y = o; else while (y < x) y += 1440;
    return [x, Math.max(x, y)];
  });
  const breaksIn = (x, y) => r.rs.reduce((n, [p, q]) => n + Math.max(0, Math.min(q, y) - Math.max(p, x)), 0);
  r.br = r.rs.length ? r.rs.reduce((n, [p, q]) => n + q - p, 0) : b || 0;
  // Tid före starttid är plustid bara om man valt det. ahead är hela tiden från stämplingen till starttiden, även innan den har gått.
  const from = Math.max(i, s ?? i), to = e == null ? o : Math.min(o, e);
  r.from = from;
  r.early = s == null ? 0 : Math.max(0, Math.min(o, s) - i);
  r.ahead = s == null ? 0 : Math.max(0, s - i);
  r.askEarly = r.ahead > 0 && !d.ce;
  r.work = Math.max(0, to - from - breaksIn(from, to));
  // Tid efter sluttid är plustid bara om man valt det
  r.after = e == null ? 0 : Math.max(0, o - Math.max(e, i) - breaksIn(Math.max(e, i), o));
  r.plus = (d.c === 'plus' ? r.after : 0) + (d.ce === 'plus' ? Math.max(0, r.early - breaksIn(i, from)) : 0);
  r.ask = r.done && r.after > 0 && !d.c;
  if (r.done) {
    if (!r.rs.length) r.work = Math.max(0, r.work - (b || 0));
    if (r.type !== 'helgdag') r[d.l ? 'leave' : 'minus'] = Math.max(0, r.plan - r.work);
  }
  if (r.type === 'helgdag') {
    const left = r.plan - r.leave, extra = Math.max(0, r.work - left);
    r.work -= extra;
    r.plus += r.extra = extra;
    if (r.done) r.minus = left - r.work;
  }
  r.tot = r.work + r.plus;
  return r;
}

// Schemat är dagens eget: det sparas på dagen och påverkas inte av andra dagar eller av sparade scheman.
export const shift = d => d.s == null ? '' : hm(d.s) + (d.e == null ? '' : '–' + hm(d.e));
export const planned = d => calc(d).plan;

// Avräkning över flera dagar, där rs är svaren från calc. Minustid kvittas mot plustid i saldot.
// open är schemalagd tid som varken är stämplad eller ledig än.
export function settle(rs) {
  const x = { plan: 0, tot: 0, plus: 0, minus: 0, leave: 0, open: 0, types: {} };
  for (const r of rs) {
    for (const k of ['plan', 'tot', 'plus', 'minus', 'leave']) x[k] += r[k];
    if (r.type && (r.type !== 'helgdag' || r.leave)) x.types[r.type] = (x.types[r.type] || 0) + r.leave;
    x.open += Math.max(0, r.plan - r.work - r.minus - r.leave);
  }
  x.saldo = x.plus - x.minus;
  x.left = Math.max(0, x.saldo);
  return x;
}
export const signed = m => (m > 0 ? '+' : m < 0 ? '−' : '') + dur(Math.abs(m));

// Dagarna som en ledighet från och med–till och med gäller. I en längre period hoppas helgdagar och helger utan arbetstid över.
export function leaveDates(days, from, to, eves) {
  const list = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) {
    const q = new Date(t).toISOString().slice(0, 10), d = days[q] || {};
    if (from !== to && !d.l && holidayPart(q, d, eves) === 1) continue;
    if (from === to || new Date(t).getUTCDay() % 6 || d.s != null || d.i != null || d.l) list.push(q);
  }
  return list;
}
// Byter bara ledigheten på en dag. Utan typ tas den bort.
export function applyLeave(day, type) {
  const d = { ...day };
  delete d.l;
  return type ? { ...d, l: type } : d;
}

// Dagar i historiken: allt som är klart, all ledighet, helgdagar till och med i dag, och passerade dagar som har schema eller instämpling.
export function historyDates(days, month, today) {
  const red = Object.entries(holidays(+month.slice(0, 4))).filter(([q, h]) => h.red && q <= today).map(([q]) => q);
  return [...new Set([...Object.keys(days).filter(q => calc(days[q]).done || days[q].l || q < today), ...red])].filter(q => q.startsWith(month)).sort();
}

export function exportTable(days, month, today, sep, eves) {
  const head = ['Datum', 'Schemalagt pass', 'Schema start', 'Schema slut', 'Schemalagd min', 'In', 'Ut', 'Rast min', 'Räknad min', 'Plustid min', 'Minustid min', 'Ledighet', 'Ledighet min', 'Saldo min', 'Helgdag'];
  const rows = historyDates(days, month, today).map(q => {
    const d = days[q] || {}, r = calc(d, undefined, holidayPart(q, d, eves));
    return [q, shift(d), hm(d.s), hm(d.e), d.s != null && d.e != null ? planned(d) : '', hm(d.i), hm(d.o), ...(r.done ? [r.br, r.tot, r.plus, r.minus] : ['', '', '', '']), KIND[r.type] || '', r.type ? r.leave : '', r.done || r.type ? r.plus - r.minus : '', holiday(q)?.name || ''];
  });
  return [head, ...rows].map(x => x.join(sep)).join('\r\n');
}

// Veckoplaneraren. En rad är { s, e, b, off } med text från fälten. Tom rad eller off = ledig dag.
export function readShift(row, defaultBreak) {
  const s = row.off ? null : parse(row.s), e = row.off ? null : parse(row.e), t = row.b.trim();
  if (Number.isNaN(s) || Number.isNaN(e)) return { err: 'skriv tiden som 0700 eller 07:00.' };
  if (s == null) return e == null ? { s: null, e: null, b: null } : { err: 'fyll i starttid också.' };
  if (!/^\d{0,4}$/.test(t) || +t >= 1440) return { err: 'rasten anges i minuter.' };
  const b = t === '' ? defaultBreak : +t, len = e == null ? Infinity : e - s + (e <= s ? 1440 : 0);
  return b >= len ? { err: 'rasten är längre än passet.' } : { s, e, b };
}

// Byter bara schemat på en dag. Stämplingar, raster och val av plustid ligger kvar.
export function applyShift(day, { s, e, b }) {
  const d = { ...day };
  delete d.s; delete d.e;
  if (s != null) { d.s = s; d.b = b; if (e != null) d.e = e; } else if (d.i == null) delete d.b;
  return d;
}
