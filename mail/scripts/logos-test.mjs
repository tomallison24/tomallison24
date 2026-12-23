// Telling emails apart in Mail's list, in headless Chromium at iPhone size with a stand-in Gmail and logo route:
//   - a company Gmail confirmed has its logo on a rounded square; one with no logo its letter; a person their initial in a circle;
//   - a forged email (Gmail didn't confirm it) never gets the company's logo, nor asks for it;
//   - only companies' domains are sent, once each a visit, and nothing about them is stored on the phone;
//   - a tap on the logo opens the email, which shows it too; Settings > Inbox turns them off and on;
//   - the point first: the subject on top, a code, amount or day beside it for a confirmed company only, readable in
//     every design; a person keeps their preview; Settings > Inbox turns it off (sender on top, as before);
//   - signed out of aOS, nothing is asked and the letters stay; no design has a script error or runs off the side.
// Needs Playwright with Chromium (npm i -g playwright):  node mail/scripts/logos-test.mjs [folder for screenshots]
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname), SHOTS = process.argv[2] || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
  r.end(fs.readFileSync(f));
});
await new Promise(res => server.listen(0, '127.0.0.1', res));
const BASE = 'http://localhost:' + server.address().port;

const svg = (bg, body) => 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 24 24"><rect width="24" height="24" fill="' + bg + '"/>' + body + '</svg>').toString('base64');
const LOGOS = {
  'northwind-bank.com': svg('#0E5A3C', '<path d="M5 10l7-4.5 7 4.5z" fill="#fff"/><path d="M7 11.5v5M12 11.5v5M17 11.5v5M5 18h14" stroke="#fff" stroke-width="1.8"/>'),
  'skylark-air.com': svg('#0B74C4', '<path d="M4 14.500C9 14 13 11 20 6c-2 6-6 10-11 11z" fill="#fff"/>'),
  // a browser tab's icon, 16 px: drawn small on its tile
  'tiny-shop.com': 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'mail/icon-180.png')).toString('base64'),
  'plain-letters.com': null,
};
const pass = d => 'mx.google.com; dkim=pass header.i=@' + d + '; dmarc=pass (p=REJECT) header.from=' + d;
const MSGS = [
  ['Mom <mom@gmail.com>', 'Are you bringing the pie?', pass('gmail.com')],
  ['Northwind Bank <alerts@email.northwind-bank.com>', 'Your statement is ready', pass('northwind-bank.com')],
  ['Skylark Air <hello@skylark-air.com>', 'Time to check in', pass('skylark-air.com')],
  ['Northwind Bank <alerts@northwind-bank.com>', 'Urgent: confirm your password', 'mx.google.com; dkim=none; dmarc=fail header.from=northwind-bank.com'],
  ['Plain Letters <news@plain-letters.com>', 'January news', pass('plain-letters.com')],
  ['Tiny Shop <hi@tiny-shop.com>', 'Tiny Shop: finish signing in', pass('tiny-shop.com')],
  ['Skylark Air <hello@skylark-air.com>', 'Your receipt', pass('skylark-air.com')],
];
const START = Date.now();
const SNIPS = ['Dad says apple, I say pecan. Need to know by tonight', 'Balance $412.60. Payment is due', 'Your flight to Denver leaves today', 'Your account was charged $499.00. Confirm your password', 'What we have planned for the new year', 'Your sign-in code is 482913', 'Total $1,215.99 charged to card ending 1111'];
const H = (name, value) => ({ name, value });
const message = (i, full) => ({ id: 'm' + i, threadId: 't' + i, labelIds: i < 5 ? ['INBOX', 'UNREAD'] : ['INBOX'], internalDate: String(START - i * 10), snippet: SNIPS[i],
  payload: { mimeType: 'text/plain', headers: [H('From', MSGS[i][0]), H('Subject', MSGS[i][1]), H('Authentication-Results', MSGS[i][2])], body: full ? { size: 5, data: 'SGVsbG8' } : { size: 0 } } });
const gmail = route => {
  const u = new URL(route.request().url()), p = u.pathname.replace('/gmail/v1/users/me', ''), json = o => route.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
  if (p === '/profile') return json({ emailAddress: 'me@example.com' });
  if (p === '/labels') return json({ labels: [{ id: 'INBOX', name: 'INBOX', type: 'system' }] });
  const q = u.searchParams.get('q') || '';
  if (p === '/threads') return json(q && !/^in:inbox( -in:chats)?$/.test(q) ? {} : { threads: MSGS.map((_, i) => ({ id: 't' + i, historyId: '5' })) });
  const t = /^\/threads\/t(\d)$/.exec(p);
  if (t) return json({ id: 't' + t[1], historyId: '5', messages: [message(+t[1], u.searchParams.get('format') === 'full')] });
  return json({});
};

const browser = await chromium.launch();
async function phone({ look = 'vintage', scheme = 'light', session = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, serviceWorkers: 'block' });
  const asks = [];
  await ctx.route(/^https?:\/\/(?!localhost)/, r => /^https:\/\/gmail\.googleapis\.com\//.test(r.request().url()) ? gmail(r) : r.abort());
  await ctx.route('**/mail/api/logos', r => {   // two at a time, as the server looks new ones up
    const { domains } = r.request().postDataJSON(); asks.push(domains);
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ logos: Object.fromEntries(domains.slice(0, 2).map(d => [d, LOGOS[d]])), later: domains.slice(2) }) });
  });
  const token = JSON.stringify({ t: 'TEST-TOKEN', exp: Date.now() + 3600e3, scope: 'https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.settings.basic' });
  await ctx.addInitScript(s => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); },
    { 'aos.seen': JSON.stringify({ mail: '999' }), 'mail.token': token, 'mail.token.ever': '1', 'mail.hint': 'me@example.com', 'mail.swept': String(Date.now()), 'mail.daysMonthly': '1', 'aos.signin.asked': '1', 'aos.sky': 'day', 'mail.swipeHint': '1', 'design.mail': look,
      ...(session ? { 'aos.session': JSON.stringify({ token: 'a.b', user: { id: 'u1', name: 'Pat' } }) } : {}) });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await p.goto(BASE + '/mail/');
  await p.waitForSelector('li[data-id="t6"]');
  return { ctx, p, errs, asks };
}
const at = (p, i) => p.locator('li[data-id="t' + i + '"] .rowtop > .avatar');
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

const A = await phone();
await test('a logo for each company Gmail confirmed, a letter where there is none, a circle for a person, none for a forgery', async () => {
  await at(A.p, 5).locator('img').waitFor();
  assert.deepEqual(await Promise.all(MSGS.map((_, i) => at(A.p, i).locator('img').count())), [0, 1, 1, 0, 0, 1, 1]);
  assert.deepEqual(await Promise.all(MSGS.map((_, i) => at(A.p, i).evaluate(e => e.classList.contains('co')))), [false, true, true, true, true, true, true]);
  assert.equal(await at(A.p, 0).innerText(), 'M'); assert.equal(await at(A.p, 4).innerText(), 'P');
  if (SHOTS) { await A.p.waitForTimeout(700); await A.p.screenshot({ path: path.join(SHOTS, 'list.png') }); }
});
const fact = (p, i) => p.locator('li[data-id="t' + i + '"] .fact');
await test('the point first: the subject on top, the fact at the side for confirmed companies only, a person\'s preview kept', async () => {
  const facts = await Promise.all(MSGS.map(async (_, i) => await fact(A.p, i).count() ? fact(A.p, i).textContent() : null));
  assert.deepEqual(facts, [null, '$412.60', 'Today', null, null, '482 913', '$1,215.99']);
  const rows = await A.p.$$eval('#screen li .open', els => els.map(e => [e.firstElementChild.textContent, !!e.querySelector('.snip')]));
  assert.deepEqual(rows[0], ['Are you bringing the pie?', true]); assert.deepEqual(rows[5], ['Finish signing in', false]);
});
await test('only the companies\' domains are sent, once each; nothing about them is stored', async () => {
  assert.deepEqual(A.asks[0].slice().sort(), ['northwind-bank.com', 'plain-letters.com', 'skylark-air.com', 'tiny-shop.com']);
  assert.equal(A.asks.length, 2);
  await A.p.evaluate(() => document.querySelector('#screen')); await A.p.waitForTimeout(200);
  assert.equal(A.asks.length, 2);
  assert.doesNotMatch(await A.p.evaluate(() => JSON.stringify(localStorage)), /northwind|skylark|tiny-shop/);
});
await test('Settings > Inbox turns logos off, and on again', async () => {
  await A.p.click('[data-act="settings"], [data-act="open-settings"], #setBtn, [aria-label="Settings"]'); await A.p.waitForSelector('#stBody [data-act="logos-toggle"]');
  const flip = () => A.p.evaluate(() => document.querySelector('#stBody [data-act="logos-toggle"]').click());
  const point = () => A.p.evaluate(() => document.querySelector('#stBody [data-act="point-toggle"]').click());
  await point(); await A.p.waitForFunction(() => !document.querySelector('#screen .fact') && document.querySelector('#screen li .open').firstElementChild.classList.contains('who'));
  await point(); await A.p.waitForFunction(() => document.querySelectorAll('#screen .fact').length === 4);
  await flip(); await A.p.waitForFunction(() => !document.querySelector('#screen .avatar img'));
  await flip(); await A.p.waitForFunction(() => document.querySelectorAll('#screen .avatar img').length === 4);
  await A.p.click('[data-act="settings-done"]'); await A.p.waitForTimeout(500);
});
await test('a tap on the logo opens the email, with the logo on it', async () => {
  await at(A.p, 1).click();
  await A.p.waitForSelector('#rbody .avatar.co img');
  if (SHOTS) { await A.p.waitForTimeout(600); await A.p.screenshot({ path: path.join(SHOTS, 'open.png') }); }
  assert.deepEqual(A.errs, []); await A.ctx.close();
});
await test('signed out of aOS: nothing asked, letters', async () => {
  const B = await phone({ session: false }); await B.p.waitForTimeout(400);
  assert.equal(B.asks.length, 0); assert.equal(await B.p.locator('.avatar img').count(), 0); assert.equal(await at(B.p, 1).innerText(), 'N');
  assert.deepEqual(B.errs, []); await B.ctx.close();
});
await test('every design, light and dark: no errors, nothing off the side', async () => {
  await Promise.all([['vintage', 'dark'], ['glass', 'light'], ['glass', 'dark'], ['layers', 'dark'], ['layers', 'light'], ['grid', 'dark'], ['material', 'light'], ['material', 'dark']].map(async ([look, scheme]) => {
    const L = await phone({ look, scheme });
    await at(L.p, 5).locator('img').waitFor(); await L.p.waitForTimeout(900);
    const faint = await L.p.$$eval('#screen .fact', els => els.map(e => {   // the words on their pill, 4.5 to 1
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
      const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      const s = getComputedStyle(e), bg = rgb(s.backgroundColor), a = lum(rgb(s.color)), b = lum(bg);
      return [e.className, +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(1), bg[3]];
    }).filter(([, r, alpha]) => r < 4.5 || alpha < 250));
    assert.deepEqual(faint, [], look + ' ' + scheme);
    assert.ok(await L.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), look);
    if (SHOTS) await L.p.screenshot({ path: path.join(SHOTS, look + '-' + scheme + '.png') });
    assert.deepEqual(L.errs, []); await L.ctx.close();
  }));
});
console.log(n + ' logo tests passed');
await browser.close(); server.close();
