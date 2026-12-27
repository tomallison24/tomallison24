// aOS's Look picker, as a person uses it at iPhone size: aOS opens in Vintage; under the account
// (Appearance > Look) Linen applies at once, to aOS and every app (each app's design.<id>, Clock's set.design), and it is
// kept - a reload opens in Linen from the first paint; Vintage comes back the same way; Material the same as Linen.
// Before aOS is added to the Home Screen (iPhone, in Safari) its install steps start with the look:
// the pick sets the icon, the status bar and the address that are added, and the installed app
// (empty storage of its own) opens in the look the address or the cookie carries. A phone that had a look since
// retired (Sea glass, Pearl, Tron, Night Drive) opens in Linen, every app's choice moved with it.
// The accounts server is stood in for (the server rules are accounts-api-test.mjs).
//
// Needs Playwright with Chromium (npm i -g playwright):
//   node aOS/scripts/look-test.mjs [repo root]
import { createRequire } from 'module'; import { execSync } from 'child_process'; import http from 'http'; import fs from 'fs'; import path from 'path';
const require = createRequire(execSync('npm root -g').toString().trim() + '/'); const { chromium } = require('playwright');
const ROOT = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, r)); const BASE = 'http://localhost:' + server.address().port;
const b = await chromium.launch();
let failed = 0;
const report = (name, problems) => { if (problems.length) { failed++; console.log('not ok - ' + name + '\n  ' + problems.join('\n  ')); } else console.log('ok - ' + name); };

async function open(scheme = 'light', seed = {}, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme, reducedMotion: o.still ? 'reduce' : 'no-preference',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mobile/15E148 Safari/604.1' });
  const user = { id: 'u1', name: 'Sarah', role: 'member', apps: {} };
  await ctx.addInitScript(s => { try { localStorage.setItem('aos.sky', 'day'); if (!s.__fresh) localStorage.setItem('aos.seen', JSON.stringify({ aos: '999' })); localStorage.setItem('aos.signin.asked', '1'); localStorage.setItem('aos.session', JSON.stringify({ t: 'x' })); if (!s.__install) sessionStorage.setItem('aos.later.aos', '1');
    for (const k in s) if (!k.startsWith('__') && !sessionStorage.getItem('seeded.' + k)) { localStorage.setItem(k, s[k]); sessionStorage.setItem('seeded.' + k, '1'); } } catch {}
    if (s.__home) Object.defineProperty(navigator, 'standalone', { get: () => true }); }, seed);   // __home: opened from the Home Screen
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.origin !== BASE) return r.abort();
    if (!u.pathname.startsWith('/aOS/api/')) return r.continue();
    const route = u.pathname.slice('/aOS/api/'.length), J = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (route === 'state') return J({ storage: true, setup: true, user, plan: null });
    if (route === 'members') return J({ members: [user] });
    return J({});
  });
  if (o.cookie) await ctx.addCookies([{ name: 'aos_look', value: o.cookie, url: BASE + '/aOS/' }]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/aOS/' + (o.query || '')); await p.evaluate(() => aosTabs.show('today')); await p.waitForSelector('#stories .story');   // aOS2 opens on Home (in Safari, under its install steps)
  return { ctx, p, errs };
}
const css = (p, sel, prop) => p.locator(sel).first().evaluate((e, k) => getComputedStyle(e)[k], prop);
const tint = p => p.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content).join());
const WALNUT = 'rgb(74, 52, 38)';
const openLook = async p => { await p.click('#today [data-acct]'); await p.click('[aria-controls="fLook"]'); await p.waitForSelector('#looks .dopt'); };   // Account, its Appearance fold
const selected = p => p.locator('#looks .dopt[aria-selected="true"]').evaluateAll(es => es.map(e => e.dataset.look).join());

// 1. aOS opens in Vintage, and the Look picker offers all three, Vintage picked
{
  const { ctx, p, errs } = await open(); const pr = [...errs];
  if (await p.evaluate(() => document.documentElement.dataset.look) !== 'vintage') pr.push('not Vintage to begin with');
  if (await css(p, '.quick', 'backgroundColor') !== WALNUT) pr.push('the Home button along the bottom is not on walnut: ' + await css(p, '.quick', 'backgroundColor'));
  if (!/#F1DFBB/i.test(await tint(p))) pr.push('the status bar tint is not the day sky\'s cream and mustard (home/sky.js): ' + await tint(p));
  await openLook(p);
  const names = await p.locator('#looks .dopt b').allTextContents();
  if (names.join() !== 'Vintage,Linen,Material') pr.push('the picker offers ' + names.join());
  // the same names and words as every app's Settings > Design (home/design.js)
  const notes = await p.locator('#looks .dopt small').allTextContents();
  if (notes.join('|') !== 'Mid-century: cream and walnut, mustard, teal and orange|Warm and minimal: soft white, thin edges, sage by day and mint at night|Material 3 Expressive, as in Google Home: tonal cards, round buttons, Google Sans') pr.push('the picker describes them as ' + notes.join('|'));
  if (await selected(p) !== 'vintage') pr.push('Vintage is not the one picked: ' + await selected(p));
  report('aOS opens in Vintage; Appearance > Look offers Vintage, Linen and Material, in every app\'s words, Vintage picked', pr); await ctx.close();
}

// 2. Linen at once, kept over a reload, with no flash of Vintage; Vintage again
{
  const { ctx, p, errs } = await open(); const pr = [...errs];
  await openLook(p); await p.click('#looks [data-look="linen"]');
  if (await p.evaluate(() => document.documentElement.dataset.look) !== 'linen') pr.push('Linen did not apply');
  if (await selected(p) !== 'linen') pr.push('the picker does not show Linen picked');
  if (await css(p, '.quick', 'backgroundColor') === WALNUT) pr.push('the Home button along the bottom is still on walnut in Linen');
  if (!/#FAF8F3/i.test(await tint(p))) pr.push('the status bar tint is not Linen\'s warm white: ' + await tint(p));
  if (await p.evaluate(() => localStorage.getItem('aos.look')) !== 'linen') pr.push('the choice is not kept');
  // a reload: the look is in place before the page runs (look.js is in the head), and the family icon is the linen one
  await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { window.__look = document.documentElement.dataset.look + '/' + document.getElementById('vintage').media; }));
  await p.reload(); await p.evaluate(() => aosTabs.show('today')); await p.waitForSelector('#stories .story');
  const early = await p.evaluate(() => window.__look);
  if (!/^linen\/(all)?$/.test(early)) pr.push('on a reload the look at DOMContentLoaded was ' + early);
  if (await css(p, '.quick', 'backgroundColor') === WALNUT) pr.push('after a reload the Home button along the bottom is on walnut');
  const fam = () => p.evaluate(() => (document.querySelector('#famhero svg') || {}).outerHTML || ''), famLinen = await fam();
  await openLook(p); await p.click('#looks [data-look="vintage"]');
  if (await css(p, '.quick', 'backgroundColor') !== WALNUT) pr.push('Vintage did not come back');
  if (!famLinen || await fam() === famLinen) pr.push('the family icon is the same in Linen as in Vintage');
  if (await p.evaluate(() => localStorage.getItem('aos.look')) !== 'vintage') pr.push('Vintage is not kept');
  report('Linen applies at once and is kept over a reload with no flash; Vintage comes back', pr); await ctx.close();
}

// 3. Linen in dark mode, and a bad stored value falls back to Vintage
{
  const { ctx, p, errs } = await open('dark', { 'aos.look': 'linen' }); const pr = [...errs];
  if (await p.evaluate(() => document.documentElement.dataset.look) !== 'linen') pr.push('the stored Linen was not used');
  if (!/#1B1917/i.test(await tint(p))) pr.push('the dark status bar tint is not the Linen ground: ' + await tint(p));
  await ctx.close();
  const o = await open('dark', { 'aos.look': 'disco' });
  if (await o.p.evaluate(() => document.documentElement.dataset.look) !== 'vintage') pr.push('an unknown look did not fall back to Vintage');
  if (!/#4A391E/i.test(await tint(o.p))) pr.push('the dark Vintage tint is not the day sky\'s walnut and mustard (home/sky.js): ' + await tint(o.p));
  await o.ctx.close();
  report('Linen in dark mode; an unknown stored look falls back to Vintage', pr);
}

// 4. the install steps: Choose your look first; Linen changes the icon, the status bar and the address; then how to add it
{
  const { ctx, p, errs } = await open('light', { __install: '1' }); const pr = [...errs];
  await p.waitForSelector('#aos-welcome .c-panel.on .c-look', { timeout: 15000 });   // .on: the buttons are wired up (the cards are drawn a moment before)
  const h2 = async () => (await p.locator('#aos-welcome h2').first().innerText().catch(() => '')).trim();
  if (await h2() !== 'Choose your look') pr.push('the first step was ' + await h2());
  const names = await p.locator('#aos-welcome .c-look b').allTextContents();
  if (names.join() !== 'Vintage,Linen,Material') pr.push('the install step offers ' + names.join());
  const touch = () => p.evaluate(() => document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'));
  const bar = () => p.evaluate(() => document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content);
  if (await touch() !== 'icon-180.png?v=3' || await bar() !== 'default') pr.push('Vintage: icon ' + await touch() + ', status bar ' + await bar());
  await p.click('#aos-welcome .c-look[data-look="linen"]');
  if (await touch() !== 'icon-linen-180.png?v=2') pr.push('Linen: the Home Screen icon is ' + await touch());
  if (await bar() !== 'default') pr.push('Linen: the status bar style is ' + await bar());
  if (!/[?&]look=linen/.test(await p.evaluate(() => location.search))) pr.push('the address does not carry look=linen: ' + await p.evaluate(() => location.search));
  if (await p.evaluate(() => document.cookie) !== 'aos_look=linen') pr.push('the cookie is ' + await p.evaluate(() => document.cookie));
  await p.click('#aos-welcome .c-btns .w-btn');
  await p.waitForFunction(() => (document.querySelector('#aos-welcome h2') || {}).textContent !== 'Choose your look', null, { timeout: 5000 }).catch(() => {});
  if (await h2() !== 'Add aOS to your Home Screen') pr.push('then showed ' + await h2());
  if (!await p.locator('#aos-welcome .c-sd').count()) pr.push('no Safari steps after the look');
  report('install steps: Choose your look first; Linen sets the icon, status bar, address and cookie; then the Safari steps', pr); await ctx.close();
}

// 5. the Home Screen app starts with empty storage: the address, or the cookie, carries the look in; storage wins afterwards
{
  const pr = [];
  const a = await open('light', {}, { query: '?look=linen' }); pr.push(...a.errs);
  if (await a.p.evaluate(() => document.documentElement.dataset.look) !== 'linen') pr.push('?look=linen was not used on a first launch');
  if (await a.p.evaluate(() => localStorage.getItem('aos.look')) !== 'linen') pr.push('the first launch did not keep it');
  await a.ctx.close();
  const c = await open('light', {}, { cookie: 'linen' }); pr.push(...c.errs);
  if (await c.p.evaluate(() => document.documentElement.dataset.look) !== 'linen') pr.push('the cookie was not used on a first launch');
  await c.ctx.close();
  const s = await open('light', { 'aos.look': 'vintage' }, { query: '?look=linen', cookie: 'linen' }); pr.push(...s.errs);
  if (await s.p.evaluate(() => document.documentElement.dataset.look) !== 'vintage') pr.push('the address or cookie overrode a look already chosen here');
  await s.ctx.close();
  const j = await open('light', {}, { query: '?look=disco' });
  if (await j.p.evaluate(() => document.documentElement.dataset.look) !== 'vintage') pr.push('an unknown ?look= did not fall back to Vintage');
  await j.ctx.close();
  report('the installed app takes the look from the address or the cookie on its first launch; a look already chosen wins', pr);
}

// 6. Linen and Material: aOS's look and every app's, at once; their own block, ground, icon and fonts, and the helper is
// aOS's a and spark; a look since retired opens in Linen, every app's choice moved over
{
  const { ctx, p, errs } = await open(); const pr = [...errs];
  const state = () => p.evaluate(() => ({ look: document.documentElement.dataset.look, media: ['vintage', 'linen', 'material'].map(id => document.getElementById(id).media || 'all').join(),
    designs: ['mail', 'weather', 'notes', 'house'].map(id => localStorage.getItem('design.' + id)).join(), clock: ((JSON.parse(localStorage.getItem('allison-clock-v1')) || {}).set || {}).design,
    icon: (document.querySelector('link[rel="apple-touch-icon"]') || {}).href || '', tint: [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content).join() }));
  const LOOKS = {
    linen: { media: 'all,all,not all', ground: ['#FAF8F3', '#1B1917'], fonts: ['500 16px "Figtree"', '400 34px "Newsreader"'], primary: '#3F6244', a: 'rgb(143, 175, 136)' },
    material: { media: 'all,not all,all', ground: ['#F0F4F9', '#131314'], fonts: ['500 16px "Google Sans Flex"'], primary: '#0B57D0', a: 'rgb(123, 170, 247)' },
  };
  await openLook(p);
  for (const [look, W] of Object.entries(LOOKS)) {
    if (!await p.locator('#looks .dopt').first().isVisible()) await openLook(p);
    await p.click(`#looks [data-look="${look}"]`); await p.waitForTimeout(200);
    const st = await state(), bad = m => pr.push(look + ': ' + m);
    if (st.look !== look) bad('did not apply: ' + st.look);
    if (st.media !== W.media) bad('should keep Vintage on and only its own block besides: ' + st.media);
    if (st.designs !== [look, look, look, look].join() || st.clock !== look) bad('not every app took it: ' + st.designs + ' / clock ' + st.clock);
    if (!st.icon.includes(`icon-${look}-180.png`)) bad('the Home Screen icon is ' + st.icon);
    if (!st.tint.split(',').every(c => W.ground.includes(c.toUpperCase()))) bad('the bar colours are not its ground: ' + st.tint);
    if (await selected(p) !== look) bad('the picker does not show it picked');
    if (await p.evaluate(() => document.documentElement.hasAttribute('data-sky'))) bad('the Vintage sky is still drawn');
    if (!await p.evaluate(async fs => { await Promise.all(fs.map(f => document.fonts.load(f, 'Home'))); return fs.every(f => [...document.fonts].some(x => f.includes(x.family.replace(/"/g, '')) && x.status === 'loaded')); }, W.fonts)) bad('its fonts did not load from ../home/fonts');
    if (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--md-primary').trim().toUpperCase()) !== W.primary) bad('its tokens (--md-primary) are not set');
    const src = await p.locator('#stories .story img').first().getAttribute('src');
    if (!src.includes(`icon-${look}-512.png`)) bad('an app in Today has the icon ' + src);
    // the helper: aOS's lowercase a (a ring and a stem, one colour) and a spark clear of it (another colour), called aOS
    await p.evaluate(() => aosTabs.show('home'));
    await p.waitForSelector('#ipsySlot .ipsy-char[data-who="mono"]', { state: 'attached', timeout: 3000 }).catch(() => bad('the helper is not the a and spark'));
    const mono = await p.evaluate(() => { const c = document.querySelector('#ipsySlot .ipsy-char[data-who="mono"]'); if (!c) return null; const cs = e => getComputedStyle(c.querySelector(e));
      const sp = c.querySelector('.h-mspark').getBBox(), st = c.querySelector('.h-mstem').getBBox(), rg = c.querySelector('.h-mring').getBBox();
      return { parts: ['.h-mring', '.h-mstem', '.h-mspark'].filter(q => c.querySelector(q)).length, face: c.querySelectorAll('.h-eyes, .h-smile, .h-arm').length,
        a: cs('.h-mring').stroke, stem: cs('.h-mstem').stroke, spark: cs('.h-mspark').fill, clear: (() => {   // the spark's outline, its nearest to the a's ink (ring and stem, each half its stroke out)
          const el = c.querySelector('.h-mspark'), L = el.getTotalLength(), w = parseFloat(cs('.h-mring').strokeWidth) / 2, r = +c.querySelector('.h-mring').getAttribute('r');
          const rx = rg.x + rg.width / 2, ry = rg.y + rg.height / 2, sx = st.x, s0 = st.y, s1 = st.y + st.height; let d = 1e9;
          for (let i = 0; i <= 200; i++) { const q = el.getPointAtLength(L * i / 200); d = Math.min(d, Math.abs(Math.hypot(q.x - rx, q.y - ry) - r) - w, Math.hypot(q.x - sx, q.y - Math.max(s0, Math.min(s1, q.y))) - w); }
          return d > 12; })() }; });
    if (!mono || mono.parts !== 3 || mono.face) bad('the helper is not a ring and stem (the a) and a spark, with no face or arms: ' + JSON.stringify(mono));
    else if (mono.a !== W.a || mono.a !== mono.stem || mono.a === mono.spark || !mono.clear) bad('the a should be one colour, the spark another, clear of it: ' + JSON.stringify(mono));
    const ph = await p.evaluate(() => document.getElementById('hq').placeholder);
    if (!/ask aOS$/.test(ph)) bad('the helper is not called aOS: ' + ph);
    // light and dark: the app tiles on Home follow
    for (const [theme, end] of [['dark', '-dark-180.png'], ['light', look + '-180.png']]) {
      await p.evaluate(t => AllisonOS.welcome.theme.set(t), theme); await p.waitForTimeout(250);
      const srcs = await p.evaluate(() => [...document.querySelectorAll('#hmain img[src*="/icon-"]')].map(i => i.getAttribute('src')));
      if (!srcs.length || !srcs.every(s => s.endsWith(end))) bad(`in ${theme}, Home's tiles are ${[...new Set(srcs)].slice(0, 3).join()}`);
    }
    await p.reload(); await p.evaluate(() => aosTabs.show('today')); await p.waitForSelector('#stories .story');
    if (await p.evaluate(() => document.documentElement.dataset.look) !== look) bad('not kept over a reload');
  }
  for (const old of ['glass', 'layers', 'grid', 'neon']) {
    await p.evaluate(o => { localStorage.setItem('aos.look', o); localStorage.setItem('design.mail', o); localStorage.setItem('allison-clock-v1', JSON.stringify({ set: { design: o } })); }, old);
    await p.reload(); await p.waitForTimeout(300);
    const was = await p.evaluate(() => [document.documentElement.dataset.look, localStorage.getItem('aos.look'), localStorage.getItem('design.mail'), JSON.parse(localStorage.getItem('allison-clock-v1')).set.design].join());
    if (was !== 'linen,linen,linen,linen') pr.push(`a phone that had ${old} did not move to Linen: ${was}`);
  }
  pr.push(...errs); report('Linen and Material: picked in Appearance, aOS and every app take it, with its own block, tint, icons (light and dark), fonts and helper; a retired look opens in Linen', pr); await ctx.close();
}

// 7. under an iPhone's solid status bar, an app's shapes fade in from its ground in Vintage (../home/sky.js),
// the fade a solid square band (not one of the shapes: no shape's opacity or roundness), and the tint is that ground
for (const scheme of ['light', 'dark']) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: scheme });
  const pr = [];
  for (const look of ['vintage', 'linen', 'material']) {
    await ctx.addInitScript(l => { localStorage.setItem('aos.bar', 'solid'); localStorage.setItem('aos.seen', JSON.stringify({ calendar: '999' })); localStorage.setItem('design.calendar', l); }, look);
    const p = await ctx.newPage(); p.on('pageerror', e => pr.push(look + ': ' + e.message));
    await p.route('**/api/**', r => r.fulfill({ status: 401, body: '{}' }));
    await p.goto(BASE + '/calendar/'); await p.waitForTimeout(900);
    const c = await p.evaluate(() => { const e = document.querySelector('.ambient .aos-sky-cap'); if (!e) return null; const cs = getComputedStyle(e), r = e.getBoundingClientRect();
      return { display: cs.display, opacity: cs.opacity, radius: cs.borderRadius, top: Math.round(r.top), covers: r.left <= 0 && r.right >= innerWidth, first: (/^linear-gradient\((rgba?\([^)]*\))/.exec(cs.backgroundImage) || [])[1],
        ground: (b => /,\s*0\)$|transparent/.test(b) ? getComputedStyle(document.documentElement).backgroundColor : b)(getComputedStyle(document.body).backgroundColor), tint: [...document.querySelectorAll('meta[name="theme-color"]')].find(m => !m.media || matchMedia(m.media).matches).content }; });
    const hex = s => '#' + (s.match(/\d+/g) || []).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
    if (look !== 'vintage') {   // no shapes behind the title, so no fade: the bar is the page's own colour
      if (c && c.display !== 'none') pr.push(look + ': a fade under the status bar, with no shapes to fade');
      const t = await p.evaluate(() => [[...document.querySelectorAll('meta[name="theme-color"]')].find(m => !m.media || matchMedia(m.media).matches).content, getComputedStyle(document.documentElement).backgroundColor]);
      if (t[0].toUpperCase() !== hex(t[1])) pr.push(`${look}: the status bar tint ${t[0]} is not the page's colour ${hex(t[1])}`);
    } else if (!c || c.display !== 'block') pr.push(look + ': no fade under the status bar');
    else {
      if (c.opacity !== '1' || c.radius !== '0px') pr.push(`${look}: the fade is styled as a shape (opacity ${c.opacity}, corners ${c.radius})`);
      if (c.top !== 0 || !c.covers) pr.push(`${look}: the fade does not cover the top of the page (top ${c.top})`);
      if (c.first !== c.ground) pr.push(`${look}: the fade starts at ${c.first}, not the page's ground ${c.ground}`);
    }
    await p.close();
  }
  report(`under a solid status bar (${scheme}), Vintage's shapes fade in from the page's ground, and Linen's and Material's bar is the page's own colour`, pr); await ctx.close();
}

// 8. aOS's bar is the colour of the page, whichever mode's meta iOS goes by: Appearance set to Dark on a phone in
// light mode, at night, in Vintage and then Linen; then Light again. Under a solid bar (an iPhone's), iOS 26
// goes by #barcap: over 10px tall, so iOS takes its colour as it is, and taken off and put back on each change
// of colour, so iOS reads it again (without both, the bar kept its first colour: another look's)
{
  const { ctx, p, errs } = await open('light', { 'aos.sky': 'night', 'aos.bar': 'solid', 'home.settings': JSON.stringify({ theme: 'dark' }) }); const pr = [...errs];
  await p.evaluate(() => { window.capOff = 0; new MutationObserver(ms => { for (const m of ms) if (/display:\s*none/.test(m.oldValue || '')) capOff++; }).observe(document.getElementById('barcap'), { attributes: true, attributeOldValue: true, attributeFilter: ['style'] }); });
  const bar = async () => { await p.waitForTimeout(300); return p.evaluate(() => { const hex = c => '#' + c.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('').toUpperCase(), cap = document.getElementById('barcap');
    const off = capOff; capOff = 0;
    return { ground: hex((b => /,\s*0\)$|transparent/.test(b) ? getComputedStyle(document.documentElement).backgroundColor : b)(getComputedStyle(document.body).backgroundColor)), metas: [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content.toUpperCase()),
      cap: hex(getComputedStyle(cap).backgroundColor), capH: cap.getBoundingClientRect().height, capTop: cap.getBoundingClientRect().top, off }; }); };
  const check = async (what, changed = true) => { const s = await bar();
    if (s.metas.some(m => m !== s.ground)) pr.push(`${what}: the bar's metas ${s.metas.join(', ')} are not the page's ${s.ground}`);
    if (s.cap !== s.ground) pr.push(`${what}: #barcap is ${s.cap}, not the page's ${s.ground}`);
    if (s.capTop !== 0 || s.capH <= 10) pr.push(`${what}: #barcap is ${s.capH}px tall at ${s.capTop}px: iOS samples a strip 10px or less once and keeps that colour`);
    if (changed && !s.off) pr.push(`${what}: #barcap changed colour but was not taken off and put back, so iOS keeps the old colour`); };
  await check('Vintage, Dark on a light phone', false);
  await openLook(p); await p.click('#looks [data-look="linen"]');
  await check('Linen, Dark on a light phone');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('home.settings')); s.theme = 'light'; localStorage.setItem('home.settings', JSON.stringify(s)); document.documentElement.setAttribute('data-theme', 'light'); dispatchEvent(new CustomEvent('aos:theme', { detail: 'light' })); });
  await check('Linen, Light');
  report('aOS\'s bar takes the colour the page shows, with Appearance set to Light or Dark, in Vintage and Linen, and iOS reads it again on each change', pr); await ctx.close();
}

// 8. erased (a lost phone, home/welcome.js eraseHere): the aos_look cookie goes with the storage, so the next install starts clean
{
  const { ctx, p, errs } = await open('light', {}, { cookie: 'linen' }); const pr = [...errs];
  if (await p.evaluate(() => document.cookie) !== 'aos_look=linen') pr.push('the cookie was not there to begin with: ' + await p.evaluate(() => document.cookie));
  await p.evaluate(() => { AllisonOS.erase(); }).catch(() => {}); await p.waitForLoadState('load').catch(() => {}); await p.waitForTimeout(1500);
  if (await p.evaluate(() => document.cookie) !== '') pr.push('after the erase the cookie is still there: ' + await p.evaluate(() => document.cookie));
  if (await p.evaluate(() => localStorage.getItem('aos.look')) !== null) pr.push('aos.look is still stored');
  report('erased from a lost phone: the aos_look cookie goes with the storage', pr); await ctx.close();
}


// the a and spark, picked in Account: your helper in every look and in an app; another
// one picked, each look has its own again
{
  const { ctx, p, errs } = await open('light', { 'aos.look': 'vintage' }); const pr = [...errs];   // (no helper seeded: a seed goes in again with each new page)
  const who = () => p.evaluate(() => document.querySelector('#ipsySlot .ipsy-char').dataset.who);
  const as = async (look, want, when) => { await p.evaluate(l => aosLook.set(l), look);
    await p.waitForFunction(w => document.querySelector('#ipsySlot .ipsy-char').dataset.who === w, want, { timeout: 3000 }).catch(async () => pr.push(when + ', in ' + look + ' the helper is ' + await who() + ', not ' + want)); };
  await p.click('#today [data-acct]'); await p.click('[aria-controls="fHelper"]'); await p.click('#helperPick .ipsy-whobtn[data-who="mono"]');
  if (!/^The a and spark/.test(await p.textContent('#helperSub'))) pr.push('Account does not say what was picked: ' + await p.textContent('#helperSub'));
  for (const l of ['vintage', 'linen', 'material']) {
    await as(l, 'mono', 'the a and spark picked');
  }
  await p.evaluate(() => aosLook.set('vintage', { apps: ['notes'] }));
  const p2 = await ctx.newPage(); await p2.route('**/api/**', r => r.fulfill({ status: 401, body: '{}' })); await p2.goto(BASE + '/notes/');
  await p2.waitForSelector('.ipsy-btn .ipsy-char[data-who="mono"]', { state: 'attached', timeout: 5000 }).catch(() => pr.push('in Notes, in Vintage, the helper is not the a and spark'));
  await p2.close();
  await p.click('#helperPick .ipsy-whobtn[data-who="fox"]');
  for (const [l, w] of [['vintage', 'fox'], ['linen', 'mono'], ['material', 'mono']]) await as(l, w, 'the fox picked');
  pr.push(...errs.filter(e => !pr.includes(e))); report('the a and spark, picked, is the helper in every look; with another, Linen and Material keep it', pr); await ctx.close();
}

// 11. Vintage's intro, Sunrise (aOS/vintage-intro.js): aOS opens with the sky coming up and "aOS" with a greeting by the
// clock (morning, afternoon from noon, evening after sunset), then the sun goes up into the disc at the top of aOS; once a
// launch; Sound, Silent or Off and Play in Account (in Vintage only); and none for a browser test that didn't ask for it
{
  const pr = [];
  const launch = async (seed, o = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: o.scheme || 'light', reducedMotion: o.still ? 'reduce' : 'no-preference' });
    await c.addInitScript(s => { try { localStorage.setItem('aos.seen', JSON.stringify({ aos: '999' })); localStorage.setItem('aos.signin.asked', '1'); localStorage.setItem('aos.session', JSON.stringify({ t: 'x' })); sessionStorage.setItem('aos.later.aos', '1');
      for (const k in s) if (!localStorage.getItem('seeded.' + k)) { localStorage.setItem(k, s[k]); localStorage.setItem('seeded.' + k, '1'); } } catch {}   // once a context: a new tab keeps what was picked
      window.__vi = {}; new MutationObserver(() => { const e = document.getElementById('vintageIntro'); if (!e) return; const v = window.__vi; v.shown = true;
        v.name = (e.querySelector('.vi-name') || {}).textContent; v.hi = (e.querySelector('.vi-hi') || {}).textContent; if (e.classList.contains('home')) v.home = getComputedStyle(e.querySelector('.vi-sun')).transform; if (e.classList.contains('lost')) v.lost = true; })
        .observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); }, seed);
    await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.origin !== BASE) return r.abort(); return u.pathname.startsWith('/aOS/api/') ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"storage":true,"setup":true,"user":{"id":"u1","name":"Sarah","role":"member","apps":{}}}' }) : r.continue(); });
    const p = await c.newPage(); p.on('pageerror', e => pr.push('script error: ' + e.message)); await p.goto(BASE + '/aOS/');
    return { c, p };
  };
  // a browser test that didn't pick it: no intro (Vintage is the look aOS opens in, so it would cover every other test)
  { const { c, p } = await launch({ 'aos.sky': 'day' }); await p.waitForTimeout(400);
    if ((await p.evaluate(() => window.__vi)).shown) pr.push('the intro played for a browser test that did not ask for it'); await c.close(); }
  // Sound picked, by day: the intro, its greeting, and the sun going up into aOS's disc as it ends
  const { c, p } = await launch({ 'aos.sky': 'day', 'aos.vintage.intro': 'sound' });
  await p.waitForTimeout(200);
  let v = await p.evaluate(() => ({ ...window.__vi, want: aosVintageIntro.greeting() }));
  if (!v.shown || v.name !== 'aOS' || v.hi !== v.want) pr.push('aOS did not open with the Sunrise intro: ' + JSON.stringify(v));
  await p.waitForFunction(() => !document.getElementById('vintageIntro'), null, { timeout: 6000 }).catch(() => pr.push('the intro did not end by itself'));
  v = await p.evaluate(() => window.__vi);
  if (!v.home || v.home === 'none' || v.lost) pr.push('the sun did not go up into aOS\'s disc: ' + JSON.stringify(v));
  // the greeting, by the clock and the sky
  const g = await p.evaluate(() => { const r = document.documentElement, at = h => aosVintageIntro.greeting(new Date(2026, 9, 27, h, 30)), out = { day: [at(7), at(12), at(18)] };
    r.setAttribute('data-sky', 'night'); out.night = [at(5), at(12), at(21)]; r.setAttribute('data-sky', 'day'); return out; });
  if (g.day.join() !== 'Good morning,Good afternoon,Good afternoon' || g.night.join() !== 'Good morning,Good evening,Good evening') pr.push('the greeting: ' + JSON.stringify(g));
  // once a launch
  await p.reload(); await p.waitForTimeout(300);
  if ((await p.evaluate(() => window.__vi)).shown) pr.push('the intro played again on a reload');
  // Account, in Vintage: Sound picked, Play plays it (with its sound), Skip ends it, Off stops it on the next launch
  await p.evaluate(() => aosTabs.show('today')); await p.waitForSelector('#stories .story');
  await openLook(p);
  if (!(await p.isVisible('#vintageIntroPick [data-value="sound"][aria-checked="true"]'))) pr.push('Account has no Sunrise intro setting, Sound picked');
  await p.click('[data-viplay]');
  await p.waitForSelector('#vintageIntro[data-sound="playing"]', { timeout: 3000 }).catch(() => pr.push('played from Account, the intro\'s sound did not play'));
  await p.click('#vintageIntro:not(.out) .vi-skip', { timeout: 3000 }).catch(() => pr.push('no Skip on the intro'));
  await p.waitForFunction(() => !document.getElementById('vintageIntro'), null, { timeout: 2000 }).catch(() => pr.push('Skip did not end the intro'));
  await p.click('#vintageIntroPick [data-value="off"]');
  if (await p.evaluate(() => localStorage.getItem('aos.vintage.intro')) !== 'off') pr.push('Off was not kept');
  const p2 = await c.newPage(); await p2.goto(BASE + '/aOS/'); await p2.waitForTimeout(400);
  if (await p2.evaluate(() => !!document.getElementById('vintageIntro'))) pr.push('the intro played with Off picked');
  await c.close();
  // at night, in Dark: the moon (the sky's disc colour) and stars, no rays
  { const { c, p } = await launch({ 'aos.sky': 'night', 'aos.vintage.intro': 'silent' }, { scheme: 'dark' }); await p.waitForTimeout(1500);
    const n = await p.evaluate(() => { const e = document.getElementById('vintageIntro'); if (!e) return null; const cs = s => getComputedStyle(e.querySelector(s));
      return { moon: cs('.vi-sun').backgroundColor, rays: cs('.vi-rays').display, stars: cs('.vi-stars').display, sound: e.dataset.sound || '' }; });
    if (!n || n.moon !== 'rgb(233, 221, 196)' || n.rays !== 'none' || n.stars !== 'block') pr.push('the night intro in Dark: ' + JSON.stringify(n));
    if (n && n.sound) pr.push('Silent played its sound');
    await c.close(); }
  // Linen: not this intro
  { const { c, p } = await launch({ 'aos.look': 'linen', 'aos.vintage.intro': 'sound' }); await p.waitForTimeout(400);
    if ((await p.evaluate(() => window.__vi)).shown) pr.push('the Sunrise intro played in Linen'); await c.close(); }
  // Reduce Motion: a short fade, and still gone in time
  { const { c, p } = await launch({ 'aos.sky': 'day', 'aos.vintage.intro': 'silent' }, { still: true }); await p.waitForTimeout(200);
    if (!(await p.evaluate(() => window.__vi)).shown) pr.push('no intro with Reduce Motion');
    await p.waitForFunction(() => !document.getElementById('vintageIntro'), null, { timeout: 4000 }).catch(() => pr.push('with Reduce Motion, the intro did not end within 4 seconds'));
    await c.close(); }
  report('Vintage\'s Sunrise intro: the sky, "aOS" and a greeting by the clock, the sun into aOS\'s disc; once a launch, Account\'s Sound, Silent, Off and Play', pr);
}

await b.close(); server.close();
console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
