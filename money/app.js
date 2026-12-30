"use strict";

// Money: where the family's money goes, from Monarch's alert emails.
//
// - Monarch has no API for its members, but it emails each expense and deposit
//   over the amounts set in its notification settings (set both to $1 and it's
//   every one), and a bank it can no longer sync. parse.js reads those emails;
//   calc.js does the sums.
// - One page, five views from the pill at the bottom (as Home's views):
//   drawn more than written: This month (a ring of the categories with the total inside, bars for so far, the
//   usual and the pace, and Trends behind it: week by week and day by day; where you could save as tiles and by
//   category, folded until opened), Transactions (a column a day, search them all), Credit cards (what's gone on each credit card
//   this month, bank accounts such as the mortgage left out), Cards and rewards (spending per
//   card, rewards a month as a chart, a better card for a kind of spend) and
//   Recurring (what repeats, and what it costs a year). A bank Monarch can't
//   sync shows as a card at the top of This month until it syncs again or you
//   tap Fixed it.
// - Categories are Monarch's, as its emails say, until someone changes one: on a transaction's sheet
//   (Change: always for that merchant, or just this one), or by accepting one of Ipsy's ideas (merge a
//   category into another, move a merchant), from Settings > Categories > Ask Ipsy for ideas and once
//   a month on its own. Kept in the shared settings (calc.js, recat), so whoever sees Money sees them
//   and may change them; Monarch's own category stays underneath (Use Monarch's puts it back).
// - Ipsy, the helper you chat with (../home/ipsy.js), for whoever is signed in and sees Money: ask
//   it about your spending (ipsy-tools.js, read-only; Claude through ../money/api, no web search).
// - Once a day the reader's phone has Ipsy check this month's new transactions against
//   their Monarch emails (functions/money/api, POST check: Claude Sonnet 5.5): what passed is
//   marked and never sent again; a misreading is corrected from the email's own words (Undo
//   puts the app's reading back); one Ipsy couldn't confirm is marked Check.
// - One phone reads Monarch's emails from its own Gmail, read-only (with Mail's
//   Google client, as Orders and Travel do): Money's reader. Signed in to the
//   family account, it sends what it read to aOS (functions/money/api), and the
//   family members it picks in Settings > Who sees Money see it too; their
//   phones only ever get it from there. Signed out, it all stays on the phone.
// - Data on this phone: IndexedDB allison-money, five years of it (calc.js, prune), as in
//   aOS (functions/money/api). Settings > Card rewards
//   (each card's cash back), the online stores and the alerts marked fixed are
//   shared with whoever sees Money.
// - Three designs, picked in Settings > Design (../home/design.js).

// Refuse to run inside another site's frame; this same site may (see Mail's app.js for why).
if (window.top !== window.self && (() => { try { return window.top.location.origin !== location.origin; } catch { return true; } })()) {
  document.body.textContent = 'Money can’t be opened inside another page.';
  throw new Error('Money refuses to run inside a frame');
}

(function () {
  const P = window.MoneyParse, C = window.MoneyCalc;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const no = s => '<span translate="no">' + esc(s) + '</span>';   // what came from the emails: a name, a card, a category
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    json: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
    del: k => { try { localStorage.removeItem(k); } catch {} },
  };
  const pad = n => String(n).padStart(2, '0');
  const plural = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const H = 3600e3;

  // Mail's OAuth client (not a secret: see mail/app.js). Money's own address must be added to it as
  // a redirect URI once - money/README.md, "Gmail".
  const CLIENT_ID = '804406956056-e91hbdndc4cqgerh9sffl9fmt76nfpua.apps.googleusercontent.com';
  const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
  const KEY = 'allison-money-v1';
  const K = { token: 'money.token', state: 'money.state', silent: 'money.silent', silentFail: 'money.silentFail', lastAuth: 'money.lastAuth', hint: 'money.hint', mState: 'money.monarch.state', mCode: 'money.monarch.code', mTest: 'money.monarch.test', mPaste: 'money.monarch.paste', view: KEY + '-view', checkOff: KEY + '-check-off', open: KEY + '-open', cut: KEY + '-scan-cut' };
  // Inside aOS, reading Gmail, sending it to the family's copy and the daily check count as an update under way: aOS
  // doesn't put Money away or start it again until it's done (../home/welcome.js AllisonOS.updating).
  const updating = (task, on) => { try { AllisonOS.updating(task, on); } catch {} };
  // due: an hour since the last read, or one was cut off (Money closed, the phone): it goes on as soon as Money is back
  const scanDue = () => !!ls.get(K.cut, '') || Date.now() - D.lastScan > H;
  const FIRST_SCAN = 'newer_than:5y';   // as much as Money keeps (calc.js, KEEP_MONTHS)
  // parse.js's reading, numbered: when it learns Monarch's words for something new, every email is read
  // again once (seen and lastScan cleared), so what it missed comes in. 2: deposits in summaries ("You've received").
  const READS = 2;
  const API = '../money/api/';

  const I = {
    chevL: '<svg viewBox="0 0 24 24" class="b"><path d="M14.6 5.4L8.4 11.3a1 1 0 0 0 0 1.4l6.2 5.9"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" class="b"><path d="M9.4 5.4l6.2 5.9a1 1 0 0 1 0 1.4l-6.2 5.9"/></svg>',
    tick: '<svg viewBox="0 0 24 24" class="b"><path d="M4.6 12.8l4.3 4.3a.7.7 0 0 0 1 0L19.4 7.6"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 4.2l9 15.6H3z"/><path d="M12 10v4.4M12 17.2v.1"/></svg>',
    ext: '<svg viewBox="0 0 24 24"><path d="M13.6 4h6.4v6.4"/><path d="M20 4l-9 9"/><path d="M17.6 13.6v3.6a2.8 2.8 0 0 1-2.8 2.8H6.8A2.8 2.8 0 0 1 4 17.2V9.2a2.8 2.8 0 0 1 2.8-2.8h3.6"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="2.8" y="5" width="18.4" height="14" rx="3.4"/><path d="M3.6 7.4l7.2 5a2 2 0 0 0 2.4 0l7.2-5"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.4"/><path d="M15.6 15.6l4.6 4.6"/></svg>',
    month: '<svg viewBox="0 0 24 24"><rect x="3.4" y="4.6" width="17.2" height="16" rx="3.2"/><path d="M3.4 9.6h17.2M8 2.8v3.6M16 2.8v3.6"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M8.6 6.6h11.2M8.6 12h11.2M8.6 17.4h11.2"/><circle cx="4.6" cy="6.6" r="1" fill="currentColor"/><circle cx="4.6" cy="12" r="1" fill="currentColor"/><circle cx="4.6" cy="17.4" r="1" fill="currentColor"/></svg>',
    card: '<svg viewBox="0 0 24 24"><rect x="2.8" y="5.4" width="18.4" height="13.2" rx="2.8"/><path d="M2.8 9.8h18.4M6.4 14.8h4"/></svg>',
    credit: '<svg viewBox="0 0 24 24"><rect x="2.8" y="7.6" width="16" height="11.6" rx="2.6"/><path d="M2.8 11.4h16M6.2 15.8h3.4"/><path d="M6.4 4.8h12a2.8 2.8 0 0 1 2.8 2.8v8"/></svg>',
    repeat: '<svg viewBox="0 0 24 24"><path d="M17 3.6l3 3-3 3"/><path d="M4 11.4V10a3.4 3.4 0 0 1 3.4-3.4H20"/><path d="M7 20.4l-3-3 3-3"/><path d="M20 12.6V14a3.4 3.4 0 0 1-3.4 3.4H4"/></svg>',
    report: '<svg viewBox="0 0 24 24"><path d="M6.4 3.4h7.8l4.4 4.4v10a2.8 2.8 0 0 1-2.8 2.8H6.4a2 2 0 0 1-2-2V5.4a2 2 0 0 1 2-2z"/><path d="M8.2 16.6v-2.8M11.6 16.6v-5.6M15 16.6v-3.8"/></svg>',
    trend: '<svg viewBox="0 0 24 24"><path d="M3.6 16.4l5.6-5.6 4 4 7.2-7.2"/><path d="M15.4 7.6h5v5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" class="b"><path d="M4 12h15M13.6 6.6l5.4 5.4-5.4 5.4"/></svg>',
    hide: '<svg viewBox="0 0 24 24"><path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M4.4 4.4l15.2 15.2"/></svg>',
    store: '<svg viewBox="0 0 24 24"><path d="M4 9.4l1.4-4.8h13.2L20 9.4"/><path d="M4 9.4h16v1a2.6 2.6 0 0 1-5.2 0 2.6 2.6 0 0 1-5.2 0 2.6 2.6 0 0 1-5.6 0z"/><path d="M5.4 12.6v6.8h13.2v-6.8"/></svg>',
  };

  // ---------------------------------------------------------------------
  // Money, dates and words
  // ---------------------------------------------------------------------
  const usd = (n, cents) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  const usd2 = n => usd(n, true);
  const usdR = n => usd(n, Math.abs(n) < 100 && Math.round(n) !== n);   // whole dollars from $100 up
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => ymd(new Date());
  const noon = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +(s.slice(8, 10) || 1), 12);
  const monthName = ym => noon(ym + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const monthShort = ym => noon(ym + '-01').toLocaleDateString('en-US', { month: 'short' });
  const dayName = s => noon(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const short = s => noon(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const ago = t => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : plural(Math.round(m / 1440), 'day') + ' ago'; };
  const EVERY = { weekly: 'Weekly', 'every 2 weeks': 'Every 2 weeks', monthly: 'Monthly', 'every 3 months': 'Every 3 months', 'every 6 months': 'Every 6 months', yearly: 'Yearly' };
  const KIND = { online: 'Online shopping', grocery: 'Groceries and wholesale clubs', base: 'Everything else' };

  // ---------------------------------------------------------------------
  // Data: { tx: [transactions], alerts: [], hints: [], settings, mAt: { 'YYYY-MM': when the family's
  // copy of that month was last taken }, dirty: [months read here, not sent yet], setDirty, seen: [Gmail
  // ids read], lastScan, readAt }
  // ---------------------------------------------------------------------
  const D = { tx: [], alerts: [], hints: [], settings: null, mAt: {}, dirty: [], setDirty: false, seen: [], lastScan: 0, readAt: 0, reader: '', checkDay: '', lastCheck: null, bank: [], bankFrom: '', bankOdd: null, reports: {} };
  // reports: { 'YYYY-MM': { at: when it was kept, r: calc.js report, local: kept on this phone only (signed out) } }
  // bank: Bank of America's card alerts the reader read (parse.js, parseBank), the last BANK_DAYS days, kept on the
  // reader's phone only: what they matched goes to the family on the transaction (bk); bankFrom: the day the first
  // came (before it, no alert proves nothing; shared, in aOS's copy); bankOdd: one that couldn't be read { n, at, subject }.
  const BANK_DAYS = 120;
  // Kept in IndexedDB (allison-money, store kv, key 'data'): five years of transactions is a few MB,
  // and localStorage's 5 MB or so is shared by every aOS app. A phone that kept Money in localStorage
  // (KEY, before) has it moved over once; with no IndexedDB (an old private window) it stays there.
  // Saving stamps KEY + '-at' in localStorage, so another tab of Money reads it again ('storage').
  const store = (() => {
    let db = null;
    const open = () => db || (db = new Promise((res, rej) => {
      const r = indexedDB.open('allison-money', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = (mode, fn) => open().then(d => new Promise((res, rej) => {
      const t = d.transaction('kv', mode), q = fn(t.objectStore('kv'));
      t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
    return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)) };
  })();
  let idb = !!window.indexedDB;
  async function load() {
    let d = null;
    if (idb) { try { d = await store.get('data'); } catch { idb = false; } }
    const old = ls.json(KEY, null);
    if (idb && old) {
      if (!d) { try { await store.set('data', old); d = old; } catch { idb = false; } }
      if (idb) ls.del(KEY);
    }
    if (!idb) d = old;
    d = d || {};
    D.tx = Array.isArray(d.tx) ? C.prune(d.tx.filter(C.okTx), today()) : [];
    D.alerts = Array.isArray(d.alerts) ? d.alerts.filter(a => a && a.id) : [];
    D.hints = Array.isArray(d.hints) ? d.hints.filter(h => h && h.name) : [];
    D.settings = d.settings && typeof d.settings === 'object' ? d.settings : null;
    D.mAt = d.mAt && typeof d.mAt === 'object' ? d.mAt : {};
    D.dirty = Array.isArray(d.dirty) ? d.dirty : [];
    D.setDirty = !!d.setDirty;
    D.seen = Array.isArray(d.seen) ? d.seen : [];
    D.lastScan = +d.lastScan || 0; D.readAt = +d.readAt || 0; D.reader = d.reader || '';
    D.checkDay = d.checkDay || ''; D.lastCheck = d.lastCheck && typeof d.lastCheck === 'object' ? d.lastCheck : null;
    D.bank = Array.isArray(d.bank) ? d.bank.filter(c => c && c.id && /^\d{4}-\d{2}-\d{2}$/.test(c.date || '')) : [];
    D.bankFrom = /^\d{4}-\d{2}-\d{2}$/.test(d.bankFrom || '') ? d.bankFrom : ''; D.bankOdd = d.bankOdd && typeof d.bankOdd === 'object' ? d.bankOdd : null;
    D.reports = d.reports && typeof d.reports === 'object' ? d.reports : {};
    D.reads = +d.reads || 1;
    if (D.reads < READS) { D.seen = []; D.lastScan = 0; D.reads = READS; }   // read every email again, once (merge keeps what's there)
  }
  let warned = false, saving = null, again = false;
  const full = () => { if (!warned) { warned = true; toast('This phone couldn’t save Money: its storage is full.'); } };
  // Five years at most (calc.js, prune), then saved; saves while one is under way fold into one more.
  function persist() {
    D.tx = C.prune(D.tx, today());
    const from = C.keepFrom(today());
    for (const ym of Object.keys(D.mAt)) if (ym < from) delete D.mAt[ym];
    for (const ym of Object.keys(D.reports)) if (ym < from) delete D.reports[ym];
    D.dirty = D.dirty.filter(ym => ym >= from);
    if (!idb) { if (!ls.set(KEY, JSON.stringify(D))) full(); else ls.set(KEY + '-at', String(Date.now())); return; }
    if (saving) { again = true; return; }
    saving = store.set('data', D)
      .then(() => ls.set(KEY + '-at', String(Date.now())), full)
      .then(() => { saving = null; if (again) { again = false; persist(); } });
  }
  const settings = () => D.settings || { cards: {}, dismissed: [], at: 0 };
  // Every transaction as the family sees it: Monarch's category, or the one they gave it (calc.js, recat).
  // Under that, the amount, date and card the family fixed by hand (calc.js, edited); D.tx keeps what was read.
  // Then a card for each charge Monarch's summary didn't name one for: Bank of America's alert, the default (everything, from calc.js ONE_CARD on), or before that the merchant's usual (calc.js, pickCards).
  // Last, the ones the family hid (one deleted in Monarch, say: calc.js, txHidden) and the repeats (a charge Monarch
  // emailed again a few days later: calc.js, copies) are left out of everything: every view, total, search, Export and Ipsy's tools. Hidden transactions lists them, with Put back.
  const picked = () => C.pickCards(C.edited(D.tx, settings()), settings(), D.bankFrom);
  const base = () => C.counted(picked(), settings());
  const hiddenView = () => C.recat(C.leftOut(picked(), settings()), settings());
  const view = () => (st.T = C.recat(base(), settings()));
  const byId = id => (st.T || view()).find(t => t.id === id);
  function changeSettings(fn) {
    const s = JSON.parse(JSON.stringify(settings()));
    s.cards = s.cards || {}; s.dismissed = s.dismissed || [];
    fn(s); s.at = Date.now();
    D.settings = s; D.setDirty = true; persist(); render(); scheduleSync();
  }

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------
  const VIEWS = [
    { id: 'month', name: 'This month', sub: 'Spent, the usual, where to save', icon: I.month },
    { id: 'activity', name: 'Transactions', sub: 'Every one, and search', icon: I.list },
    { id: 'credit', name: 'Credit cards', sub: 'Spent on each card this month', icon: I.credit },
    { id: 'cards', name: 'Cards and rewards', sub: 'Spending and cash back per card', icon: I.card },
    { id: 'repeats', name: 'Recurring', sub: 'What repeats, and a year of it', icon: I.repeat },
    { id: 'report', name: 'Monthly report', sub: 'Each month, summed up on the 3rd', icon: I.report },
  ];
  const curYm = () => today().slice(0, 7);
  const st = { view: VIEWS.some(v => v.id === ls.get(K.view, '')) ? ls.get(K.view, '') : 'month', ym: curYm(), q: '', server: null, reading: false, list: null, mailBad: '' };

  // Each card its own colour, in the order of what's been spent on them (the same on every view).
  function cardColours() {
    const all = base(), acct = C.accounts(all), tot = new Map();
    for (const x of all) if (x.dir === 'out') { const a = acct(x).name; if (a) tot.set(a, (tot.get(a) || 0) + x.amt); }
    const order = [...tot].sort((a, b) => b[1] - a[1]).map(e => e[0]);
    return name => { const i = order.indexOf(name); return i >= 0 && i < 6 ? String(i) : 'x'; };
  }

  // ---------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------
  const main = $('main');
  function render() {
    view();
    drawBar();
    placeIpsy();
    $('readBtn').hidden = !hasGmail() || !mayRead();
    if (!D.tx.length && !D.alerts.length) { main.innerHTML = emptyHtml(); return; }
    main.innerHTML = { month: monthHtml, activity: activityHtml, credit: creditHtml, cards: cardsHtml, repeats: repeatsHtml, report: reportHtml }[st.view]();
    fitRings(main);
    if (st.view === 'activity') { const s = $('q'); if (s && st.focusQ) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); st.focusQ = false; } }
  }
  function emptyHtml() {
    const s = st.server, signed = signedIn();
    let t, d, btn = '';
    if (signed && s && !s.can && !s.open && s.readerName) {
      t = s.readerName + '’s phone reads Monarch’s emails';
      d = 'Ask ' + s.readerName + ' to share Money with you: Settings, Who sees Money.';
    } else if (st.reading) {
      t = 'Reading Monarch’s emails…'; d = 'The first time takes a minute.';
    } else if (hasGmail()) {
      t = 'No Monarch emails yet'; d = 'Money found no emails from Monarch in this Gmail. In Monarch, set the expense and deposit alerts to $1 (Settings, Notifications) and they’ll show here.';
      btn = '<button class="btn" type="button" data-act="read">Read Gmail again</button>';
    } else {
      t = 'See where your money goes'; d = 'Money reads Monarch’s alert emails from your Gmail, read-only, and shows this month against the usual, each card’s spending and rewards, and what repeats.';
      btn = '<button class="btn" type="button" data-act="connect">Connect Gmail</button>';
      if (!signed) d += ' Already shared with you? Sign in with Face ID in Settings.';
    }
    return '<div class="empty"><strong>' + esc(t) + '</strong>' + esc(d) + btn + '</div>';
  }
  const navRow = () => {
    const cur = st.ym === curYm();
    return '<div class="navrow"><button class="iconbtn" type="button" data-act="prev" aria-label="Previous month">' + I.chevL + '</button><span class="lbl">' + esc(monthName(st.ym)) + '</span>'
      + '<button class="iconbtn" type="button" data-act="next" aria-label="Next month"' + (cur ? ' disabled style="opacity:.35"' : '') + '>' + I.chevR + '</button></div>';
  };
  // A bank Monarch can't sync: one card each.
  function alertsHtml() {
    return C.openAlerts(D.alerts, D.tx, settings().dismissed, today()).map(a => '<div class="alert" role="group" aria-label="Sync problem">' + I.warn
      + '<div class="at"><strong>' + (a.inst ? no(a.inst) + ' <span>isn’t syncing with Monarch</span>' : 'A bank isn’t syncing with Monarch') + '</strong>'
      + no(a.what) + ' · ' + esc(short(a.date)) + '<span>. Transactions from it won’t show until it’s fixed.</span>'
      + '<div class="chips"><a class="chip" href="https://app.monarch.com/settings/institutions" target="_blank" rel="noopener">' + I.ext + 'Fix in Monarch</a>'
      + '<button class="chip quiet" type="button" data-fixed="' + esc(a.id) + '">' + I.tick + 'Fixed it</button></div></div></div>').join('');
  }
  // This month: the one number (tap it for the trends sheet), then each section folded away until you open it.
  function monthHtml() {
    const ym = st.ym, T = st.T, m = C.month(T, ym), cmp = C.compare(T, ym), min = C.minFor(T, ym, 'out');
    // The number is everything spent this month: the categories, Credit cards (with what came from a bank account)
    // and Cards and rewards all add up to it, less the refunds (those two show what was charged). Only the comparison - against the usual, and the bars beside it - counts
    // like for like: when Monarch emailed only the bigger charges in an earlier month (over $200, say), both sides count
    // only those, and the bars say so.
    const spent = m.spent, like = cmp && cmp.likeForLike, so = like ? cmp.spent : spent, pace = C.pace(T, ym, today(), like ? cmp.min : 0, settings());
    const k = i => i < 6 ? String(i) : 'x', colour = cardColours();
    // the ring: each category's share of the month, the total inside; beside it, against the usual and where this pace ends
    let delta = '';
    if (cmp && cmp.avg > 0) { const d = cmp.diff; delta = '<span class="delta ' + (d > 0 ? 'more' : 'less') + '">' + (d > 0 ? '▲ ' : '▼ ') + Math.round(Math.abs(d) / cmp.avg * 100) + '%<span>vs usual</span></span>'; }
    const bars = cmp || pace ? bullets([{ label: 'So far', v: so, cls: 'now' + (cmp && so > cmp.avg ? ' over' : '') }, cmp && { label: 'Usual', v: cmp.avg, cls: 'usual' }, pace > so && { label: 'On pace', v: pace, cls: 'pace' }].filter(Boolean))
      + (like ? '<span class="hnote">Charges over ' + esc(usdR(cmp.min)) + ' only, as in ' + esc(cmp.months.filter(p => C.minFor(T, p, 'out') >= cmp.min).reverse().map(monthShort).join(', ') || 'earlier months') + '</span>' : '') : '';
    const catTot = m.cats.reduce((a, c) => a + Math.max(0, c.total), 0) || 1;   // one that got back more than it spent has no share
    // what the number is made of: the bills and loans, and everything else (calc.js, isBill); and what came back
    const split = m.bills > 0 && m.rest > 0 ? '<span class="split"><span><b>' + esc(usdR(m.bills)) + '</b> bills and loans</span><span><b>' + esc(usdR(m.rest)) + '</b> everything else</span></span>' : '';
    const refunds = m.refunds > 0 ? '<span class="hnote refunds">After ' + esc(usdR(m.refunds)) + ' in refunds</span>' : '';
    const sum = '<button class="sum hero" type="button" id="sumBtn" aria-label="' + esc(usdR(spent) + ' spent in ' + monthName(ym) + (like ? '. Over ' + usdR(cmp.min) + ', ' + usdR(so) + ' so far' : '') + (cmp ? ', usual ' + usdR(cmp.avg) : '') + (pace ? ', on pace for ' + usdR(pace) : '') + '. ' + m.cats.slice(0, 4).map(c => c.name + ' ' + Math.round(Math.max(0, c.total) / catTot * 100) + '%').join(', ') + (split ? '. Bills and loans ' + usdR(m.bills) + ', everything else ' + usdR(m.rest) : '') + (refunds ? ', after ' + usdR(m.refunds) + ' in refunds' : '') + '. Open trends') + '">'
      + '<span class="hrow">' + ring(m.cats.map((c, i) => ({ v: c.total, k: k(i) })), '<b>' + esc(ringAmt(spent)) + '</b><small>spent</small>')
      + '<span class="hside"><span class="htop">' + delta + '<span class="more">' + I.trend + 'Trends' + I.chevR + '</span></span>' + bars + '</span></span>'
      + (m.cats.length ? keys(m.cats.slice(0, 4).map((c, i) => ({ k: k(i), label: '<span>' + esc(c.emoji || '•') + '</span>', v: Math.round(Math.max(0, c.total) / catTot * 100) + '%' }))) : '') + split + refunds + '</button>';
    const reps = hiddenView().filter(x => x.copyOf && C.ymOf(x.date) === ym), repLine = reps.length ? repeatsLine(reps, 'left out') : '';
    const tips = C.tips(T, ym, today(), settings());
    const save = tips.filter(t => t.kind === 'card').reduce((a, t) => a + t.more, 0);
    const tipsHtml = tips.length ? section('save', 'Where you could save', I.trend, '<span class="badge">' + tips.length + '</span>' + (save >= 1 ? '<span class="sv">+' + esc(usdR(save)) + ' <span>back</span></span>' : ''),
      '<div class="tiles">' + tips.map(t => tileHtml(t, m, colour)).join('') + '</div>') : '';
    const top = Math.max(1, ...m.cats.map(c => c.total)), avgOf = name => cmp && (cmp.cats.find(c => c.name === name) || {}).avg;
    // the summary's strip: each category's share of the month, in the same colours as its row
    const strip = '<span class="strip" aria-hidden="true">' + m.cats.map((c, i) => '<i data-k="' + k(i) + '" style="flex:' + Math.max(0, c.total).toFixed(2) + '"></i>').join('') + '</span>';
    const cats = m.cats.length ? section('cats', 'By category', I.list, '<span class="cnt">' + esc(plural(m.out, 'charge')) + '</span>', '<div class="rgroup">' + m.cats.map((c, i) => {
      const a = Math.max(0, avgOf(c.name) || 0), d = a ? Math.round((c.total - a) / a * 100) : null;
      return '<button class="row cat" type="button" data-cat="' + esc(c.name) + '" aria-label="' + esc(c.name + ': ' + usdR(c.total) + ', ' + plural(c.n, 'charge') + (a ? ', usual ' + usdR(a) : '')) + '"><span class="em" aria-hidden="true" data-k="' + k(i) + '">' + esc(c.emoji || '•') + '</span><span class="rt"><b>' + no(c.name) + '</b>'
        + '<span class="bar" aria-hidden="true"><i data-k="' + k(i) + '" style="width:' + (Math.max(0, c.total) / top * 100).toFixed(1) + '%"></i>' + (a ? '<u style="left:' + Math.min(100, a / top * 100).toFixed(1) + '%"></u>' : '') + '</span></span><span class="rv">' + esc(usdR(c.total))
        + (d != null && Math.abs(d) >= 5 ? '<small class="' + (d > 0 ? 'up' : 'dn') + '">' + (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) + '%</small>' : '') + '</span></button>';
    }).join('') + '</div>' + (cmp ? '<p class="ckey" aria-hidden="true"><u></u>The usual</p>' : ''), strip) : '<div class="empty"><strong>Nothing this month yet</strong>Monarch hasn’t emailed anything for ' + esc(monthName(ym)) + '.</div>';
    const cover = min >= 20 ? '<p class="note">Monarch emailed only charges over ' + esc(usdR(min)) + ' in ' + esc(monthName(ym)) + ', so smaller ones aren’t here.</p>' : '';
    const fixedN = T.filter(x => C.ymOf(x.date) === ym && x.check && x.check.s === 'fixed').length, flagN = T.filter(x => C.ymOf(x.date) === ym && x.check && x.check.s === 'flag').length;
    const checked = fixedN || flagN ? '<button class="tip row rgroup" type="button" data-act="checked"><span class="em" aria-hidden="true">' + I.tick + '</span><span class="tt"><b>Ipsy’s check</b> '
      + (fixedN ? '<span>' + esc(plural(fixedN, 'correction')) + '</span>' : '') + (fixedN && flagN ? ', ' : '') + (flagN ? '<span>' + esc(flagN + ' to look at') + '</span>' : '') + '</span><span class="tv">' + I.chevR + '</span></button>' : '';
    return alertsHtml() + navRow() + sum + reportLine(ym) + repLine + checked + (ym === curYm() ? ideasHtml() : '') + tipsHtml + cats + cover;
  }
  // The repeats left out (calc.js, copies), in a line that opens them, each with Put back.
  const repeatsLine = (list, words) => '<button class="aside" type="button" data-act="hidden">' + I.hide + '<span><b>' + esc(plural(list.length, 'repeat')) + '</b> <span>' + words + ', ' + esc(usdR(list.reduce((a, x) => a + Math.abs(C.spend(x)), 0))) + ': Monarch emailed ' + (list.length === 1 ? 'it' : 'them') + ' twice.</span></span>' + I.chevR + '</button>';
  // A section of This month, folded away until it's opened (and kept open or shut on this phone).
  const secOpen = id => { const o = ls.json(K.open, {}); return !!o[id]; };
  const section = (id, title, icon, aside, body, under) => '<details class="sec" data-sec="' + id + '"' + (secOpen(id) ? ' open' : '') + '><summary><span class="si" aria-hidden="true">' + icon + '</span><span class="st">' + esc(title) + '</span>'
    + aside + '<span class="chev" aria-hidden="true">' + I.chevR + '</span>' + (under || '') + '</summary>' + body + '</details>';
  // Ipsy's ideas for the categories (Settings > Categories, and once a month): Accept or No thanks.
  const ideaWhat = i => i.kind === 'merge' ? '<span>Merge</span> ' + no(i.from) + ' <span>into</span> ' + no(i.to) : '<span>Move</span> ' + no(i.merchant) + ' <span>to</span> ' + no(i.to);
  function ideasHtml() {
    const list = (settings().ideas || {}).list || [];
    if (!list.length) return '';
    return section('ideas', 'Ipsy’s ideas for your categories', '<span>💡</span>', '<span class="badge">' + list.length + '</span>', '<div class="rgroup">' + list.map(i => '<div class="tip"><span class="em" aria-hidden="true">💡</span><span class="tt"><b>' + ideaWhat(i) + '</b> '
      + (i.why ? '<span translate="no">' + esc(i.why) + '</span>' : '')
      + '<span style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="chip" type="button" data-idea-ok="' + esc(i.id) + '">' + I.tick + 'Accept</button><button class="chip quiet" type="button" data-idea-no="' + esc(i.id) + '">No thanks</button></span></span></div>').join('') + '</div>');
  }
  // ---- The monthly report (calc.js, report): each month as it stood on the 3rd of the next, kept and never changed ----
  const reportYms = () => Object.keys(D.reports).filter(ym => D.reports[ym] && D.reports[ym].r).sort();
  const monthLong = ym => noon(ym + '-01').toLocaleDateString('en-US', { month: 'long' });
  // On This month: that month's report; and on the current month, last month's for the first two weeks.
  function reportLine(ym) {
    const p = D.reports[ym] ? ym : ym === curYm() && +today().slice(8, 10) <= 14 && D.reports[C.ymAdd(ym, -1)] ? C.ymAdd(ym, -1) : '';
    return p ? '<button class="tip row rgroup" type="button" data-report="' + p + '"><span class="em" aria-hidden="true">' + I.report + '</span><span class="tt"><b>' + esc(monthLong(p)) + '’s report</b></span><span class="tv">' + I.chevR + '</span></button>' : '';
  }
  function openReport(ym) { st.rep = ym; setView('report'); }
  function reportHtml() {
    const have = reportYms(), last = C.ymAdd(curYm(), -1), ym = st.rep || have[have.length - 1] || last, kept = D.reports[ym];
    const before = have.filter(x => x < ym).pop(), after = have.find(x => x > ym);
    const nav = '<div class="navrow"><button class="iconbtn" type="button" data-report="' + (before || '') + '" aria-label="Report before"' + (before ? '' : ' disabled style="opacity:.35"') + '>' + I.chevL + '</button><span class="lbl">' + esc(monthName(ym)) + '</span>'
      + '<button class="iconbtn" type="button" data-report="' + (after || '') + '" aria-label="Report after"' + (after ? '' : ' disabled style="opacity:.35"') + '>' + I.chevR + '</button></div>';
    if (!kept) {
      const s = st.server, mine = !signedIn() || !s || s.reader, due = C.reportDue(today()) === last;
      const next = noon(due ? C.ymAdd(curYm(), 1) + '-03' : curYm() + '-03').toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
      const wait = ym === last && due;
      return nav + '<div class="empty"><strong>' + (wait ? esc(monthLong(ym)) + '’s report isn’t ready yet' : 'Your first report comes on ' + esc(next)) + '</strong>'
        + (wait ? (mine ? 'It’s made once Money has read this month’s emails.' : 'It’s made once ' + esc((s && s.readerName) || 'the reader') + ' opens Money.') : 'Each month is summed up on the 3rd of the next, and kept as it stood. aOS tells you when it’s ready, if its notifications are on.')
        + (wait && mine && hasGmail() ? '<button class="btn" type="button" data-act="read">Read Gmail now</button>' : '') + '</div>';
    }
    const r = kept.r, goal = r.goal || settings().goal || 0, k = i => i < 6 ? String(i) : 'x', colour = cardColours(), none = !r.income;
    const met = goal && r.left >= goal, rate = r.income > 0 ? Math.round(r.left / r.income * 100) : null;
    const pct = r.usual > 0 ? Math.round((r.so - r.usual) / r.usual * 100) : null;
    const arrow = v => (v > 0 ? '▲ ' : '▼ ') + Math.abs(v) + '%';
    const sec = (t, aside) => '<p class="sechead"><span>' + t + '</span><span>' + (aside || '') + '</span></p>';
    const row = (em, name, small, value, under, bar, key) => '<div class="row"><span class="em" aria-hidden="true"' + (key != null ? ' data-k="' + key + '"' : '') + '>' + em + '</span><span class="rt"><b>' + name + '</b>' + (small ? '<small>' + small + '</small>' : '') + (bar || '') + '</span><span class="rv">' + value + (under || '') + '</span></div>';
    // what was left over, against the goal: a ring that fills up to it
    const full = Math.max(0, r.left), inner = none ? '<b>–</b><small>left over</small>' : '<b' + (met ? ' class="in"' : '') + '>' + esc(Math.abs(r.left) >= 10000 ? (r.left < 0 ? '−' : '') + ringAmt(Math.abs(r.left)) : usdR(r.left)) + '</b><small>left over</small>';
    const parts = none ? [{ v: 1 }] : goal ? [{ v: Math.min(full, goal), k: met ? 'u' : 'a' }, { v: Math.max(0, goal - full) }] : [{ v: Math.min(full, r.income), k: 'a' }, { v: Math.max(0, r.income - full) }];
    const hero = '<div class="sum hero" role="group" aria-label="' + esc(monthName(ym) + ': ' + (none ? 'no income seen' : usdR(r.income) + ' in') + ', ' + usdR(r.spent) + ' out' + (none ? '' : ', ' + usdR(r.left) + ' left over') + (goal ? ', goal ' + usdR(goal) : '')) + '"><span class="hrow">' + ring(parts, inner)
      + '<span class="hside">' + bullets([{ label: 'Money in', v: r.income, cls: 'now' }, { label: 'Money out', v: r.spent, cls: 'now' + (r.income && r.spent > r.income ? ' over' : '') }, goal && { label: 'Savings goal', v: goal, cls: 'usual' }].filter(Boolean)) + '</span></span>'
      + (goal && !none ? '<span class="hnote">' + (met ? esc(usdR(r.left - goal)) + ' over your goal' : esc(usdR(goal - r.left)) + ' short of your goal') + '</span>' : '') + '</div>';
    const unsure = r.sure ? '' : '<p class="note">' + (none ? 'No deposit was emailed in ' + esc(monthLong(ym)) + ', so what was left over isn’t known.' : 'Only ' + esc(usdR(r.income)) + ' came in, against a usual ' + esc(usdR(r.usualIn)) + ': if a deposit is missing, more was left over than this.') + '</p>';
    const kpi = (l, v, d, cls) => '<div class="kpi"><span class="kl">' + l + '</span><span class="kv">' + v + '</span><span class="kd' + (cls ? ' ' + cls : '') + '">' + (d || '&nbsp;') + '</span></div>';
    const kpis = '<div class="kpis">' + kpi('Spent', esc(usdR(r.spent)), pct == null ? esc(plural(r.n, 'charge')) : arrow(pct) + ' <span>vs usual</span>', pct == null ? '' : pct > 0 ? 'bad' : 'good')
      + kpi('Savings rate', rate == null ? '–' : (rate < 0 ? '−' : '') + Math.abs(rate) + '%', '<span>of money in</span>')
      + kpi('Bills and loans', esc(usdR(r.bills)), r.spent > 0 ? Math.round(r.bills / r.spent * 100) + '% <span>of spending</span>' : '')
      + kpi('Everything else', esc(usdR(r.spent - r.bills)), r.refunds > 0 ? '<span>after</span> ' + esc(usdR(r.refunds)) + ' <span>back</span>' : '') + '</div>';
    const tips = r.tips.length ? sec('Worth a look') + '<div class="tiles bare">' + r.tips.map(t => tileHtml(t, r, colour)).join('') + '</div>' : '';
    const top = r.top.length ? sec('Biggest expenses', 'Besides bills') + '<div class="rgroup">' + r.top.map(x => row(esc(x.emoji || '•'), no(x.merchant), esc(short(x.date)) + (x.cat ? ' · ' + no(x.cat) : ''), esc(usdR(x.amt)))).join('') + '</div>' : '';
    const az = r.amazon, amazon = sec('Amazon', esc(plural(az.n, 'charge'))) + '<div class="chartcard">' + amazonChart(az.run) + '<p class="readout"><b>' + esc(usdR(az.total)) + '</b>' + (r.spent > 0 && az.total > 0 ? ' · ' + Math.round(az.total / r.spent * 100) + '% <span>of spending</span>' : '') + '</p></div>';
    const most = Math.max(1, ...r.cats.map(c => c.total));
    const cats = r.cats.length ? sec('Where it went') + '<div class="rgroup">' + r.cats.map((c, i) => { const d = c.usual > 0 ? Math.round((c.total - c.usual) / c.usual * 100) : null;
      return row(esc(c.emoji || '•'), no(c.name), '', esc(usdR(c.total)), d != null && Math.abs(d) >= 5 ? '<small class="' + (d > 0 ? 'up' : 'dn') + '">' + arrow(d) + '</small>' : '',
        '<span class="bar" aria-hidden="true"><i data-k="' + k(i) + '" style="width:' + (c.total / most * 100).toFixed(1) + '%"></i>' + (c.usual > 0 ? '<u style="left:' + Math.min(100, c.usual / most * 100).toFixed(1) + '%"></u>' : '') + '</span>', k(i)); }).join('') + '</div>' : '';
    const shops = r.merchants.length ? sec('Other top merchants') + '<div class="rgroup">' + r.merchants.map(x => row(esc(x.emoji || '•'), no(x.name), esc(plural(x.n, 'charge')), esc(usdR(x.total)))).join('') + '</div>' : '';
    const bills = r.billList.length ? sec('Bills and loans', esc(usdR(r.bills))) + '<div class="rgroup">' + r.billList.map(x => row(esc(x.emoji || '•'), no(x.name), '', esc(usdR(x.total)))).join('') + '</div>' : '';
    const sb = r.subs, subs = sb.n ? sec('Subscriptions') + '<div class="rgroup">' + row(I.repeat, esc(plural(sb.n, 'subscription')), 'What repeats, besides bills', esc(usdR(sb.total)))
      + sb.up.map(x => row(I.trend, no(x.name), 'Price went up from ' + esc(usd2(x.was)), esc(usd2(x.now)))).join('') + sb.fresh.map(x => row(I.repeat, no(x.name), 'Newly repeating', esc(usd2(x.amt)))).join('') + '</div>' : '';
    return nav + hero + unsure + kpis + tips + top + amazon + cats + shops + bills + subs
      + '<p class="note">As it stood on ' + esc(short(ymd(new Date(kept.at)))) + ': a later change or refund isn’t in it.' + (r.min ? ' Against the usual, only charges over ' + esc(usdR(r.min)) + ' count.' : '') + ' Transfers and pay taken out before it reaches the bank aren’t counted.</p>';
  }
  function amazonChart(run) {
    const H = 150, ih = H - PT - PB, slot = (CW - PL - PR) / Math.max(1, run.length), bw = 26, sc = scale(Math.max(0, ...run.map(x => x.total || 0))), y = v => PT + ih - Math.max(0, v) / sc.top * ih;
    return '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="' + esc('Amazon a month: ' + run.map(x => monthShort(x.ym) + ' ' + (x.total == null ? 'not known' : usdR(x.total))).join(', ')) + '">' + gridLines(sc, y, H)
      + run.map((x, i) => { const cx = PL + slot * (i + 0.5), h = Math.max(0, x.total || 0) / sc.top * ih, now = i === run.length - 1;
        return (h > 0 ? '<rect class="bar' + (now ? '' : ' dim') + '" x="' + (cx - bw / 2).toFixed(1) + '" y="' + y(x.total).toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="' + Math.min(4, h / 2).toFixed(1) + '"/>' : '')
          + (x.total > 0 ? '<text class="val" x="' + cx.toFixed(1) + '" y="' + (y(x.total) - 5).toFixed(1) + '">' + esc(money$(Math.round(x.total))) + '</text>' : '') + '<text class="xl" x="' + cx.toFixed(1) + '" y="' + (H - 6) + '">' + esc(monthShort(x.ym)) + '</text>'; }).join('') + '</svg>';
  }
  // Last month's report, made on the reader's phone once it has read every email on or after the 2nd: sent to aOS as a
  // draft until the 3rd at 9, when aOS keeps it for good (functions/money/api, report). Signed out, this phone keeps it.
  async function makeReport() {
    const t = today(), ym = C.ymAdd(t.slice(0, 7), -1), s = st.server, d = +t.slice(8, 10);
    if (d < C.REPORT_DAY - 1 || D.reports[ym] || !hasGmail() || !mayRead() || D.lastScan < new Date(+t.slice(0, 4), +t.slice(5, 7) - 1, C.REPORT_DAY - 1).getTime()) return;
    if (!D.tx.some(x => C.ymOf(x.date) === ym)) return;
    if (!signedIn()) { if (C.reportDue(t) === ym) { D.reports[ym] = { at: Date.now(), r: C.report(view(), ym, t, settings()), local: true }; persist(); render(); } return; }
    if (!s || !s.reader || (s.reports || []).includes(ym)) return;
    const r = C.report(view(), ym, t, settings()), said = JSON.stringify(Object.assign({}, r, { asOf: '' }));
    if (d < C.REPORT_DAY && said === st.repSent) return;
    const a = await api('report', { report: r });
    st.repSent = said;
    if (a.frozen) await takeReports([ym]);
  }
  // The reports aOS keeps that this phone doesn't have yet.
  async function takeReports(list) {
    for (const ym of list) if (!D.reports[ym] || D.reports[ym].local) { const a = await api('report?ym=' + ym); if (a.report) D.reports[ym] = { at: a.at, r: a.report }; }
    persist();
  }
  // One way to save as a tile, drawn more than written: a category against its usual as two bars, the better card as
  // one card's rate going to another's, a merchant's share of the month as a ring, what repeats as a year of it.
  const tile = (cls, label, icon, value, name, vis, attrs) => '<' + (attrs ? 'button type="button" ' + attrs : 'div role="group"') + ' class="tile ' + cls + '" aria-label="' + esc(label) + '"><span class="tl"><span class="em" aria-hidden="true">' + icon + '</span><span class="tv">' + value + '</span></span>'
    + '<b class="tn">' + name + '</b><span class="tvis" aria-hidden="true">' + vis + '</span></' + (attrs ? 'button' : 'div') + '>';
  const swap = (from, fromRate, to, rate, colour) => '<span class="swap"><span class="cc" data-k="' + colour(from) + '">' + fromRate + '%</span>' + I.arrow + '<span class="cc" data-k="' + colour(to) + '">' + rate + '%</span></span>';
  function tileHtml(t, m, colour) {
    if (t.kind === 'spike') {
      const mx = Math.max(t.now, t.avg, 1), w = v => (v / mx * 100).toFixed(1);
      return tile('over', t.cat + ' is well over its usual: ' + usdR(t.now) + ' against ' + usdR(t.avg), esc(t.emoji || '•'), '+' + esc(usdR(t.diff)), no(t.cat),
        '<span class="vs"><span><i class="now" style="width:' + w(t.now) + '%"></i></span><small>' + esc(usdR(t.now)) + '</small><span><i class="was" style="width:' + w(t.avg) + '%"></i></span><small>usual ' + esc(usdR(t.avg)) + '</small></span>');
    }
    if (t.kind === 'card') return tile('save', KIND[t.kindOf] + ': use ' + t.to + ' (' + t.rate + '%) instead of ' + t.from + ' (' + t.fromRate + '%), ' + usd2(t.more) + ' more back on the last 3 months’ ' + usdR(t.spent), I.card, '+' + esc(usdR(t.more)), esc(KIND[t.kindOf]),
      swap(t.from, t.fromRate, t.to, t.rate, colour) + '<small class="tsub">Use ' + no(t.to) + '</small>');
    if (t.kind === 'merchant') {
      const share = m && m.spent ? Math.round(t.total / m.spent * 100) : 0;
      return tile('', t.merchant + ', where the most went: ' + usdR(t.total) + ', ' + plural(t.n, 'charge') + (share ? ', ' + share + '% of the month' : ''), I.store, esc(usdR(t.total)), no(t.merchant),
        share ? '<span class="share">' + ring([{ v: share, k: 'a' }, { v: 100 - share }], '', 'sm') + '<small><b>' + share + '%</b> of the month</small></span>' : '<small class="tsub">' + esc(plural(t.n, 'charge')) + '</small>');
    }
    if (t.kind === 'recurring') return tile('', plural(t.n, 'recurring charge') + ', ' + usdR(t.total) + ' a year. Any to cut?', I.repeat, esc(t.total >= 10000 ? money$(Math.round(t.total)) : usdR(t.total)) + '<small>a year</small>', esc(plural(t.n, 'recurring charge')), '<small class="tsub">Any to cut?</small>', 'data-view="repeats"');
    return '';
  }
  // ---------------------------------------------------------------------
  // Drawn, not written: a ring of shares, a strip with its key, a few amounts on one scale
  // ---------------------------------------------------------------------
  // A ring of shares (categories, cards), each in its colour (data-k), a gap between; a part with no k is left as the
  // track (a gauge). What's inside is the caller's.
  // The words inside a ring fit its hole, in any look's type: each line's corners inside the circle, with a little
  // room; a bigger total (five figures, "over $1,000" under it) is set smaller rather than running over the ring
  // the amount inside a ring: whole dollars, and from $10,000 a short one ($12.5k); the exact one is in its label
  const ringAmt = v => v >= 10000 ? '$' + (v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'k' : usdR(v);
  function fitRings(root) {
    for (const r of root.querySelectorAll('.ring .rin')) {
      r.style.removeProperty('--fit');
      const ring = r.closest('.ring'), box = ring.getBoundingClientRect();
      if (!box.width) continue;
      const cx = box.left + box.width / 2, cy = box.top + box.height / 2, hole = box.width / 2 * (42 - 5.5) / 50 - 4;
      let far = 0;
      for (const line of r.children) {
        const b = line.getBoundingClientRect();
        far = Math.max(far, Math.hypot(Math.max(Math.abs(b.left - cx), Math.abs(b.right - cx)), Math.max(Math.abs(b.top - cy), Math.abs(b.bottom - cy))));
      }
      if (far > hole) r.style.setProperty('--fit', Math.max(.5, Math.floor(hole / far * 100) / 100));
    }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitRings(main));
  if (window.ResizeObserver) new ResizeObserver(() => fitRings(main)).observe(main);   // drawn while hidden (opening in aOS), fitted once it shows
  function ring(parts, inner, cls) {
    const R = 42, L = 2 * Math.PI * R, tot = parts.reduce((a, p) => a + Math.max(0, p.v), 0) || 1, gap = parts.filter(p => p.k != null && p.v > 0).length > 1 ? 2.4 : 0;
    let at = 0, segs = '';
    for (const p of parts) {
      const len = Math.max(0, p.v) / tot * L;
      if (p.k != null && len - gap > 0.5) segs += '<circle data-k="' + p.k + '" cx="50" cy="50" r="' + R + '" stroke-dasharray="' + (len - gap).toFixed(2) + ' ' + L.toFixed(2) + '" stroke-dashoffset="' + (-at).toFixed(2) + '"/>';
      at += len;
    }
    return '<span class="ring' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="' + R + '"/>' + segs + '</svg>' + (inner ? '<span class="rin">' + inner + '</span>' : '') + '</span>';
  }
  const stripOf = parts => '<span class="strip" aria-hidden="true">' + parts.filter(p => p.v > 0).map(p => '<i data-k="' + p.k + '" style="flex:' + p.v.toFixed(2) + '"></i>').join('') + '</span>';
  const keys = list => '<span class="keys" aria-hidden="true">' + list.map(x => '<span><i data-k="' + x.k + '"></i>' + x.label + (x.v ? ' <b>' + x.v + '</b>' : '') + '</span>').join('') + '</span>';
  // a few amounts against one scale, a bar each (This month's so far, the usual, where this pace ends)
  function bullets(list) {
    const max = Math.max(1, ...list.map(x => x.v));
    return '<span class="bullets" aria-hidden="true">' + list.map(x => '<span class="bl ' + x.cls + '"><span>' + x.label + '</span><b>' + esc(usdR(x.v)) + '</b><span class="bb"><i style="width:' + (x.v / max * 100).toFixed(1) + '%"></i></span></span>').join('') + '</span>';
  }
  // a card's first words, for a key ("Customized Cash Rewards Visa Signature" is "Customized Cash")
  const cardShort = n => String(n || '').split(/\s+/).slice(0, 2).join(' ');
  // ---------------------------------------------------------------------
  // Trends (tap This month's number): the month in four numbers, week by week against a usual week
  // (tap a week for where it went), and the month day by day against the usual month.
  // ---------------------------------------------------------------------
  const tr = { sel: null, day: null, R: null };
  // Weeks start on Sunday, unless Monday was picked in Calendar (as Drinks).
  const weekStart = () => { const c = ls.json('allison-calendar-v1-settings', {}); return c.weekStart === 1 && c.weekStartPicked ? 1 : 0; };
  const addDays = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return ymd(d); };
  function trData() {
    const ym = st.ym, T = st.T, cur = ym === curYm(), cmp = C.compare(T, ym), min = cmp ? cmp.min : C.minFor(T, ym, 'out');
    const days = C.daysIn(ym), upTo = cur ? +today().slice(8, 10) : days;
    const weeks = C.weeks(T, cur ? today() : ym + '-' + pad(days), 8, weekStart(), min);
    return { ym, cur, cmp, min, days, upTo, weeks, m: C.month(T, ym, min), all: C.month(T, ym), pace: C.pace(T, ym, today(), min, settings()), paceAll: C.pace(T, ym, today(), 0, settings()),
      usualWeek: cmp ? cmp.avg * 12 / 52 : null, run: C.byDay(T, ym, min), usual: cmp ? C.usualByDay(T, cmp.months, days, min) : null };
  }
  function openTrends() {
    view(); tr.sel = null; tr.day = null;
    $('trLbl').textContent = monthName(st.ym);
    renderTrends(); openSheet('trSheet');
  }
  function renderTrends() {
    // Spent is everything, as on This month; against the usual, like for like (R.m: only what's over cmp.min, when it's set)
    const R = tr.R = trData(), cmp = R.cmp, spent = R.all.spent, so = R.m.spent;
    const kpi = (l, v, d, cls) => '<div class="kpi"><span class="kl">' + l + '</span><span class="kv">' + v + '</span><span class="kd' + (cls ? ' ' + cls : '') + '">' + (d || '&nbsp;') + '</span></div>';
    const pct = cmp && cmp.avg > 0 ? Math.round((so - cmp.avg) / cmp.avg * 100) : null;
    const kpis = '<div class="kpis">'
      + kpi('Spent', esc(usdR(spent)), pct == null ? esc(plural(R.m.out, 'charge')) : (pct > 0 ? '▲ ' : '▼ ') + Math.abs(pct) + '% <span>against the usual</span>', pct == null ? '' : pct > 0 ? 'bad' : 'good')
      + kpi('Usual a month', cmp ? esc(usdR(cmp.avg)) : '—', cmp ? (cmp.likeForLike ? 'Over ' + esc(usdR(cmp.min)) + ' <span>only</span>' : esc(cmp.months.slice().reverse().map(monthShort).join(', '))) : 'Not enough months yet')
      + (R.paceAll ? kpi('At this rate', esc(usdR(R.paceAll)), '<span>by the end of the month</span>', cmp && R.pace > cmp.avg ? 'bad' : '') : kpi('Charges', String(R.m.out), esc(plural(R.m.cats.length, 'category'))))
      + (R.all.income > 0 ? kpi('Left over', esc(usdR(R.all.income - R.all.spent)), '<span>of</span> ' + esc(usdR(R.all.income)) + ' <span>in</span>', R.all.income < R.all.spent ? 'bad' : 'good')
        : kpi('A usual week', R.usualWeek ? esc(usdR(R.usualWeek)) : '—', R.usualWeek ? '<span>from the usual month</span>' : ''))
      + '</div>';
    const like = cmp && cmp.likeForLike ? '<p class="anote">Spent is everything this month. Against the usual, and in the charts, only charges over ' + esc(usdR(cmp.min)) + ' count, on both sides: in ' + esc(cmp.months.filter(p => C.minFor(st.T, p, 'out') >= cmp.min).reverse().map(monthShort).join(', ') || 'an earlier month') + ' Monarch emailed only those (' + esc(usdR(so)) + ' this month so far).</p>' : '';
    $('trBody').innerHTML = kpis
      + '<p class="sechead"><span>Week by week</span><span>Tap a week</span></p><div class="chartcard" id="trWeeks">' + weeksHtml(R) + '</div>'
      + '<p class="sechead"><span>Through the month</span><span>Tap a day</span></p><div class="chartcard" id="trRun">' + runHtml(R) + '</div>' + like;
  }
  // The chart's frame, as Drinks' Analysis: grid, ticks, and a scale that ends on a round number.
  const CW = 340, PL = 40, PR = 8, PT = 14, PB = 22;
  function scale(max) {
    const step = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000].find(s => Math.max(1, max) / s <= 4) || 100000;
    return { top: Math.ceil(Math.max(1, max) / step) * step, step };
  }
  const money$ = v => v >= 1000 ? '$' + (v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'k' : '$' + v;
  function gridLines(sc, y, H) {
    let g = '';
    for (let v = 0; v <= sc.top; v += sc.step) g += '<line class="grid" x1="' + PL + '" x2="' + (CW - PR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text class="tick" x="' + (PL - 6) + '" y="' + (y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + money$(v) + '</text>';
    return g;
  }
  function weeksHtml(R) {
    const W = R.weeks, n = W.length, H = 170, ih = H - PT - PB, slot = (CW - PL - PR) / n, bw = Math.min(22, slot - 8);
    const sel = tr.sel != null && tr.sel < n ? tr.sel : n - 1, u = R.usualWeek;
    const sc = scale(Math.max(u || 0, ...W.map(w => w.spent))), y = v => PT + ih - v / sc.top * ih, x = i => PL + slot * (i + 0.5);
    const last = W[n - 1], open = R.cur && last.end > today();
    let g = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="group" aria-label="Spent each week, the last ' + n + ' weeks">' + gridLines(sc, y, H)
      + '<rect class="selbg" x="' + (PL + slot * sel).toFixed(1) + '" y="' + (PT - 6) + '" width="' + slot.toFixed(1) + '" height="' + (ih + 6) + '" rx="6"/>';
    W.forEach((w, i) => {
      if (w.spent > 0) {
        const x0 = x(i) - bw / 2, y0 = y(w.spent), b = y(0), r = Math.min(4, b - y0);
        g += '<path class="bar' + (u && w.spent > u * 1.25 ? ' over' : '') + (open && i === n - 1 ? ' part' : '') + (C.ymOf(w.end) !== R.ym && C.ymOf(w.start) !== R.ym ? ' dim' : '') + '" d="M' + x0.toFixed(1) + ' ' + b + 'V' + (y0 + r).toFixed(1) + 'Q' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' ' + (x0 + r).toFixed(1) + ' ' + y0.toFixed(1)
          + 'H' + (x0 + bw - r).toFixed(1) + 'Q' + (x0 + bw).toFixed(1) + ' ' + y0.toFixed(1) + ' ' + (x0 + bw).toFixed(1) + ' ' + (y0 + r).toFixed(1) + 'V' + b + 'Z"/>';
      }
      if (i % 2 === (n - 1) % 2) g += '<text class="xl" x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '">' + esc(short(w.start)) + '</text>';
    });
    if (W[sel].spent > 0) g += '<text class="val" x="' + x(sel).toFixed(1) + '" y="' + (y(W[sel].spent) - 5).toFixed(1) + '">' + esc(money$(Math.round(W[sel].spent))) + '</text>';
    if (u) g += '<line class="goal" x1="' + PL + '" x2="' + (CW - PR) + '" y1="' + y(u).toFixed(1) + '" y2="' + y(u).toFixed(1) + '"/><text class="lbl" x="' + (PL + 4) + '" y="' + (y(u) - 4).toFixed(1) + '">Usual week ' + esc(usdR(u)) + '</text>';
    W.forEach((w, i) => { g += '<rect class="hit" data-wk="' + i + '" tabindex="0" role="button" aria-pressed="' + (i === sel) + '" aria-label="' + esc(short(w.start) + ' to ' + short(w.end) + ': ' + usdR(w.spent)) + '" x="' + (PL + slot * i).toFixed(1) + '" y="' + (PT - 6) + '" width="' + slot.toFixed(1) + '" height="' + (ih + PB + 6) + '"/>'; });
    g += '</svg>';
    // the week you tapped: its total against a usual week, and where it went
    const w = W[sel], vs = u ? Math.round((w.spent - u) / u * 100) : null, topC = Math.max(1, ...w.cats.map(c => c.total));
    const head = '<p class="readout"><b>' + esc(short(w.start) + ' – ' + short(w.end)) + '</b>' + (open && sel === n - 1 ? ' <span>(so far)</span>' : '') + ': <b>' + esc(usdR(w.spent)) + '</b>'
      + (w.n ? ' · ' + esc(plural(w.n, 'charge')) : '') + (vs != null && w.n ? ' · <span class="' + (vs > 0 ? 'up' : 'dn') + '">' + (vs > 0 ? '▲ ' : '▼ ') + Math.abs(vs) + '%</span> <span>against a usual week</span>' : '') + '</p>';
    const cats = w.cats.slice(0, 5).map(c => '<button class="wcat" type="button" data-wcat="' + esc(c.name) + '"><span class="wn">' + esc(c.emoji || '•') + ' ' + no(c.name) + '</span><span class="wb" aria-hidden="true"><i style="width:' + (Math.max(0, c.total) / topC * 100).toFixed(1) + '%"></i></span><span class="wv">' + esc(usdR(c.total)) + '</span></button>').join('');
    return g + head + (cats ? '<div class="wcats">' + cats + (w.n ? '<button class="linkbtn" type="button" data-wall>' + esc('See the ' + plural(w.n, 'charge')) + '</button>' : '') + '</div>' : '');
  }
  function runHtml(R) {
    const H = 170, ih = H - PT - PB, n = R.days, iw = CW - PL - PR, x = d => PL + iw * d / (n - 1), act = R.run.slice(0, R.upTo);
    const sc = scale(Math.max(act[act.length - 1] || 0, R.usual ? R.usual[n - 1] : 0, R.pace || 0, ...act, ...(R.usual || []))), y = v => PT + ih - Math.max(0, v) / sc.top * ih;
    const path = arr => arr.map((v, d) => (d ? 'L' : 'M') + x(d).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    let g = '<svg class="chart run" id="runSvg" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="' + esc('Spent through ' + monthName(R.ym) + ', day by day' + (R.usual ? ', against the usual month' : '')) + '">' + gridLines(sc, y, H);
    for (const d of [0, 7, 14, 21, n - 1]) g += '<text class="xl" x="' + x(d).toFixed(1) + '" y="' + (H - 6) + '">' + (d + 1) + '</text>';
    if (R.usual) g += '<path class="usual" d="' + path(R.usual) + '"/>';
    if (R.pace && R.upTo < n) g += '<path class="pace" d="M' + x(R.upTo - 1).toFixed(1) + ' ' + y(act[act.length - 1]).toFixed(1) + 'L' + x(n - 1).toFixed(1) + ' ' + y(R.pace).toFixed(1) + '"/>';
    g += '<path class="area" d="' + path(act) + 'L' + x(act.length - 1).toFixed(1) + ' ' + y(0).toFixed(1) + 'L' + x(0).toFixed(1) + ' ' + y(0).toFixed(1) + 'Z"/><path class="ln" d="' + path(act) + '"/>';
    const d = tr.day != null && tr.day < R.upTo ? tr.day : R.upTo - 1;
    g += '<line class="cursor" x1="' + x(d).toFixed(1) + '" x2="' + x(d).toFixed(1) + '" y1="' + PT + '" y2="' + (PT + ih) + '"/>'
      + (R.usual ? '<circle class="dot u" cx="' + x(d).toFixed(1) + '" cy="' + y(R.usual[d]).toFixed(1) + '" r="3.5"/>' : '') + '<circle class="dot" cx="' + x(d).toFixed(1) + '" cy="' + y(act[d]).toFixed(1) + '" r="4.5"/></svg>';
    const legend = '<div class="legend"><span><i class="ln"></i>' + esc(monthShort(R.ym)) + '</span>' + (R.usual ? '<span><i class="usual"></i>Usual</span>' : '') + (R.pace && R.upTo < n ? '<span><i class="pace"></i>At this rate</span>' : '') + '</div>';
    const u = R.usual && R.usual[d], diff = u != null ? act[d] - u : null;
    const read = '<p class="readout" id="runRead">By <b>' + esc(short(R.ym + '-' + pad(d + 1))) + '</b>: <b>' + esc(usdR(act[d])) + '</b> <span>spent</span>'
      + (u != null ? ' · <span>usual by then</span> ' + esc(usdR(u)) + (Math.abs(diff) >= 1 ? ' <span class="' + (diff > 0 ? 'up' : 'dn') + '">(' + (diff > 0 ? '+' : '−') + esc(usdR(Math.abs(diff))) + ')</span>' : '') : '') + '</p>';
    return g + legend + read;
  }
  $('trBody').addEventListener('click', e => {
    const h = e.target.closest('[data-wk]');
    if (h) { tr.sel = +h.dataset.wk; $('trWeeks').innerHTML = weeksHtml(tr.R); const f = $('trWeeks').querySelector('[data-wk="' + tr.sel + '"]'); if (f && e.detail === 0) f.focus(); return; }
    const R = tr.R, w = R.weeks[tr.sel != null && tr.sel < R.weeks.length ? tr.sel : R.weeks.length - 1];
    const inWeek = x => C.spend(x) && x.amt >= R.min && x.date >= w.start && x.date <= w.end;
    const c = e.target.closest('[data-wcat]');
    if (c) { const cat = c.dataset.wcat; openList(cat + ', ' + short(w.start) + ' – ' + short(w.end), st.T.filter(x => inWeek(x) && (x.cat || 'Uncategorized') === cat)); return; }
    if (e.target.closest('[data-wall]')) openList(short(w.start) + ' – ' + short(w.end), st.T.filter(inWeek));
  });
  $('trBody').addEventListener('keydown', e => { const h = e.target.closest('[data-wk]'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); h.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); } });
  // Through the month: a finger on the chart reads off that day.
  function scrub(e) {
    const svg = e.target.closest && e.target.closest('#runSvg'); if (!svg) return;
    const R = tr.R, r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * CW;
    const d = Math.max(0, Math.min(R.upTo - 1, Math.round((px - PL) / (CW - PL - PR) * (R.days - 1))));
    if (d === tr.day) return;
    tr.day = d; $('trRun').innerHTML = runHtml(R);
  }
  $('trBody').addEventListener('pointerdown', scrub);
  $('trBody').addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'mouse') scrub(e); });
  function txRow(x, colour) {
    const acct = st.acct(x), r = st.rw.get(x.id);
    const bits = [acct.name ? no(acct.name) + (acct.guess ? '<span>?</span>' : '') : '', x.cat ? no(x.cat) : ''].filter(Boolean).join(' · ')
      + (x.check && x.check.s === 'fixed' ? ' <span class="badge">Corrected</span>' : x.check && x.check.s === 'flag' ? ' <span class="badge warn">Check</span>' : '');
    return '<button class="row" type="button" data-tx="' + esc(x.id) + '"><span class="em" aria-hidden="true"' + (acct.name ? ' data-k="' + colour(acct.name) + '"' : '') + '>' + esc(x.emoji || '•') + '</span>'
      + '<span class="rt"><b>' + no(x.merchant) + '</b><small>' + bits + '</small></span><span class="rv' + (x.dir === 'in' ? ' in' : '') + '">' + (x.dir === 'in' ? '+' : '') + esc(usd2(x.amt))
      + (r && r.rate ? '<small>+' + esc(usd2(r.earned)) + ' <span>back</span></small>' : '') + '</span></button>';
  }
  function txList(list) {
    const colour = cardColours(), out = new Map();
    for (const x of list) if (C.spend(x)) out.set(x.date, (out.get(x.date) || 0) + C.spend(x));
    let html = '', day = '';
    for (const x of list) {
      if (x.date !== day) { day = x.date; html += '<p class="daylbl" data-dl="' + esc(day) + '"><span>' + esc(dayName(day)) + '</span>' + (out.get(day) ? '<b>' + esc(usdR(out.get(day))) + '</b>' : '') + '</p>'; }
      html += txRow(x, colour);
    }
    return html;
  }
  // The month as a column a day (what went out), the biggest day marked: tap one for that day in the list.
  function daysChart(list, ym) {
    const n = C.daysIn(ym), per = Array(n).fill(0), upTo = ym === curYm() ? +today().slice(8, 10) : n;
    for (const x of list) per[+x.date.slice(8, 10) - 1] += C.spend(x);
    per.forEach((v, i) => { if (v < 0.005) per[i] = 0; });   // a day that only got money back has no column
    const W = 340, H = 78, B = 16, T = 14, ih = H - B - T, slot = W / n, bw = Math.max(3, slot - 3), max = Math.max(1, ...per), big = per.indexOf(Math.max(...per));
    let g = '<svg class="chart days" viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="' + esc('Spent each day in ' + monthName(ym)) + '">';
    per.forEach((v, i) => {
      const x = i * slot + (slot - bw) / 2, h = v ? Math.max(3, v / max * ih) : 2;
      if (i < upTo || v) g += '<rect class="' + (v ? 'bar' + (i === big ? ' over' : '') : 'z') + '" x="' + x.toFixed(1) + '" y="' + (T + ih - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1.5"/>';
      if ([0, 7, 14, 21].includes(i) || i === n - 1) g += '<text class="xl" x="' + (i * slot + slot / 2).toFixed(1) + '" y="' + (H - 3) + '">' + (i + 1) + '</text>';
    });
    if (per[big]) g += '<text class="val" x="' + Math.min(W - 20, Math.max(20, big * slot + slot / 2)).toFixed(1) + '" y="' + (T + ih - per[big] / max * ih - 4).toFixed(1) + '">' + esc(money$(Math.round(per[big]))) + '</text>';
    per.forEach((v, i) => { if (v) { const d = ym + '-' + pad(i + 1); g += '<rect class="hit" data-day="' + d + '" tabindex="0" role="button" aria-label="' + esc(short(d) + ': ' + usdR(v)) + '" x="' + (i * slot).toFixed(1) + '" y="0" width="' + slot.toFixed(1) + '" height="' + H + '"/>'; } });
    return '<div class="chartcard daychart">' + g + '</svg></div>';
  }
  function prep() { const all = base(); st.acct = C.accounts(all); st.rw = C.rewards(all, settings()); }
  function activityHtml() {
    prep();
    const q = st.q.trim().toLowerCase(), hit = x => [x.merchant, x.account, x.cat, x.mcat || '', String(x.amt)].some(v => String(v).toLowerCase().includes(q));
    const list = q ? st.T.filter(hit) : st.T.filter(x => C.ymOf(x.date) === st.ym);
    const total = list.reduce((a, x) => a + C.spend(x), 0);
    // the ones the family hid, this month's (or the search's): a line that opens Hidden transactions
    // and one for the repeats left out by themselves
    const gone = hiddenView().filter(x => q ? hit(x) : C.ymOf(x.date) === st.ym), hid = gone.filter(x => !x.copyOf), reps = gone.filter(x => x.copyOf);
    const hidLine = (reps.length ? repeatsLine(reps, q ? 'also match' + (reps.length === 1 ? 'es' : '') : 'left out') : '') + (hid.length ? '<button class="aside" type="button" data-act="hidden">' + I.hide + '<span><b>' + esc(plural(hid.length, 'hidden transaction')) + '</b> <span>' + (q ? 'also match' + (hid.length === 1 ? 'es' : '') : 'in ' + esc(monthName(st.ym))) + ', left out of the totals.</span></span>' + I.chevR + '</button>' : '');
    return '<label class="search"><span class="vh">Search</span>' + I.search + '<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search every transaction" value="' + esc(st.q) + '"></label>'
      + (q ? '' : navRow())
      + (!q && list.length ? daysChart(list, st.ym) : '')
      + (list.length ? '<div class="rgroup">' + txList(list) + '<div class="total"><span>' + esc(plural(list.length, 'transaction')) + '</span><b>' + esc(usd2(total)) + '</b></div></div>'
        : '<div class="empty"><strong>' + (q ? 'Nothing found' : 'Nothing this month yet') + '</strong>' + (q ? 'No transaction matches that.' : 'Monarch hasn’t emailed anything for ' + esc(monthName(st.ym)) + '.') + '</div>')
      + hidLine;
  }
  // Rewards a month, per card, as stacked columns (plain SVG that follows light and dark), with a table.
  function rewardChart(months, colour) {
    const W = 340, Hh = 150, L = 34, B = 20, T = 10, cards = [...new Set(months.flatMap(m => Object.keys(m.cards)))];
    const max = Math.max(1, ...months.map(m => m.total)), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(s => max / s <= 4) || 1000, top = Math.ceil(max / step) * step;
    const y = v => T + (Hh - T - B) * (1 - v / top), bw = (W - L) / months.length;
    let g = '';
    for (let v = 0; v <= top; v += step) g += '<line class="grid" x1="' + L + '" x2="' + W + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/><text class="tick" x="' + (L - 6) + '" y="' + (y(v) + 3.5).toFixed(1) + '" text-anchor="end">$' + v + '</text>';
    months.forEach((m, i) => {
      let acc = 0;
      const x = L + i * bw + bw * 0.2, w = bw * 0.6;
      for (const c of cards) { const v = m.cards[c] || 0; if (!v) continue; g += '<rect data-k="' + colour(c) + '" x="' + x.toFixed(1) + '" y="' + y(acc + v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(0.5, y(acc) - y(acc + v)).toFixed(1) + '" rx="2"/>'; acc += v; }
      g += '<text class="xl" x="' + (x + w / 2).toFixed(1) + '" y="' + (Hh - 5) + '">' + esc(monthShort(m.ym)) + '</text>';
      if (m.total) g += '<text class="val" x="' + (x + w / 2).toFixed(1) + '" y="' + (y(m.total) - 4).toFixed(1) + '">$' + Math.round(m.total) + '</text>';
    });
    const legend = '<div class="legend">' + cards.map(c => '<span><i data-k="' + colour(c) + '"></i>' + no(c) + '</span>').join('') + '</div>';
    const table = '<details class="tview"><summary>Show as a table</summary><table><thead><tr><th>Month</th>' + cards.map(c => '<th class="n">' + no(c) + '</th>').join('') + '<th class="n">Total</th></tr></thead><tbody>'
      + months.map(m => '<tr><td>' + esc(monthName(m.ym)) + '</td>' + cards.map(c => '<td class="n">' + esc(usd2(m.cards[c] || 0)) + '</td>').join('') + '<td class="n">' + esc(usd2(m.total)) + '</td></tr>').join('') + '</tbody></table></details>';
    return '<div class="chartcard"><svg class="chart" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Rewards a month, per card, for the last ' + months.length + ' months">' + g + '</svg>' + (cards.length ? legend : '') + table + '</div>';
  }
  // A card's cash back as pills ("6% online", "2% groceries", "1% else"), or how it stands.
  const ratePills = r => '<span class="pills">' + (r.online > r.base || r.grocery > r.base
    ? [r.online > r.base ? r.online + '% online' : '', r.grocery > r.base ? r.grocery + '% groceries' : '', r.base + '% else'].filter(Boolean)
    : [r.base + '% on everything']).map(t => '<span class="pill">' + t + '</span>').join(' ') + '</span>';
  function cardsHtml() {
    prep();
    const colour = cardColours(), s = settings(), all = base(), list = C.byCard(all, st.ym, s), months = C.rewardMonths(all, s, st.ym, 6);
    const earned = list.reduce((a, c) => a + c.earned, 0), spent = list.reduce((a, c) => a + c.spent, 0), rate = spent ? earned / spent * 100 : 0;
    const rows = list.length ? list.map(c => {
      const how = !c.card ? '<small>From Monarch’s summaries, which don’t say</small>' : !c.isCard ? '<small>Bank account</small>' : c.rule ? ratePills(c.rule) : '<small>Cash back not set</small>';
      return '<button class="row" type="button" data-card="' + esc(c.card) + '" aria-label="' + esc((c.card || 'Card not known') + ': ' + usdR(c.spent) + ', ' + plural(c.n, 'charge') + (c.earned ? ', ' + usd2(c.earned) + ' back' : '')) + '"><span class="em" aria-hidden="true"' + (c.card ? ' data-k="' + colour(c.card) + '"' : '') + '>' + (c.isCard || !c.card ? I.card : I.store) + '</span>'
        + '<span class="rt"><b>' + (c.card ? no(c.card) : 'Card not known') + '</b>' + how + '</span>'
        + '<span class="rv">' + esc(usdR(c.spent)) + (c.earned ? '<small class="in">+' + esc(usd2(c.earned)) + '</small>' : '') + '</span></button>';
    }).join('') : '';
    const miss = C.missed(all, s, C.ymAdd(st.ym, -2), st.ym);
    const missHtml = miss.length ? '<p class="sechead"><span>Use the better card</span><span>Last 3 months</span></p><div class="tiles bare">' + miss.slice(0, 4).map(e => tile('save', KIND[e.kind] + ' on ' + e.from + ' (' + e.fromRate + '%) would earn ' + e.rate + '% on ' + e.to + ': ' + plural(e.n, 'charge') + ', ' + usdR(e.spent) + ', ' + usd2(e.more) + ' more back', I.card, '+' + esc(usdR(e.more)), esc(KIND[e.kind]),
      swap(e.from, e.fromRate, e.to, e.rate, colour) + '<small class="tsub">Use ' + no(e.to) + '</small>')).join('') + '</div>' : '';
    const earners = list.filter(c => c.earned > 0);
    return navRow()
      + '<div class="sum hero" role="group" aria-label="' + esc(usd2(earned) + ' back in ' + monthName(st.ym) + ', on ' + usdR(spent) + ' spent: ' + rate.toFixed(1) + '% on average') + '"><span class="hrow">'
      + ring(earners.length ? earners.map(c => ({ v: c.earned, k: colour(c.card) })) : [{ v: 1 }], '<b class="in">' + esc(ringAmt(earned)) + '</b><small>back</small>')
      + '<span class="hside"><span class="stat"><b>' + rate.toFixed(1) + '%</b><small>back on average</small></span><span class="stat"><b>' + esc(usdR(spent)) + '</b><small>spent in ' + esc(monthShort(st.ym)) + (C.month(all, st.ym).refunds ? ', before refunds' : '') + '</small></span></span></span>'
      + (earners.length ? keys(earners.map(c => ({ k: colour(c.card), label: no(cardShort(c.card)), v: esc(usdR(c.earned)) }))) : '') + '</div>'
      + (rows ? '<p class="sechead"><span>By card</span></p><div class="rgroup">' + rows + '</div>' : '<div class="empty"><strong>Nothing this month yet</strong>Monarch hasn’t emailed anything for ' + esc(monthName(st.ym)) + '.</div>')
      + '<p class="sechead"><span>Rewards a month</span></p>' + rewardChart(months, colour) + missHtml
      + '<p class="note">Set each card’s cash back in Settings, Card rewards. A card with a ? was guessed from where you usually use it.</p>';
  }
  // Credit cards: only what went on a card this month, so a mortgage or bills paid from a bank account aren't in it.
  function creditHtml() {
    prep();
    const colour = cardColours(), c = C.creditCards(base(), st.ym, settings()), now = st.ym === curYm(), on = c.cards.filter(k => k.spent > 0);
    const unknown = c.left.n ? C.uncounted(base(), st.ym, settings()).unknown.length : 0;
    const rows = c.cards.map(k => '<button class="row" type="button" data-card="' + esc(k.card) + '" aria-label="' + esc(k.card + ': ' + usd2(k.spent) + ', ' + plural(k.n, 'charge') + (k.guessed ? ', ' + k.guessed + ' guessed' : '') + (k.back ? ', ' + usd2(k.back) + ' refunded' : '')) + '"><span class="em" aria-hidden="true" data-k="' + colour(k.card) + '">' + I.card + '</span>'
      + '<span class="rt"><b>' + no(k.card) + (k.guessed ? ' <span class="badge">' + k.guessed + ' guessed</span>' : '') + '</b><span class="bar" aria-hidden="true"><i data-k="' + colour(k.card) + '" style="width:' + (c.spent ? k.spent / c.spent * 100 : 0).toFixed(1) + '%"></i></span></span>'
      + '<span class="rv">' + esc(usd2(k.spent)) + '<small>' + (c.spent ? Math.round(k.spent / c.spent * 100) + '%' : '') + (k.back ? ' · ' + esc(usd2(k.back)) + ' <span>back</span>' : '') + '</small></span></button>').join('');
    return navRow()
      + '<div class="sum" role="group" aria-label="Spent on credit cards"><span class="big"><b>' + esc(usd2(c.spent)) + '</b><span>on credit cards <span>' + (now ? 'so far this month' : 'in ' + esc(monthName(st.ym))) + '</span></span></span>'
      + (on.length > 1 ? stripOf(on.map(k => ({ v: k.spent, k: colour(k.card) }))) + keys(on.map(k => ({ k: colour(k.card), label: no(cardShort(k.card)), v: Math.round(k.spent / c.spent * 100) + '%' }))) : '')
      + (c.back ? '<span class="line">' + esc(usd2(c.back)) + ' <span>refunded</span></span>' : '') + '</div>'
      + (rows ? '<p class="sechead"><span>By card</span></p><div class="rgroup">' + rows + '</div>' : '<div class="empty"><strong>Nothing on a card yet</strong>Monarch hasn’t emailed a credit card charge for ' + esc(monthName(st.ym)) + '.</div>')
      // what's left out, a line that opens Not counted: each charge, and those with no card known put on a card there
      + (c.left.n ? '<button class="aside" type="button" data-act="uncounted">' + I.store + '<span><b>' + esc(usdR(c.left.spent)) + '</b> <span>from a bank account or an unknown card isn’t counted.</span>'
        + (unknown ? ' <span>' + esc(plural(unknown, 'charge') + ' with no card known: put ' + (unknown === 1 ? 'it' : 'them') + ' on a card.') + '</span>' : '') + '</span>' + I.chevR + '</button>' : '')
      + '<details class="why"><summary>What counts?</summary><p>Only credit cards count: spending from a bank account, such as the mortgage or bills paid from checking, isn’t here, and nor is a charge from Monarch’s summaries whose card isn’t known.'
      + (c.cards.some(k => k.guessed) ? ' A guessed charge came in Monarch’s summary, which doesn’t say the card: it’s put on the card that merchant’s charges always go on.' : '') + '</p></details>';
  }
  // Recurring: the rules' finds, cleaned by Claude (calc.js, recurring; askRecurring), with their numbers
  // worked out here. Stopped ones under Stopped?, hidden ones under Hidden (each with Show).
  const RKIND = { subscription: 'Subscription', bill: 'Bill', utility: 'Utility', insurance: 'Insurance', loan: 'Loan', membership: 'Membership', childcare: 'Childcare', other: '' };
  // When something that repeats charges in a month: a weekly one each week, a monthly one on its day, a yearly one in its month.
  const dueIn = C.dueIn;
  // This month as a line, each charge that repeats on its day (paler once it's gone by), today marked.
  function dueHtml(on, k) {
    const ym = curYm(), n = C.daysIn(ym), td = +today().slice(8, 10), at = d => ((d - 0.5) / n * 100).toFixed(2);
    const marks = on.flatMap((r, i) => dueIn(r, ym).map(d => ({ d: +d.slice(8, 10), r, k: k(i) }))).sort((a, b) => a.d - b.d);
    if (!marks.length) return '';
    const lanes = [];   // a mark too near the one before goes up a lane
    for (const m of marks) { let l = lanes.findIndex(last => m.d - last >= 3); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = m.d; m.lane = Math.min(l, 3); }
    const total = marks.reduce((a, m) => a + m.r.amt, 0);
    return '<p class="sechead"><span>Due in ' + esc(monthShort(ym)) + '</span><span>' + esc(usdR(total)) + '</span></p><div class="chartcard due" role="img" aria-label="' + esc('Due in ' + monthName(ym) + ': ' + marks.map(m => m.r.merchant + ' ' + short(ym + '-' + pad(m.d))).join(', ')) + '">'
      + '<div class="dline" style="--lanes:' + (Math.max(...marks.map(m => m.lane)) + 1) + '"><span class="now" style="left:' + at(td) + '%"></span>'
      + marks.map(m => '<span class="mk' + (m.d < td ? ' done' : '') + '" data-k="' + m.k + '" style="left:' + at(m.d) + '%;--lane:' + m.lane + '">' + esc(m.r.emoji || '•') + '</span>').join('') + '</div>'
      + '<div class="ticks">' + [1, 8, 15, 22, n].map(d => '<span style="left:' + at(d) + '%">' + d + '</span>').join('') + '</div></div>';
  }
  function repeatsHtml() {
    const s = settings(), all = C.recurring(base(), today(), s), hid = all.filter(r => C.isHidden(r, s));
    const rec = all.filter(r => !C.isHidden(r, s)), on = rec.filter(r => r.active).sort((a, b) => b.yearly - a.yearly), off = rec.filter(r => !r.active);
    const year = on.reduce((a, r) => a + r.yearly, 0), looked = s.rai && s.rai.at, k = i => i < 6 ? String(i) : 'x';
    const row = (r, i) => '<button class="row' + (r.active ? '' : ' off') + '" type="button" data-merchant="' + esc(r.merchant) + '" aria-label="' + esc(r.merchant + ': ' + (r.varies ? 'about ' : '') + usdR(r.amt) + ', ' + EVERY[r.every] + ', ' + usdR(r.yearly) + ' a year, last ' + short(r.last)) + '"><span class="em" aria-hidden="true"' + (r.active ? ' data-k="' + k(i) + '"' : '') + '>' + esc(r.emoji || '•') + '</span><span class="rt"><b>' + no(r.merchant) + '</b><small>'
      + '<span>' + esc(EVERY[r.every]) + '</span>' + (RKIND[r.kind] ? ' · <span>' + esc(RKIND[r.kind]) + '</span>' : '') + '</small>' + (r.active ? '<span class="bar" aria-hidden="true"><i data-k="' + k(i) + '" style="width:' + (year ? r.yearly / year * 100 : 0).toFixed(1) + '%"></i></span>' : '') + '</span><span class="rv">' + (r.varies ? '~' : '') + esc(usdR(r.amt)) + '<small>' + esc(usdR(r.yearly)) + ' <span>a year</span></small></span></button>';
    const again = claudeOn() ? '<button class="linkbtn" type="button" data-act="recur">' + (st.recurBusy ? 'Checking…' : looked ? 'Check again' : 'Check with your helper') + '</button>' : '';
    const empty = '<div class="empty"><strong>Nothing recurring found yet</strong>A subscription or bill shows here once it has charged on a steady rhythm three times' + (looked ? '' : ', or once your helper has checked your transactions') + '.</div>';
    const how = looked ? 'Checked by your helper ' + agoText(looked) + '.' : 'Found by their rhythm and amount' + (claudeOn() ? '; your helper hasn’t checked them yet.' : '. Turn on Claude for Money (Settings, AI helper) and your helper checks them.');
    return (on.length ? '<div class="sum" role="group" aria-label="Recurring"><span class="big"><b>' + esc(usdR(year)) + '</b><span>a year</span></span><span class="line"><b>' + esc(usdR(year / 12)) + '</b> <span>a month, from</span> ' + esc(plural(on.length, 'recurring charge')) + '</span>'
      + (on.length > 1 ? stripOf(on.map((r, i) => ({ v: r.yearly, k: k(i) }))) : '') + '</div>'
      + dueHtml(on, k) + '<p class="sechead"><span>What repeats</span></p><div class="rgroup">' + on.map(row).join('') + '</div>' : empty)
      + (off.length ? '<p class="sechead"><span>Stopped?</span></p><div class="rgroup">' + off.map(r => row(r)).join('') + '</div>' : '')
      // hidden by the family (the helper's hide_recurring): each with Show; one that charges again comes back by itself
      + (hid.length ? '<p class="sechead"><span>Hidden</span></p><div class="rgroup">' + hid.map(r => '<div class="row off"><span class="em" aria-hidden="true">' + esc(r.emoji || '•') + '</span><span class="rt"><b>' + no(r.merchant) + '</b><small><span>last</span> ' + esc(short(r.last)) + '</small></span>'
        + '<button class="chip quiet" type="button" data-unhide="' + esc(r.merchant) + '">Show</button></div>').join('') + '</div>' : '')
      + '<p class="note">' + esc(how) + (hid.length ? ' A hidden one shows again if it charges again.' : '') + ' ' + again + '</p>';
  }
  const agoText = at => { const d = Math.round((Date.now() - at) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
  // Claude cleans what the rules found (POST recurring): once a week on its own (or when the rules find a new
  // one, a day after the last look at least; calc.js, recurStale), and on Check again. Shared with the family (settings.rai).
  async function askRecurring({ loud } = {}) {
    if (st.recurBusy) return;
    if (!claudeOn()) { if (loud) toast(CLAUDE_OFF); return; }
    if (!signedIn() || !st.server || !st.server.can) { if (loud) toast('Sign in, and have Money shared with you, to ask your helper.'); return; }
    const input = C.recurInput(base(), today());
    st.recurBusy = true; if (loud) busyPill('Checking your transactions'); render();
    try {
      const r = input.merchants.length ? await api('recurring', input, loud) : { recurring: [] }, list = r.recurring || [];
      const keep = new Set(list.map(x => C.norm(x.merchant)));
      changeSettings(s => { s.rai = { at: Date.now(), list: list.map(x => ({ m: C.norm(x.merchant), n: x.merchant, every: x.every, kind: x.kind, why: x.why })),
        no: input.merchants.filter(m => m.rule && !keep.has(C.norm(m.name))).map(m => C.norm(m.name)), seen: input.merchants.map(m => C.norm(m.name)) }; });
      if (loud) { pillDone('Checked'); }
    } catch (err) {
      if (loud) { busyPill(null); toast(err.message === 'no-ai' ? 'Your helper isn’t set up in aOS yet (its key).' : err.message === 'ai-budget' ? AllisonOS.budgetSay(err.until) : err.message === 'limit' ? 'That’s all the checks for today. Try again tomorrow.' : 'Your helper couldn’t check just now. Try again later.', null, 5000); }
    } finally {
      st.recurBusy = false; render();
    }
  }
  function weeklyRecurring() {
    if (st.recurTried || !claudeOn() || !signedIn() || !st.server || !st.server.can || !D.tx.length || !C.recurStale(base(), today(), settings(), Date.now())) return;
    st.recurTried = true; askRecurring();
  }

  // The view pill at the bottom (as in Home and Drinks).
  function drawBar() {
    const v = VIEWS.find(x => x.id === st.view);
    $('vIcon').innerHTML = v.icon; $('vName').textContent = v.name;
    $('vMenu').innerHTML = VIEWS.map(x => '<button type="button" role="option" data-v="' + x.id + '" aria-selected="' + (x.id === st.view) + '"><span class="ic">' + x.icon + '</span><span class="k">' + esc(x.name) + '<small>' + esc(x.sub) + '</small></span><span class="tick">' + I.tick + '</span></button>').join('');
  }
  const closeMenu = focus => { $('vMenu').hidden = true; $('vBtn').setAttribute('aria-expanded', 'false'); if (focus) $('vBtn').focus({ preventScroll: true }); };
  $('vBtn').onclick = () => { const open = $('vMenu').hidden; $('vMenu').hidden = !open; $('vBtn').setAttribute('aria-expanded', String(open)); };
  $('vMenu').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { setView(b.dataset.v); closeMenu(true); } });
  document.addEventListener('click', e => { if (!$('vMenu').hidden && !e.target.closest('#vBar')) closeMenu(false); });
  function setView(v) { st.view = v; ls.set(K.view, v); render(); animateIn(main); scrollTo(0, 0); }

  main.addEventListener('click', e => {
    // a section opened or shut: kept at once (not on its toggle event, which comes after a render that may land first)
    const sm = e.target.closest('details.sec > summary');
    if (sm) { const d = sm.parentElement, o = ls.json(K.open, {}); o[d.dataset.sec] = !d.open; ls.set(K.open, JSON.stringify(o)); return; }
    if (e.target.closest('#sumBtn')) { openTrends(); return; }
    const a = e.target.closest('[data-act]');
    if (a) {
      const act = a.dataset.act;
      if (act === 'prev' || act === 'next') { st.ym = C.ymAdd(st.ym, act === 'prev' ? -1 : 1); if (st.ym > curYm()) st.ym = curYm(); render(); animateIn(main); return; }
      if (act === 'connect') { signIn(); return; }
      if (act === 'read') { scan({ loud: true }); return; }
      if (act === 'recur') { askRecurring({ loud: true }); return; }
      if (act === 'hidden') { openHidden(); return; }
      if (act === 'uncounted') { st.same = null; openUncounted(st.ym); return; }
      if (act === 'checked') { openList('Ipsy’s check', st.T.filter(x => C.ymOf(x.date) === st.ym && x.check && (x.check.s === 'fixed' || x.check.s === 'flag'))); return; }
    }
    const uh = e.target.closest('[data-unhide]');
    if (uh) { const n = C.norm(uh.dataset.unhide), r = C.recurring(base(), today(), settings()).find(x => C.norm(x.merchant) === n); const undo = r && hideRecurring([r], false); if (undo) toast(r.merchant + ' is back in Recurring.', undo); return; }
    const fx = e.target.closest('[data-fixed]');
    if (fx) { const id = fx.dataset.fixed; changeSettings(s => { if (!s.dismissed.includes(id)) s.dismissed.push(id); }); toast('Marked fixed.', () => changeSettings(s => { s.dismissed = s.dismissed.filter(x => x !== id); })); return; }
    const io = e.target.closest('[data-idea-ok]'); if (io) { takeIdea(io.dataset.ideaOk, true); return; }
    const ino = e.target.closest('[data-idea-no]'); if (ino) { takeIdea(ino.dataset.ideaNo, false); return; }
    const rp = e.target.closest('[data-report]'); if (rp) { if (rp.dataset.report) openReport(rp.dataset.report); return; }
    const vw = e.target.closest('[data-view]'); if (vw) { setView(vw.dataset.view); return; }
    const dd = e.target.closest('[data-day]');
    if (dd) { const l = main.querySelector('[data-dl="' + dd.dataset.day + '"]'); if (l) l.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    const t = e.target.closest('[data-tx]'); if (t) { openTx(t.dataset.tx); return; }
    const c = e.target.closest('[data-cat]'); if (c) { openList(c.dataset.cat, st.T.filter(x => C.spend(x) && (x.cat || 'Uncategorized') === c.dataset.cat && C.ymOf(x.date) === st.ym)); return; }
    const k = e.target.closest('[data-card]'); if (k) { prep(); const name = k.dataset.card; openList(name || 'Card not known', st.T.filter(x => x.dir === 'out' && C.ymOf(x.date) === st.ym && st.acct(x).name === name)); return; }
    const mm = e.target.closest('[data-merchant]'); if (mm) { const n = C.norm(mm.dataset.merchant); openList(mm.dataset.merchant, st.T.filter(x => C.norm(x.merchant) === n)); }
  });
  $('txBody').addEventListener('keydown', e => { if (e.target.id === 'newCat' && e.key === 'Enter') { e.preventDefault(); setCat(st.txId, e.target.value, ''); } });
  main.addEventListener('keydown', e => { const d = e.target.closest && e.target.closest('[data-day]'); if (d && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); d.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  main.addEventListener('input', e => { if (e.target.id === 'q') { st.q = e.target.value; st.focusQ = true; render(); } });

  // ---------------------------------------------------------------------
  // A transaction, and a list of them (a category, a card, a merchant)
  // ---------------------------------------------------------------------
  function openTx(id, back) {
    prep(); view();
    const x = byId(id); if (!x) return;
    if (st.txId !== id) st.acctNew = false;
    st.txId = id; st.txOpen = true;
    const a = st.acct(x), r = st.rw.get(x.id), gid = x.id.split(':')[0];
    $('txLbl').innerHTML = no(x.merchant);
    $('txBody').innerHTML = (back ? '<button class="chip quiet" type="button" data-back style="align-self:flex-start">' + I.chevL + 'Back</button>' : '')
      + '<p class="bigamt' + (x.dir === 'in' ? ' in' : '') + '">' + (x.dir === 'in' ? '+' : '') + esc(usd2(x.amt)) + '</p><p class="sub">' + esc(dayName(x.date)) + '</p>'
      + dupHtml(x) + editHtml(x, a) + cardHow(x, a)
      + '<dl class="rgroup kv"><dt>Category</dt><dd>' + esc(x.emoji) + ' ' + no(x.cat || '—') + (x.how ? '<br><small><span>Monarch said:</span> ' + no(x.mcat || '—') + '</small>' : '')
      + ' <button class="chip quiet" type="button" data-recat="' + esc(x.id) + '" style="margin-top:6px">Change</button></dd>'
      + (x.dir === 'out' ? '<dt>Cash back</dt><dd>' + (r && r.rate != null ? esc(usd2(r.earned)) + ' (' + r.rate + '%' + (r.capped ? ', <span>over the bonus limit</span>' : '') + ')' : 'Not set for this card') + '</dd>' : '')
      + '<dt>From</dt><dd>' + (x.src === 'summary' ? 'Monarch’s summary email' : x.src === 'email' ? 'An email Ipsy found (Monarch didn’t email about it), added when you said yes' : 'Monarch’s alert email') + '</dd>'
      + (x.src === 'email' ? '' : '<dt>Checked</dt><dd>' + checkHtml(x) + '</dd>') + '</dl>'
      + '<div id="recatBox" hidden></div>'
      + (x.check && x.check.s === 'fixed' && mayRead() && hasGmail() ? '<button class="chip quiet" type="button" data-undocheck="' + esc(x.id) + '" style="align-self:center">' + I.chevL + 'Undo Ipsy’s correction</button>' : '')
      + '<div class="chips" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">'
      + (x.src === 'email' ? '' : '<a class="chip" href="' + esc(x.mid ? 'https://app.monarch.com/links/transactions/' + x.mid : 'https://app.monarch.com/transactions') + '" target="_blank" rel="noopener">' + I.ext + 'Open in Monarch</a>')
      + (hasGmail() && mayRead() ? '<a class="chip quiet" href="https://mail.google.com/mail/u/0/#all/' + esc(x.src === 'email' ? x.id.split(':')[1] : gid) + '" target="_blank" rel="noopener">' + I.mail + 'The email</a>' : '')
      + (x.src === 'email' && st.server && st.server.reader ? '<button class="chip quiet" type="button" data-unfound="' + esc(x.id) + '">Remove</button>' : '')
      + '<button class="chip quiet" type="button" data-hidetx="' + esc(x.id) + '">' + I.hide + 'Hide</button></div>';
    if ($('txSheet').hidden) openSheet('txSheet');
  }
  // A charge that looks like a copy of another but counts (calc.js, dupOf: the same merchant and amount within five
  // days): one put back, or one of three or more that close. Said, for the person to hide if it's wrong.
  function dupHtml(x) {
    const d = C.dupOf(st.T || view(), x);
    if (!d) return '';
    return '<p class="note dup">' + I.warn + '<span>Looks like a copy of the ' + esc(usd2(d.amt)) + ' at ' + no(d.merchant) + ' on ' + esc(short(d.date)) + (d.date === x.date ? ' too' : '')
      + '. If it was charged once, hide one of them: Monarch doesn’t email when it deletes one.</span></p>';
  }
  // The amount, date and card, each changed in place (calc.js, edited): saved as you leave it, with Undo.
  // Where a card Monarch's email didn't name came from (calc.js, pickCards), under the Card field.
  function cardHow(x, a) {
    if (x.account || !a.name) return '';
    const bk = x.bk, more = bk && x.amt - bk.amt;
    const why = a.via === 'bank' ? 'Bank of America emailed ' + usd2(bk.amt) + ' at ' + bk.mer + ' on ' + dayName(bk.date) + (more > 0.004 ? (x.amt <= bk.amt * 1.35 + 2 ? ', and ' + usd2(more) + ' more came after (a tip or a fee).' : ', a hold that settled for more.') : more < -0.004 ? ', a hold that settled for less.' : '.')
      : a.via === 'set' ? 'Everything goes on this card since ' + dayName(C.ONE_CARD) + ' (your default card in Settings, Cards). If it went on another, change it here.'
      : a.via === 'default' ? 'Monarch’s summary didn’t say the card' + (D.bankFrom && x.date >= D.bankFrom ? ' and Bank of America sent no alert for it' : '') + ', so it’s on your default card (Settings, Cards).'
      : 'Monarch’s summary didn’t say the card: it’s where this merchant’s charges usually go.';
    return '<p class="note">' + esc(why) + '</p>';
  }
  function editHtml(x, a) {
    const cards = st.cards = C.cardList(base()), cur = x.account ? cards.findIndex(c => C.cardKey(c.name) === C.cardKey(x.account)) : -1, ed = x.ed || {};
    const card = c => c.name + (c.last4 ? ' ···' + c.last4 : '');
    const opts = (cur < 0 ? '<option value="" selected>' + esc(x.account ? card({ name: x.account, last4: x.last4 }) : a.name ? (!a.guess ? card({ name: a.name, last4: x.pick && x.pick.last4 }) : 'Probably ' + a.name) : 'Not known') + '</option>' : '')
      + cards.map((c, i) => '<option value="' + i + '"' + (i === cur ? ' selected' : '') + '>' + esc(i === cur ? card({ name: c.name, last4: x.last4 }) : card(c)) + '</option>').join('')
      + '<option value="other">Another card…</option>';
    const said = [ed.merchant != null ? 'Merchant ' + no(ed.merchant) : '', ed.amt != null ? 'Amount ' + no(usd2(ed.amt)) : '', ed.date ? 'Date ' + esc(dayName(ed.date)) : '', ed.account != null ? (x.dir === 'in' ? 'Into ' : 'Card ') + no(ed.account ? card({ name: ed.account, last4: ed.last4 }) : 'not known') : ''].filter(Boolean);
    return '<div class="rgroup" id="txEdit">'
      + '<div class="frow"><label for="edMerch">Merchant</label><input class="amt merch" id="edMerch" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" translate="no" value="' + esc(x.merchant) + '"></div>'
      + '<div class="frow"><label for="edAmt">Amount</label><input class="amt" id="edAmt" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="' + esc(x.amt.toFixed(2)) + '"></div>'
      + '<div class="frow"><label for="edDate">Date</label><input id="edDate" type="date" min="' + esc(C.keepFrom(today())) + '-01" max="' + esc(today()) + '" value="' + esc(x.date) + '"></div>'
      + '<div class="frow"><label for="edAcct">' + (x.dir === 'in' ? 'Into' : 'Card') + '</label><select id="edAcct" translate="no">' + opts + '</select></div>'
      + (st.acctNew ? '<div class="frow"><input class="txt" id="edAcctNew" type="text" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Its name, as on the card" aria-label="Another card’s name"><button class="chip" type="button" id="edAcctGo">Use it</button></div>' : '')
      + '</div>'
      + (said.length ? '<p class="note"><span>Monarch said:</span> ' + said.join('; ') + '. <button class="chip quiet" type="button" data-unedit style="margin-top:6px">Put back Monarch’s</button></p>' : '');
  }
  function editTx(id, patch, what) {
    const raw = D.tx.find(t => t.id === id); if (!raw) return;
    const prev = ((settings().edits || {})[id]) || null;
    changeSettings(s => { s.edits = C.setEdit(s.edits || {}, raw, patch, Date.now()); });
    st.acctNew = false; openTx(id, !!st.list);
    toast(what, () => {
      changeSettings(s => { const o = Object.assign({}, s.edits); delete o[id]; o[id] = Object.assign({}, prev || {}, { at: Date.now() }); s.edits = o; });
      if (!$('txSheet').hidden && st.txId === id) openTx(id, !!st.list);
    });
  }
  // Transactions hidden, or put back (calc.js, setTxHide): in the family's shared settings, so every phone leaves them
  // out and reading the emails again doesn't bring them back. -> the Undo, which puts each back as it was.
  function hideTx(ids, on) {
    ids = ids.filter(id => D.tx.some(t => t.id === id));
    if (!ids.length) return null;
    // a repeat's Undo leaves it out again; hiding the copy that counts hides its repeat too, or that one would take its place
    const reps = C.copies(picked(), settings());
    if (on) for (const [id, kept] of reps) if (ids.includes(kept)) ids.push(id);
    const was = settings().txhide || {}, prev = ids.map(id => [id, was[id] ? !!was[id].h : reps.has(id)]);
    changeSettings(s => { s.txhide = C.setTxHide(s.txhide, ids, on, Date.now()); });
    return () => { changeSettings(s => { const at = Date.now(); for (const [id, h] of prev) s.txhide = C.setTxHide(s.txhide, [id], h, at); }); redrawSheet(); };
  }
  // The sheet as it was, after a change made from it (or its Undo): a list, Hidden transactions or a transaction.
  function redrawSheet() {
    if ($('txSheet').hidden) return;
    view();
    const l = st.list;
    if (l && l.hidden && !st.txOpen) openHidden();
    else if (l && l.uncounted && !st.txOpen) openUncounted(l.uncounted);
    else if (l && !st.txOpen) openList(l.title, l.ids.map(byId).filter(Boolean));
    else if (st.txId && byId(st.txId)) openTx(st.txId, !!l);
  }
  // Ipsy's set_card (ipsy-tools.js): the card on several transactions at once, as one change, a fix
  // each as editTx makes it. Returns the Undo, which puts back each one's fix as it was.
  // What repeats, hidden or shown again (calc.js, setHide): in the family's shared settings. -> the Undo
  function hideRecurring(list, on) {
    if (!list.length) return null;
    const prev = list.map(r => [C.norm(r.merchant), ((settings().rhide || {})[C.norm(r.merchant)]) || null]);
    changeSettings(s => { const at = Date.now(); for (const r of list) s.rhide = C.setHide(s.rhide, r, on, at); });
    return () => changeSettings(s => {
      const o = Object.assign({}, s.rhide), at = Date.now();
      for (const [k, was] of prev) o[k] = Object.assign({}, was || { h: on ? 0 : 1, last: list.find(r => C.norm(r.merchant) === k).last, n: list.find(r => C.norm(r.merchant) === k).merchant }, { at });
      s.rhide = o;
    });
  }
  function setCards(list) {
    const prev = new Map(), ed = settings().edits || {};
    const rows = list.map(c => ({ c, raw: D.tx.find(t => t.id === c.id) })).filter(r => r.raw);
    if (!rows.length) return null;
    for (const { raw } of rows) prev.set(raw.id, ed[raw.id] || null);
    changeSettings(s => { let e = s.edits || {}; const at = Date.now(); for (const { c, raw } of rows) e = C.setEdit(e, raw, { acct: c.acct, l4: c.l4 || null }, at); s.edits = e; });
    const reopen = () => { if (!$('txSheet').hidden && st.txId && prev.has(st.txId)) openTx(st.txId, !!st.list); };
    reopen();
    return () => {
      changeSettings(s => { const o = Object.assign({}, s.edits), at = Date.now(); for (const [id, was] of prev) { delete o[id]; o[id] = Object.assign({}, was || {}, { at }); } s.edits = o; });
      reopen();
    };
  }
  function onEdit(t) {
    const x = byId(st.txId); if (!x) return;
    if (t.id === 'edMerch') {
      const v = String(t.value).replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!v) { t.value = x.merchant; toast('Give it a name.'); return; }
      if (v !== x.merchant) editTx(x.id, { merch: v }, 'Now ' + v + '.');
    } else if (t.id === 'edAmt') {
      const n = Math.round(parseFloat(String(t.value).replace(/[$,\s]/g, '')) * 100) / 100;
      if (!isFinite(n) || n < 0 || n > 1e7) { t.value = x.amt.toFixed(2); toast('That isn’t an amount.'); return; }
      if (Math.abs(n - x.amt) >= 0.005) editTx(x.id, { amt: n }, 'Amount changed to ' + usd2(n) + '.');
      else t.value = n.toFixed(2);
    } else if (t.id === 'edDate') {
      const v = t.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > today() || v < C.keepFrom(today()) + '-01') { t.value = x.date; toast('Pick a day up to today.'); return; }
      if (v !== x.date) editTx(x.id, { date: v }, 'Moved to ' + dayName(v) + '.');
    } else if (t.id === 'edAcct') {
      if (t.value === 'other') { st.acctNew = true; openTx(x.id, !!st.list); const i = $('edAcctNew'); if (i) i.focus(); return; }
      const c = (st.cards || [])[+t.value]; if (!c || t.value === '') return;
      editTx(x.id, { acct: c.name, l4: c.last4 || null }, (x.dir === 'in' ? 'Into ' : 'On ') + c.name + ' now.');
    }
  }
  function newCard() {
    const i = $('edAcctNew'), name = i ? i.value.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    if (!name) { toast('Give the card a name.'); return; }
    const x = byId(st.txId); if (!x) return;
    editTx(x.id, { acct: name, l4: null }, (x.dir === 'in' ? 'Into ' : 'On ') + name + ' now.');
  }
  $('txBody').addEventListener('change', e => { if (e.target.closest('#txEdit')) onEdit(e.target); });
  $('txBody').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'edAmt' || e.target.id === 'edMerch') { e.preventDefault(); e.target.blur(); }
    else if (e.target.id === 'edAcctNew') { e.preventDefault(); newCard(); }
  });
  const FIELD_NAME = { amount: 'Amount', direction: 'In or out', merchant: 'Merchant', account: 'Card', category: 'Category' };
  const fieldVal = (f, v) => f === 'amount' ? usd2(parseFloat(v) || 0) : f === 'direction' ? (v === 'in' ? 'Money in' : 'Money out') : v;
  function checkHtml(x) {
    const c = x.check;
    if (!c) return 'Not yet';
    if (c.s === 'ok') return '✓ <span>Ipsy checked it against the email</span>';
    if (c.s === 'kept') return 'You kept the app’s reading';
    if (c.s === 'flag') return '<span>Ipsy couldn’t confirm it against the email</span>' + (c.note ? ': <span translate="no">' + esc(c.note) + '</span>' : '');
    return '<span>Ipsy corrected it from the email:</span> ' + (c.issues || []).map(i => '<span>' + esc(FIELD_NAME[i.field] || i.field) + '</span> ' + no(fieldVal(i.field, i.was)) + ' → ' + no(fieldVal(i.field, i.now))).join('; ');
  }
  const PARSE = { account: P.account, category: P.category };
  function undoCheck(id) {
    const i = D.tx.findIndex(t => t.id === id); if (i < 0) return;
    const x = D.tx[i]; D.tx[i] = C.undoCheck(x, PARSE);
    D.dirty = [...new Set([...D.dirty, C.ymOf(x.date)])]; persist(); render(); openTx(id, !!st.list); scheduleSync();
    toast('The app’s reading is back.');
  }
  // An email's words for the check: the HTML as text (the plain text drops the merchant and card), up to its footer.
  const emailText = b => { const t = b.html ? P.htmlText(b.html) : P.decode(b.text || ''); const k = t.search(/If you have any questions|This email was sent to|You can update your\s+notification/i); return (k > 0 ? t.slice(0, k) : t).slice(0, 1500); };
  // Once a day, on the reader's phone: this month's transactions not checked yet, 20 to a call (POST check).
  const checkOn = () => ls.get(K.checkOff, '') !== '1';
  const PVm = () => window.AllisonOS && window.AllisonOS.ipsy && window.AllisonOS.ipsy.privacy;   // Ipsy's Gmail, on or off in chats (Settings, AI helper)
  // Claude turned off for Money on this phone (Settings > AI helper, Use Claude in Money; ../home/account.js): no check, no ideas
  const claudeOn = () => !(window.AllisonOS && AllisonOS.claude) || AllisonOS.claude.on('money');
  const CLAUDE_OFF = 'Claude is turned off for Money on this phone (Settings, AI helper).';
  async function dailyCheck(o) { updating('check', true); try { return await dailyCheckNow(o); } finally { updating('check', false); } }
  async function dailyCheckNow({ loud } = {}) {
    if (!claudeOn()) { if (loud) toast(CLAUDE_OFF); return; }
    if (!getToken()) await renewKept();   // kept signed in: a new hour from aOS's server
    if (st.checking || !signedIn() || !st.server || !st.server.reader || !getToken()) { if (loud) toast(!getToken() ? 'Connect Gmail first, so Ipsy can read the emails.' : 'Only the phone that reads Monarch’s emails can check them.'); return; }
    if (!loud && (!checkOn() || D.checkDay === today())) return;
    const todo = C.toCheck(D.tx, today());
    if (!todo.length) { D.checkDay = today(); persist(); if (loud) toast('Nothing new to check this month.'); return; }
    st.checking = true; busyPill('Ipsy is checking');
    let n = 0, fixed = 0, flagged = 0, stop = '', until = '';
    const cache = new Map();
    try {
      for (let k = 0; k < todo.length && !stop; k += 20) {
        // email addresses, phone, card and account numbers stay on the phone (home/redact.js): placeholders go, the real ones come back
        const batch = todo.slice(k, k + 20), items = [], M = (window.AllisonOS && AllisonOS.redact ? AllisonOS.redact.make() : { hide: x => x, show: x => x });
        await pool(batch, 4, async x => {
          const gid = x.id.split(':')[0];
          if (!cache.has(gid)) cache.set(gid, gmail('/messages/' + gid, { format: 'full' }).then(m => ({ subject: header(m, 'subject'), text: emailText(bodies(m.payload)) })).catch(() => null));
          const e = await cache.get(gid);
          if (e && e.text.length >= 20) items.push({ id: x.id, subject: M.hide(e.subject), text: M.hide(e.text), parsed: { amt: x.amt, dir: x.dir, merchant: x.merchant, account: M.hide(x.account), last4: x.last4, cat: x.cat } });
        });
        if (!items.length) continue;
        let r;
        try { r = await api('check', { items }); }
        catch (err) { stop = err.message || 'error'; until = err.until; break; }
        const at = Date.now();
        for (const [id, res] of Object.entries(M.show(r.results || {}))) {
          const i = D.tx.findIndex(t => t.id === id); if (i < 0) continue;
          D.tx[i] = C.applyCheck(D.tx[i], res, at, PARSE);
          n++; if (D.tx[i].check.s === 'fixed') fixed++; else if (D.tx[i].check.s === 'flag') flagged++;
          D.dirty = [...new Set([...D.dirty, C.ymOf(D.tx[i].date)])];
        }
      }
      if (!stop || stop === 'limit') D.checkDay = today();
      D.lastCheck = { at: Date.now(), n, fixed, flagged };
      persist();
      pillDone(n ? 'Checked ' + plural(n, 'transaction') : 'Nothing checked');
      if (stop && stop !== 'limit' && loud) toast(stop === 'no-ai' ? 'Ipsy isn’t set up in aOS yet (its key).' : stop === 'ai-budget' ? AllisonOS.budgetSay(until) : 'Ipsy couldn’t check just now. Try again later.', null, 5000);
      else if (fixed || flagged) toast((fixed ? 'Ipsy corrected ' + plural(fixed, 'transaction') : '') + (fixed && flagged ? '. ' : '') + (flagged ? flagged + ' to look at' : '') + '.', null, 5000);
    } finally {
      st.checking = false; busyPill(null); render(); if (!$('setSheet').hidden) renderSettings();
      if (n) sync();
    }
  }
  // Change a transaction's category: one of those in use, or a new one; always for its merchant (the
  // default) or just this one. Picking Monarch's own puts it back.
  function recatOpen(id) {
    const x = byId(id), box = $('recatBox'); if (!x || !box) return;
    const cats = C.categories(st.T).filter(c => C.catKey(c.name) !== C.catKey(x.cat)).slice(0, 24);
    if (x.how && x.how !== 'merge' && !cats.some(c => C.catKey(c.name) === C.catKey(x.mcat))) cats.unshift({ name: x.mcat, emoji: x.memoji });
    box.innerHTML = '<p class="label">Move to</p><div class="rgroup" style="padding:12px"><div style="display:flex;gap:8px;flex-wrap:wrap">'
      + cats.map(c => '<button class="chip quiet" type="button" data-pick="' + esc(c.name) + '" data-emoji="' + esc(c.emoji || '') + '">' + (c.emoji ? '<span aria-hidden="true">' + esc(c.emoji) + '</span> ' : '') + no(c.name)
        + (x.how && x.how !== 'merge' && C.catKey(c.name) === C.catKey(x.mcat) ? ' <small>(Monarch’s)</small>' : '') + '</button>').join('') + '</div></div>'
      + '<div class="rgroup"><div class="frow"><label for="newCat">New category</label><input class="txt" id="newCat" type="text" maxlength="40" autocomplete="off" enterkeyhint="done"><button class="chip" type="button" id="newCatGo">Use it</button></div></div>'
      + AllisonOS.settings.section('', AllisonOS.settings.toggle({ id: 'recatAll', html: true, title: 'Always for ' + no(x.merchant), sub: 'Its other transactions too, and those to come.', on: true }))
      + (x.how === 'merge' ? '<p class="note">Its category was merged into another: Settings, Categories.</p>' : '');
    box.hidden = false;
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  const recatOf = s => { const rc = s.recat = s.recat || {}; rc.t = rc.t || {}; rc.m = rc.m || {}; rc.g = rc.g || {}; return rc; };
  function setCat(id, name, emoji) {
    const x = D.tx.find(t => t.id === id), b = $('recatAll'); if (!x) return;
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!name) { toast('Give the new category a name.'); return; }
    const all = !b || b.getAttribute('aria-checked') === 'true', mk = C.catKey(x.merchant), monarchs = C.catKey(name) === C.catKey(x.cat);
    const was = JSON.parse(JSON.stringify({ m: (settings().recat || {}).m && settings().recat.m[mk], t: (settings().recat || {}).t && settings().recat.t[id] }));
    const gone = at => ({ c: '', e: '', at });
    changeSettings(s => {
      const rc = recatOf(s), at = Date.now();
      if (all) { rc.m[mk] = monarchs ? gone(at) : { c: name, e: emoji, at }; if (rc.t[id]) rc.t[id] = gone(at); }
      else rc.t[id] = monarchs && !(rc.m[mk] && rc.m[mk].c) ? gone(at) : { c: name, e: emoji, at };
    });
    openTx(id, !!st.list);
    const undo = () => { changeSettings(s => { const rc = recatOf(s), at = Date.now(); rc.m[mk] = was.m ? Object.assign({}, was.m, { at }) : gone(at); rc.t[id] = was.t ? Object.assign({}, was.t, { at }) : gone(at); }); if (!$('txSheet').hidden && st.txId === id) openTx(id, !!st.list); };
    toast(monarchs ? 'Back to Monarch’s category.' : all ? 'Every ' + x.merchant + ' is ' + name + ' now.' : 'Moved to ' + name + '.', undo);
  }
  // An idea of Ipsy's taken (a rule, as if made by hand) or said no to; either way it's never suggested again.
  function takeIdea(id, ok) {
    const it = ((settings().ideas || {}).list || []).find(i => i.id === id); if (!it) return;
    const emoji = (C.categories(st.T).find(c => C.catKey(c.name) === C.catKey(it.to)) || {}).emoji || '';
    changeSettings(s => {
      const at = Date.now();
      if (ok) { const rc = recatOf(s); if (it.kind === 'merge') rc.g[C.catKey(it.from)] = { c: it.to, e: emoji, f: it.from, at }; else rc.m[C.catKey(it.merchant)] = { c: it.to, e: emoji, at }; }
      s.ideas = Object.assign({}, s.ideas, { at, list: (s.ideas.list || []).filter(i => i.id !== id), no: [...(s.ideas.no || []), id].slice(-200) });
    });
    toast(ok ? (it.kind === 'merge' ? it.from + ' is in ' + it.to + ' now.' : 'Every ' + it.merchant + ' is ' + it.to + ' now.') : 'Ipsy won’t suggest that again.');
  }
  // Ipsy's ideas (functions/money/api, POST ideas): when asked, and once a month on its own.
  async function askIdeas({ loud } = {}) {
    if (st.ideasBusy) return;
    if (!claudeOn()) { if (loud) toast(CLAUDE_OFF); return; }
    if (!signedIn() || !st.server || !st.server.can) { if (loud) toast('Sign in, and have Money shared with you, to ask Ipsy.'); return; }
    const input = C.ideasInput(view(), settings(), today());
    if (!input.categories.length) { if (loud) toast('Nothing spent in the last year to look at.'); return; }
    st.ideasBusy = true; if (loud) busyPill('Ipsy is looking');
    try {
      const r = await api('ideas', input, loud), n = (r.ideas || []).length;
      changeSettings(s => { s.ideas = { at: Date.now(), ym: curYm(), list: r.ideas || [], no: (s.ideas && s.ideas.no) || [] }; });
      if (loud) { pillDone(n ? plural(n, 'idea') : 'No ideas'); toast(n ? 'Ipsy’s ideas are on This month.' : 'No ideas this time: your categories look clear.', null, 5000); }
    } catch (err) {
      if (loud) { busyPill(null); toast(err.message === 'no-ai' ? 'Ipsy isn’t set up in aOS yet (its key).' : err.message === 'ai-budget' ? AllisonOS.budgetSay(err.until) : err.message === 'limit' ? 'That’s all Ipsy’s ideas for today. Try again tomorrow.' : 'Ipsy couldn’t look just now. Try again later.', null, 5000); }
    } finally {
      st.ideasBusy = false; render(); if (!$('setSheet').hidden) renderSettings();
    }
  }
  function monthlyIdeas() {
    const i = settings().ideas;
    if (st.ideasTried || !signedIn() || !st.server || !st.server.can || (i && i.ym === curYm()) || D.tx.length < 20) return;
    st.ideasTried = true; askIdeas();
  }
  function openList(title, list) {
    prep();
    st.list = { title, ids: list.map(x => x.id) }; st.txOpen = false;
    const total = list.reduce((a, x) => a + C.spend(x), 0);
    $('txLbl').innerHTML = no(title);
    $('txBody').innerHTML = '<p class="bigamt">' + esc(usd2(total)) + '</p><p class="sub">' + esc(plural(list.length, 'transaction')) + '</p>'
      + (list.length ? '<div class="rgroup">' + txList(list) + '</div>' : '');
    if ($('txSheet').hidden) openSheet('txSheet');
  }
  // Hidden transactions (This month's and Transactions' lines, Settings > Your data): every one the family hid and
  // every repeat left out by itself, newest first, each with Put back. Left out of everything else, for everyone who sees Money.
  function openHidden() {
    prep(); view();
    const list = hiddenView(), repeatOf = x => { const y = byId(x.copyOf); return y ? ' · Repeat of ' + esc(short(y.date)) : ''; };
    st.list = { title: 'Hidden transactions', hidden: true, ids: [] }; st.txOpen = false;
    $('txLbl').textContent = 'Hidden transactions';
    $('txBody').innerHTML = list.length ? '<p class="sub">' + esc(plural(list.length, 'transaction')) + ', left out of every total, list and search, for everyone who sees Money.' + (list.some(x => x.copyOf) ? ' A repeat is a charge Monarch emailed again a few days later. If it was two real charges, put it back.' : '') + '</p><div class="rgroup">'
      + list.map(x => { const a = st.acct(x).name; return '<div class="row"><span class="em" aria-hidden="true">' + esc(x.emoji || '•') + '</span><span class="rt"><b>' + no(x.merchant) + '</b><small>' + esc(short(x.date)) + ' · ' + (x.dir === 'in' ? '+' : '') + esc(usd2(x.amt)) + (a ? ' · ' + no(a) : '') + (x.copyOf ? repeatOf(x) : '') + '</small></span>'
        + '<button class="chip quiet" type="button" data-unhidetx="' + esc(x.id) + '" aria-label="' + esc('Put back ' + x.merchant + ', ' + usd2(x.amt) + ', ' + short(x.date)) + '">Put back</button></div>'; }).join('') + '</div>'
      : '<div class="empty"><strong>Nothing hidden</strong>Hide a transaction from its page, such as one deleted in Monarch. Charges Monarch emails twice are left out by themselves.</div>';
    if ($('txSheet').hidden) openSheet('txSheet');
  }
  // Credit cards' Not counted: what a month's Credit cards leaves out (calc.js, uncounted). A charge with no card known
  // gets a card picker with only the family's credit cards that count (calc.js, creditList), so once it's put on one it
  // counts on Credit cards, with its cash back (a fix each, as the sheet's Card makes it: setCards, with Undo). After
  // one, the same card for the merchant's other charges with no card is a tap. Charges from a bank account are listed
  // to open (their Card field fixes one that was a card after all).
  function openUncounted(ym) {
    prep();
    const s = settings(), all = base(), u = C.uncounted(all, ym, s), cards = st.credit = C.creditList(all, s), left = [...u.unknown, ...u.bank];
    st.list = { title: 'Not counted', uncounted: ym, ids: u.bank.map(x => x.id) }; st.txOpen = false; st.txId = null;
    const total = left.reduce((a, x) => a + x.amt, 0), label = c => c.name + (c.last4 ? ' ···' + c.last4 : '');
    const same = st.same && u.unknown.filter(x => C.norm(x.merchant) === st.same.m);
    const pick = x => '<div class="row"><span class="em" aria-hidden="true">' + esc(x.emoji || '•') + '</span><span class="rt"><b>' + no(x.merchant) + '</b><small>' + esc(short(x.date) + ' · ' + usd2(x.amt)) + (x.cat ? ' · ' + no(x.cat) : '') + '</small></span>'
      + (cards.length ? '<select class="pick" data-picktx="' + esc(x.id) + '" translate="no" aria-label="' + esc('Card for ' + x.merchant + ', ' + usd2(x.amt) + ', ' + short(x.date)) + '"><option value="" selected>Pick a card</option>'
        + cards.map((c, i) => '<option value="' + i + '">' + esc(label(c)) + '</option>').join('') + '</select>' : '') + '</div>';
    $('txLbl').textContent = 'Not counted';
    $('txBody').innerHTML = '<p class="bigamt">' + esc(usd2(total)) + '</p><p class="sub">' + esc(plural(left.length, 'charge') + ' in ' + monthName(ym) + ', not on a credit card') + '</p>'
      + (u.unknown.length ? '<p class="sechead"><span>No card known</span></p>'
        + (same && same.length ? '<p class="note">' + esc(plural(same.length, 'more ' + st.same.name + ' charge') + ' here ' + (same.length === 1 ? 'has' : 'have') + ' no card.') + ' <button class="chip" type="button" data-samecard style="margin-top:6px">' + esc('Put ' + (same.length === 1 ? 'it' : 'them') + ' on ' + st.same.card.name + ' too') + '</button></p>' : '')
        + '<div class="rgroup">' + u.unknown.map(pick).join('') + '</div>'
        + '<p class="note">' + (cards.length ? 'Put each on the card it went on: it counts on Credit cards, with its cash back.' : 'Money doesn’t know any of your credit cards yet: once Monarch emails a charge on one, it’s here to pick.') + '</p>' : '')
      + (u.bank.length ? '<p class="sechead"><span>From a bank account</span></p><div class="rgroup">' + txList(u.bank) + '</div>'
        + '<p class="note">Spending from a bank account, such as the mortgage, isn’t on a credit card. One that was: tap it, then pick its Card.</p>' : '')
      + (left.length ? '' : '<div class="empty"><strong>Everything counts</strong>Every charge in ' + esc(monthName(ym)) + ' is on a credit card.</div>');
    if ($('txSheet').hidden) openSheet('txSheet');
  }
  // A charge (or the merchant's others) put on a card from Not counted: the Undo puts each back as it was. The merchant's
  // other charges with no card can follow it by themselves, as a guess (calc.js, pickCards: where its charges usually go):
  // the toast says so.
  function pickCard(rows, card, what) {
    const ym = st.list.uncounted, m = C.norm(rows[0].merchant), ids = new Set(rows.map(x => x.id));
    const others = () => C.uncounted(base(), ym, settings()).unknown.filter(x => C.norm(x.merchant) === m && !ids.has(x.id)).map(x => x.id);
    const before = others();
    const undo = setCards(rows.map(x => ({ id: x.id, acct: card.name, l4: card.last4 || null })));
    if (!undo) return;
    const after = new Set(others()), went = before.filter(id => !after.has(id)).length;
    redrawSheet();
    toast(what + (went ? ' ' + (went === 1 ? 'Its other charge here goes' : 'Its other ' + went + ' charges here go') + ' there too, as a guess.' : ''), () => { undo(); st.same = null; redrawSheet(); });
  }
  $('txBody').addEventListener('change', e => {
    const t = e.target.closest('select.pick[data-picktx]'); if (!t || !st.list || !st.list.uncounted) return;
    const card = (st.credit || [])[+t.value], x = byId(t.dataset.picktx);
    if (!card || t.value === '' || !x) return;
    st.same = { m: C.norm(x.merchant), name: x.merchant, card };
    pickCard([x], card, x.merchant + ', ' + usd2(x.amt) + ', on ' + card.name + ' now.');
  });
  $('txBody').addEventListener('click', e => {
    if (e.target.closest('[data-samecard]') && st.same && st.list && st.list.uncounted) {
      const { m, name, card } = st.same, rows = C.uncounted(base(), st.list.uncounted, settings()).unknown.filter(x => C.norm(x.merchant) === m);
      st.same = null;
      if (rows.length) pickCard(rows, card, plural(rows.length, 'more ' + name + ' charge') + ' on ' + card.name + ' now.');
      return;
    }
    const u = e.target.closest('[data-undocheck]'); if (u) { undoCheck(u.dataset.undocheck); return; }
    const rf = e.target.closest('[data-unfound]');
    if (rf) { const x = D.tx.find(t => t.id === rf.dataset.unfound); if (!x) return; removeFound(x.id); closeSheet('txSheet'); toast('Removed ' + x.merchant + '.', () => addFound(x)); return; }
    if (e.target.closest('[data-back]') && st.list) { st.txOpen = false; redrawSheet(); return; }
    const hx = e.target.closest('[data-hidetx]');
    if (hx) {
      const x = byId(hx.dataset.hidetx); if (!x) return;
      const undo = hideTx([x.id], true);
      if (st.list) { st.txOpen = false; redrawSheet(); } else closeSheet('txSheet');
      toast('Hid ' + x.merchant + ', ' + usd2(x.amt) + '.', undo);
      return;
    }
    const ux = e.target.closest('[data-unhidetx]');
    if (ux) {
      const x = hiddenView().find(t => t.id === ux.dataset.unhidetx); if (!x) return;
      const undo = hideTx([x.id], false);
      redrawSheet();
      toast(x.merchant + ', ' + usd2(x.amt) + ', is back.', undo);
      return;
    }
    const rb = e.target.closest('[data-recat]'); if (rb) { recatOpen(rb.dataset.recat); return; }
    if (e.target.closest('#edAcctGo')) { newCard(); return; }
    if (e.target.closest('[data-unedit]')) { editTx(st.txId, { merch: null, amt: null, date: null, acct: null, l4: null }, 'Back to what Monarch said.'); return; }
    const pk = e.target.closest('[data-pick]'); if (pk) { setCat(st.txId, pk.dataset.pick, pk.dataset.emoji || ''); return; }
    if (e.target.closest('#newCatGo')) { setCat(st.txId, $('newCat').value, ''); return; }
    if (e.target.closest('#recatAll')) { AllisonOS.settings.flip($('recatAll')); return; }
    const t = e.target.closest('[data-tx]'); if (t) openTx(t.dataset.tx, !!st.list);
  });

  // ---------------------------------------------------------------------
  // Gmail: sign-in (as Orders and Mail do it) and reading Monarch's emails
  // ---------------------------------------------------------------------
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
  class AuthError extends Error {}
  function ownToken() { try { const o = JSON.parse(ls.get(K.token, 'null')); if (o && o.exp > Date.now()) return o; } catch {} return null; }
  // Opened from aOS, Mail's sign-in is in the same storage: its permission covers reading, so Money
  // uses it first (same Google account, fresh, not refused by Gmail this session) and never goes
  // back through Google while Mail is signed in; its own sign-in is for Money on its own. Mail's
  // token is Mail's to keep or drop: Money only reads it (one Gmail refused is skipped, st.mailBad).
  function mailToken() {
    try {
      const o = JSON.parse(ls.get('mail.token', 'null')), mine = ls.get(K.hint, '').toLowerCase(), theirs = ls.get('mail.hint', '').toLowerCase();
      if (o && o.t && o.t !== st.mailBad && o.exp > Date.now() && /gmail\.(modify|readonly)|mail\.google\.com/.test(o.scope || '') && (!mine || !theirs || mine === theirs)) return Object.assign({}, o, { mail: true });
    } catch {}
    return null;
  }
  const getToken = () => mailToken() || ownToken();
  const mayRenew = () => !!ls.get(K.token + '.ever', '') && Date.now() - +ls.get(K.lastAuth, 0) > 60e3 && Date.now() - +ls.get(K.silentFail, 0) > 12 * H;
  const hasGmail = () => !!getToken() || !!ls.get(K.token + '.ever', '');
  // This phone may read Monarch's emails: nobody reads them yet, or its person is the reader (or it's signed out).
  const mayRead = () => !signedIn() || !st.server || st.server.open || st.server.reader;
  function toGoogle(u, silent) {
    let inAOS = false; try { inAOS = window.top !== window && !!window.top.aosHome; } catch {}
    if (!inAOS) { location.replace(u); return; }
    const box = window.frameElement && window.frameElement.parentElement;
    if (silent && box && box.hidden) return;
    try { localStorage.setItem('aos.away', 'money|' + Date.now()); } catch {}
    window.top.location.replace(u);
  }
  // Gmail kept signed in through aOS's server (home/account.js AllisonOS.gmail): set up there, a tap signs in with a
  // code and the hour-long keys come from the server, so this app isn't asked again for 30 days. Not set up: the
  // sign-in below, as before.
  const keepG = () => { const G = window.AllisonOS && window.AllisonOS.gmail; return G && G.on() ? G : null; };
  const renewKept = async () => { const G = keepG(); return !!G && await G.renewInto({ kind: 'read', store: K.token, me: K.hint }); };
  const keptUntil = () => { const t = +ls.get(K.token + '.until', 0); return keepG() && t > Date.now() ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
  function signIn(opts = {}) {
    // kept signed in: no quiet hour-long sign-in on the phone (it would get round the 30 days); a tap signs in with a
    // code, through aOS's server
    if (opts.silent && keepG()) return;
    if (!opts.silent && !opts.legacy && keepG()) {
      ls.set(K.lastAuth, String(Date.now()));
      const hint = opts.choose ? '' : ls.get(K.hint, '') || ls.get('mail.hint', '');
      keepG().start({ kind: 'read', hint }).then(u => (u ? toGoogle(u, false) : signIn(Object.assign({}, opts, { legacy: true }))));
      return;
    }
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    ls.set(K.state, nonce); ls.set(K.lastAuth, String(Date.now()));
    const hint = ls.get(K.hint, '') || ls.get('mail.hint', '');
    const u = new URL(AUTH);
    u.search = new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, include_granted_scopes: 'true', state: nonce,
      ...(hint && !opts.choose ? { login_hint: hint } : {}), ...(opts.choose ? { prompt: 'select_account' } : {}), ...(opts.silent ? { prompt: 'none' } : {}),
    });
    if (opts.silent) ls.set(K.silent, '1'); else ls.del(K.silent);
    toGoogle(u.toString(), !!opts.silent);
  }
  function signOutGmail() {
    const tok = ownToken(), G = keepG();
    if (G) G.disconnect(ls.get(K.hint, ''));   // kept signed in: revoked at Google and forgotten on aOS's server too
    ls.del(K.token + '.until');
    if (tok) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, body: new URLSearchParams({ token: tok.t }) }).catch(() => {});
    [K.token, K.token + '.ever', K.state, K.silent, K.silentFail, K.lastAuth].forEach(ls.del);
    renderSettings(); render();
    toast('Gmail disconnected. What Money read stays.');
  }
  function consumeRedirect() {
    const kept = /^#gmail=(kept|error)/.exec(location.hash);   // back from the sign-in through aOS's server
    if (kept) { history.replaceState(null, '', redirectUri() + location.search); ls.del(K.silentFail); return kept[1] === 'kept' ? { ok: true, kept: true } : { error: 'access_denied' }; }
    const raw = location.hash.slice(1);
    if (!raw || !/(^|&)(access_token|error)=/.test(raw)) return null;
    const p = new URLSearchParams(raw);
    history.replaceState(null, '', redirectUri() + location.search);
    const want = ls.get(K.state, ''), silent = ls.get(K.silent, '') === '1';
    ls.del(K.state); ls.del(K.silent);
    if (p.get('error')) { if (silent) ls.set(K.silentFail, String(Date.now())); return { error: p.get('error'), silent }; }
    if (!want || p.get('state') !== want) return { error: 'state_mismatch' };
    const life = parseInt(p.get('expires_in') || '3600', 10);
    ls.set(K.token, JSON.stringify({ t: p.get('access_token'), exp: Date.now() + life * 1000 - 60e3, scope: p.get('scope') || '' }));
    ls.set(K.token + '.ever', '1'); ls.del(K.silentFail);
    return { ok: true };
  }
  // ---------------------------------------------------------------------
  // Monarch's own connector, read-only (server/monarch.js): a test for now. aOS's server signs the
  // reader in to Monarch and keeps the sign-in; the test reads the last 14 days from Monarch and puts
  // them beside what Money read from the emails.
  // ---------------------------------------------------------------------
  const MONARCH_BACK = () => location.origin + '/money/';
  async function monarchIn() {
    try {
      const r = await api('monarch/start', { redirect: MONARCH_BACK() }, true);
      ls.set(K.mState, r.state);
      if (!r.paste) { ls.del(K.mPaste); toGoogle(r.url); return; }
      // Monarch sends apps like aOS back only to a computer's own address: the reader brings it back by hand
      // (server/monarch.js, LOOPBACK). Monarch opens in Safari, so its address bar is there to copy from.
      ls.set(K.mPaste, JSON.stringify({ state: r.state, at: Date.now() }));
      renderSettings();
      const ok = await AllisonOS.settings.ask({ title: 'Copy the address Monarch opens', yes: 'Open Monarch',
        text: 'After you say yes in Monarch, it opens a page that won’t load (127.0.0.1). That’s expected: copy that page’s whole address, come back to Money, and paste it under Connected accounts.' });
      if (!ok) return;
      if (!window.open(r.url, '_blank')) toGoogle(r.url);
    } catch (err) { toast(monarchSay(err), null, 8000); }
  }
  const monarchPasting = () => { try { const p = JSON.parse(ls.get(K.mPaste, 'null')); return p && Date.now() - p.at < 30 * 60e3 ? p : null; } catch { return null; } };
  // The address Monarch opened, pasted: its code and state go to aOS's server, which holds the verifier.
  function monarchPasted() {
    const i = $('monarchPaste'), raw = String(i ? i.value : '').trim();
    // Its code and state, wherever they are: after ? or # (a fragment), or the whole address encoded once (%3D)
    let t = raw; try { if (/(?:code|state|error)%3D/i.test(t)) t = decodeURIComponent(t); } catch {}
    const get = k => { const m = new RegExp('(?:^|[?&#\\s])' + k + '=([^&#\\s]+)').exec(t); if (!m) return ''; try { return decodeURIComponent(m[1]); } catch { return m[1]; } };
    const code = get('code'), state = get('state'), error = get('error');
    if (error) { ls.del(K.mPaste); toast(error === 'access_denied' ? 'Monarch access was declined.' : 'Monarch sign-in didn’t work (' + error + ').', null, 6000); renderSettings(); return; }
    if (!code || !state) {
      const host = ((/^(?:[a-z]+:\/\/)?([^/?#\s]+)/i.exec(t) || [])[1] || '').replace(/^(?![\w-]+(?:\.[\w-]+)+(?::\d+)?$).*$/, '');   // a site's name, or nothing
      toast((t ? 'That address has no code= and state= in it' + (host ? ' (it’s ' + host + ')' : '') : 'Paste the address first')
        + '. On the page that won’t load (127.0.0.1), touch and hold Safari’s address bar, tap Copy, and paste it here.', null, 9000);
      return;
    }
    ls.del(K.mPaste);
    ls.set(K.mCode, JSON.stringify({ code, state, error: '' }));
    monarchFinish();
  }
  // Back from Monarch: the code is kept at once (welcome.js sends the page back into aOS as soon as it loads).
  function consumeMonarch() {
    const p = new URLSearchParams(location.search);
    if (!p.get('state') || (!p.get('code') && !p.get('error')) || p.get('state') !== ls.get(K.mState, '')) return;
    ls.del(K.mState);
    ls.set(K.mCode, JSON.stringify({ code: p.get('code') || '', state: p.get('state'), error: p.get('error') || '' }));
    history.replaceState(null, '', location.pathname + location.hash);
  }
  async function monarchFinish() {
    let b; try { b = JSON.parse(ls.get(K.mCode, 'null')); } catch {}
    ls.del(K.mCode);
    if (!b) return;
    if (b.error) { toast(b.error === 'access_denied' ? 'Monarch access was declined.' : 'Monarch sign-in didn’t work (' + b.error + ').', null, 6000); return; }
    try { await api('monarch/finish', { code: b.code, state: b.state }, true); st.monarch = null; toast('Monarch connected, read-only. Testing it…'); monarchTest(); }
    catch (err) { toast(monarchSay(err), null, 8000); }
  }
  function monarchSay(err) {
    const m = err && err.message, d = err && err.detail ? ' (' + err.detail + ')' : '';
    return m === 'monarch-signin' ? 'Monarch needs you to connect again: Settings, Connect Monarch.'
      : m === 'monarch-limit' ? 'Monarch says that’s enough for now. Try again later.'
      : m === 'monarch-no-registration' ? 'Monarch doesn’t let new apps register themselves, so aOS can’t connect yet' + d + '.'
      : /^monarch-/.test(m || '') ? 'Monarch didn’t answer as expected: ' + m + d + '.' : 'Couldn’t reach Monarch just now (' + (m || 'error') + ').';
  }
  async function monarchStatus() {
    try { st.monarch = await api('monarch/status'); } catch { st.monarch = { error: true }; }
    if (!$('setSheet').hidden) renderSettings();
  }
  // The test: Monarch's last 14 days beside Money's. Matched by Monarch's own id (in each alert's link),
  // else by the same amount, in or out, within 3 days; then what differs.
  async function monarchTest() {
    const to = today(), from = new Date(Date.parse(to + 'T12:00:00Z') - 13 * 864e5).toISOString().slice(0, 10);
    busyPill('Reading Monarch');
    try {
      const r = await api('monarch/test', { from, to }, true);
      const mine = base().filter(x => x.date >= from && x.date <= to), used = new Set();
      let byId = 0, byCharge = 0, differ = 0, pending = 0;
      const diffs = [];
      for (const m of r.items) {
        if (m.pending) pending++;
        let x = m.id && mine.find(y => y.mid && y.mid === m.id && !used.has(y.id));
        if (x) byId++;
        else if ((x = mine.find(y => !used.has(y.id) && y.dir === m.dir && Math.abs(y.amt - m.amt) < 0.005 && Math.abs(Date.parse(y.date) - Date.parse(m.date)) <= 3 * 864e5))) byCharge++;
        if (!x) continue;
        used.add(x.id);
        const d = [];
        if (Math.abs(x.amt - m.amt) >= 0.005) d.push('amount');
        if (x.date !== m.date) d.push('date');
        if (m.merchant && C.norm(m.merchant) !== C.norm(x.merchant)) d.push('merchant');
        if (m.account && x.account && C.cardKey(m.account) !== C.cardKey(x.account)) d.push('card');
        if (!x.account && m.account) d.push('card (Money had none)');
        if (d.length) { differ++; if (diffs.length < 3) diffs.push(x.merchant + ': ' + d.join(', ')); }
      }
      const res = { at: Date.now(), tool: r.tool, tools: r.tools.length, server: (r.server && r.server.name) || '', count: r.count, shape: r.shape, mine: mine.length, byId, byCharge, differ, diffs,
        onlyMonarch: r.items.length - byId - byCharge, onlyMoney: mine.length - used.size, pending };
      ls.set(K.mTest, JSON.stringify(res));
      pillDone(r.tool ? 'Read ' + plural(r.count, 'transaction') : 'No transactions tool');
    } catch (err) { busyPill(null); toast(monarchSay(err), null, 8000); }
    finally { st.monarch = null; monarchStatus(); }
  }
  // Monarch's own connector is put away for now (Nov 2026): Monarch's sign-in said "could not authorize"
  // for aOS on the owner's phone (it seems to finish only for the AI apps it lists), so Money stays
  // with the emails. Its dropdown shows only with localStorage money.monarch.on = '1', or while a sign-in
  // is being finished; the code and the routes stay, for when Monarch lets apps like aOS in.
  const monarchOn = () => ls.get('money.monarch.on', '') === '1' || !!monarchPasting();
  // Monarch's own dropdown in Settings: how it stands, the test and what it found, Disconnect.
  function monarchRows(S) {
    const m = st.monarch;
    if (!m) { monarchStatus(); return [S.info({ title: 'Checking…' })]; }
    if (m.error) return [S.info({ title: 'Couldn’t check just now.' })];
    if (!m.connected && monarchPasting()) return [
      S.info({ title: 'Finish connecting', sub: 'Paste the whole address of the page Monarch opened.' }),
      S.raw('<div class="frow"><input class="txt" id="monarchPaste" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="http://127.0.0.1:53280/callback?code=…" aria-label="The address Monarch opened"><button class="chip" type="button" id="monarchPasteGo">Use it</button></div>', { id: 'monarchPasteRow' }),
      S.action({ id: 'monarchIn', icon: 'link', title: 'Start again', sub: 'Opens Monarch’s sign-in again.' }),
    ];
    if (!m.connected) return [S.action({ id: 'monarchIn', icon: 'link', title: 'Connect Monarch', sub: 'Money reads your transactions straight from Monarch, read-only.' })];
    let t = null; try { t = JSON.parse(ls.get(K.mTest, 'null')); } catch {}
    const matched = t ? t.byId + t.byCharge : 0;
    return [
      S.info({ id: 'monarchWho', title: 'Read-only', sub: 'Connected ' + ago(m.at) + '.' }),
      S.action({ id: 'monarchTest', icon: 'refresh', title: 'Test reading Monarch', sub: !t ? 'Reads the last 14 days and puts them beside Money’s.'
        : t.tool ? 'Read ' + plural(t.count, 'transaction') + ', ' + matched + ' of Money’s ' + t.mine + ' matched, ' + ago(t.at) + '.' : 'Monarch has no transactions tool (' + t.tools + ' tools).' }),
      t && t.tool ? S.info({ title: t.onlyMonarch + ' only in Monarch, ' + t.onlyMoney + ' only in Money',
        sub: t.byId + ' matched by Monarch’s own id and ' + t.byCharge + ' by amount and day; ' + t.differ + ' differ' + (t.diffs.length ? ' (' + t.diffs.join('; ') + ')' : '') + ', and ' + t.pending + ' pending in Monarch.' }) : '',
      t && t.shape && t.shape.length ? S.info({ title: 'What Monarch gives', sub: t.shape.join(', ') + '.' }) : '',
      S.danger({ id: 'monarchOut', icon: 'out', title: 'Disconnect Monarch' }),
    ];
  }
  async function gmail(path, params, tries = 0, renewed = false) {
    let tok = getToken();
    if (!tok && await renewKept()) tok = getToken();   // kept signed in: a new hour from aOS's server (Ipsy's checks and tools too)
    if (!tok) throw new AuthError('signed out');
    const url = new URL(GMAIL + path);
    for (const [k, v] of Object.entries(params || {})) if (v != null) url.searchParams.set(k, v);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    let res, text;
    try { res = await fetch(url, { headers: { Authorization: 'Bearer ' + tok.t }, signal: ctl.signal }); text = await res.text(); }
    catch { clearTimeout(timer); if (tries < 2) { await sleep(600 * 2 ** tries); return gmail(path, params, tries + 1); } throw new Error('No connection to Gmail'); }
    clearTimeout(timer);
    if (res.status === 401) {
      // Mail's token refused: left to Mail, not used again this session; Money's own, if any, has its turn
      if (tok.mail) { st.mailBad = tok.t; if (ownToken()) return gmail(path, params, tries); }
      else ls.del(K.token);
      if (!renewed && keepG() && await renewKept()) return gmail(path, params, tries, true);   // the hour ran out mid-way: once more with a new one
      throw new AuthError('expired');
    }
    if (res.status === 429 || (res.status === 403 && /rate ?limit|quota/i.test(text))) { if (tries < 2) { await sleep(2500 + Math.random() * 1500); return gmail(path, params, tries + 1); } throw new Error('Gmail asked to slow down. Try again in a minute.'); }
    if (res.status >= 500 && tries < 2) { await sleep(800 * 2 ** tries); return gmail(path, params, tries + 1); }
    if (!res.ok) { let m = text.slice(0, 160); try { m = JSON.parse(text).error.message; } catch {} throw new Error(m || 'Gmail returned ' + res.status); }
    return text ? JSON.parse(text) : null;
  }
  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
  }
  function decodePart(data, charset) {
    const bin = atob(String(data).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
  }
  function bodies(payload) {
    let html = '', text = '';
    const walk = p => {
      if (!p) return;
      const type = String(p.mimeType || '').toLowerCase();
      const cs = (/charset="?([\w-]+)/i.exec(((p.headers || []).find(h => /^content-type$/i.test(h.name)) || {}).value || '') || [])[1];
      if (p.body && p.body.data && !p.filename) {
        if (type === 'text/html' && !html) html = decodePart(p.body.data, cs);
        else if (type === 'text/plain' && !text) text = decodePart(p.body.data, cs);
      }
      (p.parts || []).forEach(walk);
    };
    walk(payload);
    return { html, text };
  }
  const header = (m, name) => (((m.payload && m.payload.headers) || []).find(h => h.name.toLowerCase() === name) || {}).value || '';

  // A Bank of America alert read: kept (once), and its day the first if none came before it.
  function addBank(c) {
    if (D.bank.some(x => x.id === c.id)) return;
    D.bank.push(c);
    if (!D.bankFrom || c.date < D.bankFrom) D.bankFrom = c.date;
  }
  // The reader's phone: each charge matched with Bank of America's alert for it again (calc.js, matchBank),
  // what changed kept on the transaction (bk); the months that changed, to send. Alerts older than
  // BANK_DAYS go; a charge near the oldest one left keeps the match it had (its alert may be gone).
  function matchBank() {
    const from = new Date(Date.now() - BANK_DAYS * 864e5).toISOString().slice(0, 10);
    D.bank = D.bank.filter(c => c.date >= from).sort((a, b) => a.at - b.at).slice(-1500);
    const changed = new Set(); if (!D.bank.length) return changed;
    const oldest = D.bank.reduce((a, c) => c.date < a ? c.date : a, D.bank[0].date);
    const after = oldest <= D.bankFrom ? '' : new Date(Date.parse(oldest + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
    const l4 = new Set(D.bank.map(c => c.last4).filter(Boolean));
    const theirs = C.cardList(D.tx).filter(c => (c.last4 && l4.has(c.last4)) || C.isBofa(c.name)).map(c => c.name);
    const m = C.matchBank(D.tx, D.bank, theirs);
    D.tx = D.tx.map(x => {
      if (!m.has(x.id) || x.date < after) return x;
      const bk = m.get(x.id);
      if (JSON.stringify(bk || null) === JSON.stringify(x.bk || null)) return x;
      changed.add(C.ymOf(x.date));
      const y = Object.assign({}, x); if (bk) y.bk = bk; else delete y.bk;
      return y;
    });
    return changed;
  }

  // Read what's new from Monarch (the first time, the last five years), fold it in, and send it on.
  async function scan({ loud, again } = {}) {
    await ready;
    if (st.reading || !mayRead()) return;
    if (!getToken()) await renewKept();   // kept signed in: an hour-long key from aOS's server, no sign-in
    if (!getToken()) {
      if (mayRenew()) { signIn({ silent: true }); return; }
      if (loud) signIn();
      return;
    }
    st.reading = true; render();
    updating('gmail', true); ls.set(K.cut, '1');
    let signedOut = false;
    busyPill('Reading Gmail');
    if (again) { D.seen = []; D.lastScan = 0; }
    const started = Date.now();
    const since = D.lastScan ? 'after:' + Math.floor(D.lastScan / 1000 - 3 * 86400) : FIRST_SCAN;
    let added = 0, alerts = 0;
    try {
      if (!ls.get(K.hint, '')) gmail('/profile').then(p => { if (p && p.emailAddress) ls.set(K.hint, p.emailAddress); }).catch(() => {});
      const ids = [];
      let pageToken;
      do {
        const r = await gmail('/messages', { q: since + ' ' + P.QUERY, maxResults: 100, pageToken });
        (r.messages || []).forEach(m => ids.push(m.id));
        pageToken = r.nextPageToken;
      } while (pageToken && ids.length < 15000);
      // Each email on its own: one that can't be fetched (gone, the connection dropped, the page
      // went away) stops nothing, and isn't marked read, so the next read tries it again. What was
      // read is folded in every 40 emails, so a long first read keeps what it got this far.
      const seen = new Set(D.seen), todo = ids.filter(id => !seen.has(id));
      let items = [], failed = 0;
      const fold = () => {
        const before = new Map(D.tx.map(x => [x.id, x]));
        const res = C.merge(D.tx, items);
        added += res.added; items = [];
        // the months to send: those with a transaction that wasn't there, or one that went
        const months = new Set(), after = new Set(res.list.map(x => x.id));
        for (const x of res.list) if (!before.has(x.id)) months.add(C.ymOf(x.date));
        for (const [id, x] of before) if (!after.has(id)) months.add(C.ymOf(x.date));
        D.tx = res.list;
        for (const ym of matchBank()) months.add(ym);
        D.dirty = [...new Set([...D.dirty, ...months])];
        D.alerts = D.alerts.sort((a, b) => a.at - b.at).slice(-50);
        D.seen = [...seen].slice(-6000);
        persist();
      };
      try {
        await pool(todo, 4, async (id, k) => {
          let m;
          try { m = await gmail('/messages/' + id, { format: 'full' }); }
          catch (err) { if (err instanceof AuthError) throw err; failed++; return; }
          seen.add(id);
          let r = null;
          try { const b = bodies(m.payload); r = P.parse({ id, at: +m.internalDate || Date.now(), subject: header(m, 'subject'), from: header(m, 'from'), html: b.html, text: b.text }); } catch {}   // one Money can't make sense of: passed over
          if (r && r.kind === 'tx') items.push(...r.items);
          else if (r && r.kind === 'alert' && !D.alerts.some(a => a.id === r.alert.id)) { D.alerts.push(r.alert); alerts++; }
          else if (r && r.kind === 'recurring') { for (const h of r.merchants) if (!D.hints.some(x => C.norm(x.name) === C.norm(h.name))) D.hints.push(h); }
          else if (r && r.kind === 'bank') addBank(r.charge);
          else if (r && r.kind === 'bankodd') D.bankOdd = { n: ((D.bankOdd && D.bankOdd.n) || 0) + 1, at: r.at, subject: String(r.subject || '').slice(0, 120) };
          if ((k + 1) % 40 === 0) fold();
        });
      } finally { fold(); }
      if (!failed) D.lastScan = started;   // else the next read looks back as far again, for what's left
      D.readAt = Date.now();
      persist();
      if (failed && loud) toast(plural(failed, 'email') + ' couldn’t be read just now: Money tries again next time.', null, 5000);
      pillDone(added ? 'Found ' + plural(added, 'transaction') : 'Up to date');
      if (loud && !added && !alerts && !failed) toast('Nothing new from Monarch.');
    } catch (err) {
      busyPill(null);
      signedOut = err instanceof AuthError;
      if (err instanceof AuthError) { if (mayRenew()) signIn({ silent: true }); else if (loud) toast('Gmail needs you to sign in again: Settings, Connect Gmail.', null, 6000); }
      else if (loud) toast(err.message || 'Couldn’t read Gmail.', null, 6000);
    } finally {
      st.reading = false; render(); if (!$('setSheet').hidden) renderSettings();
      if (!signedOut) ls.del(K.cut);   // cut off by a sign-in that ran out out of sight: renewed once Money is on screen
    }
    if (signedIn()) sync().then(() => dailyCheck()).finally(() => updating('gmail', false));   // still part of the update
    else { updating('gmail', false); makeReport(); }
  }

  // ---------------------------------------------------------------------
  // The family's copy (functions/money/api): what the reader sends, and everyone who may see it gets.
  // ---------------------------------------------------------------------
  const A = () => window.AllisonOS && AllisonOS.account;
  const signedIn = () => !!(A() && A().token());
  async function api(path, body, loud) {
    const opts = { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Money': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' };
    let r;
    if (loud) r = await A().fetch(API + path, opts);
    else { const t = A() && A().token(); if (t) opts.headers.Authorization = 'Bearer ' + t; r = await fetch(API + path, opts); }
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok) throw Object.assign(new Error(j.error || 'http-' + r.status), { status: r.status, until: j.until, detail: j.detail || '' });
    return j;
  }
  let syncing = null, syncTimer = null;
  function scheduleSync(ms) { clearTimeout(syncTimer); if (signedIn()) syncTimer = setTimeout(() => sync(), ms == null ? 1500 : ms); }
  function sync(loud) {
    if (!signedIn()) return Promise.resolve();
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        await ready;
        const s = await api('state', undefined, loud);
        st.server = s; D.reader = s.readerName || '';
        if (s.can && s.meta) {
          // months the family's copy has newer than this phone's (five years at most), 25 months a request
          const from = C.keepFrom(today());
          const want = Object.entries(s.meta.months || {}).filter(([ym, at]) => ym >= from && at > (D.mAt[ym] || 0)).map(e => e[0]).sort();
          for (let i = 0; i < want.length;) {
            const end = C.ymAdd(want[i], 24), part = [];
            while (i < want.length && want[i] <= end) part.push(want[i++]);
            const r = await api('months?from=' + part[0] + '&to=' + part[part.length - 1]);
            for (const ym of part) {
              const theirs = (r.months[ym] || []).filter(C.okTx), mine = D.tx.filter(x => C.ymOf(x.date) === ym);
              // the reader's own unsent reading stays; everyone else takes the month as it is there
              const keep = s.reader && D.dirty.includes(ym) ? C.merge(mine, theirs).list : theirs;   // this phone's own reading (and checks) win for a month it hasn't sent yet
              D.tx = D.tx.filter(x => C.ymOf(x.date) !== ym).concat(keep);
              D.mAt[ym] = s.meta.months[ym];
            }
            D.tx.sort((a, b) => b.at - a.at);
          }
          // a month gone from the family's copy (the reader deleted it): gone here too, for everyone but the reader
          if (!s.reader) for (const ym of Object.keys(D.mAt)) if (!(s.meta.months || {})[ym]) { D.tx = D.tx.filter(x => C.ymOf(x.date) !== ym); delete D.mAt[ym]; }
          if (!s.reader) { D.alerts = s.meta.alerts || []; D.hints = s.meta.hints || []; D.readAt = s.meta.readAt || 0; D.bankFrom = s.meta.bankFrom || ''; }
          if (s.meta.settings) {
            // the newer copy, with every category change and idea from both (calc.js, mergeSettings); anything newer here is still sent
            const both = C.mergeSettings(D.settings, s.meta.settings);
            D.setDirty = D.setDirty && JSON.stringify(both) !== JSON.stringify(s.meta.settings);
            D.settings = both;
          }
        } else if (!s.can && !s.open) {
          // not shared with this person (or no longer): nothing of the family's stays here
          // (the reader always may see it, so this is never the reader's own reading)
          D.tx = []; D.alerts = []; D.hints = []; D.mAt = {}; D.dirty = []; D.bankFrom = ''; D.reports = {};
        }
        // the reader (or the first phone with something to send) sends what it read, six months at a time
        if ((s.reader || s.open) && hasGmail() && D.dirty.length && D.tx.length) {
          while (D.dirty.length) {
            const batch = D.dirty.slice(0, 6), months = {};
            for (const ym of batch) months[ym] = C.newest(D.tx.filter(x => C.ymOf(x.date) === ym));   // at most the 1,500 aOS keeps a month, else 413 and the months after it never go
            const r = await api('push', { months, alerts: D.alerts, hints: D.hints, readAt: D.readAt, bankFrom: D.bankFrom });
            for (const ym of batch) D.mAt[ym] = (r.months || {})[ym] || r.at;
            D.dirty = D.dirty.filter(x => !batch.includes(x));
            persist();
          }
          if (s.open) st.server = await api('state');
        }
        if (D.setDirty && (st.server.can || st.server.reader)) {
          const sent = D.settings, r = await api('settings', { settings: sent });
          D.setDirty = D.settings !== sent;   // changed while it was on its way: still to send
          D.settings = r.settings ? C.mergeSettings(D.settings, r.settings) : D.settings;
        }
        // the monthly reports: any kept that this phone doesn't have, one deleted gone here too; last month's made, if it's due
        if (st.server.can) {
          const kept = st.server.reports || [];
          for (const ym of Object.keys(D.reports)) if (!D.reports[ym].local && !kept.includes(ym)) delete D.reports[ym];
          try { await takeReports(kept); await makeReport(); } catch {}   // next time: nothing else waits on it
        }
        persist();
        setTimeout(monthlyIdeas, 0); setTimeout(weeklyRecurring, 0);
      } catch (err) {
        if (loud && err.status !== 401) toast('Couldn’t reach aOS just now. Money is safe on this phone.', null, 5000);
      } finally {
        syncing = null; render(); if (!$('setSheet').hidden) renderSettings();
      }
    })();
    return syncing;
  }
  addEventListener('aos:account', e => { if (e.detail) sync(); else { st.server = null; render(); } });

  // ---------------------------------------------------------------------
  // Settings: the design, who sees Money, card rewards, categories, Gmail, Ipsy, your data, your account
  // ---------------------------------------------------------------------
  let people = null;
  async function loadPeople() {
    try { people = (await api('people')).people || []; } catch { people = []; }
    if (!$('setSheet').hidden) renderSettings();
  }
  // Settings, as in every app (../home/settings.js): Design · Who sees Money · Card rewards · Categories ·
  // Connected accounts · Ipsy · Your data · Family account
  function renderSettings() {
    const S = AllisonOS.settings, s = st.server, signed = signedIn(), reader = signed && s && s.reader, viewer = signed && s && !s.reader && !s.open;
    const user = signed && A().user ? A().user() : null, sees = D.tx.length && (!viewer || (s && s.can));
    // the family account: who reads Monarch's emails, in a sentence
    let how = '';
    if (!s) how = 'Checking…';
    else if (s.reader) how = 'You read Monarch’s emails for the family, ' + ((s.with || []).length ? 'shared with ' + names(s.with) + '.' : 'not shared with anyone yet.');
    else if (s.can) how = s.readerName + '’s phone reads Monarch’s emails, updated ' + ago(D.readAt) + '.';
    else if (s.open) how = 'Nobody reads Monarch’s emails yet: connect Gmail on the phone that gets them.';
    else how = s.readerName + '’s phone reads Monarch’s emails: ask ' + s.readerName + ' to share Money with you (Settings, Who sees Money).';
    // Every section is a dropdown, closed until tapped, with how it stands on its row (home/settings.js, fold).
    const F = (o = {}) => Object.assign({ fold: true }, o);
    let html = window.aosDesign ? S.section('Design', S.raw(aosDesign.picker(), { id: 'setDesign' }), F()) : '';
    if (reader) {
      if (people === null) { people = []; loadPeople(); }
      html += S.section('Who sees Money', people.length ? people.map(p => S.toggle({ html: true, title: no(p.name), on: (s.with || []).includes(p.id), data: { person: p.id } }))
        : S.info({ title: 'Nobody else is in the family yet.' }), F({ value: (s.with || []).length ? 'You and ' + plural(s.with.length, 'other') : 'Just you', hint: 'Only you, and those you turn on, see Money: not even the family’s owner otherwise.' }));
    }
    if (sees) {
      // the default card, and (on the reader's phone) Bank of America's alerts
      const known = C.cardList(D.tx).filter(c => C.isCard(c.name)), set = settings().cardDefault || '', auto = C.defaultCard(D.tx, { cardDefault: '' });
      const opts = [['', 'Automatic' + (auto ? ': ' + auto.name : ': none')], ...known.map(c => [c.name, c.name + (c.last4 ? ' ···' + c.last4 : '')]), ['off', 'None: leave it unknown']];
      if (set && set !== 'off' && !known.some(c => C.cardKey(c.name) === C.cardKey(set))) opts.splice(1, 0, [set, set]);
      const n = D.bank.length, odd = D.bankOdd;
      html += S.section('Cards', [
        S.select({ id: 'cardDefault', title: 'Default card', sub: 'Every new charge goes on it, unless Monarch or a Bank of America alert says another card, or the merchant is usually paid from a bank account.', value: set, options: opts }),
        reader ? S.info({ id: 'bankState', title: 'Bank of America alerts', sub: n ? plural(n, 'alert') + ' in the last ' + BANK_DAYS + ' days, the first on ' + dayName(D.bankFrom) + (odd ? '. ' + plural(odd.n, 'email') + ' from Bank of America couldn’t be read (the last: “' + odd.subject + '”).' : '.')
          : odd ? plural(odd.n, 'email') + ' from Bank of America couldn’t be read (the last: “' + odd.subject + '”).' : 'None yet. In Bank of America, Alert settings, each card: Credit card charge over $0.01, by email.' }) : '',
      ], F({ value: set === 'off' ? 'No default' : (set || (auto && auto.name) || 'No default'), hint: 'A charge with a Bank of America alert goes on that card; one without, on the default. A tip that came after the alert still matches.' }));
      const all = base(), colour = cardColours(), acct2 = C.accounts(all);
      const cards = [...new Set(all.filter(x => x.dir === 'out').map(x => acct2(x).name).filter(n => n && C.isCard(n)))];
      if (cards.length) {
        const f = (rule, key, title, v, sub) => S.input({ id: rule + key, title, sub, value: String(v || 0), data: { rule, key }, attrs: 'inputmode="decimal" autocomplete="off"' });
        html += S.section('Card rewards', cards.flatMap(c => {
          const r = C.ruleFor(c, settings()) || { base: 0, online: 0, grocery: 0, cap: 0 }, k = C.cardKey(c);
          return [S.raw('<div class="cardhead"><i class="cdot" data-k="' + colour(c) + '"></i>' + no(c) + '</div>'),
            f('base', k, 'On everything (%)', r.base), f('online', k, 'Online shopping (%)', r.online), f('grocery', k, 'Groceries and wholesale clubs (%)', r.grocery),
            f('cap', k, 'Bonus on the first, a quarter ($)', r.cap, '0 for no limit.')];
        }).concat(S.input({ id: 'onlineList', title: 'Online stores', sub: 'What counts as online shopping, separated by commas.', value: (settings().online || C.ONLINE).join(', '), attrs: 'autocomplete="off"' })),
        F({ value: plural(cards.length, 'card'), hint: 'Check these against your cards’ terms.' }));
      }
      const rc = settings().recat || {}, merchants = new Map(D.tx.map(x => [C.catKey(x.merchant), x.merchant]));
      const rules = [...Object.entries(rc.g || {}).filter(([, v]) => v.c).map(([k, v]) => ({ k: 'g:' + k, what: no(v.f || k) + ' → ' + no(v.c), sub: 'Category merged.' })),
        ...Object.entries(rc.m || {}).filter(([, v]) => v.c).map(([k, v]) => ({ k: 'm:' + k, what: no(merchants.get(k) || k) + ' → ' + no(v.c), sub: 'Always for this merchant.' }))];
      const one = Object.values(rc.t || {}).filter(v => v.c).length;
      html += S.section('Categories', [
        ...(rules.length ? rules.map(r => S.info({ html: true, title: r.what, sub: esc(r.sub), extra: '<button class="chip quiet" type="button" data-unrule="' + esc(r.k) + '">Remove</button>' }))
          : [S.info({ title: 'Monarch’s categories, as its emails say', sub: 'Change one from a transaction: tap it, then Change.' })]),
        one ? S.info({ title: plural(one, 'transaction') + ' changed on its own' }) : '',
      ], F({ value: rules.length ? plural(rules.length, 'change') : 'Monarch’s', hint: 'Shared with whoever sees Money.' }));
    }
    if (sees) {
      const g = settings().goal || 0;
      html += S.section('Monthly report', S.input({ id: 'saveGoal', title: 'Savings goal, a month ($)', sub: 'What you want left over from what comes in, or 0 for no goal.', value: String(g), attrs: 'inputmode="numeric" autocomplete="off"' }),
        F({ value: g ? usdR(g) + ' goal' : 'No goal', hint: 'Last month’s report comes on the 3rd, with a notification if aOS’s are on.' }));
    }
    if (reader && monarchOn()) { const m = st.monarch; html += S.section('Monarch', monarchRows(S), F({ id: 'monarchSec', open: !!monarchPasting(), value: !m ? '' : m.connected ? 'Connected' : monarchPasting() ? 'Finish connecting' : 'Not connected', hint: 'A read-only test: nothing changes in Monarch.' })); }
    if (!viewer) {
      const tok = getToken(), own = !!ls.get(K.token + '.ever', '');   // Mail's sign-in, or Money's own (ever: there's one to disconnect)
      const who = tok && tok.mail ? 'Mail’s sign-in' : ls.get(K.hint, '') || 'Signed in';
      html += S.section('Connected accounts', hasGmail() ? [
        S.info({ id: 'gmailWho', title: 'Gmail', sub: tok || keptUntil() ? (keptUntil() ? ls.get(K.hint, '') || 'Signed in' : who) + ', read-only' + (keptUntil() ? ', signed in until ' + keptUntil() : '') + '.' : (ls.get(K.hint, '') ? ls.get(K.hint, '') + ': s' : 'S') + 'igned out; Check now signs in again.' }),
        S.action({ id: 'readNow', icon: 'refresh', title: 'Check now', sub: D.readAt ? 'Last checked ' + ago(D.readAt) + '.' : 'Not checked yet.' }),
        S.action({ id: 'readAgain', icon: 'mail', title: 'Read the last 5 years again', sub: 'Every Monarch email, from the start.' }),
        own ? S.danger({ id: 'gmailOut', icon: 'out', title: 'Disconnect Gmail' }) : '',
      ] : S.action({ id: 'gmailIn', icon: 'mail', title: 'Connect Gmail', sub: 'Read-only: Money reads only Monarch’s emails, and can’t change or send anything.' }),
      F({ value: hasGmail() ? 'Gmail' : 'Not connected', hint: 'In Monarch, set the expense and deposit alerts to $1 (Settings, Notifications), so every transaction is emailed.' }));
    }
    const lc = D.lastCheck, ideas = sees && signed && s && s.can;
    html += S.section('AI helper', [
      S.claude('money'),
      reader && PVm() ? S.toggle({ id: 'ipsyGmail', title: 'Ipsy can search Gmail', sub: 'Lets Ipsy search and read your email in chats (only Monarch’s charges are ever added).', on: PVm().gmail('money') }) : '',
      reader ? S.toggle({ id: 'checkOn', title: 'Check each day', sub: 'Ipsy checks each new transaction against its Monarch email; what passed is never checked again.', on: checkOn() }) : '',
      reader ? S.action({ id: 'checkNow', icon: 'refresh', title: 'Check now', sub: lc ? 'Last checked ' + ago(lc.at) + ': ' + plural(lc.n, 'transaction') + (lc.fixed ? ', ' + plural(lc.fixed, 'correction') : '') + (lc.flagged ? ', ' + lc.flagged + ' to look at' : '') + '.' : 'Not checked yet.' }) : '',
      ideas ? S.action({ id: 'ideasNow', icon: 'list', title: 'Ask Ipsy for ideas', sub: 'Categories to merge and merchants to move; it looks once a month too, and nothing changes until you accept.' }) : '',
    ], F({ hint: reader || ideas ? 'Ipsy uses Claude Sonnet 5.5: a few cents a month for the daily check, under a cent for each look at your categories.' : '' }));
    const hidN = D.tx.length ? hiddenView().length : 0;
    html += S.section('Your data', [
      hidN ? S.nav({ id: 'hiddenBtn', icon: 'eye', title: 'Hidden transactions', sub: 'Left out of every total, for everyone who sees Money.', value: String(hidN) }) : '',
      D.tx.length ? S.action({ id: 'exportBtn', icon: 'upload', title: 'Export as a spreadsheet', sub: 'A CSV file.' }) : '',
      S.danger({ id: 'wipeBtn', title: 'Delete all data', sub: reader ? 'From this phone, and from aOS for everyone it’s shared with.' : 'From this phone.' }),
    ], F());
    html += S.section('Family account', user ? S.info({ id: 'acctState', title: 'Signed in as ' + user.name, sub: how })
      : [S.info({ id: 'acctState', title: 'On this phone only' }),
        S.action({ id: 'signIn', icon: 'face', title: 'Sign in with Face ID', sub: 'Shares Money with your family, or shows it if it’s shared with you.' })], F({ id: 'acct', value: user ? user.name.split(' ')[0] : 'Signed out', open: !user }));
    $('setBody').innerHTML = html;
  }
  const names = ids => (people || []).filter(p => ids.includes(p.id)).map(p => p.name).join(', ') || plural(ids.length, 'person');
  $('setBtn').onclick = () => { renderSettings(); openSheet('setSheet'); sync(); };
  const setBody = $('setBody');
  if (window.aosDesign) aosDesign.bind(setBody);
  setBody.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'monarchPaste') { e.preventDefault(); monarchPasted(); } });
  setBody.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('#signIn')) {
      try { await A().signIn(); toast('Signed in.'); sync(true); }
      catch (err) { toast(err && err.name === 'NotAllowedError' ? 'No passkey found, or canceled. Set up your account in aOS first.' : 'Couldn’t sign in.'); }
      return;
    }
    if (t.closest('#gmailIn')) { signIn(); return; }
    if (t.closest('#monarchIn')) { monarchIn(); return; }
    if (t.closest('#monarchPasteGo')) { monarchPasted(); return; }
    if (t.closest('#monarchTest')) { monarchTest(); return; }
    const mo = t.closest('#monarchOut');
    if (mo) { if (!AllisonOS.settings.armed(mo, 'Tap again to disconnect')) return; try { await api('monarch/disconnect', {}, true); ls.del(K.mTest); toast('Monarch disconnected.'); } catch (err) { toast(monarchSay(err)); } st.monarch = null; renderSettings(); return; }
    const go = t.closest('#gmailOut'); if (go) { if (AllisonOS.settings.armed(go, 'Tap again to disconnect')) signOutGmail(); return; }
    if (t.closest('#readNow')) { closeSheet('setSheet'); scan({ loud: true }); return; }
    if (t.closest('#readAgain')) { closeSheet('setSheet'); scan({ loud: true, again: true }); return; }
    if (t.closest('#checkOn')) { ls.set(K.checkOff, checkOn() ? '1' : ''); renderSettings(); return; }
    if (t.closest('#ipsyGmail') && PVm()) { PVm().gmail('money', !PVm().gmail('money')); renderSettings(); return; }
    if (t.closest('#checkNow')) { closeSheet('setSheet'); dailyCheck({ loud: true }); return; }
    if (t.closest('#ideasNow')) { closeSheet('setSheet'); setView('month'); askIdeas({ loud: true }); return; }
    const ur = t.closest('[data-unrule]');
    if (ur) { const [k, key] = [ur.dataset.unrule.slice(0, 1), ur.dataset.unrule.slice(2)]; changeSettings(s => { recatOf(s)[k][key] = { c: '', e: '', at: Date.now() }; }); renderSettings(); toast('Removed: Monarch’s categories are back for it.'); return; }
    const p = t.closest('[data-person]');
    if (p) {
      const id = p.dataset.person, now = new Set(st.server.with || []);
      now.has(id) ? now.delete(id) : now.add(id);
      p.setAttribute('aria-checked', String(now.has(id)));
      try { const r = await api('share', { with: [...now] }, true); st.server.with = r.with; toast(now.has(id) ? 'Shared with ' + names([id]) + '.' : 'No longer shared with ' + names([id]) + '.'); }
      catch { p.setAttribute('aria-checked', String(!now.has(id))); toast('Couldn’t change that just now. Try again.'); }
      renderSettings();
      return;
    }
    if (t.closest('#exportBtn')) { exportCSV(); return; }
    if (t.closest('#hiddenBtn')) { closeSheet('setSheet'); openHidden(); return; }
    const w = t.closest('#wipeBtn');
    if (w) {
      if (!AllisonOS.settings.armed(w, 'Tap again to delete everything')) return;
      if (st.server && st.server.reader) { try { await api('forget', {}, true); } catch { toast('Couldn’t reach aOS, so nothing was deleted. Try again when you’re online.', null, 6000); return; } }
      const n = D.tx.length;
      Object.assign(D, { tx: [], alerts: [], hints: [], settings: null, mAt: {}, dirty: [], setDirty: false, seen: [], lastScan: 0, readAt: 0, checkDay: '', lastCheck: null, bank: [], bankFrom: '', bankOdd: null, reports: {} }); st.rep = '';
      persist(); if (signedIn()) await sync(); render(); renderSettings();
      toast('Deleted ' + plural(n, 'transaction') + '.');
    }
  });
  setBody.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.rule) {
      const v = Math.max(0, parseFloat(String(t.value).replace(/[^\d.]/g, '')) || 0), key = t.dataset.key, rule = t.dataset.rule;
      changeSettings(s => {
        const name = [...new Set(D.tx.map(x => x.account))].find(n => C.cardKey(n) === key) || key;
        const cur = Object.assign({ base: 0, online: 0, grocery: 0, cap: 0 }, C.ruleFor(name, s) || {});
        cur[rule] = rule === 'cap' ? Math.round(v) : Math.min(30, Math.round(v * 100) / 100);
        delete cur.off;
        s.cards[key] = cur;
      });
      return;
    }
    if (t.id === 'saveGoal') { const v = Math.min(1e6, Math.round(parseFloat(String(t.value).replace(/[^\d.]/g, '')) || 0)); changeSettings(s => { if (v > 0) s.goal = v; else delete s.goal; }); return; }
    if (t.id === 'cardDefault') { const v = t.value; changeSettings(s => { if (v) s.cardDefault = v; else delete s.cardDefault; }); return; }
    if (t.id === 'onlineList') changeSettings(s => { s.online = t.value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 60); });
  });
  function exportCSV() {
    prep();
    const q = C.csvCell;   // a merchant name starting with = + - @ is text, not a formula, in the spreadsheet
    const rows = [['Date', 'Merchant', 'Amount', 'In or out', 'Card or account', 'Category', 'Monarch’s category', 'Cash back']].concat(
      [...view()].sort((a, b) => a.at - b.at).map(x => { const r = st.rw.get(x.id); return [x.date, x.merchant, x.amt.toFixed(2), x.dir === 'in' ? 'In' : 'Out', st.acct(x).name, x.cat, x.how ? x.mcat : x.cat, r && r.rate != null ? r.earned.toFixed(2) : '']; }));
    const blob = new Blob([rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'money-' + today() + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------------------------------------------------------------------
  // Sheets, the toast and the pill (as in Drinks)
  // ---------------------------------------------------------------------
  const focusStack = [];
  const lockPage = () => document.documentElement.classList.toggle('locked', [...document.querySelectorAll('.sheetwrap')].some(w => !w.hidden));
  function openSheet(id) { focusStack.push(document.activeElement); $(id).hidden = false; lockPage(); }
  function closeSheet(id) { $(id).hidden = true; lockPage(); if (id === 'txSheet') st.list = null; const f = focusStack.pop(); if (f && f.focus && document.contains(f)) f.focus(); }
  document.querySelectorAll('.sheetwrap').forEach(w => w.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(w.id); }));
  if (window.visualViewport) {
    const vv = window.visualViewport, root = document.documentElement.style;
    const fit = () => { root.setProperty('--vvh', vv.height + 'px'); root.setProperty('--vvt', vv.offsetTop + 'px'); };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }
  document.addEventListener('focusin', e => { const el = e.target; if (el.matches && el.matches('input') && el.closest('.sheetbody')) setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 350); });
  // Drag a sheet down by its handle or title bar to close it.
  document.querySelectorAll('.sheetwrap').forEach(w => {
    const sheet = w.querySelector('.sheet'), scrim = w.querySelector('.scrim');
    let y0 = null, t0 = 0, dy = 0, drag = false, suppress = false;
    const reset = () => { sheet.classList.remove('dragging', 'settling'); sheet.style.transform = ''; scrim.style.opacity = ''; };
    const start = (y, target) => { if (!target.closest('.grab, .sheethead') || target.closest('button')) { y0 = null; return; } y0 = y; t0 = Date.now(); dy = 0; drag = false; };
    const move = (y, e) => {
      if (y0 === null) return;
      dy = y - y0;
      if (!drag) { if (dy < 8) return; drag = true; sheet.classList.add('dragging'); }
      if (e.cancelable) e.preventDefault();
      const dd = Math.max(0, dy);
      sheet.style.transform = 'translateY(' + dd + 'px)'; scrim.style.opacity = String(Math.max(0, 1 - dd / sheet.offsetHeight));
    };
    const end = () => {
      if (y0 === null) return;
      y0 = null;
      if (!drag) return;
      suppress = true; setTimeout(() => { suppress = false; }, 50);
      const fast = dy / Math.max(1, Date.now() - t0) > 0.5;
      sheet.classList.remove('dragging'); sheet.classList.add('settling');
      if (dy > 110 || (fast && dy > 30)) { sheet.style.transform = 'translateY(100%)'; scrim.style.opacity = '0'; setTimeout(() => { closeSheet(w.id); reset(); }, 260); }
      else { sheet.style.transform = ''; scrim.style.opacity = ''; setTimeout(reset, 300); }
    };
    sheet.addEventListener('touchstart', e => { if (e.touches.length === 1) start(e.touches[0].clientY, e.target); }, { passive: true });
    sheet.addEventListener('touchmove', e => move(e.touches[0].clientY, e), { passive: false });
    sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end);
    sheet.addEventListener('mousedown', e => { if (e.button === 0) start(e.clientY, e.target); });
    window.addEventListener('mousemove', e => move(e.clientY, e)); window.addEventListener('mouseup', end);
    sheet.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); } }, true);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('vMenu').hidden) { closeMenu(true); return; }
    const open = [...document.querySelectorAll('.sheetwrap')].reverse().find(w => !w.hidden);
    if (open) closeSheet(open.id);
  });
  let toastTimer;
  function toast(msg, undo, ms) {
    $('toastMsg').textContent = msg;
    $('toastAct').hidden = !undo;
    $('toastAct').onclick = () => { undo(); $('toast').hidden = true; };
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms || 4000);
  }
  function animateIn(el) { el.classList.add('enter'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('enter'), 900); }
  let pillAt = 0, pillTimer = null;
  function busyPill(text) {
    const p = $('syncPill');
    if (text) { clearTimeout(pillTimer); if (p.hidden) pillAt = Date.now(); p.classList.remove('out', 'done'); p.hidden = false; $('syncPillTxt').textContent = text; return; }
    if (p.hidden || p.classList.contains('out')) return;
    clearTimeout(pillTimer);
    pillTimer = setTimeout(() => { p.classList.add('out'); pillTimer = setTimeout(() => { p.hidden = true; p.classList.remove('out', 'done'); }, 450); }, Math.max(0, 900 - (Date.now() - pillAt)));
  }
  function pillDone(text) {
    const p = $('syncPill');
    if (p.hidden) return;
    clearTimeout(pillTimer);
    p.classList.add('done'); $('syncPillTxt').textContent = text;
    pillTimer = setTimeout(() => { p.classList.add('out'); pillTimer = setTimeout(() => { p.hidden = true; p.classList.remove('out', 'done'); }, 450); }, 1300);
  }
  $('readBtn').onclick = () => scan({ loud: true });

  // ---------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------
  // Back from Google's sign-in: the token is taken from the address at once, before anything waits,
  // since welcome.js sends the page straight back into aOS (backToAOS) as soon as it has loaded.
  const back = consumeRedirect();
  consumeMonarch();
  // Start once this phone's copy is read (IndexedDB).
  const ready = load().catch(() => {});
  ready.then(start);
  function start() {
    // from the report's notification: ?report=YYYY-MM opens that month's
    const rep = new URLSearchParams(location.search).get('report') || '';
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(rep)) { st.rep = rep; st.view = 'report'; history.replaceState(null, '', location.pathname + location.hash); }
    render();
    animateIn(main);
    if (back && back.error) {
      if (!(back.silent && /^(interaction|login|consent|account_selection)_required$/.test(back.error))) toast(back.error === 'access_denied' ? 'Gmail access was declined.' : 'Gmail sign-in didn’t work (' + back.error + ').', null, 6000);
      else toast('Gmail needs one tap to sign in again: Settings, Connect Gmail.', null, 6000);
    }
    // The family's copy first (it says whether this phone reads Gmail), then Gmail: always after a
    // sign-in, else when it's been over an hour.
    if (ls.get(K.mCode, '')) monarchFinish();
    (signedIn() ? sync() : Promise.resolve()).then(() => {
      if (getToken() && (back && back.ok || scanDue())) scan({ loud: !!(back && back.ok) });
      else if (getToken()) dailyCheck();
      else if (!getToken() && keepG() && mayRead() && (back && back.ok || scanDue())) scan({ loud: !!(back && back.ok) });   // kept signed in
      else if (!getToken() && mayRenew() && mayRead() && Date.now() - D.lastScan > 6 * H) setTimeout(() => signIn({ silent: true }), 800);
    });
  }
  window.addEventListener('storage', e => { if (e.key === KEY + '-at' && !saving) load().then(render, () => {}); });
  let shown = curYm();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (curYm() !== shown) { if (st.ym === shown) st.ym = curYm(); shown = curYm(); }
    render();
    sync().then(() => { if (getToken() && scanDue()) scan(); else if (getToken()) dailyCheck(); });
  });
  // back on screen inside aOS, after another app: a read cut off out of sight goes on (its sign-in renewed if it ran out)
  addEventListener('aos:shown', () => {
    if (getToken() && scanDue()) scan();
    else if (!getToken() && ls.get(K.cut, '') && mayRenew() && mayRead()) signIn({ silent: true });
  });
  window.addEventListener('online', () => sync());
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // Ipsy (../home/ipsy.js), the helper you chat with: for whoever is signed in and sees Money. Its tools
  // (ipsy-tools.js) read the transactions as the family sees them, and on the reader's phone search
  // Gmail for a charge Monarch missed, added only on Yes; Claude answers through ../money/api (ipsy),
  // with no web search.
  // A charge Ipsy found in an email (src 'email'): one more transaction, in every total and shared with the
  // family like Monarch's, until Monarch emails the same charge (calc.js merge: Monarch's then wins).
  function addFound(x) {
    D.tx = C.merge(D.tx, [x]).list;
    D.dirty = [...new Set([...D.dirty, C.ymOf(x.date)])]; persist(); render(); scheduleSync();
  }
  function removeFound(id) {
    const x = D.tx.find(t => t.id === id && t.src === 'email'); if (!x) return;
    D.tx = D.tx.filter(t => t !== x);
    D.dirty = [...new Set([...D.dirty, C.ymOf(x.date)])]; persist(); render(); scheduleSync();
  }
  let ipsy = null;
  function placeIpsy() {
    const slot = $('ipsySlot'), on = !!slot && signedIn() && !!(st.server && st.server.can) && !!window.MoneyIpsy && !!(window.AllisonOS && AllisonOS.ipsy);
    document.documentElement.classList.toggle('ipsy-on', on);
    if (slot) slot.hidden = !on;
    if (!on || ipsy) return;
    ipsy = AllisonOS.ipsy.mount({
      app: 'money', name: 'Money', endpoint: '../money/api/ipsy', headers: { 'X-Money': '1' }, slot,
      ...window.MoneyIpsy({
        calc: C, view: () => st.T || view(), raw: () => D.tx, settings, today, reader: () => D.reader,
        // a charge Monarch missed, from this phone's Gmail (the reader's only), added once the person says Yes
        isReader: () => !!(st.server && st.server.reader), gmail, bodies, header, getToken, renew: renewKept, kept: () => !!keepG(), AuthError, htmlText: P.htmlText, addTx: addFound, removeTx: removeFound,
        // the card on transactions, when the person asks (set_card): a fix each, as the transaction's sheet makes it
        base, setCards,
        // what Recurring shows, when the person asks (hide_recurring): stopped subscriptions hidden, or shown again
        hideRecurring,
        // a transaction hidden, or put back, when the person asks (hide_transaction): a charge Monarch emailed twice
        hidden: hiddenView, hideTx,
        alerts: () => C.openAlerts(D.alerts, D.tx, settings().dismissed, today()),
        screen: () => (VIEWS.find(v => v.id === st.view) || { name: st.view }).name + (st.view !== 'repeats' ? ', ' + monthName(st.ym) : '')
          + (!$('txSheet').hidden && st.txId && !st.list ? ', a transaction open (' + ((byId(st.txId) || {}).merchant || '') + ')' : !$('txSheet').hidden && st.list ? ', a list open (' + st.list.title + ')' : ''),
      }),
    });
  }

  // For the tests (money/scripts/app-test.mjs) only.
  window.__money = { st, D, view, base, setCards, raw: () => D.tx, render, setView, openTx, openList, sync, scan, renderSettings, dailyCheck, askIdeas, addFound, removeFound, hideRecurring, askRecurring, hideTx, hiddenView, openHidden, openReport, makeReport };
})();
