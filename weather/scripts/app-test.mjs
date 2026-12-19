// Drives the Weather app in headless Chromium at iPhone size, light and dark, against made-up weather
// (scripts/fake-weather.mjs stands in for the National Weather Service, Open-Meteo, BigDataCloud and the map
// tiles, so no network is used): it opens to where you are, the hourly, feels like, humidity, wind and radar
// views, the hour and day sheets, Settings (Design, then the search, add a city, units, the places pill, and the Trip place from your Travel layer, signed in), the alerts, the
// radar's forecast frames through Weather's own helper (../weather/api/hrrr), and that nothing trips the
// page's Content Security Policy; that its storage is wx.*.
// Pearl is checked too: Horizon, with no cards - the weather in lines of light, the next hours one line of light with
// the rain and its chance under it, the week as lines, none of Vintage's shapes (app.js plHero, plHours, plDays).
// Both designs (../home/design.js): Vintage, the default, drawn in the Retro look: Futura, flat cream
// (walnut) cards, a mustard thumb, an orange main button, a flat disc and atomic shapes for the sky instead
// of a gradient, with text that reads on every colour it lands on; and Standard (Sea glass): the gradient
// skies and glowing icons, no Vintage styles. Settings > Design (its first section)
// switches between them at once, redraws what is open and keeps the choice; and the old Weather Vintage
// address (served from weather/, as the deploy does) moves that app's data on the phone over to Weather's
// names, once. Seeds localStorage['aos.seen'] so the walkthrough stays away, and aos.sky (as every Vintage
// test does; Weather draws its own sky, so it is not read here).
// The places pill at the bottom (app.js drawPill), Sports' floating menu: it names the place on screen and opens upwards
// to every place in the swipe's order and Add a city (Your places with the search ready); pick or swipe to switch and the
// pill follows; it never covers the radar's controls or the last line, stays inside the screen with a long name or
// twelve cities, and goes while a sheet is open.
// Screenshots go to the folder given as the second argument (default: none).
//
// Needs Playwright with Chromium (npm i -g playwright):
//   node weather/scripts/app-test.mjs [repo root] [screenshot dir]
// It works at any time of day, on any day: TEST_NOW=<an ISO time> pretends it is another moment.
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
import { installWeather, PLACE } from './fake-weather.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname);
const SHOTS = process.argv[3] || '';
// TEST_NOW=2026-10-31T03:30:00Z sets the page's clock (and the made-up forecast's) to another moment, to see it by night or on another day
const NOW = process.env.TEST_NOW ? Date.parse(process.env.TEST_NOW) : 0;

// ---- a static server for the repo ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  p = p.replace(/^\/weathervintage\//, '/weather/');   // the old Weather Vintage address: the deploy copies weather/ there (news.yml)
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = 'http://localhost:' + server.address().port;

const browser = await chromium.launch();
let failed = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok -', name); } catch (e) { failed++; console.log('FAIL -', name, '\n  ', e.message.split('\n').slice(0, 6).join('\n   ')); } };
const text = (page, sel) => page.$eval(sel, e => e.textContent.replace(/\s+/g, ' ').trim());
const texts = (page, sel) => page.$$eval(sel, els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));

// ---- colours: Chromium gives rgb(...) or color(srgb ...) (for a colour mixed in CSS), both read here ----
const parse = c => {
  let m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(c);
  if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
  m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?/.exec(c);
  if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] == null ? 1 : +m[4]];
  throw new Error('cannot read the colour ' + c);
};
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const x = lum(parse(a)), y = lum(parse(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rgb = (r, g, b) => `rgb(${r}, ${g}, ${b})`;

const DISC = scheme => ({ sun: rgb(227, 167, 47), night: scheme === 'light' ? rgb(251, 245, 233) : rgb(233, 221, 196), cloud: rgb(143, 207, 199), rain: rgb(111, 189, 180), storm: rgb(232, 128, 90), snow: rgb(168, 211, 202), fog: rgb(185, 196, 106), wind: rgb(163, 176, 74), alert: rgb(238, 138, 104) });
const SKY_GROUPS = ['sun', 'night', 'cloud', 'rain', 'storm', 'snow', 'fog', 'wind', 'alert'];
// design: 'glass' or 'vintage' is put in design.weather before every load (null: whatever is kept, else Vintage);
// seed: localStorage to start with, once (then aos.seen is the seed's own).
const newPage = async (scheme, { weather = {}, geo = true, seed, route, design = null, touch = false } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme, serviceWorkers: 'block', hasTouch: touch,
    geolocation: geo ? { latitude: PLACE.lat, longitude: PLACE.lon } : undefined, permissions: geo ? ['geolocation'] : [] });
  await ctx.addInitScript(([seed, design]) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      if (seed) for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
      else localStorage.setItem('aos.seen', JSON.stringify({ weather: '999' }));   // no aOS walkthrough over the page
      localStorage.setItem('aos.sky', 'day');
    }
    if (design) localStorage.setItem('design.weather', design);
  }, [seed || null, design]);
  const calls = await installWeather(ctx, Object.assign({ now: NOW }, weather));
  if (route) await route(ctx);
  const page = await ctx.newPage();
  if (NOW) { await page.clock.install({ time: new Date(NOW) }); await page.clock.resume(); }   // TEST_NOW: see the top
  const problems = [], requests = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|404/.test(m.text())) problems.push(m.text()); });   // welcome.js asks ../aOS/api/state, which this static server doesn't have
  page.on('pageerror', e => problems.push(String(e)));
  page.on('request', r => requests.push({ url: r.url(), headers: r.headers() }));
  return { ctx, page, problems, requests, calls };
};
const ready = page => page.waitForSelector('#hxTray .hx-col', { timeout: 10000 });
// the places pill: the places in its menu (as VoiceOver reads them, less the temperature), and the one it names
// (opened from the page, not by a tap, so it can be read under a sheet or an update screen, as the pill's own state)
const openMenu = async page => {
  await page.$eval('#placeBtn', e => { if (document.getElementById('placeMenu').hidden) e.click(); });
  await page.waitForSelector('#placeMenu:not([hidden])');
};
const closeMenu = page => page.$eval('#placeBtn', e => { if (!document.getElementById('placeMenu').hidden) e.click(); });
const menuNames = page => page.$$eval('#placeMenu [data-place]', els => els.map(e => e.getAttribute('aria-label').replace(/, -?\d+°$/, '')));
const tabs = async page => { await openMenu(page); const l = await menuNames(page); await closeMenu(page); return l; };
const waitPlaces = async (page, n) => { await openMenu(page); await page.waitForFunction(n => document.querySelectorAll('#placeMenu [data-place]').length === n, n, { timeout: 8000 }); await closeMenu(page); };
const picked = page => page.$eval('#placeBtn', e => e.getAttribute('aria-label').replace(/^Places: /, ''));
const pick = async (page, id) => { await openMenu(page); await page.click(`#placeMenu [data-place="${id}"]`); };

for (const scheme of ['light', 'dark']) {
  const { ctx, page, problems, requests, calls } = await newPage(scheme);
  await page.goto(BASE + '/weather/');
  await ready(page);
  const q = (sel, props, pseudo) => page.$eval(sel, (e, [props, pseudo]) => { const c = getComputedStyle(e, pseudo || null); return props.map(p => c[p]); }, [props, pseudo]);

  await step(scheme + ': opens to where you are, with the hourly row and the 7 days', async () => {
    assert.equal(await text(page, '#hero .w3-place'), 'Raleigh');
    assert.match(await text(page, '#hero .w3-temp'), /^-?\d+°$/);
    assert.equal(await text(page, '#hours .hx-title'), 'Hourly');
    assert.ok((await texts(page, '#hero .w3-chip')).length >= 2, 'humidity, wind and the rain chip');
    assert.ok((await page.$$('#hxTray .hx-col')).length >= 24, 'a day of hours');
    const days = await page.$$('#days .dc'); assert.ok(days.length >= 6 && days.length <= 7, 'the week: ' + days.length);
    assert.equal(await text(page, '#days .w3-dhead'), '7-day forecast');
    assert.match(await text(page, '#foot'), /NWS/);
    assert.equal(calls.points > 0 && calls.forecast > 0 && calls.hourly > 0, true, 'the NWS forecast was asked for');
    assert.equal(await text(page, '#pbName'), 'Current location', 'the pill says Current location, not the town');
    assert.equal(await page.getAttribute('#placeBtn', 'aria-haspopup'), 'menu');
    assert.ok(await page.$('#pbIcon svg') && await page.$('#placeBtn .vb-chev svg'), 'its icon and the chevron, as Sports\' pill');
    await openMenu(page);
    assert.equal(await page.getAttribute('#placeBtn', 'aria-expanded'), 'true');
    assert.deepEqual(await menuNames(page), ['Current location, Raleigh'], 'one place: the menu has where you are');
    assert.equal(await page.getAttribute('#placeMenu [data-place="here"]', 'aria-checked'), 'true');
    assert.match(await text(page, '#placeMenu [data-place="here"] .sub'), /^-?\d+°$/, 'with its temperature');
    assert.equal(await page.getAttribute('#placeMenu [data-place-add]', 'aria-label'), 'Add a city');
    const menu = await page.$eval('#placeMenu', e => e.getBoundingClientRect().toJSON()), pill = await page.$eval('#vbar', e => e.getBoundingClientRect().toJSON());
    assert.ok(menu.bottom <= pill.top && menu.top >= 0 && menu.left >= 0 && menu.right <= 390, 'the menu opens upwards, inside the screen: ' + JSON.stringify(menu));
    await page.evaluate(() => document.body.click());   // a tap anywhere else closes it
    assert.equal(await page.$eval('#placeMenu', e => e.hidden), true, 'closed by a tap elsewhere');
  });

  await step(scheme + ': drawn in the Retro look: Futura, flat cream or walnut, mustard, orange, a flat sky', async () => {
    const cream = scheme === 'light' ? rgb(251, 245, 233) : rgb(50, 42, 37);
    assert.match((await q('body', ['fontFamily']))[0], /Futura/);
    const group = await page.evaluate(() => document.documentElement.dataset.c);
    assert.ok(SKY_GROUPS.includes(group), 'the sky has a colour group: ' + group);
    assert.equal((await q('body', ['backgroundColor']))[0], 'rgba(0, 0, 0, 0)', 'the ground is <html>\'s, so it fills the bounce too');
    assert.notEqual((await q('html', ['backgroundColor']))[0], 'rgba(0, 0, 0, 0)');
    for (const sel of ['#hours', '#days']) {
      const [bg, shadow, backdrop, radius] = await q(sel, ['backgroundColor', 'boxShadow', 'backdropFilter', 'borderRadius']);
      assert.equal(bg, cream, sel); assert.equal(shadow, 'none'); assert.ok(backdrop === 'none' || backdrop === '', backdrop); assert.equal(radius, '20px');
    }
    assert.equal((await q('#hero .w3-chip', ['backgroundColor', 'borderRadius']))[0], cream, 'flat chips');
    assert.equal((await q('#vsw .slthumb', ['backgroundColor']))[0], rgb(227, 167, 47), 'a mustard thumb');
    // the sky: a flat disc in the weather's colour (never a gradient), with a teal dot and an orange pill
    const [bgc, bgi, radius, w] = await q('.w3-sky', ['backgroundColor', 'backgroundImage', 'borderRadius', 'width']);
    assert.equal(bgi, 'none'); assert.equal(radius, '50%'); assert.equal(w, '236px');
    assert.equal(bgc, DISC(scheme)[group], 'the disc for ' + group);
    assert.equal((await q('#sky', ['backgroundColor'], '::before'))[0], rgb(216, 87, 42), 'a burnt-orange pill');
    assert.equal((await q('#sky', ['backgroundColor'], '::after'))[0], scheme === 'light' ? rgb(31, 111, 107) : rgb(79, 179, 171), 'a teal dot');
    assert.equal((await q('#hero .w3-temp', ['fontWeight']))[0], '500');
    const [content, image] = await q('#hero .w3-temp', ['content', 'backgroundImage'], '::before');
    assert.ok(content !== 'none' && /svg/.test(image), 'the three little bars under the place name');
    assert.equal((await q('#days .dc-bar', ['boxShadow']))[0], 'none', 'no glow');
    assert.equal(await page.$eval('.hx-col .hx-ico svg', e => e.style.filter), '', 'no glow on the icons');
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), null);
  });

  await step(scheme + ': the words read on every colour they land on', async () => {
    const color = (sel, i = 0) => page.$$eval(sel, (els, i) => getComputedStyle(els[i]).color, i);
    const ground = (await q('html', ['backgroundColor']))[0], disc = (await q('.w3-sky', ['backgroundColor']))[0];
    const card = (await q('#hours', ['backgroundColor']))[0];
    const need = (a, b, min, what) => { const c = contrast(a, b); assert.ok(c >= min, `${what}: ${c.toFixed(2)} is under ${min}`); };
    need(await color('#hero .w3-place'), ground, 4.5, 'the place name on the ground');
    need(await color('#hero .w3-temp'), ground, 4.5, 'the temperature on the ground');
    need(await color('#hero .w3-side'), disc, 4.5, 'the condition on the disc');
    need(await color('#foot button'), ground, 4.5, 'the footer on the ground');
    need(await color('.hx-time'), card, 4.5, 'the hours on their card');
    need(await color('.dc-n'), card, 4.5, 'the days on their card');
    need(await color('.hx-temp'), card, 4.5, 'the temperatures on their card');
    need(await color('#hero .w3-chip'), (await q('#hero .w3-chip', ['backgroundColor']))[0], 4.5, 'a chip');
    // the disc sits behind the whole right-hand column of the hero, so that column is always on it
    const fits = await page.evaluate(() => {
      const d = document.querySelector('.w3-sky').getBoundingClientRect(), s = document.querySelector('.w3-side').getBoundingClientRect();
      const cx = d.x + d.width / 2, cy = d.y + d.height / 2, r = d.width / 2;
      return [[s.left, s.top], [s.right, s.top], [s.left, s.bottom], [s.right, s.bottom]].every(([x, y]) => Math.hypot(x - cx, y - cy) <= r);
    });
    assert.ok(fits, 'the condition column is inside the disc');
  });
  await step(scheme + ': every kind of weather: ink reads on its disc, and the text and footer read on its ground', async () => {
    const got = await page.evaluate(groups => groups.map(g => {
      const d = document.createElement('div'); d.dataset.c = g; d.style.background = 'var(--ground)'; d.style.color = 'var(--text)';
      const m = document.createElement('div'); m.style.color = 'var(--muted)';
      const p = document.createElement('div'); p.style.background = 'var(--disc)'; p.style.color = 'var(--wv-disc-ink)';
      d.append(m, p); document.body.append(d);
      const r = { g, ground: getComputedStyle(d).backgroundColor, text: getComputedStyle(d).color, muted: getComputedStyle(m).color, disc: getComputedStyle(p).backgroundColor, ink: getComputedStyle(p).color };
      d.remove(); return r;
    }), SKY_GROUPS);
    for (const r of got) {
      assert.ok(contrast(r.ink, r.disc) >= 4.5, `${r.g}: ink on its disc ${contrast(r.ink, r.disc).toFixed(2)}`);
      assert.ok(contrast(r.text, r.ground) >= 4.5, `${r.g}: text on its ground ${contrast(r.text, r.ground).toFixed(2)}`);
      assert.ok(contrast(r.muted, r.ground) >= 4.5, `${r.g}: muted text on its ground ${contrast(r.muted, r.ground).toFixed(2)}`);
      assert.ok(contrast(r.disc, r.ground) >= 1.15, `${r.g}: the disc shows against its ground ${contrast(r.disc, r.ground).toFixed(2)}`);
      assert.equal(r.disc, DISC(scheme)[r.g]);
    }
  });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'main-' + scheme + '.png') });

  await step(scheme + ': the five views of the timeline', async () => {
    await page.click('#vsw [data-view="feels"]');
    assert.equal(await text(page, '#hours .hx-title'), 'Feels like');
    assert.equal(await page.getAttribute('#vsw [data-view="feels"]', 'aria-pressed'), 'true');
    await page.click('#vsw [data-view="humidity"]');
    assert.equal(await text(page, '#hours .hx-title'), 'Humidity');
    assert.ok((await texts(page, '#hxTray .hx-lbl')).some(t => /^(Dry|Comfy|Humid|Muggy)$/.test(t)));
    assert.equal((await q('#hxTray .hx-bar', ['backgroundColor']))[0], scheme === 'light' ? rgb(31, 111, 107) : rgb(79, 179, 171), 'flat teal bars');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'humidity-' + scheme + '.png') });
    await page.click('#vsw [data-view="wind"]');
    assert.match(await text(page, '#hours .hx-title'), /^Wind\s*mph$/);
    assert.ok((await texts(page, '#hxTray .hx-lbl')).some(t => /^(N|NE|E|SE|S|SW|W|NW)$/.test(t)));
    await page.click('#vsw [data-view="now"]');
    assert.equal(await text(page, '#hours .hx-title'), 'Hourly');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('wx.view'))), 'now');
  });

  await step(scheme + ': tap an hour: a sheet with its weather, stepping through the hours', async () => {
    await page.locator('#hxTray .hx-col[data-hour]').nth(2).click();   // the third hour (a sunrise or sunset column between them has no hour to tap, so :nth-child would miss at some times of day)
    await page.waitForSelector('#hourWrap.open .hd-hero');
    const t0 = await text(page, '#hourTitle');
    assert.match(await text(page, '#hourBody .hd-temp'), /^-?\d+°$/);
    assert.ok((await page.$$('#hourBody .hd-tile')).length >= 4, 'feels like, humidity, wind, rain');
    const [bg, shadow] = await q('#hourBody .hd-hero', ['backgroundColor', 'boxShadow']);
    assert.equal(shadow, 'none'); assert.ok(Object.values(DISC(scheme)).includes(bg), 'a flat disc colour, as the sky has: ' + bg);
    assert.equal(await page.$eval('#hourBody .hd-hero', e => getComputedStyle(e).backgroundImage), 'none');
    assert.equal((await q('#hourWrap .sheet', ['backgroundColor']))[0], scheme === 'light' ? rgb(251, 245, 233) : rgb(50, 42, 37));
    assert.equal((await q('#hourWrap .sheet', ['borderRadius']))[0], '28px');
    assert.ok(contrast((await q('#hourBody .hd-hero', ['color']))[0], bg) >= 4.5, 'the hour on its colour');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'hour-' + scheme + '.png') });
    await page.click('#hourWrap [data-hstep="1"]');
    assert.notEqual(await text(page, '#hourTitle'), t0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('hourWrap').classList.contains('open'));
  });

  await step(scheme + ': tap a day: the day drawn hour by hour, with its written forecast', async () => {
    await page.click('#days .dc[data-day="1"]');
    await page.waitForSelector('#dayWrap.open .dd-chart');
    assert.ok((await page.$$('#dayBody .dd-chart path')).length >= 2, 'the temperature line and its area');
    assert.match(await text(page, '#dayBody .dd-key'), /Temperature/);
    assert.match(await text(page, '#dayBody .hd-tile.full:last-child'), /Forecast.*National Weather Service/);
    assert.equal((await q('#dayBody .dd-chart .dd-pt', ['fill']))[0], scheme === 'light' ? rgb(43, 37, 34) : rgb(244, 236, 221), 'the high and low are marked in ink');
    assert.equal(await page.$eval('#dayBody .dd-chart path[stroke^="url"]', e => getComputedStyle(e).strokeWidth), '3.5px');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'day-' + scheme + '.png') });
    const t0 = await text(page, '#dayTitle');
    await page.click('#dayWrap [data-dstep="1"]');
    assert.notEqual(await text(page, '#dayTitle'), t0);
    await page.click('#dayWrap .hnav [data-close]');
    await page.waitForFunction(() => !document.getElementById('dayWrap').classList.contains('open'));
  });

  await step(scheme + ': radar: the map keeps its tiles, the controls are Retro', async () => {
    await page.click('#vsw [data-view="radar"]');
    await page.waitForSelector('#rd .rd-bar');
    assert.equal(await text(page, '#hours .hx-title'), 'Radar');
    await page.waitForFunction(() => document.querySelectorAll('#rd .rd-t').length > 0);
    assert.ok(calls.baseTiles > 0 && calls.radarTiles > 0, 'the map and radar tiles were asked for');
    const cream = scheme === 'light' ? rgb(251, 245, 233) : rgb(50, 42, 37);
    assert.equal((await q('#rd', ['backgroundColor']))[0], rgb(16, 19, 26), 'the map stays dark');
    assert.equal((await q('#rd .rd-bar', ['backgroundColor']))[0], cream);
    assert.equal((await q('#rd .rd-zoom button', ['backgroundColor']))[0], cream);
    assert.equal((await q('#rd .rd-dot', ['backgroundColor']))[0], rgb(216, 87, 42), 'the place is an orange dot');
    assert.equal((await q('#rd .rd-bar', ['backdropFilter']))[0], 'none');
    assert.ok(contrast((await q('#rd .rd-time', ['color']))[0], cream) >= 4.5);
    await page.click('#rd .rd-play');
    assert.equal(await text(page, '#rd .rd-play'), '❚❚');
    await page.click('#rd .rd-play');
    assert.equal(await text(page, '#rd .rd-play'), '▶');
    await page.click('#rd [data-rz="1"]'); await page.click('#rd [data-rz="-1"]');
    assert.ok(await page.$('#rd .rd-bar'), 'zooming redraws the map');
    const [bar, pill] = await page.$$eval('#rd .rd-bar, #vbar', els => els.map(e => e.getBoundingClientRect().toJSON()));
    assert.ok(bar.bottom < pill.top, 'the places pill leaves the radar\'s controls clear: ' + bar.bottom + ' / ' + pill.top);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'radar-' + scheme + '.png'), fullPage: true });
    await page.click('#vsw [data-view="now"]');
  });

  await step(scheme + ': Places: search, add a city, units, the places pill; and its storage', async () => {
    await page.click('#hero .w3-place');
    await page.waitForSelector('#sheetWrap.open #placesList .prow');
    assert.equal(await text(page, '#sheetTitle'), 'Settings');
    assert.deepEqual(await texts(page, '#setBody .st-lbl'), ['Design', 'Your places', 'Units'], 'Design first, then Your places and Units');
    assert.equal((await texts(page, '#placesList .prow b'))[0], 'My Location');
    assert.equal(await page.getAttribute('#units [data-value="us"]', 'aria-checked'), 'true', '°F, mph and inches picked');
    await page.fill('#q', 'Colum');
    await page.waitForSelector('#results button[data-pick]');
    assert.equal((await texts(page, '#results button')).length, 2);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'places-' + scheme + '.png') });
    await page.click('#results button[data-pick="0"]');
    await page.waitForFunction(() => document.getElementById('pbName').textContent === 'Columville', null, { timeout: 8000 });
    assert.deepEqual(await tabs(page), ['Current location, Raleigh', 'Columville'], 'My Location and the new city');
    await page.waitForSelector('#hero .w3-place', { timeout: 8000 });   // the pill has it at once; the forecast follows
    assert.equal(await text(page, '#hero .w3-place'), 'Columville', 'the new city is on screen');
    const places = await page.evaluate(() => JSON.parse(localStorage.getItem('wx.places')));
    assert.equal(places.length, 1); assert.equal(places[0].name, 'Columville');
    assert.equal(await picked(page), 'Columville', 'the pill names the new city');
    assert.equal(await text(page, '#pbName'), 'Columville', 'a city keeps its name');
    await openMenu(page);
    assert.deepEqual(await page.$$eval('#placeMenu [data-place] .k', els => els.map(e => e.textContent)), ['Current location', 'Columville'], 'Current location, then the cities by name');
    await closeMenu(page);
    const cream = scheme === 'light' ? rgb(251, 245, 233) : rgb(50, 42, 37);
    assert.equal((await q('#vbar', ['backgroundColor'], '::before'))[0], cream, 'a cream (walnut) pill');
    assert.equal((await q('#pbIcon', ['backgroundColor']))[0], rgb(227, 167, 47), 'with a mustard disc round its icon');
    assert.ok(contrast((await q('#pbName', ['color']))[0], cream) >= 4.5, 'the name reads on the pill');
    await page.waitForTimeout(400);   // the sheet has gone
    await openMenu(page);
    await page.waitForFunction(() => document.getElementById('placeMenu').getAnimations().every(a => a.playState !== 'running'));
    assert.deepEqual(await q('#placeMenu', ['backgroundColor', 'opacity']), [cream, '1'], 'its menu solid cream (walnut) too: nothing shows through');
    assert.ok(contrast((await q('#placeMenu [data-place="p0"] .k', ['color']))[0], cream) >= 4.5, 'and its names read on it');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pill-menu-' + scheme + '.png') });
    await closeMenu(page);
    await page.click('#hero .w3-place');
    await page.click('#units [data-value="metric"]');
    assert.equal(await page.getAttribute('#units [data-value="metric"]', 'aria-checked'), 'true', 'metric picked at once');
    await page.waitForFunction(() => +document.querySelector('#hero .w3-temp').textContent.replace('°', '') < 40);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('wx.units'))), 'metric');
    await page.keyboard.press('Escape');
    // storage: Weather's keys are wx.* (the NWS grid cache, wx.pts, is data.js's, shared with Home); nothing under the old Vintage app's wxv.*
    const keys = await page.evaluate(() => Object.keys(localStorage).filter(k => /^wxv?\./.test(k)));
    assert.deepEqual(keys.filter(k => k.startsWith('wxv.')), []);
    assert.ok(['wx.places', 'wx.here', 'wx.cache', 'wx.units', 'wx.view', 'wx.pts'].every(k => keys.includes(k)), keys.join());
  });

  await step(scheme + ': it opens to where you are again, with its settings kept', async () => {
    await page.reload();
    await ready(page);
    assert.equal(await text(page, '#hero .w3-place'), 'Raleigh');
    assert.ok(+(await text(page, '#hero .w3-temp')).replace('°', '') < 40, 'still metric');
    assert.deepEqual(await tabs(page), ['Current location, Raleigh', 'Columville']);
    assert.equal(await picked(page), 'Current location, Raleigh');
  });

  await step(scheme + ': no script errors, nothing blocked by the Content Security Policy', async () => {
    assert.deepEqual(problems, []);
    assert.ok(requests.every(r => !/\/weathervintage\//.test(r.url)), 'nothing from the old Vintage address');
  });
  await ctx.close();
}

for (const scheme of ['light', 'dark']) {
  // alerts, and an alert above the hero: the disc moves down with the hero
  const { ctx, page, problems } = await newPage(scheme, { weather: { cond: 'ovc', alerts: true } });
  await page.goto(BASE + '/weather/');
  await ready(page);
  await step(scheme + ': alerts: most severe first, in Retro colours, and the sky stays behind the hero', async () => {
    assert.deepEqual(await texts(page, '#alerts .alert b'), ['Flood Watch', 'Wind Advisory']);
    assert.equal(await page.getAttribute('#alerts .alert > button', 'aria-expanded'), 'false');
    await page.click('#alerts .alert > button');
    assert.match(await text(page, '#alerts .alert.open .body'), /Heavy rain may cause flooding/);
    assert.equal(await page.$eval('#alerts .alert .dot', e => getComputedStyle(e).color), scheme === 'light' ? rgb(184, 69, 43) : rgb(232, 104, 74), 'severe is burnt orange');
    assert.equal(await page.$eval('#alerts .alert', e => getComputedStyle(e).backgroundColor), scheme === 'light' ? rgb(251, 245, 233) : rgb(50, 42, 37));
    const fits = await page.evaluate(() => {
      const d = document.querySelector('.w3-sky').getBoundingClientRect(), s = document.querySelector('.w3-side').getBoundingClientRect();
      const cx = d.x + d.width / 2, cy = d.y + d.height / 2, r = d.width / 2;
      return { top: s.top, ok: [[s.left, s.top], [s.right, s.top], [s.left, s.bottom], [s.right, s.bottom]].every(([x, y]) => Math.hypot(x - cx, y - cy) <= r) };
    });
    assert.ok(fits.top > 150 && fits.ok, 'the hero is below the alerts, and the disc is behind it: ' + JSON.stringify(fits));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'alerts-' + scheme + '.png') });
  });
  assert.deepEqual(problems, []);
  await ctx.close();
}

for (const scheme of ['light', 'dark']) {
  // no location and no saved place: the welcome message, with its buttons
  const { ctx, page, problems } = await newPage(scheme, { geo: false });
  await page.goto(BASE + '/weather/');
  await page.waitForSelector('.msg .pill.primary');
  await step(scheme + ': the welcome: a cream card, a solid orange button and an outlined teal one', async () => {
    assert.equal(await text(page, '.msg b'), 'Weather');
    const cs = sel => page.$eval(sel, e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, color: c.color, shadow: c.boxShadow, radius: c.borderRadius }; });
    const main = await cs('.pill.primary'), other = await cs('.pill:not(.primary)'), msg = await cs('.msg');
    assert.equal(main.bg, rgb(194, 76, 40), 'burnt orange, a shade deeper than the shapes so cream words read on it'); assert.equal(main.shadow, 'none');
    assert.ok(contrast(main.color, main.bg) >= 4.5, 'the main button reads');
    assert.equal(other.bg, 'rgba(0, 0, 0, 0)'); assert.match(other.shadow, /inset/);
    assert.equal(msg.bg, scheme === 'light' ? rgb(251, 245, 233) : rgb(50, 42, 37)); assert.equal(msg.radius, '20px');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.c), undefined, 'no sky on the welcome');
    assert.equal(await page.$eval('html', e => getComputedStyle(e).backgroundColor), scheme === 'light' ? rgb(244, 236, 221) : rgb(36, 30, 26), 'the cream (walnut) ground');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'welcome-' + scheme + '.png') });
  });
  assert.deepEqual(problems, []);
  await ctx.close();
}

{
  // the radar's forecast frames come through Weather's own helper (IEM won't let another site read the model run's time),
  // from the old Weather Vintage address too (Pages Functions are only under /weather/api/)
  const hrrr = [];
  const { ctx, page, problems, requests, calls } = await newPage('light', { weather: { directHrrr: false },
    route: ctx => ctx.route('**/weather/api/hrrr', route => { hrrr.push(route.request().headers()); return route.fulfill({ json: { model_init_utc: new Date(Math.floor((NOW || Date.now()) / 3600e3) * 3600e3).toISOString().slice(0, 16).replace(/[-T:]/g, '') } }); }) });
  await page.goto(BASE + '/weathervintage/');
  await ready(page);
  await step('radar, at the old Vintage address: the forecast frames come from Weather\'s helper, /weather/api/hrrr', async () => {
    await page.click('#vsw [data-view="radar"]');
    await page.waitForFunction(() => document.querySelectorAll('#rd .rd-fr.ahead').length > 0, null, { timeout: 8000 });
    assert.equal(hrrr.length, 1, 'one request to the helper');
    assert.equal(hrrr[0]['x-weather'], '1', 'with the header it asks for');
    assert.ok(requests.some(r => new URL(r.url).pathname === '/weather/api/hrrr'));
    assert.ok(requests.every(r => !/\/weathervintage\/api\//.test(r.url)), 'nothing asked of an api folder of its own');
    assert.ok(+(await page.$eval('#rdScrub', e => e.max)) > 4, 'the scrubber spans Now and the hours ahead');
    await page.waitForFunction(() => document.querySelector('#rd .rd-fr.ahead .rd-t'));
    assert.ok(calls.forecastTiles > 0, 'forecast tiles were asked for');
    assert.equal(await page.$('#rd .rd-note'), null, 'no "forecast isn\'t available" note');
  });
  assert.deepEqual(problems, []);
  await ctx.close();
}

for (const scheme of ['light', 'dark']) {
  // Standard: Sea glass, the Vintage block switched off: the gradient sky over the whole screen, glowing icons, glass chips
  const { ctx, page, problems } = await newPage(scheme, { design: 'glass', weather: { alerts: 'odd' } });
  await page.goto(BASE + '/weather/');
  await ready(page);
  const q = (sel, props) => page.$eval(sel, (e, props) => { const c = getComputedStyle(e); return props.map(p => c[p]); }, props);
  await step(scheme + ' Standard: Sea glass: no Vintage styles, no sky.js, a gradient sky over the whole screen', async () => {
    const st = await page.evaluate(() => ({ look: document.documentElement.dataset.look, media: document.getElementById('vintage').media, sky: document.documentElement.hasAttribute('data-sky'),
      c: document.documentElement.dataset.c, body: document.body.style.background, top: document.getElementById('sky').style.top, skyjs: !!document.querySelector('script[src*="sky.js"]') }));
    assert.equal(st.look, 'glass'); assert.equal(st.media, 'not all'); assert.equal(st.sky, false); assert.equal(st.skyjs, false);
    assert.equal(st.c, undefined, 'no colour group on <html>'); assert.match(st.body, /linear-gradient/, 'the sky\'s colours under it'); assert.equal(st.top, '', 'the sky is not moved to the hero');
    assert.equal((await q('html', ['backgroundColor']))[0], rgb(13, 18, 19), 'the Sea glass ground');
    assert.doesNotMatch((await q('body', ['fontFamily']))[0], /Futura/);
    assert.equal((await q('#sky', ['position']))[0], 'fixed');
    assert.match((await q('.w3-sky', ['backgroundImage']))[0], /linear-gradient/);
    assert.equal((await q('#hero .w3-chip', ['backgroundColor']))[0], 'rgba(255, 255, 255, 0.16)', 'glass chips');
    assert.equal((await q('#hero .w3-temp', ['fontWeight', 'textShadow']))[0], '200');
    assert.match((await q('#hero .w3-temp', ['textShadow']))[0], /24px/);
    assert.equal((await q('#hero .w3-card, #card', ['color']))[0], rgb(255, 255, 255));
    assert.match(await page.$eval('#hero .w3-ico svg', e => e.style.filter), /drop-shadow/, 'a glowing icon');
    assert.match(await page.$eval('.hx-col[data-hour] .hx-ico svg', e => e.style.filter), /drop-shadow/);
    assert.equal((await q('#hours', ['backgroundColor']))[0], 'rgba(255, 255, 255, 0.05)', 'a faint tile');
    assert.equal(await page.$eval('#alerts .alert .dot', e => getComputedStyle(e).color), rgb(255, 69, 58), 'severe is red');
  });
  await step(scheme + ' Standard: an alert with no name is a "Weather alert", and an end that is not a date is left out', async () => {
    assert.deepEqual(await texts(page, '#alerts .alert b'), ['Flood Watch', 'Wind Advisory', 'Weather alert']);
    const smalls = await texts(page, '#alerts .alert small');
    assert.match(smalls[0], /^Until /); assert.equal(smalls[2], 'Minor', 'its severity instead of "Until Invalid Date"');
    assert.ok(!smalls.some(s => /Invalid|undefined/.test(s)));
    assert.equal(await page.$eval('#alerts .alert:nth-child(3) b', e => e.getAttribute('translate')), null, 'the stand-in word can be translated; NWS names are not');
  });
  await step(scheme + ' Standard: the Sea glass icon, a translucent status bar, the Sea glass bar colour', async () => {
    assert.match(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /icon-glass-180\.png/);
    assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'black-translucent');
    assert.equal(await page.getAttribute('meta[name="theme-color"][media*="' + scheme + '"]', 'content'), '#0D1213');
  });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'glass-main-' + scheme + '.png') });
  await step(scheme + ' Standard: humidity bars, the hour and the day in Weather\'s own colours', async () => {
    await page.click('#vsw [data-view="humidity"]');
    assert.match((await q('#hxTray .hx-bar', ['backgroundImage']))[0], /linear-gradient/, 'glowing bars');
    await page.click('#vsw [data-view="now"]');
    await page.locator('#hxTray .hx-col[data-hour]').nth(2).click();
    await page.waitForSelector('#hourWrap.open .hd-hero');
    assert.match((await q('#hourBody .hd-hero', ['backgroundImage']))[0], /linear-gradient/);
    assert.equal(await page.$eval('#hourBody .hd-hero', e => e.dataset.c), undefined);
    await page.keyboard.press('Escape');
    await page.click('#days .dc[data-day="1"]');
    await page.waitForSelector('#dayWrap.open .dd-chart');
    assert.equal((await q('#dayBody .dd-chart .dd-pt', ['fill']))[0], rgb(255, 255, 255), 'the high and low are marked in white');
    assert.equal(await page.$eval('#dayBody .dd-key span:nth-child(2) i', e => getComputedStyle(e).backgroundColor), rgb(90, 200, 250), 'rain is light blue');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'glass-day-' + scheme + '.png') });
    await page.keyboard.press('Escape');
  });
  await step(scheme + ' Standard: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

for (const scheme of ['light', 'dark']) {
  // Material: the whole forecast is drawn (a look with no temperature colours of its own once stopped the page), on
  // Material's ground whatever the weather, with none of Vintage's dot or pill
  const { ctx, page, problems } = await newPage(scheme, { design: 'material' });
  await page.goto(BASE + '/weather/');
  await step(scheme + ' Material: the hero, the hours and the 7 days are all drawn, on Material\'s ground, no Vintage dot or pill, no errors', async () => {
    await page.waitForSelector('#days [data-day], #days .dcol, #days > *', { timeout: 10000 });
    const st = await page.evaluate(() => { const root = document.documentElement, cs = getComputedStyle(root);
      return { look: root.dataset.look, hero: document.querySelector('#hero').children.length, hours: document.querySelector('#hours').children.length, days: document.querySelector('#days').children.length,
        temps: (document.querySelector('#days').textContent.match(/\d+°/g) || []).length, ground: cs.backgroundColor, want: cs.getPropertyValue('--md-ground').trim(),
        pill: getComputedStyle(document.querySelector('#sky'), '::before').display, dot: getComputedStyle(document.querySelector('#sky'), '::after').display }; });
    assert.equal(st.look, 'material');
    assert.ok(st.hero && st.hours && st.days, 'the hero, the hours and the days: ' + JSON.stringify(st));
    assert.ok(st.temps >= 14, 'a high and a low for each of 7 days: ' + st.temps);
    const hex = c => '#' + c.match(/\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
    assert.equal(hex(st.ground), st.want.toUpperCase(), 'Material\'s ground, not the weather\'s tint');
    assert.equal(st.pill, 'none', 'no pill'); assert.equal(st.dot, 'none', 'no dot');
    assert.deepEqual(problems, []);
  });
  await ctx.close();
}

for (const [design, scheme] of [['glass', 'light'], ['glass', 'dark'], ['material', 'light'], ['material', 'dark'], ['layers', 'light'], ['layers', 'dark'], ['grid', 'dark']]) {
  // The places pill in each of the other looks: on screen and inside it, its menu opening above it and inside the
  // screen too, and its names reading on the menu
  const seed = { 'aos.seen': JSON.stringify({ weather: '999' }), 'wx.places': JSON.stringify([{ lat: 36.2, lon: -79.3, name: 'Columville', sub: 'North Carolina, United States' }]) };
  const { ctx, page, problems } = await newPage(scheme, { design, seed });
  await page.goto(BASE + '/weather/');
  await page.waitForSelector('#vbar:not([hidden])', { timeout: 10000 });
  await step(design + ' ' + scheme + ': the places pill and its menu, inside the screen, the menu above the pill', async () => {
    const pill = await page.$eval('#vbar', e => e.getBoundingClientRect().toJSON());
    assert.ok(pill.left >= 16 && pill.right <= 390 - 16 && pill.bottom <= 844 && pill.height >= 44, JSON.stringify(pill));
    await openMenu(page);
    await page.waitForFunction(() => document.getElementById('placeMenu').getAnimations().every(a => a.playState !== 'running'));
    const m = await page.$eval('#placeMenu', e => e.getBoundingClientRect().toJSON());
    assert.ok(m.top >= 0 && m.bottom <= pill.top && m.left >= 0 && m.right <= 390, JSON.stringify(m));
    assert.deepEqual(await menuNames(page), ['Current location, Raleigh', 'Columville']);
    const [ink, ground] = await page.$eval('#placeMenu [data-place="p0"] .k', e => {
      const solid = el => { for (; el; el = el.parentElement) { const c = getComputedStyle(el).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return getComputedStyle(document.body).backgroundColor; };
      return [getComputedStyle(e).color, solid(document.getElementById('placeMenu'))];
    });
    if (!/rgba\(/.test(ground)) assert.ok(contrast(ink, ground) >= 4.5, 'the names read on the menu: ' + ink + ' on ' + ground);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pill-' + design + '-' + scheme + '.png') });
    await closeMenu(page);
    assert.deepEqual(problems, []);
  });
  await ctx.close();
}

for (const scheme of ['light', 'dark']) {
  // Pearl (id 'layers'): the weather in lines of light - none of Vintage's disc, pill, dot or flat shapes, Pearl's ground
  // whatever the weather, line icons in the hero, the hours and the days, and the thumb a ring of light, not mustard
  const { ctx, page, problems } = await newPage(scheme, { design: 'layers' });
  await page.goto(BASE + '/weather/');
  await page.waitForSelector('#hxTray [data-hour]', { timeout: 10000 });   // Horizon: the hours are one line of light, not columns
  await step(scheme + ' Pearl: Horizon - no cards; the weather in light, the next hours one line of light with the rain and its chance under it, the week as lines', async () => {
    const st = await page.evaluate(() => {
      const cs = (sel, ps) => { const e = document.querySelector(sel); return e ? getComputedStyle(e, ps || null) : null; };
      return { look: document.documentElement.dataset.look, disc: cs('.w3-sky') && cs('.w3-sky').display, pill: cs('#sky', '::before').display, dot: cs('#sky', '::after').display,
        ground: getComputedStyle(document.documentElement).backgroundImage, hero: !!document.querySelector('.pl-hero .w3-ico svg.i.pl'), say: (document.querySelector('.pl-say') || {}).textContent || '',
        card: cs('.w3-hours').backgroundColor, line: !!document.querySelector('#hxTray .pl-hline'), hours: document.querySelectorAll('#hxTray [data-hour]').length,
        rain: [...document.querySelectorAll('#hxTray .pl-r')].map(t => t.textContent), week: document.querySelectorAll('.pl-week [data-day]').length,
        hairs: document.querySelectorAll('[data-pl-line]').length, thumb: cs('.vsw .slthumb').backgroundColor };
    });
    assert.equal(st.look, 'layers');
    assert.ok(st.disc == null || st.disc === 'none', 'no Vintage disc'); assert.equal(st.pill, 'none', 'no pill'); assert.equal(st.dot, 'none', 'no dot');
    assert.match(st.ground, /radial-gradient/, 'Pearl\'s ground, not the weather\'s tint');
    assert.match(st.card, /rgba\(0, 0, 0, 0\)|transparent/, 'no card behind the hours: ' + st.card);
    assert.ok(st.hero, 'the weather in light over the temperature');
    assert.match(st.say, /rain|Dry/i, 'a line on what the rain will do: ' + st.say);
    assert.ok(st.line && st.hours >= 12, 'the next hours as one line of light, each hour tappable: ' + JSON.stringify(st));
    assert.ok(st.rain.length > 0 && st.rain.every(t => /^\d+(\.\d+)?(%|in|mm)$/.test(t)), 'the chance of rain under the hours: ' + st.rain.join());
    assert.equal(st.week, 7, 'the week as seven lines of light');
    assert.ok(st.hairs >= 2, 'hairlines part the sections');
    assert.match(st.thumb, /rgba\(0, 0, 0, 0\)|transparent/, 'the thumb is a ring of light, not a fill');
    // an hour opens its sheet, and a day its own
    await page.locator('#hxTray [data-hour]').nth(2).click();
    await page.waitForSelector('#hourWrap.open .hd-hero', { timeout: 3000 });
    await page.waitForFunction(() => window.aosPearl && aosPearl.stats().sheets >= 1, null, { timeout: 3000 });   // its top edge lit as it opens
    const hdBg = await page.$eval('#hourWrap .hd-hero', e => getComputedStyle(e).backgroundColor);
    assert.match(hdBg, /rgba\(0, 0, 0, 0\)|transparent/, 'the hour sheet is drawn in light, not a coloured block: ' + hdBg);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#hourWrap.open'), null, { timeout: 3000 });
    await page.click('.pl-week [data-day="1"]');
    await page.waitForSelector('#dayWrap.open .dd-chart', { timeout: 3000 });
    await page.keyboard.press('Escape');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pearl-' + scheme + '.png'), fullPage: true });
  });
  await step(scheme + ' Pearl: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // Settings > Design, the first section of Settings: Vintage, then Standard and back, at once, kept across a reload
  const { ctx, page, problems } = await newPage('light');
  await page.goto(BASE + '/weather/');
  await ready(page);
  const look = () => page.evaluate(() => document.documentElement.dataset.look);
  const checked = d => page.getAttribute('#designBox [data-design="' + d + '"]', 'aria-checked');
  await step('Design: Vintage by default, with the Vintage icon, a cream bar and a dark status bar clock', async () => {
    assert.equal(await look(), 'vintage');
    const icon = await page.getAttribute('link[rel="apple-touch-icon"]', 'href');
    assert.match(icon, /icon-180\.png/); assert.doesNotMatch(icon, /glass/);
    assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'default');
    assert.equal(await page.getAttribute('meta[name="theme-color"][media*="light"]', 'content'), '#F4ECDD');
    assert.equal(await page.getAttribute('meta[name="theme-color"][media*="dark"]', 'content'), '#241E1A');
    assert.equal(await page.evaluate(() => !!document.querySelector('script[src*="sky.js"]') || document.documentElement.hasAttribute('data-sky')), false, 'its own sky, not sky.js\'s');
  });
  await step('Design: Settings (the Places button) shows Vintage picked; Standard at once, redrawn, the sheet still open', async () => {
    await page.click('#foot [data-action="location"]');
    await page.waitForSelector('#sheetWrap.open #designBox [data-design]');
    assert.equal(await checked('vintage'), 'true'); assert.equal(await checked('glass'), 'false');
    assert.equal(await page.$('#designNote'), null, 'no note under Design');
    assert.equal(await page.$$eval('#sheetWrap .sheet-body > p.note', ps => ps.length), 0, 'no paragraph on where the forecast comes from');
    if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, 'settings-vintage.png') }); }
    await page.click('#designBox [data-design="glass"]');
    assert.equal(await look(), 'glass'); assert.equal(await checked('glass'), 'true'); assert.equal(await checked('vintage'), 'false');
    assert.ok(await page.isVisible('#sheetWrap .sheet'));
    const st = await page.evaluate(() => ({ c: document.documentElement.dataset.c, body: document.body.style.background, top: document.getElementById('sky').style.top, sky: document.querySelector('.w3-sky').style.background, ico: document.querySelector('#hero .w3-ico svg').style.filter }));
    assert.equal(st.c, undefined); assert.match(st.body, /linear-gradient/); assert.equal(st.top, ''); assert.match(st.sky, /linear-gradient/); assert.match(st.ico, /drop-shadow/);
    assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'black-translucent');
    assert.equal(await page.getAttribute('#units [data-value="us"]', 'aria-checked'), 'true', 'the units still as picked');
    if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOTS, 'settings-glass.png') }); }
  });
  await step('Design: Standard is kept across a reload', async () => {
    await page.reload(); await ready(page);
    assert.equal(await look(), 'glass'); assert.equal(await page.evaluate(() => localStorage.getItem('design.weather')), 'glass');
    assert.match(await page.evaluate(() => document.body.style.background), /linear-gradient/);
  });
  await step('Design: an open hour sheet is drawn again in the design picked; back to Vintage, kept', async () => {
    await page.locator('#hxTray .hx-col[data-hour]').nth(1).click();
    await page.waitForSelector('#hourWrap.open .hd-hero');
    assert.match(await page.$eval('#hourBody .hd-hero', e => getComputedStyle(e).backgroundImage), /linear-gradient/);
    await page.evaluate(() => aosDesign.set('vintage'));
    assert.equal(await look(), 'vintage');
    const st = await page.evaluate(() => ({ hero: document.querySelector('#hourBody .hd-hero').dataset.c, bg: getComputedStyle(document.querySelector('#hourBody .hd-hero')).backgroundImage, c: document.documentElement.dataset.c, body: document.body.style.background, ico: document.querySelector('#hero .w3-ico svg').style.filter }));
    assert.ok(SKY_GROUPS.includes(st.hero), JSON.stringify(st)); assert.equal(st.bg, 'none'); assert.ok(SKY_GROUPS.includes(st.c)); assert.equal(st.body, ''); assert.equal(st.ico, '');
    await page.keyboard.press('Escape');
    await page.reload(); await ready(page);
    assert.equal(await look(), 'vintage'); assert.equal(await page.evaluate(() => localStorage.getItem('design.weather')), 'vintage');
  });
  await step('Design: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // the old Weather Vintage app, on a phone that added it: its address opens Weather, with its data moved over once
  // (wx.pts is there too: data.js wrote it under Weather's name in both apps, so it doesn't count as Weather's own)
  const chicago = JSON.stringify([{ lat: 41.88, lon: -87.63, name: 'Chicago', sub: 'Illinois, United States' }]);
  const seed = { 'aos.seen': JSON.stringify({ weathervintage: '1.3' }), 'wxv.places': chicago, 'wxv.units': '"metric"', 'wxv.view': '"humidity"', 'wx.pts': '{}' };
  const { ctx, page, problems } = await newPage('light', { seed });
  await page.goto(BASE + '/weathervintage/');
  await ready(page);
  await step('old address: Weather Vintage\'s cities, units and view are now Weather\'s, and on screen', async () => {
    assert.deepEqual(await tabs(page), ['Current location, Raleigh', 'Chicago'], 'My Location and Chicago');
    assert.ok(+(await text(page, '#hero .w3-temp')).replace('°', '') < 40, 'metric');
    assert.equal(await page.getAttribute('#vsw [data-view="humidity"]', 'aria-pressed'), 'true');
    const got = await page.evaluate(() => ({ places: localStorage.getItem('wx.places'), units: localStorage.getItem('wx.units'), seen: JSON.parse(localStorage.getItem('aos.seen') || '{}'), old: localStorage.getItem('wxv.places'), look: document.documentElement.dataset.look }));
    assert.equal(JSON.parse(got.places)[0].name, 'Chicago'); assert.equal(got.units, '"metric"');
    assert.equal(got.seen.weather, '1.3', 'what it had seen carries over (no walkthrough again)');
    assert.ok(got.old, 'nothing old is deleted'); assert.equal(got.look, 'vintage');
  });
  await step('old address: moved once only', async () => {
    await page.evaluate(() => localStorage.setItem('wxv.units', '"us"'));
    await page.reload(); await ready(page);
    assert.equal(await page.evaluate(() => localStorage.getItem('wx.units')), '"metric"');
  });
  await step('old address: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // a phone with both: Weather's own data is kept, the old app's is not copied over it
  const seed = { 'aos.seen': JSON.stringify({ weather: '999', weathervintage: '999' }), 'wx.units': '"us"', 'wx.places': '[]',
    'wxv.units': '"metric"', 'wxv.places': JSON.stringify([{ lat: 41.88, lon: -87.63, name: 'Chicago', sub: 'Illinois, United States' }]) };
  const { ctx, page, problems } = await newPage('light', { seed });
  await page.goto(BASE + '/weathervintage/');
  await ready(page);
  await step('both: Weather\'s own cities and units are kept', async () => {
    assert.equal(await page.evaluate(() => localStorage.getItem('wx.units')), '"us"');
    assert.deepEqual(await tabs(page), ['Current location, Raleigh'], 'no Chicago');
    assert.ok(+(await text(page, '#hero .w3-temp')).replace('°', '') > 40, 'degrees F');
  });
  await step('both: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // The places pill, Sports' floating menu: the places in the swipe's order with the one on screen ticked; pick one, or
  // swipe the card, and the pill names it; arrow keys move along the menu; Add a city opens Your places (its dropdown
  // too, closed as a person sees it) with the search ready; it goes while a sheet is open; and it covers nothing: the
  // page leaves room under the last line, a long name is cut short inside the screen, and twelve cities scroll inside
  // the menu, never the page.
  const NAMES = ['Columville', 'Lakeport', 'Thiruvananthapuram', 'Oak Hill', 'Riverton', 'Pinecrest', 'Fairview', 'Elmwood', 'Ashby', 'Brookside', 'Cedar Falls', 'Dunmore'];
  const city = (name, i) => ({ lat: +(36 + i * 0.21).toFixed(4), lon: +(-79 + i * 0.27).toFixed(4), name, sub: 'North Carolina, United States' });
  const seed = { 'aos.seen': JSON.stringify({ weather: '999' }), 'aos.settings.folds': 'closed', 'wx.places': JSON.stringify(NAMES.slice(0, 2).map(city)) };
  const { ctx, page, problems } = await newPage('light', { seed, touch: true });
  await page.goto(BASE + '/weather/');
  await ready(page);
  const rect = sel => page.$eval(sel, e => e.getBoundingClientRect().toJSON());
  const hero = name => page.waitForFunction(n => (document.querySelector('#hero .w3-place') || {}).textContent?.trim() === n, name, { timeout: 8000 });
  await step('pill: one pill at the bottom, 44 points or more, fully round; its menu has the places in the order a swipe goes', async () => {
    const pill = await rect('#vbar');
    assert.ok(pill.bottom <= 844 - 10 && pill.left >= 16 && pill.right <= 390 - 16 && pill.height >= 44, 'floating at the bottom, inside the screen: ' + JSON.stringify(pill));
    assert.equal(await page.$eval('#vbar', e => getComputedStyle(e).borderRadius), '999px', 'fully round');
    assert.equal(Math.round(pill.left + pill.width / 2), 195, 'in the middle');
    assert.deepEqual(await tabs(page), ['Current location, Raleigh', 'Columville', 'Lakeport']);
    await openMenu(page);
    assert.deepEqual(await page.$$eval('#placeMenu [data-place]', els => els.map(e => e.dataset.place)), ['here', 'p0', 'p1']);
    assert.deepEqual(await page.$$eval('#placeMenu [data-place]', els => els.map(e => e.getAttribute('aria-checked'))), ['true', 'false', 'false'], 'where you are is ticked');
    for (const r of await page.$$eval('#placeMenu button', els => els.map(e => e.getBoundingClientRect().toJSON()))) assert.ok(r.height >= 44, JSON.stringify(r));
    await closeMenu(page);
    assert.equal(await picked(page), 'Current location, Raleigh');
  });
  await step('pill: pick a place and it slides in, as a swipe would, the pill naming it', async () => {
    await pick(page, 'p1');
    await hero('Lakeport').catch(async e => { throw new Error(e.message + ' ' + await page.evaluate(() => document.querySelector('#hero .w3-place')?.textContent)); });
    assert.equal(await picked(page), 'Lakeport');
    assert.equal(await text(page, '#pbName'), 'Lakeport');
    assert.equal(await page.$eval('#placeMenu', e => e.hidden), true, 'the menu closes');
    // the keyboard: Enter opens the menu with the focus on the place ticked, the arrows move along, Escape closes it
    await page.focus('#placeBtn');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#placeMenu:not([hidden])');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.place), 'p1', 'the focus goes to the place on screen');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.place), 'p0');
    await page.keyboard.press('Enter');
    await hero('Columville');
    await page.focus('#placeBtn'); await page.keyboard.press('Enter');
    await page.waitForSelector('#placeMenu:not([hidden])');
    await page.keyboard.press('Escape');
    assert.equal(await page.$eval('#placeMenu', e => e.hidden), true, 'Escape closes it');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'placeBtn', 'and the focus is back on the pill');
  });
  await step('pill: swipe the card and the pill names the next place too', async () => {
    await page.waitForTimeout(700);   // the last place has finished sliding in
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 150 }] });
    await touch('touchStart', 320);
    for (let x = 300; x >= 80; x -= 20) { await touch('touchMove', x); await page.waitForTimeout(16); }
    await touch('touchEnd', 80);
    await hero('Lakeport').catch(async e => { throw new Error(e.message + ' ' + await page.evaluate(() => document.querySelector('#hero .w3-place')?.textContent)); });
    assert.equal(await picked(page), 'Lakeport', 'the pill follows the swipe');
  });
  await step('pill: Add a city opens Your places with the search ready, the pill out of the way; a city added is named', async () => {
    await openMenu(page);
    await page.click('#placeMenu [data-place-add]');
    await page.waitForSelector('#sheetWrap.open .sheet');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'q', 'the search has the focus');
    assert.equal(await page.$eval('#q', e => e.closest('details').open), true, 'Your places opened');
    await page.waitForTimeout(400);
    assert.equal(await page.$eval('#vbar', e => getComputedStyle(e).visibility), 'hidden', 'no pill over the sheet');
    assert.equal(await page.$eval('#vbar', e => e.inert), true);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pill-add.png') });
    await page.keyboard.type('Colum');
    await page.waitForSelector('#results button[data-pick]');
    await page.click('#results button[data-pick="1"]');
    await waitPlaces(page, 4);
    await page.waitForFunction(() => document.getElementById('pbName').textContent === document.querySelector('#hero .w3-place')?.textContent.trim(), null, { timeout: 8000 });
    assert.equal(await page.$eval('#vbar', e => getComputedStyle(e).visibility), 'visible', 'the pill is back');
    assert.equal(await page.$eval('#vbar', e => e.inert), false);
  });
  await step('pill: it goes under the hour and day sheets too, and comes back; an open menu closes with a sheet', async () => {
    await openMenu(page);
    await page.$eval('#hxTray .hx-col[data-hour]', e => e.click());
    await page.waitForSelector('#hourWrap.open .sheet');
    await page.waitForTimeout(400);
    assert.equal(await page.$eval('#vbar', e => getComputedStyle(e).visibility), 'hidden');
    assert.equal(await page.$eval('#placeMenu', e => e.hidden), true, 'the menu went with it');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.equal(await page.$eval('#vbar', e => getComputedStyle(e).visibility), 'visible');
  });
  await step('pill: it covers nothing: the page leaves room for it under the last line', async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(100);
    const foot = await rect('#foot'), pill = await rect('#vbar');
    assert.ok(foot.bottom <= pill.top, 'the last line is clear of the pill: ' + foot.bottom + ' / ' + pill.top);
    await page.evaluate(() => window.scrollTo(0, 0));
  });
  await page.evaluate(([list]) => localStorage.setItem('wx.places', list), [JSON.stringify(NAMES.map(city))]);
  await page.reload();
  await ready(page);
  await step('pill: a long name stays inside the screen, cut short; twelve cities scroll inside the menu, never the page', async () => {
    assert.equal((await tabs(page)).length, 13);
    await pick(page, 'p2');
    await hero('Thiruvananthapuram');
    const pill = await rect('#vbar');
    assert.ok(pill.left >= 16 && pill.right <= 390 - 16, 'the pill keeps inside the screen: ' + JSON.stringify(pill));
    const nm = await page.$eval('#pbName', e => ({ sw: e.scrollWidth, cw: e.clientWidth, cut: getComputedStyle(e).textOverflow }));
    assert.equal(nm.cut, 'ellipsis', 'a name too long would end in …');
    await openMenu(page);
    const m = await page.$eval('#placeMenu', e => ({ r: e.getBoundingClientRect().toJSON(), sh: e.scrollHeight, ch: e.clientHeight, oy: getComputedStyle(e).overflowY }));
    assert.ok(m.sh > m.ch && m.oy === 'auto', 'thirteen places and Add a city scroll inside the menu');
    assert.ok(m.r.top >= 0 && m.r.bottom <= pill.top && m.r.left >= 0 && m.r.right <= 390, 'the menu stays on screen, above the pill: ' + JSON.stringify(m.r));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page itself never scrolls sideways');
    await page.waitForFunction(() => document.getElementById('placeMenu').getAnimations().every(a => a.playState !== 'running'));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pill-many.png') });
    await page.click('#placeMenu [data-place="p11"]');
    await hero('Dunmore');
    assert.equal(await picked(page), 'Dunmore');
  });
  await step('pill: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // Swipe a saved city left in the pill's menu, as a row in Mail or Notes: a short swipe shows Delete, all the way removes
  // it at once; either way a toast says so, with Undo, which puts it back where it was. Current location and the trip
  // can't be swiped away. The keyboard: Delete on a city removes it too.
  const city = (name, i) => ({ lat: +(36 + i * 0.21).toFixed(4), lon: +(-79 + i * 0.27).toFixed(4), name, sub: 'North Carolina, United States' });
  const seed = { 'aos.seen': JSON.stringify({ weather: '999' }), 'wx.places': JSON.stringify(['Columville', 'Lakeport', 'Oak Hill'].map(city)) };
  const { ctx, page, problems } = await newPage('light', { seed, touch: true });
  await page.goto(BASE + '/weather/');
  await ready(page);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (id, dx) => {
    const r = await page.$eval(`#placeMenu [data-place="${id}"]`, e => e.getBoundingClientRect().toJSON());
    const y = r.top + r.height / 2, x0 = r.right - 20;
    await touch('touchStart', x0, y);
    for (let x = x0; x >= x0 - dx; x -= 12) { await touch('touchMove', x, y); await page.waitForTimeout(12); }
    await touch('touchEnd', x0 - dx, y);
    await page.waitForTimeout(350);
  };
  const names = async () => { await openMenu(page); return (await menuNames(page)).slice(1); };
  await step('delete: only saved cities can be swiped; Current location can\'t', async () => {
    await openMenu(page);
    assert.deepEqual(await page.$$eval('#placeMenu .pm-sw', els => els.map(e => e.dataset.sw)), ['p0', 'p1', 'p2']);
    assert.equal(await page.$('#placeMenu .pm-sw [data-place="here"]'), null);
    assert.equal(await page.$eval('#placeMenu .pm-del', e => e.getAttribute('aria-hidden')), 'true', 'VoiceOver uses the Delete key, not a hidden button');
    await swipe('here', 120);
    assert.equal(await page.$eval('#placeMenu [data-place="here"]', e => e.style.transform), '', 'Current location stays put');
  });
  await step('delete: a short swipe shows Delete in the space the row leaves; a tap on the row puts it back', async () => {
    await openMenu(page);
    await swipe('p1', 90);
    const row = await page.$eval('#placeMenu [data-place="p1"]', e => e.getBoundingClientRect().toJSON());
    const del = await page.$eval('#placeMenu [data-del="1"]', e => e.getBoundingClientRect().toJSON());
    assert.ok(del.width >= 80 && Math.abs(del.left - row.right) <= 1, 'Delete fills the space: ' + JSON.stringify({ row, del }));
    assert.equal(await text(page, '#placeMenu [data-del="1"]'), 'Delete');
    const bg = await page.$eval('#placeMenu [data-del="1"]', e => getComputedStyle(e).backgroundColor), fg = await page.$eval('#placeMenu [data-del="1"]', e => getComputedStyle(e).color);
    assert.ok(contrast(bg, fg) >= 3, 'Delete reads: ' + bg + ' / ' + fg);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'pill-delete.png') });
    await page.click('#placeMenu [data-place="p1"]');
    await page.waitForTimeout(350);
    assert.equal(await page.$eval('#placeMenu [data-place="p1"]', e => e.style.transform), '', 'back in place');
    assert.equal(await page.$eval('#placeMenu', e => e.hidden), false, 'the tap only closed the row, not picked the place');
    assert.equal(await picked(page), 'Current location, Raleigh');
  });
  await step('delete: tap Delete and the city goes, a toast says so; Undo puts it back where it was', async () => {
    await openMenu(page);
    await swipe('p1', 90);
    await page.click('#placeMenu [data-del="1"]');
    await page.waitForFunction(() => !document.getElementById('toast').hidden);
    assert.equal(await text(page, '#toastText'), 'Removed Lakeport.');
    assert.equal(await page.getAttribute('#toast', 'role'), 'status');
    assert.deepEqual(await names(), ['Columville', 'Oak Hill']);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wx.places')).map(p => p.name)), ['Columville', 'Oak Hill'], 'kept on the phone');
    const t = await page.$eval('#toast', e => e.getBoundingClientRect().toJSON()), pill = await page.$eval('#vbar', e => e.getBoundingClientRect().toJSON());
    const menu = await page.$eval('#placeMenu', e => e.getBoundingClientRect().toJSON());
    assert.ok(t.bottom <= menu.top && t.top >= 0 && t.left >= 0 && t.right <= 390, 'the toast sits above the open menu, covering none of it: ' + JSON.stringify({ t, menu }));
    assert.ok(t.height < 60, 'on one line: ' + t.height);
    await closeMenu(page);
    const t2 = await page.$eval('#toast', e => e.getBoundingClientRect().toJSON());
    assert.ok(t2.bottom <= pill.top && t2.bottom > pill.top - 40, 'the menu closed, the toast is just above the pill: ' + JSON.stringify(t2));
    await page.click('#toastUndo');
    assert.deepEqual(await names(), ['Columville', 'Lakeport', 'Oak Hill'], 'back in its place');
    assert.equal(await page.$eval('#toast', e => e.hidden), true);
  });
  await step('delete: a swipe all the way removes the city on screen at once, and Current location takes its place', async () => {
    await pick(page, 'p2');
    await page.waitForFunction(() => document.querySelector('#hero .w3-place')?.textContent.trim() === 'Oak Hill', null, { timeout: 8000 });
    await openMenu(page);
    await swipe('p2', 300);
    await page.waitForFunction(() => !document.getElementById('toast').hidden);
    assert.equal(await text(page, '#toastText'), 'Removed Oak Hill.');
    await page.waitForFunction(() => document.getElementById('pbName').textContent === 'Current location', null, { timeout: 8000 });
    assert.deepEqual(await names(), ['Columville', 'Lakeport']);
    await page.click('#toastUndo');
    await page.waitForFunction(() => document.querySelector('#hero .w3-place')?.textContent.trim() === 'Oak Hill', null, { timeout: 8000 });
    assert.equal(await picked(page), 'Oak Hill', 'Undo brings back the city you were on');
  });
  await step('delete: the toast goes by itself after 4 seconds', async () => {
    await openMenu(page);
    await swipe('p0', 300);
    await page.waitForFunction(() => !document.getElementById('toast').hidden);
    await page.waitForFunction(() => document.getElementById('toast').hidden, null, { timeout: 6000 });
    assert.deepEqual(await names(), ['Lakeport', 'Oak Hill']);
  });
  await step('delete: the keyboard: Delete on a city removes it, with Undo', async () => {
    await closeMenu(page);
    await page.focus('#placeBtn'); await page.keyboard.press('Enter');
    await page.waitForSelector('#placeMenu:not([hidden])');
    await page.focus('#placeMenu [data-place="p0"]');
    assert.equal(await page.getAttribute('#placeMenu [data-place="p0"]', 'aria-keyshortcuts'), 'Delete');
    await page.keyboard.press('Delete');
    assert.equal(await text(page, '#toastText'), 'Removed Lakeport.');
    assert.deepEqual(await names(), ['Oak Hill']);
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('#placeMenu')), true, 'the focus stays in the menu');
  });
  await step('delete: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // You travel: Weather opens on the last place it found you (Chicago here), checks again where you are, and Current
  // location moves to the new town (Raleigh), kept for next time. Coming back to the front checks again, at most every
  // 5 minutes, and moves Current location even with another city on screen (that city stays).
  const seed = { 'aos.seen': JSON.stringify({ weather: '999' }), 'wx.here': JSON.stringify({ lat: 41.8781, lon: -87.6298, name: 'Chicago' }) };
  const { ctx, page, problems } = await newPage('light', { seed });
  if (!NOW) await page.clock.install({ time: new Date() });   // to come back 6 minutes on
  // where the phone says you are, with no fix kept between asks (Chromium keeps one by its own clock, not the page's)
  await page.addInitScript(([lat, lon]) => {
    navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: window.__lat ?? lat, longitude: window.__lon ?? lon } }), 20);
  }, [PLACE.lat, PLACE.lon]);
  await page.goto(BASE + '/weather/');
  await step('relocate: opened somewhere new, Current location follows you', async () => {
    await page.waitForFunction(() => document.querySelector('#hero .w3-place')?.textContent.trim() === 'Raleigh', null, { timeout: 15000 });
    await ready(page);
    assert.equal(await picked(page), 'Current location, Raleigh');
    const here = await page.evaluate(() => JSON.parse(localStorage.getItem('wx.here')));
    assert.ok(Math.abs(here.lat - PLACE.lat) < 0.01 && here.name === 'Raleigh', 'kept for next time: ' + JSON.stringify(here));
    assert.ok(!/Location unavailable/.test(await text(page, '#foot')));
  });
  await step('relocate: with a city on screen, coming back to the front 5 minutes on moves Current location, not the city', async () => {
    await page.evaluate(() => localStorage.setItem('wx.places', JSON.stringify([{ lat: 36.2, lon: -79.3, name: 'Columville', sub: 'North Carolina, United States' }])));
    await page.reload();
    await ready(page);
    await pick(page, 'p0');
    await page.waitForFunction(() => document.querySelector('#hero .w3-place')?.textContent.trim() === 'Columville', null, { timeout: 8000 });
    await page.evaluate(() => { window.__lat = 41.8781; window.__lon = -87.6298; });   // flown to Chicago
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(800);
    assert.ok(JSON.parse(await page.evaluate(() => localStorage.getItem('wx.here'))).lat < 36, 'not again within 5 minutes');
    await page.clock.fastForward('06:00');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('wx.here')).lat > 41, null, { timeout: 15000 });
    assert.equal(await text(page, '#hero .w3-place'), 'Columville', 'the city you were looking at stays on screen');
  });
  await step('relocate: no script errors', async () => assert.deepEqual(problems, []));
  await ctx.close();
}

{
  // The Trip place: signed in, your next trip's destination from your Travel layer (aOS keeps it in the family
  // account; a stand-in ../aOS/api/layer here), with its dates, not one of the saved places; signed out, or with no
  // trip ahead, or signed out on the server (a 401), nothing, and no sign-in sheet.
  const dayN = n => { const d = new Date((NOW || Date.now()) + n * 86400e3); return d.toLocaleDateString('en-CA'); };
  const mon = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const bookings = [
    { type: 'flight', status: 'confirmed', id: 'old', airlineCode: 'DL', flightNo: '88', from: 'RDU', to: 'DEN', fromName: 'Raleigh-Durham', toName: 'Denver', dep: dayN(-40) + 'T08:00', arr: dayN(-40) + 'T10:30' },
    { type: 'flight', status: 'confirmed', id: 'f1', airlineCode: 'AA', flightNo: '1', from: 'RDU', to: 'BOS', fromName: 'Raleigh-Durham', toName: 'Boston', dep: dayN(10) + 'T07:05', arr: dayN(10) + 'T09:10' },
    { type: 'hotel', status: 'confirmed', id: 'h1', name: 'Harbor Hotel', city: 'Boston', checkIn: dayN(10), checkOut: dayN(15) },
    { type: 'flight', status: 'confirmed', id: 'f2', airlineCode: 'AA', flightNo: '2', from: 'BOS', to: 'RDU', fromName: 'Boston', toName: 'Raleigh-Durham', dep: dayN(15) + 'T18:00', arr: dayN(15) + 'T20:05' },
    { type: 'flight', status: 'cancelled', id: 'x', airlineCode: 'AA', flightNo: '9', from: 'RDU', to: 'MIA', toName: 'Miami', dep: dayN(3) + 'T07:05' },
  ];
  const SESSION = JSON.stringify({ token: 'tok-tom', user: { id: 'OWNER1', name: 'Tom', role: 'owner' }, at: Date.now() });
  const layerRoute = (answer, log) => ctx => ctx.route('**/aOS/api/layer', route => { log.push(route.request().headers().authorization || ''); return route.fulfill(answer); });
  {
    const asked = [];
    const { ctx, page, problems, requests } = await newPage('light', { seed: { 'aos.seen': JSON.stringify({ weather: '999' }), 'aos.session': SESSION },
      route: layerRoute({ json: { layers: { travel: { at: Date.now(), data: { bookings } } } } }, asked) });
    await page.goto(BASE + '/weather/');
    await ready(page);
    await step('Trip: signed in, the next trip\'s destination is a place, with its dates, not one of the saved 12', async () => {
      await waitPlaces(page, 2);
      assert.deepEqual(asked, ['Bearer tok-tom'], 'the layer was read once, signed in');
      assert.deepEqual(await tabs(page), ['Current location, Raleigh', 'Trip, Boston'], 'My Location and the trip, in the pill\'s menu');
      await openMenu(page);
      assert.equal(await text(page, '#placeMenu [data-place="trip"] .k'), 'Boston');
      assert.ok(await page.$('#placeMenu [data-place="trip"] .ic svg'), 'the trip has its plane');
      await closeMenu(page);
      await page.click('#hero .w3-place');
      await page.waitForSelector('#sheetWrap.open #placesList .prow');
      assert.deepEqual(await texts(page, '#placesList .prow b'), ['My Location', 'Boston']);
      assert.equal(await text(page, '#placesList .prow:nth-child(2) small'), 'Trip · ' + mon(dayN(10)) + ' – ' + mon(dayN(15)), 'the trip\'s days, first departure to the flight home');
      assert.equal(await page.$('#placesList .prow:nth-child(2) .prm'), null, 'no remove: it comes from Travel');
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('wx.places'))), [], 'not saved');
      assert.equal(await page.$('.s-sheet'), null, 'no sign-in sheet');
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'trip.png') });
      await page.click('#placesList .prow:nth-child(2) .pmain');
      await page.waitForFunction(() => (document.querySelector('#hero .w3-place') || {}).textContent?.trim() === 'Boston', null, { timeout: 8000 });
      assert.equal(await picked(page), 'Trip, Boston');
      assert.ok(requests.some(r => /geocoding-api\.open-meteo\.com.*name=Boston/.test(r.url)), 'geocoded the way a search is');
    });
    await step('Trip: no script errors', async () => assert.deepEqual(problems, []));
    await ctx.close();
  }
  {
    const { ctx, page, problems, requests } = await newPage('light');
    await page.goto(BASE + '/weather/');
    await ready(page);
    await step('Trip: signed out, Travel is not asked for and nobody is asked to sign in', async () => {
      await page.click('#hero .w3-place');
      await page.waitForSelector('#sheetWrap.open #placesList .prow');
      assert.deepEqual(await texts(page, '#placesList .prow b'), ['My Location']);
      assert.ok(requests.every(r => !/\/aOS\/api\/layer/.test(r.url)), 'no layer read');
      assert.equal(await page.$('.s-sheet'), null, 'no sign-in sheet');
      assert.deepEqual(await tabs(page), ['Current location, Raleigh']);
    });
    await step('Trip, signed out: no script errors', async () => assert.deepEqual(problems, []));
    await ctx.close();
  }
  for (const [what, answer] of [['no trip ahead', { json: { layers: { travel: { at: Date.now(), data: { bookings: bookings.slice(0, 1) } } } } }], ['no Travel layer', { json: { layers: {} } }], ['the session has ended (401)', { status: 401, json: { error: 'signin' } }]]) {
    const asked = [];
    const { ctx, page, problems } = await newPage('light', { seed: { 'aos.seen': JSON.stringify({ weather: '999' }), 'aos.session': SESSION }, route: layerRoute(answer, asked) });
    await page.goto(BASE + '/weather/');
    await ready(page);
    await step('Trip: signed in, ' + what + ': no Trip place, no error, no sign-in sheet', async () => {
      await page.waitForFunction(() => performance.now() > 1500, null, { timeout: 8000 });   // the layer answer has landed by now
      assert.equal(asked.length, 1, 'the layer was read');
      await page.click('#hero .w3-place');
      await page.waitForSelector('#sheetWrap.open #placesList .prow');
      assert.deepEqual(await texts(page, '#placesList .prow b'), ['My Location']);
      assert.equal(await page.$('.s-sheet'), null, 'no sign-in sheet');
      assert.deepEqual(await tabs(page), ['Current location, Raleigh']);
      assert.equal(await page.$('.msg'), null, 'no error');
      assert.deepEqual(problems, []);
    });
    await ctx.close();
  }
}

await browser.close();
server.close();
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
