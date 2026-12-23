// Mail's logo lookup (functions/mail/api) with a stand-in web and storage, plain Node, no network:
// where a logo comes from, what counts as a picture, what it will never fetch, and what is kept.
//   node mail/scripts/logos-api-test.mjs
import assert from 'assert/strict';
import { onRequest, cleanDomain, iconsIn, kindOf } from '../../functions/mail/api/[[route]].js';
import { onRequest as lock } from '../../functions/mail/api/_middleware.js';

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';
let web = {}, asked = [];
globalThis.fetch = async (u, o) => {
  asked.push(String(u)); assert.equal(o.redirect, 'manual');
  const r = web[u]; if (!r) return new Response('no', { status: 404 });
  if (r instanceof Error) throw r;
  return typeof r === 'string' && r.startsWith('->') ? new Response(null, { status: 301, headers: { location: r.slice(2) } }) : new Response(r);
};
const store = new Map(), ttl = new Map();
const db = { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v, o) => { store.set(k, v); ttl.set(k, o.expirationTtl); } };
const ask = async domains => { asked = []; const r = await onRequest({ request: new Request('https://aos.example/mail/api/logos', { method: 'POST', body: JSON.stringify({ domains }) }), params: { route: ['logos'] }, env: { ACCOUNTS: db } }); return r.json(); };
const dns = d => 'https://cloudflare-dns.com/dns-query?type=TXT&name=default._bimi.' + d;

await test('the logo a company publishes for its email comes first; kept, so it is looked up once', async () => {
  web = { [dns('bank.com')]: JSON.stringify({ Answer: [{ data: '"v=BIMI1; l=https://cdn.bank.com/l" "ogo.svg; a=https://x.com/v.pem"' }] }), 'https://cdn.bank.com/logo.svg': SVG, 'https://bank.com/': '<link rel="apple-touch-icon" href="/t.png">', 'https://bank.com/t.png': PNG };
  assert.equal((await ask(['bank.com'])).logos['bank.com'], 'data:image/svg+xml;base64,' + btoa(SVG));
  await ask(['Bank.com ']); assert.deepEqual(asked, []);
  assert.equal(ttl.get('logo:bank.com'), 30 * 86400);
});
await test('then its site\'s own icon, through a redirect; then the usual addresses', async () => {
  web = { 'https://shop.com/': '->https://www.shop.com/en/', 'https://www.shop.com/en/': '<LINK sizes=32x32 rel="icon" href="s.png"><link rel=\'apple-touch-icon\' href="../t.png?a=1&amp;b=2">', 'https://www.shop.com/t.png?a=1&b=2': PNG,
    'https://www.old.com/': '<html></html>', 'https://www.old.com/favicon.ico': Uint8Array.from([0, 0, 1, 0, 1]) };
  const { logos } = await ask(['shop.com', 'old.com']);
  assert.match(logos['shop.com'], /^data:image\/png/); assert.match(logos['old.com'], /^data:image\/x-icon/);
});
await test('no logo, a page in place of a picture, too big, or no answer: none, asked again in 3 days', async () => {
  web = { 'https://a.com/favicon.ico': '<!doctype html><p>Not found <svg></svg>', 'https://b.com/favicon.ico': new Uint8Array(90e3).fill(1).map((x, i) => i < 4 ? PNG[i] : x), 'https://c.com/': new Error('down') };
  assert.deepEqual((await ask(['a.com', 'b.com', 'c.com'])).logos, { 'a.com': null, 'b.com': null, 'c.com': null });
  assert.equal(ttl.get('logo:a.com'), 3 * 86400);
  await ask(['a.com']); assert.deepEqual(asked, []);
});
await test('a few new ones at a time, never past what a Function may ask for', async () => {
  web = new Proxy({}, { get: (_, u) => '->' + u });   // every address redirects to itself, for ever
  const r = await ask(['d.com', 'e.com', 'f.com', 'g.com', 'h.com']);
  assert.deepEqual(r.later, ['g.com', 'h.com']); assert.ok(asked.length <= 45, String(asked.length));
});
await test('only public names over https: no addresses, ports or a network\'s own names, not even by a redirect', async () => {
  for (const d of ['127.0.0.1', '10.0.0.1', 'localhost', 'router.local', 'a.internal', 'acme.com:8080', 'acme', 'a@b.com', 'a.com/x', '[::1]', '', null]) assert.equal(cleanDomain(d), null, String(d));
  assert.equal(cleanDomain('BBC.co.uk'), 'bbc.co.uk');
  web = { 'https://i.com/': '->http://i.com/x', 'https://www.i.com/': '->https://169.254.169.254/', 'https://i.com/apple-touch-icon.png': '->https://localhost/x' };
  assert.equal((await ask(['i.com', '127.0.0.1'])).logos['i.com'], null);
  assert.ok(asked.every(u => /^https:\/\/(www\.)?(i\.com|cloudflare-dns\.com)\//.test(u)), asked.join());
  assert.deepEqual(iconsIn('<link rel="icon" href="http://x.com/a.png"><link rel="icon" href="javascript:1"><link rel="stylesheet" href="/a.css">', 'https://x.com/'), []);
});
await test('what the bytes are, not what the site says', () => {
  assert.equal(kindOf(PNG), 'image/png'); assert.equal(kindOf(new TextEncoder().encode('<?xml version="1.0"?>\n' + SVG)), 'image/svg+xml'); assert.equal(kindOf(new TextEncoder().encode('<script>')), null);
});
await test('locked to the family; other addresses and shapes are refused', async () => {
  const req = () => new Request('https://aos.example/mail/api/logos', { method: 'POST', body: '{}' });
  const out = await lock({ request: req(), env: { ACCOUNTS: { get: async k => k === 'owner' ? 'x' : null, put: async () => {} } }, next: () => new Response('in') });
  assert.equal(out.status, 401);
  assert.equal((await onRequest({ request: req(), params: { route: ['logos'] }, env: { ACCOUNTS: db } })).status, 400);
  assert.equal((await onRequest({ request: req(), params: { route: ['x'] }, env: {} })).status, 404);
});
console.log(n + ' logo api tests passed');
