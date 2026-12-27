// Clock's design: Vintage (mid-century modern, the default), Linen (warm and minimal) or Material, picked in
// Settings > Design and kept with the rest of Clock (localStorage, set.design, under the key in the
// page's aos-store meta). Loaded in <head> after the styles, so the page is drawn once, in the
// right design, as aOS's look.js does for aOS:
//   - Vintage is the <style id="vintage"> block, over the page's base styles; Linen and Material keep it on and switch
//     on their own after it (<style id="linen">, <style id="material">: aOS/scripts/make-looks.mjs);
//   - data-look="vintage" | "linen" | "material" on <html>: home/sky.js draws the day and night sky only in Vintage,
//     as it does for aOS;
//   - what iOS reads when the app is added to the Home Screen follows it too: the icon, the status
//     bar style, the bar colours;
//   - a look that was retired (Standard, Pearl, Tron, Night Drive) opens Linen, as in home/design.js.
// app.js changes it with window.clockDesign.set(look); aOS's Appearance writes set.design for every app's look, followed
// here at once (the storage event).
'use strict';
(() => {
  const root = document.documentElement;
  const KEY = (document.querySelector('meta[name="aos-store"]') || {}).content || 'allison-clock-v1';
  const SET = {
    vintage: { ground: ['#F4ECDD', '#241E1A'], icon: ['icon-180.png?v=1', 'icon-512.png?v=1'], bar: 'default' },
    linen: { ground: ['#FAF8F3', '#1B1917'], icon: ['icon-linen-180.png?v=2', 'icon-linen-512.png?v=2'], bar: 'default' },
    material: { ground: ['#F0F4F9', '#131314'], icon: ['icon-material-180.png?v=1', 'icon-material-512.png?v=1'], bar: 'default' },
  };
  const RETIRED = ['glass', 'neon', 'layers', 'grid'];   // Standard (Sea glass), Night Drive, Pearl and Tron: a phone that had one opens in Linen
  const ok = v => RETIRED.includes(v) ? 'linen' : Object.prototype.hasOwnProperty.call(SET, v) ? v : 'vintage';
  let stored = null;
  try { stored = ((JSON.parse(localStorage.getItem(KEY)) || {}).set || {}).design; } catch {}
  function apply(look) {
    look = ok(look);
    const s = SET[look];
    root.setAttribute('data-look', look);
    for (const id of ['linen', 'material']) { const b = document.getElementById(id); if (b) b.media = look === id ? 'all' : 'not all'; }
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = s.ground[/dark/.test(m.dataset.media || m.media) ? 1 : 0];   // welcome.js keeps the original media there
    const bar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'); if (bar) bar.content = s.bar;
    const touch = document.querySelector('link[rel="apple-touch-icon"]'); if (touch) touch.href = s.icon[0];
    const tab = document.querySelector('link[rel="icon"]'); if (tab) tab.href = s.icon[1];
    return look;
  }
  let look = apply(stored);
  window.clockDesign = {
    get: () => look,
    set(next) { look = apply(next); window.dispatchEvent(new Event('clock:design')); return look; },
  };
  addEventListener('storage', e => {
    if (e.key !== KEY) return;
    let d; try { d = ok(((JSON.parse(e.newValue) || {}).set || {}).design); } catch { return; }
    if (d !== look) window.clockDesign.set(d);
  });
})();
