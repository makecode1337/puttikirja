{
const $ = i => document.getElementById(i);
const WIND = ['Tyyni', 'Kohtalainen', 'Kova'], WIND_FACTOR = [1, 1.25, 1.5], STORAGE_KEY = 'puttikirja.v1';
const pct = (h, n) => n ? Math.round(100 * h / n) : 0;
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const dayStart = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const formatDate = t => new Date(t).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' });

// --- Data: kept in this browser only. The app never sends it anywhere. ---
let corrupted = false, rows = new Map(), settings = { d: 5, w: 0, n: 10, goal: 200, game: null }, storageOk = true;
const isToken = x => typeof x === 'string' && /^[a-z0-9]{1,40}$/.test(x);
const isValidRow = r => r && isToken(r.id) && (r.g === undefined || isToken(r.g)) && Number.isInteger(r.t) && r.t > 1e12 && r.t < 1e13 && [r.d, r.w, r.n, r.h].every(Number.isInteger)
  && r.d >= 1 && r.d <= 20 && r.w >= 0 && r.w <= 2 && r.n >= 1 && r.n <= 20 && r.h >= 0 && r.h <= r.n;
// m grows with every change. The larger m wins; on a tie, a deletion wins.
const cleanRow = r => ({ id: r.id, t: r.t, d: r.d, w: r.w, n: r.n, h: r.h, m: Number.isInteger(r.m) && r.m > 0 ? r.m : 0, ...(r.g && { g: r.g }), ...(r.del && { del: 1 }) });
function mergeRows(list) {
  for (const x of list) if (isValidRow(x)) { const r = cleanRow(x), v = rows.get(r.id); if (!v || r.m > v.m || (r.m === v.m && r.del)) rows.set(r.id, r); }
}
// A series restored from a backup comes back even if it was deleted in between.
function restoreRows(list) {
  let k = 0;
  for (const x of list) if (isValidRow(x) && !x.del) { const v = rows.get(x.id); if (!v || v.del) { rows.set(x.id, { ...cleanRow(x), m: v ? v.m + 1 : 0 }); k++; } }
  return k;
}
function applySettings(o) {
  const inRange = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (!o || typeof o !== 'object') return;
  if (inRange(o.d, 1, 20)) settings.d = o.d; if (inRange(o.w, 0, 2)) settings.w = o.w; if (inRange(o.n, 1, 20)) settings.n = o.n; if (inRange(o.goal, 50, 100000)) settings.goal = o.goal;
  settings.game = isToken(o.game) ? o.game : null;
}
// Returns the stored object. Unreadable text is moved to another key so the next save can't destroy it.
function readStore() {
  const s = localStorage.getItem(STORAGE_KEY); if (!s) return {};
  try { const o = JSON.parse(s); if (!o || !Array.isArray(o.rows)) throw 0; return o; }
  catch { localStorage.setItem(STORAGE_KEY + '.corrupted.' + Date.now(), s); localStorage.removeItem(STORAGE_KEY); corrupted = true; return {}; }
}
// A merge or a restore can complete the active game.
function closeFinishedGame() { if (settings.game && gameRows(settings.game).length >= 10) settings.game = null; }
function load() { try { const o = readStore(); mergeRows(o.rows || []); applySettings(o.settings); closeFinishedGame(); } catch { storageOk = false; } }
function save() {
  // Another window may have saved in the meantime, so merge its rows before writing.
  try { mergeRows(readStore().rows || []); closeFinishedGame(); localStorage.setItem(STORAGE_KEY, JSON.stringify({ rows: [...rows.values()], settings })); storageOk = true; } catch { storageOk = false; }
}
const activeRows = () => [...rows.values()].filter(r => !r.del).sort((a, b) => a.t - b.t);

// --- The ladder game is derived from the rows, so undo works there too ---
const gameRows = g => activeRows().filter(r => r.g === g);
const gameScore = a => sum(a, r => r.d * r.h);
function gameDistance() { const a = gameRows(settings.game); return a.length ? 5 + a[a.length - 1].h : 10; }

function record(h, n) {
  const game = settings.game, r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), d: game ? gameDistance() : settings.d, w: settings.w, n: game ? 5 : n || settings.n, h, m: 0 };
  if (game) r.g = game;
  const before = new Set(badges(activeRows()).filter(m => m.on).map(m => m.name)), levelBefore = level(activeRows()).l;
  rows.set(r.id, r);
  let message = `${r.h}/${r.n} kirjattu, ${r.d} m.`;
  if (game) { const a = gameRows(game); if (a.length >= 10) { message = `Porraspeli valmis: ${gameScore(a)} pistettä.`; settings.game = null; } else message += ` Seuraavaksi ${gameDistance()} m.`; }
  const earned = badges(activeRows()).filter(m => m.on && !before.has(m.name)).map(m => m.name), levelAfter = level(activeRows()).l;
  if (earned.length) message += ` Uusi merkki: ${earned.join(', ')}!`;
  if (levelAfter > levelBefore) message += ` Nousit tasolle ${levelAfter}!`;
  save(); navigator.vibrate?.(60); say(message); render();
}
function remove(id) {
  const r = rows.get(id); if (!r || r.del) return;
  const a = activeRows(), resumes = r.g && !settings.game && a[a.length - 1].id === id && gameRows(r.g).length === 10;
  rows.set(id, { ...r, m: r.m + 1, del: 1 });
  if (resumes) settings.game = r.g; // undoing the last round reopens the game
  save(); say(`Poistettu: ${r.h}/${r.n}, ${r.d} m.` + (resumes ? ' Porraspeli jatkuu.' : '')); render();
}
function undo() { const a = activeRows(), r = a[a.length - 1]; if (r && dayStart(r.t) === dayStart(Date.now())) remove(r.id); else say('Tältä päivältä ei ole kumottavaa.'); }
const say = s => $('msg').textContent = storageOk ? s : s + ' HUOM: tallennus ei onnistu tässä selaimessa, joten tiedot katoavat, kun suljet sivun.';

// --- Levels and badges ---
const xp = a => Math.round(sum(a, r => r.h * r.d * WIND_FACTOR[r.w]));
function level(a) { const x = xp(a); let l = 1; while (x >= 150 * l * (l + 1)) l++; return { l, x, from: 150 * l * (l - 1), to: 150 * l * (l + 1) }; }
function longestStreak(a) {
  let p = 0, k = 0, prev = null;
  for (const t of [...new Set(a.map(r => dayStart(r.t)))].sort((x, y) => x - y)) { p = prev !== null && Math.round((t - prev) / 864e5) === 1 ? p + 1 : 1; k = Math.max(k, p); prev = t; }
  return k;
}
function badges(a) {
  const hits = sum(a, r => r.h), fullSeries = d => a.some(r => r.d >= d && r.n >= 5 && r.h === r.n) ? 1 : 0;
  const games = new Map(); a.forEach(r => { if (r.g) games.set(r.g, [...(games.get(r.g) || []), r]); });
  const best = Math.max(0, ...[...games.values()].filter(p => p.length >= 10).map(gameScore));
  return [
    ['Ensimmäinen sarja', 'Kirjaa yksi sarja', a.length, 1], ['Sata sisään', '100 osumaa', hits, 100], ['Tuhat sisään', '1 000 osumaa', hits, 1000],
    ['Täysi viitonen', 'Täysi sarja vähintään 5 metristä', fullSeries(5), 1], ['Täysi seiska', 'Täysi sarja vähintään 7 metristä', fullSeries(7), 1], ['Kympin kone', 'Täysi sarja vähintään 10 metristä', fullSeries(10), 1],
    ['Tuulenhalkoja', '100 osumaa kovassa tuulessa', sum(a.filter(r => r.w === 2), r => r.h), 100], ['Kolmen putki', 'Treeni kolmena päivänä peräkkäin', longestStreak(a), 3],
    ['Viikon putki', 'Treeni seitsemänä päivänä peräkkäin', longestStreak(a), 7], ['Portaiden kuningas', '300 pistettä porraspelissä', best, 300],
  ].map(([name, hint, now, limit]) => ({ name, hint, now: Math.min(now, limit), limit, on: now >= limit, best }));
}

// --- Sample data for previewing the statistics, never saved ---
let demo = false;
const sampleRows = (() => { const a = []; let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let p = 27; p >= 0; p -= 2) for (const d of [4, 5, 6, 7, 8, 10]) { const w = Math.floor(rnd() * 3), q = Math.max(.1, 1.18 - d * .095 - w * .07 + (27 - p) * .005); let h = 0; for (let i = 0; i < 10; i++) if (rnd() < q) h++; a.push({ id: 'e' + a.length, t: Date.now() - p * 864e5, d, w, n: 10, h }); }
  return a; })();

// --- Rendering ---
let page = 'training', rangeDays = 30, windFilter = -1;
function basketSvg(x) {
  const c = [-16, -9, -3, 3, 9, 16].map(k => `<path d="M${k} -64Q${k * .8} -44 ${k * .25} -34" stroke="#191919" stroke-width="1.5" fill="none"/>`).join('');
  return `<g transform="translate(${x} 100)"><rect x="-2.5" y="-72" width="5" height="72" fill="#191919"/>${c}<rect x="-20" y="-74" width="40" height="11" rx="2" fill="#d42a1e"/><path d="M-23 -34H23L18 -18H-18Z" fill="#191919"/><path d="M-20 -30H20M-19 -25H19" stroke="#ffd21f" stroke-width="1.5"/></g>`;
}
function drawScene(d) {
  const s = $('scene'), W = s.clientWidth || 340, x0 = 12, x = m => x0 + (m - 1) / 19 * (W - 24), kx = Math.max(62, Math.min(W - 26, x(d)));
  s.setAttribute('viewBox', `0 0 ${W} 104`);
  s.innerHTML = `<rect x="0" y="100" width="${W}" height="3" fill="#191919"/>
   <path d="M30 60Q${(30 + kx) / 2} ${50 - d * 1.6} ${kx - 6} 52" fill="none" stroke="#191919" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>
   <ellipse cx="22" cy="62" rx="16" ry="5" fill="#1f69bd"/><ellipse cx="22" cy="60" rx="11" ry="2.5" fill="#6ea8e8"/>${basketSvg(kx)}`;
}
const barHtml = (name, h, n) => `<div class="bar"><span>${name}<small>${n} heittoa</small></span><i style="width:${pct(h, n)}%"></i><b>${pct(h, n)} %</b></div>`;
const figureHtml = (v, t) => `<div><span class="num">${v}</span><small>${t}</small></div>`;

function renderTraining() {
  const a = activeRows(), p = settings.game, d = p ? gameDistance() : settings.d, n = p ? 5 : settings.n, today = a.filter(r => dayStart(r.t) === dayStart(Date.now()));
  $('dv').textContent = d; $('dr').value = d; $('nv').textContent = n;
  for (const i of ['dm', 'dp', 'dr', 'nm', 'np']) $(i).disabled = !!p;
  if (!p) { $('dm').disabled = d <= 1; $('dp').disabled = d >= 20; $('nm').disabled = n <= 1; $('np').disabled = n >= 20; }
  $('ttl').textContent = p ? `Kierros ${gameRows(p).length + 1}/10, ${gameScore(gameRows(p))} p` : 'Puttikirja';
  $('game').textContent = p ? 'Lopeta peli' : 'Aloita porraspeli';
  $('wind').innerHTML = WIND.map((t, i) => `<button data-w="${i}" aria-pressed="${settings.w === i}">${t}</button>`).join('');
  $('pad').innerHTML = Array.from({ length: n + 1 }, (_, i) => `<button data-h="${i}"${i === n ? ' class="all"' : ''} aria-label="${i} osumaa">${i}</button>`).join('');
  const h = sum(today, r => r.h), m = sum(today, r => r.n);
  $('today').innerHTML = figureHtml(m ? pct(h, m) + ' %' : '–', 'osumista') + figureHtml(m, 'heittoa') + figureHtml(xp(today), 'pistettä');
  $('undo').hidden = !today.length;
  $('log').innerHTML = today.length ? today.slice().reverse().map(r => `<li><b class="num">${r.h}/${r.n}</b><span>${r.d} m, ${WIND[r.w].toLowerCase()}${r.g ? ', porraspeli' : ''}</span><button data-del="${r.id}" aria-label="Poista sarja ${r.h}/${r.n}">Poista</button></li>`).join('') : '<li><span class="mut">Valitse etäisyys ja napauta osumien määrää sarjan jälkeen.</span></li>';
  drawScene(d);
}
let pts = [];
function drawTrend(a) {
  const byDay = {}; a.forEach(r => { const o = byDay[dayStart(r.t)] ??= { h: 0, n: 0 }; o.h += r.h; o.n += r.n; });
  const k = Object.keys(byDay).map(Number).sort((x, y) => x - y), s = $('line'), W = s.clientWidth || 340, H = 210, L = 44, R = 46, T = 14, B = 28;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const a0 = k[0], a1 = k[k.length - 1], X = t => a1 === a0 ? (L + W - R) / 2 : L + (t - a0) / (a1 - a0) * (W - L - R), Y = q => T + (100 - q) / 100 * (H - T - B);
  pts = k.map(t => ({ x: X(t), y: Y(pct(byDay[t].h, byDay[t].n)), t, ...byDay[t] }));
  if (!pts.length) return s.innerHTML = '';
  const v = pts[pts.length - 1];
  s.innerHTML = [0, 50, 100].map(q => `<path d="M${L} ${Y(q)}H${W - R}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(q) + 4}" text-anchor="end">${q} %</text>`).join('')
    + `<path d="M${pts.map(p => p.x + ' ' + p.y).join('L')}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/>`
    + `<g id="cur"></g><circle cx="${v.x}" cy="${v.y}" r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/><text x="${v.x + 9}" y="${v.y + 4}" style="fill:var(--ink);font-weight:600">${pct(v.h, v.n)} %</text>`
    + `<text x="${pts[0].x}" y="${H - 6}" text-anchor="${pts.length > 1 ? 'start' : 'middle'}">${formatDate(a0)}</text>` + (pts.length > 1 ? `<text x="${v.x}" y="${H - 6}" text-anchor="end">${formatDate(a1)}</text>` : '');
  $('tip').textContent = 'Napauta kuvaajaa nähdäksesi päivän luvut.';
}
$('line').addEventListener('pointermove', showPoint); $('line').addEventListener('pointerdown', showPoint);
function showPoint(e) {
  if (!pts.length) return;
  const x = e.clientX - $('line').getBoundingClientRect().left, p = pts.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a);
  $('cur').innerHTML = `<path d="M${p.x} 14V182" stroke="var(--mut)"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/>`;
  $('tip').textContent = `${formatDate(p.t)}: ${pct(p.h, p.n)} %, ${p.h}/${p.n} sisään`;
}
function renderStatistics() {
  $('range').innerHTML = [[7, '7 päivää'], [30, '30 päivää'], [0, 'Kaikki']].map(([v, t]) => `<button data-r="${v}" aria-pressed="${rangeDays === v}">${t}</button>`).join('');
  $('wf').innerHTML = [[-1, 'Kaikki tuulet'], ...WIND.map((t, i) => [i, t])].map(([v, t]) => `<button data-f="${v}" aria-pressed="${windFilter === v}">${t}</button>`).join('');
  const now = new Date(), limit = rangeDays ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - rangeDays + 1).getTime() : 0, j = (demo ? sampleRows : activeRows()).filter(r => r.t >= limit), a = j.filter(r => windFilter < 0 || r.w === windFilter);
  $('demo').hidden = !demo; $('demob').textContent = demo ? 'Palaa omiin lukuihin' : 'Näytä esimerkkiluvuilla';
  $('empty').hidden = !!a.length; $('stats').hidden = !a.length; if (!a.length) return;
  const h = sum(a, r => r.h), n = sum(a, r => r.n), D = {}; a.forEach(r => { const o = D[r.d] ??= { h: 0, n: 0 }; o.h += r.h; o.n += r.n; });
  $('sum').innerHTML = figureHtml(pct(h, n) + ' %', 'osumista') + figureHtml(n, 'heittoa') + figureHtml(h, 'korissa');
  const safeDistance = Object.keys(D).map(Number).filter(d => D[d].n >= 20 && D[d].h / D[d].n >= .8).pop();
  $('safe').textContent = safeDistance ? `Varma etäisyytesi on ${safeDistance} m: osut sieltä vähintään 80 prosenttia.` : 'Varma etäisyys näkyy, kun osut jostakin vähintään 80 prosenttia ja heittoja on 20.';
  $('byd').innerHTML = Object.keys(D).map(d => barHtml(d + ' m', D[d].h, D[d].n)).join('');
  $('byw').innerHTML = WIND.map((t, i) => { const q = j.filter(r => r.w === i); return q.length ? barHtml(t, sum(q, r => r.h), sum(q, r => r.n)) : ''; }).join('');
  drawTrend(a);
}
function renderLevels() {
  const a = activeRows(), t = level(a), m = badges(a), now = new Date(), monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7).getTime(), v = sum(a.filter(r => r.t >= monday), r => r.n);
  $('lv').textContent = 'Taso ' + t.l; $('lvt').textContent = `${t.x} pistettä, seuraavaan tasoon ${t.to - t.x}. Kaukaa ja tuulessa osumat antavat enemmän.`;
  $('lvm').style.width = 100 * (t.x - t.from) / (t.to - t.from) + '%';
  $('wkt').textContent = v >= settings.goal ? `Tavoite täynnä: ${v} heittoa tällä viikolla.` : `${v}/${settings.goal} heittoa tällä viikolla.`;
  $('wkm').style.width = Math.min(100, 100 * v / settings.goal) + '%'; $('gv').textContent = settings.goal; $('gm').disabled = settings.goal <= 50;
  $('best').textContent = m[0].best ? `Ennätyksesi on ${m[0].best} pistettä.` : 'Et ole vielä pelannut yhtään peliä loppuun.';
  $('bad').innerHTML = m.map(x => `<li${x.on ? ' class="on"' : ''}><b>${x.name}</b><small>${x.hint}</small>${x.on ? '<small><br>Saavutettu</small>' : x.limit > 1 ? `<div class="meter"><i style="width:${100 * x.now / x.limit}%"></i></div><small>${x.now}/${x.limit}</small>` : ''}</li>`).join('');
  $('store').textContent = storageOk ? 'Sarjat tallentuvat tämän selaimen muistiin. Ota välillä varmuuskopio.' : 'Tämä selain ei salli tallennusta: sarjat katoavat, kun suljet sivun.';
}
function render() {
  for (const s of ['training', 'statistics', 'levels']) $(s).hidden = s !== page;
  document.querySelectorAll('nav button').forEach(b => b.dataset.p === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({ training: renderTraining, statistics: renderStatistics, levels: renderLevels })[page]();
}

// --- Speech ---
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = false, rec = null, onDevice = false, errorCount = 0, wakeLock = null, restartTimer = 0;
function runCommand(c) {
  if (c.k === 'undo') return undo();
  if (c.k === 'wind') { settings.w = c.v; save(); render(); return say('Tuuli: ' + WIND[c.v].toLowerCase() + '.'); }
  if (c.k === 'distance') { if (settings.game) return say('Porraspeli määrää etäisyyden.'); settings.d = c.v; save(); render(); return say(`Etäisyys ${c.v} m.`); }
  const n = settings.game ? 5 : c.n || settings.n, h = c.v === 'all' ? n : c.v;
  if (h > n || (settings.game && c.n && c.n !== 5)) return say(`Kuulin ${h}, mutta sarjassa on ${n} heittoa. Sano uudelleen.`);
  record(h, n);
}
function listen() {
  const r = rec = new SR(); rec.lang = 'fi-FI'; rec.maxAlternatives = 5; rec.interimResults = false;
  if (onDevice) rec.processLocally = true;
  // Ignore late events from an earlier recognizer.
  rec.onresult = e => {
    if (r !== rec || !listening) return;
    const v = [...e.results[e.results.length - 1]].map(x => x.transcript);
    if (r.heard === v[0]) return; // Chrome on Android can deliver the same result twice
    r.heard = v[0]; errorCount = 0; const c = v.map(parseSpeech).find(Boolean);
    if (c && c.k !== 'unclear') runCommand(c); else say(`Kuulin "${v[0].trim()}". Sano esimerkiksi "seitsemän".`);
  };
  rec.onerror = e => {
    if (r !== rec || !listening || e.error === 'no-speech' || e.error === 'aborted') return;
    const t = { 'not-allowed': 'Mikrofoni ei ole käytettävissä tässä. Napit toimivat silti.', 'service-not-allowed': 'Puheentunnistus ei ole käytettävissä tässä. Napit toimivat silti.', 'audio-capture': 'Mikrofonia ei löytynyt.', network: 'Puheentunnistus tarvitsee nyt netin. Käytä nappeja.', 'language-not-supported': 'Suomen puheentunnistus ei ole tällä laitteella.' }[e.error];
    if (e.error === 'network' && navigator.onLine && ++errorCount <= 3) return say('Verkko pätkii. Sano uudelleen.');
    if (t || ++errorCount > 3) { stopListening(); say(t || 'Puheentunnistus ei vastaa. Käytä nappeja.'); }
  };
  rec.onend = () => { if (r === rec && listening) restartTimer = setTimeout(listen, 250); };
  try { rec.start(); } catch { stopListening(); say('Puheentunnistus ei käynnistynyt. Käytä nappeja.'); }
}
function stopListening() { listening = false; clearTimeout(restartTimer); const r = rec; rec = null; try { r?.abort(); } catch {} wakeLock?.release?.().catch(() => {}); wakeLock = null; renderMic(); }
function renderMic() { $('mic').setAttribute('aria-pressed', listening); $('mic').textContent = listening ? 'Kuuntelen, lopeta napauttamalla' : 'Kirjaa puhumalla'; }
$('mic').onclick = () => {
  if (listening) { stopListening(); return say(''); }
  listening = true; errorCount = 0; renderMic(); say('Sano sarjan jälkeen, montako meni.'); listen();
  navigator.wakeLock?.request('screen').then(l => listening ? wakeLock = l : l.release()).catch(() => {});
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render(); // the day may have changed in the background
  else if (listening) { stopListening(); say('Kuuntelu pysähtyi, kun sivu meni taustalle.'); }
});
if (!SR) { $('sph').hidden = true; $('mic').disabled = true; $('mic').textContent = 'Puhe ei toimi tässä selaimessa'; }
async function checkOffline() {
  $('spi').hidden = true;
  if (!SR) return $('sps').textContent = 'Tässä selaimessa ei ole puheentunnistusta.';
  if (!SR.available) return $('sps').textContent = 'Selain ei kerro, toimiiko puhe ilman nettiä. Kokeile lentotilassa.';
  try {
    const s = await SR.available({ langs: ['fi-FI'], processLocally: true }); onDevice = s === 'available'; $('sph').hidden = onDevice;
    $('sps').textContent = { available: 'Suomen puhe toimii tällä laitteella ilman nettiä.', downloadable: 'Suomen kielipaketin voi ladata, jolloin puhe toimii ilman nettiä.', downloading: 'Suomen kielipaketti latautuu.' }[s] || 'Tämä selain ei tue suomea ilman nettiä. Puhe tarvitsee verkkoyhteyden.';
    $('spi').hidden = s !== 'downloadable';
  } catch { $('sps').textContent = 'Tarkistus ei onnistunut tässä selaimessa.'; }
}
$('spc').onclick = checkOffline;
$('spi').onclick = async () => { $('sps').textContent = 'Ladataan kielipakettia.'; try { await SR.install({ langs: ['fi-FI'], processLocally: true }); } catch {} checkOffline(); };
if (SR?.available) checkOffline();

// --- Events ---
const setSetting = (k, v) => { settings[k] = v; save(); render(); };
$('dm').onclick = () => setSetting('d', Math.max(1, settings.d - 1)); $('dp').onclick = () => setSetting('d', Math.min(20, settings.d + 1));
$('dr').oninput = e => setSetting('d', +e.target.value);
$('nm').onclick = () => setSetting('n', Math.max(1, settings.n - 1)); $('np').onclick = () => setSetting('n', Math.min(20, settings.n + 1));
$('gm').onclick = () => setSetting('goal', Math.max(50, settings.goal - 50)); $('gp').onclick = () => setSetting('goal', settings.goal + 50);
$('game').onclick = () => { const p = settings.game; setSetting('game', p ? null : Date.now().toString(36)); say(p ? 'Peli lopetettu. Sarjat jäivät tilastoihin.' : 'Porraspeli alkoi: viisi heittoa 10 metristä.'); };
$('demob').onclick = () => { demo = !demo; render(); };
const lastTap = {}; // an accidental double tap must not record or delete two series
document.addEventListener('click', e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
  if (d.p) { page = d.p; render(); scrollTo(0, 0); } else if (d.w) setSetting('w', +d.w); else if (d.h || d.del || b.id === 'undo') {
    const kind = d.h ? 'record' : 'remove';
    if (e.timeStamp - (lastTap[kind] ?? -1000) <= 400) return;
    lastTap[kind] = e.timeStamp;
    if (d.h) record(+d.h); else if (d.del) remove(d.del); else undo();
  }
  else if (d.r) { rangeDays = +d.r; render(); } else if (d.f) { windFilter = +d.f; render(); }
});
const exportJson = () => JSON.stringify({ rows: activeRows() }, null, 1);
$('copy').onclick = () => navigator.clipboard.writeText(exportJson()).then(() => $('bmsg').textContent = 'Tiedot kopioitu.').catch(() => $('bmsg').textContent = 'Kopiointi ei onnistunut.');
async function restoreBackup(readText, notBackup) {
  try { const o = JSON.parse(await readText()), k = restoreRows(o.rows ?? o.sarjat) /* the trial version's backups used "sarjat" */; save(); render(); $('bmsg').textContent = storageOk ? `Palautettu ${k} sarjaa.` : 'Sarjat luettiin, mutta tallennus ei onnistu tässä selaimessa.'; }
  catch { $('bmsg').textContent = notBackup; }
}
$('imp').onchange = async e => { await restoreBackup(() => e.target.files[0].text(), 'Tiedosto ei ole puttikirjan varmuuskopio.'); e.target.value = ''; };
$('paste').onclick = () => restoreBackup(() => navigator.clipboard.readText(), 'Leikepöydällä ei ole puttikirjan varmuuskopiota, tai selain ei saanut lukea sitä.');
const ro = new ResizeObserver(() => page === 'training' ? drawScene(settings.game ? gameDistance() : settings.d) : page === 'statistics' && render()); ro.observe(document.body);

addEventListener('storage', e => { if (e.key === STORAGE_KEY && e.newValue) { load(); render(); } });
load(); render();
if (corrupted) say('Aiemmat tiedot olivat lukukelvottomia. Ne jätettiin talteen selaimen muistiin, ja aloitat nyt tyhjästä.');
else if (!storageOk) say('');
{
  $('save').hidden = false;
  $('save').onclick = () => { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' })); l.download = 'puttikirja.json'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); };
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
