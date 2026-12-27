// The looks that are drawn from Vintage: Linen (warm and minimal: warm white, thin edges, line icons, a serif for the titles) and
// Material (Google's Material 3 Expressive). Each keeps Vintage's flat shapes and repaints them: every colour in a page's Vintage block
// is moved to the same role in the look's palette (the cream ground to the look's ground, the walnut
// ink to its ink, mustard, teal, burnt orange and olive to its four accents), in the OKLCH colour
// space so lightness, and with it contrast, stays as Vintage had it. Used by make-looks.mjs (the
// page blocks and the icons) and check-apps.mjs (that they're up to date).
//
//   mapColor(look, css colour, dark?) -> css colour      dark: the rule only applies in Dark mode
//   lookBlock(look, vintage block css) -> the look's css (only the declarations that carry a colour
//     or Vintage's font, under the same selectors and media, so it wins by coming later)
'use strict';

// ---- sRGB <-> OKLCH ----
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toLch([r, g, b]) {
  [r, g, b] = [r, g, b].map(v => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function fromLchRaw(L, C, h) {
  const A = C * Math.cos((h * Math.PI) / 180), B = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function fromLch(L, C, h) {   // the nearest colour in sRGB: chroma comes down until it fits
  L = Math.min(1, Math.max(0, L));
  let rgb = fromLchRaw(L, C, h);
  for (let i = 0; i < 40 && rgb.some(v => v < -0.0005 || v > 1.0005); i++) { C *= 0.92; rgb = fromLchRaw(L, C, h); }
  return rgb.map(v => Math.round(Math.min(1, Math.max(0, gam(Math.min(1, Math.max(0, v))))) * 255));
}
const hex2 = n => n.toString(16).padStart(2, '0').toUpperCase();

// ---- The palettes ----
// A colour is a neutral (Vintage's creams and walnuts) or one of the accent families, by its hue.
// Each look says, per mode, what a neutral becomes (hue and chroma, lightness through anchors) and
// where each family goes (hue, chroma scale, lightness shift).
const FAMILY = h => (h < 50 || h >= 345 ? 'orange' : h < 100 ? 'mustard' : h < 150 ? 'olive' : h < 245 ? 'teal' : h < 300 ? 'blue' : 'pink');
const interp = (pts, x) => {   // piecewise linear through [[x, y]...]
  if (x <= pts[0][0]) return pts[0][1] + (x - pts[0][0]);
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0); }
  const [xa, ya] = pts[pts.length - 1]; return ya + (x - xa);
};
// Vintage's own anchors (OKLCH lightness): walnut ground .245, walnut card .29, ink .27, cream ground .94, card .97
export const LOOKS = {
  linen: {
    // Linen: warm and minimal. Warm white with white cards by day, warm near-black at night; one quiet accent, sage by day
    // and mint at night. Vintage's mustard becomes a soft sand, its burnt orange a terracotta, for what is urgent or hot.
    name: 'Linen',
    light: {
      neutral: { L: [[0.2, 0.19], [0.27, 0.256], [0.55, 0.505], [0.92, 0.945], [0.94, 0.979], [0.97, 1], [1, 1]], h: 85, C: L => (L > 0.6 ? Math.min(0.014, (1 - L) * 0.33) : 0.01) },
      orange: { h: 40, C: 0.85, dL: -0.03 }, mustard: { h: 84, C: 0.5, dL: 0.05 }, olive: { h: 148, C: 0.7, dL: 0 },
      teal: { h: 148, C: 0.85, dL: 0 }, blue: { h: 255, C: 0.8, dL: 0 }, pink: { h: 5, C: 0.7, dL: 0 },
    },
    dark: {
      neutral: { L: [[0.2, 0.18], [0.245, 0.213], [0.29, 0.259], [0.335, 0.31], [0.36, 0.335], [0.6, 0.62], [0.94, 0.945], [1, 1]], h: 75, C: L => (L < 0.5 ? 0.008 : 0.012) },
      orange: { h: 48, C: 0.75, dL: 0.05 }, mustard: { h: 84, C: 0.65, dL: 0.05 }, olive: { h: 168, C: 0.7, dL: 0.08 },
      teal: { h: 172, C: 0.75, dL: 0.12 }, blue: { h: 240, C: 0.8, dL: 0.07 }, pink: { h: 5, C: 0.7, dL: 0.05 },
    },
    font: '"Figtree",-apple-system,BlinkMacSystemFont,"Helvetica Neue",system-ui,sans-serif',
    display: '"Newsreader","New York","Iowan Old Style",Georgia,serif',
    ground: ['#FAF8F3', '#1B1917'],
  },
  material: {
    // Material: Google's Material 3 Expressive, as the Google Home app wears it. Grounds and inks are Google's own static
    // scheme (surface container #F0F4F9 with white cards by day; #131314 with #1E1F20 cards at night); the accent is its
    // blue (primary #0B57D0 / #A8C7FA). Nothing of the Retro palette is left: what Vintage fills with mustard is a light
    // tonal blue (a container), its burnt orange is Google's red where it is written out (and the primary where it is
    // --mc-orange, a fill: the rulebook), olive is Google's green; violet and pink stay.
    name: 'Material',
    light: {
      neutral: { L: [[0.2, 0.2], [0.27, 0.235], [0.55, 0.5], [0.92, 0.945], [0.94, 0.965], [0.97, 1], [1, 1]], h: 255, C: L => (L > 0.6 ? Math.min(0.012, (1 - L) * 0.25) : 0.003) },
      orange: { h: 27, C: 1.0, dL: 0 }, mustard: { h: 245, C: 0.5, dL: 0.09 }, olive: { h: 150, C: 1.25, dL: 0 },
      teal: { h: 262, C: 2.3, dL: 0 }, blue: { h: 292, C: 1.1, dL: 0 }, pink: { h: 355, C: 1.0, dL: 0 },
    },
    dark: {
      neutral: { L: [[0.2, 0.15], [0.245, 0.185], [0.29, 0.24], [0.335, 0.285], [0.36, 0.31], [0.6, 0.62], [0.94, 0.915], [1, 1]], h: 255, C: L => (L < 0.5 ? 0.004 : 0.003) },
      orange: { h: 27, C: 0.9, dL: 0.05 }, mustard: { h: 250, C: 0.55, dL: 0.06 }, olive: { h: 150, C: 1.1, dL: 0.06 },
      teal: { h: 258, C: 1.05, dL: 0.07 }, blue: { h: 292, C: 1.0, dL: 0.06 }, pink: { h: 355, C: 0.9, dL: 0.05 },
    },
    font: '"Google Sans Flex","Google Sans","Roboto",system-ui,-apple-system,sans-serif',
    display: '"Google Sans Flex","Google Sans","Roboto",system-ui,-apple-system,sans-serif',
    ground: ['#F0F4F9', '#131314'],
  },
};

export function mapRgb(look, rgb, dark) {
  const P = LOOKS[look][dark ? 'dark' : 'light'];
  const [L, C, h] = toLch(rgb);
  if (C < 0.045) {   // a neutral (tinted a little toward the family when it carries some colour)
    const n = P.neutral, L2 = interp(n.L, L);
    return fromLch(L2, n.C(L2), typeof n.h === 'function' ? n.h(L2) : n.h);
  }
  const f = P[FAMILY(h)];
  return fromLch(L + f.dL, C * f.C, f.h);
}

const NUM = '[-+]?(?:\\d*\\.\\d+|\\d+)';
const COLOR = new RegExp(`(?<!url\\()#[0-9a-fA-F]{3,8}\\b|rgba?\\(\\s*${NUM}%?\\s*[ ,]\\s*${NUM}%?\\s*[ ,]\\s*${NUM}%?\\s*(?:[,/]\\s*${NUM}%?\\s*)?\\)`, 'g');
const URLHEX = /%23([0-9a-fA-F]{6})\b/g;   // a colour inside a data: url (an inline svg)
export const hasColor = s => { COLOR.lastIndex = 0; URLHEX.lastIndex = 0; return COLOR.test(s) || URLHEX.test(s); };
export function mapColor(look, s, dark) {
  s = s.replace(URLHEX, (_, h) => '%23' + mapColor(look, '#' + h, dark).slice(1));
  return s.replace(COLOR, c => {
    let rgb, a = null;
    if (c[0] === '#') {
      let x = c.slice(1);
      if (![3, 4, 6, 8].includes(x.length)) return c;
      if (x.length <= 4) x = [...x].map(ch => ch + ch).join('');
      rgb = [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16));
      if (x.length === 8) a = parseInt(x.slice(6, 8), 16);
      const [r, g, b] = mapRgb(look, rgb, dark);
      return '#' + hex2(r) + hex2(g) + hex2(b) + (a == null ? '' : hex2(a));
    }
    const nums = c.match(new RegExp(NUM + '%?', 'g'));
    rgb = nums.slice(0, 3).map(v => (v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v)));
    a = nums[3];
    const [r, g, b] = mapRgb(look, rgb, dark);
    return a == null ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
  });
}

// ---- The css: rules in, the look's overrides out ----
// A small reader: comments dropped, @media/@supports kept as nesting, @keyframes kept whole (repainted).
function parse(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  function block() {
    const out = [];
    while (i < css.length) {
      const close = css.indexOf('}', i), open = css.indexOf('{', i);
      if (open === -1 || (close !== -1 && close < open)) { i = close === -1 ? css.length : close + 1; return out; }
      let head = css.slice(i, open).trim(); i = open + 1;
      head = head.replace(/^@(import|charset)[^;]*;\s*/, '');
      if (/^@(media|supports|container|layer)\b/.test(head)) out.push({ at: head, kids: block() });
      else if (/^@(-webkit-)?keyframes\b/.test(head)) { const s = i; let d = 1; while (i < css.length && d) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; } out.push({ raw: head, body: css.slice(s, i - 1) }); }
      else { const s = i; let d = 1; while (i < css.length && d) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; } out.push({ sel: head, body: css.slice(s, i - 1) }); }
    }
    return out;
  }
  return block();
}
// declarations split on ; outside parentheses and strings
function decls(body) {
  const out = []; let d = 0, q = null, s = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) { if (c === q && body[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--;
    else if (c === ';' && !d) { out.push(body.slice(s, i)); s = i + 1; }
  }
  out.push(body.slice(s));
  return out.map(x => x.trim()).filter(Boolean);
}
const DARK_MEDIA = /prefers-color-scheme\s*:\s*dark/, LIGHT_MEDIA = /prefers-color-scheme\s*:\s*light/;
const DARK_SEL = /\[data-theme=["']?dark|data-sky-tone=["']?dark/, LIGHT_SEL = /\[data-theme=["']?light|data-sky-tone=["']?light/;
const VFONT = /Futura/;
const BARS = /width='62' height='6'/;   // the three little bars' svg (teal, mustard, orange) under Vintage's titles

export function lookBlock(look, css) {
  const L = LOOKS[look];
  const paint = (decl, dark) => {
    const k = decl.indexOf(':'); if (k < 0) return null;
    const prop = decl.slice(0, k).trim(), val = decl.slice(k + 1).trim();
    if (/^font-family$/i.test(prop) || /^--[\w-]*font[\w-]*$/i.test(prop)) return VFONT.test(val) ? `${prop}:${L.font}${/!important/.test(val) ? ' !important' : ''}` : null;
    if (/^font$/i.test(prop) && VFONT.test(val)) return `${prop}:${val.replace(/(["']?Futura[\s\S]*)$/, L.font)}`;
    if (BARS.test(val)) return `${prop}:none`;   // Vintage's three little bars under a title
    return hasColor(val) ? `${prop}:${mapColor(look, val, dark)}` : null;
  };
  // Light or Dark: a rule in a prefers-color-scheme block, or for [data-theme], is that mode's; any other follows
  // the page's own default (most pages are light first; Mail is dark first: its bare :root ground is walnut)
  const tree = parse(css);
  const rootBg = tree.find(n => n.sel != null && /^:root$/.test(n.sel.trim()) && /--(bg|mc-ground)\s*:/.test(n.body));
  const bgHex = rootBg && (/--(?:bg|mc-ground)\s*:\s*(#[0-9a-fA-F]{6})/.exec(rootBg.body) || [])[1];
  const pageDark = !!bgHex && toLch([1, 3, 5].map(i => parseInt(bgHex.slice(i, i + 2), 16)))[0] < 0.5;
  const emit = (nodes, mode) => {
    let out = '';
    for (const n of nodes) {
      if (n.at) { const inner = emit(n.kids, DARK_MEDIA.test(n.at) ? 'dark' : LIGHT_MEDIA.test(n.at) ? 'light' : mode); if (inner) out += `${n.at}{\n${inner}}\n`; }
      else if (n.raw) { if (hasColor(n.body)) out += `${n.raw}{${mapColor(look, n.body, (mode || (pageDark ? 'dark' : 'light')) === 'dark')}}\n`; }
      else if (n.sel != null) {
        // a selector list that mixes light and dark parts is split, so each part gets its own palette
        const parts = n.sel.split(/,(?![^(]*\))/).map(s => s.trim());
        const modeOf = p => { p = p.replace(/:not\([^)]*\)/g, ''); return DARK_SEL.test(p) ? 'dark' : LIGHT_SEL.test(p) ? 'light' : mode || (pageDark ? 'dark' : 'light'); };
        for (const m of ['light', 'dark']) {
          const g = parts.filter(p => modeOf(p) === m);
          if (!g.length) continue;
          const ds = decls(n.body).map(d => paint(d, m === 'dark')).filter(Boolean);
          if (ds.length) out += `${g.join(',')}{${ds.join(';')}}\n`;
        }
      }
    }
    return out;
  };
  return emit(tree, null);
}

// ---- Each look's own rulebook, the same in every page (after the repainted Vintage rules) ----
// The headings, and the shapes behind the title (Vintage's disc, dot and pill: .ambient i, .aurora b, .atoms b).
const HEADS = ':is(.title,.head h1,.top h1,header h1,.masthead h1,.hx-title,.sheethead h2,.ptitle)';
const SHAPE = n => `:root :is(.ambient i,.aurora b,.atoms b):nth-child(${n})`;
const darkBoth = body => `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${body}}}\n:root[data-theme="dark"]{${body}}\n`;
export const signature = (look, app) => rulebook(look, app) + (look === 'linen' ? linen(app) : '');

// Both looks are built the same way, from one set of tokens (--md-*, Material's names for a surface, an outline, a
// container): the tokens and the type are each look's own, the rulebook under them is shared, and Linen's own touches
// (its edges, its serif, its softer shapes) come after it.
const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const TOKENS = {
  material: {
    light: '--md-primary:#0B57D0;--md-on-primary:#FFFFFF;--md-primary-container:#D3E3FD;--md-on-primary-container:#041E49;--md-secondary-container:#C2E7FF;--md-on-secondary-container:#001D35;'
    + '--md-ground:#F0F4F9;--md-surface:#FFFFFF;--md-low:#F8FAFD;--md-container:#E9EEF6;--md-highest:#DDE3EA;--md-sheet:#F0F4F9;--md-sheet-card:#FFFFFF;'
    + '--md-on-surface:#1F1F1F;--md-on-surface-variant:#444746;--md-outline:#747775;--md-outline-variant:#C4C7C5;--md-error:#B3261E;--md-error-container:#F9DEDC;'
    + '--md-inverse-surface:#303030;--md-inverse-on-surface:#F2F2F2;--md-inverse-primary:#A8C7FA;--md-scrim:rgba(0,0,0,.32);--md-fill:#0B57D0;'
    + '--md-elev1:0 1px 2px rgba(0,0,0,.3),0 1px 3px 1px rgba(0,0,0,.15);--md-elev2:0 1px 2px rgba(0,0,0,.3),0 2px 6px 2px rgba(0,0,0,.15);--md-elev3:0 1px 3px rgba(0,0,0,.3),0 4px 8px 3px rgba(0,0,0,.15)',
    dark: '--md-primary:#A8C7FA;--md-on-primary:#062E6F;--md-primary-container:#0842A0;--md-on-primary-container:#D3E3FD;--md-secondary-container:#004A77;--md-on-secondary-container:#C2E7FF;'
    + '--md-ground:#131314;--md-surface:#1E1F20;--md-low:#1B1B1B;--md-container:#282A2C;--md-highest:#333537;--md-sheet:#1E1F20;--md-sheet-card:#282A2C;'
    + '--md-on-surface:#E3E3E3;--md-on-surface-variant:#C4C7C5;--md-outline:#8E918F;--md-outline-variant:#444746;--md-error:#F2B8B5;--md-error-container:#8C1D18;'
    + '--md-inverse-surface:#E3E3E3;--md-inverse-on-surface:#303030;--md-inverse-primary:#0B57D0;--md-scrim:rgba(0,0,0,.5);--md-fill:#1A73E8',
    head: `/* Material: Google's Material 3 Expressive, as the Google Home app wears it. Google Sans Flex for every word (SIL
   Open Font License, ../home/fonts); Google's static colour scheme as --md-* tokens. Vintage's disc, dot and pill behind
   the title go, and the three little bars under it. */
@font-face{font-family:"Google Sans Flex";font-style:normal;font-weight:100 1000;font-display:swap;src:url("../home/fonts/google-sans-flex-latin.woff2") format("woff2");unicode-range:${LAT}}`,
    heads: 'font-weight:500;letter-spacing:-.015em',
  },
  linen: {
    light: '--md-primary:#3F6244;--md-on-primary:#FFFFFF;--md-primary-container:#CBDCC6;--md-on-primary-container:#2F4A33;--md-secondary-container:#E1EADC;--md-on-secondary-container:#2F4A33;'
      + '--md-ground:#FAF8F3;--md-surface:#FFFFFF;--md-low:#FFFFFF;--md-container:#F1ECE2;--md-highest:#E9E3D7;--md-sheet:#FAF8F3;--md-sheet-card:#FFFFFF;'
      + '--md-on-surface:#26231E;--md-on-surface-variant:#5F594F;--md-outline:#8F877A;--md-outline-variant:#DDD5C7;--md-error:#A3441A;--md-error-container:#FBE9DE;'
      + '--md-inverse-surface:#33302A;--md-inverse-on-surface:#FAF8F3;--md-inverse-primary:#CBDCC6;--md-scrim:rgba(38,35,30,.32);--md-fill:#3F6244;'
      + '--md-elev1:0 1px 2px rgba(60,50,30,.10);--md-elev2:0 1px 2px rgba(60,50,30,.06),0 4px 14px rgba(60,50,30,.09);--md-elev3:0 1px 3px rgba(60,50,30,.10),0 6px 18px rgba(60,50,30,.13);'
      + '--ln-edge:#E9E3D7;--ln-fill:#CBDCC6;--ln-on-fill:#2F4A33',
    dark: '--md-primary:#A9DDCB;--md-on-primary:#143B30;--md-primary-container:#A9DDCB;--md-on-primary-container:#143B30;--md-secondary-container:#2A463D;--md-on-secondary-container:#D3EFE5;'
      + '--md-ground:#1B1917;--md-surface:#262320;--md-low:#2C2925;--md-container:#322E2A;--md-highest:#3A3630;--md-sheet:#211E1B;--md-sheet-card:#2C2925;'
      + '--md-on-surface:#F1ECE3;--md-on-surface-variant:#BDB5A8;--md-outline:#8D8579;--md-outline-variant:#48433C;--md-error:#F5AE87;--md-error-container:#43291D;'
      + '--md-inverse-surface:#F1ECE3;--md-inverse-on-surface:#26231E;--md-inverse-primary:#3F6244;--md-scrim:rgba(0,0,0,.55);--md-fill:#38705E;'
      + '--md-elev1:0 1px 2px rgba(0,0,0,.3);--md-elev2:0 4px 14px rgba(0,0,0,.35);--md-elev3:0 6px 20px rgba(0,0,0,.42);'
      + '--ln-edge:#3A3630;--ln-fill:#A9DDCB;--ln-on-fill:#143B30',
    head: `/* Linen: warm and minimal. Warm white with white cards in a thin edge by day, warm near-black at night; one accent, sage by
   day and mint at night. Newsreader for a page's title, Figtree for every other word (both SIL Open Font License,
   ../home/fonts). Vintage's disc, dot and pill behind the title go, and the three little bars under it. */
@font-face{font-family:"Figtree";font-style:normal;font-weight:300 900;font-display:swap;src:url("../home/fonts/figtree-latin.woff2") format("woff2");unicode-range:${LAT}}
@font-face{font-family:"Newsreader";font-style:normal;font-weight:400;font-display:swap;src:url("../home/fonts/newsreader-400-latin.woff2") format("woff2");unicode-range:${LAT}}`,
    heads: 'font-weight:400;letter-spacing:-.018em;font-synthesis:none',
  },
};
// Linen's own touches, after the shared rulebook
function linen(app) {
  const M = 'html:root[data-look="linen"]';
  const head = `${M}{--md-font:${LOOKS.linen.font}}
`;
  if (MATERIAL_OWN.includes(app)) return head;
  return head + `/* ---- Linen's own ---- */
/* a filled button is the pastel, its words dark on it */
${M}{--cta:var(--ln-fill);--cta-ink:var(--ln-on-fill);--mc-edge:var(--ln-edge);--gb-edge:var(--ln-edge);--tile-edge:var(--ln-edge)}
${M} :is(.btn.cta,.btn.primary,.btn.go,.ctabtn,.okbtn){background:var(--ln-fill) !important;color:var(--ln-on-fill) !important}
/* section titles are plain words in the ink, not in the accent */
${M} :is(.sechead,.label,.sect h3,.vsec-h):not(.opt .label){color:var(--md-on-surface);font-size:15px;font-weight:600}
/* cards: white, a thin edge, 18 round */
${M} ${CARDS}{border-radius:18px;box-shadow:inset 0 0 0 1px var(--ln-edge)}
${M} :is(.sheet,.st-sheet) ${CARDS}{border-radius:16px}
/* chips and pills are round; what floats is white with the same edge and a soft shadow */
${M} :is(.chip,.fchip,.opt){border-radius:999px}
${M} .fab{border-radius:999px}
${M} .fab:active{border-radius:999px;filter:brightness(.96)}
${M} :is(.btn,.ctabtn,.okbtn):active{border-radius:999px;filter:brightness(.96)}
${M} :is(.tabs,.tabbar,.dock > .tabs,.tagbtn){background:var(--md-low) !important;box-shadow:inset 0 0 0 1px var(--ln-edge),var(--md-elev2) !important}
${M} .tabs:has(> .seg){background:transparent !important;box-shadow:none !important}
${M} :is(.vbar,.vtop)::before{background:var(--md-low) !important;box-shadow:inset 0 0 0 1px var(--ln-edge),var(--md-elev2) !important}
${M} :is(.dmenu,.menu,.popover,.viewmenu,.pmenu,.tagmenu){box-shadow:inset 0 0 0 1px var(--ln-edge),var(--md-elev2) !important}
${M} :is(.search,.sbox,.askipsy):not(:focus-within){background:var(--md-surface) !important;box-shadow:inset 0 0 0 1px var(--ln-edge) !important}
/* the serif is the page's title's alone: a sheet's title and a card's are Figtree */
${M} :is(.sheethead h2,.sheet h2,.hx-title){font-family:var(--md-font);font-weight:600;letter-spacing:-.005em}
/* fields: 12 round */
${M} :is(input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="hidden"]):not([type="file"]),textarea,select):not(.search *):not(.sbox *):not(.askipsy *):not(.st-field):not(.plain):not(.triphead input):not(.frow *):not(.paper *):not(.tagedit *):not(.quickadd *):not(.cf input):not(#c-body){border-radius:12px;box-shadow:inset 0 0 0 1px var(--md-outline-variant)}
/* sliders: a small round handle */
${M} input[type="range"]::-webkit-slider-thumb{width:20px !important;height:20px !important;border-radius:50% !important}
${M} input[type="range"]::-moz-range-thumb{width:20px;height:20px;border-radius:50%}
/* every app's icon is a white tile with a line drawing: the same thin edge as a card's */
${M} img[src*="icon-linen"]{box-shadow:0 0 0 1px var(--ln-edge) !important}
`;
}

// ---- Material (Material 3 Expressive, as Google Home wears it) ----
// Google's static scheme as tokens (--md-*), then the app's own tokens pointed at them, then the components every app
// shares (cards, buttons, the FAB, chips, the selectors, bars, sheets, menus, fields) in Material's shapes: fully round
// buttons that square off a little while pressed, tonal cards with no edge or shadow, a secondary-container pill under
// what is picked. Sparkle Kingdom keeps its own style (the owner's call): it takes the colours and the type only.
const MATERIAL_OWN = ['sparkle'];
const CARDS = ':is(.card,.rgroup,.group,.box,.obox,.ocard,.trip,.tcard,.upcard,.lead,.chartcard,.kpis,.sum,.notice,.stats,.addbox,.banner)';
// what one app draws that no other does, in Material
const MATERIAL_APP = {
  // Notes: a note's colour is its card's tint, with no ring round it
  notes: M => `${M} :is(.card,.paper)[data-color]:not([data-color="none"]){box-shadow:none !important;border-color:transparent !important}
`,
  // Meals: the shopping list's tick boxes Material's checkboxes; a picked option tonal; the "current" badge a tonal label
  meals: M => `${M} .irow .box{box-shadow:inset 0 0 0 2px var(--md-on-surface-variant) !important;border-radius:2px !important;background:transparent !important;width:18px;height:18px;margin:3px}
${M} .irow[aria-checked="true"] .box{background:var(--md-primary) !important;color:var(--md-on-primary);box-shadow:none !important}
${M} .optcard[aria-checked="true"]{background:var(--md-secondary-container) !important;box-shadow:none !important}
${M} .prime{box-shadow:none;background:var(--md-secondary-container);color:var(--md-on-secondary-container);letter-spacing:normal}
`,
  // Fitness: no Vintage tab on top of the tiles
  fitness: M => `${M} :is(.stat,.kpi,.htile)::before{display:none}
`,
  // Junction: the buttons over the road on a surface (the rulebook's bare icon buttons vanish on the map); the green and the
  // next phase tonal, not ringed
  junction: M => `${M} .acts .iconbtn{background:var(--md-surface);color:var(--md-on-surface);box-shadow:var(--md-elev1)}
${M} .phase.on{box-shadow:none;background:var(--md-secondary-container);color:var(--md-on-secondary-container)}
${M} .phase.next{box-shadow:inset 0 0 0 1px var(--md-outline-variant)}
`,
  // Sparkle Kingdom keeps its own shapes; it takes Material's colours (its main button the primary) and type (the story's
  // words too, not Chalkboard)
  sparkle: (M, look) => `${M}{--cta:var(--md-primary);--cta-ink:var(--md-on-primary)}
${M} .game{font-family:${LOOKS[look].font}}
`,
  // Clock: plain faces (no Vintage starburst); the alarm's time a big filled field; the stopwatch's Start filled, Lap
  // tonal, Stop in the error container, fully round with no ring; the snooze lengths outlined chips
  clock: M => `${M} .face .rays{display:none}
${M} .timepick input{box-shadow:none !important;border-radius:28px !important;background:var(--md-container) !important;font-weight:400}
${M} .round{box-shadow:none !important;background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} .round.go{background:var(--md-primary) !important;color:var(--md-on-primary) !important}
${M} .round.stop{background:var(--md-error-container) !important;color:var(--md-error) !important}
${M} .snoozes button:not([aria-pressed="true"]){border-radius:8px;background:transparent;box-shadow:inset 0 0 0 1px var(--md-outline-variant);color:var(--md-on-surface-variant)}
${M} .snoozes button[aria-pressed="true"]{border-radius:8px}
`,
  // Calendar: today in the day strip on the primary, as in the month (the rulebook's picked thumb would hide it)
  calendar: M => `${M} .strip > .slthumb.today{background:var(--md-primary) !important;color:var(--md-on-primary) !important}
`,
  // Mail: the message's body a plain surface, no edge; a warning button outlined in Material's way
  mail: M => `${M} .mbody.html{border-color:transparent}
${M} .act.warn{box-shadow:inset 0 0 0 1px var(--md-outline-variant)}
${M} .menu .ico{background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} .menu .ico svg{stroke:currentColor}
`,
  // Orders: the carrier badge a tonal label
  orders: M => `${M} .cpill{box-shadow:none;background:var(--md-secondary-container);color:var(--md-on-secondary-container);border-radius:8px}
${M} .cpill.warn{box-shadow:none;background:var(--md-error-container);color:var(--md-error)}
`,
  // Money: a sync problem is an error container, not a blue stamp; the chart's series in distinct Google colours
  money: M => `${M} .alert{box-shadow:none;background:var(--md-error-container)}
${M}{--mk0:#0B57D0;--mk1:#198639;--mk2:#8E44AD;--mk3:#E37400;--mk4:#B5367F;--mk5:#80868B}
${darkBoth('--mk0:#A8C7FA;--mk1:#6DD58C;--mk2:#D7AEFB;--mk3:#FFB870;--mk4:#FFB0C8;--mk5:#9AA0A6').replace(/:root/g, M)}${[0, 1, 2, 3, 4, 5].map(k => `${M} [data-k="${k}"]{--k:var(--mk${k})}`).join(' ')}
`,
  // News and Sports: the app's own Material icon by the title (the Vintage block shows icon.svg); a quiet button is
  // outlined in Material's outline, 1 thick
  news: (M, look) => `${M} img.logo{content:url(icon-${look}.svg?v=${look === 'linen' ? 2 : 1});box-shadow:none}
@media (prefers-color-scheme:dark){${M}:not([data-theme="light"]) img.logo{content:url(icon-${look}-dark.svg?v=${look === 'linen' ? 2 : 1})}}
${M}[data-theme="dark"] img.logo{content:url(icon-${look}-dark.svg?v=${look === 'linen' ? 2 : 1})}
${M} :is(.sum-btn,.ai-open,.text-btn){box-shadow:inset 0 0 0 1px var(--md-outline-variant) !important}
${M} .sum-btn{background:transparent !important}
`,
  sports: (M, look) => `${M} img.logo{content:url(icon-${look}.svg?v=${look === 'linen' ? 2 : 1});box-shadow:none}
@media (prefers-color-scheme:dark){${M}:not([data-theme="light"]) img.logo{content:url(icon-${look}-dark.svg?v=${look === 'linen' ? 2 : 1})}}
${M}[data-theme="dark"] img.logo{content:url(icon-${look}-dark.svg?v=${look === 'linen' ? 2 : 1})}
${M} :is(.sum-btn,.ai-open,.text-btn){box-shadow:inset 0 0 0 1px var(--md-outline-variant) !important}
${M} .sum-btn{background:transparent !important}
`,
  // Podcasts: no artwork is a tonal square, not Vintage's two-colour wash; the play pill is a tonal button
  podcasts: M => `${M}{--art-a:var(--md-container);--art-b:var(--md-container)}
${M} .playpill{box-shadow:none !important;background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} .playpill.done{background:var(--md-container) !important;color:var(--md-on-surface-variant) !important}
`,
  // Travel: the next thing is a tonal card in its own tint, without Vintage's ring, corner disc or dashed route; its labels
  // are tonal, and the live status a plain tonal cell
  travel: M => `${M} .hero{box-shadow:none !important}
${M} .hero::before{display:none}
${M} .hero .k{box-shadow:none;background:color-mix(in srgb,var(--tint,var(--md-primary)) 16%,var(--md-surface));border-radius:8px;letter-spacing:normal}
${M} .hero .line{border-top-style:solid;border-top-width:2px}
${M} .live .cell,${M} .live .cell:is(:first-child,:last-child,:only-child){box-shadow:none !important;background:var(--md-container)}
${M} .verify{box-shadow:none !important;background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} .st{box-shadow:inset 0 0 0 1px var(--md-outline-variant) !important;border-radius:8px}
${M} .st.ok{box-shadow:none !important;background:var(--md-secondary-container);color:var(--md-on-secondary-container)}
${M} :is(.herodone,.heronav) svg{box-shadow:none;background:color-mix(in srgb,var(--md-surface) 70%,transparent)}
`,
  // Places: the map in its own colours (no sepia), the place card on it a Material menu surface
  places: M => `${M} .leaflet-tile-pane{filter:none !important}
${M} .bizpop .leaflet-popup-content-wrapper{border-radius:16px;background:var(--md-low);box-shadow:var(--md-elev2)}
${M} .bizpop .leaflet-popup-tip{background:var(--md-low);box-shadow:none}
${M} .bizacts button{border-radius:999px;box-shadow:inset 0 0 0 1px var(--md-outline-variant);color:var(--md-primary)}
`,
  // Weather draws its own sky: in Material the ground is Material's own whatever the weather, and the disc the weather sits
  // on is a tonal shape in the primary container
  weather: (M, look) => `${M}[data-c],${M} [data-c]{--disc:var(--md-primary-container);--ground:var(--md-ground);--wv-disc-ink:var(--md-on-primary-container);--wv-night-disc:var(--md-primary-container)}
${M}[data-c]{background:var(--md-ground)}
${M} .w3-rays{display:none}
${look === 'linen' ? `/* Linen: a quiet sky - the disc, and rain or snow while it falls; at night the disc is the accent's deep shade */
${M} :is(.w3-star,.w3-cloud,.w3-fog){display:none}
@media (prefers-color-scheme:dark){${M}:not([data-theme="light"])[data-c],${M}:not([data-theme="light"]) [data-c]{--disc:#2A463D;--wv-disc-ink:#D3EFE5;--wv-night-disc:#2A463D}}
${M}[data-theme="dark"][data-c],${M}[data-theme="dark"] [data-c]{--disc:#2A463D;--wv-disc-ink:#D3EFE5;--wv-night-disc:#2A463D}
` : ''}`,
};
function rulebook(look, app) {
  const M = `html:root[data-look="${look}"]`, T = TOKENS[look];
  const dark = body => darkBoth(body).replace(/:root/g, M);
  const F = LOOKS[look].font;
  const head = `${T.head}
${M}{${T.light}}
${dark(T.dark)}${HEADS}{font-family:${LOOKS[look].display};font-style:normal;${T.heads}}
${M} body{font-family:${F}}
${SHAPE(1)},${SHAPE(2)},${SHAPE(3)},:root .aos-sky-cap{display:none}
`;
  if (MATERIAL_OWN.includes(app)) return head + (MATERIAL_APP[app] ? MATERIAL_APP[app](M, look) : '');
  const PICKED = `${M} :is(.seg:not(.slides) button[aria-pressed="true"],.seg button[aria-checked="true"],.tabs:not(.slides) .tab[aria-selected="true"],.chip.on,.chip[aria-pressed="true"],.chip[aria-selected="true"],.fchip[aria-pressed="true"],.opt[aria-checked="true"],.opt[aria-pressed="true"],.pillbtn[aria-pressed="true"],.frow .unit button[aria-pressed="true"]),${M} :not(.slides) > .seg[aria-selected="true"]`;
  return head + `/* ---- the rulebook, the same in every app (Sparkle Kingdom aside) ---- */
${M}{--bg:var(--md-ground);--accent:var(--md-primary);--accent-text:var(--md-primary);--accent-ink:var(--md-primary);--on-accent:var(--md-on-primary);--icon:var(--md-primary);
  --cta:var(--md-primary);--cta-ink:var(--md-on-primary);--seg-thumb:var(--md-secondary-container);--sel-ink:var(--md-on-secondary-container);--mc-mustard:var(--md-secondary-container);--mc-on-mustard:var(--md-on-secondary-container);--mc-orange:var(--md-fill);--today:var(--md-primary);--today-text:var(--md-primary);--mc-walnut:var(--md-container);
  --mc-card:var(--md-surface);--mc-card-2:var(--md-container);--glass:var(--md-surface);--glass-2:var(--md-container);--tile:var(--md-surface);--pill:var(--md-container);
  --mc-edge:transparent;--gb-edge:transparent;--tile-edge:transparent;--bar-rim:transparent;--lg-rim:0 0 #0000;--lgs-edge:transparent;--lgs-rim:transparent;--gb-shadow:none;
  --hair:var(--md-outline-variant);--hair-2:color-mix(in srgb,var(--md-outline-variant) 55%,transparent);--fill:color-mix(in srgb,var(--md-on-surface) 8%,transparent);
  --sheet:var(--md-sheet);--toast:var(--md-inverse-surface);--scrim:var(--md-scrim);--lgs-scrim:var(--md-scrim);--grab:color-mix(in srgb,var(--md-on-surface-variant) 40%,transparent);--ring:var(--md-outline);
  --bar-top:var(--md-ground);--bar-bottom:var(--md-ground);--bar-solid:var(--md-ground);--lg-bg:var(--md-container);--lgs-top:var(--md-sheet);--lgs-bottom:var(--md-sheet);--lgs-field:var(--md-container);
  --danger:var(--md-error);--danger-text:var(--md-error);--danger-ink:var(--md-error);
  --md-state:color-mix(in srgb,var(--md-on-surface) 10%,transparent);--md-ease:cubic-bezier(.2,0,0,1)}
/* no capitals or tracking anywhere: Material's labels are sentence case (the Special Edition badge aside) */
${M} body :where(*):not(.se){text-transform:none !important;letter-spacing:normal !important}
/* a sheet is one step up, so what sits on it is a step up again */
${M} :is(.sheet,.st-sheet){--mc-card:var(--md-sheet-card);--glass:var(--md-sheet-card);--tile:var(--md-sheet-card)}
/* section titles: Material's label, in the primary colour, as Android's Settings has them; no capitals or tracking */
${M} :is(.sechead,.label,.sect h3,.vsec-h):not(.opt .label){font-size:14px;font-weight:500;letter-spacing:.006em;text-transform:none;color:var(--md-primary)}
${M} :is(.sechead,.label) span{letter-spacing:0}
/* cards: a tonal surface, 20 round (large increased), no edge, no shadow */
${M} ${CARDS}{border-radius:20px;border-color:transparent;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
${M} :is(.sheet,.st-sheet) ${CARDS}{border-radius:16px}
/* buttons: fully round; while pressed the corners square off a little (Expressive's shape change). Filled is the
   primary; the quiet one outlined; a destructive one outlined in the error colour */
${M} :is(.btn,.ctabtn,.okbtn,.send,.textbtn,.banner button){border-radius:999px;font-weight:500;letter-spacing:.006em;text-transform:none;transition:border-radius .2s var(--md-ease),background-color .2s,transform .18s}
${M} :is(.btn,.ctabtn,.okbtn):active{border-radius:14px;filter:none}
${M} .btn:not(.quiet):not(.cta):not(.ctabtn):not(.okbtn):not(.fab):not(.danger):not(.warn):not(.primary):not(.go){box-shadow:inset 0 0 0 1px var(--md-outline-variant)}
${M} .btn.quiet:not(.danger){background:transparent;color:var(--md-primary);box-shadow:inset 0 0 0 1px var(--md-outline-variant)}
${M} :is(.btn.danger,.btn.warn,.btn.quiet.danger){background:transparent;color:var(--md-error);box-shadow:inset 0 0 0 1px var(--md-outline-variant)}
${M} .textbtn:not(.danger){color:var(--md-primary)}
${M} .empty > .btn{display:flex;width:fit-content;margin-left:auto;margin-right:auto}
/* the floating action button: a rounded square in the primary container, lifted */
${M} .fab{border-radius:16px;background:var(--md-primary-container) !important;color:var(--md-on-primary-container) !important;box-shadow:var(--md-elev3) !important;transition:border-radius .2s var(--md-ease),transform .18s}
${M} .fab.small{border-radius:12px}
${M} .fab:active{border-radius:28px}
${M} .fab svg{stroke:currentColor}
/* icon buttons: no container; a state layer while pressed */
${M} .iconbtn{background:transparent;box-shadow:none;color:var(--md-on-surface-variant)}
${M} .iconbtn:active{background:var(--md-state);color:var(--md-on-surface)}
${M} .iconbtn[aria-pressed="true"]{background:var(--md-secondary-container);color:var(--md-on-secondary-container)}
/* search: a full pill in a higher surface, no edge */
${M} :is(.search,.sbox,.askipsy){background:var(--md-container) !important;box-shadow:none !important;border-color:transparent !important;border-radius:999px}
${M} :is(.search,.sbox,.askipsy):focus-within{box-shadow:inset 0 0 0 2px var(--md-primary) !important}
/* chips: 8 round with a thin outline; picked, the secondary container and no outline */
${M} :is(.chip,.fchip,.opt,.pillbtn,.morebtn){border-radius:8px;background:transparent;color:var(--md-on-surface-variant);font-weight:500;box-shadow:inset 0 0 0 1px var(--md-outline-variant);border-color:transparent}
/* a button drawn as a pill (Tag, Back, Change, Use it) is an outlined button, fully round, not a chip */
${M} :is(.pillbtn,.morebtn){border-radius:999px}
/* a card or a group of rows in a sheet: the sheet's own card colour, not a grey wash */
${M} :is(.sheet,.st-sheet) :is(.card,.rgroup):not(.hero){background:var(--md-sheet-card)}
/* a link drawn as a button is a button: no underline */
${M} a:is(.btn,.ctabtn,.okbtn){text-decoration:none}
/* a choice that is a row of a list (a card of options, as News' sources), not a chip: a list item, parted by a divider */
${M} .card > .opt{border-radius:0 !important;box-shadow:none !important;background:transparent !important;color:var(--md-on-surface) !important;font-weight:400}
${M} .card > .opt + .opt{box-shadow:inset 0 1px 0 var(--md-outline-variant) !important}
${M} .card > .opt .label{color:inherit}
/* picked: the secondary container under it (the sliding thumb, or the button itself where nothing slides) */
${M} :is(.slthumb,.vt-thumb){background:var(--md-secondary-container) !important;box-shadow:none !important;border-radius:999px}
${PICKED}{background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important;box-shadow:none !important}
${M} :is(.seg,.slides,.tabs) :is(button,.tab)[aria-pressed="true"],${M} :is(.seg,.slides,.tabs) :is(button,.tab)[aria-selected="true"],${M} :is(.seg,.slides,.tabs) :is(button,.tab)[aria-checked="true"],${M} .seg[aria-selected="true"]{color:var(--md-on-secondary-container) !important}
${M} :is(.tabs,.seg,.slides) :is(.tab[aria-selected="true"],button[aria-pressed="true"],button[aria-selected="true"]) svg{color:var(--md-on-secondary-container) !important}
/* the selectors: a tonal track, fully round */
${M} :is(.seg,.segmented,.modes):not(button){background:var(--md-container);border-color:transparent;box-shadow:none;border-radius:24px}
${M} :is(.seg,.segmented,.modes) > button{border-radius:20px}
/* bars that float over the page (tab bars, a dock's tabs, a view picker): Expressive's floating toolbar, a pill in a
   higher surface, lifted */
${M} :is(.tabs,.tabbar,.dock > .tabs){background:var(--md-container) !important;box-shadow:var(--md-elev2) !important;-webkit-backdrop-filter:none;backdrop-filter:none;border-color:transparent}
${M} .tabs:has(> .seg){background:transparent !important;box-shadow:none !important}   /* a strip of tabs in the header (Meals), not a floating bar */
${M} .tabs :is(button,.tab){font-weight:500}
${M} .tabs :is(button,.tab):not([aria-selected="true"]):not([aria-pressed="true"]){color:var(--md-on-surface-variant) !important}
${M} .tagbtn{background:var(--md-container) !important;color:var(--md-on-surface) !important;box-shadow:var(--md-elev2) !important;font-weight:500}
${M} .tagbtn .tb-ic{background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} .tagbtn .tb-chev{color:var(--md-on-surface-variant) !important}
${M} :is(.vbar,.vtop)::before{background:var(--md-container) !important;box-shadow:var(--md-elev2) !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important}
${M} :is(.vbar,.vtop) > button{color:var(--md-on-surface) !important;text-transform:none;letter-spacing:.006em;font-weight:500}
${M} :is(.vbar .vb-ic,.vtop .vt-ic){background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} .vbar .vb-chev svg{color:var(--md-on-surface-variant) !important}
/* sheets: 28 round at the top, a short handle; menus 16 round, lifted; the toast is a snackbar on the inverse surface */
${M} .sheet:not(.page){border-radius:28px 28px 0 0;box-shadow:none;background:var(--md-sheet) !important}
${M} :is(.sheet.page,.sheet.np,#cook,#sky)::before,${M} :is(#sky,.ring)::after{display:none}   /* Vintage's sun, dot and pill, wherever a page draws them itself */
${M} .grab{width:32px;height:4px}
${M} :is(.dmenu,.menu,.popover,.viewmenu,.pmenu,.tagmenu){border-radius:16px;background:var(--md-low) !important;box-shadow:var(--md-elev2) !important;-webkit-backdrop-filter:none !important;backdrop-filter:none !important}
${M} :is(.dmenu,.menu,.popover,.viewmenu,.pmenu,.tagmenu) button{border-radius:12px}
${M} :is(.viewmenu,.pmenu) .ic{background:var(--md-secondary-container) !important;color:var(--md-on-secondary-container) !important}
${M} :is(.toast,#toast){background:var(--md-inverse-surface) !important;color:var(--md-inverse-on-surface) !important;border-radius:12px;box-shadow:var(--md-elev3) !important}
${M} :is(.toast,#toast) :is(button,a){color:var(--md-inverse-primary) !important}
/* fields: outlined, 4 round as Material's text fields; the outline thicker and primary while you type */
${M} :is(input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="hidden"]):not([type="file"]),textarea,select):not(.search *):not(.sbox *):not(.askipsy *):not(.st-field):not(.plain):not(.triphead input):not(.frow *):not(.paper *):not(.tagedit *):not(.quickadd *):not(.cf input):not(#c-body){border-radius:4px;box-shadow:inset 0 0 0 1px var(--md-outline);border-color:transparent;background:transparent}
${M} :is(input,textarea,select):not(.search *):not(.sbox *):not(.askipsy *):not(.plain):not(.triphead input):not(.frow *):not(.paper *):not(.tagedit *):not(.quickadd *):not(.cf input):not(#c-body):focus{box-shadow:inset 0 0 0 2px var(--md-primary);outline:none}
${M} :is(.search,.sbox,.askipsy) :is(input,textarea){box-shadow:none;background:transparent}
/* a field written into a row of a form is the row's value (a list item, as Android's settings): no box; the row underlines
   in the primary while you type */
${M} .frow:focus-within{box-shadow:inset 0 -2px 0 var(--md-primary)}
/* sliders: Material 3 Expressive's, a thin bar for a handle on a tonal track */
${M} input[type="range"]{accent-color:var(--md-primary)}
${M} input[type="range"]::-webkit-slider-thumb{width:4px !important;height:32px !important;border-radius:2px !important;background:var(--md-primary) !important;box-shadow:none !important;border:0 !important}
${M} input[type="range"]::-moz-range-thumb{width:4px;height:32px;border-radius:2px;background:var(--md-primary);box-shadow:none;border:0}
/* today, in a calendar or a list of days: its number on the primary */
${M} :is(.mday.today .n,.drow.today .dn b,.tghead .dh.today b,.ygrid .today){background:var(--md-primary) !important;color:var(--md-on-primary) !important;box-shadow:none !important}
@media (prefers-reduced-motion:reduce){${M} :is(.btn,.ctabtn,.okbtn,.fab){transition:none}}
` + (MATERIAL_APP[app] ? MATERIAL_APP[app](M, look) : '');
}
