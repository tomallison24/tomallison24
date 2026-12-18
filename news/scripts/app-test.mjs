// Drives the News app in headless Chromium at iPhone size, on made-up headlines: Latest and the
// topic picker (A to Z, no Sport: it is its own app now, sports/), the lead story and the list, Stem
// cells' time range and sources, a story's summary sheet through /news/api/, light and dark, and that
// nothing trips the page's Content Security Policy. Both hand-written designs (../home/design.js):
// Vintage, the default, drawn in the Retro look (Futura, flat cream or walnut cards, a mustard thumb,
// the atomic shapes behind the title; the sky held at day, aos.sky), and Standard (Sea glass);
// Settings > Design switches between them at once and keeps the choice; and the old News Vintage
// address (served from news/, as the deploy does) moves that app's data on the phone over to News'
// names, and reads the headlines and summaries from /news/. A phone that had Sport open, or a copy of
// the headlines from before the split, shows Latest and no Sport; an old link to the scores goes to
// Sports. Screenshots go to the folder given as the second argument.
//
// Needs Playwright with Chromium (npm i -g playwright):
//   node news/scripts/app-test.mjs [repo root] [screenshot dir]
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname);
const SHOTS = process.argv[3] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });


const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  p = p.replace(/^\/newsvintage\//, '/news/');   // the old News Vintage address: the deploy copies news/ there (news.yml)
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = 'http://localhost:' + server.address().port;


// The page's clock is held at midday in New York today (17:00 UTC is noon or 1 pm there, whatever the season), and the
// headlines are dated from it, so the paper from an hour ago is today's at any hour the test runs (dated from the real
// time, it was yesterday's for the first hour after midnight there).
const NOW = Date.parse(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) + 'T17:00:00Z');
// Made-up headlines, dated from NOW so any day works. withSport: a copy as it was before Sport moved out.
function newsJson(withSport) {
  const ago = h => new Date(NOW - h * 36e5).toISOString();
  const s = (id, topic, source, title, h, extra = {}) => ({ id, topic, source, title, url: 'https://news.example/' + topic + '/' + id, published: ago(h), image: null, summary: '', ...extra });
  return {
    generatedAt: ago(0.1),
    feeds: [{ source: 'BBC News', topic: 'uk', ok: true }, { source: 'Nature', topic: 'stemcells', ok: true }, { topic: 'world', ok: true }],   // a feed entry with no source must not break the status line
    topics: [{ id: 'world', label: 'World' }, { id: 'uk', label: 'UK' }, { id: 'ai', label: 'AI' }, ...(withSport ? [{ id: 'sport', label: 'Sport' }] : []), { id: 'stemcells', label: 'Stem cells', filters: true, newTag: true }],
    stories: [
      s('u1', 'uk', 'BBC News', 'Council votes to reopen the library', 0.5, { image: 'https://news.example/library.jpg' }),
      s('u2', 'uk', 'The Guardian', 'Rail strike called off after late talks', 2),
      s('w1', 'world', 'NPR', 'Summit ends with a trade deal', 3),
      s('a1', 'ai', 'Ars Technica', 'A chatbot learns to say it does not know', 4),
      ...(withSport ? [s('s1', 'sport', 'BBC Sport', 'Liverpool edge a thriller', 1)] : []),
      s('c1', 'stemcells', 'Nature', 'Organoids grown from stem cells repair a gut', 1),
      s('c2', 'stemcells', 'Cell Stem Cell', 'A faster iPSC protocol', 24 * 12),
    ],
  };
}

const browser = await chromium.launch();
const errors = [], requested = [];
// store: JSON values, merged over the usual seed; raw: the whole seed instead, as strings (a phone
// as it was); design: 'glass' for Standard; at: the address opened; old: the headlines as before the split.
async function newPage(scheme, store = {}, { raw = null, design = null, at = '/news/', old = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, timezoneId: 'America/New_York', locale: 'en-US', serviceWorkers: 'block' });
  await ctx.clock.setFixedTime(new Date(NOW));
  await ctx.route('**/data/news.json*', r => r.fulfill({ json: newsJson(old) }));
  await ctx.route('**/api/**', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off"}' }));
  const seed = raw || Object.fromEntries(Object.entries(Object.assign({ 'aos.seen': { news: '999', sports: '999' } }, store)).map(([k, v]) => [k, JSON.stringify(v)]));
  await ctx.addInitScript(([seed, design]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
    localStorage.setItem('aos.sky', 'day');   // the sky held at day, so the colours don't depend on the hour
    if (design) localStorage.setItem('design.news', design);
  }, [seed, design]);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => { window.__csp = (window.__csp || []).concat(e.violatedDirective + ' ' + e.blockedURI); }));
  page.on('request', r => { const u = new URL(r.url()); if (u.origin === BASE) requested.push(u.pathname); });
  await page.goto(BASE + at);
  await page.waitForSelector('#feed .row, #feed .lead');
  return { ctx, page };
}
const shot = async (page, name) => SHOTS ? (await page.waitForTimeout(400), page.screenshot({ path: path.join(SHOTS, name + '.png') })) : null;
const q = (page, sel, props, pseudo) => page.$eval(sel, (e, [props, pseudo]) => { const c = getComputedStyle(e, pseudo || null); return props.map(p => c[p]); }, [props, pseudo]);
const visible = (page, sel) => page.$eval(sel, e => getComputedStyle(e).display !== 'none');
const titles = page => page.locator('#feed a.lead h2, #feed a.row h3').allInnerTexts();
const pick = async (page, id) => { await page.click('#viewBtn'); await page.click(`#viewMenu [data-topic="${id}"]`); };
// The Retro look (Vintage, mid-century modern): Futura, a cream (walnut) ground, flat cream cards, a
// mustard thumb, the atomic shapes behind the title; the Vintage icon; a status bar that isn't translucent.
async function retroLook(page, scheme) {
  const light = scheme === 'light';
  const cream = light ? 'rgb(251, 245, 233)' : 'rgb(50, 42, 37)', ground = light ? 'rgb(241, 223, 187)' : 'rgb(74, 57, 30)';
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'vintage');
  assert.match((await q(page, 'body', ['fontFamily']))[0], /Futura/);
  assert.equal((await q(page, 'html', ['backgroundColor']))[0], ground, 'the ground');
  const [bg, shadow, backdrop] = await q(page, '#feed .list', ['backgroundColor', 'boxShadow', 'backdropFilter']);
  assert.equal(bg, cream, 'a flat cream (walnut) card'); assert.equal(shadow, 'none'); assert.ok(backdrop === 'none' || backdrop === '', backdrop);
  assert.equal((await q(page, '.ambient i:nth-child(1)', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'a mustard sun');
  assert.equal((await q(page, '.ambient i:nth-child(2)', ['backgroundColor']))[0], light ? 'rgb(31, 111, 107)' : 'rgb(79, 179, 171)', 'a teal dot');
  assert.equal((await q(page, '.ambient i:nth-child(3)', ['backgroundColor']))[0], 'rgb(216, 87, 42)', 'a burnt-orange pill');
  assert.equal((await q(page, '.backdrop', ['display']))[0], 'none', 'no drifting glass colour fields');
  assert.equal((await q(page, '.vbar', ['backgroundColor'], '::before'))[0], cream, 'the topic picker is flat cream');
  assert.equal((await q(page, '.vbar .vb-ic', ['backgroundColor']))[0], 'rgb(227, 167, 47)', 'a mustard disc round the topic icon');
  assert.equal((await q(page, '.masthead h1', ['fontSize']))[0], '44px');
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
  assert.equal((await q(page, '.masthead h1', ['fontSize']))[0], '34px');
  assert.ok(await visible(page, '.logo.glass-logo') && !(await visible(page, '.logo.vintage-logo')), 'the Sea glass icon by the title');
  assert.match(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'), /icon-glass-180\.png/, 'the Sea glass Home Screen icon');
  assert.equal(await page.getAttribute('meta[name="apple-mobile-web-app-status-bar-style"]', 'content'), 'black-translucent');
  assert.equal(await page.getAttribute(`meta[name="theme-color"][media*="${scheme}"]`, 'content'), light ? '#EEF2F0' : '#0D1213');
}
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

let { ctx, page } = await newPage('light');

await test('Latest: every topic\'s stories newest first, the newest large when it has a picture, each with its topic and source', async () => {
  assert.equal((await page.locator('#vbName').innerText()).trim(), 'Latest');
  assert.deepEqual(await titles(page), ['Council votes to reopen the library', 'Organoids grown from stem cells repair a gut', 'Rail strike called off after late talks', 'Summit ends with a trade deal', 'A chatbot learns to say it does not know', 'A faster iPSC protocol']);
  assert.equal(await page.locator('#feed a.lead').count(), 1, 'the newest, with a picture, leads');
  assert.match((await page.locator('#feed a.row .meta').first().innerText()).replace(/\s+/g, ' '), /Stem cells · Nature/);
  assert.match((await page.locator('#feed .status').innerText()).trim(), /^Updated .+ · BBC, Nature$/);
  assert.ok(await page.locator('#filterbar').isHidden(), 'no bar of filters on Latest');
  await shot(page, 'latest');
});

await test('Vintage by default, drawn in the Retro look: Futura, flat cream cards, mustard, atomic shapes (light)', async () => {
  await retroLook(page, 'light');
});

await test('the topic picker: Latest, then the topics A to Z, and no Sport; picking one shows its stories and is remembered', async () => {
  await page.click('#viewBtn');
  assert.deepEqual((await page.locator('#viewMenu button').allInnerTexts()).map(t => t.trim()), ['Latest', 'AI', 'Stem cells', 'UK', 'World']);
  await page.click('#viewMenu [data-topic="uk"]');
  assert.equal(await page.locator('#viewMenu').isHidden(), true, 'the menu closes on a pick');
  assert.equal((await page.locator('#vbName').innerText()).trim(), 'UK');
  assert.deepEqual(await titles(page), ['Council votes to reopen the library', 'Rail strike called off after late talks']);
  assert.equal(await page.evaluate(() => localStorage.getItem('news.topic')), '"uk"');
  await page.reload(); await page.waitForSelector('#feed .row, #feed .lead');
  assert.equal((await page.locator('#vbName').innerText()).trim(), 'UK');
  await page.click('#viewBtn'); await page.keyboard.press('Escape');
  assert.equal(await page.locator('#viewMenu').isHidden(), true, 'Escape closes it');
});

await test('Stem cells: a time range and its sources in a bar; Today narrows the list, Sources picks them, Show everything puts it back', async () => {
  await pick(page, 'stemcells');
  assert.ok(await page.locator('#filterbar').isVisible());
  assert.deepEqual((await page.locator('#filterbar .seg').allInnerTexts()).map(t => t.trim()), ['All', 'Today', '7 days', '30 days']);
  assert.equal(await page.locator('#feed .new').count(), 1, 'today\'s paper has the New tag');
  await page.locator('#filterbar .seg', { hasText: '7 days' }).click();
  assert.deepEqual(await titles(page), ['Organoids grown from stem cells repair a gut']);
  await page.locator('#filterbar .seg', { hasText: 'All' }).click();
  await page.click('#filterbar [data-action="edit-sources"]');
  await page.waitForSelector('#src-sheet.open:not([hidden])');
  await page.locator('#src-body .opt', { hasText: 'Cell Stem Cell' }).click();
  assert.equal((await page.locator('#src-show').innerText()).trim(), 'Show 1 story');
  await page.click('#src-show');
  await page.waitForSelector('#src-sheet', { state: 'hidden' });
  assert.deepEqual(await titles(page), ['A faster iPSC protocol']);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('news.filters'))), { stemcells: { sources: ['cell stem cell'], days: 0 } });
  await page.click('#filterbar [data-action="reset-sources"]');
  assert.equal((await titles(page)).length, 2);
  await shot(page, 'stemcells');
});

await test('the sparkle on a story opens its summary sheet, asked of /news/api/', async () => {
  const before = requested.length;
  await page.locator('#feed .sum-btn').first().click();
  await page.waitForSelector('#ai-sheet.open:not([hidden])');
  await page.waitForFunction(() => document.querySelector('#ai-body .ai-err'));
  assert.ok(requested.slice(before).includes('/news/api/summarize'));
  assert.match(await page.locator('#ai-body').innerText(), /Organoids grown from stem cells repair a gut/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#ai-sheet', { state: 'hidden' });
});

await test('Sport has gone to its own app: no sport files asked for, nothing left of its sheets, and an old link to the scores opens Sports', async () => {
  assert.deepEqual(requested.filter(p => /sport-catalog|leagues\.json|scores\.json|^\/sports\//.test(p)), [], 'nothing of Sports\' is read');
  assert.equal(await page.locator('#sheet, #match-sheet, #toast, .teamchips').count(), 0);
  // a phone that had Sport open, with a copy of the headlines from before: Latest, and no Sport in the picker or the list
  const o = await newPage('light', { 'news.topic': 'sport', 'news.sport.picks': ['team:football:liverpool'] }, { old: true });
  assert.equal((await o.page.locator('#vbName').innerText()).trim(), 'Latest');
  await o.page.click('#viewBtn');
  assert.ok(!(await o.page.locator('#viewMenu button').allInnerTexts()).some(t => /sport/i.test(t)), 'no Sport topic');
  await o.page.keyboard.press('Escape');
  assert.ok(!(await titles(o.page)).includes('Liverpool edge a thriller'), 'sport stories are not in Latest');
  await o.ctx.close();
  const l = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const lp = await l.newPage();
  await lp.addInitScript(() => { localStorage.setItem('aos.seen', JSON.stringify({ news: '999', sports: '999' })); });
  await lp.goto(BASE + '/news/?sport=scores&league=eng.1&game=7');
  await lp.waitForURL(u => u.pathname === '/sports/');
  assert.equal(new URL(lp.url()).search, '?sport=scores&league=eng.1&game=7', 'the link goes on as it was');
  await l.close();
});

await test('dark mode', async () => {
  const d = await newPage('dark');
  await retroLook(d.page, 'dark');
  await shot(d.page, 'latest-retro-dark');
  await d.ctx.close();
});

await test('Standard (Sea glass), light and dark: the glass look, no sky, the glass icon and status bar', async () => {
  for (const scheme of ['light', 'dark']) {
    const g = await newPage(scheme, {}, { design: 'glass' });
    await glassLook(g.page, scheme);
    await shot(g.page, 'latest-glass-' + scheme);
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
  await s.page.click('#set-body [data-design="glass"]');
  assert.equal(await look(), 'glass', 'Standard at once');
  assert.equal(await checked('glass'), 'true');
  assert.ok(await s.page.isVisible('#set-sheet'), 'the sheet stays open');
  assert.equal(await s.page.evaluate(() => localStorage.getItem('design.news')), 'glass');
  await s.page.keyboard.press('Escape');
  await s.page.waitForSelector('#set-sheet', { state: 'hidden' });
  await s.page.reload(); await s.page.waitForSelector('#feed .row, #feed .lead');
  await glassLook(s.page, 'light');
  await s.page.click('#setBtn');
  await s.page.waitForSelector('#set-sheet.open:not([hidden])');
  await s.page.click('#set-body [data-design="vintage"]');
  assert.equal(await look(), 'vintage');
  await s.page.click('#set-sheet .close-btn');
  await s.page.waitForSelector('#set-sheet', { state: 'hidden' });
  await s.page.reload(); await s.page.waitForSelector('#feed .row, #feed .lead');
  await retroLook(s.page, 'light');
  await s.ctx.close();
});

await test('the old News Vintage address: its data moved to News\' names once, News\' files and route', async () => {
  const before = requested.length;
  const raw = { 'aos.seen': JSON.stringify({ newsvintage: '999' }), 'newsv.topic': '"uk"', 'newsv.filters': JSON.stringify({ stemcells: { sources: [], days: 7 } }) };
  const o = await newPage('light', {}, { raw, at: '/newsvintage/' });
  assert.equal((await o.page.locator('#vbName').innerText()).trim(), 'UK', 'its topic, now News\'');
  const got = await o.page.evaluate(() => ({ topic: localStorage.getItem('news.topic'), filters: localStorage.getItem('news.filters'), seen: JSON.parse(localStorage.getItem('aos.seen') || '{}'), old: localStorage.getItem('newsv.topic'), look: document.documentElement.dataset.look }));
  assert.equal(got.topic, '"uk"'); assert.equal(got.filters, '{"stemcells":{"sources":[],"days":7}}');
  assert.equal(got.seen.news, '999', 'what it had seen carries over: no walkthrough again');
  assert.equal(got.old, '"uk"', 'nothing old is deleted');
  assert.equal(got.look, 'vintage');
  // the headlines are News' own, and the summaries go to News' route
  await o.page.locator('#feed .sum-btn').first().click();
  await o.page.waitForSelector('#ai-sheet.open:not([hidden])');
  await o.page.waitForTimeout(300);
  const mine = requested.slice(before);
  for (const f of ['/news/data/news.json', '/news/api/summarize']) assert.ok(mine.includes(f), f + ' asked for: ' + mine.filter(p => !/\.(js|svg|png)$/.test(p)));
  assert.deepEqual(mine.filter(p => /^\/newsvintage\/(data|api)\//.test(p)), [], 'nothing from /newsvintage/ but the page');
  await o.page.keyboard.press('Escape');
  // once only: a later change to the old keys is not copied again
  await o.page.evaluate(() => localStorage.setItem('newsv.topic', '"world"'));
  await o.page.reload(); await o.page.waitForSelector('#feed .row, #feed .lead');
  assert.equal(await o.page.evaluate(() => localStorage.getItem('news.topic')), '"uk"', 'moved once only');
  assert.deepEqual(await o.page.evaluate(() => window.__csp || []), []);
  await o.ctx.close();
});

await test('nothing trips the Content Security Policy, and no script errors', async () => {
  assert.deepEqual(await page.evaluate(() => window.__csp || []), []);
  assert.deepEqual(errors, []);
});

await browser.close();
server.close();
console.log(`${n} News tests passed`);
