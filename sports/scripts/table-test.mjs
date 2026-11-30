// Checks Sports' table (the Tables page, and a team's page): a league's standings from ESPN, read
// live and refreshed on the scores timer, with stand-ins for ESPN (no network):
// the soccer shape (one table, a rank, points, ESPN's zone colours), the US shape
// (conferences, wins and losses), a league with no table, ESPN not answering (the
// last table seen is kept), teams in play marked, the teams you follow tinted, and
// a result moving the table on the next refresh.
// The Premier League's table is a real answer from ESPN's standings feed (October 2026,
// trimmed: scripts/fixtures/espn-eng1-standings.json); the US conferences and the empty
// league are made up in the same shape. ESPN's feed is undocumented, so this checks the
// app's reading of it, not a promise about ESPN.
//   node sports/scripts/table-test.mjs [repo root]
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.argv[2] || new URL('../..', import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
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
let passed = 0;
const DEBUG = !!process.env.DEBUG;
const test = async (name, fn) => { try { await fn(); passed++; console.log('ok - ' + name); } catch (e) { console.log('not ok - ' + name + '\n  ' + String(e.message || e).split('\n').slice(0, DEBUG ? 30 : 1).join('\n  ')); await browser.close(); server.close(); process.exit(1); } };

// ---- stand-ins for ESPN ----
const stat = (name, abbreviation, value, displayValue) => ({ name, abbreviation, value, displayValue: displayValue ?? String(value) });
const team = (displayName, shortDisplayName) => ({ id: displayName, displayName, shortDisplayName, logos: [{ href: 'https://a.espncdn.com/x.png' }] });
const soccerEntry = (t, rank, gp, w, d, l, gd, pts, note) => ({ team: t, ...(note ? { note } : {}),
  stats: [stat('rank', 'R', rank), stat('gamesPlayed', 'GP', gp), stat('wins', 'W', w), stat('ties', 'D', d), stat('losses', 'L', l),
    stat('pointsFor', 'F', 0), stat('pointDifferential', 'GD', gd, (gd > 0 ? '+' : '') + gd), stat('points', 'P', pts)] });
// The real Premier League table; soccer(pts) is the same with the leaders' points changed.
const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'sports/scripts/fixtures/espn-eng1-standings.json'), 'utf8'));
const soccer = pts => { const j = JSON.parse(JSON.stringify(real)); const p = j.children[0].standings.entries[0].stats.find(x => x.name === 'points'); p.value = pts; p.displayValue = String(pts); return j; };
const us = { name: 'NBA', children: ['Eastern Conference', 'Western Conference'].map((c, i) => ({ name: c, standings: { entries: [
  { team: team('Boston Celtics' + i, 'Celtics' + i), stats: [stat('wins', 'W', 10), stat('losses', 'L', 2), stat('winPercent', 'PCT', 0.833, '.833'), stat('gamesBehind', 'GB', 0, '-'), stat('streak', 'STRK', 3, 'W3')] },
  { team: team('Miami Heat' + i, 'Heat' + i), stats: [stat('wins', 'W', 8), stat('losses', 'L', 4), stat('winPercent', 'PCT', 0.667, '.667'), stat('gamesBehind', 'GB', 2, '2'), stat('streak', 'STRK', -1, 'L1')] },
] } })) };
const board = live => ({ events: [{ id: '1', date: '2026-10-11T15:30:00Z', status: { type: { state: live ? 'in' : 'post', shortDetail: live ? "63'" : 'FT' } }, competitions: [{ competitors: [
  { homeAway: 'home', team: { displayName: 'Liverpool', shortDisplayName: 'Liverpool' }, score: '0' }, { homeAway: 'away', team: { displayName: 'Manchester City', shortDisplayName: 'Man City' }, score: '2' }] }] }] });

const calls = [];
const LATENCY = +process.env.LATENCY || 0;
let answers = {};      // 'eng.1' -> { standings, live } or 'fail'
async function open(extra = {}, init = {}) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (/^site(\.web)?\.api\.espn\.com$/.test(u.hostname)) {
      if (LATENCY) await new Promise(r => setTimeout(r, LATENCY));   // a slow network, as on CI
      const m = /sports\/([^/]+\/[^/]+)\/(standings|scoreboard)/.exec(u.pathname);
      const id = m && m[1].split('/')[1].replace(/^(\d+)$/, 'rugby.$1');
      const a = answers[id === 'nba' ? 'nba' : id] ;
      calls.push(u.pathname);
      const cors = { 'access-control-allow-origin': '*' };
      if (!m || !a || a === 'fail') return route.fulfill({ status: 503, headers: cors, body: '{}' });
      const body = m[2] === 'standings' ? a.standings : board(a.live);
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    }
    if (u.origin !== BASE) return route.abort('internetdisconnected');
    if (u.pathname.includes('/api/')) return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    return route.continue();
  });
  await ctx.addInitScript(([init]) => {
    localStorage.setItem('aos.seen', JSON.stringify({ sports: '999' }));
     localStorage.setItem('sports.table.full', 'true');
    localStorage.setItem('sports.view', '"tables"');      // the Tables page   // the whole table, as Full table shows it (the short one has a step of its own, last)
    for (const [k, v] of Object.entries(init)) localStorage.setItem(k, JSON.stringify(v));
  }, [init]);
  const page = await ctx.newPage();
  await page.clock.install();                // the refresh timer is played forward, not waited for
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  return { ctx, page, errors };
}
const rows = page => page.$$eval('.trow:not(.thead):not(.tgap)', rs => rs.map(r => ({ rank: r.querySelector('.tr-rank').textContent, team: r.querySelector('.gname').textContent, cells: [...r.querySelectorAll('.tc')].map(c => c.textContent), me: r.classList.contains('me'), playing: !!r.querySelector('.live-dot'), zone: r.hasAttribute('data-zone') })));

answers = { 'eng.1': { standings: soccer(15), live: true }, nba: { standings: us, live: false }, 'rugby.267979': { standings: {}, live: false } };
{
  const { ctx, page, errors } = await open();
  await page.goto(BASE + '/sports/index.html');
  await page.waitForSelector('.trow:not(.thead) .tr-team');

  await test('Sport\'s page has a Table, and it opens on the Premier League', async () => {
    assert.equal(await page.locator('#sp-table .sect-head h3').innerText().then(t => t.trim().toLowerCase()), 'table');
    assert.match(await page.textContent('[data-menu-btn="table"]'), /Premier League/);
  });
  await test('the table is by rank, with ESPN\'s own column labels, points last', async () => {
    assert.deepEqual(await page.$$eval('.trow.thead .tc', c => c.map(x => x.textContent)), ['GP', 'W', 'D', 'L', 'GD', 'P']);
    const r = await rows(page);
    assert.equal(r.length, 20);
    assert.deepEqual(r.slice(0, 4).map(x => x.team), ['Man City', 'Arsenal', 'Brighton', 'Brentford']);
    assert.deepEqual(r[0].cells, ['5', '5', '0', '0', '+8', '15']);
    assert.deepEqual(r.map(x => x.rank), Array.from({ length: 20 }, (_, i) => String(i + 1)));
  });
  await test('ESPN\'s zones show as a bar and a key', async () => {
    const r = await rows(page);
    assert.deepEqual(r.map(x => x.zone), r.map((_, i) => i < 5 || i >= 17), 'four Champions League, one Europa League (ESPN sent its colour as ##B5E7CE), three relegation');
    assert.deepEqual(await page.$$eval('.tkey span', s => s.map(x => x.textContent)), ['Champions League', 'Europa League', 'Relegation']);
  });
  await test('teams in play have a live dot', async () => {
    assert.deepEqual((await rows(page)).map(x => x.team).filter((_, i, a) => true).filter(t => ['Man City', 'Liverpool'].includes(t)), ['Man City', 'Liverpool']);
    assert.deepEqual((await rows(page)).filter(x => x.playing).map(x => x.team), ['Man City', 'Liverpool']);
  });
  await test('another league from the pill: US conferences, with wins, losses and their own labels', async () => {
    await page.click('[data-menu-btn="table"]');
    await page.click('[data-for="table"][data-league="nba"]');
    await page.waitForFunction(() => document.querySelectorAll('.tgname').length === 2);
    assert.deepEqual(await page.$$eval('.tgname', g => g.map(x => x.textContent)), ['Eastern Conference', 'Western Conference']);
    assert.deepEqual(await page.$$eval('.trow.thead', h => h.map(r => [...r.querySelectorAll('.tc')].map(x => x.textContent).join(' '))), ['W L PCT GB', 'W L PCT GB']);
    const r = await rows(page);
    assert.deepEqual(r[0].cells, ['10', '2', '.833', '-']);
    assert.equal(await page.evaluate(() => localStorage.getItem('sports.table.league')), '"nba"');
  });
  await test('a league ESPN has no table for says so, and the pill stays', async () => {
    await page.click('[data-menu-btn="table"]');
    await page.click('[data-for="table"][data-league="rugby.267979"]');
    await page.waitForSelector('.notice');
    assert.match(await page.textContent('.notice'), /No table for Premiership Rugby/);
    assert.ok(await page.locator('[data-menu-btn="table"]').count());
  });
  await test('a result moves the table on the next refresh (the scores timer)', async () => {
    const asked = calls.length;
    await page.click('[data-menu-btn="table"]');
    await page.click('[data-for="table"][data-league="eng.1"]');
    // The saved table shows at once; wait for the fresh answer (standings and scoreboard), and
    // for the app to have set its timer, before playing the minute forward.
    for (let i = 0; calls.length < asked + 2 && i < 100; i++) await new Promise(r => setTimeout(r, 50));
    await page.waitForTimeout(300);
    answers['eng.1'] = { standings: soccer(18), live: false };
    const before = calls.filter(c => c.includes('/standings')).length;
    await page.clock.fastForward(61000);          // a game is in play: a minute
    await page.waitForFunction(() => document.querySelector('.trow:not(.thead) .tc.last').textContent === '18', null, { timeout: 8000 });
    assert.ok(calls.filter(c => c.includes('/standings')).length > before);
    assert.deepEqual((await rows(page)).filter(x => x.playing), [], 'the dots go when the game ends');
  });
  await test('ESPN not answering: the last table seen stays, marked as a saved copy', async () => {
    answers['eng.1'] = 'fail';
    await page.clock.fastForward(310000);
    await page.waitForFunction(() => /saved copy/.test(document.querySelector('#sp-table .status').textContent), null, { timeout: 8000 });
    assert.equal((await rows(page)).length, 20);
  });
  await test('no errors', () => assert.deepEqual(errors, []));
  await ctx.close();
}
{
  answers = { 'eng.1': { standings: soccer(15), live: false }, nba: { standings: us, live: false } };
  const { ctx, page } = await open({}, { 'sports.picks': ['team:football:liverpool'] });
  await page.goto(BASE + '/sports/index.html');
  await page.waitForSelector('.trow:not(.thead) .tr-team');
  await test('the team you follow is tinted, and only leagues your filters allow are in the pill', async () => {
    assert.deepEqual((await rows(page)).filter(x => x.me).map(x => x.team), ['Liverpool']);
    assert.equal(await page.locator('[data-for="table"][data-league="nba"]').count(), 0);
  });
  await ctx.close();
}
{
  answers = { 'eng.1': 'fail' };
  const { ctx, page } = await open();
  await page.goto(BASE + '/sports/index.html');
  await test('ESPN not answering and nothing seen before: says so, and Try again works', async () => {
    await page.waitForSelector('[data-action="retry-table"]');
    answers = { 'eng.1': { standings: soccer(15), live: false } };
    await page.click('[data-action="retry-table"]');
    await page.waitForSelector('.trow:not(.thead) .tr-team');
  });
  await ctx.close();
}
{
  answers = { 'eng.1': { standings: soccer(15), live: false } };
  const { ctx, page } = await open();
  await page.goto(BASE + '/sports/index.html');
  await page.waitForSelector('.trow:not(.thead) .tr-team');
  await test('the Table view is kept: reopened, it opens on the table at once, from the saved copy', async () => {
    answers = { 'eng.1': 'fail' };
    await page.reload();
    await page.waitForSelector('.trow:not(.thead) .tr-team');
    assert.equal((await rows(page)).length, 20);
  });
  await ctx.close();
}
{
  // The short table (what a phone shows until Full table is tapped), on a team's page
  answers = { 'eng.1': { standings: soccer(15), live: false } };
  const { ctx, page } = await open({}, { 'sports.table.full': false, 'sports.quick': 'team:football:liverpool' });
  await page.goto(BASE + '/sports/index.html');
  await page.waitForSelector('.trow:not(.thead) .tr-team');
  await test('the table is short until you ask: the top four, your team with the one above and below, gaps marked; Full table shows it all, and is remembered', async () => {
    const short = (await rows(page)).filter(x => x.rank);
    assert.ok(short.length < 20 && short.length >= 5, 'a short table: ' + short.length + ' rows');
    assert.deepEqual(short.slice(0, 4).map(x => x.rank), ['1', '2', '3', '4']);
    const at = short.findIndex(x => x.me);
    assert.ok(at > 0 && short[at].team === 'Liverpool', 'your team is in it: ' + short.map(x => x.team));
    assert.equal(Number(short[at - 1].rank), Number(short[at].rank) - 1, 'with the team above it');
    assert.ok(await page.locator('.trow.tgap').count() >= 1, 'a gap where rows are left out');
    assert.equal((await page.locator('[data-action="table-full"]').innerText()).trim(), 'Full table');
    await page.click('[data-action="table-full"]');
    assert.equal((await rows(page)).filter(x => x.rank).length, 20);
    assert.equal((await page.locator('[data-action="table-full"]').innerText()).trim(), 'Show less');
    assert.equal(await page.evaluate(() => localStorage.getItem('sports.table.full')), 'true');
  });
  await ctx.close();
}
await browser.close();
server.close();
console.log(passed + ' tests passed');
