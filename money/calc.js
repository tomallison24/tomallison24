"use strict";
// Money's sums: folding transactions together, cards and their rewards, what
// repeats, a month against the ones before, and where you could save. Pure
// functions, no page, so they can be tested in Node (money/scripts/calc-test.mjs);
// app.js draws the result and writes the words.
//
// A transaction (parse.js): { id, at, date 'YYYY-MM-DD', amt (always positive),
// dir 'out' | 'in', merchant, account, last4, cat, emoji, mid, src 'alert' |
// 'summary', min? }. Monarch emails only what is over the amount set in its
// notification settings, and that amount is in each alert's own words (min), so
// a month from before it was lowered only holds the big ones: comparisons with
// such a month count only what is over that amount on both sides (likeForLike).
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const r2 = n => Math.round(n * 100) / 100;
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const ymOf = date => String(date).slice(0, 7);
  const ymAdd = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const daysIn = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
  const dayNo = date => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5);
  const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const okTx = x => x && typeof x.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') && typeof x.amt === 'number' && isFinite(x.amt) && x.amt >= 0 && (x.dir === 'in' || x.dir === 'out') && typeof x.merchant === 'string';

  // ---------------------------------------------------------------------
  // Folding in what was read. The same transaction can come twice: as its own
  // alert and in a summary (which has no account), or as two alerts with the
  // same Monarch id. The alert wins: it says which card.
  // One Ipsy found in another email and the person added (src 'email', money/ipsy-tools.js) gives way
  // to Monarch's, when Monarch emails it after all: the same amount, in or out, within three days, on
  // the same card if both say (the merchant's name is the email's own, so it isn't compared).
  // ---------------------------------------------------------------------
  const sameTx = (a, b) => a.dir === b.dir && Math.abs(a.amt - b.amt) < 0.005 && norm(a.merchant) === norm(b.merchant) && Math.abs(a.at - b.at) <= 2 * 864e5;
  const sameCharge = (a, b) => a.dir === b.dir && Math.abs(a.amt - b.amt) < 0.005 && Math.abs(dayNo(a.date) - dayNo(b.date)) <= 3 && (!a.last4 || !b.last4 || a.last4 === b.last4);
  function merge(list, items) {
    const out = list.filter(okTx).slice(), byId = new Map(out.map(x => [x.id, x]));
    let added = 0;
    for (const it of items) {
      if (!okTx(it) || byId.has(it.id)) continue;
      if (it.mid && out.some(x => x.mid === it.mid)) continue;
      if (it.src === 'summary' && out.some(x => x.src === 'alert' && sameTx(x, it))) continue;
      if (it.src === 'email' && out.some(x => x.src !== 'email' && sameCharge(x, it))) continue;
      if (it.src === 'alert') {
        const dup = out.findIndex(x => x.src === 'summary' && sameTx(x, it));
        if (dup >= 0) { byId.delete(out[dup].id); out.splice(dup, 1); added--; }
      }
      if (it.src !== 'email') {
        const found = out.findIndex(x => x.src === 'email' && sameCharge(x, it));
        if (found >= 0) { byId.delete(out[found].id); out.splice(found, 1); added--; }
      }
      out.push(it); byId.set(it.id, it); added++;
    }
    out.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
    return { list: out, added: Math.max(0, added) };
  }

  // ---------------------------------------------------------------------
  // Cards and accounts. A card is known by its name, whatever its number: a
  // replaced card (Robinhood's **1111, then **9876) is still the same card.
  // A summary's transactions name no account: each takes the one its
  // merchant's own alerts nearly always used, marked as a guess.
  // ---------------------------------------------------------------------
  const cardKey = name => norm(name);
  const isCard = name => /\b(card|visa|mastercard|amex|american express|discover|signature|rewards|credit)\b/i.test(name || '');
  function accounts(txs) {
    const byMerchant = new Map();
    for (const x of txs) if (x.account) {
      const k = norm(x.merchant), m = byMerchant.get(k) || new Map();
      m.set(x.account, (m.get(x.account) || 0) + 1); byMerchant.set(k, m);
    }
    const guess = new Map();
    byMerchant.forEach((m, k) => {
      const all = [...m.values()].reduce((a, b) => a + b, 0), top = [...m].sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] / all >= 0.8) guess.set(k, top[0]);
    });
    // a card picked for it (pickCards, below): Bank of America's own alert is proof, and the one card (ONE_CARD) is the family's word; the rest are guesses
    return x => x.account ? { name: x.account, guess: false } : x.pick ? { name: x.pick.name, guess: x.pick.via !== 'bank' && x.pick.via !== 'set', via: x.pick.via }
      : guess.has(norm(x.merchant)) ? { name: guess.get(norm(x.merchant)), guess: true, via: 'usual' } : { name: '', guess: false };
  }

  // ---------------------------------------------------------------------
  // Which card a summary's charge went on (Monarch's summaries never say). The family puts nearly
  // everything on one card (the default: Robinhood's, unless Settings says another), and Bank of
  // America emails each charge on its cards (parse.js, parseBank). So, on the reader's phone,
  // each charge is matched with Bank of America's alert for it (matchBank), and the match is kept on
  // the transaction (bk), which goes to the family with it; then, on every phone (pickCards):
  //   1. the card Monarch named, or the one the family fixed by hand (edited), as it is;
  //   2. matched to a Bank of America alert: that Bank of America card;
  //   3. a merchant whose own alerts nearly always went on one account (80%, as accounts): that
  //      one (the mortgage from checking) - unless it's a Bank of America card and its alerts were
  //      on by then: with no alert, it wasn't Bank of America;
  //   4. else the default card.
  // From ONE_CARD on, the family puts everything on the default card: a charge with no card goes on it
  // (via 'set', not a guess), whatever card the merchant used to go on. What says otherwise still counts:
  // the card Monarch or the family named, a Bank of America alert, and a merchant usually paid from a
  // bank account (the mortgage: 3, a guess).
  // A restaurant's or a cafe's charge settles at more than Bank of America alerted (the tip), a gas
  // pump's or a hotel's at another amount than its hold, and the merchant's name is the bank's own
  // ("TST* COTTON EXCH" for The Cotton Exchange): so a match is the same amount, or the same
  // merchant with a tip's worth more (or a hold's other amount), or, where tips are, a tip's worth
  // more within three days. Each alert matches one charge, the best pairs first.
  // ---------------------------------------------------------------------
  const STOP = new Set(['the', 'and', 'inc', 'llc', 'ltd', 'corp', 'company', 'store', 'stores', 'shop', 'restaurant', 'cafe', 'bar', 'grill', 'kitchen', 'tst', 'pos', 'paypal', 'www', 'com', 'usa', 'pending', 'purchase']);
  const words = s => norm(s).split(' ').filter(w => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w));
  // Monarch's name for a merchant and the bank's: a word in common (or one the start of the other: EXCH, Exchange), else one name in the other
  function sameName(a, b) {
    const A = words(a), B = words(b);
    if (A.some(w => B.some(v => w === v || (w.length >= 4 && v.length >= 4 && (w.startsWith(v) || v.startsWith(w)))))) return true;
    const x = norm(a).replace(/ /g, ''), y = norm(b).replace(/ /g, '');
    return x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x));
  }
  const TIPPED = /restaurant|bar|coffee|cafe|food|dining|drink|takeout|delivery|fast food|gas|fuel|charging|parking|taxi|ride|travel|hotel|lodging|personal care|hair|salon|spa|beauty|entertainment/i;
  const HOLD = /gas|fuel|charging|hotel|lodging|car rental|rental car|parking|travel/i;
  // How well a charge (x, Monarch's) and an alert (c, the bank's) go together: 0 when they don't.
  function pairScore(x, c) {
    if (x.dir !== c.dir) return 0;
    const dd = dayNo(x.date) - dayNo(c.date);   // Monarch's comes when the charge posts: a day or a few after the alert
    if (dd < -1 || dd > 6) return 0;
    const name = sameName(x.merchant, c.merchant), diff = x.amt - c.amt, near = Math.abs(dd);
    if (Math.abs(diff) < 0.005) return name ? 100 - near : dd <= 4 ? 90 - near : 0;
    if (x.dir !== 'out') return 0;
    const tip = diff > 0 && x.amt <= c.amt * 1.35 + 2;   // a tip, or a fee added after the card was swiped
    if (name && tip) return 80 - near;
    if (name && ((x.amt >= c.amt * 0.25 && x.amt <= c.amt * 4 + 5) || HOLD.test(x.cat || ''))) return 60 - near;   // a hold that settled at another amount
    if (tip && dd <= 3 && TIPPED.test(x.cat || '')) return 40 - near;   // renamed, with a tip: only where people tip
    return 0;
  }
  // The reader's phone: each transaction from a day an alert could be for, matched with the best alert
  // left (or none). Map id -> { l4, mer, amt, date, card } | null. Charges on an account Monarch named
  // take part (Bank of America's own use up their alert), save those on another card, which can't be
  // Bank of America's. bankCards: the names of the family's Bank of America cards.
  function matchBank(txs, bank, bankCards = []) {
    const out = new Map(), alerts = (bank || []).filter(c => c && c.date && isFinite(c.amt));
    if (!alerts.length) return out;
    const from = alerts.reduce((a, c) => Math.min(a, dayNo(c.date)), Infinity) - 1, to = alerts.reduce((a, c) => Math.max(a, dayNo(c.date)), -Infinity) + 6;
    const theirs = new Set(bankCards.map(cardKey)), own = x => !x.account || theirs.has(cardKey(x.account)) || isBofa(x.account);
    const pool = txs.filter(x => { const d = dayNo(x.date); return d >= from && d <= to && own(x); });
    const pairs = [];
    for (const x of pool) { out.set(x.id, null); for (const c of alerts) { const sc = pairScore(x, c); if (sc > 0) pairs.push([sc, x, c]); } }
    pairs.sort((a, b) => b[0] - a[0] || Math.abs(dayNo(a[1].date) - dayNo(a[2].date)) - Math.abs(dayNo(b[1].date) - dayNo(b[2].date)));
    const usedA = new Set();
    for (const [, x, c] of pairs) {
      if (out.get(x.id) || usedA.has(c.id)) continue;
      usedA.add(c.id);
      out.set(x.id, { l4: c.last4 || '', mer: String(c.merchant || '').slice(0, 120), amt: c.amt, date: c.date, card: c.card === 'debit' ? 'debit' : 'credit' });
    }
    return out;
  }
  const isBofa = name => /bank of america|\bbofa\b|customized cash|bankamericard/i.test(name || '');
  // The card the family's charges go on when nothing says otherwise: Settings' (cardDefault: a name, or
  // 'off' for none), else the Robinhood card Monarch's alerts name. { name, last4 } or null.
  function defaultCard(txs, settings) {
    const set = settings && settings.cardDefault, cards = cardList(txs);
    if (set === 'off') return null;
    if (set) return cards.find(c => cardKey(c.name) === cardKey(set)) || { name: set, last4: '' };
    return cards.find(c => /robinhood/i.test(c.name) && isCard(c.name)) || null;
  }
  const ONE_CARD = '2026-12-30';   // the day the owner moved everything onto the default card
  // Every phone: a card picked for each charge Monarch didn't name one for (pick: { name, last4, via:
  // 'bank' | 'set' | 'usual' | 'default' }), in the order above. bankFrom: the day Bank of America's alerts
  // started ('' before then: no alert proves nothing).
  function pickCards(txs, settings, bankFrom) {
    if (!txs.some(x => !x.account)) return txs;
    const cards = cardList(txs), dflt = defaultCard(txs, settings), usual = accounts(txs);
    const bofaCard = bk => {
      const k = bk.l4 && cards.find(c => c.last4 === bk.l4);
      if (k) return k;
      const b = cards.find(c => isBofa(c.name) && (bk.card === 'debit' ? !isCard(c.name) : isCard(c.name)));
      return b || { name: bk.card === 'debit' ? 'Bank of America checking' : 'Bank of America card', last4: bk.l4 || '' };
    };
    return txs.map(x => {
      if (x.account) return x;
      let pick = null;
      if (x.bk) { const c = bofaCard(x.bk); pick = { name: c.name, last4: x.bk.l4 || c.last4, via: 'bank' }; }
      else if (x.dir === 'out') {
        const u = usual(x), checked = bankFrom && x.date >= bankFrom;
        if (dflt && x.date >= ONE_CARD && !(u.name && !creditCard(u.name, settings))) pick = { name: dflt.name, last4: dflt.last4, via: 'set' };
        else if (u.name && !(checked && isBofa(u.name) && isCard(u.name))) { const c = cards.find(k => cardKey(k.name) === cardKey(u.name)); pick = { name: u.name, last4: (c && c.last4) || '', via: 'usual' }; }
        else if (dflt) pick = { name: dflt.name, last4: dflt.last4, via: 'default' };
      }
      return pick ? Object.assign({}, x, { pick }) : x;
    });
  }

  // ---------------------------------------------------------------------
  // Rewards. Each card's rule: { base: % on everything, online: % on online
  // shopping, grocery: % at grocery stores and wholesale clubs, cap: $ a quarter
  // the online and grocery rates are paid on (0: no cap), then base }. A card
  // with no rule earns nothing here and says "not set" (its rate is the
  // family's to enter, in Settings). The rules start from what the owner asked for:
  // Robinhood 3% on everything, Bank of America's Customized Cash 6% on online
  // shopping (and BofA's 2% at grocery stores and wholesale clubs, 1% else,
  // the bonus on the first $2,500 a quarter: change it in Settings if yours differs).
  // ---------------------------------------------------------------------
  const DEFAULT_RULES = [
    { match: 'robinhood', base: 3, online: 0, grocery: 0, cap: 0 },
    { match: 'customized cash', base: 1, online: 6, grocery: 2, cap: 2500 },
  ];
  const ONLINE = ['Amazon', 'Etsy', 'eBay', 'Wayfair', 'Chewy', 'Temu', 'Shein', 'Zappos'];
  const WHOLESALE = ['Costco', 'Sam\'s Club', 'BJ\'s', 'BJs Wholesale'];
  const GROCERY_CATS = ['groceries', 'grocery'];
  function ruleFor(name, settings) {
    const key = cardKey(name), own = settings && settings.cards && settings.cards[key];
    if (own) return own.off ? null : own;
    const d = DEFAULT_RULES.find(r => key.includes(r.match));
    return d ? { base: d.base, online: d.online, grocery: d.grocery, cap: d.cap } : null;
  }
  const onlineList = settings => (settings && Array.isArray(settings.online) ? settings.online : ONLINE).map(norm).filter(Boolean);
  function kindOf(x, settings) {
    const m = norm(x.merchant), on = onlineList(settings);
    if (on.some(o => m === o || m.startsWith(o + ' ') || m.endsWith(' ' + o))) return 'online';
    if (GROCERY_CATS.includes(norm(x.cat)) || WHOLESALE.map(norm).some(w => m === w || m.startsWith(w + ' '))) return 'grocery';
    return 'base';
  }
  const rateOf = (rule, kind) => !rule ? null : kind === 'online' && rule.online > rule.base ? rule.online : kind === 'grocery' && rule.grocery > rule.base ? rule.grocery : rule.base;
  const quarter = date => date.slice(0, 4) + 'Q' + (((+date.slice(5, 7)) - 1) / 3 | 0);
  // What each spend earned: Map id -> { card, rate, earned, kind, capped }. Oldest first, for the caps.
  function rewards(txs, settings) {
    const acct = accounts(txs), out = new Map(), used = new Map();
    for (const x of [...txs].filter(t => t.dir === 'out').sort((a, b) => a.at - b.at)) {
      const a = acct(x); if (!a.name) continue;
      const rule = ruleFor(a.name, settings);
      if (!rule) { out.set(x.id, { card: a.name, guess: a.guess, rate: null, earned: 0, kind: kindOf(x, settings) }); continue; }
      const kind = kindOf(x, settings);
      let rate = rateOf(rule, kind), capped = false, earned = x.amt * rate / 100;
      if (rate !== rule.base && rule.cap > 0) {
        const k = cardKey(a.name) + '|' + quarter(x.date), before = used.get(k) || 0, room = Math.max(0, rule.cap - before);
        used.set(k, before + x.amt);
        if (x.amt > room) { capped = true; earned = (room * rate + (x.amt - room) * rule.base) / 100; if (!room) rate = rule.base; }
      }
      out.set(x.id, { card: a.name, guess: a.guess, rate, earned: r2(earned), kind, capped });
    }
    return out;
  }
  // The card that pays most for one spend, among the family's cards with a rule (caps aside).
  function best(x, cards, settings) {
    const kind = kindOf(x, settings);
    let top = null;
    for (const c of cards) { const r = rateOf(ruleFor(c, settings), kind); if (r != null && (!top || r > top.rate)) top = { card: c, rate: r }; }
    return top && Object.assign(top, { kind });
  }
  // Rewards a month, per card: [{ ym, cards: { name: earned }, total }], oldest first.
  function rewardMonths(txs, settings, lastYm, n) {
    const rw = rewards(txs, settings), months = [];
    for (let i = n - 1; i >= 0; i--) months.push({ ym: ymAdd(lastYm, -i), cards: {}, total: 0 });
    const at = new Map(months.map(m => [m.ym, m]));
    for (const x of txs) {
      const r = rw.get(x.id), m = at.get(ymOf(x.date));
      if (!r || !m || r.rate == null) continue;
      m.cards[r.card] = r2((m.cards[r.card] || 0) + r.earned); m.total = r2(m.total + r.earned);
    }
    return months;
  }
  // Spending by card in a month: [{ card, spent, n, earned, rate (null: not set), guessed }], biggest first.
  function byCard(txs, ym, settings) {
    const rw = rewards(txs, settings), acct = accounts(txs), m = new Map();
    for (const x of txs) {
      if (x.dir !== 'out' || ymOf(x.date) !== ym) continue;
      const a = acct(x), name = a.name || '', c = m.get(name) || { card: name, spent: 0, n: 0, earned: 0, guessed: 0, card_: isCard(name) };
      c.spent = r2(c.spent + x.amt); c.n++; if (a.guess) c.guessed++;
      const r = rw.get(x.id); if (r && r.rate != null) c.earned = r2(c.earned + r.earned);
      m.set(name, c);
    }
    return [...m.values()].map(c => { const rule = c.card ? ruleFor(c.card, settings) : null; return { card: c.card, spent: c.spent, n: c.n, earned: c.earned, guessed: c.guessed, isCard: c.card_, rule }; })
      .sort((a, b) => (!a.card) - (!b.card) || b.spent - a.spent);
  }
  // Credit cards only, for a month: what went on each card (a bank account's spending, such as a mortgage
  // or bills paid from checking, and a summary's charge with no card known, are left out), and what
  // came back on them (refunds). { cards: [{ card, spent, n, guessed, back }], spent, n, back, left: { n, spent } }.
  const creditCard = (name, settings) => !!name && (isCard(name) || !!ruleFor(name, settings));
  function creditCards(txs, ym, settings) {
    const acct = accounts(txs), m = new Map(), left = { n: 0, spent: 0 };
    for (const x of txs) {
      if (ymOf(x.date) !== ym) continue;
      const a = acct(x);
      if (!creditCard(a.name, settings)) { if (x.dir === 'out') { left.n++; left.spent = r2(left.spent + x.amt); } continue; }
      const c = m.get(cardKey(a.name)) || { card: a.name, spent: 0, n: 0, guessed: 0, back: 0 };
      if (x.dir === 'out') { c.spent = r2(c.spent + x.amt); c.n++; if (a.guess) c.guessed++; } else c.back = r2(c.back + x.amt);
      m.set(cardKey(a.name), c);
    }
    const cards = [...m.values()].sort((a, b) => b.spent - a.spent);
    return { cards, spent: r2(cards.reduce((t, c) => t + c.spent, 0)), n: cards.reduce((t, c) => t + c.n, 0), back: r2(cards.reduce((t, c) => t + c.back, 0)), left };
  }
  // What Credit cards leaves out of a month (its left), charge by charge: unknown, those with no card known (to put on
  // one: Credit cards' Not counted), and bank, those on an account that isn't a credit card (the mortgage from checking).
  function uncounted(txs, ym, settings) {
    const acct = accounts(txs), unknown = [], bank = [];
    for (const x of txs) {
      if (x.dir !== 'out' || ymOf(x.date) !== ym) continue;
      const a = acct(x);
      if (!creditCard(a.name, settings)) (a.name ? bank : unknown).push(x);
    }
    return { unknown, bank };
  }
  // The family's credit cards (cardList's, each with its usual last 4) that count on Credit cards: the only ones Not
  // counted offers, so a charge put on one is counted, with its cash back.
  const creditList = (txs, settings) => cardList(txs).filter(c => creditCard(c.name, settings));
  // Rewards you missed: spends where another of your cards pays more, grouped by
  // the card used, the card to use and the kind of spend, over the months given.
  function missed(txs, settings, fromYm, toYm) {
    const rw = rewards(txs, settings), cards = [...new Set([...rw.values()].map(r => r.card))].filter(c => ruleFor(c, settings));
    const g = new Map();
    for (const x of txs) {
      const ym = ymOf(x.date), r = rw.get(x.id);
      if (x.dir !== 'out' || ym < fromYm || ym > toYm || !r) continue;
      const b = best(x, cards, settings);
      if (!b || b.card === r.card || r.rate == null || b.rate <= r.rate) continue;
      const k = r.card + '|' + b.card + '|' + b.kind, e = g.get(k) || { from: r.card, to: b.card, kind: b.kind, rate: b.rate, fromRate: r.rate, spent: 0, more: 0, n: 0 };
      e.spent = r2(e.spent + x.amt); e.more = r2(e.more + x.amt * (b.rate - r.rate) / 100); e.n++;
      g.set(k, e);
    }
    return [...g.values()].filter(e => e.more >= 1).sort((a, b) => b.more - a.more);
  }

  // ---------------------------------------------------------------------
  // What repeats: rules find it, Claude makes sure the list is clean.
  //   The rules (ruleFinds): the same merchant on a steady rhythm (weekly to yearly), three days or more,
  //   and either about the same amount each time (a subscription) or in a bill's category (a utility, insurance,
  //   rent, a loan, childcare: amounts that move). So Amazon most months, at a different amount each
  //   time, isn't one. They work with no AI at all.
  //   Claude (POST recurring, functions/money/api) gets the rules' finds and every other merchant charged on
  //   two days or more in the last 25 months, and says which really recur (rai, in the family's shared
  //   settings: { at, list: [{ m: norm(merchant), n, every, kind, why }], no: [the rules' finds it said
  //   aren't], seen: [every merchant it was shown] }): a find it said no to goes; one it added (a utility
  //   whose amount moves, a yearly charge) comes in; its rhythm and kind win. A find it hasn't seen yet
  //   shows (checked: false) until it next looks.
  //   The numbers (the usual amount, a year of it, the last charge, still going) always come from the
  //   transactions, here: a new charge counts at once, and nothing Claude says is a number.
  // ---------------------------------------------------------------------
  const RHYTHMS = [['weekly', 7, 1.5, 52], ['every 2 weeks', 14, 2.5, 26], ['monthly', 30.4, 4, 12], ['every 3 months', 91, 10, 4], ['every 6 months', 182, 15, 2], ['yearly', 365, 20, 1]];
  const RECUR_KINDS = ['subscription', 'bill', 'utility', 'insurance', 'loan', 'membership', 'childcare', 'other'];
  const RECUR_DAYS = 760, RECUR_MERCHANTS = 200, RECUR_CHARGES = 24;
  const BILL_CATS = /util|electric|gas & electric|water|internet|cable|phone|mobile|insurance|rent|mortgage|loan|child ?care|daycare|tuition|school|hoa|tax/i;
  // one a day at most (a bill paid in two goes on the same day counts once)
  function byDayOf(list) {
    const days = [], amts = [], dates = [];
    for (const x of [...list].sort((a, b) => a.at - b.at)) {
      const d = dayNo(x.date);
      if (days.length && days[days.length - 1] === d) { amts[amts.length - 1] = r2(amts[amts.length - 1] + x.amt); continue; }
      days.push(d); amts.push(x.amt); dates.push(x.date);
    }
    return { days, amts, dates };
  }
  function spendByMerchant(txs, today) {
    const t = dayNo(today), g = new Map();
    for (const x of txs) if (x.dir === 'out' && t - dayNo(x.date) <= RECUR_DAYS) { const k = norm(x.merchant); if (k) (g.get(k) || g.set(k, []).get(k)).push(x); }
    return g;
  }
  // a merchant's line in Recurring, its numbers from its own charges
  function recurLine(list, rh, t, extra) {
    const { days, amts } = byDayOf(list), recent = amts.slice(-6), amt = median(recent);
    const last = list.reduce((a, x) => x.at > a.at ? x : a), since = t - days[days.length - 1];
    return Object.assign({ merchant: last.merchant, cat: last.cat, emoji: last.emoji, every: rh[0], kind: '', why: '', amt: r2(amt),
      varies: Math.max(...recent) - Math.min(...recent) > Math.max(2, amt * 0.1), yearly: r2(amt * rh[3]), n: days.length,
      last: last.date, active: since <= rh[1] * 1.8 + rh[2] }, extra);
  }
  // The rules' finds: Map norm(merchant) -> its rhythm
  function ruleFinds(g) {
    const out = new Map();
    g.forEach((list, k) => {
      const { days, amts } = byDayOf(list);
      if (days.length < 3) return;
      const gaps = days.slice(1).map((d, i) => d - days[i]), gap = median(gaps);
      const rh = RHYTHMS.find(([, len, tol]) => Math.abs(gap - len) <= tol);
      if (!rh) return;
      if (gaps.filter(x => Math.abs(x - rh[1]) <= rh[2] * 1.6).length / gaps.length < 0.8) return;   // once more in one month isn't a bill
      const recent = amts.slice(-6), mid = median(recent), cat = list[list.length - 1].cat || '';
      const same = recent.filter(a => Math.abs(a - mid) <= Math.max(1, mid * 0.05)).length / recent.length;
      if (same < 0.75 && !BILL_CATS.test(cat)) return;   // a different amount each time, and not a bill: a habit
      out.set(k, rh);
    });
    return out;
  }
  // What the phone sends Claude: { today, merchants: [{ name, cat, rule (the rules found it), charges: [[date, amount], ...] }] },
  // the rules' finds first, then the merchants charged most often.
  function recurInput(txs, today) {
    const g = spendByMerchant(txs, today), finds = ruleFinds(g), out = [];
    g.forEach((list, k) => {
      const b = byDayOf(list); if (b.days.length < 2) return;
      const last = list.reduce((a, x) => x.at > a.at ? x : a);
      out.push({ name: last.merchant, cat: last.cat || '', rule: finds.has(k), charges: b.dates.map((d, i) => [d, b.amts[i]]).slice(-RECUR_CHARGES), n: b.days.length });
    });
    out.sort((a, b) => b.rule - a.rule || b.n - a.n || a.name.localeCompare(b.name));
    return { today, merchants: out.slice(0, RECUR_MERCHANTS).map(({ n, ...m }) => m) };
  }
  // The list Recurring shows: the rules' finds, cleaned by Claude when it has looked (checked: true).
  function recurring(txs, today, settings) {
    const t = dayNo(today), g = spendByMerchant(txs, today), finds = ruleFinds(g), rai = settings && settings.rai;
    const ai = new Map(rai && Array.isArray(rai.list) ? rai.list.map(i => [i.m, i]) : []), no = new Set((rai && rai.no) || []), out = [];
    finds.forEach((rh, k) => {
      if (no.has(k)) return;
      const it = ai.get(k), r = it && RHYTHMS.find(x => x[0] === it.every);
      out.push(recurLine(g.get(k), r || rh, t, it ? { kind: RECUR_KINDS.includes(it.kind) ? it.kind : 'other', why: it.why || '', checked: true } : { checked: false }));
    });
    ai.forEach((it, k) => {
      const r = RHYTHMS.find(x => x[0] === it.every);
      if (finds.has(k) || !g.has(k) || !r) return;
      out.push(recurLine(g.get(k), r, t, { kind: RECUR_KINDS.includes(it.kind) ? it.kind : 'other', why: it.why || '', checked: true }));
    });
    return out.sort((a, b) => b.active - a.active || b.yearly - a.yearly);
  }
  // Ask Claude again: never looked, a week since, or (a day after the last look at least) a new find of the
  // rules' it hasn't seen. Not every merchant charged twice: that's most weeks, and the weekly look has them.
  function recurStale(txs, today, settings, now) {
    const rai = settings && settings.rai;
    if (!rai || !rai.at) return true;
    if (now - rai.at > 7 * 864e5) return true;
    if (now - rai.at < 864e5) return false;   // a day at least between looks
    const seen = new Set(rai.seen || []);
    return recurInput(txs, today).merchants.some(m => m.rule && !seen.has(norm(m.name)));
  }

  // What repeats that the family hid (a subscription they stopped: the helper's hide_recurring, Recurring's Show):
  // rhide { [norm(merchant)]: { h: 1 hidden | 0 shown again, last: its last charge when hidden, n: its name, at } }.
  // A hidden one comes back by itself once it charges again (a charge after last): a subscription that
  // started again, or was never stopped, isn't kept out of sight.
  const RHIDE_MAX = 200;
  function isHidden(r, settings) {
    const h = settings && settings.rhide && settings.rhide[norm(r.merchant)];
    return !!(h && h.h && r.last <= (h.last || ''));
  }
  function setHide(rhide, r, on, at) {
    const o = Object.assign({}, rhide || {}, { [norm(r.merchant)]: { h: on ? 1 : 0, last: r.last, n: String(r.merchant).slice(0, 120), at } });
    return Object.fromEntries(Object.entries(o).sort((x, y) => (x[1].at || 0) - (y[1].at || 0)).slice(-RHIDE_MAX));
  }

  // ---------------------------------------------------------------------
  // A month: what went out and came in, by category, merchant and card; how
  // it compares with the three months before; and where you could save.
  // ---------------------------------------------------------------------
  // Monarch's alert threshold for a month and direction: the highest one its alerts said that month,
  // else the last one before it. 0 when no alert said (every transaction was emailed, as far as anyone knows).
  function minFor(txs, ym, dir) {
    const said = txs.filter(x => x.dir === dir && x.min != null && isFinite(x.min)).sort((a, b) => a.at - b.at);
    const inMonth = said.filter(x => ymOf(x.date) === ym);
    if (inMonth.length) return Math.max(...inMonth.map(x => x.min));
    const before = said.filter(x => ymOf(x.date) < ym);
    if (before.length) return before[before.length - 1].min;
    // a month before any alert said: the first threshold heard of, if the month has anything at all
    return said.length && txs.some(x => ymOf(x.date) === ym) ? said[0].min : 0;
  }
  // Money in that is a refund: a store's or a bill's money coming back, which Monarch keeps in the category it was
  // spent in (Shopping). It comes off what was spent there, in the month it arrives. Money in under one of the
  // categories for income or for moving money (Paychecks, Interest, Other Income, Transfer), or under none, isn't one.
  const NOT_REFUND = /paycheck|payroll|salary|\bwages?\b|\bbonus\b|income|\binterest\b|dividend|transfer|credit card payment|tax refund|cash ?back|\brewards?\b|balance adjustment|uncategori[sz]ed/i;
  const isRefund = x => x.dir === 'in' && !!x.cat && !NOT_REFUND.test(x.cat);
  // What a transaction adds to what was spent: a charge its amount, a refund its amount off, other money in nothing.
  const spend = x => x.dir === 'out' ? x.amt : isRefund(x) ? -x.amt : 0;
  // Bills and loans, by category: a home, loans, insurance, childcare, power, water, internet and phone. The rest is
  // everything else ("Gas" is the car's, "Gas & Electric" the home's; "Electronics" is shopping).
  const BILL = /mortgage|\brent\b|\bloans?\b|(?:auto|car) payment|insurance|\belectric(?:ity)?\b|utilit|\bwater\b|garbage|\btrash\b|internet|\bphone\b|child ?care|day ?care|tuition|\bhoa\b/i;
  const isBill = cat => BILL.test(cat || '');
  function month(txs, ym, minAmt) {
    const min = minAmt || 0, list = txs.filter(x => ymOf(x.date) === ym && x.amt >= min);
    const out = list.filter(x => x.dir === 'out'), back = list.filter(isRefund), inn = list.filter(x => x.dir === 'in' && !isRefund(x));
    const group = (arr, key) => { const m = new Map(); for (const x of arr) { const k = key(x), e = m.get(k) || { name: k, emoji: x.emoji, total: 0, n: 0 }; e.total = r2(e.total + spend(x)); if (x.dir === 'out') e.n++; m.set(k, e); } return [...m.values()].sort((a, b) => b.total - a.total); };
    const all = out.concat(back), refunds = r2(sum(back, x => x.amt)), spent = r2(sum(all, spend));
    const cats = group(all, x => x.cat || 'Uncategorized'), bills = r2(sum(cats.filter(c => isBill(c.name)), c => c.total));
    return { ym, spent, refunds, bills, rest: r2(spent - bills), income: r2(sum(inn, x => x.amt)), n: list.length, out: out.length,
      cats, merchants: group(all, x => x.merchant) };
  }
  // At this rate, by the end of the month (the current month only, and only once a week has gone).
  // At this rate: the bills that repeat (Recurring's list: the mortgage, childcare, subscriptions) counted for each time
  // they're due this month - once for a monthly one, each week for a weekly one, never stretched out - and everything
  // else stretched over the month at its pace so far; a one-off over $500 (a term's tuition, a sofa) counts once too, as it
  // is. A mortgage paid on the 2nd used to make the 11th's pace three times the month. With min, only what is over it:
  // the pace to set against a usual month counted the same way.
  const ONE_OFF = 500;
  function pace(txs, ym, today, min, settings) {
    if (ymOf(today) !== ym) return null;
    const d = +today.slice(8, 10); if (d < 7) return null;
    const lo = min || 0, list = txs.filter(x => x.dir === 'out' && ymOf(x.date) === ym && x.date <= today && x.amt >= lo);
    const bills = new Map(recurring(txs, today, settings).filter(r => r.active && !isHidden(r, settings) && r.amt >= lo).map(r => [norm(r.merchant), r]));
    const paid = new Map(); let rest = 0, once = 0;
    for (const x of list) { const k = norm(x.merchant); if (bills.has(k)) paid.set(k, (paid.get(k) || 0) + x.amt); else if (x.amt > ONE_OFF) once += x.amt; else rest += x.amt; }
    let due = once - sum(txs.filter(x => isRefund(x) && ymOf(x.date) === ym && x.date <= today && x.amt >= lo), x => x.amt);   // a refund comes off once, never stretched
    bills.forEach((r, k) => { const on = dueIn(r, ym), a = paid.get(k) || 0; due += Math.max(a + r.amt * on.filter(x => x > today).length, r.amt * on.length); });
    return r2(due + rest / d * daysIn(ym));
  }
  // The days in a month something that repeats charges: a weekly one each week from its last charge, a monthly
  // one on its day, one every 3 or 6 months or yearly in the months it falls in. ['2026-12-03', ...]
  function dueIn(r, ym) {
    const n = daysIn(ym), step = { weekly: 7, 'every 2 weeks': 14 }[r.every], out = [];
    if (step) {
      const first = dayNo(ym + '-01'), end = dayNo(ym + '-' + pad(n));
      let x = dayNo(r.last);
      while (x > first) x -= step;
      for (; x <= end; x += step) if (x >= first) out.push(dayStr(x));
      return out;
    }
    const every = { monthly: 1, 'every 3 months': 3, 'every 6 months': 6, yearly: 12 }[r.every];
    const diff = (+ym.slice(0, 4) - +r.last.slice(0, 4)) * 12 + (+ym.slice(5, 7) - +r.last.slice(5, 7));
    if (every && diff % every === 0) out.push(ym + '-' + pad(Math.min(+r.last.slice(8, 10), n)));
    return out;
  }
  // This month against the 3 before it, category by category.
  function compare(txs, ym, n = 3) {
    const prev = []; for (let i = 1; i <= n; i++) prev.push(ymAdd(ym, -i));
    const have = prev.filter(p => txs.some(x => ymOf(x.date) === p));
    if (!have.length) return null;
    const min = Math.max(minFor(txs, ym, 'out'), ...have.map(p => minFor(txs, p, 'out')));
    const now = month(txs, ym, min), past = have.map(p => month(txs, p, min));
    const avg = r2(sum(past, m => m.spent) / past.length);
    const names = new Set([...now.cats.map(c => c.name), ...past.flatMap(m => m.cats.map(c => c.name))]);
    const cats = [...names].map(name => {
      const c = now.cats.find(x => x.name === name), a = r2(sum(past, m => (m.cats.find(x => x.name === name) || { total: 0 }).total) / past.length);
      const emoji = (c || past.flatMap(m => m.cats).find(x => x.name === name) || {}).emoji || '';
      return { name, emoji, now: c ? c.total : 0, avg: a, diff: r2((c ? c.total : 0) - a) };
    }).sort((a, b) => b.now - a.now || b.avg - a.avg);
    return { ym, months: have, min, likeForLike: min > minFor(txs, ym, 'out'), spent: now.spent, avg, diff: r2(now.spent - avg), cats };
  }
  // Week by week (the trends sheet): the n weeks up to the one holding `last`, oldest first, each
  // { start, end, spent, n, cats: [{ name, emoji, total, n }] } with only what went out over min. A week
  // starts on day ws of the week (0 Sunday, 1 Monday).
  const dayStr = n => { const d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  function weeks(txs, last, n, ws = 0, minAmt = 0) {
    const l = dayNo(last), first = l - ((new Date(l * 864e5).getUTCDay() - ws + 7) % 7) - 7 * (n - 1);
    const out = [];
    for (let i = 0; i < n; i++) out.push({ start: dayStr(first + 7 * i), end: dayStr(first + 7 * i + 6), spent: 0, n: 0, cats: new Map() });
    for (const x of txs) {
      const v = spend(x);   // a refund comes off the week it arrives
      if (!v || x.amt < minAmt) continue;
      const i = Math.floor((dayNo(x.date) - first) / 7), w = out[i];
      if (!w) continue;
      const k = x.cat || 'Uncategorized', c = w.cats.get(k) || { name: k, emoji: x.emoji, total: 0, n: 0 };
      c.total = r2(c.total + v); w.cats.set(k, c); w.spent = r2(w.spent + v);
      if (x.dir === 'out') { c.n++; w.n++; }
    }
    return out.map(w => Object.assign(w, { cats: [...w.cats.values()].sort((a, b) => b.total - a.total) }));
  }
  // Through the month (the trends sheet): what had gone out by the end of each day, day 1 first.
  function byDay(txs, ym, minAmt = 0) {
    const out = new Array(daysIn(ym)).fill(0);
    for (const x of txs) if (x.amt >= minAmt && ymOf(x.date) === ym) out[+x.date.slice(8, 10) - 1] += spend(x);
    let acc = 0;
    return out.map(v => r2(acc += v));
  }
  // The usual by each day: the months given, day by day, averaged (a shorter month holds its last day).
  function usualByDay(txs, months, days, minAmt = 0) {
    if (!months.length) return null;
    const runs = months.map(m => byDay(txs, m, minAmt));
    return Array.from({ length: days }, (_, d) => r2(sum(runs, r => r[Math.min(d, r.length - 1)]) / runs.length));
  }
  // Where you could save, biggest first:
  //   { kind: 'spike', cat, emoji, now, avg, diff }        a category well over its usual
  //   { kind: 'merchant', merchant, total, n }              where the most went this month
  //   { kind: 'card', from, to, kindOf, rate, more, spent }  a better card for that kind of spend (the last 3 months)
  //   { kind: 'recurring', total, n }                       what repeats, a year
  function tips(txs, ym, today, settings) {
    const out = [], cmp = compare(txs, ym);
    if (cmp) for (const c of cmp.cats) if (c.avg > 0 && c.now > c.avg * 1.3 && c.diff >= 75) out.push({ kind: 'spike', cat: c.name, emoji: c.emoji, now: c.now, avg: c.avg, diff: c.diff, likeForLike: cmp.likeForLike, min: cmp.min });
    for (const e of missed(txs, settings, ymAdd(ym, -2), ym).slice(0, 1)) out.push({ kind: 'card', from: e.from, to: e.to, kindOf: e.kind, rate: e.rate, fromRate: e.fromRate, more: e.more, spent: e.spent, n: e.n });
    const m = month(txs, ym), top = m.merchants[0];
    if (top && top.n >= 2 && top.total >= Math.max(150, m.spent * 0.15)) out.push({ kind: 'merchant', merchant: top.name, total: top.total, n: top.n });
    const rec = recurring(txs, today, settings).filter(r => r.active && !isHidden(r, settings));
    if (rec.length) out.push({ kind: 'recurring', total: r2(sum(rec, r => r.yearly)), n: rec.length });
    const weight = t => t.kind === 'spike' ? t.diff : t.kind === 'card' ? t.more * 4 : t.kind === 'merchant' ? t.total / 4 : 1;
    return out.sort((a, b) => weight(b) - weight(a));
  }
  // The monthly report: a month added up once, on or after the 3rd of the next one (by then the charges that post late
  // are in), and kept as it stood (functions/money/api, reports). asOf is the day it's made. All numbers and names, small
  // enough to keep; app.js draws it. txs is the family's own view, so their categories, fixes and hidden ones count.
  //   sure    false when no deposit came, or less than 60% of the usual income: one may be missing, so what's left
  //           over could be wrong, and the report says so
  //   top     the biggest charges that aren't bills or loans (one refunded in full isn't there); bill: the bills' own
  //   amazon  Amazon under any of its names, less refunds, and the six months to this one (null: a month with nothing read)
  //   subs    what repeats and isn't a bill, charged this month; fresh: not seen repeating the month before; up: its
  //           price went up on its last charge
  const REPORT_MIN_SURE = 0.6;
  const isAmazon = name => /\b(amazon|amzn)\b/.test(norm(name)) && !/\b(web services|aws)\b/.test(norm(name));
  function report(txs, ym, asOf, settings) {
    const m = month(txs, ym), cmp = compare(txs, ym), inYm = txs.filter(x => ymOf(x.date) === ym);
    const past = [1, 2, 3].map(i => month(txs, ymAdd(ym, -i)).income).filter(v => v > 0);
    const usualIn = past.length ? r2(sum(past, v => v) / past.length) : 0, left = r2(m.income - m.spent);
    const line = x => ({ date: x.date, merchant: x.merchant, amt: x.amt, cat: x.cat || '', emoji: x.emoji || '' });
    // the refunds that take a whole charge back, one for one
    const back = inYm.filter(isRefund).map(x => norm(x.merchant) + '|' + x.amt);
    const kept = x => { const i = back.indexOf(norm(x.merchant) + '|' + x.amt); if (i < 0) return true; back.splice(i, 1); return false; };
    const top = inYm.filter(x => x.dir === 'out' && !isBill(x.cat)).filter(kept).sort((a, b) => b.amt - a.amt || (a.date < b.date ? -1 : 1)).slice(0, 5).map(line);
    const bills = month(inYm.filter(x => isBill(x.cat)), ym).merchants.filter(b => b.total > 0).slice(0, 6).map(b => ({ name: b.name, emoji: b.emoji || '', total: b.total }));
    const amz = inYm.filter(x => isAmazon(x.merchant)), run = [];
    for (let i = 5; i >= 0; i--) { const p = ymAdd(ym, -i), had = txs.filter(x => ymOf(x.date) === p); run.push({ ym: p, total: had.length ? r2(sum(had.filter(x => isAmazon(x.merchant)), spend)) : null }); }
    // what repeats, as it was at the end of the month and at the end of the one before
    const end = p => p + '-' + pad(daysIn(p)), till = p => txs.filter(x => ymOf(x.date) <= p), prev = ymAdd(ym, -1);
    const was = new Set(recurring(till(prev), end(prev), settings).map(r => norm(r.merchant)));
    const subs = recurring(till(ym), end(ym), settings).filter(r => !isHidden(r, settings) && !isBill(r.cat) && (r.checked ? /^(subscription|membership|other)$/.test(r.kind)
      : !/shopping|grocer|restaurant|dining|fast food|coffee|\bgas\b/i.test(r.cat || '')));   // the rules alone take a steady shop for one
    let subTotal = 0, subN = 0; const fresh = [], up = [];
    for (const r of subs) {
      const k = norm(r.merchant), all = till(ym).filter(x => x.dir === 'out' && norm(x.merchant) === k).sort((a, b) => a.at - b.at), now = all.filter(x => ymOf(x.date) === ym);
      if (!now.length) continue;
      subN++; subTotal += sum(now, x => x.amt);
      if (!was.has(k)) fresh.push({ name: r.merchant, amt: now[now.length - 1].amt });
      const b = all[all.length - 2], a = all[all.length - 1];
      if (b && a.amt - b.amt >= 0.5 && a.amt <= b.amt * 1.6) up.push({ name: r.merchant, was: b.amt, now: a.amt });
    }
    return { ym, asOf, spent: m.spent, income: m.income, left, usualIn, sure: m.income > 0 && (!usualIn || m.income >= usualIn * REPORT_MIN_SURE),
      goal: settings && settings.goal > 0 ? settings.goal : 0, bills: m.bills, refunds: m.refunds, n: m.out,
      // against the usual, like for like (compare): so is what's counted on this side, over min
      usual: cmp ? cmp.avg : null, so: cmp ? cmp.spent : m.spent, min: cmp && cmp.likeForLike ? cmp.min : 0,
      cats: m.cats.filter(c => c.total > 0).slice(0, 8).map(c => { const u = cmp && !cmp.likeForLike && cmp.cats.find(x => x.name === c.name); return { name: c.name, emoji: c.emoji || '', total: c.total, usual: u ? u.avg : null }; }),
      top, billList: bills, merchants: m.merchants.filter(x => !isAmazon(x.name) && x.total > 0 && !bills.some(b => b.name === x.name)).slice(0, 5).map(x => ({ name: x.name, emoji: x.emoji || '', total: x.total, n: x.n })),
      amazon: { total: r2(sum(amz, spend)), n: amz.filter(x => x.dir === 'out').length, run },
      subs: { total: r2(subTotal), n: subN, fresh: fresh.slice(0, 5), up: up.slice(0, 5) },
      tips: tips(txs, ym, asOf, settings).filter(t => t.kind === 'spike' || t.kind === 'card').slice(0, 2) };
  }
  // The month a report is due for on a day: last month's from the 3rd (REPORT_DAY); before that, none.
  const REPORT_DAY = 3;
  const reportDue = today => +today.slice(8, 10) >= REPORT_DAY ? ymAdd(ymOf(today), -1) : '';
  // Banks Monarch can't sync, still to fix: an alert from the last 30 days that wasn't marked fixed, with no
  // transaction from an account with that bank's name read after it.
  function openAlerts(alerts, txs, dismissed, today) {
    const t = dayNo(today), done = new Set(dismissed || []);
    const latest = new Map();
    for (const a of alerts || []) {
      if (!a || done.has(a.id) || t - dayNo(a.date) > 30) continue;
      const k = norm(a.inst || a.what);
      if (latest.has(k) && latest.get(k).at >= a.at) continue;
      const word = norm(a.inst).split(' ')[0];
      if (word && txs.some(x => x.at > a.at + 36e5 && norm(x.account).split(' ').includes(word))) continue;
      latest.set(k, a);
    }
    return [...latest.values()].sort((a, b) => b.at - a.at);
  }

  // ---------------------------------------------------------------------
  // Ipsy's daily check (functions/money/api, POST check): each transaction against its own email.
  // x.check: { s: 'ok' | 'fixed' | 'flag' | 'kept', at, issues?: [{ field, was, now }], note? }.
  // Only what hasn't been checked, this calendar month (and the last 3 days, so the last of a month
  // is checked on the 1st); what passed, was fixed or flagged is never sent again.
  // ---------------------------------------------------------------------
  function toCheck(txs, today) {
    const ym = ymOf(today), t = dayNo(today);
    return txs.filter(x => !x.check && x.src !== 'email' && (ymOf(x.date) === ym || (t - dayNo(x.date) <= 3 && t >= dayNo(x.date)))).sort((a, b) => a.at - b.at);
  }
  // A transaction with what the check said applied (a new object; the old one is left as it was).
  // parse: { account(s) -> { account, last4 }, category(s) -> { cat, emoji } } (money/parse.js).
  const FIELD_OF = { amount: x => x.amt, direction: x => x.dir, merchant: x => x.merchant, account: x => x.account + (x.last4 ? ' (...' + x.last4 + ')' : ''), category: x => x.cat };
  function applyCheck(x, r, at, parse) {
    const y = Object.assign({}, x);
    if (!r) return y;
    if (r.s === 'ok') { y.check = { s: 'ok', at }; return y; }
    if (r.s === 'unsure') { y.check = { s: 'flag', at }; if (r.note) y.check.note = r.note; return y; }
    const issues = [];
    for (const i of r.issues || []) {
      const was = FIELD_OF[i.field] ? String(FIELD_OF[i.field](y)) : '';
      if (i.field === 'amount') { const n = Math.round(parseFloat(String(i.value).replace(/[^\d.]/g, '')) * 100) / 100; if (!isFinite(n)) continue; y.amt = n; }
      else if (i.field === 'direction') { if (i.value !== 'in' && i.value !== 'out') continue; y.dir = i.value; }
      else if (i.field === 'merchant') y.merchant = String(i.value);
      else if (i.field === 'account') { const a = parse.account(i.value); y.account = a.account; y.last4 = a.last4; }
      else if (i.field === 'category') { const c = parse.category(i.value); y.cat = c.cat; if (c.emoji) y.emoji = c.emoji; }
      else continue;
      issues.push({ field: i.field, was, now: String(FIELD_OF[i.field](y)) });
    }
    y.check = issues.length ? { s: 'fixed', at, issues } : { s: 'flag', at };
    return y;
  }
  // Undo a fix: what the app read comes back, and it stays as it is (never checked again).
  function undoCheck(x, parse) {
    const y = Object.assign({}, x);
    if (!x.check || x.check.s !== 'fixed') return y;
    for (const i of x.check.issues || []) {
      if (i.field === 'amount') y.amt = parseFloat(i.was) || y.amt;
      else if (i.field === 'direction') y.dir = i.was === 'in' ? 'in' : 'out';
      else if (i.field === 'merchant') y.merchant = i.was;
      else if (i.field === 'account') { const a = parse.account(i.was); y.account = a.account; y.last4 = a.last4; }
      else if (i.field === 'category') y.cat = i.was;
    }
    y.check = { s: 'kept', at: x.check.at };
    return y;
  }

  // ---------------------------------------------------------------------
  // Your own categories (shared settings, recat): Monarch's category stays on each transaction, and
  // what the family changed sits on top of it.
  //   t: { txId: { c, e, at } }        just this one
  //   m: { merchant key: { c, e, at } } always for this merchant (the default)
  //   g: { category key: { c, e, f, at } } a category folded into another (f: its name as it was)
  // c '' is a change taken back (kept, with its time, so it wins over an older copy on another
  // phone). Ipsy's ideas (ideas: { at, ym, list, no: the ids of those accepted or said no to}) are
  // suggestions until you accept one (functions/money/api, POST ideas).
  // ---------------------------------------------------------------------
  const catKey = s => norm(s);
  function catOf(x, rc) {
    let c = x.cat, e = x.emoji, how = '';
    const t = rc.t && rc.t[x.id], m = rc.m && rc.m[catKey(x.merchant)];
    if (t && t.c) { c = t.c; e = t.e || ''; how = 'tx'; } else if (m && m.c) { c = m.c; e = m.e || ''; how = 'merchant'; }
    for (let i = 0; i < 4; i++) {
      const g = rc.g && rc.g[catKey(c)];
      if (!g || !g.c || catKey(g.c) === catKey(c)) break;
      c = g.c; e = g.e || e; how = how || 'merge';
    }
    return { c, e, how };
  }
  // Each transaction as the family sees it: a copy where its category changed (with Monarch's as mcat).
  function recat(txs, settings) {
    const rc = settings && settings.recat;
    if (!rc) return txs;
    const emoji = new Map();
    for (const x of txs) if (x.cat && x.emoji && !emoji.has(catKey(x.cat))) emoji.set(catKey(x.cat), x.emoji);
    return txs.map(x => {
      const r = catOf(x, rc);
      if (!r.how || (r.c === x.cat && (r.e || x.emoji) === x.emoji)) return x;
      return Object.assign({}, x, { cat: r.c, emoji: r.e || emoji.get(catKey(r.c)) || '🏷️', mcat: x.cat, memoji: x.emoji, how: r.how });
    });
  }
  // Every category in use (as the family sees them), most spent first: [{ name, emoji, n, total }].
  function categories(view) {
    const by = new Map();
    for (const x of view) {
      if (!x.cat) continue;
      const k = catKey(x.cat), c = by.get(k) || { name: x.cat, emoji: x.emoji, n: 0, total: 0 };
      c.n++; if (x.dir === 'out') c.total = r2(c.total + x.amt); by.set(k, c);
    }
    return [...by.values()].sort((a, b) => b.total - a.total || b.n - a.n);
  }
  // ---------------------------------------------------------------------
  // Your own fixes to a transaction's merchant, amount, date and card (shared settings, edits):
  //   edits: { txId: { merch, amt, date, acct, l4, at } }   any of them (acct with its last 4, l4)
  // What Monarch's email said stays on the transaction, as its category does; the fix sits on top of it,
  // and the copy says what it was (ed: { merchant, amt, date, account, last4 }). A new merchant takes
  // that merchant's own category, if the family gave it one. An entry with none of them is a
  // fix taken back (kept, with its time, so it wins over an older copy on another phone). A new date
  // moves it to that day (its at, which orders the lists, becomes noon that day).
  // ---------------------------------------------------------------------
  const EDITS_MAX = 400;
  function edited(txs, settings) {
    const ed = settings && settings.edits;
    if (!ed || !Object.keys(ed).length) return txs;
    let moved = false;
    const out = txs.map(x => {
      const e = ed[x.id]; if (!e) return x;
      const y = Object.assign({}, x), was = {};
      if (typeof e.merch === 'string' && e.merch.trim() && e.merch.trim() !== x.merchant) { was.merchant = x.merchant; y.merchant = e.merch.trim(); }
      if (typeof e.amt === 'number' && isFinite(e.amt) && e.amt >= 0 && Math.abs(e.amt - x.amt) >= 0.005) { was.amt = x.amt; y.amt = r2(e.amt); }
      if (typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date !== x.date) { was.date = x.date; y.date = e.date; y.at = Date.parse(e.date + 'T12:00:00Z'); moved = true; }
      if (typeof e.acct === 'string' && e.acct.trim() && (e.acct !== (x.account || '') || (e.l4 || '') !== (x.last4 || ''))) { was.account = x.account || ''; was.last4 = x.last4 || ''; y.account = e.acct.trim(); y.last4 = e.l4 || ''; }
      if (!Object.keys(was).length) return x;
      y.ed = was; return y;
    });
    return moved ? out.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1)) : out;
  }
  // A fix to one transaction: the fields given (null takes one back), the rest as they were. A field the
  // same as Monarch's is no fix at all, so it's left out.
  function setEdit(edits, x, patch, at) {
    const o = Object.assign({}, edits), e = Object.assign({}, o[x.id] || {});
    delete e.at;
    for (const [k, v] of Object.entries(patch)) { if (v == null) delete e[k]; else e[k] = v; }
    if (e.merch != null && (!String(e.merch).trim() || String(e.merch).trim() === x.merchant)) delete e.merch;
    if (e.amt != null && Math.abs(e.amt - x.amt) < 0.005) delete e.amt;
    if (e.date != null && e.date === x.date) delete e.date;
    if (e.acct != null && e.acct === (x.account || '') && (e.l4 || '') === (x.last4 || '')) { delete e.acct; delete e.l4; }
    if (e.acct == null) delete e.l4;
    delete o[x.id]; o[x.id] = Object.assign(e, { at });   // the newest last, so the oldest go first past EDITS_MAX
    return Object.fromEntries(Object.entries(o).slice(-EDITS_MAX));
  }
  // ---------------------------------------------------------------------
  // Transactions the family hid (shared settings, txhide): a charge Monarch emailed twice (the same
  // Cartier charge on the 16th and the 17th, with two Monarch ids), or one deleted in Monarch, which
  // emails nothing when it deletes one, so Money keeps it.
  //   txhide: { txId: { h: 1 hidden | 0 put back, at } }
  // Kept apart from edits so a hide never falls off the end of the newest 400 fixes; what was read
  // stays in D.tx (reading the emails again doesn't bring it back, and Put back does). A likely repeat
  // is left out by itself (copies, below), and Put back (h: 0) keeps it in for good.
  // ---------------------------------------------------------------------
  const TXHIDE_MAX = 400;
  const txHidden = (x, settings) => { const h = settings && settings.txhide && settings.txhide[x.id]; return !!(h && h.h); };
  const unhidden = (txs, settings) => settings && settings.txhide && Object.keys(settings.txhide).length ? txs.filter(x => !txHidden(x, settings)) : txs;
  const hiddenOnly = (txs, settings) => txs.filter(x => txHidden(x, settings));
  function setTxHide(txhide, ids, on, at) {
    const o = Object.assign({}, txhide || {});
    for (const id of ids) { delete o[id]; o[id] = { h: on ? 1 : 0, at }; }
    return Object.fromEntries(Object.entries(o).sort((x, y) => (x[1].at || 0) - (y[1].at || 0)).slice(-TXHIDE_MAX));
  }
  // Repeats: Monarch emails many charges twice, one to five days apart with two ids (once pending and again when they
  // post, it seems). Of two charges (or two refunds) from the same merchant for the same amount that many days apart, one is
  // left out by itself. Only ever a pair: three or more that close is a habit (a daily coffee, parking), so all of
  // them count; so do two on the same day (two tickets), two on different cards,
  // and any the family put back. Worked out afresh on every phone from the same transactions and settings, so
  // nothing is stored. The one kept: the one the family changed, else the one whose card Monarch named, else the first.
  // -> Map id left out -> id kept
  const COPY_DAYS = 5;
  function copies(txs, settings) {
    const out = new Map(), groups = new Map(), hide = (settings && settings.txhide) || {}, one = (settings && settings.recat && settings.recat.t) || {};
    const was = (x, k) => x.ed && k in x.ed ? x.ed[k] : x[k];   // as Monarch said it, whatever was fixed since
    for (const x of txs) {
      if (x.src === 'email' || txHidden(x, settings) || !(x.dir === 'out' || isRefund(x))) continue;
      const k = x.dir + '|' + (+was(x, 'amt')).toFixed(2) + '|' + norm(was(x, 'merchant'));
      groups.set(k, (groups.get(k) || []).concat(x));
    }
    const day = x => dayNo(was(x, 'date')), best = x => (x.ed || (one[x.id] && one[x.id].c) ? 2 : 0) + (x.account ? 1 : 0);
    groups.forEach(list => {
      if (list.length < 2) return;
      list.sort((a, b) => day(a) - day(b) || a.at - b.at);
      let run = [];
      const close = () => {
        const [a, b] = run;
        if (run.length === 2 && day(b) > day(a) && !(a.mid && a.mid === b.mid) && !hide[a.id] && !hide[b.id]
          && !(a.account && b.account && cardKey(was(a, 'account')) !== cardKey(was(b, 'account')))) {
          if (best(b) > best(a)) out.set(a.id, b.id); else out.set(b.id, a.id);
        }
        run = [];
      };
      for (const x of list) { if (run.length && day(x) - day(run[run.length - 1]) > COPY_DAYS) close(); run.push(x); }
      close();
    });
    return out;
  }
  // What counts: without the ones the family hid, and without the repeats. leftOut: the rest, a repeat with copyOf,
  // the id of the one that counts.
  function counted(txs, settings) {
    const c = copies(txs, settings), l = unhidden(txs, settings);
    return c.size ? l.filter(x => !c.has(x.id)) : l;
  }
  function leftOut(txs, settings) {
    const c = copies(txs, settings);
    return txs.filter(x => c.has(x.id) || txHidden(x, settings)).map(x => c.has(x.id) ? Object.assign({}, x, { copyOf: c.get(x.id) }) : x);
  }
  // Another transaction this one looks like a copy of: the same merchant and amount, in or out, within five days,
  // and not the same Monarch transaction (that one is folded together already, merge). The earlier one first.
  function dupOf(txs, x) {
    return txs.filter(y => y.id !== x.id && y.dir === x.dir && Math.abs(y.amt - x.amt) < 0.005 && norm(y.merchant) === norm(x.merchant)
      && Math.abs(dayNo(y.date) - dayNo(x.date)) <= COPY_DAYS && !(x.mid && y.mid === x.mid)).sort((a, b) => a.at - b.at)[0] || null;
  }
  // Every card and account the transactions name, with the last 4 digits each most often has: [{ name, last4 }].
  function cardList(txs) {
    const m = new Map();
    for (const x of txs) if (x.account) {
      const k = cardKey(x.account), c = m.get(k) || { name: x.account, n: 0, l4: new Map() };
      c.n++; if (x.last4) c.l4.set(x.last4, (c.l4.get(x.last4) || 0) + 1); m.set(k, c);
    }
    return [...m.values()].sort((a, b) => b.n - a.n).map(c => ({ name: c.name, last4: ([...c.l4].sort((a, b) => b[1] - a[1])[0] || [''])[0] }));
  }
  // Two copies of the settings (this phone's and aOS's): the newer one, with every category change,
  // fix and idea taken back from both, entry by entry, the newer of each.
  function mergeSettings(a, b) {
    if (!a) return b; if (!b) return a;
    const base = Object.assign({}, (b.at || 0) >= (a.at || 0) ? b : a);
    const ra = a.recat || {}, rb = b.recat || {}, recat = {};
    for (const k of ['t', 'm', 'g']) {
      const o = Object.assign({}, ra[k] || {});
      for (const [id, v] of Object.entries(rb[k] || {})) if (!o[id] || (v && v.at || 0) >= (o[id].at || 0)) o[id] = v;
      recat[k] = o;
    }
    if (ra.t || ra.m || ra.g || rb.t || rb.m || rb.g) base.recat = recat;
    if (a.edits || b.edits) {
      const o = Object.assign({}, a.edits || {});
      for (const [id, v] of Object.entries(b.edits || {})) if (!o[id] || (v && v.at || 0) >= (o[id].at || 0)) o[id] = v;
      base.edits = Object.fromEntries(Object.entries(o).sort((x, y) => (x[1].at || 0) - (y[1].at || 0)).slice(-EDITS_MAX));
    }
    if (a.rai || b.rai) base.rai = !a.rai ? b.rai : !b.rai ? a.rai : (b.rai.at || 0) >= (a.rai.at || 0) ? b.rai : a.rai;
    if (a.rhide || b.rhide) {
      const o = Object.assign({}, a.rhide || {});
      for (const [k, v] of Object.entries(b.rhide || {})) if (!o[k] || (v && v.at || 0) >= (o[k].at || 0)) o[k] = v;
      base.rhide = Object.fromEntries(Object.entries(o).sort((x, y) => (x[1].at || 0) - (y[1].at || 0)).slice(-RHIDE_MAX));
    }
    if (a.txhide || b.txhide) {
      const o = Object.assign({}, a.txhide || {});
      for (const [k, v] of Object.entries(b.txhide || {})) if (!o[k] || (v && v.at || 0) >= (o[k].at || 0)) o[k] = v;
      base.txhide = Object.fromEntries(Object.entries(o).sort((x, y) => (x[1].at || 0) - (y[1].at || 0)).slice(-TXHIDE_MAX));
    }
    const ia = a.ideas, ib = b.ideas;
    if (ia || ib) {
      const newer = !ia ? ib : !ib ? ia : (ib.at || 0) >= (ia.at || 0) ? ib : ia;
      base.ideas = Object.assign({}, newer, { no: [...new Set([...(ia && ia.no) || [], ...(ib && ib.no) || []])].slice(-200) });
    }
    return base;
  }
  // What Ipsy is shown for its ideas: the last 12 months' spending by category, the merchants in
  // each, the family's own changes (what it learns from) and the ideas said no to.
  function ideasInput(view, settings, today) {
    const from = ymAdd(ymOf(today), -11), cats = new Map();
    for (const x of view) {
      if (x.dir !== 'out' || !x.cat || ymOf(x.date) < from) continue;
      const k = catKey(x.cat), c = cats.get(k) || { name: x.cat, n: 0, amt: 0, m: new Map() };
      c.n++; c.amt = r2(c.amt + x.amt);
      const mk = catKey(x.merchant), m = c.m.get(mk) || { name: x.merchant, n: 0, amt: 0 };
      m.n++; m.amt = r2(m.amt + x.amt); c.m.set(mk, m); cats.set(k, c);
    }
    const rc = (settings && settings.recat) || {}, names = new Map(view.map(x => [catKey(x.merchant), x.merchant]));
    return {
      categories: [...cats.values()].sort((a, b) => b.amt - a.amt).slice(0, 40).map(c => ({ name: c.name, charges: c.n, spent: c.amt,
        merchants: [...c.m.values()].sort((a, b) => b.amt - a.amt).slice(0, 8).map(m => ({ name: m.name, charges: m.n, spent: m.amt })) })),
      yourChanges: [...Object.entries(rc.m || {}).filter(([, v]) => v && v.c).map(([k, v]) => ({ merchant: names.get(k) || k, category: v.c })),
        ...Object.values(rc.g || {}).filter(v => v && v.c).map(v => ({ merged: v.f, into: v.c }))].slice(0, 80),
      saidNo: ((settings && settings.ideas && settings.ideas.no) || []).slice(-60),
    };
  }

  // ---------------------------------------------------------------------
  // Five years kept: this month and the 59 before it, on the phone and in aOS
  // (functions/money/api keeps the same, KEEP_MONTHS). Anything older is let go.
  // ---------------------------------------------------------------------
  const KEEP_MONTHS = 60;
  const keepFrom = today => ymAdd(ymOf(today), 1 - KEEP_MONTHS);
  const prune = (txs, today) => { const from = keepFrom(today); return txs.filter(x => ymOf(x.date) >= from); };
  // aOS keeps at most MAX_MONTH transactions a month (functions/money/api): the newest n, by date and then by when
  // they were read, so a busier month is sent and not refused (and the months after it still go).
  const MAX_MONTH = 1500;
  const newest = (txs, n = MAX_MONTH) => txs.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0))).slice(0, n);
  // A CSV cell: quoted, quotes doubled. A cell starting with =, +, - or @ is a formula to Excel or Numbers (CSV
  // injection); it gets a ' in front, as a spreadsheet keeps text, unless it is just a number (-12.50).
  const csvCell = v => { const s = String(v == null ? '' : v); return '"' + (/^[=+\-@]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };

  root.MoneyCalc = { DEFAULT_RULES, ONLINE, okTx, norm, ymOf, ymAdd, daysIn, merge, sameCharge, accounts, isCard, cardKey, ruleFor, kindOf, rateOf, rewards, best, rewardMonths, byCard, creditCard, creditCards, uncounted, creditList, missed,
    recurring, recurInput, recurStale, ruleFinds, RHYTHMS, RECUR_KINDS, isHidden, setHide, RHIDE_MAX, minFor, month, matchBank, ONE_CARD, pickCards, defaultCard, sameName, pairScore, isBofa, pace, dueIn, compare, weeks, byDay, usualByDay, tips, openAlerts, toCheck, applyCheck, undoCheck, KEEP_MONTHS, keepFrom, prune, MAX_MONTH, newest, csvCell,
    catKey, recat, categories, mergeSettings, ideasInput, edited, setEdit, cardList, EDITS_MAX, txHidden, unhidden, hiddenOnly, setTxHide, dupOf, TXHIDE_MAX, copies, counted, leftOut, isRefund, spend, isBill, report, reportDue, REPORT_DAY, isAmazon };
})(typeof window !== 'undefined' ? window : globalThis);
