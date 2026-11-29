// AllisonOS family accounts: the apps' side. The server is functions/aOS/api
// (rules in server/auth.js).
//
// Each Home Screen app has its own storage, but a passkey lives in the person's
// iCloud Keychain, tied to this site's address, so any app signs in with one Face
// ID tap. The session it gets back is kept in this app's own storage
// (localStorage aos.session) and sent with calls to the locked server routes
// (calendar/api, travel/api).
//
//   AllisonOS.account.fetch(url, opts, { quiet })   fetch, signed in; on a 401 it shows the
//                                        (quiet: hands the 401 back instead, for background jobs)
//                                        sign-in sheet once and tries again
//   AllisonOS.account.signIn()           Face ID -> session (needs a tap first)
//   AllisonOS.account.signUp({ name, code | invite })
//   AllisonOS.account.call(path, body)   the accounts API itself (aOS uses it)
//   AllisonOS.account.user() / .signOut() / .prompt()
//
// Claude, app by app, on this phone (aOS Account > AI helper, or the app's Settings > AI helper; the same rows, S.claude):
//   AllisonOS.claude.on(app)          -> false once Claude is turned off for that app here
//   AllisonOS.claude.set(app, on)        turns it on or off (localStorage aos.claude.<app>; never synced)
//   AllisonOS.claude.apps                [[id, name, what it uses Claude for]], in aOS Account's order (Use Claude in <name>)
// While it's off, every call from this phone to that app's Claude routes (CLAUDE below: Ipsy's chat
// and the work it does by itself) is answered here, before it leaves, with { error: 'ai-off' } (503):
// nothing from that app reaches Claude. Everything else in the app works as before.
(() => {
  'use strict';
  const A = window.AllisonOS = window.AllisonOS || {};
  if (A.claude) return;
  const CLAUDE = { aos: ['ipsy'], calendar: ['ipsy'], fitness: ['ipsy'], meals: ['ipsy', 'plan'], money: ['ipsy', 'check', 'ideas'],
    news: ['ipsy', 'summarize', 'ask'], sports: ['ipsy', 'summarize', 'ask'], notes: ['ipsy'], orders: ['ipsy', 'read'], podcasts: ['tags'], travel: ['ipsy', 'extract'] };
  const key = app => 'aos.claude.' + app;
  const on = app => { try { return localStorage.getItem(key(app)) !== 'off'; } catch { return true; } };
  const net = window.fetch;
  if (typeof net === 'function') window.fetch = function (input, init) {
    try {
      const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
      const m = u.origin === location.origin && /\/([A-Za-z]+)\/api\/([a-z]+)\/?$/.exec(u.pathname), app = m && m[1].toLowerCase();
      if (app && CLAUDE[app] && CLAUDE[app].includes(m[2]) && !on(app)) {
        return Promise.resolve(new Response(JSON.stringify({ error: 'ai-off', app }), { status: 503, headers: { 'Content-Type': 'application/json' } }));
      }
    } catch {}
    return net.apply(window, arguments);
  };
  A.claude = {
    on,
    set(app, v) { try { if (v) localStorage.removeItem(key(app)); else localStorage.setItem(key(app), 'off'); } catch {} dispatchEvent(new CustomEvent('aos:claude', { detail: { app, on: !!v } })); return !!v; },
    apps: [['aos', 'aOS Home', 'Chats with Ipsy across your apps.'], ['calendar', 'Calendar', 'Chats with Ipsy.'], ['fitness', 'Fitness', 'Chats with Ipsy about your patterns.'],
      ['meals', 'Meals', 'Chats with Ipsy, and writing the week’s plan.'], ['money', 'Money', 'Chats with Ipsy, the daily check and ideas for your categories.'],
      ['news', 'News', 'Chats with Ipsy, story summaries and questions about a story.'], ['notes', 'Notes', 'Chats with Ipsy.'],
      ['orders', 'Orders', 'Chats with Ipsy, and fixing orders read wrong from their emails.'], ['podcasts', 'Podcasts', 'Tags for your shows.'],
      ['sports', 'Sports', 'Chats with Ipsy, story summaries and questions about a story.'],
      ['travel', 'Travel', 'Chats with Ipsy, and filling in new bookings from their emails.']],
    routes: CLAUDE,
  };
})();
(() => {
  'use strict';
  const A = window.AllisonOS = window.AllisonOS || {};
  if (A.account) return;
  const me = document.currentScript;
  const API = new URL('../aOS/api/', (me && me.src) || location.href).href;
  const KEY = 'aos.session';
  const enc = new TextEncoder();
  const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0)); };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const save = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} };

  async function call(path, body, method) {
    const s = load(), headers = { 'Content-Type': 'application/json' };
    if (s && s.token) headers.Authorization = 'Bearer ' + s.token;
    const r = await fetch(API + path, { method: method || (body === undefined ? 'GET' : 'POST'), headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok) throw Object.assign(new Error(j.error || 'http-' + r.status), { status: r.status, data: j });
    return j;
  }
  const keep = j => { save({ token: j.token, user: j.user, at: Date.now() }); dispatchEvent(new CustomEvent('aos:account', { detail: j.user })); return j.user; };

  async function signIn() {
    if (!window.PublicKeyCredential) throw new Error('no-passkeys');
    const b = await call('signin/begin', {});
    const c = await navigator.credentials.get({ publicKey: { challenge: unb64u(b.challenge), rpId: b.rpId, userVerification: 'required', hints: ['client-device'], timeout: 120000 } });
    return keep(await call('signin/finish', { id: b.id, credId: b64u(c.rawId), clientDataJSON: b64u(c.response.clientDataJSON), authenticatorData: b64u(c.response.authenticatorData), signature: b64u(c.response.signature) }));
  }

  async function signUp({ name, code, invite }) {
    if (!window.PublicKeyCredential) throw new Error('no-passkeys');
    const b = await call('signup/begin', { name, code, invite });
    const c = await navigator.credentials.create({ publicKey: {
      challenge: unb64u(b.challenge), rp: b.rp,
      user: { id: unb64u(b.user.id), name: b.user.name + ' (AllisonOS)', displayName: b.user.name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
      hints: ['client-device'], attestation: 'none', timeout: 120000,
    } });
    const r = c.response;
    if (!r.getPublicKey || !r.getAuthenticatorData) throw new Error('old-browser');
    return keep(await call('signup/finish', { id: b.id, credId: b64u(c.rawId), clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.getAuthenticatorData()), spki: b64u(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() }));
  }

  // ---- the sign-in sheet: Face ID needs a tap, so a locked call asks for one ----
  const CSS = `
#aos-signin { position: fixed; inset: 0; z-index: 2147483600; display: flex; align-items: flex-end; justify-content: center; background: rgba(0,0,0,.32);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif; -webkit-font-smoothing: antialiased; opacity: 0; transition: opacity .25s;
  --s-bg: rgba(250,250,252,.97); --s-text: #0B0B0F; --s-muted: rgba(60,60,67,.62); --s-dot: rgba(0,0,0,.07);
  --s-pastel: linear-gradient(100deg, #6FA597 0%, #8193BC 34%, #BE918F 67%, #BC9C68 100%); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) #aos-signin { --s-bg: rgba(24,25,30,.97); --s-text: #fff; --s-muted: rgba(235,235,245,.62); --s-dot: rgba(255,255,255,.1);
  --s-pastel: linear-gradient(100deg, #A9D3C7 0%, #B9C6E0 34%, #E3C5C3 67%, #E9D6B4 100%); } }
html[data-theme="dark"] #aos-signin { --s-bg: rgba(24,25,30,.97); --s-text: #fff; --s-muted: rgba(235,235,245,.62); --s-dot: rgba(255,255,255,.1);
  --s-pastel: linear-gradient(100deg, #A9D3C7 0%, #B9C6E0 34%, #E3C5C3 67%, #E9D6B4 100%); }
#aos-signin.on { opacity: 1; }
#aos-signin .s-sheet { width: 100%; max-width: 520px; margin: 0 8px calc(env(safe-area-inset-bottom) + 8px); padding: 26px 22px 18px; border-radius: 30px; background: var(--s-bg);
  -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); color: var(--s-text); text-align: center; transform: translateY(30px); transition: transform .35s cubic-bezier(.2,.8,.2,1); }
#aos-signin.on .s-sheet { transform: none; }
#aos-signin .s-mark { font-size: 40px; font-weight: 800; letter-spacing: -1.5px; line-height: 1; }
#aos-signin .s-mark span { background: var(--s-pastel); -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-fill-color: transparent; }
#aos-signin h2 { margin: 14px 0 6px; font-size: 22px; }
#aos-signin p { margin: 0 0 4px; color: var(--s-muted); font-size: 15px; line-height: 1.4; }
#aos-signin button { display: block; width: 100%; height: 50px; margin-top: 14px; border: 0; border-radius: 999px; font-family: inherit; font-size: 17px; font-weight: 600; cursor: pointer; }
#aos-signin .s-go { background: var(--s-pastel); color: #10181A; border-radius: 17px; font-weight: 700; }
#aos-signin .s-not { height: 40px; margin-top: 6px; background: none; color: var(--s-muted); font-size: 15px; }
#aos-signin .s-err { min-height: 20px; margin-top: 10px; font-size: 14px; color: #D9534F; }
#aos-signin .s-new { margin-top: 6px; font-size: 13px; }`;
  let asking = null;
  function prompt(why) {
    if (asking) return asking;
    asking = new Promise(resolve => {
      if (!document.getElementById('aos-signin-css')) { const st = document.createElement('style'); st.id = 'aos-signin-css'; st.textContent = CSS; document.head.appendChild(st); }
      const el = document.createElement('div');
      el.id = 'aos-signin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Sign in to AllisonOS');
      el.innerHTML = `<div class="s-sheet"><div class="s-mark"><span>aOS</span></div><h2>Sign in to AllisonOS</h2>
        <p>${String(why || 'Your family account keeps this private.').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])}</p>
        <button type="button" class="s-go">Continue with Face ID</button><div class="s-err" role="status"></div>
        <p class="s-new">No account yet? Set one up in aOS, or ask for an invite.</p>
        <button type="button" class="s-not">Not now</button></div>`;
      document.body.appendChild(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
      const done = ok => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); asking = null; resolve(ok); };
      el.querySelector('.s-not').onclick = () => done(false);
      el.querySelector('.s-go').onclick = async () => {
        const err = el.querySelector('.s-err'); err.textContent = '';
        try { await signIn(); done(true); }
        catch (e) { err.textContent = e.name === 'NotAllowedError' ? 'No passkey found, or canceled. Set up your account in aOS first.' : e.message === 'unknown' ? 'That account isn\'t in the family any more.' : 'Couldn\'t sign in (' + (e.message || e.name) + ').'; }
      };
    });
    return asking;
  }

  // fetch, signed in: on a 401 from a locked route, ask once and try again. { quiet: true } for a
  // background job (a feed refresh on open, a timer): the 401 comes back as it is and nobody is asked;
  // the sign-in sheet is for a tap.
  async function authFetch(url, opts = {}, { quiet = false } = {}) {
    const go = () => { const s = load(), h = new Headers(opts.headers || {}); if (s && s.token) h.set('Authorization', 'Bearer ' + s.token); return fetch(url, Object.assign({}, opts, { headers: h })); };
    let r = await go();
    if (r.status !== 401) return r;
    let j = {}; try { j = await r.clone().json(); } catch {}
    if (j.error !== 'signin') return r;
    save(null);
    if (quiet) return r;
    if (await prompt()) r = await go();
    return r;
  }

  A.account = {
    fetch: authFetch, signIn, signUp, call, prompt,
    user: () => (load() || {}).user || null,
    token: () => (load() || {}).token || null,
    signOut: () => { save(null); dispatchEvent(new CustomEvent('aos:account', { detail: null })); },
    // Lost a phone: every other session of yours ends (other devices, and the other apps on
    // this one, which ask for Face ID again); this app keeps going with a fresh one. With
    // erase, each of those apps also erases aOS's data from its phone as it next opens.
    signOutOthers: async erase => keep(await call('signout-others', erase ? { erase: true } : {})),
  };

  // Gmail kept signed in (server/gmail.js, functions/aOS/api gmail/*): signed in once through aOS's server, Google's
  // long-lived key stays there, and an app asks it for an hour-long one when its own has run out, so the person
  // isn't asked every hour (only every 30 days). On only when the server has it set up (GET state says gmail: true,
  // kept by home/welcome.js as aos.gmail.on) and you're signed in to the family; otherwise the apps sign in on the
  // phone as before.
  //   AllisonOS.gmail.on()                                   -> set up here, and signed in
  //   AllisonOS.gmail.renewInto({ kind, store, me })         -> true once an hour-long key is in localStorage[store]
  //                                                            ({ t, exp, scope }, as the app's own sign-in keeps it)
  //   AllisonOS.gmail.start({ kind, hint, back })            -> Google's sign-in address (a tap: may ask for Face ID)
  //   AllisonOS.gmail.disconnect(email, kind)                   revoked at Google and forgotten on the server (every kind without one)
  const GON = 'aos.gmail.on';
  const gpost = async (path, body, quiet = true) => {
    const r = await authFetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), cache: 'no-store' }, { quiet });
    let j = {}; try { j = await r.json(); } catch {}
    if (r.status === 404 && j.error === 'off') { try { localStorage.removeItem(GON); } catch {} }
    return r.ok ? j : Object.assign({ error: j.error || 'http-' + r.status }, j);
  };
  A.gmail = {
    on: () => { try { return localStorage.getItem(GON) === '1' && !!(load() || {}).token; } catch { return false; } },
    async renewInto({ kind = 'read', store, me = '' } = {}) {
      let j; try { j = await gpost('gmail/token', { kind, email: me ? localStorage.getItem(me) || '' : '' }); } catch { return false; }
      if (!j || !j.token || !store) return false;
      try {
        localStorage.setItem(store, JSON.stringify({ t: j.token, exp: j.exp, scope: j.scope || '' }));
        localStorage.setItem(store + '.ever', '1');
        localStorage.setItem(store + '.until', String(j.until || ''));
        if (me && j.email) localStorage.setItem(me, j.email);
      } catch { return false; }
      return true;
    },
    async start({ kind = 'read', hint = '', back = location.pathname + location.search } = {}) {
      try { const j = await gpost('gmail/start', { kind, hint, back }, false); return j && j.url || null; } catch { return null; }
    },
    disconnect: (email, kind) => gpost('gmail/disconnect', Object.assign({ email: email || '' }, kind ? { kind } : {})).catch(() => null),
  };
})();
