"use strict";

// Ipsy's tools in Money. Claude asks for them by name through functions/money/api (IPSY_CLIENT_TOOLS
// describes them to it); they run here, on the phone, on the transactions as the family sees them
// (their own categories on top of Monarch's), and what they return goes back to Claude. They only
// read, but for two things: a charge Monarch never emailed about (a booking whose confirmation is the
// only email), which Ipsy finds in the reader's Gmail when asked and adds only once the person says
// Yes (add_transaction, below); and the card a transaction went on, when the person says which
// (set_card: a fix, as the transaction's sheet makes it, with Undo); what Recurring shows (hide_recurring:
// a subscription they stopped, hidden, with Undo); and a transaction hidden (hide_transaction: a charge Monarch
// emailed twice, or one deleted in Monarch, with Undo). Nothing else here changes a transaction, a category or a setting.
// Each looks at no more than it was asked for (at most five years; 200 transactions, 40 groups), as
// compact JSON.
//
//   window.MoneyIpsy(app) -> the options for AllisonOS.ipsy.mount (tools, label, context, words)
//   app: money/app.js's pieces: view() (the transactions as the family sees them), calc (calc.js),
//        settings(), today(), raw() (the transactions as Monarch emailed them, for cash back),
//        alerts() (banks Monarch can't sync now), reader() (who reads Monarch's emails), screen();
//        for Gmail: isReader() (this phone reads Monarch's emails), gmail, bodies, header, getToken,
//        AuthError, htmlText (parse.js), addTx(tx), removeTx(id);
//        for cards: base() (the transactions with the family's fixes, before their categories),
//        setCards([{ id, acct, l4 }]) -> the Undo; hideRecurring([recurring], on) -> the Undo;
//        hidden() (the transactions the family hid), hideTx([ids], on) -> the Undo
//
//   transactions(from, to, merchant?, category?, card?, direction?, min_amount?, hidden?)  hidden: the hidden ones instead
//   totals(from, to, by, ...the same filters)   by category, merchant, card, month or week
//   recurring()                                 what repeats, and a year of it
//   cards(from, to)                             months: spending and cash back per card, the rates, missed cash back
//   context()                                   today, the screen, the months, cards and categories there are
//   search_gmail(query), read_email(message_id)  the reader's Gmail, read only, on the reader's phone
//   add_transaction(message_id, date, amount…)   a charge Monarch missed, from an email read in this chat,
//                                               added only on Yes (with Undo); the amount must be in the
//                                               email's own words, and it can't be one Money already has
//   hide_recurring(merchants, show_again?)      a stopped subscription out of Recurring (or back), with Undo;
//                                               asks Yes first for more than one, or one still active
//   set_card(transaction_ids, card, last4?, new_card?)  the card they went on: one of the family's cards
//                                               (or a new one, when they say so), with Undo; asks Yes first
//                                               for more than one
//   hide_transaction(transaction_ids, put_back?) a transaction out of every total and list (a charge Monarch
//                                               emailed twice, one deleted in Monarch), or put back; Yes first
//                                               to hide, with Undo
window.MoneyIpsy = function (app) {
  const C = app.calc, MAX_TX = 200, MAX_GROUPS = 40, MAX_MONTHS = 24;
  const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s + 'T12:00:00Z'));
  const isMonth = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  const r2 = n => Math.round(n * 100) / 100;
  const low = s => String(s || '').toLowerCase().trim();
  const fail = msg => { throw new Error(msg); };
  const short = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  // the days asked for, checked, in order, and no further back than Money keeps (five years)
  function range(i) {
    if (!isDay(i.from) || !isDay(i.to)) fail('from and to must be dates, YYYY-MM-DD');
    let [from, to] = i.from <= i.to ? [i.from, i.to] : [i.to, i.from];
    const keep = C.keepFrom(app.today()) + '-01';
    if (from < keep) from = keep;
    return { from, to };
  }
  // the transactions in a range that match the filters
  function pick(i) {
    const { from, to } = range(i), acct = C.accounts(app.view());
    const m = low(i.merchant), c = low(i.category), k = low(i.card), dir = i.direction === 'in' ? 'in' : 'out';
    const min = typeof i.min_amount === 'number' && isFinite(i.min_amount) ? i.min_amount : null;
    const list = (i.hidden === true && app.hidden ? app.hidden() : app.view()).filter(x => x.date >= from && x.date <= to && x.dir === dir
      && (!m || low(x.merchant).includes(m)) && (!c || low(x.cat) === c)
      && (!k || (NOT_KNOWN.includes(k) ? !x.account : low(acct(x).name).includes(k) || (x.last4 && x.last4 === k)))
      && (min == null || x.amt >= min));
    // refunds that match the same filters: they come off spending, as on the page
    const back = dir === 'out' && i.hidden !== true ? app.view().filter(x => C.isRefund(x) && x.date >= from && x.date <= to
      && (!m || low(x.merchant).includes(m)) && (!c || low(x.cat) === c)
      && (!k || (NOT_KNOWN.includes(k) ? !x.account : low(acct(x).name).includes(k) || (x.last4 && x.last4 === k)))
      && (min == null || x.amt >= min)) : [];
    const all = r2(list.reduce((a, x) => a + x.amt, 0)), off = r2(back.reduce((a, x) => a + x.amt, 0));
    const net = back.length ? { refunds: { count: back.length, total: off }, total_after_refunds: r2(all - off) } : {};
    return { from, to, dir, list, acct, back, net };
  }
  const NOT_KNOWN = ['not known', 'unknown', 'none', 'no card'];   // card filter: the ones Monarch didn't say the card of
  const cardOf = (x, acct) => { const a = acct(x); return a.name ? a.name + (x.last4 ? ' ···' + x.last4 : '') + (a.guess ? ' (probably: Monarch’s summary didn’t say)' : '') : 'not known'; };
  const weekOf = d => { const t = new Date(d + 'T12:00'); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };

  const tools = {
    async transactions(i) {
      const { from, to, dir, list, acct, net } = pick(i || {});
      const rw = C.rewards(app.base ? app.base() : app.raw(), app.settings());
      const rows = list.slice(0, MAX_TX).map(x => {
        const r = rw.get(x.id), o = { id: x.id, date: x.date, merchant: x.merchant, amount: x.amt, direction: x.dir, card: cardOf(x, acct), category: x.cat || 'none' };
        if (C.isRefund(x)) o.refund = true;
        if (x.copyOf) o.repeat_of = x.copyOf;
        if (x.how) o.monarch_category = x.mcat;
        if (x.ed && 'account' in x.ed) o.monarch_card = x.ed.account ? x.ed.account + (x.ed.last4 ? ' ···' + x.ed.last4 : '') : 'not known';
        if (r && r.rate != null) o.cash_back = r.earned;
        return o;
      });
      return { content: { from, to, direction: dir, count: list.length, total: r2(list.reduce((a, x) => a + x.amt, 0)), ...net, transactions: rows,
        ...(list.length > MAX_TX ? { more_not_shown: list.length - MAX_TX } : {}) } };
    },
    async totals(i) {
      i = i || {};
      const by = ['category', 'merchant', 'card', 'month', 'week'].includes(i.by) ? i.by : fail('by must be category, merchant, card, month or week');
      const { from, to, dir, list, acct, back, net } = pick(i), g = new Map();
      const key = { category: x => x.cat || 'none', merchant: x => x.merchant, card: x => acct(x).name || 'not known', month: x => C.ymOf(x.date), week: x => weekOf(x.date) }[by];
      for (const x of list) { const k = key(x), e = g.get(k) || { [by]: k, count: 0, total: 0 }; e.count++; e.total = r2(e.total + x.amt); g.set(k, e); }
      for (const x of back) { const k = key(x), e = g.get(k) || { [by]: k, count: 0, total: 0 }; e.refunds = r2((e.refunds || 0) + x.amt); g.set(k, e); }
      g.forEach(e => { if (e.refunds) e.total_after_refunds = r2(e.total - e.refunds); });
      const groups = [...g.values()].sort(by === 'month' || by === 'week' ? (a, b) => (a[by] < b[by] ? -1 : 1) : (a, b) => b.total - a.total);
      return { content: { from, to, direction: dir, by, count: list.length, total: r2(list.reduce((a, x) => a + x.amt, 0)), ...net, groups: groups.slice(0, MAX_GROUPS),
        ...(groups.length > MAX_GROUPS ? { more_groups_not_shown: groups.length - MAX_GROUPS } : {}) } };
    },
    async recurring() {
      const s = app.settings(), list = C.recurring(app.view(), app.today(), s), hid = r => C.isHidden(r, s);
      const looked = s && s.rai && s.rai.at;
      return { content: { checked_by_claude: looked ? new Date(looked).toISOString().slice(0, 10) : 'not yet (found by rhythm and amount only: may include a habit, may miss a bill whose amount moves)',
        recurring: list.map(r => ({ merchant: r.merchant, ...(r.kind ? { kind: r.kind } : {}), ...(r.why ? { why: r.why } : {}), category: r.cat, every: r.every, usual_amount: r.amt, amount_varies: r.varies, a_year: r.yearly, times_seen: r.n, last: r.last, active: r.active, ...(hid(r) ? { hidden: true } : {}) })),
        a_year_while_active: r2(list.filter(r => r.active && !hid(r)).reduce((a, r) => a + r.yearly, 0)),
        ...(list.some(hid) ? { hidden_note: 'hidden: the family hid it from Recurring (a subscription they stopped); it isn’t in the yearly total, and comes back by itself if it charges again.' } : {}) } };
    },
    async cards(i) {
      i = i || {};
      if (!isMonth(i.from) || !isMonth(i.to)) fail('from and to must be months, YYYY-MM');
      let [from, to] = i.from <= i.to ? [i.from, i.to] : [i.to, i.from];
      if (to > C.ymOf(app.today())) to = C.ymOf(app.today());
      const keep = C.keepFrom(app.today()); if (from < keep) from = keep;
      const raw = app.base ? app.base() : app.raw(), s = app.settings(), months = [];   // with the family's fixes, the hidden ones left out
      for (let ym = from, n = 0; ym <= to && n < MAX_MONTHS; ym = C.ymAdd(ym, 1), n++) months.push(ym);
      if (!months.length) fail('nothing in that range');
      const per = new Map();
      for (const ym of months) for (const c of C.byCard(raw, ym, s)) {
        const k = c.card || 'not known', e = per.get(k) || { card: k, spent: 0, charges: 0, cash_back: 0, rates: c.rule ? { on_everything: c.rule.base, online: c.rule.online, groceries: c.rule.grocery, bonus_limit_a_quarter: c.rule.cap } : 'not set in Money' };
        e.spent = r2(e.spent + c.spent); e.charges += c.n; e.cash_back = r2(e.cash_back + c.earned); per.set(k, e);
      }
      const missed = C.missed(raw, s, months[0], months[months.length - 1]).map(m => ({ spent_on: m.from, better: m.to, kind: m.kind, spent: m.spent, more_cash_back: m.more, charges: m.n }));
      return { content: { from: months[0], to: months[months.length - 1], cards: [...per.values()].sort((a, b) => b.spent - a.spent), better_card: missed,
        note: 'Cash back is worked out from the rates set in Money (Settings, Card rewards), and the card’s bonus categories as Money guesses them from the merchant: the bank’s own statement is what counts.' } };
    },
    async context() {
      const v = app.view(), t = app.today(), acct = C.accounts(v);
      const dates = v.map(x => x.date).sort();
      const cats = C.categories(v).map(c => c.name), cards = [...new Set(v.map(x => acct(x).name).filter(Boolean))];
      const min = C.minFor(v, C.ymOf(t), 'out');
      let screen = ''; try { screen = app.screen(); } catch {}
      return { content: {
        today: t, weekday: new Date(t + 'T12:00').toLocaleDateString('en-US', { weekday: 'long' }), screen,
        transactions: v.length, first: dates[0] || null, last: dates[dates.length - 1] || null,
        money_keeps: 'five years, from ' + C.keepFrom(t),
        cards_and_accounts: cards, categories: cats,
        ...(app.hidden && app.hidden().length ? { hidden_transactions: app.hidden().length + ' (left out of everything; transactions with hidden: true lists them; one with repeat_of is a charge Monarch emailed again a few days later, left out by itself)' } : {}),
        monarch_emails_charges_over: min ? '$' + min + ' (smaller ones aren’t in Money)' : 'every charge, as far as Money knows',
        banks_monarch_cant_sync_now: (app.alerts() || []).map(a => a.inst || 'a bank'),
        reads_monarch_emails: app.reader() || 'not known',
        categories_note: 'Categories are as the family sees them: Monarch’s, unless they changed one (then monarch_category says Monarch’s).',
      } };
    },
  };

  // ---- the card a transaction went on, when the person says which: a fix each, as the sheet's Card makes ----
  // Only to one of the family's cards (cardList: the ones their transactions name, each with its usual
  // last 4), found by its name, part of it, or its last 4; a card Money has never seen only when the
  // person says it's a new one (new_card). Monarch's card stays underneath ("Monarch said", Put back).
  const MAX_SET = 50;
  const cardLabel = (name, l4) => name + (l4 ? ' ···' + l4 : '');
  function findCard(q, l4) {
    const cards = C.cardList(app.base()), k = C.cardKey(q), names = () => cards.map(c => cardLabel(c.name, c.last4)).join('; ') || 'none yet';
    const digits = /^\d{4}$/.test(q) ? q : '';
    if (!k && !digits) fail('Say which card: one of Money’s cards (' + names() + ').');
    let hits = digits ? [] : cards.filter(c => C.cardKey(c.name) === k);
    if (!hits.length && (digits || l4)) {                    // by its last 4, as any transaction gives them
      const by = digits || l4, on = new Set(app.base().filter(x => x.account && x.last4 === by).map(x => C.cardKey(x.account)));
      const own = cards.filter(c => on.has(C.cardKey(c.name)) && (!k || digits || C.cardKey(c.name).includes(k)));
      if (own.length) hits = own;
    }
    if (!hits.length && k && !digits) hits = cards.filter(c => C.cardKey(c.name).includes(k));
    if (hits.length > 1) fail('More than one card matches “' + q + '”: ' + hits.map(c => cardLabel(c.name, c.last4)).join('; ') + '. Ask which.');
    return hits[0] || null;
  }
  tools.set_card = async function (q, ctx) {
    q = q || {};
    if (!app.setCards || !app.base) fail('Cards can’t be changed from here.');
    const ids = [...new Set((Array.isArray(q.transaction_ids) ? q.transaction_ids : [q.transaction_ids]).filter(i => typeof i === 'string' && i))];
    if (!ids.length) fail('Give the transactions’ ids (from transactions).');
    if (ids.length > MAX_SET) fail('At most ' + MAX_SET + ' at a time: do them in turns.');
    const want = clip(q.card, 60), l4in = /^\d{4}$/.test(String(q.last4 || '')) ? String(q.last4) : '';
    if (q.last4 != null && q.last4 !== '' && !l4in) fail('last4 must be the card’s last four digits.');
    let card = findCard(want, l4in), isNew = false;
    if (!card) {
      if (!q.new_card || /^\d{4}$/.test(want) || !C.cardKey(want)) fail('Money has no card called “' + want + '”. Its cards: ' + C.cardList(app.base()).map(c => cardLabel(c.name, c.last4)).join('; ') + '. If it’s one Money hasn’t seen, ask them its name as on the card, then use new_card.');
      card = { name: want, last4: '' }; isNew = true;
    }
    const l4 = l4in || card.last4 || '';
    const v = app.view(), byId = new Map(v.map(x => [x.id, x])), missing = ids.filter(i => !byId.has(i));
    const list = ids.filter(i => byId.has(i)).map(i => byId.get(i));
    if (!list.length) fail('None of those are in Money: use the ids transactions gives.');
    const same = x => x.account && C.cardKey(x.account) === C.cardKey(card.name) && (x.last4 || '') === l4;
    const todo = list.filter(x => !same(x)), already = list.length - todo.length;
    const target = cardLabel(card.name, l4);
    if (!todo.length) return { content: { changed: 0, card: target, note: 'They’re on ' + target + ' already.' } };
    const one = x => x.merchant + ' ' + usd(x.amt) + ' on ' + short(x.date);
    const what = todo.length === 1 ? one(todo[0]) : todo.length + ' transactions (' + todo.slice(0, 4).map(one).join(', ') + (todo.length > 4 ? ' and ' + (todo.length - 4) + ' more' : '') + ', ' + usd(todo.reduce((a, x) => a + x.amt, 0)) + ' in all)';
    if (todo.length > 1 || isNew) {
      const ok = ctx && ctx.confirm ? await ctx.confirm('Put ' + what + ' on ' + target + (isNew ? ' (a card Money hasn’t seen before)' : '') + '? Everyone who sees Money sees it; Monarch’s card stays underneath.', { yes: todo.length > 1 ? 'Yes, change them' : 'Yes, change it', no: 'No' }) : false;
      if (!ok) return { content: { changed: 0, note: 'They said no, so nothing changed.' } };
    }
    const undo = app.setCards(todo.map(x => ({ id: x.id, acct: card.name, l4 })));
    if (!undo) fail('Those transactions couldn’t be changed.');
    return { content: { changed: todo.length, card: target, ...(isNew ? { new_card: true } : {}), ...(already ? { already_on_it: already } : {}), ...(missing.length ? { not_found: missing } : {}),
      note: 'Cash back and the card totals now count them on ' + card.name + '. The transaction’s sheet shows Monarch’s card, with Put back Monarch’s.' },
      change: { text: (todo.length === 1 ? one(todo[0]) : todo.length + ' transactions') + ' now on ' + target, undo } };
  };

  // ---- what Recurring shows, when the person asks: a stopped subscription hidden, or a hidden one shown again ----
  // By the names recurring gives (exactly, else the one name that contains it). Hiding one that still looks
  // active, or more than one, asks Yes first; showing again doesn't. One that charges again comes back by itself.
  const MAX_HIDE = 20;
  tools.hide_recurring = async function (q, ctx) {
    q = q || {};
    if (!app.hideRecurring) fail('Recurring can’t be changed from here.');
    const want = [...new Set((Array.isArray(q.merchants) ? q.merchants : [q.merchants]).map(m => clip(m, 120)).filter(Boolean))];
    if (!want.length) fail('Say which: the merchants as recurring names them.');
    if (want.length > MAX_HIDE) fail('At most ' + MAX_HIDE + ' at a time.');
    const show = !!q.show_again, s = app.settings(), list = C.recurring(app.view(), app.today(), s), names = () => list.map(r => r.merchant).join('; ') || 'nothing yet';
    const found = [], unknown = [];
    for (const w of want) {
      const k = C.norm(w); let hits = list.filter(r => C.norm(r.merchant) === k);
      if (!hits.length) hits = list.filter(r => C.norm(r.merchant).includes(k));
      if (hits.length > 1) fail('More than one matches “' + w + '”: ' + hits.map(r => r.merchant).join('; ') + '. Ask which.');
      if (hits.length) { if (!found.includes(hits[0])) found.push(hits[0]); } else unknown.push(w);
    }
    if (!found.length) fail('None of those are in Recurring. What it has: ' + names() + '.');
    const todo = found.filter(r => C.isHidden(r, s) === show), already = found.length - todo.length;
    if (!todo.length) return { content: { changed: 0, note: show ? 'They’re showing already.' : 'They’re hidden already.' } };
    const nm = todo.map(r => r.merchant), what = nm.length === 1 ? nm[0] : nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1];
    const live = show ? [] : todo.filter(r => r.active);
    if (!show && (todo.length > 1 || live.length)) {
      const ok = ctx && ctx.confirm ? await ctx.confirm('Hide ' + what + ' from Recurring?' + (live.length ? ' ' + live.map(r => r.merchant + ' charged ' + short(r.last)).join(', ') + ', so ' + (live.length > 1 ? 'they still look' : 'it still looks') + ' active.' : '') + ' Everyone who sees Money sees it; one that charges again comes back.', { yes: todo.length > 1 ? 'Yes, hide them' : 'Yes, hide it', no: 'No' }) : false;
      if (!ok) return { content: { changed: 0, note: 'They said no, so nothing changed.' } };
    }
    const undo = app.hideRecurring(todo, !show);
    if (!undo) fail('Recurring couldn’t be changed.');
    return { content: { changed: todo.length, [show ? 'shown_again' : 'hidden']: nm, ...(already ? { already: already } : {}), ...(unknown.length ? { not_in_recurring: unknown } : {}),
      note: show ? 'They’re back in Recurring and its yearly total.' : 'They’re out of Recurring and its yearly total. Recurring lists them under Hidden, with Show; one that charges again comes back by itself.' },
      change: { text: (show ? 'Showing ' : 'Hid ') + what + (show ? ' in Recurring again' : ' from Recurring'), undo } };
  };

  // ---- a transaction hidden, when the person asks: a charge Monarch emailed twice, or one deleted in Monarch ----
  // By the ids transactions gives (hidden: true for the hidden ones). Hiding always asks Yes first, naming each one
  // (a duplicate's twin looks the same: the person picks which by its date); putting back doesn't. Undo in the chat.
  tools.hide_transaction = async function (q, ctx) {
    q = q || {};
    if (!app.hideTx || !app.hidden) fail('Transactions can’t be hidden from here.');
    const ids = [...new Set((Array.isArray(q.transaction_ids) ? q.transaction_ids : [q.transaction_ids]).filter(i => typeof i === 'string' && i))];
    if (!ids.length) fail('Give the transactions’ ids (from transactions).');
    if (ids.length > MAX_SET) fail('At most ' + MAX_SET + ' at a time: do them in turns.');
    const back = !!q.put_back, from = back ? app.hidden() : app.view(), byId = new Map(from.map(x => [x.id, x]));
    const list = ids.filter(i => byId.has(i)).map(i => byId.get(i)), missing = ids.filter(i => !byId.has(i));
    if (!list.length) fail(back ? 'None of those are hidden: transactions with hidden: true lists the hidden ones.' : 'None of those are in Money, or they’re hidden already: use the ids transactions gives.');
    const one = x => x.merchant + ' ' + usd(x.amt) + ' on ' + short(x.date);
    const what = list.length === 1 ? one(list[0]) : list.length + ' transactions (' + list.slice(0, 4).map(one).join(', ') + (list.length > 4 ? ' and ' + (list.length - 4) + ' more' : '') + ', ' + usd(list.reduce((a, x) => a + x.amt, 0)) + ' in all)';
    if (!back) {
      const ok = ctx && ctx.confirm ? await ctx.confirm('Hide ' + what + '? It’s left out of every total and list, for everyone who sees Money; Hidden transactions has it, with Put back.', { yes: list.length > 1 ? 'Yes, hide them' : 'Yes, hide it', no: 'No' }) : false;
      if (!ok) return { content: { changed: 0, note: 'They said no, so nothing changed.' } };
    }
    const undo = app.hideTx(list.map(x => x.id), !back);
    if (!undo) fail('Those transactions couldn’t be changed.');
    return { content: { changed: list.length, [back ? 'put_back' : 'hidden']: list.map(x => ({ id: x.id, date: x.date, merchant: x.merchant, amount: x.amt })), ...(missing.length ? { not_found: missing } : {}),
      note: back ? 'They count again, in every total and list.' : 'They’re out of every total and list. Transactions shows a line for the hidden ones, and Settings, Your data, Hidden transactions lists them with Put back.' },
      change: { text: (back ? 'Put back ' : 'Hid ') + what, undo } };
  };

  // ---- a charge Monarch missed, from the reader's Gmail: searched only when asked, added only on Yes ----
  const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n);
  const read = new Map();                   // emails read in this chat: id -> { text, subject, date } (what an addition may come from)
  const PV = window.AllisonOS && window.AllisonOS.ipsy && window.AllisonOS.ipsy.privacy;
  async function mail(path, params) {
    if (PV && !PV.gmail('money')) fail(PV.gmailOff('Money'));
    if (!app.isReader || !app.isReader()) fail('Only ' + (app.reader() || 'the family member who reads Monarch\'s emails') + '\'s phone reads email for Money, so Ipsy can search Gmail only there. Say so.');
    if (!app.getToken() && !(app.renew && await app.renew())) fail('Gmail isn\'t connected in Money on this phone. They can connect it in Money\'s Settings.');
    try { return await app.gmail(path, params); }
    catch (e) { if (e instanceof app.AuthError) fail('Gmail\'s sign-in has run out on this phone. They can sign in again in Money\'s Settings.'); throw e; }
  }
  const head = (m, n) => app.header(m, n.toLowerCase());
  const day = ms => { const d = new Date(+ms); return isNaN(d) ? '' : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  // the amount as the email writes it: 1052.1 is in "$1,052.10", "USD 1052.10", "1,052.10 USD" (a whole one also as "$1,052")
  function amountIn(text, amt) {
    const t = String(text).replace(/(\d),(?=\d{3}\b)/g, '$1'), a = amt.toFixed(2).replace('.', '\\.');
    return new RegExp('(?<![\\d.])' + a + '(?!\\d)').test(t) || (Number.isInteger(amt) && new RegExp('\\$\\s?' + amt + '(?![\\d.,])').test(t));
  }
  const usd = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  Object.assign(tools, {
    async search_gmail(q) {
      const query = clip(q.query, 300); if (!query) fail('Give a Gmail search.');
      const max = Math.max(1, Math.min(25, Number.isInteger(q.max) ? q.max : 10));
      const r = await mail('/messages', { q: query + ' -in:chats -in:spam -in:trash', maxResults: max });
      const emails = [];
      for (const m of (r && r.messages || []).slice(0, max)) {
        const msg = await mail('/messages/' + m.id, { format: 'metadata' });
        emails.push({ message_id: m.id, from: head(msg, 'From'), subject: head(msg, 'Subject'), date: day(msg.internalDate), snippet: clip(msg.snippet, 200) });
      }
      return { content: { found: emails.length, ...(r && r.resultSizeEstimate > emails.length ? { more: true } : {}), emails } };
    },
    // Links are shown as their site only (an email's links can carry one-tap actions), as in Orders.
    async read_email(q) {
      const id = clip(q.message_id, 40); if (!/^[0-9a-zA-Z_-]+$/.test(id)) fail('That isn\'t a message id.');
      const msg = await mail('/messages/' + id, { format: 'full' });
      const { html, text } = app.bodies(msg.payload);
      const fromHtml = html ? app.htmlText(html) : '';
      const body = (fromHtml && fromHtml.length > text.length * 1.2 ? fromHtml : (text || fromHtml))
        .replace(/https?:\/\/([^\s/?#]+)\S*/g, (u, host) => '[link to ' + host.replace(/^www\./, '') + ']').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      const subject = head(msg, 'Subject'), date = day(msg.internalDate);
      read.set(id, { text: body + ' ' + subject, subject, date });
      return { content: { message_id: id, from: head(msg, 'From'), subject, date, text: body.slice(0, 20000) + (body.length > 20000 ? '\n[the rest of the email is cut off]' : '') } };
    },
    async add_transaction(q, ctx) {
      const id = clip(q.message_id, 40), mail0 = read.get(id);
      if (!mail0) fail('Read the email first (read_email): a transaction is only added from an email read in this chat.');
      if (!app.isReader || !app.isReader()) fail('Only the reader\'s phone can add to Money.');
      const amt = Math.round(Number(q.amount) * 100) / 100;
      if (!(amt > 0 && amt < 1e6)) fail('amount must be the charge, more than 0.');
      if (!amountIn(mail0.text, amt)) fail(usd(amt) + ' isn\'t written in that email, so it can\'t be added. Use the amount exactly as the email states it.');
      const dir = q.direction === 'in' ? 'in' : 'out';
      if (!isDay(q.date)) fail('date must be YYYY-MM-DD: the day of the charge (the booking or purchase date the email gives).');
      if (q.date > app.today()) fail('That date is still to come: a charge is added on the day it was made.');
      if (q.date < C.keepFrom(app.today()) + '-01') fail('Money keeps five years: that date is older.');
      const merchant = clip(q.merchant, 120); if (!merchant) fail('Give the merchant (who was paid).');
      const last4 = /^\d{4}$/.test(String(q.card_last4 || '')) && mail0.text.includes(q.card_last4) ? String(q.card_last4) : '';
      const all = app.raw(), x = { id: 'e:' + id + ':' + Math.round(amt * 100), at: Date.parse(q.date + 'T12:00:00'), date: q.date, amt, dir, merchant, account: '', last4, cat: '', emoji: '', mid: '', src: 'email', min: null };
      if (all.some(t => t.id === x.id)) fail('That charge from this email is in Money already.');
      const twin = all.find(t => C.sameCharge(t, x));
      if (twin) fail('Money already has ' + usd(twin.amt) + ' at ' + twin.merchant + ' on ' + twin.date + (twin.src === 'email' ? ' (added from an email)' : ' (from Monarch)') + (C.txHidden(twin, app.settings()) ? ', hidden by the family (hide_transaction with put_back brings it back)' : '') + ', which looks like the same charge, so nothing was added. Say so.');
      if (last4) { const same = all.find(t => t.last4 === last4 && t.account); if (same) x.account = same.account; }
      const cat = clip(q.category, 60);
      if (cat) { const c = C.categories(app.view()).find(k => low(k.name) === low(cat)); if (c) { x.cat = c.name; x.emoji = c.emoji || ''; } }
      const what = merchant + ', ' + usd(amt) + (dir === 'in' ? ' in' : '') + ' on ' + short(q.date) + (last4 ? ', card ···' + last4 : '') + (x.cat ? ', ' + x.cat : '');
      const ok = ctx && ctx.confirm ? await ctx.confirm('Add this to Money? ' + what + '. From the email “' + clip(mail0.subject, 80) + '” (' + short(mail0.date) + '). It counts in your totals, and everyone who sees Money sees it.', { yes: 'Yes, add it', no: 'No' }) : false;
      if (!ok) return { content: { added: false, note: 'They said no, so nothing was added.' } };
      app.addTx(x);
      return { content: { added: true, transaction: { date: x.date, merchant, amount: amt, direction: dir, card: last4 ? '···' + last4 : 'not known', category: x.cat || 'none' } },
        change: { text: 'Added ' + what, undo: () => app.removeTx(x.id) } };
    },
  });

  const LABELS = {
    transactions: i => 'Looking at your transactions' + (i.merchant ? ' at ' + i.merchant : i.category ? ' in ' + i.category : '') + (isDay(i.from) && isDay(i.to) ? ', ' + short(i.from < i.to ? i.from : i.to) + ' – ' + short(i.from < i.to ? i.to : i.from) : ''),
    totals: i => 'Adding up by ' + (i.by || 'category'),
    recurring: () => 'Looking at what repeats',
    hide_recurring: i => (i.show_again ? 'Showing ' : 'Hiding ') + (Array.isArray(i.merchants) && i.merchants.length === 1 ? String(i.merchants[0]).slice(0, 40) : 'subscriptions') + (i.show_again ? ' again' : ''),
    cards: () => 'Looking at your cards and cash back',
    context: () => 'Looking at Money',
    search_gmail: () => 'Searching your email', read_email: () => 'Reading an email', add_transaction: () => 'Adding a transaction',
    set_card: i => 'Changing the card' + (i.card ? ' to ' + String(i.card).slice(0, 40) : ''),
    hide_transaction: i => (i.put_back ? 'Putting back ' : 'Hiding ') + (Array.isArray(i.transaction_ids) && i.transaction_ids.length > 1 ? 'transactions' : 'a transaction'),
  };
  return {
    tools,
    label: (name, input) => (LABELS[name] || (() => ''))(input || {}),
    context() { let s = ''; try { s = app.screen(); } catch {} return s ? 'On screen: ' + s + '.' : ''; },
    intro: 'Hi, I’m Ipsy! Ask me where your money goes: a merchant, a category, a card, or how a month compares.',
    placeholder: 'Ask Ipsy about your spending',
    suggestions: ['What did we spend at Costco this month?', 'What are our biggest categories this year?', 'Which subscriptions could we cut?', 'Are we using the right card for online shopping?'],
    consent: 'Your question and only the transactions Ipsy needs go to Claude, by Anthropic, through aOS; Anthropic doesn’t train on it. Ipsy has no web search and isn’t a financial adviser. On the phone that reads Monarch’s emails, when you ask, it can search your Gmail for a charge Monarch missed, and adds one only when you say Yes. Ask, and it puts transactions on the right card, hides a charge Monarch sent twice, or hides a subscription you stopped from Recurring (with Undo).',
  };
};
