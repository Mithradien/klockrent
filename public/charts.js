// Diagram för översikten, ritade som SVG i behållarens bredd.
// slots: [{ label, title, ... }], fmt: värde → text, tip: slot → [[namn, värde, färgklass?], …]
const NS = 'http://www.w3.org/2000/svg';
const L = 46, R = 12, T = 14, B = 26;
const el = (tag, attrs, parent, text) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text != null) n.textContent = text;
  parent?.append(n);
  return n;
};
// Rund steglängd i minuter så att axeln får tre till fem linjer
const step = (range, steps = [15, 30, 60, 120, 180, 240, 360, 600, 1200, 2400, 3000, 6000, 12000]) => steps.find(s => range / s <= 5) || Math.ceil(range / 5 / 6000) * 6000;

function frame(box, { slots, min = 0, max, fmt, label, height = 230, tip }) {
  box.replaceChildren();
  const w = Math.max(260, box.clientWidth), st = step(max - min);
  const lo = Math.floor(min / st) * st, hi = Math.max(lo + st, Math.ceil(max / st) * st);
  const svg = el('svg', { width: w, height, viewBox: `0 0 ${w} ${height}`, role: 'img', 'aria-label': label }, box);
  const band = (w - L - R) / slots.length, x = i => L + band * (i + .5), y = v => T + (height - T - B) * (1 - (v - lo) / (hi - lo));
  for (let v = lo; v <= hi; v += st) {
    el('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), class: v === lo ? 'axis' : 'grid' }, svg);
    el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg, fmt(v));
  }
  const every = Math.ceil(30 / band) > 1 ? Math.max(2, Math.ceil(30 / band)) : 1;
  slots.forEach((s, i) => { if (i % every === 0) el('text', { x: x(i), y: height - 7, 'text-anchor': 'middle', class: s.now ? 'now' : '' }, svg, s.label); });
  const marks = el('g', {}, svg), t = document.getElementById('tip');
  const hover = el('rect', { y: T, width: band, height: height - T - B, class: 'hover', visibility: 'hidden' }, svg);
  svg.insertBefore(hover, marks);
  const hide = () => { t.hidden = true; hover.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', e => {
    const b = svg.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - L) / band);
    if (i < 0 || i >= slots.length) return hide();
    hover.setAttribute('x', L + band * i); hover.setAttribute('visibility', 'visible');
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
  return { marks, x, y, thick: Math.min(24, Math.max(3, band * .62)), lo };
}

// Stapel med rundad topp och rak bas
const column = (parent, cx, w, top, bottom, cls, round = true) => {
  const h = bottom - top, r = round ? Math.min(4, w / 2, h) : 0, x = cx - w / 2;
  if (h > 0) el('path', { class: cls, d: `M${x} ${bottom}V${top + r}q0 ${-r} ${r} ${-r}H${x + w - r}q${r} 0 ${r} ${r}V${bottom}z` }, parent);
};

export function stacked(box, o) {
  const f = frame(box, { ...o, max: Math.max(60, ...o.slots.map(s => s.work + s.plus)) });
  o.slots.forEach((s, i) => {
    const mid = f.y(s.work), top = f.y(s.work + s.plus), both = s.work > 0 && s.plus > 0;
    column(f.marks, f.x(i), f.thick, mid, f.y(0), 'work', !both);
    if (s.plus > 0) column(f.marks, f.x(i), f.thick, Math.min(top, mid - (both ? 4 : 2)), mid - (both ? 2 : 0), 'plus');
  });
}

// Summerad linje. Slots med value === null är framtid och ritas inte.
export function line(box, o) {
  const known = o.slots.filter(s => s.value != null), f = frame(box, { ...o, max: Math.max(60, ...known.map(s => s.value)) });
  if (!known.length) return;
  const pts = known.map((s, i) => [f.x(i), f.y(s.value)]), d = 'M' + pts.map(p => p.join(' ')).join('L'), [ex, ey] = pts.at(-1);
  el('path', { class: 'area', d: `${d}V${f.y(0)}H${pts[0][0]}z` }, f.marks);
  el('path', { class: 'line', d }, f.marks);
  el('circle', { class: 'dot', cx: ex, cy: ey, r: 5 }, f.marks);
  const right = ex > box.clientWidth - 90;
  el('text', { class: 'value', x: right ? ex : ex + 10, y: right ? ey - 12 : ey + 4, 'text-anchor': right ? 'end' : 'start' }, f.marks, o.end(known.at(-1).value));
}

// Från in- till utstämpling. from/to i minuter, null = ingen tid.
export function spans(box, o) {
  const has = o.slots.filter(s => s.from != null);
  const f = frame(box, { ...o, min: has.length ? Math.min(...has.map(s => s.from)) : 360, max: has.length ? Math.max(...has.map(s => s.to)) : 1080 });
  o.slots.forEach((s, i) => {
    if (s.from == null) return;
    const top = f.y(s.to), h = Math.max(2, f.y(s.from) - top);
    el('rect', { class: 'work', x: f.x(i) - f.thick / 2, y: top, width: f.thick, height: h, rx: Math.min(4, f.thick / 2, h / 2) }, f.marks);
  });
}
