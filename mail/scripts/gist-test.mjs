// mail/gist.js on made-up emails: the headline, and the code, amount or day a row shows, or rightly doesn't.
//   node mail/scripts/gist-test.mjs
import assert from 'assert/strict';
import fs from 'fs';
import vm from 'vm';
vm.runInThisContext(fs.readFileSync(new URL('../gist.js', import.meta.url), 'utf8'));
const G = globalThis.MailGist;
const SENT = new Date(2026, 11, 22, 9).getTime();   // a Tuesday
const f = (subject, snippet = '', { sent = SENT, later = 10 * 60e3 } = {}) => G.fact({ subject, snippet, date: sent }, sent + later)?.text ?? null;
const DAY = 86400e3;
let n = 0;
const eq = (got, want, say) => { assert.equal(got, want, say); n++; };

eq(G.headline('Re: Fwd: [EXTERNAL] dinner?', 'Sam'), 'Dinner?');
eq(G.headline('🎉 Northwind Bank: Your statement is ready', 'Northwind Bank'), 'Your statement is ready');
eq(G.headline('Your receipt | Juniper TV', 'Juniper TV'), 'Your receipt');
eq(G.headline('Hi', 'Sam'), 'Hi'); eq(G.headline('Re:', 'Sam'), 'Re:'); eq(G.headline('🎉', 'Sam'), '🎉');
eq(G.headline('A+ (really) - C++', 'C++'), 'A+ (really)');

// codes
eq(f('Your sign-in code', 'Use 482913 to finish signing in. It expires in 10 minutes'), '482 913');
eq(f('Your verification code is 7731'), '7731');
eq(f('G-552018 is your verification code'), '552 018');
eq(f('Sign in to Keypad', 'Your code: 120-884'), '120 884');
eq(f('Your verification code is 7731', '', { later: 2 * 3600e3 }), null, 'an old code is no use');
eq(f('Use code 20262026 for a promo code surprise'), null);
eq(f('New sign-in to your account', 'We noticed a sign-in in 2026 from a new phone'), null);
// amounts
eq(f('Your statement is ready', 'Balance $412.60. Payment is due December 28'), '$412.60');
eq(f('Your receipt', '$15.99 charged to card ending 1111'), '$15.99');
eq(f('Order confirmed', 'Subtotal $40.00 Shipping $5.00 Order total $1,045.00'), '$1,045.00');
eq(f('Your transactions', 'You spent $12.00 at Cafe and spent $30.00 at Diner'), null, 'two amounts and no total');
eq(f('Save $50 on your next purchase'), null); eq(f('$20 off your next payment'), null); eq(f('Earn a $200 bonus on every purchase'), null);
eq(f('Statement ready', 'Minimum payment $35.00. Balance $900.12'), '$900.12');
// days
eq(f('Your order is out for delivery', 'Arriving today between 2 and 5 PM'), 'Today');
eq(f('Your order is out for delivery', 'Track it here'), 'Today');
eq(f('Your order is out for delivery', 'Arriving today', { later: DAY }), null, 'yesterday’s today isn’t today');
eq(f('Shipped: lamp', 'Arriving tomorrow', { later: DAY }), 'Today', 'yesterday’s tomorrow is');
eq(f('Shipped: lamp', 'Expected delivery: Friday, December 25'), 'Fri');
eq(f('Delivered: your lamp'), 'Delivered'); eq(f('Your package was delivered'), 'Delivered');
eq(f('Time to check in', 'Your flight to Denver leaves tomorrow at 7:40 AM'), 'Tmrw 7:40 AM');
eq(f('Appointment reminder', 'You have an appointment on Jan 14, 2027 at 3:00 PM'), 'Jan 14');
eq(f('Reminder: visit on 1/4'), 'Jan 4', 'over the new year');
eq(f('Early dismissal on Friday', 'Pickup is at 11:30'), 'Fri');
eq(f('Library books', 'Two items are due tomorrow'), 'Due tomorrow');
eq(f('Your invoice is due 13/45'), null);
eq(f('Appointment confirmed', 'On December 1 we met'), null, 'gone by');
eq(f('Marketing news', 'What a year it has been'), null); eq(f('May we suggest a reservation?', 'You may like it'), null);
eq(G.fact({}, 0), null);
// every day of the week and a month's end, whichever it is sent on
for (let i = 0; i < 40; i++) { const sent = new Date(2027, 0, 10 + i, 20).getTime(); eq(f('Shipped', 'Arriving tomorrow', { sent }), 'Tomorrow'); }
console.log(n + ' gist checks passed');
