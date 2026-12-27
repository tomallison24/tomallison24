// aOS's look: Vintage (mid-century modern, the default), Linen (warm and minimal) or Material (Material 3 Expressive).
// Picked in the install steps before aOS is added to the Home Screen (home/welcome.js), or later under the account
// (Appearance > Look), where it is every app's look too: set(look, { apps }) writes each app's design (design.<id>,
// Clock's set.design; home/design.js). Loaded in <head> after the styles, so the page is drawn once, in the right look.
// Vintage is the <style id="vintage"> block, over the page's base styles; Linen and Material keep it on and switch on
// their own block after it (<style id="linen">, <style id="material">, generated from it by aOS/scripts/make-looks.mjs).
// Standard (Sea glass), Pearl, Tron and Night Drive were retired: a phone that had one opens in Linen, and every app's
// choice is moved over once (below).
//
// Where the choice is kept, and how it reaches the Home Screen app (which has storage of its
// own, apart from Safari's): localStorage aos.look; and, for the install, ?look= on the
// address added to the Home Screen and an aos_look cookie. The first launch from the Home
// Screen takes whichever it finds, if nothing is stored yet, and keeps it.
//
// What iOS reads when the app is added follows the look too: the icon, the status bar style.
'use strict';
(() => {
  const KEY = 'aos.look', root = document.documentElement;
  // per look: [light, dark] status bar tints, the Home Screen icon (180, 512), the status bar style
  const SET = {
    vintage: { ground: ['#F4ECDD', '#241E1A'], icon: ['icon-180.png?v=3', 'icon-512.png?v=3'], bar: 'default' },
    linen: { ground: ['#FAF8F3', '#1B1917'], icon: ['icon-linen-180.png?v=2', 'icon-linen-512.png?v=2'], bar: 'default' },
    material: { ground: ['#F0F4F9', '#131314'], icon: ['icon-material-180.png?v=1', 'icon-material-512.png?v=1'], bar: 'default' },
  };
  const RETIRED = ['glass', 'neon', 'layers', 'grid'];   // Standard (Sea glass), Night Drive, Pearl and Tron: a phone that had one opens in Linen
  const ok = v => RETIRED.includes(v) ? 'linen' : typeof v === 'string' && Object.prototype.hasOwnProperty.call(SET, v) ? v : null;   // own keys only: 'constructor' or '__proto__' on the address is not a look
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const fromCookie = () => ok((/(?:^|; )aos_look=(\w+)/.exec(document.cookie) || [])[1]);
  const fromUrl = () => ok(new URLSearchParams(location.search).get('look'));
  const stored = () => { try { return ok(localStorage.getItem(KEY)); } catch { return null; } };
  const keep = look => { try { localStorage.setItem(KEY, look); } catch {} };
  const apply = look => {
    const s = SET[look];
    root.setAttribute('data-look', look);
    for (const id of ['linen', 'material']) { const b = document.getElementById(id); if (b) b.media = look === id ? 'all' : 'not all'; }
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = s.ground[/dark/.test(m.dataset.media || m.media) ? 1 : 0];   // welcome.js keeps the original media there
    const bar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'); if (bar) bar.content = s.bar;
    const touch = document.querySelector('link[rel="apple-touch-icon"]'); if (touch) touch.href = s.icon[0];
    const tab = document.querySelector('link[rel="icon"]'); if (tab) tab.href = s.icon[1];
  };
  // the retired looks: aOS and every app that had one (design.<id>, Clock's set.design) take Linen, once, here where they share storage
  try {
    const was = localStorage.getItem(KEY); if (RETIRED.includes(was)) localStorage.setItem(KEY, 'linen');
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^design\./.test(k) && RETIRED.includes(localStorage.getItem(k))) localStorage.setItem(k, 'linen'); }
    const ck = 'allison-clock-v1', c = JSON.parse(localStorage.getItem(ck) || 'null');
    if (c && c.set && RETIRED.includes(c.set.design)) { c.set.design = 'linen'; localStorage.setItem(ck, JSON.stringify(c)); }
    for (const k of ['aos.tron.intro', 'aos.glass.intro', 'aos.layers.intro']) localStorage.removeItem(k);   // their intros' settings
  } catch {}
  // stored first; else what the install carried over (address, then cookie), kept from now on
  let look = stored();
  if (!look) { look = fromUrl() || fromCookie(); if (look) keep(look); }
  look = look || 'vintage';
  window.aosLook = {
    get: () => root.getAttribute('data-look') || look,
    set(next, { apps } = {}) {
      next = ok(next) || 'vintage';
      keep(next);
      if (apps) for (const id of apps) {   // every app takes it too (Clock keeps its design with its other settings)
        try {
          if (id === 'clock') { const k = 'allison-clock-v1', o = JSON.parse(localStorage.getItem(k)) || {}; o.set = Object.assign({}, o.set, { design: next }); localStorage.setItem(k, JSON.stringify(o)); }
          else localStorage.setItem('design.' + id, next);
        } catch {}
      }
      try { document.cookie = 'aos_look=' + next + '; path=/aOS/; max-age=31536000; SameSite=Lax'; } catch {}
      if (!standalone()) {   // the address added to the Home Screen carries it
        try { const q = new URLSearchParams(location.search); q.set('look', next); history.replaceState(history.state, '', location.pathname + '?' + q + location.hash); } catch {}
      }
      apply(next); window.dispatchEvent(new Event('aos:look'));
    },
  };
  apply(look);
  // changed on another page (Ipsy in an app open inside aOS): aOS follows at once
  addEventListener('storage', e => { if (e.key === KEY && ok(e.newValue) && ok(e.newValue) !== window.aosLook.get()) { apply(ok(e.newValue)); window.dispatchEvent(new Event('aos:look')); } });
})();
