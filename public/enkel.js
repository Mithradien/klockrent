// Enkel vy: svartvit, stor text och röstinmatning av dagens arbetstid.
// app.js sköter lagringen. Vyn håller ett utkast som inte skrivs över förrän man sparar eller rensar.
import { hm, parse, readShift } from './calc.js';
import { tolka } from './tal.js';

const Tal = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const EXEMPEL = 'Säg till exempel: börjar sju, slutar fyra, rast 30 minuter.';
const FEL = {
  'not-allowed': 'Mikrofonen är inte tillåten. Tillåt den i webbläsaren, eller skriv tiden nedan.',
  'service-not-allowed': 'Röstinmatning går inte här. Prova att öppna sidan i webbläsaren i stället för från hemskärmen, eller skriv tiden nedan.',
  'audio-capture': 'Ingen mikrofon hittades. Skriv tiden nedan.',
  'no-speech': 'Jag hörde inget. Tryck på knappen och försök igen.',
  'network': 'Röstinmatningen fick ingen kontakt med nätet. Försök igen, eller skriv tiden nedan.',
  'language-not-supported': 'Webbläsaren kan inte lyssna på svenska. Skriv tiden nedan.',
};

export function enkelVy(ctx) {
  let root, q, utkast, ändrat = false, ångra = null, lyssnar = null;
  const $ = s => root.querySelector(s);
  const säg = text => { $('#esvar').textContent = text; };
  const sparat = () => { const d = ctx.day(q); return { s: hm(d.s), e: hm(d.e), b: d.s == null ? '' : String(d.b ?? ctx.rast()), off: false }; };

  function bygg(app) {
    app.innerHTML = `<div id="enkel">
      <button type="button" id="evanlig">Tillbaka till vanliga vyn</button>
      <h1 tabindex="-1">Dagens arbetstid</h1>
      <p id="edag"></p>
      ${Tal && isSecureContext
        ? `<button type="button" id="etala">Tala in tid</button><p>${EXEMPEL}</p>`
        : `<p class="ruta">${Tal ? 'Röstinmatning kräver att sidan öppnas med https.' : 'Den här webbläsaren saknar röstinmatning.'} Skriv tiden i fälten nedan.</p>`}
      <p id="esvar" role="status"></p>
      <button type="button" id="ekontrast"></button>
      <section class="ruta" aria-labelledby="erub"><h2 id="erub"></h2>
        <dl><div><dt>Börjar:</dt><dd id="vs"></dd></div><div><dt>Slutar:</dt><dd id="ve"></dd></div><div><dt>Rast:</dt><dd id="vb"></dd></div></dl></section>
      <form novalidate>
        <button class="fylld" id="espara">Spara</button>
        <button type="button" id="erensa"></button>
        <h2>Skriv tiden i stället</h2>
        <label for="fs">Börjar, till exempel 0700<input id="fs" inputmode="numeric" autocomplete="off" maxlength="5"></label>
        <label for="fe">Slutar, till exempel 1600<input id="fe" inputmode="numeric" autocomplete="off" maxlength="5"></label>
        <label for="fb">Rast i minuter<input id="fb" inputmode="numeric" autocomplete="off" maxlength="4"></label>
      </form></div>`;
    root = app.firstElementChild;
    $('#etala')?.addEventListener('click', tala);
    $('#erensa').addEventListener('click', rensa);
    $('#ekontrast').addEventListener('click', () => { ctx.bytKontrast(); kontrast(); });
    $('#evanlig').addEventListener('click', () => { tyst(); ctx.lämna(); });
    $('form').addEventListener('input', () => { ändrat = true; ångra = null; });
    $('form').addEventListener('change', () => { läsFält(); visa(); });
    $('form').addEventListener('submit', e => { e.preventDefault(); spara(); });
    kontrast();
  }

  const kontrast = () => { $('#ekontrast').textContent = ctx.kontrast() === 'svart' ? 'Byt till vit bakgrund' : 'Byt till svart bakgrund'; };
  const klocka = v => { const m = parse(v); return m == null || Number.isNaN(m) ? v : hm(m); };
  function läsFält() { utkast = { s: klocka($('#fs').value), e: klocka($('#fe').value), b: $('#fb').value.trim(), off: false }; }

  function visa() {
    const v = readShift(utkast, ctx.rast()), rast = utkast.b || (utkast.s ? String(ctx.rast()) : '');
    $('#edag').textContent = ctx.datum(q);
    $('#erub').textContent = ändrat ? 'Inte sparat än' : utkast.s ? 'Sparat' : 'Ingen tid sparad';
    $('#vs').textContent = utkast.s || 'inte ifyllt';
    $('#ve').textContent = (utkast.e || 'inte ifyllt') + (!v.err && v.e != null && v.e <= v.s ? ' nästa dag' : '');
    $('#vb').textContent = rast ? rast + ' min' : 'inte ifyllt';
    for (const f of ['s', 'e', 'b']) $('#f' + f).value = utkast[f];
    $('#erensa').textContent = ångra ? 'Ångra' : 'Rensa och försök igen';
    $('#erensa').hidden = !ändrat && !ångra;
  }

  function rensa() {
    tyst();
    const åter = ångra;
    ångra = null; ändrat = false;
    if (åter) åter();
    utkast = sparat();
    visa();
    säg(åter ? 'Ändringen är ångrad.' : 'Rensat. Du kan försöka igen.');
    ($('#etala') || $('#fs')).focus();
  }

  function spara() {
    tyst();
    läsFält();
    const v = readShift(utkast, ctx.rast());
    if (v.err || v.s == null) {
      visa();
      säg(v.err ? 'Inte sparat: ' + v.err : 'Inte sparat: säg eller skriv när du börjar.');
      return;
    }
    ångra = ctx.spara(q, v, utkast.b !== '');
    ändrat = false;
    utkast = sparat();
    visa();
    säg(`Sparat. Börjar ${hm(v.s)}.${v.e == null ? '' : ` Slutar ${hm(v.e)}.`} Rast ${v.b} minuter.`);
  }

  // Av flera förslag från webbläsaren används det som ger flest tider
  const bäst = texter => texter.map(text => ({ text, svar: tolka(text, { s: parse(utkast.s) || undefined }) }))
    .reduce((a, b) => Object.keys(b.svar).length > Object.keys(a.svar).length ? b : a);

  function tyst() {
    if (!lyssnar) return;
    const rec = lyssnar;
    lyssnar = null;
    rec.abort();
    knapp(false);
  }
  function knapp(på) { $('#etala').textContent = på ? 'Lyssnar. Tryck när du är klar.' : 'Tala in tid'; $('#etala').classList.toggle('fylld', på); }

  function tala() {
    if (lyssnar) return lyssnar.stop();
    const rec = new Tal();
    let texter = [], fel = '';
    Object.assign(rec, { lang: 'sv-SE', interimResults: true, continuous: false, maxAlternatives: 5 });
    rec.onresult = e => {
      const delar = [...e.results];
      texter = [delar.map(r => r[0].transcript).join(' ')];
      if (delar.length === 1) texter = [...delar[0]].map(a => a.transcript);
    };
    rec.onerror = e => { fel = e.error; };
    rec.onend = () => {
      if (lyssnar !== rec) return;
      lyssnar = null;
      knapp(false);
      if (!texter.some(t => t.trim())) return säg(FEL[fel] || (fel && fel !== 'aborted' ? 'Röstinmatningen fungerade inte. Försök igen, eller skriv tiden nedan.' : FEL['no-speech']));
      läsFält();
      const { text, svar } = bäst(texter);
      if (!Object.keys(svar).length) return säg(`Jag hörde ”${text.trim()}” men hittade ingen tid. ${EXEMPEL}`);
      if (svar.s != null) utkast.s = hm(svar.s);
      if (svar.e != null) utkast.e = hm(svar.e);
      if (svar.b != null) utkast.b = String(svar.b);
      ändrat = true; ångra = null;
      visa();
      säg(`Jag hörde ”${text.trim()}”. ${[svar.s != null && `Börjar ${utkast.s}.`, svar.e != null && `Slutar ${utkast.e}.`, svar.b != null && `Rast ${utkast.b} minuter.`].filter(Boolean).join(' ')} Tryck på Spara om det stämmer.`);
      $('#espara').focus();
    };
    try { rec.start(); } catch { return säg('Röstinmatningen kunde inte starta. Försök igen, eller skriv tiden nedan.'); }
    lyssnar = rec;
    säg('');
    knapp(true);
  }

  return {
    // Anropas varje minut och när data ändras på en annan enhet
    rita(app) {
      const ny = !root?.isConnected;
      if (ny) bygg(app);
      if (!ändrat && !lyssnar) { q = ctx.idag(); utkast = sparat(); visa(); } else if (ny) visa();
      return ny;
    },
    fokus() { $('h1').focus(); },
  };
}
