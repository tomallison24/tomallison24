// Mail's tags kept out of the inbox (Manage Tags, a tag's Out of inbox / In inbox), in headless Chromium at iPhone size
// with a stand-in Gmail that keeps its labels, filters and messages:
//   - switched on: the tag's sender rule is made again to skip the inbox (Gmail can't change a filter), its mail in the
//     inbox leaves it, the tag goes in the mailbox menu, and its mail is still there when you pick the tag;
//   - another tag and other mail are untouched; an auto-tag's rule (a kind of mail, not a sender) has no switch;
//   - Undo puts it all back; switched off, new mail stays in the inbox again and nothing is moved.
// And a tag's Archive after 30 days (the shared switch on each tag's card, kept per Gmail account on this device):
//   - every tag has its own, off to start, and none on the Marketing bucket (emptied anyway);
//   - switched on, that tag's mail in the inbox older than 30 days (not flagged) leaves the inbox and keeps its tag:
//     only INBOX comes off (batchModify), nothing goes to the Trash; newer mail, flagged mail and other tags stay;
//   - Undo puts it back; Clean up now, and opening Mail when the clean-up is due, archive what has grown old since
//     in the tags that have it on, only those;
//   - switched off, nothing is archived.
// Needs Playwright with Chromium (npm i -g playwright):
//   node mail/scripts/tags-test.mjs
import { createRequire } from 'module';
import { execSync } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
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

// A stand-in Gmail that keeps state: Monarch and Amazon tags, each with a sender rule, a Travel auto-tag (a search),
// and four conversations in the inbox.
const H = (name, value) => ({ name, value });
function makeGmail() {
  const g = {
    labels: [{ id: 'INBOX', name: 'INBOX', type: 'system' }, { id: 'Lmon', name: 'Monarch', type: 'user' }, { id: 'Lamz', name: 'Amazon', type: 'user' }, { id: 'Ltrv', name: 'Travel', type: 'user' }],
    filters: [
      { id: 'f1', criteria: { from: 'email.monarch.com' }, action: { addLabelIds: ['Lmon'] } },
      { id: 'f2', criteria: { from: 'amazon.com' }, action: { addLabelIds: ['Lamz'] } },
      { id: 'f3', criteria: { query: 'from:(united.com) subject:(itinerary)' }, action: { addLabelIds: ['Ltrv'] } },
    ],
    msgs: [
      { id: 'm1', threadId: 't1', labelIds: ['INBOX', 'Lmon'], from: 'Monarch <hello@email.monarch.com>', subject: 'Your weekly recap' },
      { id: 'm2', threadId: 't2', labelIds: ['INBOX', 'Lmon'], from: 'Monarch <hello@email.monarch.com>', subject: 'Budget alert' },
      { id: 'm3', threadId: 't3', labelIds: ['INBOX', 'Lamz'], from: 'Amazon <ship@amazon.com>', subject: 'Your order has shipped' },
      { id: 'm4', threadId: 't4', labelIds: ['INBOX'], from: 'Sam <sam@family.example>', subject: 'Dinner?' },
    ],
    n: 10, batches: [], searches: [], trashed: [],
  };
  g.handle = async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname.replace('/gmail/v1/users/me', ''), m = req.method();
    const json = o => route.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
    const body = () => JSON.parse(req.postData() || '{}');
    const has = (x, q, labels, older = /older_than:(\d+)d/.exec(q)) => (!labels.length || labels.every(l => x.labelIds.includes(l))) && (!/in:inbox/.test(q) || x.labelIds.includes('INBOX'))
      && (!older || (x.days || 0) > +older[1]) && (!/-is:starred/.test(q) || !x.labelIds.includes('STARRED'))   // x.days: how old it is (none: today)
      && !/subject:/.test(q);   // an auto-tag's search (by subject, which this stand-in doesn't read) finds nothing
    if (p === '/profile') return json({ emailAddress: 'me@example.com' });
    if (p === '/labels') return json({ labels: g.labels });
    if (p.startsWith('/labels/')) { const id = p.slice(8); return json({ id, messagesTotal: g.msgs.filter(x => x.labelIds.includes(id)).length, threadsUnread: 0 }); }
    if (p === '/settings/filters' && m === 'GET') return json({ filter: g.filters });
    if (p === '/settings/filters' && m === 'POST') { const f = Object.assign({ id: 'f' + (++g.n) }, body()); g.filters.push(f); return json(f); }
    if (p.startsWith('/settings/filters/') && m === 'DELETE') { g.filters = g.filters.filter(f => f.id !== p.split('/').pop()); return route.fulfill({ status: 204, body: '' }); }
    if (/\/trash$/.test(p)) { g.trashed.push(p); return json({}); }
    if (p === '/messages/batchModify') {
      const b = body(); g.batches.push(b);
      for (const x of g.msgs.filter(x => b.ids.includes(x.id))) x.labelIds = [...new Set(x.labelIds.filter(l => !(b.removeLabelIds || []).includes(l)).concat(b.addLabelIds || []))];
      return route.fulfill({ status: 204, body: '' });
    }
    const q = u.searchParams.get('q') || '', labels = u.searchParams.getAll('labelIds');
    if (p === '/messages') g.searches.push({ q, labels });
    if (p === '/messages') return json({ messages: g.msgs.filter(x => has(x, q, labels)).map(x => ({ id: x.id, threadId: x.threadId })) });
    if (p === '/threads') {
      if (q && !/^in:inbox( -in:chats)?$/.test(q)) return json({});   // the background sorts: nothing
      const ts = [...new Set(g.msgs.filter(x => has(x, q || (labels.length ? '' : 'in:inbox'), labels)).map(x => x.threadId))];
      return json({ threads: ts.map(id => ({ id, historyId: '5' })) });
    }
    const t = /^\/threads\/(t\d)$/.exec(p);
    if (t) {
      const ms = g.msgs.filter(x => x.threadId === t[1]);
      return json({ id: t[1], historyId: '5', messages: ms.map((x, i) => ({ id: x.id, threadId: x.threadId, labelIds: x.labelIds, internalDate: String(Date.now() - (+x.id.slice(1)) * 3600e3), snippet: x.subject,
        payload: { mimeType: 'text/plain', headers: [H('From', x.from), H('Subject', x.subject), H('Date', new Date(Date.now() - i * 3600e3).toUTCString())], body: { size: 0 } } })) });
    }
    return json({});
  };
  return g;
}

const TOKEN = () => JSON.stringify({ t: 'TEST-TOKEN', exp: Date.now() + 3600e3, scope: 'https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.settings.basic' });
const browser = await chromium.launch();
let failed = 0;
const ok = (label, cond, extra) => { if (!cond) failed++; console.log((cond ? 'ok - ' : 'not ok - ') + label + (cond || !extra ? '' : '  ' + extra)); };

async function phone(g) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, route => /^https:\/\/gmail\.googleapis\.com\//.test(route.request().url()) ? g.handle(route) : route.abort());
  await ctx.addInitScript(s => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, { 'aos.seen': JSON.stringify({ mail: '999' }), 'mail.token': TOKEN(), 'mail.token.ever': '1', 'mail.hint': 'me@example.com', 'mail.swept': String(Date.now()), 'mail.daysMonthly': '1', 'aos.signin.asked': '1', 'aos.sky': 'day' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE + '/mail/');
  await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
const openFold = async page => { await page.click('#boxbtn'); await page.waitForTimeout(300); await page.click('#boxmenu [data-act="menu-tags"]'); await page.waitForTimeout(350); };   // the mailbox menu, its Tags row opened
const openTags = async page => { await openFold(page); await page.click('#boxmenu [data-view="rules"]'); await page.waitForTimeout(900); };
const card = (page, name) => page.locator('.card', { has: page.locator('.tchip', { hasText: name }) });
const filterOf = (g, from) => g.filters.find(f => f.criteria.from === from);
const toastText = page => page.evaluate(() => (document.querySelector('#toast') || {}).textContent || '');

{
  const g = makeGmail();
  const { ctx, page, errs } = await phone(g);
  await openTags(page);
  ok('each tag with a sender rule has the switch, In inbox to start', await card(page, 'Monarch').locator('[data-act="tag-skip"]').getAttribute('aria-pressed') === 'false'
    && await card(page, 'Amazon').locator('[data-act="tag-skip"]').count() === 1);
  ok('an auto-tag (a search, not a sender) has no switch', await card(page, 'Travel').locator('[data-act="tag-skip"]').count() === 0);

  await card(page, 'Monarch').locator('[data-act="tag-skip"]').click();
  await page.waitForTimeout(1500);
  const f1 = filterOf(g, 'email.monarch.com');
  ok('switched on: Monarch\'s rule is made again to skip the inbox, still tagging Monarch', f1 && f1.id !== 'f1' && f1.action.removeLabelIds.includes('INBOX') && f1.action.addLabelIds.includes('Lmon'), JSON.stringify(g.filters));
  ok('its mail in the inbox leaves it, keeping the tag', g.msgs.filter(x => x.labelIds.includes('Lmon')).every(x => !x.labelIds.includes('INBOX') && x.labelIds.includes('Lmon')));
  ok('Amazon and other mail stay where they were', g.msgs.find(x => x.id === 'm3').labelIds.includes('INBOX') && g.msgs.find(x => x.id === 'm4').labelIds.includes('INBOX')
    && !filterOf(g, 'amazon.com').action.removeLabelIds);
  ok('the switch says Out of inbox, and the toast says where the mail is', await card(page, 'Monarch').locator('[data-act="tag-skip"]').getAttribute('aria-pressed') === 'true'
    && /Monarch is out of the inbox · 2 moved\. It’s in its tag\./.test(await toastText(page)), await toastText(page));

  if (process.env.SHOTS) {   // to look at: the two tags' cards, once the toast has gone
    await page.waitForTimeout(6000);
    await card(page, 'Amazon').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(process.env.SHOTS, 'mail-tags.png') });
  }
  await page.click('#boxbtn'); await page.waitForTimeout(700);
  const menuH = () => page.$eval('#boxmenu .menu', e => e.getBoundingClientRect().height);
  const monarch = page.locator('#boxmenu [data-act="chip"]', { hasText: 'Monarch' }), folded = await menuH();
  ok('the mailbox menu opens with your tags folded under Tags, Manage tags too', !await monarch.isVisible() && !await page.locator('#boxmenu [data-view="rules"]').isVisible()
    && await page.getAttribute('#boxmenu [data-act="menu-tags"]', 'aria-expanded') === 'false');
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'menu-folded.png') });
  await page.click('#boxmenu [data-act="menu-tags"]'); await page.waitForTimeout(700);
  ok('a tap on Tags opens them in place, on screen, the menu still open', await monarch.isVisible() && await page.locator('#boxmenu [data-view="rules"]').isVisible() && await menuH() > folded + 100
    && await page.$eval('#boxmenu .menu', e => e.getBoundingClientRect().top >= 0));
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'menu-open.png') });
  await page.click('#boxmenu [data-act="menu-tags"]'); await page.waitForTimeout(400);
  ok('and another folds them again', !await monarch.isVisible() && Math.abs(await menuH() - folded) < 1);
  await page.locator('#boxmenu [data-act="chip"]', { hasText: 'Inbox' }).first().click(); await page.waitForTimeout(1200);
  const inbox = await page.$$eval('#list .row .subj, .list .subj, .pills .subj', els => els.map(e => e.textContent));
  ok('the inbox no longer shows Monarch\'s mail', !inbox.some(s => /recap|Budget/.test(s)) && inbox.some(s => /Dinner/.test(s)), inbox.join(' | '));
  await openFold(page);
  await page.locator('#boxmenu [data-act="chip"]', { hasText: 'Monarch' }).click(); await page.waitForTimeout(1200);
  const tagged = await page.$$eval('.list .subj, .pills .subj', els => els.map(e => e.textContent));
  await page.click('#boxbtn'); await page.waitForTimeout(700);
  ok('folded, Tags says which tag you\'re on', await page.textContent('#boxmenu .mfold .now') === 'Monarch');
  if (process.env.SHOTS) for (const [look, scheme] of [['vintage', 'light'], ['vintage', 'dark'], ['glass', 'light'], ['glass', 'dark'], ['layers', 'dark'], ['grid', 'dark'], ['material', 'light'], ['material', 'dark']]) {
    await page.emulateMedia({ colorScheme: scheme }); await page.evaluate(l => localStorage.setItem('design.mail', l), look); await page.reload(); await page.waitForTimeout(1200);
    await openFold(page); await page.locator('#boxmenu [data-act="chip"]', { hasText: 'Monarch' }).click(); await page.waitForTimeout(900);
    await page.click('#boxbtn'); await page.waitForTimeout(700); await page.screenshot({ path: path.join(process.env.SHOTS, `menu-${look}-${scheme}-0.png`) });
    await page.click('#boxmenu [data-act="menu-tags"]'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(process.env.SHOTS, `menu-${look}-${scheme}-1.png`) });
  }
  await page.mouse.click(10, 100); await page.waitForTimeout(300);
  ok('picking the Monarch tag shows its mail', tagged.some(s => /recap/.test(s)) && tagged.some(s => /Budget/.test(s)), tagged.join(' | '));

  // Undo, from a fresh switch
  await openTags(page);
  await card(page, 'Amazon').locator('[data-act="tag-skip"]').click(); await page.waitForTimeout(1500);
  ok('Amazon out of the inbox too', !g.msgs.find(x => x.id === 'm3').labelIds.includes('INBOX') && filterOf(g, 'amazon.com').action.removeLabelIds.includes('INBOX'));
  await page.click('#toast button'); await page.waitForTimeout(1500);
  ok('Undo: Amazon\'s rule stays in the inbox again and its mail is back', g.msgs.find(x => x.id === 'm3').labelIds.includes('INBOX') && !(filterOf(g, 'amazon.com').action.removeLabelIds || []).includes('INBOX'), JSON.stringify(g.filters));

  // switched off: new mail stays in the inbox, nothing is moved back
  await openTags(page);
  await card(page, 'Monarch').locator('[data-act="tag-skip"]').click(); await page.waitForTimeout(1500);
  ok('switched off: Monarch\'s rule keeps mail in the inbox again; what\'s in the tag stays there', !(filterOf(g, 'email.monarch.com').action.removeLabelIds || []).includes('INBOX')
    && g.msgs.filter(x => x.labelIds.includes('Lmon')).every(x => !x.labelIds.includes('INBOX')));
  ok('one rule a sender, never two', g.filters.filter(f => f.criteria.from === 'email.monarch.com').length === 1 && g.filters.filter(f => f.criteria.from === 'amazon.com').length === 1);
  ok('no script errors', !errs.length, errs.join(' | '));
  await ctx.close();
}
// ---- Archive after 30 days, a switch on each tag ----
{
  const g = makeGmail();
  g.labels = [{ id: 'INBOX', name: 'INBOX', type: 'system' }, { id: 'STARRED', name: 'STARRED', type: 'system' }, { id: 'Lmkt', name: 'Marketing', type: 'user' },
    { id: 'Lamz', name: 'Amazon', type: 'user' }, { id: 'Lmon', name: 'Monarch', type: 'user' }, { id: 'Lsch', name: 'School', type: 'user' }, { id: 'Lord', name: 'Orders', type: 'user' }];
  g.filters = [
    { id: 'f1', criteria: { from: 'deals.example' }, action: { addLabelIds: ['Lmkt'], removeLabelIds: ['INBOX'] } },
    { id: 'f2', criteria: { from: 'amazon.com' }, action: { addLabelIds: ['Lamz'] } },
    { id: 'f3', criteria: { from: 'email.monarch.com' }, action: { addLabelIds: ['Lmon'] } },
    { id: 'f4', criteria: { from: 'school.example' }, action: { addLabelIds: ['Lsch'] } },
    { id: 'f5', criteria: { query: 'subject:("your order")' }, action: { addLabelIds: ['Lord'] } },
  ];
  g.msgs = [
    { id: 'm1', threadId: 't1', labelIds: ['INBOX', 'Lamz'], days: 45, from: 'Amazon <ship@amazon.com>', subject: 'Old delivery' },
    { id: 'm2', threadId: 't2', labelIds: ['INBOX', 'Lamz'], days: 3, from: 'Amazon <ship@amazon.com>', subject: 'New delivery' },
    { id: 'm3', threadId: 't3', labelIds: ['INBOX', 'Lamz', 'STARRED'], days: 60, from: 'Amazon <ship@amazon.com>', subject: 'Flagged return' },
    { id: 'm4', threadId: 't4', labelIds: ['INBOX', 'Lmon'], days: 50, from: 'Monarch <hello@email.monarch.com>', subject: 'Old recap' },
    { id: 'm5', threadId: 't5', labelIds: ['INBOX', 'Lsch'], days: 40, from: 'School <office@school.example>', subject: 'Old newsletter' },
    { id: 'm6', threadId: 't6', labelIds: ['INBOX', 'Lord'], days: 35, from: 'Shop <orders@shop.example>', subject: 'Your order' },
    { id: 'm7', threadId: 't7', labelIds: ['INBOX'], days: 90, from: 'Sam <sam@family.example>', subject: 'Untagged and old' },
  ];
  const msg = id => g.msgs.find(x => x.id === id), inInbox = id => msg(id).labelIds.includes('INBOX');
  const sw = (page, name) => card(page, name).locator('[data-act="tag-age"]');
  const { ctx, page, errs } = await phone(g);
  await openTags(page);
  const states = {};
  for (const n of ['Amazon', 'Monarch', 'School', 'Orders']) states[n] = await sw(page, n).getAttribute('aria-checked');
  ok('every tag has its own Archive after 30 days switch, off to start', Object.values(states).every(v => v === 'false'), JSON.stringify(states));
  ok('it is the shared switch, named for its tag, with one sentence under it', await sw(page, 'Amazon').evaluate(b => b.classList.contains('st-sw') && b.getAttribute('aria-label') === 'Archive Amazon after 30 days')
    && /^Takes mail older than 30 days out of the inbox, keeping it in the tag and in search\.$/.test(await card(page, 'Amazon').locator('li[data-age] .snip').textContent()));
  ok('none on the Marketing bucket, which is emptied anyway', await card(page, 'Marketing').locator('[data-act="tag-age"]').count() === 0);

  // on, for Amazon only
  g.batches = []; g.searches = [];
  await sw(page, 'Amazon').click(); await page.waitForTimeout(1500);
  ok('switched on: kept for this Gmail account on this device', await page.evaluate(() => localStorage.getItem('mail.aged')) === JSON.stringify({ 'me@example.com': ['Lamz'] })
    && await sw(page, 'Amazon').getAttribute('aria-checked') === 'true' && await sw(page, 'Monarch').getAttribute('aria-checked') === 'false');
  ok('it asks Gmail for the tag\'s mail in the inbox over 30 days old, not flagged', g.searches.some(x => x.q === 'in:inbox older_than:30d -is:starred' && x.labels.join() === 'Lamz')
    && !g.searches.some(x => /older_than:30d/.test(x.q) && x.labels.join() !== 'Lamz'), JSON.stringify(g.searches));
  ok('the old Amazon mail leaves the inbox and keeps its tag: only INBOX comes off, nothing goes to the Trash',
    !inInbox('m1') && msg('m1').labelIds.includes('Lamz') && g.batches.length === 1 && g.batches[0].ids.join() === 'm1'
    && g.batches[0].removeLabelIds.join() === 'INBOX' && !g.batches[0].addLabelIds && !g.trashed.length, JSON.stringify(g.batches));
  ok('newer Amazon mail, flagged Amazon mail, other tags and untagged mail stay in the inbox', ['m2', 'm3', 'm4', 'm5', 'm6', 'm7'].every(inInbox));
  ok('the toast says how many, and where they are', /1 Amazon email out of the inbox\. It’s in the tag\./.test(await toastText(page)), await toastText(page));
  await page.click('#toast button'); await page.waitForTimeout(1200);
  ok('Undo: it is back in the inbox, and the switch is off', inInbox('m1') && await sw(page, 'Amazon').getAttribute('aria-checked') === 'false'
    && await page.evaluate(() => localStorage.getItem('mail.aged')) === '{}');

  // on for Amazon and Orders; Clean up now takes what has grown old since, only in those
  await sw(page, 'Amazon').click(); await page.waitForTimeout(1200);
  await sw(page, 'Orders').click(); await page.waitForTimeout(1200);
  ok('Orders (an auto-tag) has it too', !inInbox('m6') && msg('m6').labelIds.includes('Lord') && !inInbox('m1'));
  g.msgs.push({ id: 'm8', threadId: 't8', labelIds: ['INBOX', 'Lamz'], days: 31, from: 'Amazon <ship@amazon.com>', subject: 'Grown old' },
    { id: 'm9', threadId: 't9', labelIds: ['INBOX', 'Lord'], days: 33, from: 'Shop <orders@shop.example>', subject: 'Your order, grown old' },
    { id: 'm10', threadId: 't10', labelIds: ['INBOX', 'Lsch'], days: 33, from: 'School <office@school.example>', subject: 'School, grown old' });
  g.batches = []; g.searches = [];
  await page.click('#boxbtn'); await page.waitForTimeout(300); await page.click('#boxmenu [data-view="marketing"]'); await page.waitForTimeout(900);
  await page.click('#foot [data-act="sweep"]'); await page.waitForTimeout(2000);
  ok('Clean up now: what grew old in Amazon and Orders leaves the inbox, keeping its tag', !inInbox('m8') && !inInbox('m9') && msg('m8').labelIds.includes('Lamz') && msg('m9').labelIds.includes('Lord'));
  ok('and only those: Monarch and School, switched off, are left alone, and nothing is trashed', inInbox('m4') && inInbox('m5') && inInbox('m10') && !g.trashed.length
    && g.batches.every(b => b.removeLabelIds.join() === 'INBOX' && !b.addLabelIds) && !g.searches.some(x => /older_than:30d -is:starred/.test(x.q) && /Lmon|Lsch/.test(x.labels.join())), JSON.stringify({ searches: g.searches, batches: g.batches, trashed: g.trashed }));
  ok('its toast says so', /2 old tagged emails out of the inbox/.test(await toastText(page)), await toastText(page));

  // and by itself on opening, when the clean-up is due (every 6 hours)
  g.msgs.push({ id: 'm12', threadId: 't12', labelIds: ['INBOX', 'Lamz'], days: 32, from: 'Amazon <ship@amazon.com>', subject: 'Old by the next open' });
  await page.evaluate(() => localStorage.setItem('mail.swept', '0'));
  await page.reload(); await page.waitForTimeout(2500);
  ok('opening Mail with the clean-up due archives it too', !inInbox('m12') && msg('m12').labelIds.includes('Lamz') && inInbox('m4'));

  // off: nothing is archived
  await openTags(page);
  await sw(page, 'Amazon').click(); await page.waitForTimeout(800);
  await sw(page, 'Orders').click(); await page.waitForTimeout(800);
  g.msgs.push({ id: 'm11', threadId: 't11', labelIds: ['INBOX', 'Lamz'], days: 70, from: 'Amazon <ship@amazon.com>', subject: 'Old, switched off' });
  g.batches = [];
  await page.click('#boxbtn'); await page.waitForTimeout(300); await page.click('#boxmenu [data-view="marketing"]'); await page.waitForTimeout(900);
  await page.click('#foot [data-act="sweep"]'); await page.waitForTimeout(1500);
  ok('switched off: Clean up now archives nothing', inInbox('m11') && !g.batches.length && await page.evaluate(() => localStorage.getItem('mail.aged')) === '{}', JSON.stringify(g.batches));
  ok('no script errors (Archive after 30 days)', !errs.length, errs.join(' | '));
  await ctx.close();
}
await browser.close(); server.close();
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
