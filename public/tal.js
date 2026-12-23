// Tolkar talade eller skrivna svenska tider, helt i webbläsaren.
// tolka('börjar sju trettio slutar halv fem rast 30 minuter') → { s: 450, e: 990, b: 30 }
// Bara det som sägs finns med i svaret. Tider är minuter efter midnatt, rasten minuter.
const ENTAL = ['noll', 'ett', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv', 'tretton', 'fjorton', 'femton', 'sexton', 'sjutton', 'arton', 'nitton'];
const TIOTAL = { tjugo: 20, trettio: 30, fyrtio: 40, femtio: 50 };
const TAL = new Map(ENTAL.map((w, i) => [w, i]));
for (const [w, n] of Object.entries(TIOTAL)) {
  TAL.set(w, n);
  for (let i = 1; i < 10; i++) TAL.set(w + ENTAL[i], n + i);
  TAL.set(w + 'en', n + 1);
}
// 'nollsju' skrivs ibland ihop
for (let i = 0; i < 10; i++) TAL.set('noll' + ENTAL[i], '0' + i);
TAL.set('en', 1); TAL.set('aderton', 18); TAL.set('sextio', 60); TAL.set('nittio', 90);

const siffror = t => t.replace(/[a-zåäö]+/g, w => TAL.has(w) ? String(TAL.get(w)) : w);
const jämna = t => ' ' + t.toLowerCase().normalize('NFC').replace(/[,;!?]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

// { t: minuter, exakt } där exakt betyder att timmen inte ska flyttas till eftermiddagen
function klockslag(text) {
  const t = siffror(text).replace(/\b(klockan|kl|och|ungefär|cirka|ca|vid|minuter|minut|prick)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const sen = /(eftermiddag|kväll)/.test(t), tidig = /(morgon|förmiddag|natt)/.test(t);
  let h, m = 0, exakt = false, r;
  const min = x => x === 'kvart' ? 15 : +x;
  if (r = t.match(/(?:\b(\d{1,2}|kvart) (i|över) )?halv (\d{1,2})\b/)) {
    h = +r[3] - 1; m = 30 + (r[1] ? (r[2] === 'i' ? -1 : 1) * min(r[1]) : 0);
    if (h < 0) h += 24;
  } else if (r = t.match(/\b(\d{1,2}|kvart) (i|över) (\d{1,2})\b/)) {
    h = +r[3]; m = r[2] === 'i' ? -min(r[1]) : min(r[1]);
  } else if (r = t.match(/\b(\d{1,2}) ?[:.] ?(\d{2})\b/)) {
    h = +r[1]; m = +r[2]; exakt = r[1].length === 2 && r[1][0] === '0';
  } else if (r = t.match(/\b(\d{1,2})(\d{2})\b/)) {
    h = +r[1]; m = +r[2]; exakt = r[1].length === 2 && r[1][0] === '0';
  } else if (r = t.match(/\b\d{1,2}(?: \d{1,2}){0,3}\b/)) {
    const n = r[0].split(' ');
    // 'noll sju trettio' och '07 30'
    if (n[0] === '0' && n[1]?.length === 1 && n.length > 1 && +n[1] > 0) { n.shift(); exakt = true; }
    if (n[0].length === 2 && n[0][0] === '0') exakt = true;
    h = +n[0];
    if (n.length > 1) m = +n[1] + (n.length > 2 && +n[1] >= 20 && +n[1] % 10 === 0 && +n[2] < 10 || n[1] === '0' && n.length > 2 ? +n[2] : 0);
  } else return null;
  if (h > 24 || (h === 24 && m > 0) || m > 59) return null;
  if (sen && h < 12) h += 12;
  if (h >= 13 || sen || tidig) exakt = true;
  return { t: ((h * 60 + m) % 1440 + 1440) % 1440, exakt };
}

function minuter(text) {
  if (/\b(ingen|utan|inga)\b/.test(text)) return 0;
  const t = siffror(text.replace(/\btre ?kvart\b/g, ' 45 ').replace(/\b(?:en )?och en halv timme\b/g, ' 1.5 timme ').replace(/\ben (?=(halv|kvart))/g, '')
    .replace(/\bhalv ?timm(e|a|es)\b/g, ' 30 ').replace(/\bkvart\b/g, ' 15 '));
  let r = t.match(/(\d+(?:\.\d)?) ?(?:timmar|timmes|timme|tim|h)\b(?: och)?(?: (\d{1,2}))?/);
  if (r) return Math.round(+r[1] * 60) + (r[2] ? +r[2] : 0);
  r = t.match(/\b(\d{1,3})(?: (\d))?\b/);
  if (!r) return null;
  return +r[1] + (r[2] && +r[1] >= 20 && +r[1] % 10 === 0 ? +r[2] : 0);
}

const ORD = [
  ['b', /\b(?:rast(?:en|er)?|paus(?:en)?|lunch(?:en|rast)?)\b/g],
  ['s', /\b(?:börja(?:r|de|t)?|starta(?:r|de|t)?|start(?:tid)?|jobba(?:r|de|t)?|arbeta(?:r|de|t)?|började)\b/g],
  ['e', /\b(?:sluta(?:r|de|t)?|slut(?:tid)?)\b/g],
  ['s?', /\bfrån\b/g], ['e?', /\btill\b/g],
];

export function tolka(text, känt = {}) {
  let t = jämna(text);
  // JavaScripts \b känner inte igen å, ä och ö, så ord skiljs åt med mellanslag i stället
  t = t.replace(/ (ingen|utan|inga) (rast|paus|lunch)\S* /g, ' rast noll ');
  // '30 minuters rast' → 'rast 30 minuter'
  t = t.replace(/ ((?:\S+ ){1,4}?)(rast|paus|lunch|lunchrast) /g, (hel, före, ord) => {
    const m = (' ' + före).match(/ ((?:(?:\d+|[a-zåäö]+) )(?:minut(?:er|ers)?|min) |(?:en )?(?:halvtimmes?|halv timmes?|timmes?|kvarts?) )$/);
    return m ? (' ' + före).slice(0, m.index + 1) + ord + ' ' + m[1].replace(/(timme|kvart)s /, '$1 ') : hel;
  });
  const träffar = [];
  for (const [typ, re] of ORD) for (const m of t.matchAll(re)) träffar.push({ typ, från: m.index, slut: m.index + m[0].length });
  träffar.sort((a, b) => a.från - b.från);
  const ut = {}, svag = {};
  träffar.forEach((x, i) => {
    const del = t.slice(x.slut, träffar[i + 1]?.från);
    const typ = x.typ[0], v = typ === 'b' ? minuter(del) : klockslag(del);
    if (v != null) (x.typ.length > 1 ? svag : ut)[typ] = v;
  });
  // '7 till 16' utan ordet börjar
  const först = träffar[0];
  if (först?.typ === 'e?' && !ut.s) { const v = klockslag(t.slice(0, först.från)); if (v) svag.s ??= v; }
  const s = ut.s || svag.s, e = ut.e || svag.e, svar = {};
  if (s) svar.s = !s.exakt && s.t < 240 ? s.t + 720 : s.t;
  const start = svar.s ?? känt.s;
  if (e) {
    let v = e.t;
    // 'slutar fyra' är 16:00 om passet börjar på morgonen
    if (!e.exakt && v < 720 && (start == null ? v < 600 : v <= start && v + 720 > start)) v += 720;
    svar.e = v;
  }
  if (ut.b != null && ut.b < 1440) svar.b = ut.b;
  return svar;
}
