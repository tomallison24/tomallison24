// Checks money/calc.js on made-up transactions: folding a summary into its own alert (and
// back), the card a summary's spend was most likely on, rewards (a flat 3% card, a card with 6%
// online and 2% grocery up to a quarterly cap, and a card with no rate set), the better card for a
// kind of spend, spending by card, what repeats, a month against the three before (like for like
// while the older months only had alerts over $200), where you could save, and which "can't
// sync" alerts are still open, the five years kept, and the family's own categories on top of Monarch's.
//   node money/scripts/calc-test.mjs
import assert from 'assert/strict';
import fs from 'fs';
import vm from 'vm';

vm.runInThisContext(fs.readFileSync(new URL('../calc.js', import.meta.url), 'utf8'));
const C = globalThis.MoneyCalc;

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };
const at = (date, h = 9) => new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h).getTime();
let k = 0;
const T = (date, amt, merchant, extra = {}) => Object.assign({ id: 'id' + (++k), at: at(date), date, amt, dir: 'out', merchant, account: '', last4: '', cat: 'Shopping', emoji: '🛍', mid: '', src: 'alert' }, extra);
const ROCKET = { account: 'Rocket Credit Card', last4: '9876' };          // stands in for a flat 3% card
const CUSTOM = { account: 'Customized Cash Rewards Visa Signature', last4: '1111' };   // the 6% online one
const TRAVEL = { account: 'Everyday Travel Visa Signature', last4: '2222' };          // a card with no rate set
const RULES = { cards: { 'rocket credit card': { base: 3, online: 0, grocery: 0, cap: 0 } } };

test('merge: a summary’s copy of an alert is dropped, whichever comes first; new ones are counted', () => {
  const alert = T('2026-10-06', 52.1, 'Big Box', CUSTOM), sum = T('2026-10-06', 52.1, 'Big Box', { src: 'summary', id: 's:0' });
  let r = C.merge([], [sum]); assert.equal(r.added, 1);
  r = C.merge(r.list, [alert]);
  assert.equal(r.list.length, 1); assert.equal(r.list[0].account, CUSTOM.account, 'the alert wins: it says which card');
  r = C.merge(r.list, [sum, alert]); assert.equal(r.added, 0); assert.equal(r.list.length, 1);
  // the same amount at the same place a week later is a new one
  r = C.merge(r.list, [T('2026-10-13', 52.1, 'Big Box', { src: 'summary', id: 's2:0' })]); assert.equal(r.list.length, 2);
  // Monarch's own id twice is one; something malformed is nothing
  r = C.merge([T('2026-10-01', 5, 'A', { mid: '77' })], [T('2026-10-03', 5, 'A', { mid: '77' }), { id: 'bad' }]);
  assert.equal(r.list.length, 1);
});

test('merge: a charge Ipsy found in an email gives way to Monarch’s, whichever comes first; never counted twice', () => {
  const found = T('2026-10-20', 1052.1, 'Frontier Airlines', { src: 'email', id: 'e:bk1:105210', last4: '4242' });
  const monarch = T('2026-10-21', 1052.1, 'FRONTIER AIRLINES INC', { account: 'Visa', last4: '4242', id: 'm1' });
  let r = C.merge([], [found]); assert.equal(r.list.length, 1);
  r = C.merge(r.list, [monarch]);
  assert.deepEqual(r.list.map(x => x.id), ['m1'], 'Monarch emailed it after all: its copy stays, the found one goes');
  r = C.merge([monarch], [found]); assert.deepEqual(r.list.map(x => x.id), ['m1'], 'and found after Monarch’s, it isn’t added');
  // another card, or four days apart, or another amount: a different charge
  assert.equal(C.merge([found], [T('2026-10-21', 1052.1, 'Frontier', { last4: '1111', id: 'm2' })]).list.length, 2);
  assert.equal(C.merge([found], [T('2026-10-25', 1052.1, 'Frontier', { id: 'm3' })]).list.length, 2);
  assert.equal(C.merge([found], [T('2026-10-20', 1052.11, 'Frontier', { id: 'm4' })]).list.length, 2);
  assert.ok(C.sameCharge(found, monarch));
  // never sent to Ipsy's daily check against Monarch's emails
  assert.deepEqual(C.toCheck([found, monarch], '2026-10-22').map(x => x.id), ['m1']);
});

test('accounts: a summary’s spend takes the card its merchant’s alerts nearly always used, as a guess', () => {
  const list = [T('2026-09-01', 391.5, 'Little Learners', ROCKET), T('2026-09-08', 391.5, 'Little Learners', ROCKET), T('2026-09-15', 391.5, 'Little Learners', { src: 'summary' }),
    T('2026-09-02', 40, 'Corner Shop', ROCKET), T('2026-09-03', 40, 'Corner Shop', CUSTOM), T('2026-09-04', 40, 'Corner Shop', { src: 'summary' })];
  const acct = C.accounts(list);
  assert.deepEqual(acct(list[2]), { name: 'Rocket Credit Card', guess: true, via: 'usual' });
  assert.deepEqual(acct(list[0]), { name: 'Rocket Credit Card', guess: false });
  assert.deepEqual(acct(list[5]), { name: '', guess: false }, 'two cards half and half: no guess');
  assert.ok(C.isCard('Rocket Credit Card')); assert.ok(!C.isCard('Shared Checking'));
});

test('rewards: 3% flat; 6% online, 2% at a wholesale club, 1% else on Customized Cash; nothing for a card with no rate', () => {
  const list = [T('2026-10-02', 100, 'Little Learners', ROCKET), T('2026-10-03', 100, 'Amazon', CUSTOM), T('2026-10-04', 100, 'Costco', CUSTOM),
    T('2026-10-05', 100, 'Diner', Object.assign({ cat: 'Restaurants' }, CUSTOM)), T('2026-10-06', 100, 'Costco', TRAVEL), T('2026-10-07', 50, 'Payroll', { dir: 'in', account: 'Shared Checking' })];
  const rw = C.rewards(list, RULES);
  assert.deepEqual([...list.slice(0, 5)].map(x => rw.get(x.id).earned), [3, 6, 2, 1, 0]);
  assert.deepEqual([...list.slice(0, 5)].map(x => rw.get(x.id).rate), [3, 6, 2, 1, null]);
  assert.equal(rw.get(list[1].id).kind, 'online'); assert.equal(rw.get(list[2].id).kind, 'grocery');
  assert.equal(rw.has(list[5].id), false, 'money in earns nothing');
  // a category of Groceries counts as grocery anywhere
  assert.equal(C.kindOf(T('2026-10-01', 1, 'Fresh Mart', { cat: 'Groceries' })), 'grocery');
  // the online list can be the family's own
  assert.equal(C.kindOf(T('2026-10-01', 1, 'Amazon'), { online: ['Book Nook'] }), 'base');
  assert.equal(C.kindOf(T('2026-10-01', 1, 'Book Nook'), { online: ['Book Nook'] }), 'online');
  // a card's rule can be switched off
  assert.equal(C.ruleFor('Rocket Credit Card', { cards: { 'rocket credit card': { off: true } } }), null);
});

test('rewards: Customized Cash’s bonus stops at its quarterly cap, and starts again next quarter', () => {
  const list = [T('2026-07-02', 2000, 'Amazon', CUSTOM), T('2026-08-02', 1000, 'Amazon', CUSTOM), T('2026-09-02', 100, 'Amazon', CUSTOM), T('2026-10-02', 100, 'Amazon', CUSTOM)];
  const rw = C.rewards(list, {});
  assert.equal(rw.get(list[0].id).earned, 120);
  assert.equal(rw.get(list[1].id).earned, 35, '$500 at 6% and $500 at 1%');
  assert.ok(rw.get(list[1].id).capped);
  assert.equal(rw.get(list[2].id).earned, 1); assert.equal(rw.get(list[2].id).rate, 1);
  assert.equal(rw.get(list[3].id).earned, 6, 'a new quarter');
});

test('rewards a month, per card, and spending by card', () => {
  const list = [T('2026-09-10', 200, 'Little Learners', ROCKET), T('2026-10-02', 100, 'Little Learners', ROCKET), T('2026-10-03', 100, 'Amazon', CUSTOM),
    T('2026-10-04', 300, 'Costco', TRAVEL), T('2026-10-05', 50, 'Little Learners', { src: 'summary' }), T('2026-10-06', 999, 'Mortgage Co', { account: 'Shared Checking', cat: 'Mortgage' })];
  const m = C.rewardMonths(list, RULES, '2026-10', 3);
  assert.deepEqual(m.map(x => x.ym), ['2026-08', '2026-09', '2026-10']);
  assert.deepEqual(m[1].cards, { 'Rocket Credit Card': 6 });
  assert.deepEqual(m[2].cards, { 'Rocket Credit Card': 4.5, 'Customized Cash Rewards Visa Signature': 6 });
  assert.equal(m[2].total, 10.5);
  const c = C.byCard(list, '2026-10', RULES);
  assert.deepEqual(c.map(x => [x.card, x.spent, x.n, x.earned, x.guessed]), [
    ['Shared Checking', 999, 1, 0, 0], ['Everyday Travel Visa Signature', 300, 1, 0, 0], ['Rocket Credit Card', 150, 2, 4.5, 1], ['Customized Cash Rewards Visa Signature', 100, 1, 6, 0]]);
  assert.equal(c[1].rule, null, 'no rate set'); assert.equal(c[2].rule.base, 3);
  assert.equal(c[0].isCard, false); assert.equal(c[1].isCard, true);
});

test('credit cards: only what went on a card, the mortgage from checking left out', () => {
  const list = [T('2026-10-02', 100, 'Little Learners', ROCKET), T('2026-10-03', 40.25, 'Amazon', CUSTOM), T('2026-10-04', 300, 'Costco', TRAVEL),
    T('2026-10-05', 50, 'Little Learners', { src: 'summary' }), T('2026-10-06', 1999, 'Mortgage Co', { account: 'Shared Checking', cat: 'Mortgage' }),
    T('2026-10-07', 12, 'Mystery Shop', { src: 'summary' }), T('2026-10-08', 15, 'Amazon', Object.assign({ dir: 'in' }, CUSTOM)), T('2026-09-30', 70, 'Amazon', CUSTOM)];
  const c = C.creditCards(list, '2026-10', RULES);
  assert.deepEqual(c.cards.map(x => [x.card, x.spent, x.n, x.guessed, x.back]), [
    ['Everyday Travel Visa Signature', 300, 1, 0, 0], ['Rocket Credit Card', 150, 2, 1, 0], ['Customized Cash Rewards Visa Signature', 40.25, 1, 0, 15]]);
  assert.equal(c.spent, 490.25); assert.equal(c.n, 4); assert.equal(c.back, 15);
  assert.deepEqual(c.left, { n: 2, spent: 2011 }, 'the mortgage, and a summary charge with no card known');
  assert.equal(C.creditCard('Shared Checking', RULES), false);
  assert.equal(C.creditCard('Robinhood Gold', {}), true, 'a card with a cash back rule is a card, whatever its name');
});

test('credit cards, not counted: the charges with no card known, put on one of the family’s credit cards, count with their cash back', () => {
  const mystery = T('2026-10-07', 12, 'Mystery Shop', { src: 'summary' }), pet = T('2026-10-09', 40, 'Pet Place', { src: 'summary' }), mort = T('2026-10-06', 1999, 'Mortgage Co', { account: 'Shared Checking', cat: 'Mortgage' });
  const list = [T('2026-10-02', 100, 'Little Learners', ROCKET), T('2026-10-03', 40.25, 'Amazon', CUSTOM), T('2026-10-04', 300, 'Costco', TRAVEL), mort, mystery, pet,
    T('2026-10-10', 8, 'Pet Place', { dir: 'in', src: 'summary' }), T('2026-09-07', 5, 'Old Shop', { src: 'summary' })];
  const u = C.uncounted(list, '2026-10', RULES);
  assert.deepEqual(u.unknown.map(x => x.id).sort(), [mystery.id, pet.id].sort(), 'this month’s spending with no card known (not a refund, not another month)');
  assert.deepEqual(u.bank.map(x => x.id), [mort.id], 'and what came from a bank account');
  const left = C.creditCards(list, '2026-10', RULES).left;
  assert.equal(left.n, u.unknown.length + u.bank.length); assert.equal(left.spent, 2051);
  // only the credit cards that count: not the checking account, and a card is one by its name or its cash back rule
  assert.deepEqual(C.creditList(list, RULES).map(c => c.name), ['Rocket Credit Card', 'Customized Cash Rewards Visa Signature', 'Everyday Travel Visa Signature']);
  assert.deepEqual(C.creditList([T('2026-10-01', 1, 'A', { account: 'Robinhood Gold', last4: '5555' }), mort], {}).map(c => [c.name, c.last4]), [['Robinhood Gold', '5555']]);
  // put on Rocket (a fix, as the sheet's Card makes it): counted, with its 3%
  const v = C.edited(list, { edits: C.setEdit({}, pet, { acct: 'Rocket Credit Card', l4: '9876' }, 1) });
  const c = C.creditCards(v, '2026-10', RULES);
  assert.equal(c.cards.find(k => k.card === 'Rocket Credit Card').spent, 140);
  assert.equal(c.left.spent, 2011); assert.deepEqual(C.uncounted(v, '2026-10', RULES).unknown.map(x => x.id), [mystery.id]);
  assert.equal(C.rewards(v, RULES).get(pet.id).earned, 1.2);
});

test('missed rewards: online shopping on the 3% card would earn 6% on Customized Cash', () => {
  const list = [T('2026-10-03', 100, 'Amazon', CUSTOM), T('2026-10-04', 400, 'Amazon', ROCKET), T('2026-09-04', 100, 'Amazon', ROCKET), T('2026-10-05', 200, 'Diner', Object.assign({ cat: 'Restaurants' }, CUSTOM))];
  const m = C.missed(list, RULES, '2026-08', '2026-10');
  assert.equal(m.length, 2);
  assert.deepEqual(m[0], { from: 'Rocket Credit Card', to: 'Customized Cash Rewards Visa Signature', kind: 'online', rate: 6, fromRate: 3, spent: 500, more: 15, n: 2 });
  assert.deepEqual([m[1].from, m[1].to, m[1].kind, m[1].more], ['Customized Cash Rewards Visa Signature', 'Rocket Credit Card', 'base', 4], 'a diner on the 1% card: 3% would earn $4 more');
  assert.equal(C.missed(list, RULES, '2026-10', '2026-10')[0].spent, 400, 'only the months asked');
});

// What Claude picked as recurring (settings.rai): [name, every, kind]
const RAI = (...items) => ({ rai: { at: 1, list: items.map(([n, every, kind]) => ({ m: C.norm(n), n, every, kind: kind || 'bill', why: '' })) } });
test('recurring, the rules: a steady rhythm at the same amount, or a bill whose amount moves; not a habit; one that stopped is inactive', () => {
  const list = [];
  for (const d of ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06', '2026-10-13', '2026-10-20']) list.push(T(d, 391.5, 'Little Learners', ROCKET));
  for (const d of ['2026-06-03', '2026-07-03', '2026-08-04', '2026-09-03', '2026-10-03']) list.push(T(d, 1000, 'Mortgage Co', { cat: 'Mortgage', emoji: '🏠' }));
  for (const d of ['2026-03-10', '2026-04-10', '2026-05-11']) list.push(T(d, 15, 'Old Stream'));
  list.push(T('2026-10-01', 600, 'Sofa Store'), T('2026-10-09', 30, 'Sofa Store'), T('2026-10-21', 12, 'Sofa Store'));
  [['2026-07-12', 88.1], ['2026-08-12', 120.4], ['2026-09-12', 97], ['2026-10-12', 101.3]].forEach(([d, a]) => list.push(T(d, a, 'City Power', { cat: 'Gas & Electric' })));   // a bill: the amount moves
  [['2026-07-05', 41.2], ['2026-08-05', 260.7], ['2026-09-06', 18.99], ['2026-10-05', 133]].forEach(([d, a]) => list.push(T(d, a, 'Amazon')));   // a habit: monthly, but a different amount each time
  const r = C.recurring(list, '2026-10-24', {});
  assert.deepEqual(r.map(x => [x.merchant, x.every, x.amt, x.yearly, x.active, x.checked]), [
    ['Little Learners', 'weekly', 391.5, 20358, true, false], ['Mortgage Co', 'monthly', 1000, 12000, true, false], ['City Power', 'monthly', 99.15, 1189.8, true, false], ['Old Stream', 'monthly', 15, 180, false, false]]);
  assert.equal(r[1].emoji, '🏠'); assert.equal(r[2].varies, true);
});
test('recurring, cleaned by Claude: a habit it says no to goes, a bill it adds comes in, its rhythm and kind win; a new find shows until it looks again', () => {
  const list = [];
  for (const d of ['2026-06-07', '2026-07-07', '2026-08-07', '2026-09-07', '2026-10-07']) list.push(T(d, 24.5, 'Corner Diner', { cat: 'Restaurants' }));   // same amount each month, but a habit
  for (const d of ['2026-06-03', '2026-07-03', '2026-08-04', '2026-09-03', '2026-10-03']) list.push(T(d, 1000, 'Mortgage Co', { cat: 'Mortgage' }));
  list.push(T('2025-03-02', 139, 'Annual Box'), T('2026-03-02', 139, 'Annual Box'));   // yearly: only twice, the rules can't see it
  for (const d of ['2026-08-15', '2026-09-15', '2026-10-15']) list.push(T(d, 9.99, 'New Stream'));
  const rai = { rai: { at: 1, list: [{ m: 'mortgage co', n: 'Mortgage Co', every: 'monthly', kind: 'loan', why: 'Mortgage' }, { m: 'annual box', n: 'Annual Box', every: 'yearly', kind: 'subscription', why: 'Yearly box' }, { m: 'made up', n: 'Made Up', every: 'monthly', kind: 'bill' }],
    no: ['corner diner'], seen: ['corner diner', 'mortgage co', 'annual box'] } };
  assert.ok(C.recurring(list, '2026-10-24', {}).some(x => x.merchant === 'Corner Diner'), 'the rules alone let it in');
  const r = C.recurring(list, '2026-10-24', rai);
  assert.deepEqual(r.map(x => [x.merchant, x.every, x.kind, x.yearly, x.active, x.checked]), [
    ['Mortgage Co', 'monthly', 'loan', 12000, true, true], ['Annual Box', 'yearly', 'subscription', 139, true, true], ['New Stream', 'monthly', '', 119.88, true, false]],
    'Corner Diner out, Annual Box in, New Stream (found since) shown unchecked, Made Up (no charges) left out');
});
test('recurring: what goes to Claude, and when to ask again', () => {
  const list = [T('2026-09-03', 1000, 'Mortgage Co', { cat: 'Mortgage' }), T('2026-10-03', 1000, 'Mortgage Co', { cat: 'Mortgage' }), T('2026-10-03', 5, 'Mortgage Co', { cat: 'Mortgage' }),
    T('2026-10-01', 600, 'Sofa Store'), T('2024-01-01', 9, 'Ancient Co'), T('2023-01-01', 9, 'Ancient Co'), T('2026-10-02', 50, 'Payroll', { dir: 'in' }), T('2026-10-09', 50, 'Payroll', { dir: 'in' })];
  const inp = C.recurInput(list, '2026-10-24');
  assert.deepEqual(inp, { today: '2026-10-24', merchants: [{ name: 'Mortgage Co', cat: 'Mortgage', rule: false, charges: [['2026-09-03', 1000], ['2026-10-03', 1005]] }] },
    'two days or more, the last 25 months, money out only; one day’s charges as one');
  const now = Date.parse('2026-10-24T12:00:00Z');
  assert.equal(C.recurStale(list, '2026-10-24', {}, now), true, 'never looked');
  assert.equal(C.recurStale(list, '2026-10-24', { rai: { at: now - 8 * 864e5, list: [], seen: ['mortgage co'] } }, now), true, 'a week since');
  assert.equal(C.recurStale(list, '2026-10-24', { rai: { at: now - 2 * 864e5, list: [], seen: ['mortgage co'] } }, now), false);
  const twice = [...list, T('2026-10-20', 7, 'Bean Bar'), T('2026-10-22', 7, 'Bean Bar')];
  assert.equal(C.recurStale(twice, '2026-10-24', { rai: { at: now - 2 * 864e5, list: [], seen: ['mortgage co'] } }, now), false, 'a merchant charged twice waits for the weekly look');
  const more = [...list, T('2026-08-20', 7, 'New Box'), T('2026-09-20', 7, 'New Box'), T('2026-10-20', 7, 'New Box')];
  assert.equal(C.recurStale(more, '2026-10-24', { rai: { at: now - 2 * 864e5, list: [], seen: ['mortgage co'] } }, now), true, 'a new find of the rules');
  assert.equal(C.recurStale(more, '2026-10-24', { rai: { at: now - 3600e3, list: [], seen: ['mortgage co'] } }, now), false, 'but not within a day');
});

test('a month: spent, income, by category and merchant; the pace once a week has gone', () => {
  const list = [T('2026-10-02', 100, 'Amazon'), T('2026-10-03', 50, 'Amazon'), T('2026-10-04', 25, 'Diner', { cat: 'Restaurants', emoji: '🍽' }), T('2026-10-05', 2000, 'Acme Payroll', { dir: 'in', cat: 'Paychecks' }), T('2026-09-30', 70, 'Diner', { cat: 'Restaurants' })];
  const m = C.month(list, '2026-10');
  assert.equal(m.spent, 175); assert.equal(m.income, 2000); assert.equal(m.out, 3);
  assert.deepEqual(m.cats.map(c => [c.name, c.total, c.n]), [['Shopping', 150, 2], ['Restaurants', 25, 1]]);
  assert.deepEqual(m.merchants[0], { name: 'Amazon', emoji: '🛍', total: 150, n: 2 });
  assert.equal(C.month(list, '2026-10', 60).spent, 100, 'only what is over an amount');
  assert.equal(C.pace(list, '2026-10', '2026-10-05'), null, 'too soon to say');
  assert.equal(C.pace(list, '2026-10', '2026-10-15'), Math.round(175 / 15 * 31 * 100) / 100);
  assert.equal(C.pace(list, '2026-09', '2026-10-15'), null, 'not this month');
  assert.equal(C.daysIn('2026-02'), 28); assert.equal(C.ymAdd('2026-01', -1), '2025-12');
});

test('pace: a bill counts once for each time it is due; everything else at its pace so far', () => {
  // the mortgage on the 2nd of each month, childcare every Wednesday, and a diner and Amazon; on Fri, Dec 11
  const list = [];
  for (const m of ['08', '09', '10', '11', '12']) list.push(T('2026-' + m + '-02', 2000, 'Mortgage Co', { cat: 'Mortgage' }));
  for (let x = Date.UTC(2026, 8, 2); x <= Date.UTC(2026, 11, 9); x += 7 * 864e5) list.push(T(new Date(x).toISOString().slice(0, 10), 400, 'Little Learners', { cat: 'Child Care' }));
  list.push(T('2026-12-05', 30, 'Diner', { cat: 'Restaurants' }), T('2026-12-08', 80, 'Amazon'));
  const r = C.recurring(list, '2026-12-11', {});
  assert.deepEqual(r.filter(x => x.active).map(x => x.merchant + ' ' + x.every).sort(), ['Little Learners weekly', 'Mortgage Co monthly']);
  assert.deepEqual(C.dueIn(r.find(x => x.merchant === 'Little Learners'), '2026-12'), ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']);
  assert.deepEqual(C.dueIn(r.find(x => x.merchant === 'Mortgage Co'), '2026-12'), ['2026-12-02']);
  // the mortgage once ($2,000), childcare five Wednesdays ($2,000), and $110 in 11 days stretched to 31 ($310)
  assert.equal(C.pace(list, '2026-12', '2026-12-11', 0, {}), 4310);
  // not the old stretch of everything: (2000 + 800 + 110) / 11 * 31 = $8,200.91
  assert.ok(C.pace(list, '2026-12', '2026-12-11', 0, {}) < 5000);
  // like for like, over $200: the bills only, the diner and Amazon left out
  assert.equal(C.pace(list, '2026-12', '2026-12-11', 200, {}), 4000);
  // a one-off over $500 (a term's tuition) counts once, as it is, not stretched
  assert.equal(C.pace(list.concat([T('2026-12-10', 9850, 'Maple Grove Academy', { cat: 'Education' })]), '2026-12', '2026-12-11', 0, {}), 4310 + 9850);
  // a hidden bill (stopped) is stretched with the rest (or, over $500, counted once), not counted as due
  const hid = { rhide: { [C.norm('Mortgage Co')]: { h: 1, last: '2026-12-02', n: 'Mortgage Co', at: 1 } } };
  assert.equal(C.pace(list, '2026-12', '2026-12-11', 0, hid), Math.round((2000 + 2000 + 110 / 11 * 31) * 100) / 100);
});

test('compare: against the 3 months before, like for like while those only had alerts over $200', () => {
  const list = [
    T('2026-07-05', 300, 'Amazon', { min: 200 }), T('2026-08-05', 300, 'Amazon', { min: 200 }), T('2026-09-05', 300, 'Amazon', { min: 200 }), T('2026-09-06', 250, 'Mortgage Co', { cat: 'Mortgage', min: 200 }),
    T('2026-10-05', 700, 'Amazon', { min: 1 }), T('2026-10-06', 40, 'Diner', { cat: 'Restaurants', min: 1 }), T('2026-10-07', 12, 'Diner', { cat: 'Restaurants', src: 'summary' })];
  assert.equal(C.minFor(list, '2026-09', 'out'), 200); assert.equal(C.minFor(list, '2026-10', 'out'), 1);
  const c = C.compare(list, '2026-10');
  assert.equal(c.min, 200); assert.ok(c.likeForLike);
  assert.equal(c.spent, 700, 'the $40 and $12 aren’t counted against months that couldn’t have had them');
  assert.equal(c.avg, Math.round((300 + 300 + 550) / 3 * 100) / 100);
  assert.deepEqual(c.cats.find(x => x.name === 'Shopping'), { name: 'Shopping', emoji: '🛍', now: 700, avg: 300, diff: 400 });
  assert.equal(C.compare([T('2026-10-05', 1, 'A')], '2026-10'), null, 'nothing before: nothing to compare with');
  // all after the change: everything counts
  const later = [T('2026-11-03', 10, 'Diner', { cat: 'Restaurants', min: 1 }), T('2026-12-03', 30, 'Diner', { cat: 'Restaurants', min: 1 })];
  const c2 = C.compare(later, '2026-12');
  assert.equal(c2.min, 1); assert.equal(c2.likeForLike, false); assert.equal(c2.spent, 30);
});

test('tips: a spike, a better card, where the most went, what repeats', () => {
  const list = [T('2026-07-05', 300, 'Amazon', Object.assign({ min: 200 }, CUSTOM)), T('2026-08-05', 300, 'Amazon', Object.assign({ min: 200 }, CUSTOM)), T('2026-09-05', 300, 'Amazon', Object.assign({ min: 200 }, CUSTOM)),
    T('2026-10-05', 500, 'Amazon', Object.assign({ min: 200 }, ROCKET)), T('2026-10-12', 400, 'Amazon', Object.assign({ min: 200 }, ROCKET))];
  for (const d of ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06', '2026-10-13', '2026-10-20']) list.push(T(d, 391.5, 'Little Learners', Object.assign({ cat: 'Child Care', min: 200 }, ROCKET)));
  const t = C.tips(list, '2026-10', '2026-10-24', Object.assign({}, RULES, RAI(['Little Learners', 'weekly', 'childcare'])));
  const kinds = t.map(x => x.kind);
  assert.ok(kinds.includes('spike') && kinds.includes('card') && kinds.includes('merchant') && kinds.includes('recurring'), kinds.join());
  assert.deepEqual(t.find(x => x.kind === 'spike'), { kind: 'spike', cat: 'Shopping', emoji: '🛍', now: 900, avg: 300, diff: 600, likeForLike: false, min: 200 });
  const card = t.find(x => x.kind === 'card');
  assert.deepEqual([card.from, card.to, card.kindOf, card.more], ['Rocket Credit Card', 'Customized Cash Rewards Visa Signature', 'online', 27]);
  assert.deepEqual(t.find(x => x.kind === 'merchant'), { kind: 'merchant', merchant: 'Little Learners', total: 1174.5, n: 3 });
  assert.equal(t.find(x => x.kind === 'recurring').total, 20358);
  assert.equal(t[0].kind, 'spike', 'biggest first');
});

test('open alerts: recent, not marked fixed, the newest per bank, and gone once that bank’s account syncs again', () => {
  const A = (id, date, inst, what = 'Access Expired') => ({ id, at: at(date), date, inst, what });
  const alerts = [A('a1', '2026-10-01', 'Rocket'), A('a2', '2026-10-10', 'Rocket'), A('a3', '2026-10-12', 'First Example Bank', 'Sign-In Required'), A('a4', '2026-08-01', 'Old Bank'), A('a5', '2026-10-20', 'Shared Bank')];
  const txs = [T('2026-10-11', 5, 'X', ROCKET)];
  const open = C.openAlerts(alerts, txs, ['a5'], '2026-10-24');
  assert.deepEqual(open.map(a => a.id), ['a3'], 'Rocket synced again after its alert; Old Bank is too old; Shared Bank was marked fixed');
  assert.deepEqual(C.openAlerts(alerts, [], [], '2026-10-24').map(a => a.id), ['a5', 'a3', 'a2']);
});

test('Ipsy’s check: what to send (this month and the last 3 days, never twice), a correction applied and undone', () => {
  const P = { account: s => { const m = /^(.*?)\s*\(\.\.\.(\d+)\)$/.exec(s); return m ? { account: m[1], last4: m[2] } : { account: s, last4: '' }; },
    category: s => { const m = /^([^\p{L}]*)(.*)$/u.exec(s); return { emoji: m[1].trim(), cat: m[2].trim() }; } };
  const list = [T('2026-11-02', 10, 'A'), T('2026-10-30', 20, 'B'), T('2026-10-20', 30, 'C'), T('2026-11-03', 40, 'D', { check: { s: 'ok', at: 1 } })];
  assert.deepEqual(C.toCheck(list, '2026-11-02').map(x => x.merchant), ['B', 'A'], 'oldest first; Oct 30 is within 3 days; checked ones never again');
  const x = T('2026-11-02', 52.1, 'Big Box', ROCKET);
  const ok = C.applyCheck(x, { s: 'ok' }, 5, P);
  assert.deepEqual(ok.check, { s: 'ok', at: 5 }); assert.equal(x.check, undefined, 'the old one is left as it was');
  const flag = C.applyCheck(x, { s: 'unsure', note: 'Two amounts' }, 5, P);
  assert.deepEqual(flag.check, { s: 'flag', at: 5, note: 'Two amounts' });
  const fix = C.applyCheck(x, { s: 'fix', issues: [{ field: 'amount', value: '$1,052.10' }, { field: 'account', value: 'Everyday Visa (...1234)' }, { field: 'category', value: '🔨 Home Improvement' }, { field: 'direction', value: 'sideways' }] }, 6, P);
  assert.equal(fix.amt, 1052.1); assert.equal(fix.account, 'Everyday Visa'); assert.equal(fix.last4, '1234'); assert.equal(fix.cat, 'Home Improvement'); assert.equal(fix.emoji, '🔨'); assert.equal(fix.dir, 'out');
  assert.deepEqual(fix.check, { s: 'fixed', at: 6, issues: [{ field: 'amount', was: '52.1', now: '1052.1' }, { field: 'account', was: 'Rocket Credit Card (...9876)', now: 'Everyday Visa (...1234)' }, { field: 'category', was: 'Shopping', now: 'Home Improvement' }] });
  const back = C.undoCheck(fix, P);
  assert.equal(back.amt, 52.1); assert.equal(back.account, 'Rocket Credit Card'); assert.equal(back.last4, '9876'); assert.equal(back.cat, 'Shopping');
  assert.deepEqual(back.check, { s: 'kept', at: 6 }, 'kept as the app read it, and never checked again');
  assert.equal(C.toCheck([back], '2026-11-02').length, 0);
  assert.deepEqual(C.applyCheck(x, { s: 'fix', issues: [{ field: 'direction', value: 'sideways' }] }, 7, P).check, { s: 'flag', at: 7 }, 'nothing usable: flagged, not fixed');
});

test('five years kept: this month and the 59 before it, at the end of a month and the start of a year too', () => {
  assert.equal(C.KEEP_MONTHS, 60);
  assert.equal(C.keepFrom('2026-10-25'), '2021-11'); assert.equal(C.keepFrom('2026-01-01'), '2021-02'); assert.equal(C.keepFrom('2026-12-31'), '2022-01');
  const list = [T('2021-10-31', 1, 'Too old'), T('2021-11-01', 2, 'Oldest kept'), T('2026-10-25', 3, 'Today')];
  assert.deepEqual(C.prune(list, '2026-10-25').map(x => x.merchant), ['Oldest kept', 'Today']);
});

test('a month sent to aOS is capped at the 1,500 it keeps: the newest by date, then by when they were read', () => {
  assert.equal(C.MAX_MONTH, 1500);
  const many = Array.from({ length: 1600 }, (_, i) => T('2026-10-' + String(1 + (i % 28)).padStart(2, '0'), 1, 'Shop ' + i, { at: 1e12 + i }));
  const sent = C.newest(many);
  assert.equal(sent.length, 1500); assert.equal(many.length, 1600, 'the phone keeps them all');
  assert.ok(sent.every((x, i) => !i || sent[i - 1].date > x.date || (sent[i - 1].date === x.date && sent[i - 1].at >= x.at)), 'newest first');
  const dropped = many.filter(x => !sent.includes(x));
  assert.ok(dropped.every(x => x.date <= sent[sent.length - 1].date), 'what is left out is the oldest');
  assert.deepEqual(C.newest([T('2026-10-05', 1, 'a', { at: 5 }), T('2026-10-05', 1, 'b', { at: 9 }), T('2026-10-01', 1, 'c', { at: 99 })], 2).map(x => x.merchant), ['b', 'a'], 'same day: the one read last first');
  assert.equal(C.newest(many.slice(0, 10)).length, 10, 'a small month goes whole');
});

test('a CSV cell: quoted, quotes doubled, and a cell a spreadsheet would run as a formula kept as text', () => {
  assert.equal(C.csvCell('Corner Diner'), '"Corner Diner"');
  assert.equal(C.csvCell('Joe "The Mechanic" Garage'), '"Joe ""The Mechanic"" Garage"');
  assert.equal(C.csvCell(null), '""'); assert.equal(C.csvCell(''), '""');
  assert.equal(C.csvCell('=HYPERLINK("http://evil.example")'), `"'=HYPERLINK(""http://evil.example"")"`);
  assert.equal(C.csvCell('+1 (555) 010-0000'), `"'+1 (555) 010-0000"`);
  assert.equal(C.csvCell('-cmd|calc'), `"'-cmd|calc"`);
  assert.equal(C.csvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(C.csvCell('-12.50'), '"-12.50"', 'a plain negative number is a number, not a formula');
  assert.equal(C.csvCell((5).toFixed(2)), '"5.00"'); assert.equal(C.csvCell('2026-10-25'), '"2026-10-25"');
});

test('your own categories: just one, always for a merchant, a merge on top; Monarch’s underneath; two phones merged', () => {
  const list = [T('2026-10-05', 20, 'Corner Diner', { cat: 'Restaurants', emoji: '🍽' }), T('2026-10-06', 30, 'Corner Diner', { cat: 'Restaurants', emoji: '🍽' }),
    T('2026-10-07', 4, 'Bean Bar', { cat: 'Coffee Shops', emoji: '☕' }), T('2026-10-08', 90, 'Big Box')];
  assert.equal(C.recat(list, {}), list, 'nothing changed: the same list');
  const s = { recat: { m: { 'corner diner': { c: 'Eating out', e: '', at: 2 } }, t: { [list[1].id]: { c: 'Gifts', e: '🎁', at: 3 } }, g: { 'coffee shops': { c: 'Eating out', e: '', f: 'Coffee Shops', at: 2 }, 'eating out': { c: 'Food', e: '🍔', f: 'Eating out', at: 4 } } } };
  const v = C.recat(list, s);
  assert.deepEqual(v.map(x => [x.cat, x.mcat, x.how]), [['Food', 'Restaurants', 'merchant'], ['Gifts', 'Restaurants', 'tx'], ['Food', 'Coffee Shops', 'merge'], ['Shopping', undefined, undefined]],
    'just one wins over its merchant; merges follow on (Eating out is in Food); Big Box as Monarch said');
  assert.equal(v[1].emoji, '🎁'); assert.equal(v[0].emoji, '🍔'); assert.equal(list[0].cat, 'Restaurants', 'Monarch’s stays on the transaction');
  assert.equal(C.recat(list, { recat: { m: { 'corner diner': { c: '', e: '', at: 5 } } } })[0].cat, 'Restaurants', 'a change taken back');
  assert.deepEqual(C.categories(v).map(c => [c.name, c.n, c.total]), [['Shopping', 1, 90], ['Gifts', 1, 30], ['Food', 2, 24]]);
  // this phone's copy and aOS's: the newer base, every change the newer of each, ideas said no to from both
  const mine = { at: 10, cards: { a: 1 }, recat: { m: { 'corner diner': { c: 'Eating out', at: 9 } } }, ideas: { at: 9, list: [], no: ['x'] } };
  const theirs = { at: 20, cards: { b: 1 }, recat: { m: { 'corner diner': { c: 'Diner', at: 5 }, 'big box': { c: 'Household', at: 6 } } }, ideas: { at: 8, list: [{ id: 'y' }], no: ['z'] } };
  const both = C.mergeSettings(mine, theirs);
  assert.deepEqual(both.cards, { b: 1 }); assert.equal(both.recat.m['corner diner'].c, 'Eating out'); assert.equal(both.recat.m['big box'].c, 'Household');
  assert.deepEqual(both.ideas, { at: 9, list: [], no: ['x', 'z'] });
  // what Ipsy is shown: the last 12 months out, by category, with merchants; your changes; what you said no to
  const inp = C.ideasInput(v.concat(T('2025-09-01', 500, 'Old Shop')), { recat: s.recat, ideas: { no: ['merge:a>b'] } }, '2026-10-25');
  assert.deepEqual(inp.categories.map(c => c.name), ['Shopping', 'Gifts', 'Food'], 'more than 12 months ago: left out');
  assert.deepEqual(inp.categories[2].merchants.map(m => m.name), ['Corner Diner', 'Bean Bar']);
  assert.deepEqual(inp.yourChanges, [{ merchant: 'Corner Diner', category: 'Eating out' }, { merged: 'Coffee Shops', into: 'Eating out' }, { merged: 'Eating out', into: 'Food' }]);
  assert.deepEqual(inp.saidNo, ['merge:a>b']);
});

test('repeats: a charge emailed again within five days counts once, by itself; Put back keeps it; habits, weekly charges and pairs on one day all count', () => {
  const D = d => '2026-12-' + String(d).padStart(2, '0'), S = (d, amt, m, e) => T(D(d), amt, m, Object.assign({ src: 'summary' }, e));
  const left = (l, s) => C.leftOut(l, s || {}).map(x => [x.id, x.copyOf]);
  const a = S(11, 147.17, 'Store'), b = S(16, 147.17, 'Store');
  assert.deepEqual(left([b, a]), [[b.id, a.id]], 'five days apart: the later one goes');
  assert.deepEqual(C.counted([b, a], {}).map(x => x.id), [a.id]);
  assert.deepEqual(left([a, S(17, 147.17, 'Store')]), [], 'six days: both count');
  assert.deepEqual(left([a, S(12, 147.18, 'Store')]), [], 'another amount'); assert.deepEqual(left([a, S(12, 147.17, 'Shop')]), [], 'another merchant');
  assert.deepEqual(left([a, S(11, 147.17, 'Store')]), [], 'two on one day: two tickets, say');
  assert.deepEqual(left([1, 8, 15, 22].map(d => S(d, 400, 'Little Learners', { cat: 'Child Care' }))), [], 'weekly');
  assert.deepEqual(left([1, 2, 3, 4].map(d => S(d, 5.5, 'Cafe'))), [], 'a daily coffee');
  const w = [1, 2, 8, 9].map(d => S(d, 400, 'Little Learners'));
  assert.deepEqual(left(w), [[w[1].id, w[0].id], [w[3].id, w[2].id]], 'a weekly one emailed twice each time: once a week');
  assert.deepEqual(left([T(D(11), 20, 'Store', ROCKET), T(D(12), 20, 'Store', CUSTOM)]), [], 'on two cards: two charges');
  const named = T(D(13), 147.17, 'Store', ROCKET);
  assert.deepEqual(left([a, named]), [[a.id, named.id]], 'the one whose card is known is kept');
  assert.deepEqual(left([a, S(12, 147.17, 'Store', { src: 'email' })]), [], 'one the person added themselves counts');
  assert.deepEqual(left([S(1, 900, 'Work', { dir: 'in', cat: 'Paychecks' }), S(2, 900, 'Work', { dir: 'in', cat: 'Paychecks' })]), [], 'income is never left out');
  // put back, either of them: both count from then on; one hidden by hand: the other still counts
  for (const x of [a, b]) assert.deepEqual(left([a, b], { txhide: C.setTxHide({}, [x.id], false, 1) }), []);
  for (const x of [a, b]) assert.equal(C.counted([a, b], { txhide: C.setTxHide({}, [x.id], true, 1) }).length, 1, 'never both gone');
  // a fix to one of the two doesn't bring its repeat back, and the fixed one is the one kept
  const s = { edits: C.setEdit({}, b, { merch: 'Corner Store' }, 1) };
  assert.deepEqual(left(C.edited([a, b], s), s), [[a.id, b.id]]);
});

test('refunds come off spending, in their category, week and day; income is only income; bills and loans apart from the rest', () => {
  const l = [T('2026-12-02', 300, 'Amazon'), T('2026-12-08', 120, 'Amazon', { dir: 'in' }), T('2026-12-09', 40, 'Shoe Barn', { dir: 'in', cat: 'Clothing' }),
    T('2026-12-01', 2000, 'Mortgage Co', { cat: 'Mortgage' }), T('2026-12-03', 450, 'Car Lender', { cat: 'Loan Repayment' }), T('2026-12-03', 30, 'Pump', { cat: 'Gas' }),
    T('2026-12-15', 5000, 'Work', { dir: 'in', cat: 'Paychecks' }), T('2026-12-15', 35, 'A Friend', { dir: 'in', cat: 'Other Income' }), T('2026-12-16', 3, 'Bank', { dir: 'in', cat: 'Interest' }), T('2026-12-16', 9, 'Someone', { dir: 'in', cat: '' })];
  const m = C.month(l, '2026-12');
  assert.deepEqual([m.spent, m.refunds, m.income, m.bills, m.rest, m.out], [2620, 160, 5047, 2450, 170, 4]);
  assert.deepEqual(m.cats.map(c => [c.name, c.total, c.n]), [['Mortgage', 2000, 1], ['Loan Repayment', 450, 1], ['Shopping', 180, 1], ['Gas', 30, 1], ['Clothing', -40, 0]]);
  assert.equal(C.byDay(l, '2026-12')[30], 2620, 'day by day ends on the same number');
  assert.equal(Math.round(C.weeks(l, '2026-12-31', 6).reduce((a, w) => a + w.spent, 0)), 2620, 'and so do the weeks');
  // the pace takes a refund off once, not stretched
  const p = x => C.pace(x, '2026-12', '2026-12-20', 0, {});
  assert.equal(Math.round((p(l.filter(x => x.dir === 'out')) - p(l)) * 100), 16000);
  for (const c of ['Mortgage', 'Rent', 'Student Loans', 'Loan Repayment', 'Auto Payment', 'Insurance', 'Child Care', 'Gas & Electric', 'Water', 'Internet & Cable', 'Phone']) assert.ok(C.isBill(c), c);
  for (const c of ['Gas', 'Electronics', 'Shopping', 'Groceries', 'Restaurants', 'Parking & Tolls', 'Current Events', '']) assert.ok(!C.isBill(c), c);
});

test('week by week, and through the month against the usual', () => {
  const list = [T('2026-10-04', 50, 'A', { cat: 'Food' }), T('2026-10-05', 20, 'B', { cat: 'Food' }), T('2026-10-11', 100, 'C'), T('2026-10-12', 7, 'D'),
    T('2026-10-31', 30, 'E'), T('2026-10-12', 900, 'Pay', { dir: 'in', cat: 'Paychecks' }), T('2026-09-30', 40, 'F'), T('2026-09-01', 10, 'G'), T('2026-08-31', 60, 'H')];
  // Sundays: Oct 4 starts a week; Oct 31 is a Saturday
  const w = C.weeks(list, '2026-10-31', 5);
  assert.deepEqual(w.map(x => [x.start, x.end, x.spent, x.n]), [['2026-09-27', '2026-10-03', 40, 1], ['2026-10-04', '2026-10-10', 70, 2], ['2026-10-11', '2026-10-17', 107, 2], ['2026-10-18', '2026-10-24', 0, 0], ['2026-10-25', '2026-10-31', 30, 1]], 'money in left out');
  assert.deepEqual(w[1].cats.map(c => [c.name, c.total, c.n]), [['Food', 70, 2]]);
  assert.deepEqual(C.weeks(list, '2026-10-12', 2, 1).map(x => [x.start, x.spent]), [['2026-10-05', 120], ['2026-10-12', 7]], 'weeks from Monday');
  assert.deepEqual(C.weeks(list, '2026-10-12', 2, 0, 25).map(x => x.spent), [50, 100], 'only what’s over the threshold');
  const d = C.byDay(list, '2026-10');
  assert.equal(d.length, 31); assert.equal(d[2], 0); assert.equal(d[3], 50); assert.equal(d[11], 177); assert.equal(d[30], 207);
  const u = C.usualByDay(list, ['2026-09', '2026-08'], 31);
  assert.equal(u[0], 5, '(10 + 0) / 2'); assert.equal(u[29], 25, '(50 + 0) / 2: August’s 30th had nothing'); assert.equal(u[30], 55, '(50 + 60) / 2: September holds its last day');
  assert.equal(C.usualByDay(list, [], 31), null);
});

test('your own fixes: amount, date and card on top of what Monarch said; put back; the newer wins; the newest 400 kept', () => {
  const a = T('2026-10-05', 40, 'Corner Diner', ROCKET), b = T('2026-10-20', 12, 'Book Nook', ROCKET), list = [b, a];
  assert.equal(C.edited(list, {}), list, 'no fixes: the same list');
  let edits = C.setEdit({}, a, { amt: 42.5 }, 10);
  edits = C.setEdit(edits, a, { date: '2026-10-25', acct: 'Apple Card', l4: null }, 11);
  assert.deepEqual(edits[a.id], { amt: 42.5, date: '2026-10-25', acct: 'Apple Card', at: 11 });
  const v = C.edited(list, { edits });
  assert.equal(v[0].id, a.id, 'a new date moves it to that day');
  assert.deepEqual([v[0].amt, v[0].date, v[0].account, v[0].last4], [42.5, '2026-10-25', 'Apple Card', '']);
  assert.deepEqual(v[0].ed, { amt: 40, date: '2026-10-05', account: 'Rocket Credit Card', last4: '9876' });
  assert.equal(list[1].amt, 40, 'what was read is left as it was');
  assert.equal(C.accounts(v)(v[0]).name, 'Apple Card', 'cards and rewards read the fix');
  // the same as Monarch's is no fix; all put back leaves only its time
  assert.deepEqual(C.setEdit(edits, a, { amt: 40 }, 12)[a.id], { date: '2026-10-25', acct: 'Apple Card', at: 12 });
  const back = C.setEdit(edits, a, { amt: null, date: null, acct: null, l4: null }, 13);
  assert.deepEqual(back[a.id], { at: 13 }); assert.equal(C.edited(list, { edits: back })[1], a);
  // the merchant: a new name, its own category's rule follows it
  const r = C.edited(list, { edits: C.setEdit({}, b, { merch: '  Book Nook Cafe ' }, 20) });
  assert.deepEqual([r[0].merchant, r[0].ed.merchant], ['Book Nook Cafe', 'Book Nook']);
  assert.deepEqual(C.setEdit({}, b, { merch: 'Book Nook' }, 21)[b.id], { at: 21 }, 'the same name is no fix');
  assert.equal(C.recat(r, { recat: { m: { 'book nook cafe': { c: 'Coffee', e: '☕', at: 1 } } } })[0].cat, 'Coffee');
  // two phones: the newer of each wins
  const m = C.mergeSettings({ at: 1, edits: { [a.id]: { amt: 1, at: 5 }, [b.id]: { amt: 2, at: 9 } } }, { at: 2, edits: { [a.id]: { amt: 3, at: 7 }, [b.id]: { amt: 4, at: 8 } } });
  assert.deepEqual([m.edits[a.id].amt, m.edits[b.id].amt], [3, 2]);
  let many = {}; for (let i = 0; i < C.EDITS_MAX + 5; i++) many = C.setEdit(many, T('2026-10-01', 1, 'X'), { amt: 2 }, i);
  assert.equal(Object.keys(many).length, C.EDITS_MAX);
  // the cards you have, each with its usual last 4
  assert.deepEqual(C.cardList([a, b, T('2026-10-02', 5, 'Y', { account: 'Shared Checking', last4: '0001' })]), [{ name: 'Rocket Credit Card', last4: '9876' }, { name: 'Shared Checking', last4: '0001' }]);
});

// Bank of America's alerts against Monarch's charges, and the card a charge goes on when Monarch didn't say.
const RH = { account: 'Robinhood Gold Card', last4: '5555' };
const A = (date, amt, merchant, extra = {}) => Object.assign({ id: 'a' + (++k), date, amt, dir: 'out', merchant, last4: '1111', card: 'credit' }, extra);
test('bank alerts: an exact one, a tip at a restaurant, a gas hold, a renamed cafe with a tip; each alert used once', () => {
  const exact = T('2026-10-07', 25, 'Book Nook', { src: 'summary' }), alE = A('2026-10-06', 25, 'BOOK NOOK #12');
  const diner = T('2026-10-08', 51.6, 'Corner Diner', { src: 'summary', cat: 'Restaurants & Bars' }), alD = A('2026-10-06', 42, 'CORNER DINER');
  const gas = T('2026-10-07', 48.2, 'Fuel Stop', { src: 'summary', cat: 'Gas' }), alG = A('2026-10-06', 1, 'FUEL STOP 22');
  const cafe = T('2026-10-07', 6.5, 'Bean There', { src: 'summary', cat: 'Coffee Shops' }), alC = A('2026-10-06', 5.25, 'SQ *BT COFFEE');
  const other = T('2026-10-07', 25, 'Book Nook', { src: 'summary' });   // the same price twice: one alert, one match
  const rh = T('2026-10-07', 42, 'Corner Diner', RH);                    // on another card: never Bank of America's
  const m = C.matchBank([exact, diner, gas, cafe, other, rh], [alE, alD, alG, alC], []);
  assert.equal(m.get(exact.id).amt, 25); assert.equal(m.get(diner.id).amt, 42); assert.equal(m.get(gas.id).amt, 1); assert.equal(m.get(cafe.id).amt, 5.25);
  assert.equal(m.get(other.id), null, 'no alert left for it'); assert.equal(m.has(rh.id), false);
  assert.equal(C.matchBank([exact], [], []).size, 0, 'no alerts, nothing checked');
});
test('bank alerts: what isn’t a match', () => {
  const x = T('2026-10-07', 30, 'Corner Diner', { cat: 'Restaurants & Bars' });
  assert.equal(C.pairScore(x, A('2026-09-28', 30, 'CORNER DINER')), 0, 'too long before');
  assert.equal(C.pairScore(x, A('2026-10-07', 30, 'CORNER DINER', { dir: 'in' })), 0, 'a refund isn’t a charge');
  assert.equal(C.pairScore(T('2026-10-07', 60, 'Book Nook'), A('2026-10-06', 42, 'GARDEN CENTER')), 0, 'another name and amount, not where people tip');
  assert.equal(C.pairScore(T('2026-10-07', 90, 'Corner Diner', { cat: 'Restaurants & Bars' }), A('2026-10-06', 42, 'SQ *XYZ')), 0, 'more than a tip, under another name');
  assert.ok(C.pairScore(x, A('2026-10-06', 30, 'CORNER DINER')) > C.pairScore(x, A('2026-10-06', 30, 'ELSEWHERE')), 'the same name wins a tie on the amount');
  assert.ok(C.sameName('EXCH 123 Main', 'Exchange Market') && C.sameName('TST* Corner Diner', 'Corner Diner') && !C.sameName('Book Nook', 'Fuel Stop'));
});
test('the card picked: the bank’s alert, else the usual card, else the default (Robinhood), or none', () => {
  const bofa = { account: 'Customized Cash Rewards Visa Signature', last4: '1111' };
  const hist = [T('2026-09-01', 9, 'Garden Center', bofa), T('2026-09-02', 9, 'Garden Center', bofa), T('2026-09-03', 9, 'Pet Place', RH), T('2026-09-04', 9, 'Pet Place', RH)];
  const matched = T('2026-10-07', 5, 'Bean There', { bk: { l4: '1111', mer: 'BT COFFEE', amt: 4, date: '2026-10-06', card: 'credit' } });
  const gardenOld = T('2026-09-20', 9, 'Garden Center'), gardenNew = T('2026-10-07', 9, 'Garden Center'), pet = T('2026-10-07', 9, 'Pet Place'), fresh = T('2026-10-07', 9, 'New Place');
  const all = [...hist, matched, gardenOld, gardenNew, pet, fresh], by = (l, id) => l.find(x => x.id === id).pick;
  let l = C.pickCards(all, {}, '2026-10-01');
  assert.deepEqual(by(l, matched.id), { name: bofa.account, last4: '1111', via: 'bank' });
  assert.equal(by(l, gardenOld.id).via, 'usual', 'before the alerts started, the usual card');
  assert.deepEqual(by(l, gardenNew.id), { name: RH.account, last4: '5555', via: 'default' }, 'Bank of America sent no alert: not its card');
  assert.equal(by(l, pet.id).via, 'usual'); assert.equal(by(l, fresh.id).name, RH.account);
  assert.equal(C.accounts(l)(by(l, fresh.id) && l.find(x => x.id === fresh.id)).guess, true, 'a default is still a guess');
  l = C.pickCards(all, { cardDefault: 'off' }, '2026-10-01');
  assert.equal(by(l, fresh.id), undefined, 'no default: left unknown');
  l = C.pickCards(all, { cardDefault: bofa.account }, '');
  assert.equal(by(l, fresh.id).name, bofa.account);
  assert.equal(C.defaultCard([T('2026-09-01', 1, 'A', { account: 'Shared Checking', last4: '0001' })], {}), null, 'no Robinhood card yet');
  assert.ok(C.isBofa('Bank of America Checking') && !C.isBofa('Robinhood Gold Card'));
});

test('everything on one card from ONE_CARD on: the default beats the merchant’s old card; what says otherwise still counts', () => {
  const citi = { account: 'Citi Credit Card', last4: '2222' }, chk = { account: 'Shared Checking', last4: '0001' }, day = C.ONE_CARD;
  const hist = [T('2026-11-01', 9, 'Garden Center', citi), T('2026-11-02', 9, 'Garden Center', citi), T('2026-11-03', 900, 'Home Loan', chk), T('2026-11-04', 9, 'Pet Place', RH)];
  const before = T('2026-12-29', 9, 'Garden Center'), after = T(day, 9, 'Garden Center'), loan = T(day, 900, 'Home Loan'), named = T(day, 9, 'Garden Center', citi), pay = T(day, 9, 'Acme', { dir: 'in' });
  const alert = T(day, 5, 'Bean There', { bk: { l4: '1111', mer: 'BT', amt: 5, date: day, card: 'credit' } });
  const all = [...hist, before, after, loan, named, pay, alert], go = s => { const l = C.pickCards(all, s, '2026-10-01'), a = C.accounts(l); return x => a(l.find(t => t.id === x.id)); };
  let at = go({});
  assert.deepEqual(at(before), { name: citi.account, guess: true, via: 'usual' });
  assert.deepEqual(at(after), { name: RH.account, guess: false, via: 'set' });
  assert.equal(at(loan).name, chk.account); assert.equal(at(named).name, citi.account); assert.equal(at(alert).via, 'bank'); assert.equal(at(pay).via, undefined, 'money in isn’t put on the card');
  assert.equal(go({ cardDefault: 'off' })(after).name, citi.account, 'no default: as before');
});

test('what repeats, hidden: a stopped subscription out of Recurring and its total until it charges again; two phones’ changes merge', () => {
  const gym = [1, 2, 3].map(m => T('2026-0' + m + '-12', 25, 'Old Gym', { cat: 'Fitness' })), bill = [8, 9, 10].map(m => T('2026-' + String(m).padStart(2, '0') + '-03', 60, 'Phone Co', { cat: 'Phone' }));
  const P = RAI(['Old Gym', 'monthly', 'membership'], ['Phone Co', 'monthly', 'bill'], ['Stream Box', 'monthly', 'subscription']);
  const rec = C.recurring([...gym, ...bill], '2026-10-20', P), g = rec.find(r => r.merchant === 'Old Gym'), ph = rec.find(r => r.merchant === 'Phone Co');
  assert.equal(g.active, false); assert.equal(ph.active, true);
  let s = Object.assign({}, P, { rhide: C.setHide({}, g, true, 5) });
  assert.ok(C.isHidden(g, s)); assert.ok(!C.isHidden(ph, s));
  assert.deepEqual(s.rhide['old gym'], { h: 1, last: '2026-03-12', n: 'Old Gym', at: 5 });
  // charged again after it was hidden: back by itself
  const again = C.recurring([...gym, T('2026-04-12', 25, 'Old Gym')], '2026-04-20', P).find(r => r.merchant === 'Old Gym');
  assert.ok(!C.isHidden(again, s), 'a new charge brings it back');
  assert.ok(!C.isHidden(g, Object.assign({}, P, { rhide: C.setHide(s.rhide, g, false, 6) })), 'shown again');
  // the This month tip counts what repeats without the hidden ones
  const tipOf = st => C.tips([...bill, ...[7, 8, 9].map(m => T('2026-' + String(m).padStart(2, '0') + '-05', 15, 'Stream Box'))], '2026-10', '2026-10-20', st).find(t => t.kind === 'recurring');
  const sb = C.recurring([7, 8, 9].map(m => T('2026-0' + m + '-05', 15, 'Stream Box')), '2026-09-20', P).find(r => r.merchant === 'Stream Box');
  assert.equal(tipOf(P).n, 2); assert.equal(tipOf(Object.assign({}, P, { rhide: C.setHide({}, sb, true, 1) })).n, 1);
  // two phones: the newer of each
  const m = C.mergeSettings({ at: 1, rhide: { 'old gym': { h: 1, last: '2026-03-12', n: 'Old Gym', at: 9 } } }, { at: 2, rhide: { 'old gym': { h: 0, last: '2026-03-12', n: 'Old Gym', at: 4 }, 'phone co': { h: 1, last: '2026-10-03', n: 'Phone Co', at: 5 } } });
  assert.deepEqual([m.rhide['old gym'].h, m.rhide['phone co'].h], [1, 1]);
  let many = {}; for (let i = 0; i < C.RHIDE_MAX + 5; i++) many = C.setHide(many, { merchant: 'M' + i, last: '2026-01-01' }, true, i);
  assert.equal(Object.keys(many).length, C.RHIDE_MAX);
});

test('a transaction hidden: out of every sum, kept as read, put back; a likely duplicate pointed out; two phones’ changes merge', () => {
  // Monarch emailed the same Cartier charge twice, a day apart, with two Monarch ids (and so two transactions)
  const c1 = T('2026-12-16', 3346.2, 'Cartier', Object.assign({ mid: '111' }, ROCKET)), c2 = T('2026-12-17', 3346.2, 'Cartier', Object.assign({ mid: '222' }, ROCKET));
  const other = T('2026-12-10', 50, 'Book Nook', ROCKET), list = C.merge([], [c1, c2, other]).list;
  assert.equal(list.length, 3, 'two alerts with different Monarch ids both stay as read');
  assert.equal(C.dupOf(list, c2).id, c1.id, 'the later one looks like a copy of the earlier');
  assert.equal(C.dupOf(list, c1).id, c2.id);
  assert.equal(C.dupOf(list, other), null);
  assert.equal(C.dupOf([c1, Object.assign({}, c2, { date: '2026-12-22', at: at('2026-12-22') })], c1), null, 'six days apart: not a copy');
  assert.equal(C.dupOf([c1, Object.assign({}, c2, { mid: '111' })], c1), null, 'the same Monarch id is merge’s job');
  assert.equal(C.dupOf([c1, Object.assign({}, c2, { amt: 3346.21 })], c1), null, 'another amount');
  assert.equal(C.unhidden(list, {}), list, 'nothing hidden: the same list');
  let s = { txhide: C.setTxHide({}, [c2.id], true, 5) };
  assert.deepEqual(s.txhide[c2.id], { h: 1, at: 5 });
  const v = C.unhidden(list, s);
  assert.deepEqual(v.map(x => x.id).sort(), [c1.id, other.id].sort());
  assert.deepEqual(C.hiddenOnly(list, s).map(x => x.id), [c2.id]);
  assert.ok(C.txHidden(c2, s) && !C.txHidden(c1, s));
  assert.equal(C.month(v, '2026-12').spent, 3396.2, 'the month counts it once');
  assert.equal(C.creditCards(v, '2026-12', RULES).spent, 3396.2, 'so does Credit cards');
  assert.equal(C.rewards(v, RULES).has(c2.id), false, 'and no cash back on the copy');
  assert.equal(C.dupOf(v, c1), null, 'once hidden, no copy left to point out');
  // read again: merge brings nothing back, since the hide is by its id
  assert.equal(C.unhidden(C.merge(list, [c2]).list, s).length, 2);
  // put back
  s = { txhide: C.setTxHide(s.txhide, [c2.id], false, 6) };
  assert.equal(C.unhidden(list, s).length, 3); assert.deepEqual(s.txhide[c2.id], { h: 0, at: 6 }, 'kept, with its time, to win over an older copy');
  // two phones: the newer of each
  const m = C.mergeSettings({ at: 1, txhide: { [c2.id]: { h: 1, at: 9 }, a: { h: 1, at: 2 } } }, { at: 2, txhide: { [c2.id]: { h: 0, at: 4 }, a: { h: 0, at: 3 }, b: { h: 1, at: 1 } } });
  assert.deepEqual([m.txhide[c2.id].h, m.txhide.a.h, m.txhide.b.h], [1, 0, 1]);
  let many = {}; for (let i = 0; i < C.TXHIDE_MAX + 5; i++) many = C.setTxHide(many, ['t' + i], true, i);
  assert.equal(Object.keys(many).length, C.TXHIDE_MAX); assert.ok(!many.t0 && many['t' + (C.TXHIDE_MAX + 4)], 'the oldest go first');
  // kept apart from the fixes: 400 newer fixes don't bring a hidden charge back
  let edits = {}; for (let i = 0; i < C.EDITS_MAX + 5; i++) edits = C.setEdit(edits, T('2026-10-01', 1, 'X'), { amt: 2 }, 100 + i);
  assert.ok(C.txHidden(c2, { edits, txhide: C.setTxHide({}, [c2.id], true, 5) }));
});

test('the monthly report: in, out and left over; biggest without the bills; Amazon and its six months; what repeats; the goal', () => {
  const PAY = { dir: 'in', cat: 'Paychecks', emoji: '💵' }, txs = [];
  for (const [ym, amz] of [['2026-09', 80], ['2026-10', 150], ['2026-11', 110], ['2026-12', 300]]) {
    txs.push(T(ym + '-01', 5000, 'Acme Payroll', PAY), T(ym + '-02', 2000, 'Mortgage Co', { cat: 'Mortgage' }), T(ym + '-10', amz, 'Amazon'), T(ym + '-15', ym === '2026-12' ? 17.99 : 15.99, 'Stream Box', { cat: 'Streaming' }));
  }
  txs.push(T('2026-12-11', 40, 'AMZN Mktp US'), T('2026-12-12', 25, 'Amazon Web Services', { cat: 'Software' }), T('2026-12-20', 700, 'Sofa Shop'), T('2026-12-21', 900, 'Returned Rug'), T('2026-12-28', 900, 'Returned Rug', { dir: 'in' }), T('2026-12-29', 10, 'Amazon', { dir: 'in' }));
  const r = C.report(txs, '2026-12', '2027-01-03', { cards: {}, goal: 1500 });
  assert.equal(r.income, 5000); assert.equal(r.spent, 2000 + 300 + 17.99 + 40 + 25 + 700 - 10); assert.equal(r.left, 1927.01); assert.equal(r.goal, 1500); assert.equal(r.sure, true);
  assert.deepEqual(r.top.map(x => x.merchant).slice(0, 2), ['Sofa Shop', 'Amazon'], 'no mortgage, and nothing refunded in full');
  assert.deepEqual(r.billList, [{ name: 'Mortgage Co', emoji: '🛍', total: 2000 }]);
  assert.equal(r.amazon.total, 330); assert.equal(r.amazon.n, 2);
  assert.deepEqual(r.amazon.run.map(x => x.total), [null, null, 80, 150, 110, 330], 'a month with nothing read isn’t zero');
  assert.equal(r.subs.n, 1); assert.deepEqual(r.subs.up, [{ name: 'Stream Box', was: 15.99, now: 17.99 }]); assert.deepEqual(r.subs.fresh, []);
  assert.ok(!r.merchants.some(m => /amazon$/i.test(m.name) || m.name === 'Mortgage Co'));
  // a paycheck that never came: the report isn't sure
  assert.equal(C.report(txs.filter(x => x.dir !== 'in' || x.date < '2026-12-01'), '2026-12', '2027-01-03', {}).sure, false);
  assert.equal(C.report(txs.map(x => x.date === '2026-12-01' ? { ...x, amt: 2500 } : x), '2026-12', '2027-01-03', {}).sure, false);
  assert.equal(C.report([], '2026-12', '2027-01-03', {}).spent, 0, 'nothing read: no errors');
  assert.equal(C.reportDue('2027-01-02'), ''); assert.equal(C.reportDue('2027-01-03'), '2026-12');
});

console.log(n + ' calc tests passed');
