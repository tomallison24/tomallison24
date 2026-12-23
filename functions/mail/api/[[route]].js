// Cloudflare Pages Function for the Mail app (mail/): a company's own logo, for the emails it sends.
//
//   POST /mail/api/logos  { domains: ['acme.com', …] }   at most 40
//     -> { logos: { 'acme.com': 'data:image/png;base64,…' | null }, later: ['…'] }
//        null: it has none. later: not looked up yet (a few a time): ask again for those.
//
// Why a server: the phone asking each company's site (or a logo service) for a picture would tell
// it, with the phone's address, that you opened Mail. Here the site sees Cloudflare ask for its own
// icon, and no logo service is involved. Only domains are sent, never an address, a subject or who asked.
//
// Where a logo comes from, the first that answers with a picture:
//   1. BIMI, the logo a company publishes for its email (a DNS record, default._bimi.<domain>);
//   2. the icon its site gives phones (apple-touch-icon), then its largest other icon;
//   3. /apple-touch-icon.png, then /favicon.ico.
// Kept in ACCOUNTS as logo:<domain> for 30 days (none found: 3), for the whole family.
//
// It only ever fetches https, on the usual port, by name (never an address), a few KB at a time,
// and hands back a picture whose first bytes say it is one. A picture is only ever drawn in an <img>,
// where an SVG can't run anything.
import { kv, reply } from '../../../server/auth.js';

// domains in one ask; of those, looked up afresh; and requests spent on each (a Function may make 50)
const MAX_ASK = 40, MAX_LOOK = 3, MAX_GETS = 14;
const MAX_IMG = 80e3, MAX_HTML = 400e3, TIMEOUT_MS = 6000;
const DAY = 86400, KEEP = 30 * DAY, KEEP_NONE = 3 * DAY;
const UA = 'Mozilla/5.0 (compatible; site-icon-fetch/1.0)';
const DOH = 'https://cloudflare-dns.com/dns-query';

// A public name with a real ending: no addresses, ports, or a network's own names.
export function cleanDomain(d) {
  const s = String(d || '').trim().toLowerCase();
  if (s.length > 100 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}|xn--[a-z0-9-]{2,40})$/.test(s)) return null;
  return /(^|\.)(local|localhost|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/.test(s) ? null : s;
}
function safeUrl(u, base) {
  let x; try { x = new URL(u, base); } catch { return null; }
  return x.protocol === 'https:' && !x.port && !x.username && !x.password && cleanDomain(x.hostname) ? x : null;
}

// The first `max` bytes at most; null when there's more (cut: true keeps what came).
async function readUpTo(res, max, cut) {
  if (!res.body) return new Uint8Array(0);
  const r = res.body.getReader(), parts = []; let n = 0, over = false;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    parts.push(value); n += value.length;
    if (n > max) { over = true; r.cancel().catch(() => {}); break; }
  }
  if (over && !cut) return null;
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
// Redirects are followed one at a time, so each address is checked before it's asked.
async function get(spend, url, accept, max, cut) {
  let u = safeUrl(url);
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    for (let hop = 0; u && hop < 4 && spend.left-- > 0; hop++) {
      const res = await fetch(u.href, { redirect: 'manual', signal: ac.signal, headers: { 'User-Agent': UA, Accept: accept } });
      if (res.status >= 300 && res.status < 400) { u = safeUrl(res.headers.get('location') || '', u); continue; }
      if (!res.ok) return null;
      const bytes = await readUpTo(res, max, cut);
      return bytes && bytes.length ? { url: u, bytes } : null;
    }
  } catch { /* no answer, too slow, a bad certificate: none */ } finally { clearTimeout(timer); }
  return null;
}

// What the bytes are, whatever the site calls them.
export function kindOf(b) {
  const at = (i, ...v) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (at(0, 0, 0, 1, 0)) return 'image/x-icon';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  const head = new TextDecoder().decode(b.subarray(0, 1500)).replace(/^\uFEFF/, '').trimStart();
  return /^(<\?xml|<!--|<!doctype svg|<svg)/i.test(head) && /<svg[\s>]/i.test(head) ? 'image/svg+xml' : null;
}
async function picture(spend, url) {
  const r = await get(spend, url, 'image/*', MAX_IMG), type = r && kindOf(r.bytes);
  if (!type) return null;
  let s = ''; for (let i = 0; i < r.bytes.length; i += 8192) s += String.fromCharCode(...r.bytes.subarray(i, i + 8192));
  return 'data:' + type + ';base64,' + btoa(s);
}

async function bimi(spend, d) {
  const r = await get(spend, DOH + '?type=TXT&name=default._bimi.' + d, 'application/dns-json', 20e3);
  if (!r) return null;
  let j; try { j = JSON.parse(new TextDecoder().decode(r.bytes)); } catch { return null; }
  for (const a of j.Answer || []) {
    const txt = String(a.data || '').replace(/"\s*"/g, '').replace(/^"|"$/g, '');
    const l = /^v=BIMI1\b/i.test(txt) && /(?:^|;)\s*l=([^;\s]+)/i.exec(txt);
    if (l) return l[1];
  }
  return null;
}

// The icons a page names, best first: the phone's (big, and made to fill a tile), an SVG, then by size.
export function iconsIn(html, base) {
  const out = [];
  for (const [tag] of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const attr = n => { const m = new RegExp('\\s' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag); return m ? (m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, '&') : ''; };
    const rel = attr('rel').toLowerCase().split(/\s+/), touch = rel.some(r => r.startsWith('apple-touch-icon'));
    if (!touch && !rel.includes('icon')) continue;
    const u = attr('href') && safeUrl(attr('href'), base); if (!u) continue;
    const size = Math.max(0, ...attr('sizes').split(/\s+/).map(x => parseInt(x, 10) || 0));
    // much past 200 px is only more to send
    out.push({ url: u.href, score: (touch ? 2000 : /\.svg($|\?)/i.test(u.href) ? 1000 : 0) + (size > 200 ? 150 : size) });
  }
  return [...new Set(out.sort((a, b) => b.score - a.score).map(x => x.url))];
}

export async function findLogo(d) {
  const spend = { left: MAX_GETS }, home = h => get(spend, 'https://' + h + '/', 'text/html', MAX_HTML, true);
  const [svg, page] = await Promise.all([bimi(spend, d), home(d).then(r => r || home('www.' + d))]);
  const base = page ? page.url : new URL('https://' + d + '/');
  const named = page ? iconsIn(new TextDecoder().decode(page.bytes), base).slice(0, 2) : [];
  for (const u of [svg, ...named, new URL('/apple-touch-icon.png', base).href, new URL('/favicon.ico', base).href]) {
    const p = u && await picture(spend, u);
    if (p) return p;
  }
  return null;
}

export async function onRequest({ request, params, env }) {
  if ([].concat(params.route || []).join('/') !== 'logos') return reply({ error: 'not-found' }, 404);
  if (request.method !== 'POST') return reply({ error: 'method' }, 405);
  let body; try { body = await request.json(); } catch { return reply({ error: 'bad' }, 400); }
  if (!body || !Array.isArray(body.domains)) return reply({ error: 'bad' }, 400);
  const db = kv(env), domains = [...new Set(body.domains.slice(0, MAX_ASK).map(cleanDomain).filter(Boolean))];
  const logos = {}, unseen = [];
  await Promise.all(domains.map(async d => {
    const v = await db.get('logo:' + d);
    if (v == null) unseen.push(d); else logos[d] = v === '-' ? null : v;
  }));
  await Promise.all(unseen.slice(0, MAX_LOOK).map(async d => {
    logos[d] = await findLogo(d).catch(() => null);
    await db.put('logo:' + d, logos[d] || '-', { expirationTtl: logos[d] ? KEEP : KEEP_NONE }).catch(() => {});
  }));
  return reply({ logos, later: unseen.slice(MAX_LOOK) });
}
