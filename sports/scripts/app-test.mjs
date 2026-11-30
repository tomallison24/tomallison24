// Drives the Sports app in headless Chromium at iPhone size, on made-up ESPN data
// (scripts/scores-fixture.mjs): the five pages in the floating menu (My teams, Scores, Fixtures,
// Tables, News) and Filter under them, Scores on one league pill with a game to a line, Fixtures
// with every game and its own pill (My teams, your filters, a league), the bar of sports, a team's
// page, the filter sheet, what News kept on the phone coming over once, Calendar's Sports layer
// and the links into the app.
// Also light and dark, both hand-written designs (Vintage, the default, in the Retro look with
// the sky held at day; Standard, Sea glass), Settings > Design, Pearl's chips, and that nothing
// trips the page's Content Security Policy. Screenshots go to the folder given as the second
// argument.
//
// Needs Playwright with Chromium (npm i -g playwright):
//   node sports/scripts/app-test.mjs [repo root] [screenshot dir]
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
import { espnFor, snapshot, newsJson } from './scores-fixture.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname);
const SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = 'http://localhost:' + server.address().port;

const browser = await chromium.launch();
const errors = [], requested = [];
// store: JSON values, merged over the usual seed; raw: the whole seed instead, as strings (a phone
// as it was); design: 'glass' for Standard; at: the address opened.
async function newPage(scheme, store = {}, { raw = null, design = null, at = '/sports/' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, timezoneId: 'America/New_York', locale: 'en-US', serviceWorkers: 'block' });
  await ctx.route('**/site.api.espn.com/**', r => { const m = new URL(r.request().url()).pathname.match(/sports\/(.+)\/scoreboard/); return m ? r.fulfill({ json: espnFor(m[1]) }) : r.fulfill({ status: 503, json: {} }); });
  await ctx.route('**/site.web.api.espn.com/**', r => r.fulfill({ status: 503, json: {} }));   // a match page's details: not in this test (match-test.mjs)
  await ctx.route('**/data/scores.json*', r => r.fulfill({ json: snapshot() }));
  await ctx.route('**/data/news.json*', r => r.fulfill({ json: newsJson() }));
  await ctx.route('**/api/**', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off"}' }));
  const seed = raw || Object.fromEntries(Object.entries(Object.assign({ 'aos.seen': { sports: '999', news: '999' } }, store)).map(([k, v]) => [k, JSON.stringify(v)]));
  await ctx.addInitScript(([seed, design]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
    localStorage.setItem('aos.sky', 'day');   // the sky held at day, so the colours don't depend on the hour
    if (design) localStorage.setItem('design.sports', design);
  }, [seed, design]);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => { window.__csp = (window.__csp || []).concat(e.violatedDirective + ' ' + e.blockedURI); }));
  page.on('request', r => { const u = new URL(r.url()); if (u.origin === BASE) requested.push(u.pathname); });
  await page.goto(BASE + at);
  await page.waitForSelector('.sect');
  return { ctx, page };
}
const shot = async (page, name) => SHOTS ? (await page.waitForTimeout(400), page.screenshot({ path: path.join(SHOTS, name + '.png') })) : null;
const q = (page, sel, props, pseudo) => page.$eval(sel, (e, [props, pseudo]) => { const c = getComputedStyle(e, pseudo || null); return props.map(p => c[p]); }, [props, pseudo]);
const visible = (page, sel) => page.$eval(sel, e => getComputedStyle(e).display !== 'none');
// The Retro look (Vintage, mid-century modern): Futura, a cream (walnut) ground, flat cream cards, a
// mustard thumb, solid orange buttons and the atomic shapes behind the title; the Vintage icon; a
// status bar that isn't translucent.
async function retroLook(page, scheme) {
  const light = scheme === 'light';
  const cream = light ? 'rgb(251, 245, 233)' : 'rgb(50, 42, 37)', ground = light ? 'rgb(241, 223, 187)' : 'rgb(74, 57, 30)';
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'vintage');
  assert.match((await q(page, 'body', ['fontFamily']))[0], /Futura/);
  assert.equal((await q(page, 'html', ['backgroundColor']))[0], ground, 'the ground');
  const [bg, shadow, backdrop, radius] = await q(page, '.card.scores', ['backgroundColor', 'boxShadow', 'backdropFilter', 'borderRadius']);
  assert.equal(bg, cream, 'a flat cream (walnut) card'); assert.equal(shadow, 'none'); assert.ok(backdrop === 'none' || backdrop === '', backdrop); assert.equal(radius, '20px');
  assert.equal((await q(page, '.ambient i:nth-child(1)', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'a mustard sun');
  assert.equal((await q(page, '.ambient i:nth-child(2)', ['backgroundColor']))[0], light ? 'rgb(31, 111, 107)' : 'rgb(79, 179, 171)', 'a teal dot');
  assert.equal((await q(page, '.ambient i:nth-child(3)', ['backgroundColor']))[0], 'rgb(216, 87, 42)', 'a burnt-orange pill');
  assert.equal((await q(page, '.backdrop', ['display']))[0], 'none', 'no drifting glass colour fields');
  assert.equal((await q(page, '.chip.team.on', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'the team picked is a mustard chip');
  assert.equal((await q(page, '.chip.team.on', ['color']))[0], 'rgb(43, 37, 34)', 'dark ink on the mustard chip');
  assert.equal((await q(page, '#sheet-show', ['backgroundColor']))[0], light ? 'rgb(194, 76, 40)' : 'rgb(194, 76, 40)', 'the sheet button is solid orange');
  assert.equal((await q(page, '.vbar', ['backgroundColor'], '::before'))[0], cream, 'the view picker is flat cream');
  assert.equal((await q(page, '.vbar .vb-ic', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'a mustard disc round the view icon');
  assert.equal((await q(page, '.masthead h1', ['fontSize']))[0], '44px');
  assert.equal((await q(page, '.chip.pill', ['backdropFilter']))[0], 'none');
  assert.ok(await visible(page, '.logo.vintage-logo') && !(await visible(page, '.logo.glass-logo')), 'the Vintage icon by the title');
  assert.doesNotMatch(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /glass/, 'the Vintage Home Screen icon');
  assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'default');
}
// Standard (Sea glass): the Vintage block switched off, no sky, the glass look, icon and status bar.
async function glassLook(page, scheme) {
  const light = scheme === 'light';
  assert.ok(await page.evaluate(() => document.documentElement.dataset.look === 'glass' && document.getElementById('vintage').media === 'not all' && !document.documentElement.hasAttribute('data-sky')), 'data-look glass, the Vintage styles off, no sky');
  assert.equal((await q(page, 'html', ['backgroundColor']))[0], light ? 'rgb(238, 242, 240)' : 'rgb(13, 18, 19)', 'the Sea glass ground');
  assert.doesNotMatch((await q(page, 'body', ['fontFamily']))[0], /Futura/);
  assert.equal((await q(page, '.ambient', ['display']))[0], 'none', 'no atomic shapes');
  assert.equal((await q(page, '.backdrop', ['display']))[0], 'block', 'the drifting colour fields');
  assert.notEqual((await q(page, '.chip.pill', ['backdropFilter']))[0], 'none', 'frosted glass chips');
  assert.notEqual((await q(page, '.chip.team.on', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'no mustard chip');
  assert.equal((await q(page, '.masthead h1', ['fontSize']))[0], '34px');
  assert.ok(await visible(page, '.logo.glass-logo') && !(await visible(page, '.logo.vintage-logo')), 'the Sea glass icon by the title');
  assert.match(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /icon-glass-180\.png/, 'the Sea glass Home Screen icon');
  assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'black-translucent');
  assert.equal(await page.getAttribute(`meta[name="theme-color"][media*="${scheme}"]`, 'content'), light ? '#EEF2F0' : '#0D1213');
}
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const block = (page, title) => page.locator('.sect', { has: page.locator('h3', { hasText: new RegExp('^' + title + '$') }) });
const pillText = async (page, title) => (await block(page, title).locator('.chip.pill .lbl').innerText()).trim();
const teams = page => page.locator('.game .gname').allInnerTexts();
const visibleMenu = page => page.locator('.pmenu:not([hidden])');

const view = async (p, name, wait) => { await p.click('#viewBtn'); await p.locator('#viewMenu [data-view]', { hasText: new RegExp('^\\s*' + name + '\\s*$') }).click(); if (wait) await p.waitForSelector(wait); };
const shown = async p => (await p.locator('#vbName').innerText()).trim();

let { ctx, page } = await newPage('light');

await test('Sports opens on Scores, a page of its own: today\'s games on the Premier League, one line each; no fixtures, table or news on it', async () => {
  assert.equal(await shown(page), 'Scores');
  assert.equal(await pillText(page, 'Scores'), 'Premier League');
  assert.deepEqual((await page.locator('#feed .sect-head h3').allInnerTexts()).map(t => t.trim().toLowerCase()), ['scores']);
  assert.equal(await block(page, 'Scores').locator('.game').count(), 3);
  assert.deepEqual((await teams(block(page, 'Scores'))).slice(0, 2), ['Liverpool', 'Arsenal']);
  assert.equal(await page.locator('.lg-name').count(), 0, 'no league headings while one league is shown');
  assert.ok(!(await block(page, 'Scores').innerText()).includes('Champions League'), 'only the Premier League');
  // one line a game: both sides and the score on one row, where to watch small under the clock
  const live = block(page, 'Scores').locator('.game.in').first();
  const [a, b] = await live.locator('.gteam').evaluateAll(es => es.map(e => e.getBoundingClientRect().top));
  assert.ok(Math.abs(a - b) < 2, 'the two sides side by side');
  assert.equal((await live.locator('.gmid').innerText()).replace(/\s+/g, ''), '2–1');
  assert.equal((await live.locator('.gtv').innerText()).trim(), 'USA Network');
  assert.equal((await block(page, 'Scores').locator('.game.pre .gmid').innerText()).trim(), 'v', 'v before kick-off');
  const h = await live.evaluate(e => e.offsetHeight);
  assert.ok(h <= 56, 'a game is one line, ' + h + 'px');
  assert.match((await page.locator('#feed .status').innerText()).trim(), /^Scores from ESPN · updated/);
  await shot(page, 'scores-default');
});

await test('Vintage by default, drawn in the Retro look: Futura, flat cream cards, mustard, orange, atomic shapes (light)', async () => {
  await retroLook(page, 'light');
  await shot(page, 'scores-retro-light');
});

await test('the header is the title and Settings; no Refresh (the scores keep themselves up to date)', async () => {
  assert.equal(await page.locator('#refresh').count(), 0);
  assert.equal(await page.locator('.masthead button').count(), 1);
  assert.equal(await page.locator('.masthead button').getAttribute('aria-label'), 'Settings');
});

await test('the Scores pill lists only leagues with games, with counts, and picks one', async () => {
  await block(page, 'Scores').locator('.chip.pill').click();
  const menu = visibleMenu(page);
  assert.equal(await menu.count(), 1);
  const rows = (await menu.locator('button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
  // Pinned: the Premier League and Premiership Rugby come first, under All leagues, ahead of the leagues in play.
  assert.deepEqual(rows.slice(0, 3), ['All leagues 8', 'Premier League 3', 'Premiership Rugby 1']);
  assert.equal(await menu.locator('hr').count(), 1, 'a line between the pinned leagues and the rest');
  assert.deepEqual(rows.slice(3).sort(), ['Champions League 2', 'Championship 1', 'NFL 1']);
  assert.equal(await menu.locator('[aria-selected="true"]').count(), 1);
  assert.match(await menu.locator('[aria-selected="true"]').innerText(), /Premier League/);
  await shot(page, 'scores-menu');
  await menu.locator('button', { hasText: 'Champions League' }).click();
  assert.equal(await visibleMenu(page).count(), 0, 'the menu closes on a pick');
  assert.equal(await pillText(page, 'Scores'), 'Champions League');
  assert.deepEqual(await teams(block(page, 'Scores')), ['Real Madrid', 'Inter', 'Liverpool', 'Inter']);
});

await test('All leagues: a heading and a few games per league, live leagues first', async () => {
  await block(page, 'Scores').locator('.chip.pill').click();
  await visibleMenu(page).locator('button', { hasText: 'All leagues' }).click();
  const heads = await block(page, 'Scores').locator('.lg-name').allInnerTexts();
  assert.equal(heads.length, 5);
  assert.match(heads[0], /premier league|champions league|nfl/i);   // the leagues with a game in play first
  assert.ok(heads.some(h => /nfl/i.test(h)) && heads.some(h => /champions/i.test(h)) && heads.some(h => /rugby/i.test(h)));
  await shot(page, 'scores-all');
});

await test('the choices are remembered on this device', async () => {
  assert.equal(await page.evaluate(() => localStorage.getItem('sports.scores.league')), '"all"');
  await page.reload();
  await page.waitForSelector('.sect');
  assert.equal(await pillText(page, 'Scores'), 'All leagues');
});

await test('a tap outside, or Escape, closes a pill menu', async () => {
  await block(page, 'Scores').locator('.chip.pill').click();
  assert.equal(await visibleMenu(page).count(), 1);
  await page.locator('.masthead .brand').click();
  assert.equal(await visibleMenu(page).count(), 0);
  await block(page, 'Scores').locator('.chip.pill').click();
  await page.keyboard.press('Escape');
  assert.equal(await visibleMenu(page).count(), 0);
});

await test('the bar is one line of chips: All and the sports; no sliders or reset in it, and your teams are not in it', async () => {
  const top = await page.locator('.fb-top').boundingBox();
  assert.ok(top.height < 50, 'one line, ' + top.height + 'px');
  const chips = (await page.locator('.teamchips .chip.team').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
  assert.deepEqual(chips, ['All', 'Soccer', 'Rugby', 'NFL', 'NBA', 'MLB', 'NHL', 'Cricket', 'F1', 'Tennis', 'Golf']);
  assert.equal(await page.locator('.teamchips .chip.team[aria-pressed="true"]').innerText().then(t => t.trim()), 'All');
  assert.equal(await page.locator('.teamchips [data-action]').count(), 0, 'no sliders or reset in the bar');
  const r = await page.locator('.teamchips .chip.team').first().boundingBox();
  assert.ok(r.height >= 36, 'a chip is ' + r.height + 'px tall');
});

await test('the floating menu: My teams, Scores, Fixtures, Tables and News, then Filter; the page picked is kept', async () => {
  await page.click('#viewBtn');
  assert.deepEqual((await page.locator('#viewMenu button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()), ['My teams', 'Scores', 'Fixtures', 'Tables', 'News', 'Filter']);
  assert.equal((await page.locator('#viewMenu [aria-checked="true"]').innerText()).trim(), 'Scores');
  assert.equal(await page.locator('#viewMenu hr').count(), 1, 'a line between the pages and Filter');
  await page.locator('#viewMenu [data-view="fixtures"]').click();
  assert.equal(await shown(page), 'Fixtures');
  assert.equal(await page.locator('#viewMenu').isHidden(), true, 'the menu closes on a pick');
  assert.equal(await page.locator('.teamchips .chip.team').count(), 11, 'the bar, on Fixtures too');
  assert.equal(await page.evaluate(() => localStorage.getItem('sports.view')), '"fixtures"');
  await page.reload(); await page.waitForSelector('.fixday');
  assert.equal(await shown(page), 'Fixtures', 'kept across a reload');
});

await test('Fixtures: every game still to come, a day at a time, each league under its name, times only; three days, then the rest', async () => {
  assert.equal(await pillText(page, 'Showing'), 'All games');
  const heads = (await page.locator('.fixday .sect-head h3').allInnerTexts()).map(t => t.trim());
  assert.equal(heads.length, 3, 'three days to start with: ' + heads);
  assert.match(heads[0], /^(today|tomorrow)$/i, 'the first day by name: ' + heads[0]);
  assert.ok(heads.every(h => !/\d{4}/.test(h)), 'no years: ' + heads);
  const games = await page.locator('.fixday .game').count();
  assert.equal((await page.locator('.fixday .sect-head .fb-summary').allInnerTexts()).reduce((n, t) => n + +t, 0), games, 'each day says how many games it has');
  assert.ok(await page.locator('.fixday .lg-name').count() >= 3, 'league names under each day');
  const stat = (await page.locator('.fixday .gstat .gclock').first().innerText()).trim();
  assert.match(stat, /^\d{1,2}:\d{2} [AP]M$/, 'a kick-off time, no day (the heading has it): ' + stat);
  assert.ok(!(await page.locator('#feed').innerText()).includes('Arsenal\n2') , 'no scores: games on now or over are not fixtures');
  const more = page.locator('[data-action="more-fixtures"]');
  assert.match((await more.innerText()).trim(), /^Show \d+ more days? \(\d+ games?\)$/);
  await more.click();
  assert.equal(await page.locator('.fixday .game').count(), 19, 'all nineteen games still to come in the made-up data');
  assert.equal(await more.count(), 0);
  const days = await page.evaluate(() => window.__sports.fixtureDays().map(d => d.key));
  assert.deepEqual(days, [...days].sort(), 'days in order');
  assert.match((await page.locator('#feed .status').innerText()).trim(), /^Fixtures from ESPN · checked .+ · two weeks ahead$/);
  await shot(page, 'fixtures');
});

await test('Fixtures\' pill: All games, My teams, My filters, then each league with how many; a pick narrows them and is kept', async () => {
  await block(page, 'Showing').locator('.chip.pill').click();
  const rows = (await visibleMenu(page).locator('button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
  assert.deepEqual(rows.slice(0, 4), ['All games 19', 'My teams', 'Premier League 8', 'Premiership Rugby 3'], 'no My filters while you have none: ' + rows);
  assert.deepEqual(rows.slice(4).sort(), ['Champions League 3', 'Championship 3', 'NFL 2']);
  await visibleMenu(page).locator('button', { hasText: 'Premier League' }).click();
  assert.equal(await pillText(page, 'Showing'), 'Premier League');
  assert.deepEqual([...new Set(await page.locator('.fixday .lg-name').allInnerTexts())].map(t => t.trim().toLowerCase()), ['premier league']);
  assert.equal(await page.evaluate(() => localStorage.getItem('sports.fixtures.filter')), '"eng.1"');
  await block(page, 'Showing').locator('.chip.pill').click();
  await visibleMenu(page).locator('button', { hasText: 'My teams' }).click();
  assert.equal(await pillText(page, 'Showing'), 'My teams');
  const names = await teams(page);
  assert.equal(names.length / 2, 7, 'Liverpool\'s four and Northampton\'s three, all at once: ' + names);
  assert.ok(names.every((t, i) => i % 2 || ['Liverpool', 'Northampton'].includes(t) || ['Liverpool', 'Northampton'].includes(names[i + 1])), 'only your teams\' games: ' + names);
  assert.equal(await page.locator('[data-action="more-fixtures"]').count(), 0, 'your teams\' fixtures are all shown');
  await page.reload(); await page.waitForSelector('.fixday');
  assert.equal(await pillText(page, 'Showing'), 'My teams', 'kept across a reload');
  await block(page, 'Showing').locator('.chip.pill').click();
  await visibleMenu(page).locator('button', { hasText: 'All games' }).click();
  assert.equal(await pillText(page, 'Showing'), 'All games');
});

await test('My teams, a page of its own: each one-tap team on a line, with its game on now or its next one, then what\'s coming up for them', async () => {
  await view(page, 'My teams', '#sp-teams');
  const rows = (await page.locator('#sp-teams .tb-row b').allInnerTexts()).map(t => t.trim());
  assert.deepEqual(rows, ['Liverpool', 'England ⚽', 'England 🏉', 'Northampton']);
  assert.match(await page.locator('#sp-teams .tb-row', { hasText: 'Liverpool' }).first().innerText(), /Liverpool 2–1 Arsenal/, 'the game on now');
  assert.equal(await page.locator('#sp-teams .tb-row.live').count(), 1, 'one team is playing');
  assert.match(await page.locator('#sp-teams .tb-row', { hasText: 'Northampton' }).innerText(), /Northampton|Leicester/, 'its next game');
  assert.equal(await page.locator('#sp-teamnext .game').count(), 6, 'their next six games');
  await page.locator('#sp-teamnext [data-go="fixtures"]').click();
  assert.equal(await shown(page), 'Fixtures');
  assert.equal(await pillText(page, 'Showing'), 'My teams', 'All N in Fixtures opens Fixtures on My teams');
  await block(page, 'Showing').locator('.chip.pill').click();
  await visibleMenu(page).locator('button', { hasText: 'All games' }).click();
  await view(page, 'My teams', '#sp-teams');
});

await test('a team\'s page: every league it plays in, what\'s coming up, its own table around it and its news', async () => {
  await page.locator('#sp-teams .tb-row', { hasText: 'Liverpool' }).first().click();
  assert.equal(await page.locator('.teamchips .chip.team[aria-pressed="true"]').innerText().then(t => t.replace(/\s+/g, ' ').trim()), 'Liverpool ✕', 'the team leads the bar while its page is open');
  assert.equal(await page.locator('.teamchips .chip.team').first().getAttribute('data-quick'), 'team:football:liverpool');
  await page.evaluate(() => localStorage.removeItem('sports.scores.league'));
  await page.reload(); await page.waitForSelector('.sect');
  assert.equal(await shown(page), 'My teams');
  assert.equal(await page.locator('#sp-teams').count(), 0, 'no My teams board on a team\'s page');
  assert.deepEqual((await page.locator('#feed .sect-head h3').allInnerTexts()).map(t => t.trim().toLowerCase()), ['scores', 'coming up', 'table', 'news']);
  // The remembered Premier League is not what a team wants: Liverpool's Champions League game shows too.
  const gl = (await teams(block(page, 'Scores')));
  assert.ok(gl.filter(t => t === 'Liverpool').length >= 2, 'Liverpool in the Premier League and the Champions League: ' + gl);
  assert.ok(await page.locator('.lg-name').count() >= 2);
  assert.ok(!gl.includes('Chelsea') && !gl.includes('Chiefs'), 'only Liverpool\'s games');
  assert.equal(await block(page, 'Scores').locator('.chip.pill').count() + await block(page, 'Coming up').locator('.chip.pill').count(), 0, 'no league pills on a team\'s games');
  assert.ok((await page.locator('#sp-news').innerText()).includes('Liverpool edge a thriller'), 'its news');
  assert.match((await page.locator('#sp-news .status').innerText()).trim(), /^Updated .+ · BBC$/);
  await shot(page, 'team-liverpool');
  // Fixtures for a team: only its games, every day at once, no pill; a football game opens its own page
  await view(page, 'Fixtures', '.fixday');
  const names = await teams(page);
  assert.equal(names.length / 2, 4, 'Liverpool have four games to come: ' + names);
  assert.ok(names.filter(t => t === 'Liverpool').length === 4, 'each is Liverpool\'s: ' + names);
  assert.equal(await page.locator('[data-menu-btn="fixtures"]').count(), 0, 'no pill on a team\'s fixtures');
  assert.equal(await page.locator('[data-action="more-fixtures"]').count(), 0, 'a team\'s fixtures are all shown');
  assert.ok(await page.locator('.fixday .game.tap[data-match]').count() >= 1, 'a game with its own page');
  // All goes back.
  await page.locator('.teamchips [data-quick-clear]').click();
  assert.equal(await page.locator('.teamchips .chip.team[aria-pressed="true"]').innerText().then(t => t.trim()), 'All');
  await view(page, 'My teams', '#sp-teams');
  assert.equal(await page.locator('#sp-teams').count(), 1);
});

await test('Filter in the floating menu opens the sheet; picks show as My filters with a count and narrow Scores, but Fixtures still starts on every game', async () => {
  await view(page, 'Scores', '#sp-scores');
  await page.click('#viewBtn');
  await page.locator('#viewMenu [data-action="edit-picks"]').click();
  await page.waitForSelector('#sheet:not([hidden]).open');
  await page.locator('#sheet-seg [data-seg="teams"]').click();
  await page.locator('#sheet-body .opt', { hasText: 'Arsenal' }).first().click();
  await page.locator('#sheet-show').click();
  await page.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal((await page.locator('.teamchips [data-quick-clear]').innerText()).replace(/\s+/g, ' ').trim(), 'My filters 1');
  assert.ok((await teams(block(page, 'Scores'))).includes('Arsenal'));
  assert.ok(!(await teams(block(page, 'Scores'))).includes('Chelsea'), 'only Arsenal\'s games');
  await page.click('#viewBtn');
  assert.equal((await page.locator('#viewMenu [data-action="edit-picks"]').innerText()).replace(/\s+/g, ' ').trim(), 'Filter 1', 'Filter says how many');
  await page.locator('#viewMenu [data-view="fixtures"]').click();
  await page.waitForSelector('.fixday');
  assert.equal(await pillText(page, 'Showing'), 'All games', 'Fixtures starts on every game, whatever you follow');
  assert.ok((await teams(page)).includes('Chelsea'), 'everyone\'s games');
  await block(page, 'Showing').locator('.chip.pill').click();
  await visibleMenu(page).locator('button', { hasText: 'My filters' }).click();
  const names = await teams(page);
  assert.equal(names.length / 2, 2, 'Arsenal\'s two games: ' + names);
  assert.ok(names.filter(t => t === 'Arsenal').length === 2);
  await block(page, 'Showing').locator('.chip.pill').click();
  await visibleMenu(page).locator('button', { hasText: 'All games' }).click();
  await page.click('#viewBtn');
  await page.locator('#viewMenu [data-action="edit-picks"]').click();
  await page.waitForSelector('#sheet:not([hidden]).open');
  await page.locator('#sheet-reset').click();
  await page.locator('#sheet-show').click();
  await page.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal((await page.locator('.teamchips [data-quick-clear]').innerText()).trim(), 'All');
});

await test('Tables: one league\'s table, a page of its own', async () => {
  await view(page, 'Tables', '#sp-table');
  assert.deepEqual((await page.locator('#feed .sect-head h3').allInnerTexts()).map(t => t.trim().toLowerCase()), ['table']);
  assert.equal(await pillText(page, 'Table'), 'Premier League');
});

await test('News: every headline, newest first; a sport picked narrows them', async () => {
  await view(page, 'News');
  assert.equal(await page.locator('#feed a.row, #feed a.lead').count(), 8);
  assert.equal(await page.locator('#feed .sect-head').count(), 0, 'just the stories');
  assert.deepEqual((await page.locator('#feed a.row h3, #feed a.lead h2').allInnerTexts()).slice(0, 2), ['Liverpool edge a thriller', 'Northampton name their side']);
  await page.locator('.teamchips [data-sport]', { hasText: 'Soccer' }).click();
  assert.deepEqual(await page.locator('#feed a.row h3, #feed a.lead h2').allInnerTexts(), ['Liverpool edge a thriller'], 'a sport picked: its stories only');
  await page.locator('.teamchips [data-quick-clear]').click();
  await view(page, 'Scores', '#sp-scores');
});

await test('a sport in the bar narrows everything to it, with your teams of that sport on My teams; tapped again, All; kept on the phone', async () => {
  const s = await newPage('light');
  const chip = name => s.page.locator('.teamchips [data-sport]', { hasText: name });
  const board = async () => { await view(s.page, 'My teams'); const b = (await s.page.locator('#sp-teams .tb-row b').allInnerTexts()).map(t => t.trim()); await view(s.page, 'Scores'); return b; };
  await chip('Soccer').click();
  assert.equal(await chip('Soccer').getAttribute('aria-pressed'), 'true');
  assert.equal(await s.page.locator('.teamchips [data-quick-clear]').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await board(), ['Liverpool', 'England ⚽'], 'your soccer teams');
  assert.equal(await pillText(s.page, 'Scores'), 'Premier League', 'it opens on the Premier League, as All does');
  await block(s.page, 'Scores').locator('.chip.pill').click();
  const rows = (await visibleMenu(s.page).locator('button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
  assert.deepEqual(rows.sort(), ['All leagues 6', 'Champions League 2', 'Championship 1', 'Premier League 3'].sort(), 'only soccer\'s leagues');
  await s.page.keyboard.press('Escape');
  // Fixtures: soccer's games, and its pill lists soccer's leagues
  await view(s.page, 'Fixtures', '.fixday');
  assert.equal(await pillText(s.page, 'Showing'), 'All Soccer');
  const fx = (await (async () => { await block(s.page, 'Showing').locator('.chip.pill').click(); const r = await visibleMenu(s.page).locator('button').allInnerTexts(); await s.page.keyboard.press('Escape'); return r; })()).map(t => t.replace(/\s+/g, ' ').trim());
  assert.deepEqual(fx[0], 'All Soccer 14');
  assert.ok(!fx.some(t => /NFL|Rugby|My teams/.test(t)), 'only soccer\'s leagues: ' + fx);
  await view(s.page, 'Scores', '#sp-scores');
  assert.equal(await s.page.evaluate(() => localStorage.getItem('sports.sport')), '"sport:football"');
  await s.page.reload(); await s.page.waitForSelector('.sect');
  assert.equal(await chip('Soccer').getAttribute('aria-pressed'), 'true', 'kept across a reload');
  // Rugby: union and league together, on Premiership Rugby (the pinned one), your rugby teams on My teams
  await chip('Rugby').click();
  assert.deepEqual(await board(), ['England 🏉', 'Northampton']);
  assert.match(await block(s.page, 'Scores').innerText(), /Premiership Rugby/);
  assert.ok(!(await teams(s.page)).includes('Liverpool'), 'no soccer');
  // a team from My teams opens its page; its ✕ goes back to the sport, All to everything
  await view(s.page, 'My teams', '#sp-teams');
  await s.page.locator('#sp-teams .tb-row', { hasText: 'Northampton' }).click();
  assert.equal(await s.page.locator('#sp-teams').count(), 0);
  await s.page.locator('.teamchips [data-quick]').click();
  assert.equal(await chip('Rugby').getAttribute('aria-pressed'), 'true', 'back to Rugby');
  // a sport with headlines but no league here says so, with the way back
  await chip('Cricket').click();
  assert.match(await s.page.locator('#feed').innerText(), /No teams here/);
  await view(s.page, 'Scores', '#sp-scores');
  assert.match(await s.page.locator('#sp-scores').innerText(), /No games for Cricket/);
  await s.page.locator('#sp-scores [data-quick-clear]').click();
  assert.equal(await s.page.locator('.teamchips [data-quick-clear]').getAttribute('aria-pressed'), 'true', 'All again');
  assert.equal(await s.page.evaluate(() => localStorage.getItem('sports.sport')), 'null');
  // tapped twice: off
  await chip('NFL').click(); await chip('NFL').click();
  assert.equal(await s.page.locator('.teamchips [data-quick-clear]').getAttribute('aria-pressed'), 'true');
  // looking at a sport does not fill Calendar with it
  assert.deepEqual(await s.page.evaluate(() => window.__sports.shared()), { items: [] });
  assert.deepEqual(await s.page.evaluate(() => window.__csp || []), []);
  await s.ctx.close();
});

await test('the pills are real buttons that take a 44px tap, and the menu rows are 44px tall', async () => {
  for (const sel of ['.teamchips .chip.pill', '.sect-head .chip.pill']) {
    const r = await page.locator(sel).first().boundingBox();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    for (const y of [cy - 21, cy + 21]) {
      const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.chip.pill'), [cx, y]);
      assert.ok(hit, sel + ' takes a tap 21px above and below its centre');
    }
  }
  await page.locator('.sect-head .chip.pill').first().click();
  const rows = await visibleMenu(page).locator('button').evaluateAll(bs => bs.map(b => b.offsetHeight));
  assert.ok(rows.length > 2 && rows.every(h => h >= 44), 'menu rows ' + rows);
  await page.keyboard.press('Escape');
  await page.click('#viewBtn');
  const vm = await page.locator('#viewMenu button').evaluateAll(bs => bs.map(b => b.offsetHeight));
  assert.ok(vm.every(h => h >= 44), 'floating menu rows ' + vm);
  await page.keyboard.press('Escape');
});

await test('only one league has games: the pill is just a label', async () => {
  const p2 = await newPage('light', { 'sports.picks': ['team:rugby-union:northampton-saints'] });
  assert.equal(await block(p2.page, 'Scores').locator('.chip.pill').count(), 0);
  assert.match(await block(p2.page, 'Scores').locator('.one').innerText(), /Premiership Rugby/);
  await p2.ctx.close();
});

await test('dark mode', async () => {
  const d = await newPage('dark');
  await retroLook(d.page, 'dark');
  await shot(d.page, 'scores-retro-dark');
  await d.page.locator('.sect-head .chip.pill').first().click();
  await shot(d.page, 'scores-menu-dark');
  const bg = await d.page.evaluate(() => getComputedStyle(document.querySelector('.pmenu:not([hidden])')).backgroundColor);
  const [r, g, b] = bg.match(/[\d.]+/g).map(Number);
  assert.ok(Math.max(r, g, b) < 80, 'a dark menu in dark mode: ' + bg);
  await d.ctx.close();
});

await test('Standard (Sea glass), light and dark: the glass look, no sky, the glass icon and status bar', async () => {
  for (const scheme of ['light', 'dark']) {
    const g = await newPage(scheme, {}, { design: 'glass' });
    await glassLook(g.page, scheme);
    await shot(g.page, 'scores-glass-' + scheme);
    assert.deepEqual(await g.page.evaluate(() => window.__csp || []), []);
    await g.ctx.close();
  }
});

await test('Settings > Design: Vintage, then Standard and back, at once, kept across a reload', async () => {
  const s = await newPage('light');
  const look = () => s.page.evaluate(() => document.documentElement.dataset.look);
  const checked = d => s.page.getAttribute(`#set-body [data-design="${d}"]`, 'aria-checked');
  assert.equal(await look(), 'vintage');
  await s.page.click('#setBtn');
  await s.page.waitForSelector('#set-sheet.open:not([hidden])');
  assert.equal((await s.page.locator('#set-body .st-sec:first-child .st-lbl').innerText()).trim().toLowerCase(), 'design', 'Design is the first section');
  assert.equal(await s.page.locator('#set-body .st-hint, #set-body .sheet-note').count(), 0, 'no note under Design');
  assert.equal(await checked('vintage'), 'true'); assert.equal(await checked('glass'), 'false');
  await shot(s.page, 'settings-vintage');
  await s.page.click('#set-body [data-design="glass"]');
  assert.equal(await look(), 'glass', 'Standard at once');
  assert.equal(await checked('glass'), 'true');
  assert.ok(await s.page.isVisible('#set-sheet'), 'the sheet stays open');
  assert.equal(await s.page.evaluate(() => localStorage.getItem('design.sports')), 'glass');
  await shot(s.page, 'settings-glass');
  await s.page.keyboard.press('Escape');
  await s.page.waitForSelector('#set-sheet', { state: 'hidden' });
  await s.page.reload(); await s.page.waitForSelector('.sect');
  await glassLook(s.page, 'light');
  await s.page.click('#setBtn');
  await s.page.waitForSelector('#set-sheet.open:not([hidden])');
  await s.page.click('#set-body [data-design="vintage"]');
  assert.equal(await look(), 'vintage');
  await s.page.click('#set-sheet .close-btn');
  await s.page.waitForSelector('#set-sheet', { state: 'hidden' });
  await s.page.reload(); await s.page.waitForSelector('.sect');
  await retroLook(s.page, 'light');
  // the team chips are still one line, the chosen one marked, in either font
  assert.equal(await s.page.locator('.teamchips .chip.team[aria-pressed="true"]').count(), 1);
  await s.ctx.close();
});

await test('what News kept on this phone comes over once: the teams you follow, the one-tap team, the leagues picked; nothing of News\' is deleted', async () => {
  const raw = { 'aos.seen': JSON.stringify({ sports: '999', news: '999' }), 'news.sport.picks': JSON.stringify(['team:football:arsenal']), 'news.scores.league': '"all"', 'news.scores.next': '"rugby.267979"', 'news.table.full': 'true' };
  const o = await newPage('light', {}, { raw });
  assert.equal((await o.page.locator('.teamchips [data-quick-clear]').innerText()).replace(/\s+/g, ' ').trim(), 'My filters 1', 'the team followed in News');
  const got = await o.page.evaluate(() => Object.fromEntries(['sports.picks', 'sports.scores.league', 'sports.scores.next', 'sports.table.full', 'news.sport.picks'].map(k => [k, localStorage.getItem(k)])));
  assert.deepEqual(got, { 'sports.picks': '["team:football:arsenal"]', 'sports.scores.league': '"all"', 'sports.scores.next': '"rugby.267979"', 'sports.table.full': 'true', 'news.sport.picks': '["team:football:arsenal"]' });
  // once only: a later change in News' old keys is not copied again
  await o.page.evaluate(() => localStorage.setItem('news.scores.league', '"eng.1"'));
  await o.page.reload(); await o.page.waitForSelector('.sect');
  assert.equal(await o.page.evaluate(() => localStorage.getItem('sports.scores.league')), '"all"', 'moved once only');
  await o.ctx.close();
  // a phone where Sports already has its own: News' old picks are not copied over them
  const b = await newPage('light', {}, { raw: { 'aos.seen': JSON.stringify({ sports: '999' }), 'sports.scores.league': '"uefa.champions"', 'news.scores.league': '"all"' } });
  assert.equal(await b.page.evaluate(() => localStorage.getItem('sports.scores.league')), '"uefa.champions"');
  assert.equal(await pillText(b.page, 'Scores'), 'Champions League');
  await b.ctx.close();
});

await test('its own files and route: the headlines, scores and lists from /sports/, a summary through /sports/api/', async () => {
  const before = requested.length;
  const o = await newPage('light');
  await view(o.page, 'News', '#feed .sum-btn');
  await o.page.locator('#feed .sum-btn').first().click();
  await o.page.waitForSelector('#ai-sheet.open:not([hidden])');
  await o.page.waitForTimeout(300);
  const mine = requested.slice(before);
  for (const f of ['/sports/data/news.json', '/sports/data/scores.json', '/sports/sport-catalog.json', '/sports/leagues.json', '/sports/api/summarize'])
    assert.ok(mine.includes(f), f + ' asked for: ' + mine.filter(p => !/\.(js|svg|png)$/.test(p)));
  assert.deepEqual(mine.filter(p => /^\/news\//.test(p)), [], 'nothing of News\'');
  await o.ctx.close();
});

await test('Calendar\'s Sports layer: nothing when you follow nothing; a team\'s games for two weeks, timed, with the league and a link to its page; a link opens a view, or a game\'s own page', async () => {
  const n = await newPage('light');
  await n.page.waitForFunction(() => window.__sports.shared());
  assert.deepEqual(await n.page.evaluate(() => window.__sports.shared()), { items: [] }, 'following nothing: an empty layer');
  await n.ctx.close();
  const t = await newPage('light', { 'sports.quick': 'team:football:liverpool' });
  await t.page.waitForFunction(() => window.__sports.shared() && window.__sports.shared().items.length);
  const items = await t.page.evaluate(() => window.__sports.shared().items), ids = items.map(x => x.id);
  assert.ok(['eng.1:eng.1-up1', 'eng.1:eng.1-up4', 'uefa.champions:uefa.champions-up0', 'uefa.champions:5'].every(id => ids.includes(id)), 'Liverpool\'s fixtures in both leagues, and today\'s game to come: ' + ids.join(' '));
  assert.ok(!ids.includes('eng.1:eng.1-up0') && !ids.some(id => /^(nfl|rugby|eng\.2)/.test(id)), 'only Liverpool\'s: ' + ids.join(' '));
  assert.deepEqual(items.map(x => x.start), items.map(x => x.start).sort(), 'soonest first');
  const g = items.find(x => x.id === 'eng.1:eng.1-up1');
  assert.deepEqual({ ...g, start: '' }, { id: 'eng.1:eng.1-up1', start: '', title: 'Manchester City v Liverpool', league: 'Premier League', url: '../sports/?league=eng.1&game=eng.1-up1' });
  assert.ok(items.every(x => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x.start) && Date.parse(x.start) <= Date.now() + 14 * 864e5), 'ISO instants within two weeks');
  // the team switched off: the layer empties
  await t.page.locator('.teamchips [data-quick-clear]').click();
  await t.page.waitForFunction(() => window.__sports.shared().items.length === 0);
  await t.ctx.close();
  // the links: ?view=fixtures opens Fixtures (this open only), ?view=table Tables; with a league and game, that game's own page over Scores
  const f = await newPage('light', {}, { at: '/sports/?view=fixtures' });
  assert.equal((await f.page.locator('#vbName').innerText()).trim(), 'Fixtures');
  assert.equal(await f.page.evaluate(() => localStorage.getItem('sports.view')), null, 'not remembered');
  await f.ctx.close();
  const tb = await newPage('light', {}, { at: '/sports/?view=table' });
  assert.equal((await tb.page.locator('#vbName').innerText()).trim(), 'Tables');
  await tb.ctx.close();
  const ov = await newPage('light', { 'sports.view': 'overview' });
  assert.equal((await ov.page.locator('#vbName').innerText()).trim(), 'Scores', 'a phone that kept the Overview opens on Scores');
  await ov.ctx.close();
  const s = await newPage('light', { 'sports.view': 'news' }, { at: '/sports/?league=eng.1&game=eng.1-up0' });
  await s.page.waitForSelector('#sp-scores');
  await s.page.waitForFunction(() => !document.getElementById('match-sheet').hidden);
  assert.equal((await s.page.locator('#match-title').innerText()).trim(), 'Premier League');
  assert.equal(await s.page.evaluate(() => localStorage.getItem('sports.view')), '"news"', 'not remembered');
  await s.ctx.close();
});

await test('Pearl: the team picked reads in light at night and in carbon by day, never fainter than the others (it was dark ink on the dark ground)', async () => {
  const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  for (const scheme of ['dark', 'light']) {
    const s = await newPage(scheme, {}, { design: 'layers' });
    assert.equal(await s.page.evaluate(() => document.documentElement.dataset.look), 'layers');
    assert.equal(await s.page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), scheme === 'dark');
    for (const pick of ['[data-quick-clear]', '[data-sport]']) {
      await s.page.locator('.teamchips ' + pick).first().click();
      await s.page.waitForSelector('.teamchips ' + pick + '[aria-pressed="true"]');
      const [on] = await q(s.page, '.teamchips .chip.team[aria-pressed="true"]', ['color']);
      const [off] = await q(s.page, '.teamchips .chip.team[aria-pressed="false"]', ['color']);
      if (scheme === 'dark') assert.ok(lum(on) > 0.6, `the chosen chip, in light at night: ${on}`);
      else assert.ok(lum(on) < 0.4, `the chosen chip, in carbon by day: ${on}`);
      assert.ok(scheme === 'dark' ? lum(on) >= lum(off) - 0.02 : lum(on) <= lum(off) + 0.02, `the chosen chip is not fainter than the others (${on} / ${off})`);
    }
    await shot(s.page, 'pearl-chips-' + scheme);
    await s.ctx.close();
  }
});

await test('nothing trips the Content Security Policy, and no script errors', async () => {
  assert.deepEqual(await page.evaluate(() => window.__csp || []), []);
  assert.deepEqual(errors, []);
});

await browser.close();
server.close();
console.log(`${n} Sports tests passed`);
