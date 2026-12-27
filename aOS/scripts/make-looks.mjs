// Writes the Linen and Material looks of every page from its Vintage one, and their icons (aOS/scripts/looks.mjs
// says how a colour moves). Run it after changing a page's <style id="vintage"> block, an icon.svg or linen-icons.mjs:
//
//   node aOS/scripts/make-looks.mjs            the <style id="linen"> and <style id="material"> blocks, right after
//                                               each page's Vintage block; icon-linen.svg and icon-material.svg (and
//                                               their -dark) beside each icon.svg, with their 180 and 512 pngs (needs
//                                               Playwright with Chromium: npm i -g playwright)
//   node aOS/scripts/make-looks.mjs --check     only says what is out of date (check-apps.mjs runs it), exit 1 if any
//
// The blocks are generated: don't edit them by hand, change the Vintage block (or looks.mjs) and run this.
import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { lookBlock, signature, mapColor, LOOKS } from './looks.mjs';
import { LINES } from './linen-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NEW = ['linen', 'material'];
const GONE = ['neon', 'layers', 'grid', 'glass', 'pebble'];   // looks that were retired: their blocks and icons are taken out
const check = process.argv.includes('--check');
const pages = readdirSync(ROOT, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(path.join(ROOT, d.name, 'index.html')))
  .map(d => d.name).filter(d => /^<style id="vintage">/m.test(readFileSync(path.join(ROOT, d, 'index.html'), 'utf8')));
const stale = [];

// ---- the page blocks ----
const VSTART = /^<style id="vintage">\n/m;
for (const app of pages) {
  const file = path.join(ROOT, app, 'index.html');
  const html = readFileSync(file, 'utf8');
  const s = html.search(VSTART), e = html.indexOf('</style>', s) + '</style>'.length;
  const vintage = html.slice(s, e).replace(VSTART, '').replace(/<\/style>$/, '');
  let rest = html.slice(e);
  const OLD = new RegExp(`^\\n?<style id="(?:${[...NEW, ...GONE].join('|')})"[^>]*>[\\s\\S]*?</style>`);
  while (OLD.test(rest)) rest = rest.replace(OLD, '');   // the old ones, every copy, regenerated
  const blocks = NEW.map(look => `\n<style id="${look}" media="not all">\n/* ${LOOKS[look].name}: generated from the Vintage block above by aOS/scripts/make-looks.mjs - don't edit by hand */\n${lookBlock(look, vintage)}${signature(look, app)}</style>`).join('');
  const out = html.slice(0, e) + blocks + rest;
  if (out !== html) { stale.push(`${app}/index.html`); if (!check) writeFileSync(file, out); }
}

// ---- the shared Settings (the CSS in home/settings.js): its Vintage block, made again for Linen and Material ----
{
  const file = path.join(ROOT, 'home/settings.js');
  const css = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const v = /\/\* vintage: start \*\/\n([\s\S]*?)\/\* vintage: end \*\//.exec(css), G = /(\/\* generated: start \*\/\n)[\s\S]*?(\/\* generated: end \*\/)/;
  if (v && G.test(css)) {
    const gen = NEW.map(look => lookBlock(look, v[1]).replace(/data-look="vintage"/g, `data-look="${look}"`)).join('');
    const out = css.replace(G, (m, a, b) => a + gen + b);
    if (out !== css) { stale.push('home/settings.js'); if (!check) writeFileSync(file, out); }
  }
}

// ---- the icons ----
// Linen: a line drawing in ink on a white tile (linen-icons.mjs), light on a warm dark tile at night. Material: below.
// The drawing is about 60% of the tile, as a glyph is on an iPhone app's icon (it was a third).
// Masks (black and white) are left as they are.
const SIZE = /viewBox="0 0 (\d+) (\d+)"/;
const linenIcon = (app, dark) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <!-- Linen: generated from aOS/scripts/linen-icons.mjs by aOS/scripts/make-looks.mjs - don't edit by hand -->
  <rect width="512" height="512" fill="${dark ? '#262320' : '#FFFFFF'}"/>
  <g transform="translate(22 22) scale(19.5)" fill="none" stroke="${dark ? '#F1ECE3' : '#26231E'}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${LINES[app].replace('class="a"', `fill="${dark ? '#A9DDCB' : '#CBDCC6'}"`)}</g>
</svg>
`;
// Material's app tiles: Google's tonal colour families (container, then its ink), an app's family by its drawing's hue
const GOOGLE = { blue: ['#D3E3FD', '#0842A0'], green: ['#C4EED0', '#0F5223'], yellow: ['#FFE8A3', '#5C4300'], red: ['#FFDAD6', '#8C1D18'], purple: ['#E9DDFF', '#4F378A'] };
function googleFamily(hex) {
  const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const h = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return h < 45 || h >= 335 ? 'red' : h < 110 ? 'yellow' : h < 180 ? 'green' : h < 275 ? 'blue' : 'purple';
}
// Clock's drawing in Material: a filled face with four hour marks and the hands cut out of it
const CLOCK_FACE = `<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
      <circle cx="256" cy="256" r="156" fill="#fff"/>
      <g fill="#000"><circle cx="256" cy="134" r="11"/><circle cx="378" cy="256" r="11"/><circle cx="256" cy="378" r="11"/><circle cx="134" cy="256" r="11"/></g>
      <g stroke="#000" stroke-linecap="round" fill="none"><path d="M256 256v-82" stroke-width="22"/><path d="M256 256l58 34" stroke-width="22"/></g>
      <circle cx="256" cy="256" r="18" fill="#000"/>
    </mask>`;
function materialIcon(svg) {
  const masks = [];
  svg = svg.replace(/<mask[\s\S]*?<\/mask>/g, m => { masks.push(m); return `\u0000${masks.length - 1}\u0000`; });
  svg = svg.replace(/<!--[\s\S]*?-->/, `<!-- ${LOOKS.material.name}: generated from icon.svg by aOS/scripts/make-looks.mjs - don't edit by hand -->`);
  const full = (SIZE.exec(svg) || [, '512'])[1];
  const bgRe = new RegExp(`<rect width="${full}" height="${full}" fill="(#[0-9A-Fa-f]{3,6})"`);
  const bg = (bgRe.exec(svg) || [])[1];
  const MARK = /[ \t]*<circle cx="424" cy="88" r="44" fill="#[0-9A-Fa-f]{6}"\/>\n?/, PILL = /[ \t]*<rect[^>]*rx="\d+"[^>]*transform="rotate[^"]*"\/>\n?/;
  // the app's tile flat, with no Vintage mark, in Google's tonal colours; aOS's own in Google's colours, no pill
  const tile = bg && MARK.test(svg);
  svg = svg.replace(MARK, '').replace(PILL, '').replace(/\n[ \t]*(?=\n)/g, '');
  if (!tile) svg = svg.replace(/(fill|stroke|stop-color)="(#[0-9A-Fa-f]{3,8})"/g, (m, k, c) => `${k}="${mapColor('material', c, false)}"`);
  else {
    // the tile keeps its app's colour family, moved into Google's palette: the container for the ground, its ink for the drawing
    const ink = (svg.replace(bgRe, '').match(/#[0-9A-Fa-f]{6}\b/g) || []).find(c => !/^#(?:F{6}|0{6})$/i.test(c));
    const [ground, drawing] = GOOGLE[googleFamily(ink || bg)];
    svg = svg.replace(/(fill|stroke|stop-color)="(#[0-9A-Fa-f]{6})"/g, (m, k, c) => /^#(?:F{6}|0{6})$/i.test(c) ? m : `${k}="${c.toUpperCase() === bg.toUpperCase() ? ground : drawing}"`);
    // Clock: a plain clock face, not Vintage's starburst
    for (let i = 0; i < masks.length; i++) if (/M256 152V70/.test(masks[i])) masks[i] = CLOCK_FACE;
  }
  return svg.replace(/\u0000(\d+)\u0000/g, (_, i) => masks[+i]);
}

const icons = pages.filter(app => existsSync(path.join(ROOT, app, 'icon.svg')));
const pngs = [];
for (const app of icons) {
  const src = readFileSync(path.join(ROOT, app, 'icon.svg'), 'utf8');
  for (const look of NEW) {
    if (look === 'linen' && !LINES[app]) { stale.push(`${app}: no Linen drawing in aOS/scripts/linen-icons.mjs`); continue; }
    const out = look === 'linen' ? linenIcon(app) : materialIcon(src), dark = path.join(ROOT, app, `icon-${look}-dark.svg`);
    const outs = [[look, path.join(ROOT, app, `icon-${look}.svg`), out]];
    // dark mode's tile, shown by aOS at night: Linen's on its night card; Material's the same two colours the other way round
    if (look === 'linen') outs.push(['linen-dark', dark, linenIcon(app, true)]);
    const pair = look === 'material' && Object.values(GOOGLE).find(([g, d]) => out.includes(`"${g}"`) && out.includes(`"${d}"`));
    if (pair) outs.push(['material-dark', dark, out.split(`"${pair[0]}"`).join('"\u0001"').split(`"${pair[1]}"`).join(`"${pair[0]}"`).split('"\u0001"').join(`"${pair[1]}"`)]);
    for (const [lk, file, o] of outs) {
      const was = existsSync(file) ? readFileSync(file, 'utf8') : null;
      const noPng = !existsSync(path.join(ROOT, app, `icon-${lk}-512.png`)) || !existsSync(path.join(ROOT, app, `icon-${lk}-180.png`));
      if (was !== o || noPng) { stale.push(`${app}/icon-${lk}.svg`); if (!check) { writeFileSync(file, o); pngs.push([app, lk, o]); } }
    }
  }
}
for (const app of icons) for (const look of GONE) for (const f of [`icon-${look}.svg`, `icon-${look}-180.png`, `icon-${look}-512.png`]) {
  const file = path.join(ROOT, app, f);
  if (existsSync(file)) { stale.push(`${app}/${f} (gone)`); if (!check) unlinkSync(file); }
}
if (!check && pngs.length) {
  const { createRequire } = await import('module');
  const { execSync } = await import('child_process');
  const require = createRequire(execSync('npm root -g').toString().trim() + '/');
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  for (const [app, look, svg] of pngs) for (const px of [512, 180]) {
    const page = await browser.newPage({ viewport: { width: px, height: px } });
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>` + svg);
    await page.screenshot({ path: path.join(ROOT, app, `icon-${look}-${px}.png`) });
    await page.close();
  }
  await browser.close();
}

if (check) {
  if (stale.length) { console.log('Out of date (run node aOS/scripts/make-looks.mjs):\n  ' + stale.join('\n  ')); process.exit(1); }
  console.log('Looks up to date: ' + pages.length + ' pages, ' + icons.length + ' icons');
} else console.log(stale.length ? 'Wrote:\n  ' + stale.join('\n  ') : 'Nothing to do');
