// Diagram för översikten, ritade som SVG i behållarens bredd.
// slots: [{ label, title, ... }], fmt: värde → text, tip: slot → [[namn, värde, färgklass?], …]
const NS = 'http://www.w3.org/2000/svg';
const L = 54, R = 12, T = 14, B = 26;
const el = (tag, attrs, parent, text) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text != null) n.textContent = text;
  parent?.append(n);
  return n;
};
// Rund steglängd i minuter så att axeln får tre till fem linjer
const step = (range, steps = [15, 30, 60, 120, 180, 240, 360, 600, 1200, 2400, 3000, 6000, 12000]) => steps.find(s => range / s <= 5) || Math.ceil(range / 5 / 6000) * 6000;

function frame(box, { slots, min = 0, max, fmt, label, height = 230, tip, onHover }) {
  box.replaceChildren();
  const w = Math.max(260, box.clientWidth), st = step(max - min);
  const lo = Math.floor(min / st) * st, hi = Math.max(lo + st, Math.ceil(max / st) * st);
  const svg = el('svg', { width: w, height, viewBox: `0 0 ${w} ${height}`, role: 'img', 'aria-label': label }, box);
  const band = (w - L - R) / slots.length, x = i => L + band * (i + .5), y = v => T + (height - T - B) * (1 - (v - lo) / (hi - lo));
  for (let v = lo; v <= hi; v += st) {
    el('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), class: v === Math.max(lo, 0) ? 'axis' : 'grid' }, svg);
    el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg, fmt(v));
  }
  const every = Math.ceil(30 / band) > 1 ? Math.max(2, Math.ceil(30 / band)) : 1;
  slots.forEach((s, i) => { if (i % every === 0) el('text', { x: x(i), y: height - 7, 'text-anchor': 'middle', class: (s.now ? 'now ' : '') + (s.red ? 'red' : '') }, svg, s.label); });
  const marks = el('g', {}, svg), t = document.getElementById('tip');
  const hover = el('rect', { y: T, width: band, height: height - T - B, class: 'hover', visibility: 'hidden' }, svg);
  svg.insertBefore(hover, marks);
  const hide = () => { t.hidden = true; hover.setAttribute('visibility', 'hidden'); onHover?.(-1); };
  svg.addEventListener('pointermove', e => {
    const b = svg.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - L) / band);
    if (i < 0 || i >= slots.length) return hide();
    hover.setAttribute('x', L + band * i); hover.setAttribute('visibility', 'visible');
    onHover?.(i);
    t.replaceChildren();
    const h = document.createElement('b'); h.textContent = slots[i].title; t.append(h);
    for (const [name, value, cls] of tip(slots[i], i)) {
      const row = document.createElement('div'), n = document.createElement('span'), v = document.createElement('span');
      n.className = cls ? 'key ' + cls : ''; n.textContent = name; v.className = 'num'; v.textContent = value; row.append(n, v); t.append(row);
    }
    t.hidden = false;
    t.style.left = Math.max(8, Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8)) + 'px';
    t.style.top = Math.max(8, e.clientY - t.offsetHeight - 12) + 'px';
  });
  svg.addEventListener('pointerleave', hide);
  return { marks, x, y, band, thick: Math.min(24, Math.max(3, band * .62)), lo };
}

// Stapel med rundad topp och rak bas
const column = (parent, cx, w, top, bottom, cls, round = true) => {
  const h = bottom - top, r = round ? Math.min(4, w / 2, h) : 0, x = cx - w / 2;
  if (h > 0) el('path', { class: cls, d: `M${x} ${bottom}V${top + r}q0 ${-r} ${r} ${-r}H${x + w - r}q${r} 0 ${r} ${r}V${bottom}z` }, parent);
};

// Grupp för en stapel som växer från basen. was = förra höjden som andel av den nya: 0 växer från noll, 1 står still.
// ago = millisekunder sedan animationen började, så att en omritning mitt i fortsätter där den var.
const growing = (parent, base, was, i, n, ago = 0) => el('g', was === 1 ? {} : { class: 'grow', style: `--was:${was};transform-origin:0 ${base}px;animation-delay:${Math.round(i / n * 400 - ago)}ms` }, parent);
const ratio = (before, after) => after > 0 ? (before || 0) / after : 1;

// prev = förra värdena när samma period ritas om: då rör sig bara det som ändrats. Utan prev växer alla staplar fram.
// Schemat som ljus bakgrund bakom stapeln, med tydlig kant där det börjar och slutar
const backdrop = (f, i, from, to, edges) => {
  const w = Math.min(f.band - 1, f.thick + 8), x = f.x(i) - w / 2, a = f.y(to), b = f.y(from);
  el('rect', { class: 'plan', x, y: a, width: w, height: Math.max(0, b - a) }, f.marks);
  for (const y of edges ? [a, b] : [a]) el('line', { class: 'edge', x1: x, x2: x + w, y1: y, y2: y }, f.marks);
};

export function stacked(box, o) {
  const f = frame(box, { ...o, max: Math.max(60, ...o.slots.map(s => Math.max(s.work + s.leave + s.plus, s.plan || 0))) });
  o.slots.forEach((s, i) => {
    if (s.plan) backdrop(f, i, 0, s.plan);
    const p = o.prev?.[i], g = growing(f.marks, f.y(0), ratio(p ? p.work + p.leave + p.plus : 0, s.work + s.leave + s.plus), i, o.slots.length, o.ago);
    // Delarna staplas med två punkters mellanrum, och bara den översta har rundad topp
    const parts = ['work', 'leave', 'plus'].filter(k => s[k] > 0);
    let sum = 0;
    parts.forEach((k, j) => {
      const bottom = f.y(sum) - (j ? 2 : 0), top = f.y(sum += s[k]);
      column(g, f.x(i), f.thick, Math.min(top, bottom - 2), bottom, k, j === parts.length - 1);
    });
  });
}

// Mjuk kurva genom alla punkter. Monoton (Fritsch–Carlson), så den skjuter aldrig över eller under de riktiga värdena.
export function smooth(p) {
  if (p.length < 2) return 'M' + p[0].join(' ');
  const n = p.length, m = [], k = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  for (let i = 0; i < n; i++) m[i] = i === 0 ? k[0] : i === n - 1 ? k[n - 2] : k[i - 1] * k[i] <= 0 ? 0 : 2 * k[i - 1] * k[i] / (k[i - 1] + k[i]);
  let d = 'M' + p[0].join(' ');
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    d += `C${p[i][0] + h} ${p[i][1] + m[i] * h} ${p[i + 1][0] - h} ${p[i + 1][1] - m[i + 1] * h} ${p[i + 1].join(' ')}`;
  }
  return d;
}

// Summerad kurva. Slots med value === null är framtid och ritas inte. animate: kurvan ritas fram från vänster.
export function line(box, o) {
  const known = o.slots.filter(s => s.value != null);
  let follow = () => {};
  const f = frame(box, { ...o, min: Math.min(0, ...known.map(s => s.value)), max: Math.max(60, ...known.map(s => s.value)), onHover: i => follow(i) });
  if (!known.length) return;
  // Kurvan går genom starten, dagarna där värdet ändras och slutet, och glider mjukt däremellan. Rutan vid pekaren visar exakta värden.
  const pts = known.map((s, i) => [f.x(i), f.y(s.value)]).filter((_, i) => i === 0 || i === known.length - 1 || known[i].value !== known[i - 1].value);
  const d = smooth(pts), [ex, ey] = pts.at(-1);
  const grad = el('linearGradient', { id: 'fade', x1: 0, y1: 0, x2: 0, y2: 1 }, el('defs', {}, f.marks));
  el('stop', { offset: 0, class: 'fade0' }, grad); el('stop', { offset: 1, class: 'fade1' }, grad);
  const g = el('g', { class: o.animate ? 'reveal' : '', style: `animation-delay:${-(o.ago || 0)}ms` }, f.marks);
  el('path', { class: 'area', d: `${d}V${f.y(0)}H${pts[0][0]}z` }, g);
  const path = el('path', { class: 'line', d }, g);
  const end = el('g', { class: o.animate ? 'late' : '', style: `animation-delay:${-(o.ago || 0)}ms` }, f.marks);
  el('circle', { class: 'halo', cx: ex, cy: ey, r: 6 }, end);
  el('circle', { class: 'dot', cx: ex, cy: ey, r: 6 }, end);
  const right = ex > box.clientWidth - 100;
  el('text', { class: 'value', x: right ? ex : ex + 14, y: right ? ey - 14 : ey + 5, 'text-anchor': right ? 'end' : 'start' }, end, o.end(known.at(-1).value));
  const mark = el('circle', { class: 'dot', r: 5, visibility: 'hidden' }, f.marks);
  follow = i => {
    if (!known[i]) return mark.setAttribute('visibility', 'hidden');
    let a = 0, b = path.getTotalLength(), at;
    for (let n = 0; n < 20; n++) { const mid = (a + b) / 2; at = path.getPointAtLength(mid); if (at.x < f.x(i)) a = mid; else b = mid; }
    mark.setAttribute('cx', at.x); mark.setAttribute('cy', at.y); mark.setAttribute('visibility', 'visible');
  };
}

// Från in- till utstämpling (from/to) mot schemat (s0/s1), i minuter. null = ingen tid.
export function spans(box, o) {
  const all = o.slots.flatMap(s => [s.from, s.to, s.s0, s.s1]).filter(v => v != null);
  const f = frame(box, { ...o, min: all.length ? Math.min(...all) : 360, max: all.length ? Math.max(...all) : 1080 });
  o.slots.forEach((s, i) => {
    if (s.s0 != null) backdrop(f, i, s.s0, s.s1, true);
    if (s.from == null) return;
    const p = o.prev?.[i], g = growing(f.marks, f.y(s.from), ratio(p ? p.to - p.from : 0, s.to - s.from), i, o.slots.length, o.ago);
    const top = f.y(s.to), h = Math.max(2, f.y(s.from) - top);
    el('rect', { class: 'work', x: f.x(i) - f.thick / 2, y: top, width: f.thick, height: h, rx: Math.min(4, f.thick / 2, h / 2) }, g);
  });
}
