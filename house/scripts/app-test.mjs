// Opens Home in its preview (no Home Assistant: the sample readings) at iPhone
// size, light and dark, and checks the basics a change could break: every view
// in the drop-down opens with something in it, the lamps' brightness presets
// (the night moon at 1%, the sun at 100%) work, Away (Home Assistant's house-wide
// Eco flag: the pulsing pill and the two Nest cards' Eco look) comes and goes,
// and nothing errors or trips the
// Content-Security-Policy. Nothing outside the site is reached.
// All of it in both designs (../home/design.js): Vintage, the default, drawn in the Retro look over
// the Vintage sky (held at day, aos.sky), and Standard (Sea glass, design.house = 'glass'). Then
// Settings > Design switches between them at once and keeps the choice, and the old Home Vintage
// address (served from house/, as the deploy does) moves that app's data on the phone over once.
//
// Needs Playwright with Chromium (npm i -g playwright):
//   node house/scripts/app-test.mjs [repo root]
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname);
const SHOTS = process.argv[3] || '';   // optional: a folder for screenshots
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  p = p.replace(/^\/housevintage\//, '/house/');   // the old Home Vintage address: the deploy copies house/ there (news.yml)
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = 'http://localhost:' + server.address().port;

const browser = await chromium.launch();
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('ok - ' + name); }
  catch (e) { console.log('not ok - ' + name + '\n  ' + String(e.message || e).split('\n')[0]); await browser.close(); server.close(); process.exit(1); }
}

// A phone: the walkthrough and any update screen as seen (as on a phone in use), the sky held at day,
// and the design if one is given; or the storage in `seed` instead of the seen list.
async function phone(scheme, { design = null, seed = null, at = '/house/', size = null } = {}) {   // size: [w, h] for a larger screen
  const ctx = await browser.newContext({ viewport: size ? { width: size[0], height: size[1] } : { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: !size, hasTouch: true, colorScheme: scheme, serviceWorkers: 'block' });
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== BASE) return route.abort('internetdisconnected');
    if (u.pathname.includes('/api/')) return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"offline"}' });
    return route.continue();
  });
  await ctx.addInitScript(([design, seed]) => {
    if (sessionStorage.getItem('seeded')) return;   // once: a reload keeps what the page did
    if (seed) for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
    else localStorage.setItem('aos.seen', JSON.stringify({ house: '999' }));
    localStorage.setItem('aos.signin.asked', '1'); localStorage.setItem('aos.sky', 'day');
    if (design) localStorage.setItem('design.house', design);
    sessionStorage.setItem('seeded', '1');
  }, [design, seed]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('script error: ' + e.message));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => { (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI); }));
  await page.goto(BASE + at);
  await page.waitForSelector('#vtop [data-view]');
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const css = (page, sel, props, pseudo) => page.$eval(sel, (e, [props, pseudo]) => { const c = getComputedStyle(e, pseudo || null); return props.map(p => c[p]); }, [props, pseudo]);
const look = page => page.evaluate(() => document.documentElement.dataset.look);
// The colour a script draws: the Office thermostat (heating, in the sample) gives its Heat target its colour
const heatTint = page => page.$eval('#g-fav [data-th="of"] .tb-tg', e => e.style.getPropertyValue('--c').trim());
const HEAT = { vintage: '216,87,42', glass: '255,166,92' };   // burnt orange, or Sea glass's warm peach (T_HC, app.js)

for (const [design, scheme] of [['vintage', 'dark'], ['vintage', 'light'], ['glass', 'dark'], ['glass', 'light']]) {
  const D = design === 'vintage' ? '' : 'Standard ';
  const { ctx, page, errors } = await phone(scheme, { design: design === 'glass' ? 'glass' : null });
  const label = `${D}${scheme}`;

  if (design === 'vintage') await test(`${label}: Vintage by default, in the Retro look: Futura, flat cream or walnut cards over the sky's ground, a mustard sun, a walnut view picker, the Retro colours in the script's drawing`, async () => {
    assert.equal(await look(page), 'vintage');
    assert.equal(await page.evaluate(() => document.getElementById('vintage').media), 'all');
    assert.match((await css(page, 'body', ['fontFamily']))[0], /Futura/);
    const ground = scheme === 'light' ? 'rgb(241, 223, 187)' : 'rgb(74, 57, 30)', card = scheme === 'light' ? 'rgb(251, 245, 233)' : 'rgb(50, 42, 37)';
    assert.equal(await page.evaluate(() => document.documentElement.dataset.sky), 'day', 'the Vintage sky');
    assert.equal((await css(page, 'html', ['backgroundColor']))[0], ground, 'the page is the sky\'s ground');
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg')), '', 'no background colour painted over the sky');
    const [bg, radius, backdrop] = await css(page, '#g-fav .dg[data-th="of"]', ['backgroundColor', 'borderRadius', 'backdropFilter']);
    assert.ok(bg === card && radius === '22px' && (backdrop === 'none' || backdrop === ''), 'a flat card: ' + [bg, radius, backdrop].join(' | '));
    assert.ok(await page.$eval('#g-fav .dg[data-th="of"] .dg-fx', e => getComputedStyle(e).display === 'none'), 'no card sky');
    assert.equal((await css(page, '.ambient i', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'the mustard sun behind the title');
    assert.equal((await css(page, '#vtop', ['backgroundColor'], '::before'))[0], 'rgb(74, 52, 38)', 'the walnut view bar');
    assert.equal(await heatTint(page), HEAT.vintage, 'the Heat target is burnt orange');
    assert.equal(await page.$eval('.bgfx', e => getComputedStyle(e).display), 'none', 'nothing moving behind the page');
    assert.equal(await page.$eval('.bgfx canvas', c => c.hidden), true, 'and the background is not drawn');
    assert.equal(await page.getAttribute(`meta[name="theme-color"][media*="${scheme}"]`, 'content'), scheme === 'light' ? '#F1DFBB' : '#4A391E', 'the bar is the sky\'s ground');
    assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'default');
    assert.match(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /^icon-180\.png/);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `home-vintage-${scheme}.png`) }); }
  });
  else await test(`${label}: Sea glass: the Vintage block off, no sky, the background picked (Bubbles over Temperature), the Sea glass colours in the script's drawing, icon and bars`, async () => {
    assert.equal(await look(page), 'glass');
    assert.equal(await page.evaluate(() => document.getElementById('vintage').media), 'not all');
    assert.ok(!(await page.evaluate(() => document.documentElement.hasAttribute('data-sky'))), 'no sky');
    assert.doesNotMatch((await css(page, 'body', ['fontFamily']))[0], /Futura/);
    const painted = await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg'));
    assert.match(painted, /^#[0-9A-F]{6}$/, 'bg.js paints the page');
    const [r, g, b] = [1, 3, 5].map(i => parseInt(painted.slice(i, i + 2), 16));
    assert.equal((await css(page, 'html', ['backgroundColor']))[0], `rgb(${r}, ${g}, ${b})`, 'the page is that colour');
    assert.equal(await page.getAttribute(`meta[name="theme-color"][media*="${scheme}"]`, 'content'), painted, 'and so is the bar');
    assert.ok(await page.$eval('.ambient', e => getComputedStyle(e).display === 'none'), 'no Vintage sun');
    assert.notEqual(await page.$eval('.bgfx', e => getComputedStyle(e).display), 'none', 'the background shows');
    assert.equal(await page.$eval('.bgfx', e => e.dataset.bg), 'bubbles');
    assert.equal(await page.$eval('.bgfx canvas', c => c.hidden), false, 'Bubbles are drawn');
    assert.equal(await heatTint(page), HEAT.glass, 'the Heat target is Sea glass\'s');
    assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'black-translucent');
    assert.match(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /^icon-glass-180\.png/);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `home-glass-${scheme}.png`) }); }
  });

  await test(`${label}: opens on Favorites, with the lamps' presets`, async () => {
    assert.equal((await page.textContent('#viewName')).trim(), 'Favorites');
    assert.equal(await page.$eval('#vtop [aria-current="page"]', b => b.dataset.view), 'fav', 'Favorites is lit in the bar');
    assert.ok(await page.locator('#g-fav .lp-chips').count() > 0, 'no lamp presets on Favorites');
  });

  await test(`${label}: speakers playing music are in Running Now, each one (grouped ones too), with no big card of their own`, async () => {
    const chips = await page.$$eval('#g-fav .runchip', bs => bs.map(b => b.querySelector('b').textContent + ':' + b.querySelector('span').textContent));
    assert.ok(chips.includes('Kitchen:Playing') && chips.includes('Office:Playing'), 'Kitchen and Office, grouped and playing: ' + chips.join(', '));
    assert.ok(!chips.some(c => /^(Lounge|Arc Sub):/.test(c)), 'not one paused, nor the Arc playing the TV: ' + chips.join(', '));
    assert.equal(await page.locator('#g-fav .mcard').count(), 0, 'no speaker card on Favorites');
    assert.match(await page.textContent('#g-fav .run-h span'), new RegExp('^' + chips.length + '$'));
  });

  await test(`${label}: a Running Now chip opens its card on its own view, and closing it comes back to Favorites`, async () => {
    await page.locator('#g-fav .runchip', { hasText: 'Kitchen' }).first().click();
    await page.waitForSelector('#devWrap.open', { state: 'attached' });
    assert.equal((await page.textContent('#viewName')).trim(), 'Media', 'the card opens on its own view');
    await page.locator('#devWrap button[data-close]').first().click();   // the ✕ (the scrim behind the card is data-close too, and the card covers it)
    await page.waitForFunction(() => !document.querySelector('#devWrap.open'));
    assert.equal((await page.textContent('#viewName')).trim(), 'Favorites', 'closed: back to Favorites');
    assert.equal(await page.$eval('#vtop [aria-current="page"]', b => b.dataset.view), 'fav');
  });

  await test(`${label}: the 1% chip is the night moon and the 100% chip the sun`, async () => {
    const night = page.locator('#g-fav .chip2.night').first(), full = page.locator('#g-fav .chip2.full').first();
    assert.equal(await night.getAttribute('aria-label'), 'Night, 1%');
    assert.equal(await full.getAttribute('aria-label'), 'Full brightness, 100%');
    assert.equal(await night.locator('svg').count(), 1, 'the night chip has no moon');
    await night.click();
    await page.waitForFunction(() => document.querySelector('#g-fav .chip2.night')?.getAttribute('aria-pressed') === 'true');
    await full.click();
    await page.waitForFunction(() => document.querySelector('#g-fav .chip2.full')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await page.locator('#g-fav .chip2.night').first().getAttribute('aria-pressed'), 'false', 'the moon stays lit at 100%');
  });

  await test(`${label}: thermostat cards: the room's temperature leads the header as INSIDE; the outside one has its own icon and word at the foot`, async () => {
    for (const [id, inside] of [['lr', 70], ['of', 67]]) {
      const c = page.locator(`#g-fav [data-th="${id}"]`);
      const inn = c.locator('.tb-in'), out = c.locator('.tb-out');
      assert.equal((await inn.textContent()).replace(/\s+/g, ''), inside + '°Inside', id + ': the room, labelled');
      assert.equal(await inn.getAttribute('aria-label'), 'Inside, ' + inside + ' degrees');
      assert.equal(await inn.locator('small svg').count(), 1, id + ': a house beside INSIDE');
      assert.match((await out.textContent()).replace(/\s+/g, ' ').trim(), /^52° outside$/, id + ': the outside temperature, labelled');
      assert.equal(await out.locator('svg').count(), 1, id + ': its own icon');
      assert.equal(await out.getAttribute('aria-label'), 'Outside, 52 degrees');
      const [fi, fo, ft] = await Promise.all([inn.locator('b'), out.locator('b'), c.locator('.tb-tg b').first()].map(l => l.evaluate(e => parseFloat(getComputedStyle(e).fontSize))));
      assert.ok(fi > fo * 2, id + `: inside (${fi}px) is the bigger reading, outside is ${fo}px`);
      assert.ok(await c.locator('.tb-in').evaluate(e => e.getBoundingClientRect().bottom <= e.closest('.dg').querySelector('.tb-tgs').getBoundingClientRect().top), id + ': inside is above the targets, outside below');
      assert.ok(await c.locator('.tb-in').evaluate(e => e.getBoundingClientRect().top < e.closest('.dg').querySelector('.tb-out').getBoundingClientRect().top));
      assert.equal(await c.locator('.dg-name em').count(), 0, id + ': no small grey inside note beside the name');
    }
    // It follows the room: the reading changes, so does the card.
    await page.evaluate(() => { patchEnt('climate.living_room_living_room', null, { current_temperature: 72 }); render(); });
    assert.equal((await page.locator('#g-fav [data-th="lr"] .tb-in b').textContent()).trim(), '72°');
    await page.evaluate(() => { patchEnt('climate.living_room_living_room', null, { current_temperature: 70 }); render(); });
  });

  await test(`${label}: away from the house: a pulsing pill at the top of Favorites, and the two Nest cards go Eco; back home, all of it clears`, async () => {
    const set = on => page.evaluate(on => { patchEnt('input_boolean.thermostat_eco', on ? 'on' : 'off'); render(); }, on);
    const card = id => page.locator(`#g-fav [data-th="${id}"]`);
    // Home Assistant's flag is off: nothing says away.
    assert.ok(await page.locator('#g-fav .awaypill').isHidden(), 'the pill shows with nobody away');
    assert.equal(await page.locator('#g-fav .alert.eco').count(), 0);
    const skyHome = await card('lr').locator('.dg-sky').evaluate(e => e.style.background);
    // The last person leaves: Home Assistant turns the flag on.
    await set(true);
    const pill = page.locator('#g-fav .awaypill');
    assert.ok(await pill.isVisible(), 'no pill while away');
    assert.equal(await page.$eval('#g-fav', b => b.firstElementChild.classList.contains('awaypill')), true, 'the pill is first in the view, above the energy strip');
    assert.match(await pill.textContent(), /Away from the house/);
    assert.match(await pill.textContent(), /Thermostats in Eco · since /);
    assert.equal(await pill.getAttribute('role'), 'status');
    assert.notEqual(await pill.evaluate(e => getComputedStyle(e).animationName), 'none', 'the pill pulses');
    assert.notEqual(await pill.locator('.away-dot').evaluate(e => getComputedStyle(e, '::after').animationName), 'none', 'and its dot sends out a ring');
    // Both Nest cards: the leaf chip, Eco labels, the Eco sky - and their steppers still work.
    for (const id of ['lr', 'of']) {
      const c = card(id);
      assert.match(await c.locator('.alert.eco').textContent(), /Away · Eco/, id + ': the leaf chip');
      assert.ok(await c.locator('.tb-tg small', { hasText: /eco/i }).count() > 0, id + ': Eco labels on the targets');
      assert.ok(await c.locator('.tb-chev').count() > 0, id + ': the steppers stay, they are ordinary setpoints');
      assert.notEqual(await c.locator('.dg-sky').evaluate(e => e.style.background), skyHome, id + ': the Eco sky');
    }
    assert.ok((await card('lr').locator('.tb-tg small').allTextContents()).join(' ').match(/eco low.*eco high/i), 'two targets: Eco low and Eco high');
    // The Office is heating in the sample, and still reads as Eco: its words say heating, its sky is the moss.
    assert.match(await card('of').locator('.tb-sub').textContent(), /Heating/);
    assert.match(await card('of').locator('.dg-sky').evaluate(e => e.style.background), /rgb\(22, 29, 25\)/, 'the Office card has the Eco sky while it heats');
    // The Windmill has its own Eco: untouched.
    await page.evaluate(() => goView('climate'));
    assert.equal(await page.locator('[data-th="wm"] .alert.eco').count(), 0, 'the Windmill is left alone');
    // The popup says why.
    await page.evaluate(() => openThermo('lr'));
    assert.match(await page.textContent('#thermoWrap .away-note'), /^\s*Away from the house: in Eco until someone arrives\.\s*$/);
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
    await page.evaluate(() => goView('fav'));
    // The line beside Favorites says it too.
    assert.match(await page.textContent('#secSum'), /^Away/);
    // Reduce Motion: the same pill, still.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await pill.evaluate(e => getComputedStyle(e).animationName), 'none', 'the pill is still under Reduce Motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `home-away-${design}-${scheme}.png`) }); }
    // Someone is home: Home Assistant turns the flag off.
    await set(false);
    assert.ok(await pill.isHidden(), 'the pill stays after someone is home');
    assert.equal(await page.locator('.alert.eco').count(), 0, 'a leaf chip stays');
    assert.equal(await card('lr').locator('.dg-sky').evaluate(e => e.style.background), skyHome, 'the sky is back to the room\'s');
  });

  await test(`${label}: Vacation: a switch in a Nest's popup, not on the card; on, both Nest cards say so; the Windmill's popup has none`, async () => {
    const card = id => page.locator(`#g-fav [data-th="${id}"]`);
    assert.equal(await page.locator('#g-fav .alert.vac').count(), 0, 'no vacation chip while it is off');
    assert.equal(await card('lr').locator('[data-a="tvac"]').count(), 0, 'the switch is not on the card');
    await page.evaluate(() => openThermo('lr'));
    const sw = page.locator('#thermoWrap [data-s="vac"] [data-a="tvac"]');
    assert.ok(await sw.isVisible(), 'the popup has the Vacation switch');
    assert.equal(await sw.getAttribute('aria-checked'), 'false');
    assert.match(await page.textContent('#thermoWrap [data-s="vacWrap"] .tnote'), /55° heat and 85° cool/);
    await sw.click();
    await page.waitForFunction(() => document.querySelector('#thermoWrap [data-a="tvac"]')?.getAttribute('aria-checked') === 'true');
    assert.equal(await page.evaluate(() => (ents['input_boolean.thermostat_vacation'] || {}).state), 'on', 'Home Assistant\'s flag is turned on');
    if (SHOTS) { await sw.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SHOTS, `home-vacation-${design}-${scheme}.png`) }); }
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
    for (const id of ['lr', 'of']) assert.match(await card(id).locator('.alert.vac').textContent(), /Vacation · 55–85°/, id + ': the chip');
    await page.evaluate(() => openThermo('wm'));
    assert.ok(await page.locator('#thermoWrap [data-s="vacWrap"]').isHidden(), 'no Vacation for the Windmill');
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
    // Off again, from the Office's popup: it is one switch for the house.
    await page.evaluate(() => openThermo('of'));
    assert.equal(await sw.getAttribute('aria-checked'), 'true', 'the Office shows the same switch, on');
    await sw.click();
    await page.waitForFunction(() => document.querySelector('#thermoWrap [data-a="tvac"]')?.getAttribute('aria-checked') === 'false');
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
    assert.equal(await page.locator('#g-fav .alert.vac').count(), 0, 'the chips go');
  });

  await test(`${label}: Schedule: Home Assistant's steps in the popup, the one under way lit, following its profile helper as it moves; Vacation pauses it`, async () => {
    const steps = page.locator('#thermoWrap [data-sched] .sstep');
    const now = () => page.locator('#thermoWrap [data-sched] .sstep.now .st-a').textContent();
    await page.evaluate(() => openThermo('lr'));
    assert.equal(await steps.count(), 6, 'morning, day, evening, night, then Eco and Vacation');
    assert.match(await page.locator('#thermoWrap [data-sched]').textContent(), /Morning[\s\S]*70–78°[\s\S]*Day · Mon–Fri[\s\S]*68–80°[\s\S]*Evening[\s\S]*Goodnight[\s\S]*Night[\s\S]*64–82°/);
    // The step under way is the helper's, and moves when Home Assistant moves it.
    for (const [ph, word] of [['evening', /^Evening/], ['night', /^Night/], ['morning', /^Morning/]]) {
      await page.evaluate(ph => { patchEnt('input_select.thermostat_lr_phase', ph); render(); }, ph);
      assert.match(await now(), word, ph + ' is lit');
      assert.equal(await page.locator('#thermoWrap [data-sched] .sstep.now').count(), 1, 'one step lit');
      assert.equal((await page.locator('#thermoWrap [data-sched] .sstep.now .st-tag').textContent()).trim().toLowerCase(), 'now');
    }
    // After the evening, the next step is Goodnight's.
    await page.evaluate(() => { patchEnt('input_select.thermostat_lr_phase', 'evening'); render(); });
    assert.match(await page.locator('#thermoWrap [data-sched] .sstep.next .st-tag').textContent(), /goodnight/i);
    // Vacation in front of it: Vacation lit, the evening paused, and a line saying so.
    await page.evaluate(() => { patchEnt('input_boolean.thermostat_vacation', 'on'); render(); });
    assert.match(await now(), /^Vacation/);
    assert.match(await page.locator('#thermoWrap [data-sched] .sstep.paused .st-a').textContent(), /^Evening/);
    assert.match(await page.textContent('#thermoWrap .sched-why'), /Vacation is on[\s\S]*paused/);
    if (SHOTS) { await page.locator('#thermoWrap [data-sched]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SHOTS, `home-schedule-${design}-${scheme}.png`) }); }
    await page.evaluate(() => { patchEnt('input_boolean.thermostat_vacation', 'off'); render(); });
    assert.match(await now(), /^Evening/, 'back on the schedule');
    assert.equal(await page.locator('#thermoWrap .sched-why').count(), 0);
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
    // The Office's own three steps; the Windmill has none.
    await page.evaluate(() => openThermo('of'));
    assert.equal(await steps.count(), 5, 'morning, evening, night, Eco, Vacation');
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
    await page.evaluate(() => openThermo('wm'));
    assert.equal(await page.locator('#thermoWrap [data-sched]').count(), 0);
    await page.evaluate(() => { document.querySelector('#thermoWrap [data-close]')?.click(); });
  });

  await test(`${label}: Lights: a Vacation lighting switch under All on | All off, with what it is doing; Home Assistant's flag on and off`, async () => {
    await page.evaluate(() => goView('lights'));
    const row = page.locator('#g-lights [data-dv="lights:vac"] [data-a="vac"]');
    assert.ok(await row.isVisible(), 'the switch is on the Lights view');
    assert.ok(await page.$eval('#g-lights [data-dv="lights:vac"]', el => el.previousElementSibling.classList.contains('hsplit')), 'right under the whole-house pill');
    assert.equal(await row.getAttribute('aria-checked'), 'false');
    assert.match(await row.textContent(), /Vacation lighting[\s\S]*as if someone is home/);
    await row.click();
    await page.waitForFunction(() => document.querySelector('#g-lights [data-a="vac"]')?.getAttribute('aria-checked') === 'true');
    assert.equal(await page.evaluate(() => ents['input_boolean.vacation_lighting'].state), 'on', 'Home Assistant\'s flag is turned on');
    // What it says follows who is home.
    await page.evaluate(() => { patchEnt('person.tomallison24', 'not_home'); patchEnt('person.elena', 'not_home'); render(); });
    assert.match(await row.textContent(), /running the lights until someone is home/);
    await page.evaluate(() => { patchEnt('person.elena', 'home'); render(); });
    assert.match(await row.textContent(), /starts when everyone has left/);
    if (SHOTS) { await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SHOTS, `home-vaclights-${design}-${scheme}.png`) }); }
    // Home Assistant turning it off (someone is home) shows at once.
    await page.evaluate(() => { patchEnt('input_boolean.vacation_lighting', 'off'); render(); });
    assert.equal(await row.getAttribute('aria-checked'), 'false');
    await row.click();
    await page.waitForFunction(() => document.querySelector('#g-lights [data-a="vac"]')?.getAttribute('aria-checked') === 'true');
    await row.click();
    await page.waitForFunction(() => document.querySelector('#g-lights [data-a="vac"]')?.getAttribute('aria-checked') === 'false');
    await page.evaluate(() => goView('fav'));
  });

  await test(`${label}: every view in the bar at the bottom opens in one tap, with something in it`, async () => {
    const ids = await page.$$eval('#vtop [data-view]', els => els.map(e => e.dataset.view));
    assert.ok(['fav', 'climate', 'lights', 'media', 'security', 'around', 'autos'].every(id => ids.includes(id)), 'views in the bar: ' + ids.join());
    for (const id of ids) {
      await page.click(`#vtop [data-view="${id}"]`);
      await page.waitForFunction(id => { const b = document.getElementById('g-' + id); return b && !b.hidden; }, id);
      const shown = await page.$eval('#g-' + id, b => b.children.length && b.getBoundingClientRect().height > 50);
      assert.ok(shown, `the ${id} view is empty`);
      assert.equal(await page.$eval('#vtop [aria-current="page"]', b => b.dataset.view), id, 'the one you are on is marked');
    }
    await page.click('#vtop [data-view="fav"]');
  });

  await test(`${label}: the gear opens Settings, titled Settings with a Done tick, and the sub-views get a Close cross`, async () => {
    assert.equal(await page.getAttribute('#gear', 'aria-label'), 'Settings', 'the gear is labelled Settings');
    await page.click('#gear');
    await page.waitForFunction(() => document.getElementById('sheetWrap').classList.contains('open'));
    assert.equal((await page.textContent('#sheetTitle')).trim(), 'Settings');
    // the connect form and the sub-views (PIN, Share, Join, Devices with access) are the shared rows too
    assert.deepEqual(await page.$$eval('#sheetWrap .sheet-body :is(button, input)', els => els.filter(e => !e.closest('.st-sec')).map(e => e.id || e.outerHTML.slice(0, 60))), [], 'every control in a shared section');
    assert.ok(await page.isVisible('#haForm .st-input #haUrl') && await page.isVisible('#haForm .st-input #haToken'), 'the address and token are shared input rows');
    assert.equal(await page.$eval('#haConnect', b => b.type), 'submit', 'Connect sends the form');
    assert.equal(await page.getAttribute('#sheetClose', 'aria-label'), 'Done');
    assert.ok(await page.$('#sheetClose.okbtn'), 'the Done tick is the main button');
    assert.ok(await page.$('#sheetWrap .st-lbl'), 'labelled sections');
    assert.equal((await page.textContent('#sheetWrap .sheet-body .st-lbl')).trim(), 'Design', 'Design is the first section');
    assert.ok(await page.isVisible('#designBox [data-design="vintage"]') && await page.isVisible('#designBox [data-design="glass"]'), 'its two rows');
    assert.equal(await page.getAttribute(`#designBox [data-design="${design}"]`, 'aria-checked'), 'true', 'the design in use is ticked');
    assert.equal(await page.locator('#designBlock .help').count(), 0, 'no note under Design');
    assert.equal(await page.isVisible('#custBlock'), design === 'glass', 'Background is Standard\'s only');
    await page.click('#sheetClose'); await page.waitForTimeout(500);
    assert.ok(!(await page.evaluate(() => document.getElementById('sheetWrap').classList.contains('open'))), 'Done closes it');
  });

  await test(`${label}: no script errors, nothing blocked by the page's policy`, async () => {
    const csp = await page.evaluate(() => window.__csp || []);
    assert.deepEqual([...errors, ...csp.map(c => 'blocked: ' + c)], []);
  });
  await ctx.close();
}

{ // Settings > Design: Vintage, then Standard and back, at once (the script's colours and the background too), kept across a reload
  const { ctx, page, errors } = await phone('light');
  await test('Design: Settings shows Vintage picked; Standard at once, with the sheet still open', async () => {
    await page.click('#gear'); await page.waitForTimeout(500);
    assert.equal(await page.getAttribute('#designBox [data-design="vintage"]', 'aria-checked'), 'true');
    assert.equal(await page.getAttribute('#designBox [data-design="glass"]', 'aria-checked'), 'false');
    await page.click('#designBox [data-design="glass"]'); await page.waitForTimeout(300);
    assert.equal(await look(page), 'glass');
    assert.equal(await page.getAttribute('#designBox [data-design="glass"]', 'aria-checked'), 'true');
    assert.ok(await page.evaluate(() => document.getElementById('sheetWrap').classList.contains('open')), 'Settings stays open');
    assert.ok(await page.isVisible('#custBlock'), 'Background appears');
    assert.equal(await heatTint(page), HEAT.glass, 'the cards are drawn again in Sea glass');
    assert.match(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg')), /^#/, 'the background colour is painted');
    assert.equal(await page.$eval('.bgfx canvas', c => c.hidden), false, 'and the movement drawn');
    assert.ok(!(await page.evaluate(() => document.documentElement.hasAttribute('data-sky'))), 'no sky');
  });
  await test('Design: Standard is kept across a reload', async () => {
    await page.reload(); await page.waitForSelector('#vtop [data-view]'); await page.waitForTimeout(800);
    assert.equal(await look(page), 'glass');
    assert.equal(await page.evaluate(() => localStorage.getItem('design.house')), 'glass');
  });
  await test('Design: back to Vintage at once (the sky, the Retro colours, nothing painted over it), kept', async () => {
    await page.click('#gear'); await page.waitForTimeout(500);
    await page.click('#designBox [data-design="vintage"]'); await page.waitForTimeout(300);
    assert.equal(await look(page), 'vintage');
    assert.equal(await heatTint(page), HEAT.vintage);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg')), '');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.sky), 'day');
    assert.equal(await page.$eval('.bgfx canvas', c => c.hidden), true);
    assert.ok(!(await page.isVisible('#custBlock')), 'Background hides');
    await page.reload(); await page.waitForSelector('#vtop [data-view]'); await page.waitForTimeout(800);
    assert.equal(await look(page), 'vintage');
    assert.equal(await page.evaluate(() => localStorage.getItem('design.house')), 'vintage');
  });
  await test('Design: no script errors', async () => { assert.deepEqual(errors, []); });
  await ctx.close();
}

{ // the old Home Vintage app, on a phone that added it: its address opens Home, with its data moved over once
  const seed = { 'aos.seen': JSON.stringify({ housevintage: '1.3' }), 'housev.bg': '"ripples"', 'housev.tone': '"slate"', 'housev.toneV': '2' };
  const { ctx, page, errors } = await phone('light', { seed, at: '/housevintage/' });
  await test('old address: Home Vintage\'s data is now Home\'s (its background, Slate and Ripples, is the one kept for Standard)', async () => {
    const got = await page.evaluate(() => ({ bg: localStorage.getItem('house.bg'), tone: localStorage.getItem('house.tone'), drawn: document.querySelector('.bgfx').dataset.bg, label: document.getElementById('custBgV').textContent }));
    assert.deepEqual(got, { bg: '"ripples"', tone: '"slate"', drawn: 'ripples', label: 'Slate · Ripples' });
  });
  await test('old address: what it had seen carries over, nothing old is deleted, and it is in Vintage', async () => {
    const got = await page.evaluate(() => ({ seen: JSON.parse(localStorage.getItem('aos.seen') || '{}'), old: localStorage.getItem('housev.bg'), look: document.documentElement.dataset.look }));
    assert.equal(got.seen.house, '1.3');
    assert.equal(got.old, '"ripples"');
    assert.equal(got.look, 'vintage');
  });
  await test('old address: moved once only', async () => {
    await page.evaluate(() => localStorage.setItem('housev.bg', '"aurora"'));
    await page.reload(); await page.waitForSelector('#vtop [data-view]'); await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => localStorage.getItem('house.bg')), '"ripples"');
  });
  await test('old address: no script errors', async () => { assert.deepEqual(errors, []); });
  await ctx.close();
}
{ // a share link (#join=) on a phone with nothing saved: the address sealed inside it is shown first, and nothing is sent until Join is tapped again
  const { ctx, page, errors } = await phone('light');
  const CODE = 'ABCDEFGHJK';
  const blob = await page.evaluate(code => SHARE.seal({ v: 1, u: 'https://ha.example', t: 'share-token', x: Date.now() + 5 * 60000 }, code), CODE);
  let sockets = 0;
  await page.routeWebSocket(/ha\.example/, () => { sockets++; });   // a stand-in: counts the connections, answers nothing
  await page.evaluate(b => { location.hash = '#join=' + b; }, blob);   // then opened again with it: a hash alone is no new page
  await page.reload();
  await page.waitForSelector('#vJoin:not([hidden])');
  await test('join link: the Join sheet opens, the link is out of the address bar, nothing is saved or sent yet', async () => {
    assert.equal(await page.evaluate(() => location.hash), '');
    assert.equal(await page.textContent('#jnFrom'), 'Enter the code they told you.');
    assert.equal(await page.evaluate(() => localStorage.getItem('house.ha')), null);
    assert.equal(sockets, 0);
  });
  await test('join link: the first Join shows the address it would connect to, and still sends nothing', async () => {
    await page.fill('#jnCode', CODE.slice(0, 5) + ' ' + CODE.slice(5));
    await page.click('#jnGo');
    await page.waitForFunction(() => /ha\.example/.test(document.getElementById('jnStatus').textContent));
    assert.equal(await page.textContent('#jnStatus'), 'This link joins https://ha.example. Tap Join again if that is your Home Assistant.');
    assert.equal(await page.$eval('#jnStatus', e => e.className), 'status', 'a notice, not an error');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => localStorage.getItem('house.ha')), null);
    assert.equal(sockets, 0);
    assert.equal(await page.$eval('#jnGo', e => e.disabled), false);
  });
  await test('join link: a changed code starts over', async () => {
    await page.fill('#jnCode', CODE.slice(0, 9) + '2');
    assert.equal(await page.textContent('#jnStatus'), '');
    await page.click('#jnGo');
    await page.waitForFunction(() => document.getElementById('jnStatus').textContent !== '');
    assert.equal(await page.textContent('#jnStatus'), "That code doesn't match this link.");
    await page.fill('#jnCode', CODE);
    await page.click('#jnGo');
    await page.waitForFunction(() => /ha\.example/.test(document.getElementById('jnStatus').textContent));
    assert.equal(sockets, 0, 'the address is shown again first');
  });
  await test('join link: the second Join connects to it with the shared token', async () => {
    await page.click('#jnGo');
    await page.waitForFunction(() => localStorage.getItem('house.ha'));
    assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('house.ha'))), { url: 'https://ha.example', token: 'share-token', swap: 'This device' });
    await page.waitForTimeout(800);
    assert.equal(sockets, 1);
    assert.equal(await page.$eval('#jnGo', e => e.disabled), true);
  });
  await test('join link: no script errors', async () => { assert.deepEqual(errors, []); });
  await ctx.close();
}
{ // Favorites: no camera cards; the Yard camera's pause under the automations, as its Security card's
  const { ctx, page, errors } = await phone('dark');
  await test('Favorites: no camera cards, the Yard camera\'s pause under the automations', async () => {
    assert.equal(await page.locator('#g-fav .camcard').count(), 0);
    assert.match(await page.textContent('#g-fav [data-r="yard"]'), /Yard camera\s*Pause motion/);
    assert.deepEqual(await page.$$eval('#g-fav [data-r="yard"] .chip2', b => b.map(x => x.textContent)), ['30m', '1h', '2h', '4h']);
  });
  await test('Favorites: a pause chip pauses the Yard camera, shown here and on its Security card', async () => {
    await page.click('#g-fav [data-r="yard"] .chip2[data-v="60"]');
    await page.waitForFunction(() => /Paused · 60m/.test(document.querySelector('#g-fav [data-r="yard"]').textContent));
    assert.equal(await page.getAttribute('#g-fav [data-r="yard"] .chip2[data-v="60"]', 'aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => val('switch.yard_camera_motion_detection')), 'off');
    assert.equal(await page.getAttribute('[data-dv="cams:yard"] .campause .chip2[data-v="60"]', 'aria-pressed'), 'true');
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{ // Favorites: an automation's name has room for its descenders (Futura's g and p were cut off at line-height 1.15)
  const { ctx, page, errors } = await phone('dark', { design: 'vintage' });
  await test('Favorites: automation names leave room below the letters', async () => {
    const [lh, fs, pb] = await css(page, '#g-fav .ag-name', ['lineHeight', 'fontSize', 'paddingBottom']);
    assert.ok(parseFloat(lh) / parseFloat(fs) >= 1.25 && parseFloat(pb) >= 2, `line-height ${lh}, font-size ${fs}, padding-bottom ${pb}`);
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{ // Pearl (home/pearl.js, the rules in aOS/scripts/looks.mjs): you see where each section starts. Each section's title
  // in a line of light, a stub before it, the old hairline above it gone; the cards keep their hairlines and stay where
  // Home puts them (no rail, no dots: tried and taken out). Night and day.
  for (const scheme of ['dark', 'light']) {
    const { ctx, page, errors } = await phone(scheme, { design: 'layers' });
    await test(`Pearl, ${scheme}: Favorites' sections each start with their title in a line of light; the cards keep their hairlines, where Home puts them`, async () => {
      assert.equal(await look(page), 'layers');
      assert.ok(await page.evaluate(() => window.aosPearl.sections()) >= 3, 'Automations, Thermostats and Lights are drawn');
      const r = await page.evaluate(() => {
        const out = {};
        for (const h of document.querySelectorAll('#g-fav .vsec-h')) {
          const name = h.textContent.trim(), k = h.dataset.plDraw, ps = k && getComputedStyle(h, k === 'b' ? '::before' : '::after');
          const hr = h.getBoundingClientRect(), cs = getComputedStyle(h), bx = hr.left + parseFloat(cs.borderLeftWidth) + parseFloat(h.style.getPropertyValue('--pl-x'));
          const by = hr.top + parseFloat(cs.borderTopWidth) + parseFloat(h.style.getPropertyValue('--pl-y'));
          const span = h.querySelector('span'), sr = span.getBoundingClientRect();
          out[name] = { k, content: ps && ps.content, pos: ps && ps.position, image: ps && ps.backgroundImage, h: ps && ps.height, bg: h.style.getPropertyValue('--pl-bg'),
            stub: bx, mid: by + 9, title: [sr.left, sr.right, sr.top + sr.height / 2], font: getComputedStyle(span).fontFamily, weight: getComputedStyle(span).fontWeight, hairline: cs.borderImageSource };
        }
        const dg = [...document.querySelectorAll('#g-fav .fcards > .dg')];
        out.cards = { moved: dg.concat([...document.querySelectorAll('#g-fav .lpills > .lpw')]).some(e => e.hasAttribute('data-pl-shift') || e.hasAttribute('data-pl-on')), hairline: getComputedStyle(dg[1]).borderImageSource };
        return out;
      });
      for (const name of ['Automations', 'Thermostats', 'Lights']) {
        const x = r[name]; assert.ok(x, name + ' is a section');
        assert.ok(x.k && x.content === '""' && x.pos === 'absolute', `${name}: drawn by its title's own pseudo-element: ${JSON.stringify([x.k, x.content, x.pos])}`);
        assert.match(x.image, /linear-gradient/, name + ': its line of light');
        assert.doesNotMatch(x.bg, /radial-gradient/, name + ': no dots');
        assert.equal(x.h, '18px', name + ': only the line, no rail down the section');
        assert.ok(Math.abs(x.mid - x.title[2]) < 1.5, `${name}: the line through the middle of its title (${x.mid} vs ${x.title[2]})`);
        assert.ok(x.title[0] - x.stub >= 22, `${name}: the title sits after its stub (${x.title[0]} vs ${x.stub})`);
        assert.match(x.font, /Unbounded/, name + ': its title in Unbounded');
        assert.equal(x.weight, '500', name + ': its title in Unbounded Medium');
        assert.equal(x.hairline, 'none', name + ': no hairline above it any more');
      }
      for (const name of ['Thermostats', 'Lights']) assert.ok(Math.abs(r[name].stub - r.Automations.stub) < 0.5, 'every stub starts at the same place');
      assert.ok(await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some(f => f.family.replace(/"/g, '') === 'Unbounded' && f.weight === '500' && f.status === 'loaded'); }), 'Unbounded Medium is loaded, from ../home/fonts');
      assert.equal(r.cards.moved, false, 'the cards stay where Home puts them');
      assert.match(r.cards.hairline, /gradient/, 'two thermostats still parted by their hairline');
      assert.deepEqual(errors, []);
    });
    if (scheme === 'dark') await test('Pearl: a section added, and it gets its line: measured again when the page changes', async () => {
      await page.evaluate(() => { const h = [...document.querySelectorAll('#g-fav .vsec-h')].pop(), c = h.cloneNode(true); c.removeAttribute('style'); for (const k of [...c.attributes]) if (k.name.startsWith('data-pl')) c.removeAttribute(k.name); c.querySelector('span').textContent = 'More'; c.dataset.test = 'added'; h.parentElement.append(c); });
      await page.waitForTimeout(700);
      const added = await page.evaluate(() => { const c = document.querySelector('[data-test="added"]'); return [c.dataset.plDraw || '', c.style.getPropertyValue('--pl-bg')]; });
      assert.ok(added[0] && /linear-gradient/.test(added[1]), 'the new title is drawn: ' + JSON.stringify(added));
    });
    await ctx.close();
  }
  { // and only in Pearl: in Vintage nothing is drawn or moved
    const { ctx, page } = await phone('dark');
    await test('Vintage: no line, and the titles where Home puts them', async () => {
      assert.equal(await look(page), 'vintage');
      const r = await page.evaluate(() => [...document.querySelectorAll('#g-fav .vsec-h')].map(h => [getComputedStyle(h, '::before').content, getComputedStyle(h, '::after').content, h.hasAttribute('data-pl-draw'), getComputedStyle(h.querySelector('span')).fontFamily]));
      for (const [b, a, drawn, font] of r) { assert.ok(b === 'none' && a === 'none' && !drawn, JSON.stringify([b, a, drawn])); assert.doesNotMatch(font, /Unbounded/); }
    });
    await ctx.close();
  }
}

{ // Lights: the TV strip sits in Living Room, not Lounge (as on the Signal dashboard)
  const { ctx, page, errors } = await phone('dark');
  await test('Lights: the TV Strip is in Living Room, not Lounge', async () => {
    await page.click('#vtop [data-view="lights"]'); await page.waitForTimeout(400);
    await page.click('#g-lights [data-room="living"] [data-a="fold"]');
    await page.click('#g-lights [data-room="lounge"] [data-a="fold"]');
    await page.waitForTimeout(700);
    const strip = 'lights:light.tian_hao_rgbdeng_dai_kong_zhi_qi_wifi';
    const room = await page.$eval(`#g-lights .lp[data-dv="${strip}"]`, e => e.closest('[data-room]')?.dataset.room);
    assert.equal(room, 'living');
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{ // Lights: a room's All lights pill sets every light in it that dims (not the Fireplace), and reads their average
  const { ctx, page, errors } = await phone('dark');
  await test('Lights: a room\'s All lights pill sets every light in it that dims, at once', async () => {
    await page.click('#vtop [data-view="lights"]'); await page.waitForTimeout(400);
    await page.click('#g-lights [data-room="living"] [data-a="fold"]'); await page.waitForTimeout(700);
    const all = '[data-dv="lights:dim/living"]';
    assert.ok(await page.$eval(all, e => e.closest('.lpills').firstElementChild.contains(e)), 'first in the drawer');
    assert.match(await page.textContent(all + ' .lp-val'), /^3 of 4 · \d+%$/, 'the sample: three of the four dimmable lights on');
    await page.click(all + ' .chip2[data-v="25"]');
    await page.waitForFunction(s => document.querySelector(s + ' .lp-val')?.textContent === '25%', all, { timeout: 5000 });
    const ids = ['light.floor_lamps', 'light.morocco', 'light.spotlight', 'light.tian_hao_rgbdeng_dai_kong_zhi_qi_wifi'];
    assert.deepEqual(await page.evaluate(ids => ids.map(id => [val(id), Math.round(attr(id, 'brightness') / 2.55)]), ids), ids.map(() => ['on', 25]));
    assert.equal(await page.evaluate(() => val('light.living_room_fireplace_lights_socket')), 'on', 'the Fireplace (on/off only) is left as it was');
    assert.equal(await page.getAttribute(all + ' .chip2[data-v="25"]', 'aria-pressed'), 'true');
    for (const r of ['lounge', 'kitchen', 'outdoor']) assert.equal(await page.locator(`[data-dv="lights:dim/${r}"]`).count(), 1, r + ' has one');
    for (const r of ['sofia', 'md']) assert.equal(await page.locator(`[data-dv="lights:dim/${r}"]`).count(), 0, r + ': one light, no All lights pill');
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{ // Cameras: a low battery shows on the camera's still, as on the Signal dashboard
  const { ctx, page, errors } = await phone('dark');
  await test('Cameras: a low battery shows on its still', async () => {
    // the sample: the Living Room camera's battery is low, the others are fine
    assert.match(await page.textContent('[data-dv="cams:living_room"] .snap .cbatt'), /Low battery/);
    for (const k of ['yard', 'garage', 'kitchen']) assert.equal(await page.locator(`[data-dv="cams:${k}"] .snap .cbatt`).count(), 0, k);
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{ // Air purifiers: in Heat, the heat target is on the card beside the speed, no need to open it
  const { ctx, page, errors } = await phone('dark');
  await test('Air purifiers: a Dyson in Heat has Heat to on its card (and + raises it); one not in Heat has none', async () => {
    await page.click('#vtop [data-view="climate"]'); await page.waitForTimeout(400);
    // the sample: Olivia's is heating to 72, Sofia's is on fan (cool), M&D's is off
    const heat = id => `[data-dv="dyson:${id}"]:not(.sheet) [data-r="heat"]`;
    assert.ok(await page.isVisible(heat('olivia')), "Olivia's shows its heat target");
    assert.match(await page.textContent(heat('olivia')), /Heat to\s*72°/);
    assert.ok(await page.isVisible(`[data-dv="dyson:olivia"]:not(.sheet) [data-r="tgt"] [data-a="spd"]`), 'and keeps its speed');
    for (const k of ['sofia', 'md']) assert.ok(!(await page.isVisible(heat(k))), k + ' is not in Heat');
    await page.click(`${heat('olivia')} [data-a="hstep"][data-v="1"]`); await page.waitForTimeout(200);
    assert.match(await page.textContent(heat('olivia')), /73°/);
    assert.equal(await page.locator('.sheet[data-dv^="dyson:"]').count(), 0, 'the card did not open');
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{ // never side to side: something a real device draws wider than the phone (a long name in a row that doesn't shrink) can't make the page slide sideways
  const { ctx, page, errors } = await phone('light');
  await test('a device drawn wider than the phone: the page still never scrolls sideways', async () => {
    await page.evaluate(() => { const row = document.createElement('div'); row.id = 'wide'; row.style.cssText = 'display:flex;width:max-content;white-space:nowrap'; row.textContent = 'Living Room Ceiling Lights Group (Hue, all six bulbs, including the reading lamp by the window)'.repeat(3); document.querySelector('main').append(row); });
    await page.waitForTimeout(100);
    assert.ok(await page.$eval('#wide', e => e.getBoundingClientRect().right > innerWidth), 'the row is wider than the phone');
    assert.equal(await page.$eval('main', e => getComputedStyle(e).overflowX), 'clip');
    assert.deepEqual(await page.evaluate(() => { scrollTo(400, scrollY); const x = scrollX; return [document.documentElement.scrollWidth <= innerWidth, document.body.scrollWidth <= innerWidth, x]; }), [true, true, 0]);
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
// a larger screen: every view in a bar at the top, the one you're on marked; a phone has the same bar, icons alone, at the bottom
for (const [size, design] of [[[1024, 768], 'glass'], [[744, 1133], 'vintage']]) {
  const { ctx, page } = await phone('dark', { design, size });
  await test(`the view bar at the top on a ${size[0]}-wide screen (${design})`, async () => {
    assert.ok(await page.isVisible('#vtop') && await page.$eval('#vtop', n => n.getBoundingClientRect().top < 80), 'the bar is at the top');
    const names = await page.$$eval('#vtop [data-view]', bs => bs.map(b => b.textContent.trim()));
    assert.ok(names.length >= 6 && names[0] === 'Favorites' && names.includes('Lights'), names.join());
    assert.equal(await page.$eval('#vtop [aria-current="page"]', b => b.dataset.view), 'fav');
    const fits = await page.$eval('#vtop', n => n.scrollWidth <= n.clientWidth + 1 && n.getBoundingClientRect().right <= innerWidth);
    assert.ok(fits, 'every view fits across the screen');
    await page.click('#vtop [data-view="lights"]'); await page.waitForTimeout(300);
    assert.equal(await page.textContent('#viewName'), 'Lights');
    assert.equal(await page.$eval('#vtop [aria-current="page"]', b => b.dataset.view), 'lights');
    assert.ok(await page.isVisible('#g-lights') && !(await page.isVisible('#g-fav')), 'Lights is shown, Favorites is not');
    // the slider: one lit pill that slides across to the view you tapped, and ends under it
    await page.waitForTimeout(500);
    const sl = await page.evaluate(() => { const t = document.querySelector('#vtop .vt-thumb'), c = document.querySelector('#vtop [aria-current]'), m = new DOMMatrix(getComputedStyle(t).transform);
      return { on: t.classList.contains('on'), x: Math.round(m.m41), w: Math.round(parseFloat(t.style.width)), cx: c.offsetLeft, cw: c.offsetWidth, moves: /transform/.test(getComputedStyle(t).transitionProperty) }; });
    assert.ok(sl.on && Math.abs(sl.x - sl.cx) <= 1 && Math.abs(sl.w - sl.cw) <= 1, 'the slider sits under Lights: ' + JSON.stringify(sl));
    assert.ok(sl.moves, 'the slider slides (a transition on its transform)');
    await page.evaluate(() => scrollTo(0, 600)); await page.waitForTimeout(200);
    assert.ok(await page.$eval('#vtop', n => n.getBoundingClientRect().top >= 0 && n.getBoundingClientRect().top < 40), 'it stays at the top as you scroll');
  });
  await ctx.close();
}
{
  const { ctx, page, errors } = await phone('dark');
  await test('Lights: every light that dims has the brightness presets on its pill, one tap each; the popup has the slider alone', async () => {
    await page.click('#vtop [data-view="lights"]'); await page.waitForTimeout(400);
    await page.click('#g-lights [data-room="lounge"] [data-a="fold"]');
    await page.click('#g-lights [data-room="living"] [data-a="fold"]');
    await page.waitForTimeout(700);
    const pills = await page.$$eval('#g-lights .lp[data-dv^="lights:light."]', ps => ps.map(p => ({ id: p.dataset.dv, onoff: p.classList.contains('onoff'), chips: p.querySelectorAll('.lp-chips .chip2').length })));
    assert.ok(pills.length >= 10, 'every light has a pill: ' + pills.length);
    assert.ok(pills.filter(p => !p.onoff).every(p => p.chips === 5), 'five presets on each light that dims: ' + JSON.stringify(pills.filter(p => p.chips !== 5)));
    assert.deepEqual(pills.filter(p => p.onoff).map(p => [p.id, p.chips]), [['lights:light.living_room_fireplace_lights_socket', 0]], 'the Fireplace is on / off only: no presets');
    const side = '#g-lights .lp[data-dv="lights:light.side_lamps"]';
    await page.click(side + ' .chip2[data-v="50"]');
    await page.waitForFunction(s => document.querySelector(s + ' .lp-val')?.textContent === '50%', side, { timeout: 5000 });
    assert.equal(await page.getAttribute(side + ' .chip2[data-v="50"]', 'aria-pressed'), 'true');
    assert.ok(!(await page.isVisible('#devWrap.open')), 'a preset sets the light without opening its popup');
    await page.click(side + ' .lp-name');
    await page.waitForSelector('#devWrap.open', { state: 'attached' });
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#devWrap.open .chip2').count(), 0, 'no presets in the popup');
    assert.ok(await page.locator('#devWrap.open input[type="range"]').count() > 0, 'its slider is still there');
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
{
  const { ctx, page } = await phone('dark');
  await test('a phone: the views are a floating bar of icons at the bottom, one tap each, each named for VoiceOver, hidden under a popup', async () => {
    const bar = await page.$eval('#vtop', n => { const r = n.getBoundingClientRect(); return { pos: getComputedStyle(n).position, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right }; });
    assert.ok(bar.pos === 'fixed' && bar.bottom >= 0 && bar.bottom < 40 && bar.left >= 8 && bar.right >= 8, 'floating at the bottom, inside the screen: ' + JSON.stringify(bar));
    const btns = await page.$$eval('#vtop [data-view]', bs => bs.map(b => ({ label: b.getAttribute('aria-label'), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, name: b.querySelector('.vt-n').getBoundingClientRect().width })));
    assert.ok(btns.length >= 7 && btns.every(b => b.label && b.w >= 44 && b.h >= 44 && b.name <= 1), 'icons alone, 44 points or more, each with its name read out: ' + JSON.stringify(btns));
    assert.ok(await page.$eval('#vtop', n => n.scrollWidth <= n.clientWidth + 1), 'every view fits without scrolling');
    await page.click('#vtop [data-view="media"]'); await page.waitForTimeout(600);
    assert.equal(await page.textContent('#viewName'), 'Media', 'the view\'s name is the title');
    const sl = await page.evaluate(() => { const t = document.querySelector('#vtop .vt-thumb'), c = document.querySelector('#vtop [aria-current]'), m = new DOMMatrix(getComputedStyle(t).transform);
      return { on: t.classList.contains('on'), x: Math.round(m.m41), cx: c.offsetLeft }; });
    assert.ok(sl.on && Math.abs(sl.x - sl.cx) <= 1, 'the lit circle is under Media: ' + JSON.stringify(sl));
    await page.click('#gear'); await page.waitForTimeout(500);
    assert.equal(await page.$eval('#vtop', n => getComputedStyle(n).pointerEvents), 'none', 'it steps aside under a popup');
  });
  await ctx.close();
}
{ // a phone with both: Home's own data is kept, the old app's is not copied over it
  const seed = { 'aos.seen': JSON.stringify({ house: '999', housevintage: '999' }), 'house.bg': '"aurora"', 'housev.bg': '"ripples"' };
  const { ctx, page } = await phone('light', { seed });
  await test('both: Home\'s own data is kept', async () => {
    assert.equal(await page.evaluate(() => localStorage.getItem('house.bg')), '"aurora"');
    assert.equal(await page.$eval('.bgfx', e => e.dataset.bg), 'aurora');
  });
  await ctx.close();
}
{ // Speakers (labs/speakers): a full card for what plays, a group on one card, a slim card for the rest; the volume a meter in 5% steps
  const { ctx, page, errors } = await phone('dark');
  await page.click('#vtop [data-view="media"]'); await page.waitForTimeout(600);
  const card = id => `#v-speakers [data-dv="speakers:${id}"]`;
  const meter = (id, key = id) => `${card(id)} .vmeter[data-v="${key}"]`;
  const now = sel => page.$eval(sel, m => [Number(m.getAttribute('aria-valuenow')), m.querySelectorAll('b.on').length]);
  const tapBar = async (sel, i) => { await page.$eval(sel, m => m.scrollIntoView({ block: 'center' })); const b = await page.locator(sel).boundingBox(); await page.mouse.click(b.x + b.width * (i + 0.5) / 20, b.y + b.height / 2); await page.waitForTimeout(250); };
  await test('Speakers: every speaker has a card - Kitchen and Office share one, and the ones not playing are slim', async () => {
    const shown = await page.$$eval('#v-speakers .mcard', cs => cs.filter(c => !c.hidden).map(c => c.dataset.dv.split(':')[1] + (c.classList.contains('slim') ? ':slim' : '')));
    assert.deepEqual(shown, ['kt', 'lo', 'ar', 'mv:slim', 'nm:slim'], 'the group (led by Kitchen), the paused Lounge, the Arc on the TV; the Move and the Nest Mini slim');
    assert.match(await page.textContent(card('kt') + ' .dg-name'), /Kitchen \+ Office/);
    assert.equal(await page.locator(card('kt') + ' .mmem').count(), 2, 'each grouped speaker\'s own meter under the group\'s');
    assert.match(await page.textContent(card('mv') + ' .dg-sub'), /Asleep/);
    assert.match(await page.textContent(card('nm') + ' .dg-sub'), /Not playing/);
    assert.equal(await page.locator(card('mv') + ' .mcplay').count(), 0, 'nothing to play on a speaker asleep');
    assert.equal(await page.locator(card('mv') + ' .vmeter.dis').count(), 1);
    assert.equal(await page.locator(card('nm') + ' .mcplay').count(), 1, 'the Nest Mini\'s cover plays it');
    const h = await page.$eval(card('nm'), c => c.getBoundingClientRect().height);
    assert.ok(h < 100, 'a slim card is one row: ' + h);
    assert.equal(await page.locator('#v-speakers .mcard .vinyl').count(), 0, 'the cover, not the record, on the cards');
    assert.equal(await page.locator(card('kt') + ' .mcover').count(), 1);
  });
  await test('Speakers: the meter is 20 bars of 5%; a level between steps lights the nearest, the number exact', async () => {
    assert.equal(await page.locator(meter('lo') + ' b').count(), 20);
    assert.deepEqual(await now(meter('lo')), [25, 5]);
    assert.deepEqual(await now(meter('kt', 'grp')), [32, 6], 'a group\'s level is its loudest speaker\'s (Kitchen, 32%)');
    assert.equal((await page.textContent(card('kt') + ' .vnum')).trim(), '32');
  });
  await test('Speakers: a tap lights the bar under it and every one before it; a drag goes in 5% steps, off the left end silent', async () => {
    await tapBar(meter('lo'), 9);
    assert.deepEqual(await now(meter('lo')), [50, 10]);
    assert.equal((await page.textContent(card('lo') + ' .vnum')).trim(), '50');
    const b = await page.locator(meter('lo')).boundingBox();
    await page.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.71, b.y + b.height / 2, { steps: 6 });
    assert.deepEqual(await now(meter('lo')), [75, 15], 'it follows the finger');
    await page.mouse.move(b.x - 20, b.y + b.height / 2, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250);
    assert.deepEqual(await now(meter('lo')), [0, 0]);
    await page.focus(meter('lo')); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
    assert.deepEqual(await now(meter('lo')), [10, 2], 'the arrow keys step 5%');
    assert.ok(await page.evaluate(() => document.activeElement.matches('.vmeter[data-v="lo"]')), 'and the focus stays on it');
  });
  await test('Speakers: the group\'s meter moves both speakers by as much; each one\'s own moves only it', async () => {
    await tapBar(meter('kt', 'grp'), 9);   // 32 -> 50: Kitchen 50, Office 20 + 18 = 38
    assert.deepEqual(await now(meter('kt', 'kt')), [50, 10]);
    assert.deepEqual(await now(meter('kt', 'of')), [38, 8]);
    await tapBar(meter('kt', 'of'), 3);
    assert.deepEqual(await now(meter('kt', 'of')), [20, 4]);
    assert.deepEqual(await now(meter('kt', 'kt')), [50, 10]);
  });
  await test('Speakers: in a group, every speaker\'s bass, treble, balance and loudness can be set, each its own', async () => {
    await page.evaluate(() => { window.__calls = []; const was = previewCall; previewCall = (d, s, x) => { __calls.push([s, x.entity_id, x.value]); return was(d, s, x); }; });
    const calls = () => page.evaluate(() => __calls.splice(0).map(c => c.filter(x => x != null).join(' ')));
    const T = '#devWrap [data-p="tone"]', set = async (k, v) => { await page.$eval(`${T} input[data-v="${k}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(v)); await page.waitForTimeout(150); };
    await page.click(card('kt') + ' .mmem button[data-v="of"]'); await page.waitForTimeout(600);   // Office follows Kitchen: its name on the card
    assert.match(await page.textContent(T), /Sound · Office/);
    assert.deepEqual(await page.$$eval(T + ' .chip2', cs => cs.map(c => c.textContent + ':' + c.getAttribute('aria-pressed'))), ['Kitchen:false', 'Office:true']);
    assert.ok(await page.$eval(T, e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }), 'its sound is on screen');
    await set('of/bass', -4); await set('of/treble', 3); await set('of/balance', 10);
    await page.click(T + ' [data-a="sw"][data-v="of/loudness"]');
    assert.deepEqual(await calls(), ['set_value number.office_sonos_office_sonos_bass -4', 'set_value number.office_sonos_office_sonos_treble 3', 'set_value number.office_sonos_office_sonos_balance 10', 'toggle switch.office_sonos_office_sonos_loudness']);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/eq-office.png' });
    await page.click(T + ' .chip2[data-v="kt"]'); await page.waitForTimeout(150);
    assert.equal(await page.$eval(T + ' input[data-v="kt/bass"]', e => e.value), '2', 'the Kitchen\'s own, as it was');
    await set('kt/bass', 6);
    assert.deepEqual(await calls(), ['set_value number.kitchen_sonos_kitchen_sonos_bass 6']);
    await page.click(T + ' .chip2[data-v="of"]'); await page.waitForTimeout(150);
    assert.equal(await page.$eval(T + ' input[data-v="of/bass"]', e => e.value), '-4', 'and the Office\'s, as set');
    // the Arc following: its home theater is on the group's popup too, and is the Arc's
    await page.evaluate(() => { const K = 'media_player.kitchen_sonos_kitchen_sonos', O = 'media_player.office_sonos_office_sonos', A = 'media_player.sonos_arc_sub_sonos_arc_sub', g = [K, O, A]; for (const x of g) patchEnt(x, 'playing', { group_members: g, source: 'Spotify', media_content_id: 'x' }); render(); });
    assert.match(await page.textContent('#devWrap [data-p="ht"]'), /Home theater · Arc Sub/);
    await page.click('#devWrap [data-p="ht"] [data-v="ar/night_sound"]'); await page.waitForTimeout(100);
    assert.deepEqual(await calls(), ['toggle switch.sonos_arc_sub_sonos_arc_sub_night_sound']);
    if (process.env.SHOTS) { await page.click(T + ' .chip2[data-v="ar"]'); await page.waitForTimeout(200); await page.screenshot({ path: process.env.SHOTS + '/eq-three.png' }); }
    await page.evaluate(() => closeSheets()); await page.waitForTimeout(400);
  });
  await test('Speakers: a slim card\'s meter sets its level; its name opens the popup, whose volume is the meter too', async () => {
    await tapBar(meter('nm'), 5);
    assert.deepEqual(await now(meter('nm')), [30, 6]);
    await page.click(card('nm') + ' .dg-name'); await page.waitForTimeout(500);
    assert.equal((await page.textContent('#dTitle')).trim(), 'Nest Mini');
    const pm = '#devWrap .vmeter.lg[data-v="nm"]';
    assert.equal(await page.locator(pm + ' b').count(), 20, 'the popup\'s volume is the 20-bar meter');
    assert.equal(await page.locator('#devWrap input[type="range"][data-a="vol"]').count(), 0, 'not a slider');
    assert.deepEqual(await now(pm), [30, 6]);
    await tapBar(pm, 13);
    assert.deepEqual(await now(pm), [70, 14]);
    assert.equal((await page.textContent('#devWrap .mvol .vnum')).trim(), '70');
    assert.equal(await page.locator('#devWrap .uhero .mcover.lg').count(), 1, 'the popup has the cover, big');
    assert.equal(await page.locator('#devWrap .vinyl').count(), 0, 'and no record');
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}
// ---- Updates (updates.js): what Home Assistant has waiting, installed from here ----
{
  const { ctx, page, errors } = await phone('dark');
  const row = id => `#g-updates [data-dv="updates:${id}"]`;
  const names = async () => (await page.locator('#g-updates .au-group').evaluateAll(gs => gs.map(g => [g.querySelector('.vsec-h span').textContent, [...g.querySelectorAll('.up-row .k > span')].map(s => s.textContent)])));
  await test('Updates: its own view, its count on its icon; Home Assistant first, then add-ons and devices, then what was skipped', async () => {
    const b = page.locator('#vtop [data-view="updates"]');
    assert.equal(await b.getAttribute('aria-label'), 'Updates, 5 waiting');
    assert.equal((await b.locator('.vt-badge').textContent()).trim(), '5');
    await b.click(); await page.waitForTimeout(300);
    assert.equal((await page.textContent('#viewName')).trim(), 'Updates');
    assert.equal((await page.textContent('#secSum')).trim(), '5 available');
    assert.deepEqual(await names(), [['Home Assistant', ['Home Assistant Operating System', 'Home Assistant Core']],
      ['Add-ons and devices', ['Mosquitto broker', 'Mushroom', 'Studio Code Server']], ['Skipped', ['ESPHome Device Builder']]]);
    assert.equal((await page.locator(row('update.mosquitto_broker_update') + ' small').textContent()).trim(), '6.5.1 → 6.5.2');
    assert.equal(await page.locator(row('update.esphome_update') + ' [data-a="install"]').count(), 0, 'nothing to install on a skipped one');
    assert.equal(await page.locator('#g-updates [data-a="upall"]').count(), 1);
    assert.match(await page.textContent('#g-updates .up-allbox'), /Update all \(4\)/, 'everything but the OS');
    assert.equal(await page.evaluate(() => localStorage.getItem('house.updates')), null, 'the preview tells aOS nothing');
  });
  await test('Updates: an add-on installs on one tap, with its progress, and leaves the list', async () => {
    await page.click(row('update.mosquitto_broker_update') + ' [data-a="install"]');
    await page.waitForSelector(row('update.mosquitto_broker_update') + '.busy');
    assert.match(await page.textContent(row('update.mosquitto_broker_update') + ' small'), /^Installing…/);
    await page.waitForSelector(row('update.mosquitto_broker_update'), { state: 'detached', timeout: 5000 });
    assert.equal((await page.textContent('#secSum')).trim(), '4 available');
    assert.equal((await page.locator('#vtop [data-view="updates"] .vt-badge').textContent()).trim(), '4');
  });
  await test('Updates: Core takes a second tap (Home Assistant restarts); its popup has the versions, a backup on to start with, and its notes', async () => {
    const go = row('update.home_assistant_core_update') + ' [data-a="install"]';
    await page.click(go);
    assert.equal((await page.textContent(go)).trim(), 'Tap again');
    assert.match(await page.textContent(row('update.home_assistant_core_update') + ' small'), /Home Assistant restarts/);
    assert.equal(await page.locator(row('update.home_assistant_core_update') + '.busy').count(), 0, 'not yet');
    await page.click(row('update.home_assistant_core_update') + ' [data-a="open"]'); await page.waitForTimeout(500);
    assert.equal((await page.textContent('#dTitle')).trim(), 'Home Assistant Core');
    assert.deepEqual((await page.locator('#devWrap .stat b').allTextContents()).map(t => t.trim()), ['2026.11.3', '2026.12.0']);
    assert.equal(await page.getAttribute('#devWrap [data-a="upbk"]', 'aria-checked'), 'true', 'back up first: on for Core');
    assert.deepEqual(await page.locator('#devWrap .up-notes li').allTextContents(), ['A new look for the energy dashboard', 'Faster automations editor', '12 new integrations']);
    assert.equal(await page.getAttribute('#devWrap a.up-link', 'href'), 'https://www.home-assistant.io/blog/');
    await page.locator('#devWrap button[data-close]').first().click(); await page.waitForTimeout(400);
  });
  await test('Updates: an add-on\'s backup is off to start with; Skip moves it to Skipped, and Don\'t skip brings it back', async () => {
    await page.click(row('update.studio_code_server_update') + ' [data-a="open"]'); await page.waitForTimeout(500);
    assert.equal(await page.getAttribute('#devWrap [data-a="upbk"]', 'aria-checked'), 'false');
    await page.click('#devWrap [data-a="upbk"]');
    assert.equal(await page.getAttribute('#devWrap [data-a="upbk"]', 'aria-checked'), 'true', 'the switch turns it on');
    await page.click('#devWrap [data-a="skip"]'); await page.waitForTimeout(300);
    assert.equal(await page.locator('#devWrap [data-a="unskip"]').count(), 1);
    await page.locator('#devWrap button[data-close]').first().click(); await page.waitForTimeout(400);
    assert.deepEqual((await names()).find(g => g[0] === 'Skipped')[1], ['ESPHome Device Builder', 'Studio Code Server']);
    await page.click(row('update.studio_code_server_update') + ' [data-a="open"]'); await page.waitForTimeout(500);
    await page.click('#devWrap [data-a="unskip"]'); await page.waitForTimeout(300);
    await page.locator('#devWrap button[data-close]').first().click(); await page.waitForTimeout(400);
    assert.deepEqual((await names()).find(g => g[0] === 'Add-ons and devices')[1], ['Mushroom', 'Studio Code Server']);
  });
  await test('Updates: Update all takes a second tap, then installs one after another, Core last; the OS is left for its own tap', async () => {
    await page.click('#g-updates [data-a="upall"]');
    assert.match(await page.textContent('#g-updates .up-allbox'), /Tap again to update 3/);
    assert.match(await page.textContent('#g-updates .up-allbox'), /restarts after Core, last/);
    await page.click('#g-updates [data-a="upall"]');
    await page.waitForFunction(() => /Updating 1 of 3/.test(document.querySelector('#g-updates .up-allbox').textContent));
    await page.waitForFunction(() => !document.querySelector('#g-updates .up-allbox') && document.querySelectorAll('#g-updates .up-row').length === 2 && !document.querySelector('#g-updates .up-row.busy'), null, { timeout: 15000 });
    { const got = await names(); assert.deepEqual(got, [['Home Assistant', ['Home Assistant Operating System']], ['Skipped', ['ESPHome Device Builder']]], JSON.stringify(got)); }
    assert.equal((await page.textContent('#secSum')).trim(), '1 available');
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.evaluate(() => window.__csp || []), []);
  });
  await test('Updates: the last one in, it says everything is up to date, and the count leaves its icon', async () => {
    const go = row('update.home_assistant_operating_system_update') + ' [data-a="install"]';
    await page.click(go); await page.click(go);
    await page.waitForSelector('#g-updates .up-done', { timeout: 5000 });
    assert.match(await page.textContent('#g-updates .up-done'), /Everything is up to date/);
    assert.equal(await page.locator('#vtop [data-view="updates"] .vt-badge').count(), 0);
    assert.equal(await page.getAttribute('#vtop [data-view="updates"]', 'aria-label'), 'Updates');
  });
  await ctx.close();
}
await browser.close();
server.close();
console.log(passed + ' tests passed');
