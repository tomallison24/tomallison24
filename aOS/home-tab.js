// aOS 2's Home: the home of every app. Not a launcher: each app opens inside aOS, over Home, and
// stays where you left it while you go back and forth (aOS1 sent you off to each app's own Home
// Screen icon; those still work, and Get on an app's page still adds one).
//
//   - The Ipsy bar at the top: type and it finds the app (Return opens the one it most likely is),
//     and what's in the apps (aOS/home-find.js, read from this phone, nothing sent anywhere); or
//     ask Ipsy, across the apps that have it (below, "Ipsy in aOS"). Today by your account.
//   - Favorites: Weather as a widget (today's weather), with four apps: the ones you pin (Edit, up
//     to four), then the apps you open most (the last 14 days, kept on this phone: aos.home.used),
//     then a starting four. (Calendar's card, what's next, is gone from Home: the
//     owner asked for it off; Calendar is an app like any other, and can be pinned.)
//   - Every app, in one card four across: A to Z, or the order you put them in (hold an app a moment, then drag it;
//     aos.home.order, which follows you between devices; A to Z puts them back). Mail's shows its unread count.
//   - Apps come and go: hold an app still and let go for its card (when you last opened it, its notifications, Take off
//     Home, or Rest it for 30 days, after which it comes back: aos.home.rest). Edit puts a − on each; either takes the app
//     off Home (the grid, Favorites, its widget, the brief), with Undo, and nothing in it is deleted. The App Store
//     (beside Today; aOS/app.js) has every app: Get puts one back, where it was. aos.home.off keeps the ones that
//     are off, so an app that's new to aOS starts on Home; it follows you between devices.
//   - No dock, and nothing floats over Home; on Today (or Search), Home floats at the bottom.
// Up to MAX_OPEN apps stay open inside aOS, where you left them; the one used longest ago is put
// away to open another.
//
// An app inside aOS: it slides in from the right and fills the screen, its own background running
// up under the status bar, with "‹ aOS" floating over its top left corner. Tap that, or swipe in
// from the left edge, to slide back to Home; hold it for the other open apps. aOS tells each app
// how much its own controls cover (window.aosHome.insets(), read by ../home/welcome.js in the app),
// so the app's content starts clear of them. Every app is on this same site, so inside aOS they all
// share one phone storage: one Face ID sign-in, one Light or dark.
//
// Tried first as a test page (labs/home/, "Swipe"), where the other ways of getting around were
// tried too, then in preview on the owner's phone; aOS2 made it aOS's own.
'use strict';
(() => {
  window.aosHome = window.aosHome || {};   // before any app opens: welcome.js in it looks for this
  const W = AllisonOS.welcome, D = W.data, $ = id => document.getElementById(id), body = document.body;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  // Home takes the Apps tab's place and opens first. The dock gives way to a Home button off Home
  // (paintQuick, below); Today moves up by your account, on Home, and the Ipsy bar does Search's job.
  const HOME_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5H14v-6h-4v6H5.5A1.5 1.5 0 0 1 4 19.5z"/></svg>';
  const HOME = 'Home';
  const STORE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 8.5h13l1 10a2 2 0 0 1-2 2.2h-11a2 2 0 0 1-2-2.2z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/></svg>';
  const appsTab = document.querySelector('[data-tab="apps"]');
  appsTab.dataset.tab = 'home';
  appsTab.innerHTML = HOME_SVG + HOME;
  appsTab.parentNode.insertBefore(appsTab, appsTab.parentNode.querySelector('[data-tab]'));
  const bar = document.querySelector('nav.bar'), quick = document.createElement('div');
  quick.className = 'quick'; quick.setAttribute('aria-label', 'Back to Home');
  bar.classList.add('quickbar'); bar.append(quick);
  const head = $('home').querySelector('.head'), acct = head.querySelector('[data-acct]'), acts = document.createElement('div');
  acts.className = 'hacts';
  acts.innerHTML = `<button type="button" class="hbtn" data-tab="apps" aria-label="App Store">${STORE_SVG}</button><button type="button" class="hbtn" data-tab="today" aria-label="Today">${document.querySelector('.tabs [data-tab="today"] svg').outerHTML}</button>`;
  head.append(acts); acts.append(acct);
  let tab = 'home', briefOpen = false;   // briefOpen: the brief on Home (paintBrief, below)
  let hold = null, quiet = 0;   // an app held in Every app, to move it; until when a click is its drop's, not a tap (below)
  const arranging = () => !!(hold && hold.on);
  const showTab = window.aosTabs.show;
  window.aosTabs.show = t => { if (t !== tab) { foldBrief(); setEdit(false); } showTab(t); tab = t; paintQuick(); };
  acts.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) window.aosTabs.show(b.dataset.tab); });
  showTab('home');   // (the apps along the bottom are drawn with Home, below)

  // the apps on Home (aOS itself isn't one of them)
  const ALL = ['calendar', 'meals', 'notes', 'house', 'orders', 'weather', 'news', 'sports', 'mail', 'clock', 'podcasts', 'travel', 'places',
    'fitness', 'drinks', 'money', 'improve', 'sparkle', 'school', 'junction'].filter(id => D.APPS.includes(id));
  const known = id => ALL.includes(id);
  const name = id => D.NAMES[id] || id;
  const az = ids => ids.slice().sort((a, b) => name(a).localeCompare(name(b), 'en', { sensitivity: 'base' }));
  // Every app's order: A to Z, or the order you put them in (aos.home.order); an app that's new since goes at the end, A to Z
  const ORDER = 'aos.home.order';
  const readOrder = () => { const o = get(ORDER, []); return Array.isArray(o) ? [...new Set(o.filter(known))] : []; };
  let order = readOrder();
  const wholeOrder = () => [...order, ...az(ALL.filter(id => !order.includes(id)))];
  // the apps taken off Home (the App Store has them); every other one is on it
  const OFF = 'aos.home.off';
  const readOff = () => { const o = get(OFF, []); return Array.isArray(o) ? [...new Set(o.filter(known))] : []; };
  let off = readOff();
  const on = id => known(id) && !off.includes(id);
  // the ones resting: off Home until a day (its number, dayNo), when they come back by themselves
  const REST = 'aos.home.rest', REST_DAYS = 30;
  const resting = id => on(id) ? 0 : +(get(REST, {}) || {})[id] || 0;
  const everyOrder = () => wholeOrder().filter(on);
  const tag = id => (D.TOURS[id] && D.TOURS[id].tag) || '';
  // each app's icon in its own design (design.<app>, ../home/design.js: nothing kept means Vintage),
  // the design it opens in here
  const icon = id => { let d = null; try { d = localStorage.getItem(id === 'clock' ? 'allison-clock-v1' : 'design.' + id); if (id === 'clock') d = ((JSON.parse(d) || {}).set || {}).design; } catch {}
    if (RETIRED.test(d || '')) d = 'linen';
    const mine = document.documentElement.dataset.look; if (!d && /^(linen|material)$/.test(mine)) d = mine;   // an app not told its look yet (or Clock, whose look went with a reset) wears aOS's
    if (!/^(linen|material)$/.test(d || '')) return `../${id}/icon-180.png`;
    return `../${id}/icon-${d}${isDark() ? '-dark' : ''}-180.png`; };   // at night, the look's dark tile
  const RETIRED = /^(glass|neon|layers|grid)$/;   // looks that were retired (../home/design.js): Linen now
  const isDark = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches); };

  const MAX_OPEN = 4, MAX_PINS = 4, OPEN = 'aos.home.open', PINS = 'aos.home.picks', USED = 'aos.home.used';
  // Weather is a widget at the top of Favorites, so it's never among its four apps
  const WIDGETS = ['weather'];
  const pinnable = id => on(id) && !WIDGETS.includes(id);
  const STARTERS = ['meals', 'notes', 'mail', 'travel'];

  // ---- how much each app is used: the days it was opened, on this phone ----
  const dayNo = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  function noteUse(id) {
    const u = get(USED, {}), d = dayNo();
    u[id] = [...(u[id] || []).filter(x => d - x < 14), d].slice(-60);
    put(USED, u);
  }
  function mostUsed() {
    const u = get(USED, {}), d = dayNo();
    return Object.entries(u).filter(([id]) => pinnable(id))
      .map(([id, a]) => [id, a.filter(x => d - x < 14).length, Math.max(...a)])
      .filter(x => x[1]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).map(x => x[0]);
  }
  // Favorites, mixed: pinned first, then the most used, then the starting four
  const readPins = () => get(PINS, []).filter(id => known(id) && !WIDGETS.includes(id)).slice(0, MAX_PINS);
  let pins = readPins();
  function favorites() {
    const out = pins.filter(pinnable).slice(0, MAX_PINS).map(id => ({ id, why: 'pin' }));
    for (const id of mostUsed()) if (out.length < 4 && !out.some(f => f.id === id)) out.push({ id, why: 'used' });
    for (const id of [...STARTERS, ...ALL]) if (out.length < 4 && pinnable(id) && !out.some(f => f.id === id)) out.push({ id, why: 'start' });
    return out;
  }

  // ---- Home ----
  let open = get(OPEN, []).filter(known).slice(0, MAX_OPEN);   // in the order they were opened
  let used = open.slice();                                      // the same, the one used longest ago first
  let current = null;                                           // the app showing, or null: aOS
  const frames = {};                                            // id -> its .frame, while it's open
  // Updates under way in the apps (AllisonOS.updating in ../home/welcome.js: Orders, Travel and Money reading Gmail,
  // Ipsy checking what they read, Mail's sorting). While one runs, its app isn't put away to open another, nor started
  // again for settings from another device, a look or data moved in: that waits until it's done (whenFree). An app
  // says so again every minute; one silent for three minutes (a frame that stopped without a word) counts as done.
  const busy = {};                                              // id -> Map(task -> when it last said so)
  const STALE = 3 * 6e4, afterBusy = {}, restartLater = new Set();
  function isBusy(id) {
    const m = busy[id]; if (!m) return false;
    for (const [t, at] of m) if (Date.now() - at > STALE) m.delete(t);
    return m.size > 0;
  }
  function freed(id) {
    if (isBusy(id)) return;
    const fns = afterBusy[id] || []; delete afterBusy[id];
    fns.forEach(fn => { try { fn(); } catch {} });
    if (prefsHeld.delete(id)) syncPrefs();                             // its settings, held back while it was busy
  }
  const whenFree = (id, fn) => { if (isBusy(id)) (afterBusy[id] = afterBusy[id] || []).push(fn); else fn(); };
  window.aosHome.updating = (id, task, on) => {
    if (!known(id)) return;
    const m = busy[id] || (busy[id] = new Map());
    if (on) m.set(String(task), Date.now()); else { m.delete(String(task)); freed(id); }
    if (!m.size) delete busy[id];
  };
  setInterval(() => { for (const id of new Set([...Object.keys(afterBusy), ...prefsHeld])) freed(id); }, 30e3);   // the stale ones
  // An app opened again from scratch (out of sight: it closes first, so it saves what it has); the one on screen
  // when you leave it
  function restart(id) {
    const box = frames[id]; if (!box) return;
    if (id === current) { restartLater.add(id); return; }
    const f = box.firstChild; f.moving = true;
    f.addEventListener('load', () => { f.moving = false; if (frames[id] === box) point(f, `../${id}/`); }, { once: true });
    point(f, 'about:blank');
  }
  const editing = () => body.classList.contains('editing');
  const STAR = on => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  // Mail's unread count, on its icon on Home rather than on aOS's Home Screen icon: Mail inside aOS
  // hands it over (window.aosHome.unread) and keeps it in the "unread" cache, which Mail's sw.js
  // also writes when a push brings a new count
  const unread = {};
  window.aosHome.unread = (id, n) => { const was = unread[id] || 0; unread[id] = n > 0 ? n : 0; if (unread[id] !== was) paintHome(); };
  const readUnread = () => { try { caches.open('unread').then(c => c.match('/unread/mail')).then(r => r ? r.text() : '0').then(n => window.aosHome.unread('mail', +n || 0)).catch(() => {}); } catch {} };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') readUnread(); });
  // the widgets keep up: on opening aOS, back on the phone, and every minute while Home is showing.
  // The forecast is fetched again when Weather's last one is over 10 minutes old (aOS/home-find.js).
  const onHome = () => !current && tab === 'home' && document.visibilityState === 'visible';
  const freshen = () => { if (window.aosFind && aosFind.refreshWeather) aosFind.refreshWeather().then(got => { if (got) paintHome(); }, () => {}); };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') foldBrief(); if (onHome()) { wakeApps(); paintHome(); freshen(); } syncPrefs(); });
  setInterval(() => { if (onHome() && !editing()) { paintHome(); freshen(); } }, 60e3);
  // Settings that follow you between your devices (aOS/prefs-sync.js): on opening aOS, coming back to it
  // or leaving it, and back on Home from an app (where most of them change). What came from another
  // device: aOS's own look, light or dark and Favorites at once; an app open out of sight starts again
  // with its settings; the app on screen gets them once you leave it.
  // An app in the middle of an update (reading Gmail, say) gets its settings once it's done, as the one on screen does.
  const prefsHeld = new Set();
  const waits = id => { if (id === current) return true; if (isBusy(id)) { prefsHeld.add(id); return true; } return false; };
  const syncPrefs = () => { if (window.aosPrefs && AllisonOS.account) aosPrefs.sync({ apps: D.APPS, account: AllisonOS.account, wait: waits, ready: prefsReady, applied: prefsCame }).catch(() => {}); };
  // an app open out of sight closes first (it may save what it has as it goes), then opens again with them
  const prefsReady = apps => Promise.all(apps.filter(id => frames[id] && id !== current && !isBusy(id)).map(id => new Promise(ok => {
    const f = frames[id].firstChild; f.moving = true;
    f.addEventListener('load', ok, { once: true }); setTimeout(ok, 3000); point(f, 'about:blank');
  })));
  function prefsCame(apps) {
    for (const id of apps) {
      if (id === 'aos') {
        try { const l = localStorage.getItem('aos.look'); if (window.aosLook && /^(vintage|linen|material)$/.test(l || '') && aosLook.get() !== l) aosLook.set(l); } catch {}
        if (W.theme) W.theme.set(W.theme.read());
        pins = readPins();
        order = readOrder();
        off = readOff(); dispatchEvent(new Event('aos:apps')); setTimeout(wakeApps);
        setEdit(false);
      } else if (frames[id]) { const f = frames[id].firstChild; if (f.moving) { f.moving = false; point(f, `../${id}/`); } }
    }
    paintHome(true);   // an app's design changes its icon
  }
  addEventListener('aos:account', e => { if (e.detail) syncPrefs(); });
  // a look picked in Appearance is every app's: an app open out of sight closes first (so it can't save its old design
  // over the new one), every app's design is written (aOS/look.js), then they open again in it
  // (one in the middle of an update opens again in it once it's done)
  const everyLook = look => {
    const later = D.APPS.filter(id => frames[id] && id !== current && isBusy(id));
    const done = () => { aosLook.set(look, { apps: D.APPS }); prefsCame(D.APPS); syncPrefs(); later.forEach(id => whenFree(id, () => restart(id))); };
    if (!D.APPS.some(id => frames[id] && id !== current)) return done();   // none open: at once
    return prefsReady(D.APPS).then(done);
  };
  // Home is drawn again often (back on the phone, every minute, a new unread count, a new forecast).
  // Only what changed is replaced, and never under a finger: iOS drops a tap whose button is swapped
  // out between touching and lifting (the Weather widget, tapped as aOS came back, didn't open).
  let down = false, upAt = 0, later = null;
  addEventListener('pointerdown', () => { down = true; }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { down = false; upAt = Date.now(); }, true);
  const tpl = document.createElement('template');
  function setHTML(el, html) {
    if (el._html === html) return;
    tpl.innerHTML = html;
    const now = [...el.children], next = [...tpl.content.children];
    if (now.length === next.length) next.forEach((n, i) => { if (!now[i].isEqualNode(n)) now[i].replaceWith(n); });
    else el.replaceChildren(...next);
    el._html = html;
  }
  // off Home (Today, Search), Home floats at the bottom; on Home, nothing does
  function paintQuick() {
    quick.hidden = tab === 'home';
    if (!quick.firstChild) { quick.innerHTML = `<button type="button" class="qhome" aria-label="${HOME}">${HOME_SVG}</button>`; quick.firstChild.onclick = () => window.aosTabs.show('home'); }
  }
  // an app's icon, with its count on it: Mail's unread, and what the brief counts (aOS/home-find.js badges):
  // deliveries due today and pickups waiting on Orders, reminders due today or late on Notes, Home Assistant updates on Home
  let due = {};
  const count = id => unread[id] || due[id] || 0;
  const COUNTED = { mail: n => n + ' unread', orders: n => n + ' due today or waiting', notes: n => n + (n === 1 ? ' reminder' : ' reminders') + ' due', house: n => n + (n === 1 ? ' update' : ' updates') + ' waiting' };
  const ic = id => { const n = count(id);
    return `<span class="ic"><img src="${icon(id)}" alt="" draggable="false">${n ? `<em class="unread" aria-hidden="true">${n > 99 ? '99+' : n}</em>` : ''}</span>`; };
  const label = id => { const n = count(id); return esc(name(id)) + (n ? ', ' + (COUNTED[id] ? COUNTED[id](n) : n + ' new') : ''); };
  // the Weather widget's sky, as it is outside (aosFind.weather().kind, Weather's own words): the sun glowing, stars
  // twinkling, clouds drifting, rain or snow falling, a flash of lightning, the wind. Each drop has its place and pace
  // worked out from its number, so the widget drawn again is the same and isn't replaced (setHTML).
  const SKY = { sunny: 'sun', 'clear-night': 'stars', partlycloudy: 'sun clouds', cloudy: 'clouds', fog: 'clouds fog', rainy: 'clouds rain', pouring: 'clouds rain heavy',
    'lightning-rainy': 'clouds rain flash', lightning: 'clouds flash', snowy: 'clouds snow', 'snowy-rainy': 'clouds rain snow', hail: 'clouds snow', windy: 'wind', 'windy-variant': 'wind clouds' };
  function sky(kind) {
    const has = (SKY[kind] || '').split(' ').filter(Boolean); if (!has.length) return '';
    const bits = (cls, n, f) => Array.from({ length: n }, (_, i) => `<i class="${cls}" style="${f(i)}"></i>`).join('');
    const at = (i, k) => ((i * k) % 97) / 97;   // 0..1, spread out
    return `<span class="wsky ${has.join(' ')}" aria-hidden="true">`
      + (has.includes('stars') ? bits('st', 9, i => `left:${8 + at(i, 37) * 84}%;top:${6 + at(i, 59) * 60}%;--d:${(-at(i, 23) * 3).toFixed(2)}s`) : '')
      + (has.includes('clouds') ? bits('cl', 2, i => `top:${14 + i * 26}%;--d:${-i * 9}s;--t:${26 + i * 8}s`) : '')
      + (has.includes('rain') ? bits('rn', has.includes('heavy') ? 22 : 14, i => `left:${at(i, 41) * 100}%;--d:${(-at(i, 67) * 1.2).toFixed(2)}s;--t:${(0.7 + at(i, 29) * 0.5).toFixed(2)}s`) : '')
      + (has.includes('snow') ? bits('sn', 12, i => `left:${at(i, 43) * 100}%;--d:${(-at(i, 71) * 6).toFixed(2)}s;--t:${(4 + at(i, 31) * 3).toFixed(2)}s`) : '')
      + (has.includes('wind') ? bits('wd', 3, i => `top:${30 + i * 18}%;--d:${-i * 1.1}s`) : '')
      + '</span>';
  }
  const minus = id => `<button type="button" class="hrm" data-off="${id}" aria-label="Remove ${esc(name(id))} from Home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg></button>`;
  function paintHome(now = false) {   // now: a change you just made (a pin, back on Home), drawn at once
    if (!now && (down || Date.now() - upAt < 450)) { clearTimeout(later); later = setTimeout(paintHome, 500); return; }   // a finger on the screen: once it's lifted
    $('hdate').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
    paintQuick();
    const F = window.aosFind || {}, wx = F.weather ? F.weather() : null;
    try { due = F.badges ? F.badges() : {}; } catch { due = {}; }
    paintBrief(F.brief ? F.brief() : null);
    const tiles = favorites().map(f => `<button type="button" class="fav${f.why === 'pin' ? ' pinned' : ''}" data-open="${f.id}" data-fav="${f.id}" aria-label="${label(f.id)}">${ic(f.id)}<i class="pin" aria-hidden="true">${STAR(f.why === 'pin')}</i><b>${esc(name(f.id))}</b></button>`).join('');
    setHTML($('favs'), (on('weather') ? `<button type="button" class="wid wx" data-open="weather" data-kind="${wx ? esc(wx.kind || '') : ''}" style="--c:${appHue('weather')}" aria-label="Weather${wx ? `: ${esc(wx.temp)}, ${esc(wx.text)}` : ''}">
        ${sky(wx && wx.kind)}<span class="wh"><img src="${icon('weather')}" alt="">${wx && wx.place ? esc(wx.place) : 'Weather'}</span>
        <span class="big">${wx ? esc(wx.temp) : '–'}</span><small>${wx ? esc(wx.text) : 'Open for the forecast'}</small>${wx && wx.hilo ? `<small>${esc(wx.hilo)}</small>` : ''}</button>` : '')
      + tiles);
    if (arranging()) return;   // an app held and moving: drawn again once it's put down
    $('azBtn').hidden = !order.length;
    setHTML($('spaces'), everyOrder().map(id =>
      `<div class="happ" role="button" tabindex="0" data-open="${id}" data-every="${id}" aria-label="${label(id)}">${ic(id)}${pinnable(id) ? `<button type="button" class="hpin${pins.includes(id) ? ' on' : ''}" data-pin="${id}" aria-label="${pins.includes(id) ? 'Unpin' : 'Pin'} ${esc(name(id))}">${STAR(pins.includes(id))}</button>` : ''}${minus(id)}<b>${esc(name(id))}</b></div>`).join('') || '<p class="hnone">No apps on Home. Get some in the App Store, at the top.</p>');
  }
  // ---- the brief (aOS/home-find.js brief): worked out on the phone each time Home is drawn; a line
  // opens its app. It's folded to one row (its apps' icons and how many things); a tap on that row opens or folds it.
  // It's folded again whenever you come back to Home: opening aOS, back from an app or from Today, back on the phone.
  // (The next trip's card under it, from brief().trip, is gone: the owner asked for it off Home.) ----
  function foldBrief() {
    if (!briefOpen) return;
    briefOpen = false;
    const c = document.querySelector('#hbrief .brief'); if (!c) return;
    c.classList.remove('open'); c.querySelector('[data-brief]').setAttribute('aria-expanded', 'false');
  }
  try { localStorage.removeItem('aos.brief.open'); } catch {}   // it used to be kept open
  const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  function paintBrief(b) {
    const lines = b ? b.lines.filter(l => on(l.app)) : [];
    const hour = new Date().getHours(), part = hour < 12 ? 'This morning' : hour < 17 ? 'This afternoon' : 'This evening';
    const apps = [...new Set(lines.map(l => l.app))].slice(0, 4), many = lines.length === 1 ? '1 thing' : lines.length + ' things';
    setHTML($('hbrief'), (lines.length ? `<div class="wid brief${briefOpen ? ' open' : ''}" style="--c:${appHue('calendar')}">
        <button type="button" class="bhead" data-brief aria-expanded="${briefOpen}" aria-controls="blines" aria-label="${part}: ${many}"><em>${part}</em><span class="bsum" aria-hidden="true">${apps.map(a => `<img src="${icon(a)}" alt="">`).join('')}<b>${many}</b>${CHEV}</span></button>
        <div class="blines" id="blines"><div class="bin">${lines.map((l, i) =>
        `<button type="button" class="bl" data-open="${l.app}" style="--i:${i}" aria-label="${esc(name(l.app))}: ${esc(l.text)}"><img src="${icon(l.app)}" alt=""><span translate="no">${esc(l.text)}</span></button>`).join('')}</div></div></div>` : ''));
  }
  $('hbrief').addEventListener('click', e => {
    const head = e.target.closest('[data-brief]');
    if (head) { briefOpen = !briefOpen; head.parentNode.classList.toggle('open', briefOpen); head.setAttribute('aria-expanded', briefOpen); } });

  const appHue = id => (window.aosAppHue && aosAppHue(id)) || '129,147,188';
  function togglePin(id) {
    if (pins.includes(id)) pins = pins.filter(x => x !== id);
    else if (pins.filter(pinnable).length >= MAX_PINS) return toast('Four at most: unpin one first');
    else pins = [...pins, id];
    put(PINS, pins); paintHome(true); syncPrefs();
  }
  // Edit, and Done: the icons jiggle, each with its star and its − (also: an app held still and let go). A tap on
  // the page between the apps is Done too, and so is leaving Home.
  const EDITS = ['favEdit', 'allEdit'];
  function setEdit(yes) {
    if (yes === editing()) return;
    body.classList.toggle('editing', yes);
    for (const id of EDITS) $(id).textContent = yes ? 'Done' : 'Edit';
    $('favHint').hidden = !yes;
  }
  for (const id of EDITS) $(id).onclick = () => setEdit(!editing());
  $('home').addEventListener('click', e => { if (editing() && !e.target.closest('button, input, .happ, .fav, .wid')) setEdit(false); });
  // ---- an app taken off Home, or put back (the App Store's Get) ----
  function keepOff(list) { off = list; put(OFF, off); dispatchEvent(new Event('aos:apps')); paintHome(true); syncPrefs(); }
  function keepRest(id, day) { const r = { ...get(REST, {}) }; if (!day && !(id in r)) return; if (day) r[id] = day; else delete r[id]; put(REST, r); }
  function addApp(id, say = true) { if (!known(id) || on(id)) return; keepRest(id, 0); keepOff(off.filter(x => x !== id)); if (say) toast(`Added ${name(id)} to Home.`); }
  const dayName = d => new Date(d * 864e5).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  function removeApp(id, rest = false) {
    if (!on(id)) return;
    const back = dayNo() + REST_DAYS;
    keepRest(id, rest ? back : 0); keepOff([...off, id]);
    // open out of sight, it's put away too (one in the middle of an update, once it's done); what it keeps stays on the phone
    whenFree(id, () => { if (!on(id) && id !== current && !working.has(id)) drop(id); });
    toast(rest ? `${name(id)} is off Home until ${dayName(back)}.` : `Removed ${name(id)}.`, 4000, () => addApp(id, false));
  }
  // the ones whose rest is over
  function wakeApps() {
    const due = off.filter(id => resting(id) && resting(id) <= dayNo()); if (!due.length) return;
    for (const id of due) keepRest(id, 0);
    keepOff(off.filter(id => !due.includes(id)));
    toast(due.length === 1 ? `${name(due[0])} is back on Home.` : `${due.length} apps are back on Home.`, 4000);
  }
  // ---- an app's notifications, on or off: on its card and its App Store page. An app taken off Home would
  // otherwise go on notifying you. Money's and Fitness's come from aOS's server, which leaves out the apps in
  // aos.notify.off (server/push.js alertsOff), on all your devices; Notes and Mail each signed this phone up
  // themselves, so turning one off here ends that, and turning it on again is in the app's own Settings.
  const QUIET = 'aos.notify.off', ALERTS = { money: 'Its monthly report.', fitness: 'When a vital is off your usual.', notes: 'Reminders and nudges, on this phone.', mail: 'New mail, on this phone.' };
  const OWN = { notes: { on: () => !!(get('allison-notes-v1-push', {}) || {}).on, off: () => put('allison-notes-v1-push', { ...get('allison-notes-v1-push', {}), on: false }) },
    mail: { on: () => { try { return !!localStorage.getItem('mail.notify'); } catch { return false; } }, off: () => { try { localStorage.removeItem('mail.notify'); } catch {} } } };
  const quietApps = () => { const q = get(QUIET, []); return Array.isArray(q) ? q : []; };
  // true or false; null: it has none to turn off here
  function alerts(id) {
    if (OWN[id]) return OWN[id].on() || null;
    if (!ALERTS[id] || !AllisonOS.account || !AllisonOS.account.token()) return null;
    if (id === 'fitness') { try { if (localStorage.getItem('allison-fitness-v1-vitals-alerts') === '0') return null; } catch {} }   // off in its own Settings
    return !quietApps().includes(id);
  }
  const alertRow = id => { const a = alerts(id); return a == null ? '' : AllisonOS.settings.section('', AllisonOS.settings.toggle({ title: 'Notifications', sub: ALERTS[id], on: a, data: { alerts: id } })); };
  async function setAlerts(id, yes) {
    if (!OWN[id]) { put(QUIET, yes ? quietApps().filter(x => x !== id) : [...new Set([...quietApps(), id])]); syncPrefs(); return true; }
    if (yes) return false;
    const reg = await navigator.serviceWorker.getRegistration(`../${id}/`), sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
    if (sub && !(await sub.unsubscribe())) return false;
    OWN[id].off();
    whenFree(id, () => { if (id !== current && frames[id]) restart(id); });   // open out of sight: it reads that they're off
    return true;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-alerts]'); if (!b) return;
    const id = b.dataset.alerts, yes = b.getAttribute('aria-checked') !== 'true';
    b.disabled = true;
    const ok = await setAlerts(id, yes).catch(() => false);
    b.disabled = false;
    if (ok) b.setAttribute('aria-checked', yes);
    const sub = b.querySelector('small, .st-sub');
    if (sub && OWN[id]) sub.textContent = ok ? `Off. Turn them on again in ${name(id)}'s Settings.` : 'Couldn\'t turn them off. Try again.';
    if (ok && OWN[id]) b.disabled = true;
  });
  // ---- an app's card: hold an app still and let go (or right-click it). When you last opened it, its
  // notifications, and the ways off Home ----
  function lastUse(id) {
    const d = Math.max(0, ...(get(USED, {})[id] || [])), n = dayNo() - d;
    if (!d) return tag(id);
    return 'Last opened ' + (n < 1 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : n < 60 ? `${Math.floor(n / 7)} weeks ago` : `${Math.floor(n / 30)} months ago`);
  }
  function appCard(id) {
    if (!on(id) || document.querySelector('.acard')) return;
    const el = document.createElement('dialog');
    el.className = 'sheet acard'; el.setAttribute('aria-labelledby', 'acName');
    el.innerHTML = `<div class="ach"><img src="${icon(id)}" alt=""><div><h2 id="acName">${esc(name(id))}</h2><p>${esc(lastUse(id))}</p></div><button type="button" class="acx" aria-label="Done"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></div>
      ${alertRow(id)}
      <div class="acb"><button type="button" class="acgo" data-do="off">Take off Home</button><button type="button" data-do="rest">Rest it for ${REST_DAYS} days</button><button type="button" data-do="edit">Edit Home</button></div>
      <p class="acn">Nothing in it is deleted. Get it again in the App Store.</p>`;
    let shut = false;
    const close = then => { if (shut) return; shut = true; el.classList.remove('on'); setTimeout(() => { el.close(); el.remove(); if (then) then(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240); };
    el.addEventListener('cancel', e => { e.preventDefault(); close(); });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-do]');
      if (e.target === el || e.target.closest('.acx')) return close();
      if (b) close(() => { const d = b.dataset.do; if (d === 'edit') setEdit(true); else removeApp(id, d === 'rest'); });
    });
    body.append(el); el.showModal(); el.querySelector('.acx').focus({ focusVisible: false });
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add], [data-off]'); if (!b) return;
    if (b.dataset.add) addApp(b.dataset.add); else removeApp(b.dataset.off);
  });
  $('home').addEventListener('click', e => {
    const p = e.target.closest('[data-pin]'); if (p) { e.stopPropagation(); return togglePin(p.dataset.pin); }
    if (e.target.closest('[data-app]')) return;   // ⓘ: the app's page (aOS/app.js)
    const f = e.target.closest('[data-fav]'); if (f && editing()) return togglePin(f.dataset.fav);
  });
  // ---- Every app: hold an app a moment, then drag it to where you want it ----
  // It lifts under your finger and the others make room as it passes; let go and it's put down there. The order is
  // kept (aos.home.order) and follows you to your other devices; A to Z (beside Every app) puts them back.
  // Held still and let go, nothing opens. Moving before it lifts is a scroll, as ever.
  const every = $('spaces'), scroller = $('scroller');
  const HOLD_MS = 380, SLOP = 9;
  every.addEventListener('pointerdown', e => {
    const el = e.target.closest('.happ');
    if (!el || e.target.closest('[data-pin], [data-off]') || e.button > 0 || hold) return;
    hold = { el, id: el.dataset.every, pid: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false };
    hold.t = setTimeout(lift, HOLD_MS);
  });
  function lift() {
    if (!hold) return;
    const items = [...every.children], top0 = scroller.scrollTop;
    // where each place in the grid is (its middle, in the page as it scrolls), and how far from its middle the finger took it
    hold.slots = items.map(it => { const r = it.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 + top0 }; });
    const r = hold.el.getBoundingClientRect();
    hold.ox = hold.x0 - (r.left + r.width / 2); hold.oy = hold.y0 - (r.top + r.height / 2);
    hold.on = true; hold.at = items.indexOf(hold.el); hold.from = hold.at;
    every.classList.add('arranging'); hold.el.classList.add('lift');
    try { navigator.vibrate && navigator.vibrate(8); } catch {}
    follow();
  }
  // the held app under the finger
  function follow() {
    const s = hold.slots[hold.at], dy = scroller.scrollTop;
    hold.el.style.transform = `translate(${hold.x - hold.ox - s.x}px, ${hold.y - hold.oy - (s.y - dy)}px)`;
  }
  // the place nearest the finger: the held app moves there, the others slide to make room
  function moveTo() {
    const dy = scroller.scrollTop, fx = hold.x - hold.ox, fy = hold.y - hold.oy + dy;
    let to = hold.at, best = Infinity;
    hold.slots.forEach((s, i) => { const d = (s.x - fx) ** 2 + (s.y - fy) ** 2; if (d < best) { best = d; to = i; } });
    if (to !== hold.at) {
      const items = [...every.children], first = new Map(items.map(it => [it, it.getBoundingClientRect()]));
      every.insertBefore(hold.el, items.filter(x => x !== hold.el)[to] || null);
      hold.at = to;
      for (const it of items) {
        if (it === hold.el) continue;
        const a = first.get(it), b = it.getBoundingClientRect();
        if (Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1) continue;
        it.classList.remove('settle'); it.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px)`;
        void it.offsetWidth; it.classList.add('settle'); it.style.transform = '';
      }
    }
    follow();
  }
  // near the top or bottom of the screen, Home scrolls along with you
  function edgeScroll() {
    if (!arranging()) return;
    const h = innerHeight, v = hold.y < 110 ? -Math.ceil((110 - hold.y) / 10) : hold.y > h - 110 ? Math.ceil((hold.y - (h - 110)) / 10) : 0;
    if (v) { const was = scroller.scrollTop; scroller.scrollTop += v; if (scroller.scrollTop !== was) moveTo(); }
    requestAnimationFrame(edgeScroll);
  }
  addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.pid) return;
    hold.x = e.clientX; hold.y = e.clientY;
    if (!hold.on) { if (Math.hypot(hold.x - hold.x0, hold.y - hold.y0) > SLOP) letGo(false); return; }
    if (!hold.scrolling) { hold.scrolling = true; requestAnimationFrame(edgeScroll); }
    moveTo();
  });
  // once it's lifted, the finger moves the app, not the page (iOS asks the touch itself)
  addEventListener('touchmove', e => { if (arranging()) e.preventDefault(); }, { passive: false });
  every.addEventListener('contextmenu', e => {
    if (hold) return e.preventDefault();
    const a = e.target.closest('[data-every]');   // a right-click, or the keyboard's menu key
    if (a && !editing() && Date.now() > quiet) { e.preventDefault(); appCard(a.dataset.every); }
  });
  addEventListener('pointerup', e => { if (hold && e.pointerId === hold.pid) letGo(true, true); });
  addEventListener('pointercancel', e => { if (hold && e.pointerId === hold.pid) letGo(true); });
  function letGo(keep, lifted = false) {
    const h = hold; hold = null; clearTimeout(h.t);
    if (!h.on) return;
    quiet = Date.now() + 500;   // the click that follows a hold isn't a tap
    const el = h.el;
    el.classList.remove('lift'); el.classList.add('settle'); el.style.transform = '';
    every.classList.remove('arranging');
    setTimeout(() => { for (const it of every.children) { it.classList.remove('settle'); it.style.transform = ''; } }, 300);
    if (lifted && h.at === h.from && Math.hypot(h.x - h.x0, h.y - h.y0) <= SLOP && !editing()) appCard(h.id);   // held still: its card
    if (keep && h.at !== h.from) {
      // the apps off Home keep their places among the others
      const seen = [...every.children].map(it => it.dataset.every); let k = 0;
      const now = wholeOrder().map(id => on(id) ? seen[k++] : id);
      order = az(ALL).join() === now.join() ? [] : now;   // back as A to Z: nothing to keep
      put(ORDER, order); syncPrefs();
      every._html = null;
      $('azBtn').hidden = !order.length;
    }
  }
  addEventListener('click', e => { if (Date.now() < quiet) { e.preventDefault(); e.stopPropagation(); } }, true);
  $('azBtn').onclick = () => { order = []; put(ORDER, order); syncPrefs(); paintHome(true); toast('Every app, A to Z'); };

  // ---- pull to refresh: at the top of Home, pull down and let go ----
  // The forecast is fetched again (when the last one is over a minute old), Mail's count read again, your settings
  // from your other devices brought in, and Home drawn again: the brief, the widgets, the counts on the icons.
  // Pulled less than far enough, it just springs back.
  const PULL = 72, pullEl = document.createElement('div');
  pullEl.id = 'hpull'; pullEl.setAttribute('aria-hidden', 'true');
  pullEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.2a8 8 0 0 0-14.6-4.4L4 8.4"/><path d="M4 3.8v4.6h4.6"/><path d="M4 12.8a8 8 0 0 0 14.6 4.4l1.4-1.6"/><path d="M20 20.2v-4.6h-4.6"/></svg>';
  body.append(pullEl);
  let pull = null, refreshing = false;
  const homeEl = $('home');
  const pulled = d => d < PULL ? d * .55 : PULL * .55 + (d - PULL) * .18;   // it gets harder the further it goes
  function drawPull(d) {
    const y = pulled(d);
    homeEl.style.transform = y ? `translateY(${y}px)` : '';
    pullEl.style.opacity = Math.min(1, d / PULL).toFixed(2);
    pullEl.style.transform = `translateY(${(y * .5).toFixed(1)}px) rotate(${Math.round(d * 3)}deg)`;
    pullEl.classList.toggle('ready', d >= PULL);
  }
  function springBack() {
    for (const el of [homeEl, pullEl]) el.classList.add('pullback');
    homeEl.style.transform = ''; pullEl.style.opacity = '0'; pullEl.style.transform = '';
    pullEl.classList.remove('ready', 'spin');
    setTimeout(() => { for (const el of [homeEl, pullEl]) el.classList.remove('pullback'); }, 350);
  }
  async function refreshHome() {
    refreshing = true;
    for (const el of [homeEl, pullEl]) el.classList.add('pullback');
    homeEl.style.transform = `translateY(${Math.round(PULL * .55)}px)`; pullEl.style.transform = `translateY(${Math.round(PULL * .27)}px)`;
    pullEl.classList.add('spin');
    const F = window.aosFind || {};
    const got = await Promise.all([F.refreshWeather ? F.refreshWeather({ force: true }).catch(() => false) : false, new Promise(r => setTimeout(r, 700))]).then(r => r[0]);
    readUnread(); syncPrefs(); paintHome(true);
    if (!got && !navigator.onLine) toast('Offline: this is what\'s on the phone');
    springBack(); refreshing = false;
  }
  scroller.addEventListener('touchstart', e => {
    pull = null;
    if (current || tab !== 'home' || refreshing || e.touches.length !== 1 || scroller.scrollTop > 0 || editing() || $('hq').value) return;
    pull = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, d: 0, on: false };
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!pull || arranging()) return;
    const t = e.touches[0], dx = t.clientX - pull.x0, dy = t.clientY - pull.y0;
    if (!pull.on) {
      if (dy > 8 && dy > Math.abs(dx) && scroller.scrollTop <= 0) { pull.on = true; pull.y0 = t.clientY; }
      else { if (dy < -4 || Math.abs(dx) > 10) pull = null; return; }
    }
    e.preventDefault();
    pull.d = Math.max(0, t.clientY - pull.y0); drawPull(pull.d);
  }, { passive: false });
  const endPull = () => { const p = pull; pull = null; if (!p || !p.on) return; if (p.d >= PULL) refreshHome(); else springBack(); };
  addEventListener('touchend', endPull); addEventListener('touchcancel', endPull);

  // the icons that aren't buttons themselves (their pin is): Return or Space opens the app
  $('home').addEventListener('keydown', e => { const o = e.target.closest('.happ'); if (o && e.target === o && !editing() && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(o.dataset.open); } });
  // anywhere in aOS (Home, an app's page): data-open opens that app inside aOS
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open], [data-pin], [data-app], [data-add], [data-off]');   // the nearest: Open in a row of the App Store, whose row is the app's page
    if (!o || !o.dataset.open || (editing() && o.closest('#favs, .happ'))) return;
    e.preventDefault();
    if (o.closest('#hfound')) { const at = o.dataset.at; clearFind(); show(o.dataset.open, at); } else show(o.dataset.open);
  });

  // ---- the apps, each in a frame of its own ----
  function load(id, at = '') {
    if (!open.includes(id)) {
      if (open.length >= MAX_OPEN) drop(used.find(x => x !== id && x !== current && !working.has(x) && !isBusy(x)));   // put away the one used longest ago (not one in the middle of an update: then one more stays open)
      open.push(id);
    }
    const box = document.createElement('div'), f = document.createElement('iframe');
    box.className = 'frame'; box.dataset.id = id; box.hidden = true;
    f.title = name(id);
    f.allow = 'geolocation; screen-wake-lock; fullscreen; publickey-credentials-get';
    let started = false;
    f.addEventListener('load', () => {
      // back on the blank page it started on (the phone's back swipe, a step inside the frame): the app again
      if (started && !f.moving && blank(f)) return point(f, `../${id}/`);
      let to = null, at = '';
      try { const l = f.contentWindow.location, seg = l.pathname.split('/').filter(Boolean)[0] || ''; const app = seg === 'aOS' ? null : seg; if (app && app !== id && known(app)) { to = app; at = l.search + l.hash; } } catch {}
      if (to) { try { f.contentWindow.history.back(); } catch { point(f, `../${id}/`); } return show(to, at, id); }
      pushInsets(); if (current === id) tint();
    });
    box.append(f); frames[id] = box; $('stage').append(box);
    put(OPEN, open);
    // what it kept on the phone comes first (a few seconds at most); later than that, it opens again with it
    const go = () => { if (started || frames[id] !== box) return; started = true; point(f, `../${id}/` + at); };
    const moving = carryIn(id).then(data => { if (data) movedIn(id, started ? f : null, data); }, () => {});
    Promise.race([moving, new Promise(r => setTimeout(r, 4000))]).then(go, go);
    return box;
  }

  // A frame is pointed at a page by replacing what it shows, never by its src: Safari can count a frame's
  // src change as a step in the window's history, and the phone's back swipe then went back inside the
  // app, to the blank page its frame started on.
  const point = (f, url) => { try { f.contentWindow.location.replace(url); } catch { f.src = url; } };
  const blank = f => { try { return f.contentWindow.location.href === 'about:blank'; } catch { return false; } };

  // ---- moving into aOS 2 (../home/welcome.js, "moving into aOS 2") ----
  // An app opened from its own Home Screen icon, signed in, hands what it keeps only on the phone to
  // the family account (handoff). aOS takes it (handoff/take, once: then it's deleted there) before
  // the app opens here, and again whenever you come back to an app that hasn't had it yet, so it
  // doesn't matter which you open first. What came from the icon wins: that's where the app has been
  // used. Anything aOS already had for it that differs is kept aside (aos.carry2.was.<app>). An app
  // that was already open here opens again with it.
  // (aos.carry2: the first aOS 2 kept what it had and dropped what came, so everyone moves again.)
  const ACC = AllisonOS.account, CARRIED = 'aos.carry2.in.', WAS = 'aos.carry2.was.', asked = {};
  const authed = path => { const t = ACC && ACC.token(); return t ? (b = {}) => fetch('api/' + path, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(b) }) : null; };
  async function carryIn(id) {
    const take = authed('handoff/take'); if (!take) return false;
    try { if (localStorage.getItem(CARRIED + id) === 'done') return false; } catch { return false; }
    if (Date.now() - (asked[id] || 0) < 20e3) return false;   // asked just now
    asked[id] = Date.now();
    try {
      const r = await take({ app: id }); if (!r.ok) return false;
      const j = await r.json(); if (!j.data || typeof j.data !== 'object') return false;
      const was = {};
      for (const [k, v] of Object.entries(j.data)) { const old = localStorage.getItem(k); if (typeof v === 'string' && old != null && old !== v) was[k] = old; }
      try { if (Object.keys(was).length) localStorage.setItem(WAS + id, JSON.stringify(was)); } catch {}
      putIn(j.data);
      localStorage.setItem(CARRIED + id, 'done');
      return j.data;
    } catch { return false; }
  }
  const putIn = data => { for (const [k, v] of Object.entries(data)) if (typeof v === 'string') try { localStorage.setItem(k, v); } catch {} };
  // already running here: it may save what it has as it closes, so it closes first, then it's put back
  function movedIn(id, f, data) {
    if (f && isBusy(id)) return whenFree(id, () => movedIn(id, frames[id] && frames[id].firstChild, data));   // in the middle of an update: once it's done
    if (f) {
      f.moving = true;
      f.addEventListener('load', () => { f.moving = false; putIn(data); if (frames[id] && frames[id].firstChild === f) point(f, `../${id}/`); }, { once: true });
      point(f, 'about:blank');
    }
    toast(`${name(id)}'s data moved in`);
  }
  const recheck = id => { if (frames[id]) carryIn(id).then(data => { if (data && frames[id]) movedIn(id, frames[id].firstChild, data); }, () => {}); };
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && current) recheck(current); });
  (async () => {   // still told to the account, for apps that haven't updated yet
    const want = authed('handoff/want'); if (!want) return;
    const WANT = 'aos.carry.want', day = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem(WANT) === day) return; if ((await want()).ok) localStorage.setItem(WANT, day); } catch {}
  })();
  function drop(id) {
    if (!id) return;
    if (frames[id]) { frames[id].remove(); delete frames[id]; }
    delete busy[id]; delete afterBusy[id]; restartLater.delete(id); prefsHeld.delete(id);
    open = open.filter(x => x !== id); used = used.filter(x => x !== id);
    if (current === id) current = null;
    put(OPEN, open);
  }
  const reveal = id => { for (const [k, f] of Object.entries(frames)) f.hidden = k !== id; };
  let hideT = null;
  // at: where in the app to open it (what the Ipsy bar found in it, aOS/home-find.js), as '#…' or '?…'
  // the swipe in from the left edge (below): where it stands, and settle() to end it. A finished swipe
  // (released: pointerup, touchend) past a third of the screen goes back; any other end snaps the window
  // back where it was. Either way nothing of the drag is left behind: no inline transform, no body.dragging.
  const edge = $('appedge'), win = $('appwin');
  let ex = null, px = null, dx = 0;
  function settle(released = false) {
    if (ex == null) return;
    const far = released && dx > innerWidth * 0.3;
    ex = null; px = null;
    body.classList.remove('dragging');
    void body.offsetWidth;   // let it animate from where the finger left it
    win.style.transform = ''; $('appshade').style.opacity = '';
    if (far) show(null);
  }
  // An app opened from another (School's "Open in Mail"): "‹ aOS" says "‹ School" and goes back to it. Opened any other
  // way (Home, the menu, the phone's back), it goes back to Home as ever.
  const cameFrom = {};
  function paintBack() {
    const src = current && cameFrom[current] && frames[cameFrom[current]] ? cameFrom[current] : null;
    const label = src ? name(src) : 'aOS', b = $('appback'); if (!b) return;
    if (b.lastChild && b.lastChild.nodeType === 3) b.lastChild.textContent = label; else b.append(label);
    b.setAttribute('aria-label', src ? 'Back to ' + label + ' (hold for your open apps)' : 'Back to aOS (hold for your open apps)');
  }
  function show(id, at = '', src = null) {
    settle();
    closeMenu();
    id = known(id) ? id : null;
    if (id) { if (src && known(src) && src !== id) cameFrom[id] = src; else delete cameFrom[id]; }
    else for (const k of Object.keys(cameFrom)) delete cameFrom[k];
    at = /^[#?][\w=&%.:-]*$/.test(at || '') ? at : '';
    const prev = current, wasOpen = !!(id && frames[id]);
    if (id && !frames[id]) load(id, at);
    else { if (id && id !== prev) recheck(id); if (id && at) point(frames[id].firstChild, `../${id}/` + at); }
    current = id;
    if (current) setEdit(false);
    if (current) foldBrief();   // folded for when you come back
    if (current) { used = used.filter(x => x !== current); used.push(current); if (current !== prev) noteUse(current); }
    clearTimeout(hideT);
    if (!current && prev) hideT = setTimeout(() => { if (!current) reveal(null); }, 400);   // it slides out first
    else reveal(current);
    // back to an app that was open out of sight: it hears so ('aos:shown', ../home/welcome.js), to carry on an update
    // cut off there (a Gmail sign-in that ran out can only be renewed on screen)
    if (wasOpen && current !== prev) { try { const w = frames[current].firstChild.contentWindow; w.dispatchEvent(new w.CustomEvent('aos:shown')); } catch {} }
    if (prev && prev !== current && restartLater.delete(prev)) whenFree(prev, () => restart(prev));   // a look that came while it was on screen
    body.classList.toggle('in-app', !!current);
    $('appwin').setAttribute('aria-hidden', String(!current));
    paintBack();
    if (!current) { paintHome(true); if (prev) syncPrefs(); }   // an app's design may have changed its icon; and its settings follow you
    remember();
    tint();
    if (current) watch(current);
  }
  // The app window, looked at once it should be on screen (after its slide in): if it isn't there (off to the
  // side, not in-app, its frame hidden), it's put right at once, and what was found is kept for the owner
  // (aos.glitch, the last five; aosHomeTab.glitches()) and shown for a moment. The owner saw the window
  // missing after the phone's own back swipe, aOS Home dimmed under the shade with nothing over it, and
  // the cause isn't certain yet: this keeps aOS usable and says what it saw.
  let watchT = null;
  function watch(id) {
    clearTimeout(watchT);
    watchT = setTimeout(() => {
      if (current !== id) return;
      const box = frames[id], f = box && box.firstChild, r = win.getBoundingClientRect(), bad = [];
      let where = '?'; try { where = f.contentWindow.location.pathname; } catch {}
      if (!body.classList.contains('in-app')) bad.push('not in-app');
      if (r.left > 2 || r.right < innerWidth - 2) bad.push(`window at ${Math.round(r.left)}..${Math.round(r.right)} of ${innerWidth}`);
      if (!box) bad.push('no frame'); else if (box.hidden) bad.push('frame hidden');
      // in place: the window and its frame are given a fresh layer anyway (will-change on, then off), in case the
      // browser kept an old picture of them after the phone's own back gesture (seen on an iPhone: the window in
      // place by every measure, aOS Home still showing under the shade)
      if (!bad.length) { for (const el of [win, box]) { el.style.willChange = 'transform'; void el.offsetWidth; el.style.willChange = ''; } return; }
      const seen = { at: new Date().toISOString(), app: id, bad, inline: win.style.cssText, shade: $('appshade').style.cssText, cls: body.className, where, drag: ex != null, leaving: !!leaving,
        tint: getComputedStyle(win).backgroundColor, hist: history.length, state: JSON.stringify(history.state), look: document.documentElement.dataset.look || '' };
      try { localStorage.setItem('aos.glitch', JSON.stringify([seen, ...get('aos.glitch', [])].slice(0, 5))); } catch {}
      settle();
      body.classList.remove('dragging'); win.style.transform = ''; win.style.transition = ''; $('appshade').style.opacity = '';
      body.classList.add('in-app'); $('appwin').setAttribute('aria-hidden', 'false');
      if (box) reveal(id);
      toast(`aOS put the app window back (${bad.join('; ')})`, 6000);
    }, 700);
  }

  // The phone's own back (an iPhone's swipe in from the left edge, which iOS takes for itself
  // whenever there's a page behind, as there is after a sign-in at Google) goes to Home: an open app
  // is a step of its own in the window's history, over Home's. "‹ aOS" takes that step back too,
  // unless the app has added steps of its own since (Mail's message page), when it's just replaced.
  let pushedAt = 0, leaving = 0;   // leaving: when remember() last called history.back(), its popstate still to come
  const appStep = () => !!(history.state && history.state.aosApp);
  function remember() {
    const url = location.pathname + location.search + (current ? '#app=' + current : '');
    const { aosApp, ...rest } = history.state || {};
    try {
      if (current && !appStep()) { history.pushState({ ...rest, aosApp: current }, '', url); pushedAt = history.length; }
      else if (!current && appStep() && history.length === pushedAt) { leaving = Date.now(); history.back(); }
      else history.replaceState(current ? { ...rest, aosApp: current } : rest, '', url);
    } catch {}
  }
  addEventListener('popstate', () => {
    // the popstate of remember()'s own history.back(): an app opened meanwhile is pushed again. Only a fresh one:
    // a back with nothing behind brings none, and the next popstate (the phone's own back) must not be taken for it
    const own = leaving && Date.now() - leaving < 1500; leaving = 0;
    if (own) { if (current) remember(); return; }
    const id = appStep() ? history.state.aosApp : null;
    // the phone's own back (an iPhone's edge swipe) has animated the page away already: the window goes without
    // its slide, or the app flashed back over Home at the end of the gesture and slid out a second time
    if (id !== current) { body.classList.add('snap'); show(known(id) ? id : null); requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('snap'))); }
  });

  // how much of the window aOS's own controls cover: the status bar and "‹ aOS" on top, the home
  // indicator below. Each app takes it as its safe-area spacing (../home/welcome.js).
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  body.append(probe);
  function insets() {
    const cs = getComputedStyle(probe);
    return { top: (parseFloat(cs.paddingTop) || 0) + 50, bottom: parseFloat(cs.paddingBottom) || 0 };
  }
  window.aosHome.insets = insets;
  function pushInsets() {
    const v = insets();
    for (const box of Object.values(frames)) try { box.firstChild.contentWindow.AllisonOS.inset(v.top, v.bottom); } catch {}
  }
  addEventListener('resize', pushInsets);

  // behind the app while it loads, its own background; the status bar, the colour at the top of what's
  // showing: the app's (its top fades into it), else aOS's own ground. Every theme-color meta gets that one
  // colour, whichever of them iOS goes by: with Appearance set to Light or Dark, the page is not in the
  // phone's own mode, and a meta per mode would put the other mode's colour over it
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
  const see = el => { const b = el && getComputedStyle(el).backgroundColor; return b && b !== 'transparent' && !/,\s*0\)$/.test(b) ? b : ''; };
  const hex = c => { const n = (/rgba?\(([^)]*)\)/.exec(c || '') || [])[1]; return n ? '#' + n.split(',').slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join('').toUpperCase() : c; };
  let capWas = '';   // #barcap's colour, as iOS last read it
  function tint() {
    let c = '', bar = '';
    const f = current && frames[current] && frames[current].firstChild;
    if (f) try {
      const d = f.contentDocument, w = f.contentWindow;
      c = (w.AllisonOS && w.AllisonOS.topColor && w.AllisonOS.topColor()) || see(d.body) || see(d.documentElement);   // the app's own say (its top fades into it), else its page
      const m = [...d.querySelectorAll('meta[name="theme-color"]')].find(m => !m.media || w.matchMedia(m.media).matches);
      bar = c || (m && m.content);
    } catch {}
    if (!f) bar = see(document.body) || see(document.documentElement);
    $('appwin').style.setProperty('--tint', c || 'var(--bg)');
    // the status bar, when it's solid (an iPhone's, aOS's: ../home/sky.js): iOS colours it from the fixed
    // element at the top of the screen, and keeps that colour once nothing's there. #barcap is always
    // there, in the colour of what's showing: the app's own background (its top fades into it, in
    // ../home/welcome.js), else aOS's. iOS reads the bar's colour again only when a fixed element comes or
    // goes (WebKit: didAddOrRemoveViewportConstrainedObjects), so once #barcap's colour changes it is taken
    // off and put back: without that the bar kept the colour it had at launch (another look's, the day sky's)
    document.documentElement.style.setProperty('--barcap', (f && c) || 'var(--bg)');
    const cap = $('barcap'), now = cap && getComputedStyle(cap).backgroundColor;
    if (cap && now !== capWas) { capWas = now; cap.style.display = 'none'; void cap.offsetHeight; cap.style.display = ''; }
    for (const m of metas) {
      if (!m.dataset.home) m.dataset.home = m.content;
      const want = hex(bar) || m.dataset.home;
      if (m.content !== want) m.content = want;
    }
  }
  setInterval(() => { if (current && document.visibilityState === 'visible') tint(); }, 1500);   // an app switched to light or dark
  addEventListener('aos:look', () => { for (const m of metas) delete m.dataset.home; tint(); });   // aOS's own look changed its colours
  // light or dark changed (Appearance, or the phone's own), or the Vintage sky moved on: once the page has its new colours
  // the app tiles follow light and dark as they change (Linen's and Material's have a tile for the night)
  const retile = () => { const dk = isDark(); document.querySelectorAll('img[src*="/icon-linen"],img[src*="/icon-material"]').forEach(im => { const s = im.getAttribute('src'), t = s.replace(/icon-(linen|material)(?:-dark)?-(180|512)\.png/, (m, l, n) => `icon-${l}${dk ? '-dark' : ''}-${n}.png`); if (t !== s) im.setAttribute('src', t); }); };
  const retint = () => requestAnimationFrame(() => { tint(); retile(); });
  addEventListener('aos:theme', retint); addEventListener('aos:sky', retint);
  { const dk = matchMedia('(prefers-color-scheme: dark)'); dk.addEventListener ? dk.addEventListener('change', retint) : dk.addListener(retint); }
  retint(); addEventListener('load', retint);   // and as aOS opens
  // An intro (Vintage's Sunrise) covers aOS as it opens, on <html>, and iOS takes the bar's colour from it.
  // Once it has gone, #barcap is taken off and put back so iOS reads the bar again from the page as it is now (its own
  // colour may not have changed, so tint() alone wouldn't); the same when aOS comes back on screen.
  const recap = () => { tint(); const cap = $('barcap'); if (cap) { cap.style.display = 'none'; void cap.offsetHeight; cap.style.display = ''; } };
  new MutationObserver(ms => { if (ms.some(m => m.removedNodes.length)) requestAnimationFrame(recap); }).observe(document.documentElement, { childList: true });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') requestAnimationFrame(recap); });

  // ---- "‹ aOS": tap to go back, hold for the other open apps; or swipe in from the left edge ----
  let holdT = null, held = false;
  const back = $('appback');
  back.addEventListener('pointerdown', () => { held = false; clearTimeout(holdT); holdT = setTimeout(() => { held = true; openMenu(); }, 450); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => back.addEventListener(t, () => clearTimeout(holdT)));
  back.addEventListener('click', () => { if (held) { held = false; return; } const src = current && cameFrom[current]; if (src && frames[src]) { delete cameFrom[current]; show(src); } else show(null); });
  back.addEventListener('contextmenu', e => e.preventDefault());
  function openMenu() {
    if (navigator.vibrate) navigator.vibrate(10);
    const others = [...used].reverse().filter(id => id !== current);
    $('appmenu').innerHTML = others.map(id => `<button type="button" data-to="${id}"><img src="${icon(id)}" alt="">${esc(name(id))}</button>`).join('')
      + '<button type="button" class="home" data-to=""><span>‹</span>aOS Home</button>';
    $('appmenu').hidden = false;
  }
  function closeMenu() { $('appmenu').hidden = true; }
  $('appmenu').addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) show(b.dataset.to || null); });
  document.addEventListener('pointerdown', e => { if (!$('appmenu').hidden && !e.target.closest('#appmenu, #appback')) closeMenu(); });

  // The swipe in from the left edge (#appedge, an 18px strip): the app window follows the finger, and past
  // a third of the screen it goes back. The drag ends on pointerup or pointercancel; but a swipe that starts
  // on the strip is one an iPhone can take for itself (its own back gesture, which goes to Home through
  // popstate), and then the end never comes: the window stayed where the finger left it (translateX
  // inline, off the screen when the swipe had gone all the way) with body.dragging on, so every app opened
  // after that sat off the screen, aOS Home showing under it, until aOS was closed. So the drag is settled
  // by whatever comes next too: show() (an app opening, Home), popstate, a finger down anywhere else, the
  // pointer's capture lost, the page hidden or the window losing focus, and touchend/touchcancel as a
  // fallback for a pointerup that never arrives.
  edge.addEventListener('pointerdown', e => {
    if (!current) return;
    settle();
    ex = e.clientX; px = e.pointerId; dx = 0; closeMenu();
    try { edge.setPointerCapture(e.pointerId); } catch {}
    body.classList.add('dragging');
  });
  edge.addEventListener('pointermove', e => {
    if (ex == null || e.pointerId !== px) return;
    dx = Math.max(0, e.clientX - ex);
    win.style.transform = `translateX(${dx}px)`;
    $('appshade').style.opacity = String(Math.max(0, 1 - dx / innerWidth));
  });
  const endEdge = e => { if (ex != null && (!e || e.pointerId == null || e.pointerId === px)) settle(true); };
  edge.addEventListener('pointerup', endEdge);
  edge.addEventListener('pointercancel', () => settle());
  edge.addEventListener('lostpointercapture', () => settle());
  addEventListener('pointerup', endEdge, true);
  addEventListener('pointercancel', () => settle(), true);
  addEventListener('touchend', () => settle(true), true);
  addEventListener('touchcancel', () => settle(), true);
  document.addEventListener('pointerdown', e => { if (ex != null && e.pointerId !== px) settle(); }, true);
  addEventListener('popstate', () => settle(), true);
  addEventListener('blur', () => settle());
  addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') settle(); });

  // ---- the Ipsy bar: find an app, or what's in one, or ask Ipsy ----
  // An app matches on its name first (the start of it best), then on what it does and its group.
  // What's in the apps comes from aOS/home-find.js, read from this phone. Return opens the top hit;
  // with no app to open, it asks Ipsy.
  const q = $('hq');
  // the groups Home once had, still words that find their apps ("kids", "family")
  const GROUPS = { family: 'calendar meals notes house orders', 'every day': 'weather news sports mail clock podcasts', 'out and about': 'travel places', you: 'fitness drinks money improve', kids: 'sparkle school junction' };
  const group = id => (Object.entries(GROUPS).find(([, ids]) => ids.split(' ').includes(id)) || [''])[0];
  const words = id => [name(id), tag(id), group(id)].join(' ').toLowerCase();
  function findApps(t) {
    t = t.trim().toLowerCase(); if (!t) return [];
    const rank = id => { const n = name(id).toLowerCase();
      return n.startsWith(t) ? 0 : n.split(/\s+/).some(w => w.startsWith(t)) ? 1 : n.includes(t) ? 2 : words(id).split(/[^a-z0-9]+/).some(w => w.startsWith(t)) ? 3 : 9; };
    return ALL.map(id => [id, rank(id)]).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1] || on(b[0]) - on(a[0]) || ALL.indexOf(a[0]) - ALL.indexOf(b[0])).map(x => x[0]);
  }
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  // an app that's off Home is found too, and opens its page in the App Store
  const goes = id => on(id) ? `data-open="${id}" aria-label="${label(id)}"` : `data-app="${id}" aria-label="${esc(name(id))}, in the App Store"`;
  let found = [];
  function paintFind() {
    const t = q.value.trim();
    $('askIpsy').classList.toggle('typing', !!t);
    $('hqx').hidden = !t; $('hfound').hidden = !t; $('hmain').hidden = !!t;
    if (!t) { found = []; $('hfound').innerHTML = ''; return; }
    found = findApps(t);
    let inside = [];
    try { inside = t.length >= 2 && window.aosFind && aosFind.search ? aosFind.search(t, { known }).slice(0, 8) : []; } catch {}
    const [top, ...rest] = found;
    $('hfound').innerHTML = (top ? `<h3>Top hit</h3><div class="htop" role="button" tabindex="0" ${goes(top)}>${ic(top)}<span><b>${esc(name(top))}</b><i>${esc(tag(top))}</i></span><span class="hgo" aria-hidden="true">${on(top) ? 'Open' : 'View'}</span><button type="button" class="hinfo" data-app="${top}" aria-label="About ${esc(name(top))}">i</button></div>` : '')
      + (rest.length ? `<h3>Apps</h3><div class="hgroup">${rest.map(id => `<div class="hrow" role="button" tabindex="0" ${goes(id)}><img src="${icon(id)}" alt=""><span><b>${esc(name(id))}</b><i>${on(id) ? '' : 'In the App Store · '}${esc(tag(id))}</i></span><button type="button" class="hinfo" data-app="${id}" aria-label="About ${esc(name(id))}">i</button></div>`).join('')}</div>` : '')
      + (inside.length ? `<h3>In your apps</h3><div class="hgroup">${inside.map(r => `<div class="hrow hit" role="button" tabindex="0" data-open="${r.app}"${r.at ? ` data-at="${esc(r.at)}"` : ''}><img src="${icon(r.app)}" alt=""><span><b translate="no">${esc(r.title)}</b><i>${esc([name(r.app), r.sub].filter(Boolean).join(' · '))}</i></span></div>`).join('')}</div>` : '')
      + (!top && !inside.length ? `<p class="hnone">Nothing on this phone matches “${esc(t)}”.</p>` : '')
      + (ipsy ? `<button type="button" class="hask" id="hask"><span>Ask Ipsy: “${esc(t)}”</span>${ARROW}</button>` : '');
  }
  function clearFind() { q.value = ''; paintFind(); q.blur(); }
  q.addEventListener('input', paintFind);
  q.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); clearFind(); }
    else if (e.key === 'Enter') { e.preventDefault(); const t = q.value.trim(); if (!t) return; if (found[0]) { const id = found[0]; clearFind(); if (on(id)) show(id); else window.aosAppPage(id); } else if (ipsy) askIpsy(t); }
  });
  $('hqx').addEventListener('click', () => { q.value = ''; paintFind(); q.focus(); });
  $('hfound').addEventListener('click', e => { if (e.target.closest('#hask')) askIpsy(q.value.trim()); });
  $('hfound').addEventListener('keydown', e => { const o = e.target.closest('[data-open], [data-app]'); if (o && e.target === o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); o.click(); } });
  function askIpsy(t) { if (!ipsy || !t) return; clearFind(); ipsy.prompt(t); }

  let toastT = null;
  // undo: what its Undo button does, if it has one
  function toast(t, ms = 1800, undo = null) { const el = $('htoast'); el.textContent = t;
    if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = () => { el.classList.remove('on'); undo(); }; el.append(b); }
    el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms); }

  // ---- Ipsy in aOS: one helper across the apps that have Ipsy (functions/aOS/api/ipsy.js) ----
  // Claude names a tool with its app in front ("travel__search_gmail"). aOS opens that app out of
  // sight if it isn't open (../home/ipsy.js keeps the tools an app mounted, AllisonOS.ipsy.mounted;
  // Weather, Home and School have no chat of their own, only tools for this one: AllisonOS.ipsyTools, from their
  // ipsy-tools.js) and runs the tool there, with the app's own data, rules and sign-ins. Not Fitness or
  // Money (see the route).
  const IPSY_APPS = ['calendar', 'notes', 'meals', 'orders', 'travel', 'news', 'sports', 'weather', 'house', 'school'].filter(known);
  const SEP = '__';
  const working = new Set();   // apps Ipsy is using right now: not put away to open another
  // Claude turned off for an app on this phone (AllisonOS.claude, ../home/account.js): Ipsy here doesn't use it either
  const claudeOn = id => !AllisonOS.claude || AllisonOS.claude.on(id);
  const mountedOf = id => { try { const A = frames[id].firstChild.contentWindow.AllisonOS, m = (A.ipsy && A.ipsy.mounted) || A.ipsyTools; return m && m.app === id ? m : null; } catch { return null; } };
  async function ipsyOf(id) {
    if (!frames[id]) { load(id); used = used.filter(x => x !== id); used.unshift(id); }   // opened out of sight: first in line to be put away
    for (let t = 0; t < 100; t++) {   // up to 20 seconds for the app to start
      const m = mountedOf(id); if (m) return m;
      await new Promise(r => setTimeout(r, 200));
    }
    return null;
  }
  const runIn = key => async (input, ctx) => {
    const i = key.indexOf(SEP), id = key.slice(0, i), tool = key.slice(i + SEP.length);
    if (!IPSY_APPS.includes(id)) return { error: true, content: 'There is no such app for Ipsy in aOS.' };
    if (!claudeOn(id)) return { error: true, content: `The person has turned Claude off for ${name(id)} on this phone (Settings, AI helper in that app, or aOS, Account, AI helper), so Ipsy can't read or change anything in ${name(id)}. Don't try again; you can tell them it can be turned back on there.` };
    working.add(id);
    try {
      const m = await ipsyOf(id);
      if (!m) return { error: true, content: `${name(id)} didn't start inside aOS. Ask the person to open ${name(id)} from aOS Home once, then try again.` };
      const fn = m.tools[tool];
      if (typeof fn !== 'function') return { error: true, content: `${name(id)} has no tool called ${tool}.` };
      return await fn(input, ctx);
    } finally { working.delete(id); }
  };
  // search_apps: one look across the apps' own words on this phone (aOS/home-find.js, as the Ipsy bar's "In your
  // apps"), so a question that names something needn't open each app to find which has it. What is marked
  // Private is left out, as each app's own Ipsy leaves it out, and so is an app Claude is turned off for. Places and Podcasts are searched too (they have no
  // tools of their own yet); Fitness and Money aren't searched at all (home-find.js doesn't read them).
  async function searchApps(input) {
    const q = String((input && input.query) || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
    if (q.length < 2) throw new Error('Give a word or two to search for.');
    const found = window.aosFind ? window.aosFind.search(q, { known: id => known(id) && claudeOn(id), per: 8, max: 30, forIpsy: true }) : [];
    return { content: { query: q, found: found.length, results: found.map(r => ({ app: r.app, app_name: name(r.app), title: r.title, details: r.sub, ...(r.at ? { opens: r.at } : {}) })),
      note: 'Titles and a line each, as the apps list them; use the app\'s own tools for the details. Anything marked Private is never searched.' } };
  }
  let ipsy = null;   // the Ipsy bar (above) asks it, once it's mounted
  if (AllisonOS.ipsy && IPSY_APPS.length) {
    ipsy = AllisonOS.ipsy.mount({
      app: 'aos', name: 'aOS', endpoint: 'api/ipsy', headers: { 'X-Aos': '1' }, slot: $('ipsySlot'),
      intro: '', subtitle: '', placeholder: 'Ask Ipsy',
      suggestions: ['This week’s calendar', 'Orders on the way', 'Catch me up on the news'],
      consent: 'Your question, and what Ipsy reads in your apps, go to Claude, by Anthropic. Every change shows with Undo.',
      context: () => current ? `On screen: ${name(current)}, open inside aOS. Open in aOS: ${open.map(name).join(', ')}.` : `On screen: aOS Home.${open.length ? ' Open in aOS: ' + open.map(name).join(', ') + '.' : ''}`,
      tools: new Proxy({}, { get: (t, key) => key === 'search_apps' ? searchApps : typeof key === 'string' && key.includes(SEP) ? runIn(key) : undefined }),
      label: (n, input) => {
        if (n === 'search_apps') return 'Searching your apps';
        const i = n.indexOf(SEP), id = n.slice(0, i), m = mountedOf(id);
        let l = ''; try { l = m && m.label ? m.label(n.slice(i + SEP.length), input || {}) : ''; } catch {}
        return l ? `${name(id)}: ${l}` : `Looking in ${name(id)}`;
      },
    });
  }

  // Ipsy changed an app's setting (../home/ipsy.js): open out of sight, it closes first (so it can't save its old one
  // over it), the setting is written, and it opens again with it; 'aos' reads aOS's own again (Favorites)
  const around = (apps, write) => prefsReady(apps).then(() => { write(); prefsCame(apps); });
  // Ipsy's open_setting: the app, then its Settings, once it has started
  const openSettings = (id, sel) => {
    if (!known(id)) return;
    show(id);
    // once its page has run its scripts (not still 'loading': the button is drawn before the app's script wires it, and a tap
    // in between went nowhere, so Settings never opened when that script was slow to come)
    let n = 0; const tap = () => { try { const w = frames[id].firstChild.contentWindow, d = w.document, b = d.querySelector(sel); if (b && w.AllisonOS && d.readyState !== 'loading') return b.click(); } catch {} if (n++ < 120) setTimeout(tap, 250); };   // up to 30 seconds for the app to start
    setTimeout(tap, 300);
  };
  wakeApps();
  window.aosHomeTab = { alertRow, resting: id => resting(id) ? dayName(resting(id)) : '', glitches: () => get('aos.glitch', []), everyLook, on, add: addApp, remove: removeApp, around, openSettings, show, open: () => open.slice(), favorites, findApps, insets, carried: () => { for (const k in asked) delete asked[k]; } };   // for the tests (aOS/scripts/home-test.mjs)

  try { localStorage.removeItem('aos.home.layout'); } catch {}   // Thumb arc, a second layout for Home, is retired: a phone that had it has Home as everyone's
  paintHome(true); readUnread(); freshen(); syncPrefs();
  const start = (/[#&]app=([a-z]+)/.exec(location.hash) || [])[1];
  if (known(start)) {
    // opened straight into an app (back from Google, or a link): Home goes in under it first
    if (!appStep()) try { history.replaceState(history.state, '', location.pathname + location.search); } catch {}
    show(start);
  }
})();
