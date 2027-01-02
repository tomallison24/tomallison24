// Sports' own script (the page's Content-Security-Policy allows only this site's own files, script-src 'self').
// Sport used to be a topic in News; it is an app of its own now: five pages in the floating menu (My teams, Scores,
// Fixtures by date, Tables and the sport headlines). Three designs, picked in Settings > Design (../home/design.js).
(() => {
  'use strict';

  // Sports' own files and route (functions/sports/api), named from the site root's side. The headlines and the
  // saved scores are published under /sports/data/ (.github/workflows/news.yml, sports/scripts/fetch-sports.mjs).
  const HOME = '../sports/';
  const DATA_URL = HOME + 'data/news.json';
  const CATALOG_URL = HOME + 'sport-catalog.json';
  const LEAGUES_URL = HOME + 'leagues.json';
  const SCORES_URL = HOME + 'data/scores.json';                  // copy saved on each refresh
  const API = HOME + 'api/';
  const ESPN = 'https://site.api.espn.com/apis/site/v2/sports';
  // ESPN answers on two hosts with the same data; the standings and the match details are asked of
  // site.web.api.espn.com first (the one checked against ESPN's live answers, with CORS open to any
  // page) and, if that fails, of site.api.espn.com. The standings live under apis/v2, not apis/site/v2.
  const ESPN_WEB = 'https://site.web.api.espn.com/apis';
  const ESPN_API = 'https://site.api.espn.com/apis';
  const espnGet = async paths => {
    let last;
    for (const base of [ESPN_WEB, ESPN_API]) {
      try { const r = await fetch(base + paths, { cache: 'no-store' }); if (r.ok) return await r.json(); last = new Error(`HTTP ${r.status}`); }
      catch (err) { last = err; }
    }
    throw last;
  };
  const STALE_MS = 10 * 60 * 1000;          // refetch on return after this long
  const SPORT = 'sport';                    // the one topic of Sports' headlines
  // The five pages, in the floating menu at the bottom (swipe sideways between them, in this order): your teams (tap
  // one for its own page), today's scores, every game coming up by date, a league's table, every headline. Below
  // them, Filter opens the sports and teams you follow. (The Overview, which had them all on one page, is gone: a
  // phone that kept it opens on Scores.)
  const VIEWS = [{ id: 'teams', label: 'My teams' }, { id: 'scores', label: 'Scores' }, { id: 'fixtures', label: 'Fixtures' }, { id: 'tables', label: 'Tables' }, { id: 'news', label: 'News' }];
  const TEAM_STORIES = 6;                   // headlines on a team's page; the News page has them all
  const ICON = {
    sliders: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.8 7.2h9.4M17.8 7.2h2.4M3.8 16.8h2.4M10.8 16.8h9.4"/><circle cx="15.5" cy="7.2" r="2.3"/><circle cx="8.5" cy="16.8" r="2.3"/></svg>',
    tick: '<svg class="i bold tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 12.6l4.4 4.4 9.2-9.6"/></svg>',
    plus: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.2v13.6M5.2 12h13.6"/></svg>',
    down: '<svg class="dn" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>',
    chev: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(180deg)"><path fill="currentColor" d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>',
  };
  const viewSvg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  const VIEW_ICONS = {
    teams: viewSvg('M12,15.39L8.24,17.66L9.23,13.38L5.91,10.5L10.29,10.13L12,6.09L13.71,10.13L18.09,10.5L14.77,13.38L15.76,17.66M22,9.24L14.81,8.63L12,2L9.19,8.63L2,9.24L7.45,13.97L5.82,21L12,17.27L18.18,21L16.54,13.97L22,9.24Z'),
    tables: viewSvg('M7,13V11H21V13H7M7,19V17H21V19H7M7,7V5H21V7H7M3,8V5H2V4H4V8H3M2,17V16H5V20H2V19H4V18.5H3V17.5H4V17H2M4.25,10A0.75,0.75 0 0,1 5,10.75C5,10.95 4.92,11.14 4.79,11.27L3.12,13H5V14H2V13.08L4,11H2V10H4.25Z'),
    scores: viewSvg('M16.93 17.12L16.13 15.76L17.59 11.39L19 10.92L20 11.67C20 11.7 20 11.75 20 11.81C20 11.88 20.03 11.94 20.03 12C20.03 13.97 19.37 15.71 18.06 17.21L16.93 17.12M9.75 15L8.38 10.97L12 8.43L15.62 10.97L14.25 15H9.75M12 20.03C11.12 20.03 10.29 19.89 9.5 19.61L8.81 18.1L9.47 17H14.58L15.19 18.1L14.5 19.61C13.71 19.89 12.88 20.03 12 20.03M5.94 17.21C5.41 16.59 4.95 15.76 4.56 14.75C4.17 13.73 3.97 12.81 3.97 12C3.97 11.94 4 11.88 4 11.81C4 11.75 4 11.7 4 11.67L5 10.92L6.41 11.39L7.87 15.76L7.07 17.12L5.94 17.21M11 5.29V6.69L7 9.46L5.66 9.04L5.24 7.68C5.68 7 6.33 6.32 7.19 5.66S8.87 4.57 9.65 4.35L11 5.29M14.35 4.35C15.13 4.57 15.95 5 16.81 5.66C17.67 6.32 18.32 7 18.76 7.68L18.34 9.04L17 9.47L13 6.7V5.29L14.35 4.35M4.93 4.93C3 6.89 2 9.25 2 12S3 17.11 4.93 19.07 9.25 22 12 22 17.11 21 19.07 19.07 22 14.75 22 12 21 6.89 19.07 4.93 14.75 2 12 2 6.89 3 4.93 4.93Z'),
    fixtures: viewSvg('M19 4H18V2H16V4H8V2H6V4H5C3.9 4 3 4.9 3 6V20C3 21.1 3.9 22 5 22H19C20.1 22 21 21.1 21 20V6C21 4.9 20.1 4 19 4M19 20H5V10H19V20M19 8H5V6H19V8M7 12H12V17H7V12Z'),
    news: viewSvg('M4 7V19H19V21H4C2 21 2 19 2 19V7H4M21 5V15H8V5H21M21.3 3H7.7C6.76 3 6 3.7 6 4.55V15.45C6 16.31 6.76 17 7.7 17H21.3C22.24 17 23 16.31 23 15.45V4.55C23 3.7 22.24 3 21.3 3M9 6H12V11H9V6M20 14H9V12H20V14M20 8H14V6H20V8M20 11H14V9H20V11Z'),
  };
  const SPARKLE = viewSvg('M9 4L11.5 9.5L17 12L11.5 14.5L9 20L6.5 14.5L1 12L6.5 9.5L9 4M9 8.83L8 11L5.83 12L8 13L9 15.17L10 13L12.17 12L10 11L9 8.83M19 9L17.74 6.26L15 5L17.74 3.75L19 1L20.25 3.75L23 5L20.25 6.26L19 9M19 23L17.74 20.26L15 19L17.74 17.75L19 15L20.25 17.75L23 19L20.25 20.26L19 23Z');

  const $ = id => document.getElementById(id);
  const feedEl = $('feed'), filterEl = $('filterbar');
  const viewBtn = $('viewBtn'), viewMenu = $('viewMenu');
  const sheetWrap = $('sheet'), sheetEl = sheetWrap.querySelector('.sheet'), sheetBody = $('sheet-body'), searchEl = $('sheet-search');
  const segEl = $('sheet-seg'), sheetReset = $('sheet-reset'), sheetShow = $('sheet-show');
  const toastEl = $('toast'), toastText = $('toast-text'), toastUndo = $('toast-undo');

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // Sport was a topic in News until aOS 2.4: what that kept on this phone (the teams you follow, the one-tap team, the
  // leagues you picked, the last table) comes over, each thing once: only while Sports has nothing of its own under
  // that name (so also when News' data reaches aOS after Sports was first opened: home/welcome.js, handoff). Nothing
  // of News' is deleted.
  {
    const MOVE = { 'news.sport.picks': 'sports.picks', 'news.sport.quick': 'sports.quick', 'news.sport.catalog': 'sports.catalog', 'news.scores.league': 'sports.scores.league',
      'news.scores.next': 'sports.scores.next', 'news.table.league': 'sports.table.league', 'news.table.cache': 'sports.table.cache', 'news.table.full': 'sports.table.full', 'news.leagues': 'sports.leagues' };
    try { for (const [from, to] of Object.entries(MOVE)) { const v = localStorage.getItem(from); if (v != null && localStorage.getItem(to) == null) localStorage.setItem(to, v); } } catch {}
  }
  let data = store.get('sports.data');
  let view = (v => v === 'overview' ? 'scores' : VIEWS.some(x => x.id === v) ? v : 'scores')(store.get('sports.view'));
  let loading = false;
  let lastFetch = 0;

  // Sport picks live on this device only. Ids come from sport-catalog.json
  // ("team:football:arsenal") or are typed keywords ("kw:Lewis Hamilton").
  let catalog = null, catalogFailed = false;
  let picks = Array.isArray(store.get('sports.picks')) ? store.get('sports.picks').filter(x => typeof x === 'string') : [];
  let pickList = [];               // what the Sport tab shows: a quick team, else the saved picks
  let savedPickList = [];          // the saved picks alone
  // One-tap team button (sport-catalog.json "quick"), on until tapped again.
  let quick = typeof store.get('sports.quick') === 'string' ? store.get('sports.quick') : null;
  // The sport picked in the bar at the top (sport-catalog.json "bar": Soccer, Rugby, the NFL...), on until tapped again or All.
  let sport = typeof store.get('sports.sport') === 'string' ? store.get('sports.sport') : null;
  // Scores: the league each pill shows (null: Premier League, or all leagues
  // while a team filter is on), and which pill menu is open.
  const LEAGUE_ALL = 'all', LEAGUE_HOME = 'eng.1';
  let pickedLeague = { scores: store.get('sports.scores.league') || null, next: store.get('sports.scores.next') || null };
  let openMenu = null;             // 'team' | 'scores' | 'next' | 'table'
  let nextMore = false;            // "Show more" under Coming up

  // ---- helpers ----
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => (typeof u === 'string' && /^https?:\/\//i.test(u)) ? u : null;
  const byTime = (a, b) => (b.published || '').localeCompare(a.published || '');

  // Journals date papers by day only ("2026-09-29", read as midnight UTC):
  // those show by that date (Today, Yesterday, 29 Sep), not a time of day.
  const dateOnly = iso => /T00:00:00(\.000)?Z$/.test(iso || '');
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  function ago(iso, now = Date.now()) {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return '';
    if (dateOnly(iso)) {
      const today = new Date(now), y = new Date(now);
      y.setDate(y.getDate() - 1);
      const day = iso.slice(0, 10);
      if (day === dayKey(today)) return 'Today';
      if (day === dayKey(y)) return 'Yesterday';
      return new Date(t).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    }
    const m = Math.max(0, Math.round((now - t) / 60000));
    if (m < 1) return 'Just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = new Date(t);
    const y = new Date(now); y.setDate(y.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }

  // BBC thumbnails are 240px wide; ask for a sharper one and fall back if refused.
  function sharper(url) {
    return url.replace(/(ichef\.bbci\.co\.uk\/(?:ace\/standard|news))\/240\//, '$1/800/');
  }

  function img(url, alt, big) {
    const src = safeUrl(url);
    if (!src) return '';
    const hi = big ? sharper(src) : src;
    const fallback = hi !== src ? ` data-fallback="${esc(src)}"` : '';
    return `<img src="${esc(hi)}"${fallback} alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }

  // Newest first, whatever order the data lists them in.
  function topicStories() { return (data && Array.isArray(data.stories)) ? data.stories.filter(s => s.topic === SPORT).sort(byTime) : []; }

  // ---- sport matching ----
  const slug = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const straight = s => String(s || '').replace(/[‘’]/g, "'");
  const reCache = new Map();

  // Whole-word match. Team and competition names are matched with their
  // capitals ("Heat", not "heat"); sports and typed keywords ignore case.
  function termRe(term, anyCase) {
    const key = (anyCase ? 'i:' : 's:') + term;
    let re = reCache.get(key);
    if (!re) {
      const src = straight(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try { re = new RegExp(`(?<![\\p{L}\\p{N}])${src}(?![\\p{L}\\p{N}])`, anyCase ? 'iu' : 'u'); }
      catch { re = new RegExp(`\\b${src}\\b`, anyCase ? 'i' : ''); }
      reCache.set(key, re);
    }
    return re;
  }

  function buildCatalog(raw) {
    const entries = new Map();
    const sportLabel = {};
    const sports = (raw.sports || []).map(s => {
      sportLabel[s.id] = s.label;
      const e = { id: `sport:${s.id}`, kind: 'sport', sport: s.id, label: s.label,
        paths: s.paths || [], tags: (s.tags || []).map(t => t.toLowerCase()), terms: s.terms || [] };
      entries.set(e.id, e);
      return e;
    });
    const make = (kind, sport, name, lastWord, group) => {
      const [label, ...also] = Array.isArray(name) ? name : [name];
      const terms = [label, ...also];
      if (lastWord) terms.push(label.split(' ').pop());
      const e = { id: `${kind}:${sport || 'any'}:${slug(label)}`, kind, sport: sport || null, group, label, terms: [...new Set(terms)] };
      entries.set(e.id, e);
      return e;
    };
    const competitions = (raw.competitions || []).map(g => ({
      title: g.sport ? sportLabel[g.sport] || g.sport : 'Multi-sport',
      items: (g.names || []).map(n => make('comp', g.sport, n, false, g.sport ? sportLabel[g.sport] || g.sport : 'Multi-sport')),
    }));
    const teams = (raw.teams || []).map(g => ({
      title: g.group, items: (g.names || []).map(n => make('team', g.sport, n, g.lastWord, g.group)),
    }));
    // A button can cover several entries (England: football and rugby); its
    // first id is the key the device remembers.
    const quickTeams = (raw.quick || []).map(q => {
      const ids = (q.ids || [q.id]).filter(id => entries.has(id));
      return ids.length ? { key: ids[0], label: q.label, ids, menOnly: !!q.menOnly } : null;
    }).filter(Boolean);
    // The bar's sports: a label and the sports it covers (Rugby: union and league); its first id is the key the device remembers.
    const bar = (raw.bar || []).map(b => {
      const ids = (b.ids || []).filter(id => entries.has(id));
      return ids.length ? { key: ids[0], label: b.label, ids, sports: ids.map(id => entries.get(id).sport) } : null;
    }).filter(Boolean);
    return { entries, sports, competitions, teams, sportLabel, quick: quickTeams, bar, womenTerms: raw.womenTerms || [] };
  }

  function pickEntry(id) {
    if (id.startsWith('kw:')) return { id, kind: 'kw', label: id.slice(3) };
    return catalog ? catalog.entries.get(id) || null : null;
  }
  function refreshPicks() {
    savedPickList = picks.map(pickEntry).filter(Boolean);
    const q = quickTeam(), b = barSport();
    pickList = q ? q.ids.map(pickEntry) : b ? b.ids.map(pickEntry) : savedPickList;   // a team's page, else the sport picked, else your own filters
  }
  const quickTeam = () => (quick && catalog && catalog.quick.find(q => q.key === quick)) || null;
  const quickOn = () => !!quickTeam();
  const barSport = () => (!quickTeam() && sport && catalog && catalog.bar.find(b => b.key === sport)) || null;
  const barOn = () => !!barSport();
  // What the page is narrowed to by one tap, a team or a sport, and the button that undoes it (for the "nothing here" notes).
  const focusLabel = () => quickOn() ? quickTeam().label : barOn() ? barSport().label : '';
  const focusBack = all => `<button data-quick-clear>${savedPickList.length ? 'Back to my filters' : all}</button>`;

  // Which sports a story is about: its web address (/football/, /f1/), the
  // publisher's tags, or the sport's own words. Worked out once per story.
  let facts = new WeakMap();
  function factsFor(s) {
    let f = facts.get(s);
    if (f) return f;
    let segs = [];
    try { segs = new URL(s.url).pathname.toLowerCase().split('/').filter(Boolean); } catch {}
    const tags = (s.tags || []).map(t => String(t).toLowerCase());
    const text = straight([s.title, s.summary, ...(s.tags || [])].join('\n'));
    const sports = new Set();
    for (const sp of catalog ? catalog.sports : []) {
      if (sp.paths.some(p => segs.includes(p)) || sp.tags.some(t => tags.includes(t)) ||
          sp.terms.some(t => termRe(t, true).test(text))) sports.add(sp.sport);
    }
    f = { text, sports };
    facts.set(s, f);
    return f;
  }

  // A team or competition only counts when its sport matches too, so
  // "Rangers" in football never picks up the Texas Rangers.
  function matches(p, s) {
    const f = factsFor(s);
    if (p.kind === 'sport') return f.sports.has(p.sport);
    if (p.kind === 'kw') return termRe(p.label, true).test(f.text);
    if (p.sport && !f.sports.has(p.sport)) return false;
    return p.terms.some(t => termRe(t, false).test(f.text));
  }
  const firstMatch = (s, list) => list.find(p => matches(p, s)) || null;

  // A men's-only team button drops stories that mention the women's game.
  const menOnly = () => { const q = quickTeam(); return !!(q && q.menOnly); };
  const aboutWomen = s => catalog.womenTerms.some(t => termRe(t, true).test(factsFor(s).text));
  function sportMatches() {
    const men = menOnly();
    return topicStories().filter(s => firstMatch(s, pickList) && !(men && aboutWomen(s)));
  }

  function storiesFor() { return (pickList.length ? sportMatches() : topicStories()).slice(0, 100); }

  function meta(s) {
    const parts = [];
    const pick = pickList.length ? firstMatch(s, pickList) : null;
    if (pick) parts.push(`<span class="pickname">${esc(pick.label)}</span>`);
    parts.push(`<span translate="no">${esc(s.source)}</span>`);
    const when = ago(s.published);
    if (when) parts.push(`<span>${esc(when)}</span>`);
    // The sparkle summarises the story (see "Summaries"); it sits inside the story's link, so a tap on it is caught before the link opens.
    const sum = safeUrl(s.url) ? `<span class="sum-btn" role="button" tabindex="0" data-sum="${esc(safeUrl(s.url))}" aria-label="Summarize: ${esc(s.title)}">${SPARKLE}</span>` : '';
    return `<div class="meta">${parts.join('<span class="sep">·</span>')}${sum}</div>`;
  }

  // ---- switches with a sliding glass thumb: the shared AllisonOS one (home/slide.js) ----
  // Called after each redraw; a label newly chosen gets .ink (see the CSS).
  const slide = (window.AllisonOS && window.AllisonOS.slide) || (() => {});
  const slideSeg = jump => slide(segEl, segEl.querySelector('[aria-selected="true"]'), 'sheet-seg', { jump });
  window.addEventListener('resize', () => { if (sheetOpen) slideSeg(true); });
  // The looks have type of different widths: the thumbs are measured again.
  window.addEventListener('aos:design', () => requestAnimationFrame(() => { if (sheetOpen) slideSeg(true); }));

  // ---- render ----
  // The view picker: the pill shows the view, the menu lists the three.
  function renderTabs() {
    const now = VIEWS.find(v => v.id === view);
    $('vbName').textContent = now.label;
    if ($('vbIcon').dataset.t !== now.id) { $('vbIcon').dataset.t = now.id; $('vbIcon').innerHTML = VIEW_ICONS[now.id]; }
    if (!viewBtn.querySelector('.vb-chev svg')) viewBtn.querySelector('.vb-chev').innerHTML = ICON.chev;
    if (!viewMenu.hidden) drawViewMenu();
  }
  function drawViewMenu() {
    const n = savedPickList.length;
    viewMenu.innerHTML = VIEWS.map(v =>
      `<button type="button" role="menuitemradio" data-view="${esc(v.id)}" aria-checked="${v.id === view}" aria-selected="${v.id === view}">
        <span class="ic">${VIEW_ICONS[v.id]}</span><span class="k">${esc(v.label)}</span><span class="tick">${ICON.tick}</span></button>`).join('')
      + `<hr><button type="button" role="menuitem" class="vm-tool" data-action="edit-picks" aria-label="Filter: choose sports and teams">
        <span class="ic">${ICON.sliders}</span><span class="k">Filter</span>${n ? `<span class="sub">${n}</span>` : ''}</button>`;
  }
  function closeViewMenu() { viewMenu.hidden = true; viewBtn.setAttribute('aria-expanded', 'false'); }

  // Your teams, on every view: what is picked there narrows the scores, the fixtures, the table and the headlines.
  function renderFilterbar() {
    filterEl.innerHTML = `<div class="fb-top">${teamChips()}</div>`;
    syncMenus();
  }

  // The bar across the top, on every page: All (or My filters), and the sports (sport-catalog.json, bar: Soccer, Rugby,
  // the NFL...). A sport picked narrows the scores, fixtures, table and headlines to it. Your own sports and teams are
  // Filter, in the floating menu; your favourite teams are the My teams page, and while one of them is open its name
  // leads the bar (tap it, or All, to go back).
  function teamChips() {
    const q = quickTeam(), b = barSport(), n = savedPickList.length, live = liveCount();
    const chip = (attrs, label, on) => `<button type="button" class="chip pill team${on ? ' on' : ''}" ${attrs} aria-pressed="${on}">${label}</button>`;
    return `<div class="teamchips" role="group" aria-label="Sports">
      ${q ? chip(`data-quick="${esc(q.key)}"`, `${esc(q.label)} <span class="tx" aria-hidden="true">✕</span>`, true) : ''}
      ${chip('data-quick-clear', `${!q && !b && live ? '<span class="live-dot" aria-hidden="true"></span>' : ''}${n ? `My filters <span class="n">${n}</span>` : 'All'}`, !q && !b)}
      ${catalog ? catalog.bar.map(t => chip(`data-sport="${esc(t.key)}"`, esc(t.label), !!b && sport === t.key)).join('') : ''}
    </div>`;
  }

  // Pill menus open under their pill and close on a pick, a tap outside or Escape.
  function syncMenus() {
    document.querySelectorAll('[data-menu-btn]').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.menuBtn === openMenu)));
    document.querySelectorAll('[data-menu]').forEach(m => { m.hidden = m.dataset.menu !== openMenu; });
  }
  function setMenu(name) {
    openMenu = name && openMenu !== name ? name : null;
    syncMenus();
    const open = document.querySelector('.pmenu:not([hidden])');
    if (open) { const on = open.querySelector('[aria-pressed="true"], [aria-selected="true"]'); if (on) on.scrollIntoView({ block: 'nearest' }); }
  }

  let pickInSight = true;   // the day picked slides into view: a new pick, or Fixtures just opened; not each time the scores come in
  function renderFeed() {
    const strip = feedEl.querySelector('.daystrip'), sl = strip ? strip.scrollLeft : 0;
    feedEl.innerHTML = view === 'teams' ? teamsPage() : view === 'fixtures' ? fixturesPage() : view === 'tables' ? tablesPage() : view === 'news' ? newsPage() : scoresPage();
    syncMenus();
    // the days stay where you slid them, the one picked in sight
    const days = feedEl.querySelector('.daystrip'), day = days && days.querySelector('.on');
    if (day) { const l = day.offsetLeft - 16, r = day.offsetLeft + day.offsetWidth + 16 - days.clientWidth; days.scrollLeft = pickInSight ? Math.min(l, Math.max(r, sl)) : sl; }
    pickInSight = !days;
  }

  // Lead: the newest story, shown large when it has a picture. Only the
  // newest, so the list stays strictly newest first.
  function storiesHtml(stories) {
    const lead = safeUrl(stories[0].image) ? stories[0] : null;
    const rest = lead ? stories.slice(1) : stories;
    let html = '';
    if (lead) {
      html += `<a class="lead" href="${esc(safeUrl(lead.url))}" target="_blank" rel="noopener">
        <div class="img">${img(lead.image, '', true)}</div>
        <div class="body">${meta(lead)}<h2 translate="no">${esc(lead.title)}</h2>${lead.summary ? `<p translate="no">${esc(lead.summary)}</p>` : ''}</div>
      </a>`;
    }
    if (rest.length) {
      html += `<div class="list">${rest.map(s => `
        <a class="row" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">
          <div class="text">${meta(s)}<h3 translate="no">${esc(s.title)}</h3></div>
          ${safeUrl(s.image) ? `<div class="thumb">${img(s.image, '', false)}</div>` : ''}
        </a>`).join('')}</div>`;
    }
    return html;
  }

  // ---- the pages ----
  // My teams: every team you follow, one line each (tap one for its page). A team's page: its games (on now, today,
  // coming up), its league's table around it, then its news.
  function teamsPage() {
    if (quickOn()) return `<div id="sp-scores">${renderScores({ next: true })}</div>`
      + `<div id="sp-table">${renderTable()}</div>`
      + `<div id="sp-news">${sportNews()}</div>`;
    const board = teamsBoard();
    if (board) {
      // and what's coming up for them all, soonest first
      const now = Date.now(), seen = new Set(), next = [];
      for (const t of catalog.quick) for (const x of teamGames(t)) {
        const k = x.l.id + ':' + x.g.id;
        if (x.g.state === 'pre' && Date.parse(x.g.start) > now && !seen.has(k) && (!barOn() || relevantLeagues().includes(x.l))) { seen.add(k); next.push(x); }
      }
      next.sort((a, b) => (a.g.start || '').localeCompare(b.g.start || ''));
      return board + (next.length ? `<section class="sect" id="sp-teamnext"><div class="sect-head"><h3>Coming up</h3></div><div class="card scores">${next.slice(0, 6).map(x => gameRow(x.g, x.l)).join('')}</div>${next.length > 6 ? `<button type="button" class="more tmore" data-league="${FIX_TEAMS}" data-for="fixtures" data-go="fixtures">All ${next.length} in Fixtures</button>` : ''}</section>` : '');
    }
    return board || (catalog ? notice('No teams here', barOn() ? `None of your teams plays ${esc(barSport().label)}.` : '', barOn() ? focusBack('Show all sports') : '') : skeleton());
  }
  // Scores: today's games, live first, behind a league pill. Tables: one league's standings.
  const scoresPage = () => `<div id="sp-scores">${renderScores({ next: false })}</div>`;
  const tablesPage = () => `<div id="sp-table">${renderTable()}</div>`;
  const noStories = () => focusLabel() ? `Nothing on ${esc(focusLabel())} right now.` : pickList.length ? 'Nothing on your filters right now.' : 'Nothing here right now.';
  const newsDown = () => `<section class="sect"><div class="sect-head"><h3>News</h3></div>${loading ? '' : '<p class="gnone">Couldn’t reach the news service. <button type="button" class="linkbtn" data-action="retry">Try again</button></p>'}</section>${loading ? skeleton() : ''}`;
  // A team's headlines: the newest few, with the rest a tap away on the News page.
  function sportNews() {
    if (!data) return newsDown();
    const stories = storiesFor(), top = stories.slice(0, TEAM_STORIES);
    // the stories sit after the section, not in it: a story's title is an h3 too, and .sect h3 is a section's small label
    return `<section class="sect"><div class="sect-head"><h3>News</h3></div>${stories.length ? '' : `<p class="gnone">${noStories()}</p>`}</section>${top.length ? storiesHtml(top) : ''}`
      + (stories.length > top.length ? `<button type="button" class="more tmore" data-go="news">All ${stories.length} stories</button>` : '') + status();
  }
  // The News view: every headline, the newest large when it has a picture.
  function newsPage() {
    if (!data) return newsDown();
    const stories = storiesFor();
    if (!stories.length) {
      if (focusLabel()) return notice(`Nothing on ${esc(focusLabel())} right now`, '', focusBack('Show all sport')) + status();
      if (pickList.length) return notice('Nothing on your filters right now', '', '<button data-action="reset-picks">Reset filters</button><button class="secondary" data-action="edit-picks">Edit filters</button>') + status();
      return notice('Nothing here right now', '', '<button data-action="retry">Try again</button>') + status();
    }
    return storiesHtml(stories) + status();
  }
  // ---- Fixtures: today's games and every one to come, by date ----
  // Today's games (ESPN's scoreboards: to come, on now with the score, and over with the result) and the saved fixtures, two weeks ahead (three for the one-tap
  // teams). Every league to start with, whatever you follow; the pill at the top narrows them to My teams, your own
  // filters or one league (kept on the phone, sports.fixtures.filter). A team or sport picked in the bar narrows them
  // too, as on every page. One day at a time, today to start with, each league under its name; the days across the top
  // move between them.
  const FIX_DAYS = 14;                // days to pick from, at least
  let fixDay = null, fixStart = false;   // the day shown (null: today), for as long as you're on the page
  const FIX_ALL = 'all', FIX_TEAMS = 'teams', FIX_MINE = 'mine';
  let fixFilter = typeof store.get('sports.fixtures.filter') === 'string' ? store.get('sports.fixtures.filter') : FIX_ALL;
  function dayLabel(key, now = new Date()) {
    const t = new Date(now), d = new Date(key + 'T12:00:00');
    if (key === dayKey(t)) return 'Today';
    t.setDate(t.getDate() + 1);
    if (key === dayKey(t)) return 'Tomorrow';
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  // A game for Fixtures: today's, started or not, or a later day's; one still going from last night is today's.
  const fixKey = (g, now) => { const t = dayKey(new Date(now)), k = dayKey(new Date(Date.parse(g.start))); return g.state === 'in' && k < t ? t : k; };
  const inFixtures = (g, now) => Date.parse(g.start) > 0 && fixKey(g, now) >= dayKey(new Date(now));
  // The games of today and after in some leagues that pass a test, once each: [{ g, l }].
  function upcoming(ls, ok = () => true, now = Date.now()) {
    const out = [];
    for (const l of ls) {
      const seen = new Set();
      for (const g of [...(scores[l.id] || []), ...(fixtures[l.id] || [])]) {
        if (!g.id || seen.has(g.id) || !inFixtures(g, now) || !ok(g, l)) continue;
        seen.add(g.id);
        out.push({ g, l });
      }
    }
    return out;
  }
  // What Fixtures shows: a team or sport picked in the bar, else the pill's pick. key: the pill's pick as it stands
  // (a pick that no longer applies, a league with no games or your filters once cleared, is All); games: [{ g, l }].
  function fixtureScope(now = Date.now()) {
    const focus = quickOn() || barOn();
    const base = focus ? relevantLeagues() : relevantLeagues([]);
    const lg = !quickOn() && ![FIX_ALL, FIX_TEAMS, FIX_MINE].includes(fixFilter) && base.find(l => l.id === fixFilter) || null;
    if (quickOn()) return { key: FIX_ALL, games: upcoming(base, gameMatches, now) };
    if (lg) return { key: lg.id, league: lg, games: upcoming([lg], focus ? gameMatches : undefined, now) };
    if (!focus && fixFilter === FIX_TEAMS && catalog) {
      const seen = new Set(), games = [];
      for (const t of catalog.quick) for (const x of teamGames(t)) {
        const k = x.l.id + ':' + x.g.id;
        if (!inFixtures(x.g, now) || seen.has(k)) continue;
        seen.add(k); games.push(x);
      }
      return { key: FIX_TEAMS, games };
    }
    if (!focus && fixFilter === FIX_MINE && savedPickList.length) {
      return { key: FIX_MINE, games: upcoming(relevantLeagues(savedPickList), (g, l) => gameMatches(g, l, savedPickList), now) };
    }
    return { key: FIX_ALL, games: upcoming(base, focus ? gameMatches : undefined, now) };
  }
  function fixtureDays(now = Date.now(), scope = fixtureScope(now)) {
    const days = new Map(), order = new Map((leagues || []).map((l, i) => [l.id, i]));
    for (const { g, l } of scope.games) {
      const key = fixKey(g, now);
      if (!days.has(key)) days.set(key, new Map());
      const byLeague = days.get(key);
      if (!byLeague.has(l.id)) byLeague.set(l.id, { l, i: order.get(l.id) ?? 999, games: [] });
      byLeague.get(l.id).games.push(g);
    }
    // pinned leagues first within a day, then as leagues.json lists them; a league's games by kick-off
    return [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, m]) => ({ key,
      leagues: [...m.values()].sort((a, b) => (!!b.l.pin - !!a.l.pin) || (a.i - b.i)).map(x => ({ ...x, games: x.games.sort((a, b) => (a.start || '').localeCompare(b.start || '')) })) }));
  }
  // The pill at the top of Fixtures: All games (or All rugby, with a sport picked in the bar), My teams, My filters (when
  // you have some), then each league with games, the pinned ones first, with how many. None on a team's page.
  function fixtureHead(scope, now) {
    if (quickOn()) return '';
    const focus = barOn(), sp = barSport();
    const per = new Map();
    for (const { l } of upcoming(focus ? relevantLeagues() : relevantLeagues([]), focus ? gameMatches : undefined, now)) per.set(l.id, (per.get(l.id) || 0) + 1);
    const ls = (leagues || []).filter(l => per.has(l.id));
    const allLabel = focus ? `All ${sp.label}` : 'All games';
    const label = scope.league ? scope.league.label : scope.key === FIX_TEAMS ? 'My teams' : scope.key === FIX_MINE ? 'My filters' : allLabel;
    const row = (id, text, n) => `<button type="button" role="menuitemradio" data-league="${esc(id)}" data-for="fixtures" aria-checked="${id === scope.key}" aria-selected="${id === scope.key}">
        <span class="k">${esc(text)}</span>${n != null ? `<span class="sub">${n}</span>` : ''}${ICON.tick}</button>`;
    const pinned = ls.filter(l => l.pin), others = ls.filter(l => !l.pin), line = l => row(l.id, l.label, per.get(l.id));
    const mine = [row(FIX_ALL, allLabel, [...per.values()].reduce((a, b) => a + b, 0)),
      ...(!focus && catalog && catalog.quick.length ? [row(FIX_TEAMS, 'My teams')] : []),
      ...(!focus && savedPickList.length ? [row(FIX_MINE, `My filters (${savedPickList.length})`)] : [])].join('');
    return `<section class="sect fixhead"><div class="sect-head"><h3>Showing</h3><div class="pillwrap">
        <button type="button" class="chip pill" data-menu-btn="fixtures" aria-haspopup="menu" aria-expanded="false" aria-label="Fixtures: ${esc(label)}"><span class="lbl">${esc(label)}</span>${ICON.down}</button>
        <div class="pmenu" role="menu" data-menu="fixtures" aria-label="Show fixtures for" hidden>${mine}${ls.length ? '<hr>' : ''}${pinned.map(line).join('')}${pinned.length && others.length ? '<hr>' : ''}${others.map(line).join('')}</div>
      </div></div></section>`;
  }
  function fixturesPage() {
    if (!leagues || (scoresLoading && !snap && !allGames().length)) return skeleton();
    const now = Date.now(), scope = fixtureScope(now), days = fixtureDays(now, scope);
    const fixWhen = snap ? ago(snap.generatedAt) : '';
    const foot = `<p class="status">Fixtures from ESPN${fixWhen ? ` · checked ${esc(fixWhen.toLowerCase())}` : ''} · two weeks ahead</p>`;
    const head = fixtureHead(scope, now);
    if (!days.length) {
      if (!scoresAt && !snap) return notice('Fixtures unavailable', 'Couldn’t reach ESPN or the saved copy. Check your connection and try again.', '<button data-action="retry-scores">Try again</button>');
      if (focusLabel()) return head + notice(`No fixtures for ${esc(focusLabel())}`, barOn() && !relevantLeagues().length ? 'Sports has its headlines, but no league of it to follow.' : 'Nothing in the next two weeks.', focusBack('Show all leagues')) + foot;
      if (scope.key !== FIX_ALL) return head + notice(`No fixtures for ${scope.key === FIX_TEAMS ? 'your teams' : 'your filters'}`, 'Nothing in the next two weeks.', `<button data-league="${FIX_ALL}" data-for="fixtures">Show all games</button>`) + foot;
      return head + notice('No fixtures right now', '', '') + foot;
    }
    // one day: today, until you tap another (fixStart: the first with a game, from My teams' "All N in Fixtures")
    const today = dayKey(new Date(now));
    if (fixStart) { fixDay = days[0].key; fixStart = false; }
    if (!fixDay || fixDay < today) fixDay = today;
    const count = d => d ? d.leagues.reduce((k, x) => k + x.games.length, 0) : 0;
    const d = days.find(x => x.key === fixDay), next = days.find(x => x.key > fixDay) || days[0];
    const body = d ? d.leagues.map(x => `<h4 class="lg-name">${esc(x.l.label)}</h4><div class="card scores">${x.games.map(g => gameRow(g, x.l, true)).join('')}</div>`).join('')
      : `<p class="gnone">${fixDay === today ? 'No games today.' : 'No games this day.'} <button type="button" class="linkbtn" data-fixday="${next.key}">Go to ${esc(dayLabel(next.key).replace(/^To/, 'to'))}</button></p>`;
    return head + fixtureStrip(days, count, now) + `<section class="sect fixday"><div class="sect-head"><h3>${esc(dayLabel(fixDay))}</h3><span class="fb-summary one">${count(d) || ''}</span></div>${body}</section>` + foot;
  }
  // The days, today first, two weeks (further when a game is): tap one to see it. A day with no games is dimmed.
  function fixtureStrip(days, count, now) {
    const at = new Map(days.map(d => [d.key, count(d)])), last = days[days.length - 1].key, t = new Date(now), out = [];
    t.setHours(12, 0, 0, 0);
    for (let i = 0; i < FIX_DAYS || dayKey(t) <= last; i++, t.setDate(t.getDate() + 1)) {
      const key = dayKey(t), n = at.get(key) || 0, on = key === fixDay;
      out.push(`<button type="button" class="chip pill fday${on ? ' on' : ''}${n ? '' : ' none'}" data-fixday="${key}" aria-pressed="${on}" aria-label="${esc(dayLabel(key))}, ${n || 'no'} ${n === 1 ? 'game' : 'games'}">${i ? t.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + t.getDate() : 'Today'}</button>`);
    }
    return `<div class="daystrip" role="group" aria-label="Day">${out.join('')}</div>`;
  }
  function setFixDay(key) {
    fixDay = key; pickInSight = true;
    renderFeed();
    const b = feedEl.querySelector('.fday.on');
    if (b) b.focus({ preventScroll: true });
  }
  // A one-tap team's games, whatever is picked now: the catalogue's own names for it, in its own sport, men's only where it says so.
  function teamGames(t) {
    const entries = t.ids.map(pickEntry).filter(Boolean), now = Date.now(), out = [];
    for (const l of leagues || []) {
      if (t.menOnly && l.women) continue;
      const mine = g => { const names = [g.home.name, g.home.short, g.away.name, g.away.short];
        if (t.menOnly && names.some(n => /\bwomen\b/i.test(n || ''))) return false;
        return entries.some(e => (!e.sport || e.sport === l.sport) && (e.terms || []).some(term => names.some(n => sameTeam(term, n)))); };
      const today = scores[l.id] || [], ids = new Set(today.map(g => g.id));
      for (const g of today) if (mine(g)) out.push({ g, l });
      for (const g of fixtures[l.id] || []) if (!ids.has(g.id) && Date.parse(g.start) > now && mine(g)) out.push({ g, l });
    }
    return out;
  }
  // Every team you follow, one line each: the game on now, else today's result, else the next game. Tap for the team's page.
  function teamsBoard() {
    if (!catalog || quickOn()) return '';
    // with a sport picked, the teams of that sport
    const b = barSport(), mine = catalog.quick.filter(t => !b || t.ids.some(id => b.sports.includes((pickEntry(id) || {}).sport)));
    if (!mine.length) return '';
    const line = t => {
      const games = teamGames(t);
      const live = games.find(x => x.g.state === 'in'), done = games.find(x => x.g.state === 'post'),
        next = games.filter(x => x.g.state === 'pre').sort((a, b) => (a.g.start || '').localeCompare(b.g.start || ''))[0];
      const x = live || done || next;
      const vs = x && `${esc(x.g.home.short || x.g.home.name)} ${x.g.state === 'pre' ? 'v' : `${esc(x.g.home.score ?? '')}–${esc(x.g.away.score ?? '')}`} ${esc(x.g.away.short || x.g.away.name)}`;
      const tag = live ? `<span class="tb-tag live"><span class="live-dot" aria-hidden="true"></span>${esc(live.g.detail || 'Live')}</span>` : done ? `<span class="tb-tag">${esc(done.g.detail || 'FT')}</span>`
        : next ? `<span class="tb-tag">${kickoff(next.g.start).replace('<br>', ' ')}</span>` : '';
      const sub = x ? `${vs} · ${esc(x.l.label)}${(live || done) && next ? ` · next ${kickoff(next.g.start).replace('<br>', ' ')}` : ''}` : (leagues && scoresAt ? 'No games in the next two weeks' : '');
      return `<button type="button" class="tb-row${live ? ' live' : ''}" data-quick="${esc(t.key)}" aria-label="${esc(t.label)}: open its page"><span class="tb-main"><b>${esc(t.label)}</b><small>${sub}</small></span>${tag}<span class="tb-go" aria-hidden="true">›</span></button>`;
    };
    return `<section class="sect" id="sp-teams"><div class="sect-head"><h3>My teams</h3></div><div class="card tboard">${mine.map(line).join('')}</div></section>`;
  }

  function status() {
    if (!data) return '';
    const sources = [...new Set((data.feeds || []).filter(f => f.ok).map(f => String(f.source || '').replace(/ (News|Sport)$/, '')).filter(Boolean))];
    const down = (data.feeds || []).filter(f => !f.ok).length;
    const when = ago(data.generatedAt);
    const updated = !when ? '' : /^\d/.test(when) && !when.endsWith('ago') ? `Updated ${when}` : `Updated ${when.toLowerCase()}`;
    return `<p class="status">${[updated, sources.join(', ')].filter(Boolean).map(esc).join(' · ')}${down ? `<br>${down} feed${down > 1 ? 's' : ''} unavailable on the last update` : ''}</p>`;
  }

  function notice(title, body, actions) {
    return `<div class="notice"><h2>${esc(title)}</h2>${body ? `<p>${body}</p>` : ''}${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
  }

  function skeleton() {
    const row = `<div class="row"><div class="text"><div class="sk" style="width:40%;height:10px"></div><div class="sk" style="width:95%;height:14px;margin-top:10px"></div><div class="sk" style="width:70%;height:14px;margin-top:6px"></div></div><div class="thumb sk"></div></div>`;
    return `<div class="lead"><div class="img sk" style="border-radius:0"></div><div class="body"><div class="sk" style="width:35%;height:10px"></div><div class="sk" style="width:90%;height:20px;margin-top:12px"></div><div class="sk" style="width:60%;height:20px;margin-top:6px"></div></div></div>
      <div class="list">${row.repeat(5)}</div>`;
  }

  function render() { renderTabs(); renderFilterbar(); renderFeed(); }

  // ---- Settings, as in every app (../home/settings.js): Design, and Ipsy (Use Claude in Sports), at once and just on this phone ----
  // ../home/design.js draws the Design rows (the same in every app) and keeps the choice; nothing to save; settings.js turns Claude.
  const setWrap = $('set-sheet'), setSheetEl = setWrap.querySelector('.sheet'), setBody = $('set-body'), setBtn = $('setBtn');
  let setOpen = false, setReturn = null;
  if (window.aosDesign) {
    const S = AllisonOS.settings;
    setBody.innerHTML = S.section('Design', S.raw(aosDesign.picker(), { id: 'set-design' })) + S.section('AI helper', S.claude('sports'));
    aosDesign.bind(setBody);
  } else setBtn.hidden = true;

  function openSetSheet() {
    if (setOpen) return;
    setOpen = true;
    setReturn = document.activeElement;
    closeViewMenu();
    setWrap.hidden = false;
    document.documentElement.classList.add('locked');
    requestAnimationFrame(() => requestAnimationFrame(() => setWrap.classList.add('open')));
    setSheetEl.focus({ preventScroll: true });
  }

  function closeSetSheet() {
    if (!setOpen) return;
    setOpen = false;
    setWrap.classList.remove('open');
    document.documentElement.classList.remove('locked');
    const hide = () => { if (!setOpen) setWrap.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide(); else setTimeout(hide, 330);
    if (setReturn && setReturn.isConnected) setReturn.focus({ preventScroll: true });
  }

  // ---- summaries: Claude's two-sentence summary, key takeaways and questions about one story ----
  // The server (functions/sports/api) reads the story's page and asks Claude; the app only
  // sends the story's address, which must be one of the published headlines.
  const aiWrap = $('ai-sheet'), aiSheetEl = aiWrap.querySelector('.sheet'), aiBody = $('ai-body');
  const aiAsk = $('ai-ask'), aiInput = $('ai-input'), aiSend = $('ai-send');
  let aiOpen = false, aiRun = 0, ai = null;     // ai: { url, title, source, phase: 'loading' | 'done' | 'error', sum, error, qa: [{ q, a, wait, error }] }
  const AI_SAY = {
    'no-ai': 'Summaries need the owner to add Anthropic’s key first (see Sports’ README).',
    'ai-off': 'Claude is turned off for Sports on this phone (Settings, AI helper), so there are no summaries.',
    'accounts-off': 'Family accounts aren’t switched on yet, so summaries aren’t available.',
    'setup': 'Family accounts aren’t switched on yet, so summaries aren’t available.',
    'signin': 'Sign in with your family account to summarize stories.',
    'off': 'Summaries aren’t set up on this site yet.',
    'offline': 'You’re offline. Summaries need a connection.',
    'unknown-story': 'That story has dropped off the headlines. Refresh and try another.',
    'limit': 'That’s a lot of summaries for one day. Try again tomorrow.',
    'ai-key': 'Anthropic didn’t accept the key. The owner can check it.',
    'ai-busy': 'Claude is busy. Try again in a minute.',
    'ai-unreachable': 'Couldn’t reach Claude. Try again in a minute.',
    'ai-refused': 'Claude wouldn’t read this one.',
    'ai-format': 'That didn’t come back right. Try again.',
  };
  let aiUntil = '';                        // when the month's AI budget is back (an ai-budget answer)
  const aiSay = code => code === 'ai-budget' ? AllisonOS.budgetSay(aiUntil) : AI_SAY[code] || 'Something went wrong. Try again in a minute.';
  const accountApi = () => window.AllisonOS && window.AllisonOS.account;
  async function aiCall(route, body) {
    const opts = { method: 'POST', cache: 'no-store', headers: { 'X-Sports': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    let r;
    try { r = accountApi() ? await accountApi().fetch(API + route, opts) : await fetch(API + route, opts); }
    catch { throw Object.assign(new Error('offline'), { code: 'offline' }); }
    let j = {}; try { j = await r.json(); } catch {}
    if (j.error === 'ai-budget') aiUntil = j.until;
    if (!r.ok) throw Object.assign(new Error(j.error || 'http-' + r.status), { code: j.error || (r.status === 404 ? 'off' : 'server') });
    return j;
  }
  const QUESTIONS = ['Why does this matter?', 'What happens next?', 'Who is affected?'];

  function renderAi(scrollToEnd) {
    if (!ai) return;
    let h = `<div class="ai-story" translate="no"><h3>${esc(ai.title)}</h3><p class="src">${esc(ai.source)}</p></div>`;
    if (ai.phase === 'loading') {
      h += `<div class="ai-card" aria-busy="true"><div class="sk" style="width:94%;height:14px"></div><div class="sk" style="width:80%;height:14px;margin-top:8px"></div>
        <div class="sk" style="width:55%;height:14px;margin-top:8px"></div></div>
        <div class="ai-card"><div class="sk" style="width:90%;height:12px"></div><div class="sk" style="width:84%;height:12px;margin-top:10px"></div><div class="sk" style="width:70%;height:12px;margin-top:10px"></div></div>`;
    } else if (ai.phase === 'error') {
      h += `<div class="ai-card ai-err"><p>${esc(aiSay(ai.error))}</p><div class="actions">${ai.error === 'signin' ? '<button class="text-btn" data-action="ai-signin">Sign in with Face ID</button>' : '<button class="text-btn" data-action="ai-retry">Try again</button>'}</div></div>`;
    } else {
      const x = ai.sum;
      h += `<div class="ai-card"><h4>Summary</h4><p translate="no">${esc(x.summary)}</p></div>
        <div class="ai-card"><h4>Key takeaways</h4><ul translate="no">${x.takeaways.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
      if (x.basis === 'snippet') h += '<p class="ai-note">From the headline and description only.</p>';
      else if (x.truncated) h += '<p class="ai-note">From the first part of a long article.</p>';
      if (safeUrl(ai.url)) h += `<a class="ai-open" href="${esc(safeUrl(ai.url))}" target="_blank" rel="noopener">Read the full article</a>`;
      if (!ai.qa.length) h += `<div class="ai-chips">${QUESTIONS.map(q => `<button class="chip" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
      h += ai.qa.map(t => `<div class="ai-q">${esc(t.q)}</div><div class="ai-a${t.wait ? ' wait' : ''}${t.error ? ' err' : ''}"${t.wait || t.error ? '' : ' translate="no"'}>${t.wait ? 'Thinking…' : esc(t.error ? aiSay(t.error) : t.a)}</div>`).join('');
    }
    aiBody.innerHTML = h;
    aiAsk.hidden = ai.phase !== 'done';
    aiSend.disabled = !aiInput.value.trim() || ai.qa.some(t => t.wait);
    if (scrollToEnd) aiBody.scrollTop = aiBody.scrollHeight;
  }

  async function loadSummary() {
    const run = ++aiRun;
    ai.phase = 'loading'; ai.error = null; renderAi();
    try {
      const j = await aiCall('summarize', { url: ai.url });
      if (run !== aiRun || !aiOpen) return;
      ai.sum = { summary: j.summary, takeaways: j.takeaways, basis: j.basis, truncated: j.truncated };
      if (j.title) ai.title = j.title;
      ai.phase = 'done';
    } catch (e) {
      if (run !== aiRun || !aiOpen) return;
      ai.phase = 'error'; ai.error = e.code || 'server';
    }
    renderAi();
  }

  function openAi(url) {
    const s = (data && data.stories || []).find(x => x.url === url);
    ai = { url, title: s ? s.title : '', source: s ? s.source : '', phase: 'loading', sum: null, error: null, qa: [] };
    aiInput.value = '';
    if (!aiOpen) {
      aiOpen = true;
      aiWrap.hidden = false;
      document.documentElement.classList.add('locked');
      requestAnimationFrame(() => requestAnimationFrame(() => aiWrap.classList.add('open')));
      aiSheetEl.focus({ preventScroll: true });
    }
    loadSummary();
  }

  function closeAi() {
    if (!aiOpen) return;
    aiOpen = false; aiRun++;
    aiWrap.classList.remove('open');
    document.documentElement.classList.remove('locked');
    const hide = () => { if (!aiOpen) aiWrap.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide(); else setTimeout(hide, 330);
  }

  async function askAi(question) {
    const q = String(question || '').trim();
    if (!ai || ai.phase !== 'done' || !q || ai.qa.some(t => t.wait)) return;
    const history = ai.qa.filter(t => t.a && !t.error).map(t => ({ q: t.q, a: t.a }));
    const turn = { q, a: '', wait: true, error: null };
    ai.qa.push(turn);
    aiInput.value = '';
    const mine = ai, run = aiRun;
    renderAi(true);
    try {
      const j = await aiCall('ask', { url: mine.url, question: q, history });
      turn.a = j.answer;
    } catch (e) { turn.error = e.code || 'server'; }
    turn.wait = false;
    if (ai === mine && run === aiRun && aiOpen) renderAi(true);
  }

  feedEl.addEventListener('click', e => {
    const b = e.target.closest('[data-sum]');
    if (!b) return;
    e.preventDefault();                 // it sits inside the story's link
    openAi(b.dataset.sum);
  });
  feedEl.addEventListener('keydown', e => {
    const b = e.target.closest && e.target.closest('[data-sum]');
    if (!b || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    openAi(b.dataset.sum);
  });
  aiWrap.addEventListener('click', e => {
    if (e.target.closest('[data-action="close-ai"]')) return closeAi();
    if (e.target.closest('[data-action="ai-retry"]')) return loadSummary();
    if (e.target.closest('[data-action="ai-signin"]')) {
      const a = accountApi();
      return a && a.signIn ? a.signIn().then(loadSummary, () => {}) : loadSummary();
    }
    const c = e.target.closest('[data-ask]');
    if (c) return askAi(c.dataset.ask);
  });
  aiInput.addEventListener('input', () => { aiSend.disabled = !aiInput.value.trim() || !!(ai && ai.qa.some(t => t.wait)); });
  aiInput.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); askAi(aiInput.value); } });
  aiSend.addEventListener('click', () => askAi(aiInput.value));

  // ---- filter sheet ----
  const SEGMENTS = [['sports', 'Sports'], ['competitions', 'Competitions'], ['teams', 'Teams']];
  const KIND_OF_SEG = { sports: ['sport'], competitions: ['comp'], teams: ['team', 'kw'] };
  let sheetOpen = false, sheetSeg = 'sports', picksChanged = false, returnFocus = null;

  const keywordPicks = () => pickList.filter(p => p.kind === 'kw');

  function optRow(e, sub) {
    return `<button class="opt" data-pick="${esc(e.id)}" aria-pressed="${picks.includes(e.id)}">
      <span class="label">${esc(e.label)}${sub ? `<span class="sub"> · ${esc(sub)}</span>` : ''}</span>${ICON.tick}</button>`;
  }
  function section(title, rows) {
    return rows.length ? `<div class="sect">${title ? `<h3>${esc(title)}</h3>` : ''}<div class="card">${rows.join('')}</div></div>` : '';
  }

  function renderSheet(resetScroll) {
    const q = searchEl.value.trim();
    segEl.hidden = !!q;
    segEl.innerHTML = SEGMENTS.map(([id, label]) => {
      const n = pickList.filter(p => KIND_OF_SEG[id].includes(p.kind)).length;
      return `<button class="seg" role="tab" data-seg="${id}" aria-selected="${sheetSeg === id}">${label}${n ? `<span class="n">${n}</span>` : ''}</button>`;
    }).join('');

    let html = '';
    if (q) {
      const ql = q.toLowerCase();
      const hit = e => e.label.toLowerCase().includes(ql) || (e.terms || []).some(t => t.toLowerCase().includes(ql));
      const all = catalog ? [...catalog.entries.values()] : [];
      const sports = all.filter(e => e.kind === 'sport' && hit(e));
      const comps = all.filter(e => e.kind === 'comp' && hit(e)).slice(0, 30);
      const teams = all.filter(e => e.kind === 'team' && hit(e)).slice(0, 30);
      const kws = keywordPicks().filter(hit);
      const exact = [...sports, ...comps, ...teams, ...kws].some(e => e.label.toLowerCase() === ql);
      const typed = q.slice(0, 40);
      if (!exact) html += section('', [`<button class="opt add" data-add="${esc(typed)}">${ICON.plus}<span class="label">Follow “${esc(typed)}”</span></button>`]);
      html += section('Sports', sports.map(e => optRow(e)))
        + section('Competitions', comps.map(e => optRow(e, e.group)))
        + section('Teams', teams.map(e => optRow(e, e.group)))
        + section('Players & keywords', kws.map(e => optRow(e)));
      if (!sports.length && !comps.length && !teams.length && !kws.length) {
        html += '<p class="sheet-note">Not in the list.</p>';
      }
    } else if (!catalog) {
      html = `<p class="sheet-note">${catalogFailed ? 'Couldn’t load the list of sports and teams.' : 'Loading…'}</p>`;
    } else if (sheetSeg === 'sports') {
      html = section('', catalog.sports.map(e => optRow(e)));
    } else if (sheetSeg === 'competitions') {
      // Sports with only a competition or two share one "More" list.
      const big = catalog.competitions.filter(g => g.items.length >= 3);
      const small = catalog.competitions.filter(g => g.items.length < 3);
      html = big.map(g => section(g.title, g.items.map(e => optRow(e)))).join('')
        + section('More', small.flatMap(g => g.items.map(e => optRow(e, g.title))));
    } else {
      html = section('Players & keywords', keywordPicks().map(e => optRow(e)))
        + catalog.teams.map(g => section(g.title, g.items.map(e => optRow(e)))).join('');
    }
    const scroll = sheetBody.scrollTop;
    sheetBody.innerHTML = html;
    sheetBody.scrollTop = resetScroll ? 0 : scroll;

    sheetReset.disabled = !picks.length;
    const n = pickList.length ? sportMatches().length : 0;
    sheetShow.textContent = !pickList.length ? 'Show all sport' : n ? `Show ${n} ${n === 1 ? 'story' : 'stories'}` : 'Done';
    slideSeg();
  }

  function openSheet() {
    if (sheetOpen) return;
    if (quick || sport) clearFocus();      // the sheet edits the saved picks
    sheetOpen = true;
    picksChanged = false;
    returnFocus = document.activeElement;
    searchEl.value = '';
    if (!catalog && !catalogFailed) loadCatalog();
    renderSheet(true);
    sheetWrap.hidden = false;
    slideSeg(true);                 // hidden until now, so nothing to measure before
    document.documentElement.classList.add('locked');
    requestAnimationFrame(() => requestAnimationFrame(() => sheetWrap.classList.add('open')));
    sheetEl.focus({ preventScroll: true });
  }

  function closeSheet() {
    if (!sheetOpen) return;
    sheetOpen = false;
    sheetWrap.classList.remove('open');
    document.documentElement.classList.remove('locked');
    const hide = () => { if (!sheetOpen) sheetWrap.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide(); else setTimeout(hide, 330);
    renderFilterbar();
    renderFeed();
    if (picksChanged) keepBarInPlace();
    const back = returnFocus && returnFocus.isConnected ? returnFocus : filterEl.querySelector('[data-action="edit-picks"]');
    if (back) back.focus({ preventScroll: true });
  }

  // A sport from the bar: on, or off again when tapped twice (or with null: All). It leaves a team's page.
  function setSport(id) {
    sport = id && (sport !== id || quickOn()) ? id : null;
    store.set('sports.sport', sport);
    if (quick) { quick = null; store.set('sports.quick', null); }
    refreshPicks();
    shareCalSoon();
    renderFilterbar();
    renderFeed();
    keepBarInPlace();
    refreshSport();
  }

  // All (or My filters): neither a team's page nor a sport.
  function clearFocus() {
    if (sport) { sport = null; store.set('sports.sport', null); }
    setQuick(null);
  }

  function setQuick(id) {
    quick = id && quick !== id ? id : null;
    store.set('sports.quick', quick);
    refreshPicks();
    shareCalSoon();
    renderFilterbar();
    renderFeed();
    keepBarInPlace();
    refreshSport();
  }

  function setPicks(next) {
    picks = next;
    picksChanged = true;
    store.set('sports.picks', picks);
    refreshPicks();
    shareCalSoon();
    if (sheetOpen) renderSheet();
    else { renderFilterbar(); renderFeed(); }
    refreshSport();
  }

  // Reset from the results page clears every filter, with a few seconds to undo.
  let toastTimer = 0, undoPicks = null;
  function resetFromResults() {
    if (!picks.length) return;
    undoPicks = picks.slice();
    setPicks([]);
    keepBarInPlace();
    toastText.textContent = 'Filters cleared';
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; undoPicks = null; }, 6000);
  }
  toastUndo.addEventListener('click', () => {
    clearTimeout(toastTimer);
    toastEl.hidden = true;
    if (undoPicks) setPicks(undoPicks);
    undoPicks = null;
  });

  // ---- scores ----
  // Read live from ESPN's public scoreboard feed while the Scores view is
  // open: every minute while anything is in play, every 5 minutes otherwise.
  // If ESPN can't be reached, fall back to the copy saved on each refresh.
  // Fixtures (games still to come) always come from that saved copy.
  let leagues = store.get('sports.leagues');
  let scores = {};                  // league id -> games
  let fixtures = {};                // league id -> upcoming games, soonest first
  let scoresAt = 0, scoresSource = '', scoresLoading = false, scoresTimer = 0;
  let snap = null, snapFetched = 0;

  // Keep in step with normalize() in scripts/fetch-scores.mjs.
  function normalize(json, league) {
    return ((json && json.events) || []).map(ev => {
      const comp = (ev.competitions || [])[0] || {};
      const sides = comp.competitors || [];
      const side = where => {
        const c = sides.find(x => x.homeAway === where) || {};
        const t = c.team || {};
        return {
          name: t.displayName || t.name || '',
          short: t.shortDisplayName || t.abbreviation || t.displayName || '',
          logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || null,
          score: c.score == null ? null : String(typeof c.score === 'object' ? (c.score.displayValue ?? '') : c.score),
          winner: !!c.winner,
        };
      };
      const type = (ev.status || comp.status || {}).type || {};
      const link = (ev.links || []).find(l => (l.rel || []).includes('summary')) || (ev.links || [])[0];
      const tv = [...new Set([
        ...(comp.geoBroadcasts || []).map(b => b.media && b.media.shortName),
        ...(comp.broadcasts || []).flatMap(b => b.names || []),
      ].filter(Boolean))].slice(0, 3);
      return {
        tv, id: String(ev.id), league: league.id, state: type.state || 'pre',
        detail: type.shortDetail || type.detail || '', start: ev.date || comp.date || null,
        home: side('home'), away: side('away'), link: (link && link.href) || null,
      };
    });
  }

  const allGames = () => Object.values(scores).flat();
  function liveCount() {
    return (leagues || []).reduce((n, l) => n + (scores[l.id] || []).filter(g => g.state === 'in' && gameMatches(g, l)).length, 0);
  }

  // Leagues worth fetching for the current filters.
  function relevantLeagues(list = pickList) {
    const all = (leagues || []).filter(l => !(l.women && menOnly()));
    if (!list.length) return all;
    return all.filter(l => list.some(p =>
      p.kind === 'kw' || (p.kind === 'team' && !p.sport) ||
      (p.kind === 'sport' && p.sport === l.sport) ||
      (p.kind === 'comp' && p.id === l.comp) ||
      (p.kind === 'team' && p.sport === l.sport)));
  }

  // A team is the whole name or its start: "Northampton" is ESPN's
  // "Northampton Saints", but "England" isn't "New England". Keep in step
  // with sameTeam() in scripts/fetch-scores.mjs.
  const sameTeam = (term, name) => { const n = String(name || '').trim(); return n === term || n.startsWith(`${term} `); };

  function gameMatches(g, l, list = pickList) {
    if (!list.length) return true;
    const names = [g.home.name, g.home.short, g.away.name, g.away.short];
    if (menOnly() && (l.women || names.some(n => /\bwomen\b/i.test(n || '')))) return false;
    return list.some(p => {
      if (p.kind === 'sport') return p.sport === l.sport;
      if (p.kind === 'comp') return p.id === l.comp;
      if (p.kind === 'kw') return termRe(p.label, true).test(names.join('\n'));
      if (p.sport && p.sport !== l.sport) return false;
      return p.terms.some(t => names.some(n => sameTeam(t, n)));
    });
  }

  // Calendar's Sports layer, kept in your own family account (home/welcome.js AllisonOS.layer): the next two
  // weeks of games for the sports and teams you follow (the one-tap team, else your picks), from today's
  // scoreboards and the saved fixtures, soonest first and 40 at most; nothing when you follow nothing. A
  // football or rugby game carries the link to its own page here (?league=…&game=…). Built only
  // when the scores, the fixtures or the picks changed, and only once the fixtures have been read (so a phone
  // that has read nothing yet never clears the calendar).
  let sharedKey = null, shared = null;
  function fixtureItems(now = Date.now()) {
    if (!pickList.length) return [];
    const from = new Date(now); from.setHours(0, 0, 0, 0);
    const to = now + 14 * 864e5, out = [];
    for (const l of relevantLeagues()) {
      const seen = new Set();
      for (const g of [...(scores[l.id] || []), ...(fixtures[l.id] || [])]) {
        const t = Date.parse(g.start);
        if (!g.id || seen.has(g.id) || g.state === 'post' || !(t >= from.getTime() && t <= to) || !gameMatches(g, l)) continue;
        seen.add(g.id);
        const [a, b] = l.homeFirst ? [g.home, g.away] : [g.away, g.home];
        out.push({ id: `${l.id}:${g.id}`, start: new Date(t).toISOString(), title: `${a.name || a.short} ${l.homeFirst ? 'v' : 'at'} ${b.name || b.short}`, league: l.label,
          ...(matchKind(l) ? { url: `../sports/?league=${encodeURIComponent(l.id)}&game=${encodeURIComponent(g.id)}` } : {}) });
      }
    }
    return out.sort((a, b) => a.start.localeCompare(b.start)).slice(0, 40);
  }
  function shareCal() {
    const lay = window.AllisonOS && AllisonOS.layer; if (!lay || !leagues || (pickList.length && !snap)) return;
    if (barOn()) return;   // a sport picked in the bar is for looking, not following: Calendar keeps the teams you follow
    const key = [scoresAt, snapFetched, ...pickList.map(p => p.id)].join('|');
    if (key === sharedKey) return;
    sharedKey = key; shared = { items: fixtureItems() };
    lay.share('sports', shared);
  }
  // ...after reading the saved fixtures first, when you follow something and they haven't been read yet.
  const shareCalSoon = () => { if (pickList.length && !snap) leaguesP.then(() => getSnapshot(15 * 60e3)).then(shareCal); else shareCal(); };

  async function loadLeagues() {
    try {
      const res = await fetch(LEAGUES_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      leagues = (await res.json()).leagues || [];
      store.set('sports.leagues', leagues);
    } catch (err) {
      console.warn('League list failed to load:', err);
    }
    refreshSport();
  }

  // The saved copy, re-read once it's older than maxAge (ms).
  async function getSnapshot(maxAge) {
    if (snap && Date.now() - snapFetched < maxAge) return snap;
    try {
      const res = await fetch(`${SCORES_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      snap = await res.json();
      snapFetched = Date.now();
      fixtures = {};
      for (const l of snap.leagues || []) fixtures[l.id] = l.upcoming || [];
    } catch (err) {
      console.warn('Saved scores unavailable:', err);
    }
    return snap;
  }

  async function loadSnapshot() {
    const copy = await getSnapshot(0);
    if (!copy) return false;
    for (const l of copy.leagues || []) if (l.ok) scores[l.id] = l.games || [];
    scoresAt = Date.parse(copy.generatedAt) || 0;
    scoresSource = 'copy';
    return true;
  }

  // ESPN's scoreboards for some leagues, read into `scores`; how many answered. (Scores, and Ipsy.)
  async function fetchBoards(list) {
    const got = await Promise.allSettled(list.map(l =>
      fetch(`${ESPN}/${l.path}/scoreboard`, { cache: 'no-store' })
        .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
        .then(json => [l.id, normalize(json, l)])));
    const ok = got.filter(r => r.status === 'fulfilled');
    for (const r of ok) scores[r.value[0]] = r.value[1];
    if (ok.length) { scoresAt = Date.now(); scoresSource = 'live'; }
    return ok.length;
  }

  // New scores, fixtures or a table: the page is drawn again, unless it is the News view, which shows none of them
  // (so a story Ipsy marked there, and where you had scrolled to, stay as they are).
  const drawScores = () => { if (view !== 'news') renderFeed(); };

  async function fetchScores() {
    clearTimeout(scoresTimer);
    if (scoresLoading || !leagues) return;
    scoresLoading = true;
    drawScores();
    // Fixtures shows every league, whatever you follow, so its games on now come from every scoreboard
    const list = view === 'fixtures' && !quickOn() && !barOn() ? relevantLeagues([]) : relevantLeagues();
    const [ok] = await Promise.all([fetchBoards(list), getSnapshot(15 * 60e3)]);
    if (!ok && list.length) await loadSnapshot();
    scoresLoading = false;
    renderFilterbar();
    drawScores();
    scheduleScores();
    shareCal();
  }

  function scheduleScores() {
    clearTimeout(scoresTimer);
    if (document.visibilityState !== 'visible') return;
    const live = allGames().some(g => g.state === 'in') || ((tables[(tableLeagueNow() || {}).id] || {}).live || []).length > 0;
    scoresTimer = setTimeout(refreshSport, live ? 60e3 : 300e3);
  }

  // The scores, and the table (Tables, a team's page), are brought up to date.
  function refreshSport() {
    fetchScores().then(fetchTable);   // the table after the scores: which league a team's table is comes from its games
  }

  // ---- table: a league's standings, from ESPN ----
  // Read live from ESPN's public standings feed while the Table view is open, on the
  // same timer as the scores (every minute while a game in that league is in play, every 5
  // minutes otherwise, so a result moves its teams as ESPN counts it). The last table seen
  // is kept on this phone for when ESPN can't be reached. Teams in play are marked with a
  // live dot, and the teams you follow are tinted.
  // ESPN's feed is public but undocumented; every part of it is read defensively, and a
  // league with no table says so (rugby and cups often have none).
  let tableLeague = store.get('sports.table.league') || null;
  let tables = store.get('sports.table.cache') || {};     // league id -> { at, source, season, groups, live }
  let tableRun = 0, tableBusy = false;
  const tableFailed = new Set();

  // Columns, in the order wanted: a stat's ESPN name, and a label for when ESPN gives none.
  // Over six, the least telling go first (the table has to fit a phone).
  const TABLE_COLS = [['gamesPlayed', 'GP'], ['wins', 'W'], ['ties', 'D'], ['draws', 'D'], ['losses', 'L'], ['otLosses', 'OTL'],
    ['winPercent', 'PCT'], ['gamesBehind', 'GB'], ['pointDifferential', 'GD'], ['points', 'PTS']];
  const TABLE_DROP = ['gamesPlayed', 'draws', 'ties', 'otLosses', 'gamesBehind', 'pointDifferential', 'winPercent'];

  // The groups (a league, or each conference or group) of an ESPN standings answer.
  // Keep in step with the test in scripts/table-test.mjs.
  function normalizeTable(json) {
    const found = [];
    const walk = node => {
      if (!node || typeof node !== 'object') return;
      const st = node.standings;
      if (st && Array.isArray(st.entries) && st.entries.length) found.push({ name: node.name || st.name || '', st, node });
      for (const c of Array.isArray(node.children) ? node.children : []) walk(c);
    };
    walk(json);
    const groups = found.map(f => {
      const stat = (e, name) => (Array.isArray(e.stats) ? e.stats : []).find(x => x && x.name === name);
      const entries = f.st.entries.filter(e => e && e.team);
      const cols = TABLE_COLS.filter(([name]) => entries.filter(e => stat(e, name)).length * 2 >= entries.length)
        .map(([name, label]) => ({ name, label: String((stat(entries.find(e => stat(e, name)), name) || {}).abbreviation || label).slice(0, 4) }));
      for (const name of TABLE_DROP) if (cols.length > 6) { const i = cols.findIndex(c => c.name === name); if (i >= 0) cols.splice(i, 1); }
      const shown = x => x == null ? '' : String(x.displayValue != null && x.displayValue !== '' ? x.displayValue : x.value ?? '');
      const rows = entries.map((e, i) => {
        const t = e.team, rank = stat(e, 'rank');
        const note = e.note && typeof e.note === 'object' ? e.note : null;
        return {
          rank: rank && Number.isFinite(+rank.value) ? +rank.value : null, order: i,
          name: t.displayName || t.name || '', short: t.shortDisplayName || t.displayName || t.name || '',
          logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || null,
          vals: cols.map(c => shown(stat(e, c.name))),
          zone: note && /^#+[0-9a-f]{6}$/i.test(note.color || '') ? { color: note.color.replace(/^#+/, '#'), label: String(note.description || '') } : null,   // ESPN has sent '##B5E7CE'
        };
      }).sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || a.order - b.order);
      rows.forEach((r, i) => { if (r.rank == null) r.rank = i + 1; });
      return { name: f.name, season: String(f.st.seasonDisplayName || ''), cols, rows };
    }).filter(g => g.rows.length && g.cols.length);
    return { season: (groups[0] || {}).season || '', groups };
  }

  const teamTable = {};   // a team's page: the league you picked for its table, this visit
  function tableLeagueNow() {
    const list = relevantLeagues();
    if (quickOn()) {
      // the first league (leagues.json's order: the Premier League before the Champions League) the team has a game or a
      // fixture in, or whose saved table it is in
      const has = l => (scores[l.id] || []).some(g => gameMatches(g, l)) || (fixtures[l.id] || []).some(g => gameMatches(g, l))
        || !!(tables[l.id] && (tables[l.id].groups || []).some(g => g.rows.some(r => followed(r.name, r.short))));
      return list.find(l => l.id === teamTable[quick]) || list.find(has) || list.find(l => l.id === LEAGUE_HOME) || list[0] || null;
    }
    return list.find(l => l.id === tableLeague) || list.find(l => l.id === LEAGUE_HOME) || list[0] || null;
  }

  async function fetchTable() {
    clearTimeout(scoresTimer);
    const l = tableLeagueNow();
    if (!leagues || !l) return;
    const run = ++tableRun;
    tableBusy = true;
    await loadTable(l);
    if (run !== tableRun) return;                 // another league was picked meanwhile
    tableBusy = false;
    drawScores();
    scheduleScores();
  }

  // One league's table from ESPN into `tables` (kept on the phone), with who's playing now; the
  // table, or null when there's none to show. (Table, and Ipsy.)
  async function loadTable(l) {
    const get = url => fetch(url, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)));
    const [st, sb] = await Promise.allSettled([espnGet(`/v2/sports/${l.path}/standings`), get(`${ESPN}/${l.path}/scoreboard`)]);
    const cur = tables[l.id];
    if (st.status === 'fulfilled') {
      tableFailed.delete(l.id);
      tables[l.id] = { ...normalizeTable(st.value), at: Date.now(), source: 'live', live: (cur && cur.live) || [] };
      try { store.set('sports.table.cache', Object.fromEntries(Object.entries(tables).sort((a, b) => b[1].at - a[1].at).slice(0, 8).map(([k, v]) => [k, { ...v, live: [] }]))); } catch {}
    } else if (cur) cur.source = 'saved';
    else tableFailed.add(l.id);
    if (sb.status === 'fulfilled' && tables[l.id]) {
      tables[l.id].live = normalize(sb.value, l).filter(g => g.state === 'in').flatMap(g => [g.home.name, g.home.short, g.away.name, g.away.short]).filter(Boolean);
    }
    return tables[l.id] || null;
  }

  // Are you following this team (a one-tap team, or your own picks)?
  function followed(name, short) {
    return pickList.some(p => p.kind === 'kw' ? termRe(p.label, true).test(`${name}\n${short}`)
      : p.kind === 'team' && (p.terms || []).some(t => sameTeam(t, name) || sameTeam(t, short)));
  }

  let tableFull = !!store.get('sports.table.full');
  // The rows shown: all of them once you ask (kept on this phone), else the top four and each team you follow with the
  // one above and below it, a gap marked where rows are left out. A short table (8 or fewer) is shown whole.
  function shortRows(rows, always) {
    if ((tableFull && !always) || rows.length <= 8) return rows;
    const keep = new Set([0, 1, 2, 3]);
    rows.forEach((r, i) => { if (followed(r.name, r.short)) for (const k of [i - 1, i, i + 1]) if (k >= 0 && k < rows.length) keep.add(k); });
    if (keep.size >= rows.length - 1) return rows;
    const out = []; let last = -1;
    for (const i of [...keep].sort((a, b) => a - b)) { if (last >= 0 && i > last + 1) out.push({ gap: true }); out.push(rows[i]); last = i; }
    if (last < rows.length - 1) out.push({ gap: true });
    return out;
  }
  function renderTable() {
    if (!leagues) return skeleton();
    const list = relevantLeagues(), l = tableLeagueNow();
    if (!l) return notice('No leagues here', '', '<button data-action="reset-picks">Reset filters</button>');
    const t = tables[l.id];
    const pin = x => x.l.pin;
    const row = x => `<button type="button" role="menuitem" data-league="${esc(x.l.id)}" data-for="table" aria-selected="${x.l.id === l.id}"><span class="k">${esc(x.l.label)}</span>${ICON.tick}</button>`;
    const items = list.map(x => ({ l: x }));
    const pinned = items.filter(pin), others = items.filter(x => !pin(x));
    const head = `<div class="sect-head"><h3>Table</h3>${list.length < 2 ? `<span class="fb-summary one">${esc(l.label)}</span>` : `<div class="pillwrap">
        <button type="button" class="chip pill" data-menu-btn="table" aria-haspopup="menu" aria-expanded="false" aria-label="Table: ${esc(l.label)}"><span class="lbl">${esc(l.label)}</span>${ICON.down}</button>
        <div class="pmenu" role="menu" data-menu="table" aria-label="Table league" hidden>${pinned.map(row).join('')}${pinned.length && others.length ? '<hr>' : ''}${others.map(row).join('')}</div>
      </div>`}</div>`;
    if (!t) {
      if (tableFailed.has(l.id)) return `<section class="sect">${head}${notice('Table unavailable', `Couldn’t reach ESPN for the ${esc(l.label)} table. Check your connection and try again.`, '<button data-action="retry-table">Try again</button>')}</section>`;
      return `<section class="sect">${head}<div class="card tbl" aria-busy="true">${Array.from({ length: 8 }, () => '<div class="trow"><span class="sk" style="width:90%;height:14px;grid-column:1/-1"></span></div>').join('')}</div></section>`;
    }
    if (!t.groups.length) {
      return `<section class="sect">${head}${notice(`No table for ${esc(l.label)}`, 'Pick another league above.', '')}</section>`;
    }
    const live = new Set((t.live || []).map(n => n.toLowerCase()));
    const zones = new Map();
    const groupHtml = g => `<div class="card tbl">
      ${t.groups.length > 1 && g.name ? `<div class="tgname">${esc(g.name)}</div>` : ''}
      <div class="trow thead" style="--n:${g.cols.length}"><span class="tr-rank">#</span><span class="tr-team">Team</span>${g.cols.map(c => `<span class="tc">${esc(c.label)}</span>`).join('')}</div>
      ${shortRows(g.rows).map(r => {
        if (r.gap) return '<div class="trow tgap" aria-hidden="true"><span>⋯</span></div>';
        const playing = live.has(r.name.toLowerCase()) || live.has(r.short.toLowerCase());
        const mine = followed(r.name, r.short);
        if (r.zone && r.zone.label) zones.set(r.zone.label, r.zone.color);
        return `<div class="trow${mine ? ' me' : ''}${playing ? ' playing' : ''}" style="--n:${g.cols.length}${r.zone ? `;--zone:${r.zone.color}` : ''}"${r.zone ? ' data-zone' : ''}>
          <span class="tr-rank">${r.rank}</span>
          <span class="tr-team">${safeUrl(r.logo) ? `<img class="glogo" src="${esc(r.logo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '<span class="glogo"></span>'}<span class="gname">${esc(r.short || r.name)}</span>${playing ? '<span class="live-dot" role="img" aria-label="Playing now"></span>' : ''}</span>
          ${r.vals.map((v, i) => `<span class="tc${i === r.vals.length - 1 ? ' last' : ''}">${esc(v)}</span>`).join('')}
        </div>`;
      }).join('')}
    </div>`;
    const long = t.groups.some(g => shortRows(g.rows, true).length < g.rows.length);
    const body = t.groups.map(groupHtml).join('') + (long ? `<button type="button" class="more tmore" data-action="table-full" aria-expanded="${tableFull}">${tableFull ? 'Show less' : 'Full table'}</button>` : '');
    const key = zones.size ? `<p class="tkey">${[...zones].map(([label, color]) => `<span><i style="background:${esc(color)}"></i>${esc(label)}</span>`).join('')}</p>` : '';
    const when = t.at ? ago(new Date(t.at).toISOString()) : '';
    const foot = `<p class="status">Table from ESPN${t.season ? ` · ${esc(t.season)}` : ''}${when ? ` · updated ${esc(when.toLowerCase())}` : ''}${t.source === 'saved' ? ' · saved copy, ESPN unreachable just now' : ''}</p>`;
    return `<section class="sect">${head}${body}${key}</section>${foot}`;
  }

  // ---- match: a game's own page, from ESPN's match details ----
  // Tapping a football or rugby game opens this instead of ESPN's site: the score and clock, what
  // happened (football: goals, cards, substitutions; rugby: tries, kicks, cards), the teams side
  // by side, the line-ups, and for football the shots on a pitch and each player's numbers, then the
  // ground and where to watch. ESPN's own page stays one tap away at the bottom. While the game is
  // on it refreshes every 45 seconds. Every part of the answer is read defensively: a part ESPN
  // doesn't have (rugby team stats, line-ups before kick-off) is left out or says so.
  const matchKind = l => !l ? null : l.sport === 'football' ? 'football' : (l.sport === 'rugby-union' || l.sport === 'rugby-league') ? 'rugby' : null;
  const matchWrap = $('match-sheet'), matchSheetEl = matchWrap.querySelector('.sheet'), matchBody = $('match-body'), matchTitle = $('match-title');
  let matchOpen = false, matchRun = 0, matchTimer = 0, match = null;   // match: { l, kind, game, phase, data, tab, shot, error }

  // The stats shown, in order, by ESPN's name for them; pass accuracy is worked out (ESPN rounds it to a tenth).
  const MATCH_STATS = [['possessionPct', 'Possession', 'pct'], ['totalShots', 'Shots'], ['shotsOnTarget', 'Shots on target'], ['wonCorners', 'Corners'],
    ['foulsCommitted', 'Fouls'], ['offsides', 'Offsides'], ['yellowCards', 'Yellow cards'], ['redCards', 'Red cards'], ['saves', 'Saves'],
    ['totalPasses', 'Passes'], ['passAccuracy', 'Pass accuracy', 'pct']];
  // Rugby: ESPN gives no team stats for most games, so these are counted from the scoring list.
  const RUGBY_STATS = [['tries', 'Tries'], ['conversions', 'Conversions'], ['penaltyGoals', 'Penalty goals'], ['dropGoals', 'Drop goals'], ['yellowCards', 'Yellow cards'], ['redCards', 'Red cards']];
  const PHASES = { 'Kickoff': 'Kick-off', 'Halftime': 'Half time', 'Start 2nd Half': 'Second half', 'End Regular Time': 'Full time', 'End 2nd Half': 'Full time',
    'Start Extra Time': 'Extra time', 'Penalty Shootout': 'Penalties', 'Full Time': 'Full time' };
  const EVENT_ICONS = {
    goal: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 8.2l3.2 2.3-1.2 3.7h-4l-1.2-3.7z" fill="currentColor"/></svg>',
    yellow: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="4.5" width="10" height="15" rx="1.8" fill="#F5C518"/></svg>',
    red: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="4.5" width="10" height="15" rx="1.8" fill="#E5242B"/></svg>',
    sub: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v12M4.8 8.2L8 5l3.2 3.2" fill="none" stroke="#3FB07F" style="stroke:var(--ok, #3FB07F)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 19V7M12.8 15.8L16 19l3.2-3.2" fill="none" stroke="#E5575A" style="stroke:var(--bad, #E5575A)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    miss: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-dasharray="3 2.4"/></svg>',
    try: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="8.6" ry="5.4" transform="rotate(-35 12 12)" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.6 15.4l6.8-6.8M10.6 10.2l3.2 3.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  };
  // A rugby kick is a small tag rather than an icon: what it was, and the points it was worth.
  const RUGBY_TAGS = { conv: ['CON', '+2'], pen: ['PEN', '+3'], drop: ['DG', '+3'] };

  // What kind of event ESPN's football key event is, or null for the ones not worth a row (delays and the like).
  function eventKind(e) {
    const t = String((e.type && e.type.text) || '').toLowerCase();
    if (/penalty/.test(t) && !/scored|goal/.test(t)) return e.scoringPlay ? 'goal' : 'miss';
    if (/goal|penalty/.test(t) || e.scoringPlay) return 'goal';
    if (/red card|yellow.?red|second yellow/.test(t)) return 'red';
    if (/yellow/.test(t)) return 'yellow';
    if (/substitution/.test(t)) return 'sub';
    if (PHASES[(e.type && e.type.text) || '']) return 'phase';
    return null;
  }

  // The parts every game has: the header's score and clock, the two sides, the ground, where to watch.
  function matchBase(json) {
    const comp = ((((json || {}).header || {}).competitions || [])[0]) || {};
    const type = (comp.status || {}).type || {};
    const crest = t => t.logo || (t.logos && t.logos[0] && t.logos[0].href) || null;
    const side = where => {
      const c = (comp.competitors || []).find(x => x.homeAway === where) || {}, t = c.team || {};
      return { id: String(t.id ?? ''), name: t.displayName || t.name || '', short: t.shortDisplayName || t.displayName || t.name || '', logo: crest(t), score: c.score == null ? '' : String(c.score), winner: !!c.winner };
    };
    const venue = (json && json.gameInfo && json.gameInfo.venue) || {}, links = (json && json.header && json.header.links) || [];
    return { comp, state: type.state || 'pre', detail: type.shortDetail || type.detail || '', home: side('home'), away: side('away'),
      venue: venue.fullName || '', city: (venue.address && venue.address.city) || '', attendance: +(json && json.gameInfo && json.gameInfo.attendance) || 0,
      tv: [...new Set(((json && json.broadcasts) || []).map(b => b && b.media && b.media.shortName).filter(Boolean))].slice(0, 3),
      link: (links.find(l => (l.rel || []).includes('summary')) || links[0] || {}).href || null, start: comp.date || null };
  }

  // ESPN's football match details: the events, team stats, shots, line-ups with each player's numbers.
  // Keep in step with scripts/match-test.mjs.
  function normalizeFootball(json) {
    const b = matchBase(json), { home, away } = b;
    const events = (Array.isArray(json && json.keyEvents) ? json.keyEvents : []).map(e => {
      const kind = eventKind(e || {});
      if (!kind) return null;
      const teamId = String((e.team && e.team.id) ?? '');
      return { kind, label: (e.type && e.type.text) || '', clock: (e.clock && e.clock.displayValue) || '', text: String(e.text || ''),
        who: (e.participants || []).map(p => p && p.athlete && p.athlete.displayName).filter(Boolean),
        side: teamId && teamId === home.id ? 'home' : teamId && teamId === away.id ? 'away' : '', team: e.team ? e.team.displayName || '' : '' };
    }).filter(Boolean);
    const stats = {};
    for (const t of (json && json.boxscore && json.boxscore.teams) || []) {
      const m = {};
      for (const x of t.statistics || []) if (x && x.name) m[x.name] = parseFloat(x.displayValue);
      if (Number.isFinite(m.accuratePasses) && m.totalPasses > 0) m.passAccuracy = 100 * m.accuratePasses / m.totalPasses;
      stats[t.homeAway] = m;
    }
    // Shots, from ESPN's play-by-play: where each was taken from (0 to 100 along the pitch, towards the goal it attacked, and across).
    const shots = [];
    for (const c of (json && json.commentary) || []) {
      const p = c && c.play; if (!p || p.fieldPositionX == null || p.fieldPositionY == null) continue;
      const t = String((p.type && p.type.text) || '');
      const kind = /^goal/i.test(t) ? 'goal' : /woodwork/i.test(t) ? 'post' : /on target/i.test(t) ? 'on' : /off target/i.test(t) ? 'off' : /block/i.test(t) ? 'block' : null;
      const x = +p.fieldPositionX, y = +p.fieldPositionY, name = p.team && p.team.displayName;
      const side = name && name === home.name ? 'home' : name && name === away.name ? 'away' : '';
      if (!kind || !side || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      shots.push({ kind, side, x, y, clock: (p.clock && p.clock.displayValue) || '', label: t, who: ((p.participants || [])[0] || {}).athlete ? p.participants[0].athlete.displayName : '', text: String(p.text || '') });
    }
    const lineups = ((json && json.rosters) || []).map(r => {
      const player = p => {
        const s = {}; for (const x of p.stats || []) if (x && x.name) s[x.name] = parseFloat(x.displayValue) || 0;
        return { name: (p.athlete && (p.athlete.displayName || p.athlete.shortName)) || '', jersey: p.jersey || '', pos: (p.position && p.position.abbreviation) || '', on: !!p.subbedIn, off: !!p.subbedOut,
          place: +p.formationPlace || 0, app: s.appearances || 0, g: s.totalGoals || 0, a: s.goalAssists || 0, sh: s.totalShots || 0, sot: s.shotsOnTarget || 0,
          yc: s.yellowCards || 0, rc: s.redCards || 0, sv: s.saves || 0, ga: s.goalsConceded || 0, fc: s.foulsCommitted || 0, fs: s.foulsSuffered || 0, stats: !!(p.stats && p.stats.length) };
      };
      const all = (r.roster || []).map(p => ({ ...player(p), starter: !!p.starter }));
      return { side: r.homeAway, team: (r.team && (r.team.displayName || r.team.name)) || '', formation: r.formation || '',
        starters: all.filter(p => p.starter).sort((a, b) => a.place - b.place),
        subs: all.filter(p => !p.starter).sort((a, b) => (+a.jersey || 99) - (+b.jersey || 99)) };
    }).filter(r => r.starters.length || r.subs.length);
    return { kind: 'football', ...b, events, stats, shots, lineups };
  }

  // ESPN's rugby match details: the scoring list (tries, kicks, cards), line-ups, and what they add up to.
  function normalizeRugby(json, l) {
    const b = matchBase(json), { home, away } = b;
    const details = Array.isArray(b.comp.details) ? b.comp.details : [];
    const sideOf = d => { const id = String((d.team && d.team.id) ?? ''); return id && id === home.id ? 'home' : id && id === away.id ? 'away' : ''; };
    const name = d => ((d.participants || [])[0] || {}).athlete ? d.participants[0].athlete.displayName : '';
    const KIND = { 'try': 'try', 'penalty try': 'try', 'conversion': 'conv', 'penalty goal': 'pen', 'drop goal': 'drop', 'yellow card': 'yellow', 'red card': 'red' };
    const events = [], on = new Set(), off = new Set();
    const counts = { home: {}, away: {} };
    let period = null;
    for (const d of details) {
      const t = String((d.type && d.type.text) || '').toLowerCase(), s = sideOf(d);
      if (t === 'substitute on') { on.add(name(d)); continue; }
      if (t === 'player substituted') { off.add(name(d)); continue; }
      const kind = KIND[t]; if (!kind) continue;
      const pn = d.period && d.period.number;
      if (period != null && pn != null && pn !== period) events.push({ kind: 'phase', label: 'Halftime', clock: '', who: [], text: '' });
      if (pn != null) period = pn;
      const key = { try: 'tries', conv: 'conversions', pen: 'penaltyGoals', drop: 'dropGoals', yellow: 'yellowCards', red: 'redCards' }[kind];
      if (s) counts[s][key] = (counts[s][key] || 0) + 1;
      events.push({ kind, label: d.type.text, clock: (d.clock && d.clock.displayValue) || '', who: [name(d)].filter(Boolean), side: s, team: (d.team && d.team.displayName) || '',
        score: Number.isFinite(+d.homeScore) && Number.isFinite(+d.awayScore) && d.homeScore != null && d.awayScore != null ? `${d.homeScore} – ${d.awayScore}` : '' });
    }
    if (b.state === 'post' && events.length) events.push({ kind: 'phase', label: 'Full Time', clock: '', who: [], text: '' });
    const league = l && l.sport === 'rugby-league', startersTo = league ? 13 : 15;
    const lineups = ((json && json.rosters) || []).map(r => {
      const all = (r.roster || []).map(p => {
        const n = (p.athlete && p.athlete.displayName) || '', j = +p.jersey || 0;
        return { name: n, jersey: p.jersey || '', pos: (p.position && p.position.abbreviation) || '', captain: !!p.captain, on: on.has(n), off: off.has(n), starter: j >= 1 && j <= startersTo, order: j };
      });
      return { side: r.homeAway, team: (r.team && (r.team.displayName || r.team.name)) || '', formation: '',
        starters: all.filter(p => p.starter).sort((a, c) => a.order - c.order), subs: all.filter(p => !p.starter).sort((a, c) => a.order - c.order) };
    }).filter(r => r.starters.length || r.subs.length);
    return { kind: 'rugby', ...b, events, stats: counts, shots: [], lineups, league };
  }

  const normalizeMatch = (json, l) => matchKind(l) === 'rugby' ? normalizeRugby(json, l) : normalizeFootball(json);

  const kickoffText = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`; };

  function matchHead(m, g) {
    // The page's own header once the details are in; the game row's until then.
    const home = m ? m.home : g.home, away = m ? m.away : g.away;
    const state = m ? m.state : g.state, detail = m ? m.detail : g.detail, start = m ? m.start : g.start;
    const crest = t => safeUrl(t.logo) ? `<img class="mlogo" src="${esc(t.logo)}" alt="" referrerpolicy="no-referrer">` : '<span class="mlogo"></span>';
    const score = state === 'pre' ? '<span class="msc pre">v</span>' : `<span class="msc">${esc(home.score)} – ${esc(away.score)}</span>`;
    const status = state === 'in' ? `<span class="mst live"><span class="live-dot" aria-hidden="true"></span>${esc(detail || 'Live')}</span>`
      : state === 'post' ? `<span class="mst">${esc(detail || 'FT')}</span>` : `<span class="mst">${esc(start ? kickoffText(start) : '')}</span>`;
    return `<div class="mh"><div class="mt">${crest(home)}<span class="mn">${esc(home.short || home.name)}</span></div>
      <div class="mm">${score}${status}</div>
      <div class="mt">${crest(away)}<span class="mn">${esc(away.short || away.name)}</span></div></div>`;
  }

  function matchEvents(m) {
    if (!m.events.length) return `<p class="gnone">${m.kind === 'rugby' ? 'No scoring yet.' : 'Nothing to show yet.'}</p>`;
    const rows = m.state === 'in' ? [...m.events].reverse() : m.events;      // latest first while the game is on
    return `<div class="card mev">${rows.map(e => {
      if (e.kind === 'phase') return `<div class="mphase">${esc(PHASES[e.label] || e.label)}${e.clock ? `<span>${esc(e.clock)}</span>` : ''}</div>`;
      if (m.kind === 'rugby') {
        const tag = RUGBY_TAGS[e.kind];
        const icon = tag ? `<span class="mtag">${tag[0]}</span>` : EVENT_ICONS[e.kind];
        const what = { try: 'Try', conv: 'Conversion', pen: 'Penalty goal', drop: 'Drop goal', yellow: 'Yellow card', red: 'Red card' }[e.kind];
        const pts = e.kind === 'try' ? '+5' : tag ? tag[1] : '';
        return `<div class="mrow ${esc(e.kind)}${e.side ? ` ${esc(e.side)}` : ''}"><span class="mc">${esc(e.clock)}</span><span class="mi">${icon}</span>
          <div class="mb"><div><b>${esc(e.who[0] || what)}</b> <span class="off">${e.who[0] ? esc(what) : ''}${pts && m.league !== true ? ` ${pts}` : ''}</span></div><small>${esc(e.team)}${e.score ? ` · ${esc(e.score)}` : ''}</small></div></div>`;
      }
      const main = e.kind === 'sub' ? `<b>${esc(e.who[0] || '')}</b> <span class="off">for ${esc(e.who[1] || '')}</span>` : `<b>${esc(e.who[0] || e.label)}</b>${e.kind === 'goal' && e.who[1] ? ` <span class="off">assist ${esc(e.who[1])}</span>` : ''}`;
      const word = e.kind === 'miss' ? esc(e.label) : '';
      return `<div class="mrow ${esc(e.kind)}${e.side ? ` ${esc(e.side)}` : ''}"><span class="mc">${esc(e.clock)}</span><span class="mi">${EVENT_ICONS[e.kind]}</span>
        <div class="mb"><div>${main}${word ? ` <span class="off">${word}</span>` : ''}</div><small>${esc(e.team)}${e.kind === 'goal' && e.label && !/^goal$/i.test(e.label) ? ` · ${esc(e.label.replace(/^goal\s*-\s*/i, ''))}` : ''}</small></div></div>`;
    }).join('')}</div>`;
  }

  function matchStats(m) {
    const h = m.stats.home || {}, a = m.stats.away || {};
    const list = m.kind === 'rugby' ? RUGBY_STATS : MATCH_STATS;
    const rows = list.filter(([k]) => m.kind === 'rugby' ? (m.events.length && (k === 'tries' || (h[k] || 0) + (a[k] || 0) > 0)) : Number.isFinite(h[k]) && Number.isFinite(a[k]))
      .map(([k, label, kind]) => {
        const hv = h[k] || 0, av = a[k] || 0;
        const fmt = v => kind === 'pct' ? `${Math.round(v)}%` : String(Math.round(v));
        const total = hv + av, left = total > 0 ? Math.round(100 * hv / total) : 50;
        return `<div class="mstat"><div class="mvals"><b>${fmt(hv)}</b><span>${label}</span><b>${fmt(av)}</b></div>
          <div class="mbar" role="img" aria-label="${esc(label)}: ${esc(m.home.short)} ${fmt(hv)}, ${esc(m.away.short)} ${fmt(av)}"><i class="h" style="width:${left}%"></i><i class="a" style="width:${100 - left}%"></i></div></div>`;
      });
    return rows.length ? `<div class="card mstats">${rows.join('')}</div>` : `<p class="gnone">${m.kind === 'rugby' ? 'ESPN has no numbers for this game yet.' : 'Stats come once the game is under way.'}</p>`;
  }

  // The shots on a pitch: the home side attacks to the right, the away side to the left. Tap a shot for who and when.
  function matchShots(m) {
    if (!m.shots.length) return '<p class="gnone">Shots show once the game is under way.</p>';
    const X = s => (s.side === 'home' ? s.x : 100 - s.x) * 1.05, Y = s => (s.side === 'home' ? 100 - s.y : s.y) * 0.68;
    const line = 'fill="none" stroke="currentColor" stroke-width="0.35"';
    const pitch = `<rect x="0.5" y="0.5" width="104" height="67" ${line}/><path d="M52.5 0.5v67" ${line}/><circle cx="52.5" cy="34" r="9.15" ${line}/>
      <rect x="0.5" y="13.85" width="16.5" height="40.3" ${line}/><rect x="0.5" y="24.85" width="5.5" height="18.3" ${line}/><rect x="88" y="13.85" width="16.5" height="40.3" ${line}/><rect x="99" y="24.85" width="5.5" height="18.3" ${line}/>
      <rect x="-1.4" y="30.3" width="1.9" height="7.4" ${line}/><rect x="104.5" y="30.3" width="1.9" height="7.4" ${line}/>`;
    const dot = (s, i) => {
      const cx = X(s).toFixed(1), cy = Y(s).toFixed(1), sel = match.shot === i ? ' sel' : '';
      const shape = s.kind === 'goal' ? `<circle class="v" cx="${cx}" cy="${cy}" r="2.5"/>`
        : s.kind === 'on' ? `<circle class="v" cx="${cx}" cy="${cy}" r="1.7"/>`
        : s.kind === 'off' ? `<circle class="v" cx="${cx}" cy="${cy}" r="1.7"/>`
        : s.kind === 'post' ? `<circle class="v" cx="${cx}" cy="${cy}" r="2"/>`
        : `<path class="v" d="M${(+cx - 1.3).toFixed(1)} ${(+cy - 1.3).toFixed(1)}l2.6 2.6M${(+cx + 1.3).toFixed(1)} ${(+cy - 1.3).toFixed(1)}l-2.6 2.6"/>`;
      return `<g class="shot ${s.side === 'home' ? 'h' : 'a'} ${s.kind}${sel}" data-shot="${i}" role="button" tabindex="0" aria-label="${esc(`${s.clock} ${s.who} ${s.label}`)}"><circle class="hit" cx="${cx}" cy="${cy}" r="3.4"/>${shape}</g>`;
    };
    const n = side => m.shots.filter(s => s.side === side);
    const sum = side => { const l = n(side); return `${l.length} shot${l.length === 1 ? '' : 's'}${l.some(s => s.kind === 'goal') ? `, ${l.filter(s => s.kind === 'goal').length} goal${l.filter(s => s.kind === 'goal').length === 1 ? '' : 's'}` : ''}`; };
    const s = match.shot != null ? m.shots[match.shot] : null;
    const cap = s ? `<b>${esc(s.clock)} ${esc(s.who || '')}</b> <span class="off">${esc({ goal: 'Goal', on: 'On target', off: 'Off target', block: 'Blocked', post: 'Hit the woodwork' }[s.kind])} · ${esc(s.side === 'home' ? m.home.short : m.away.short)}</span><small>${esc(s.text)}</small>` : 'Tap a shot for who, when and how.';
    return `<div class="card mshots"><div class="mkeys"><span class="h">${esc(m.home.short)} <b>${esc(sum('home'))}</b></span><span class="a">${esc(m.away.short)} <b>${esc(sum('away'))}</b></span></div>
      <svg class="mpitch" viewBox="-2 -1 109 70" role="group" aria-label="Shot map">${pitch}${m.shots.map(dot).join('')}</svg>
      <p class="mcap">${cap}</p>
      <p class="mlegend"><span><i class="k goal"></i>Goal</span><span><i class="k on"></i>On target</span><span><i class="k off"></i>Off target</span><span><i class="k post"></i>Woodwork</span><span><i class="k block"></i>Blocked</span></p></div>`;
  }

  // Each side's players: the formation, the eleven in shape order, then the substitutes; for football with
  // the numbers ESPN keeps (goals, assists, shots, shots on target, cards, a keeper's saves).
  function matchPlayers(m) {
    if (!m.lineups.length) return `<p class="gnone">${m.kind === 'rugby' ? 'Line-ups come with the team news.' : 'Line-ups come about an hour before kick-off.'}</p>`;
    const football = m.kind === 'football', started = m.state !== 'pre';
    const cards = p => `${p.yc ? '<i class="cd y" aria-label="Yellow card"></i>' : ''}${p.rc ? '<i class="cd r" aria-label="Red card"></i>' : ''}`;
    const num = n => `<span class="n${n ? ' on' : ''}">${n || '·'}</span>`;
    const row = (p, played) => {
      const cols = football && started && played && p.stats
        ? (p.pos === 'G' ? `<span class="gk">${p.sv} saves · ${p.ga} conceded</span>` : `${num(p.g)}${num(p.a)}${num(p.sh)}${num(p.sot)}`) : '';
      const mark = p.off ? ' <i class="out" aria-label="Substituted off">▼</i>' : p.on ? ' <i class="in" aria-label="Came on">▲</i>' : '';
      return `<div class="mp${p.on ? ' on' : ''}${played === false ? ' bench' : ''}"><span class="no">${esc(p.jersey)}</span><span class="nm">${esc(p.name)}${p.captain ? ' <b class="cap">C</b>' : ''}${cards(p)}${mark}<small>${esc(p.pos)}</small></span>${cols}</div>`;
    };
    return m.lineups.map(t => {
      const head = football && started && t.starters.some(p => p.stats) ? '<div class="mp mph"><span class="no">#</span><span class="nm">Player</span><span class="n">G</span><span class="n">A</span><span class="n">SH</span><span class="n">SOT</span></div>' : '';
      const used = football ? t.subs.filter(p => p.app > 0 || p.on) : t.subs.filter(p => p.on), unused = football ? t.subs.filter(p => !(p.app > 0 || p.on)) : t.subs.filter(p => !p.on);
      return `<div class="card mlu"><h4>${esc(t.team)}${t.formation ? `<span>${esc(t.formation)}</span>` : ''}</h4>${head}
        ${t.starters.map(p => row(p, true)).join('')}
        ${t.subs.length ? `<div class="msub">Substitutes</div>${used.map(p => row(p, true)).join('')}${unused.map(p => row(p, false)).join('')}` : ''}</div>`;
    }).join('');
  }

  function matchTabs(kind) {
    return kind === 'rugby' ? [['events', 'Scoring'], ['stats', 'Summary'], ['players', 'Line-ups']] : [['events', 'Events'], ['stats', 'Stats'], ['shots', 'Shots'], ['players', 'Players']];
  }

  function renderMatch() {
    if (!match) return;
    const { l, game: g } = match, m = match.data;
    matchTitle.textContent = l.label;
    let h = matchHead(m, g);
    if (match.phase === 'loading' && !m) {
      h += '<div class="card" aria-busy="true" style="padding:16px"><div class="sk" style="width:90%;height:14px"></div><div class="sk" style="width:70%;height:14px;margin-top:10px"></div><div class="sk" style="width:80%;height:14px;margin-top:10px"></div></div>';
    } else if (!m) {
      h += `<div class="notice" style="margin-top:12px"><h2>Match details unavailable</h2><p>Couldn’t reach ESPN for this game. Check your connection and try again.</p><div class="actions"><button data-action="retry-match">Try again</button></div></div>`;
    } else {
      const tabs = matchTabs(m.kind);
      h += `<div class="modes ${tabs.length === 4 ? 'four' : 'three'} mtabs" role="tablist" aria-label="Match">${tabs.map(([id, label]) => `<button class="seg" role="tab" data-mtab="${id}" aria-selected="${match.tab === id}">${label}</button>`).join('')}</div>`;
      h += match.tab === 'stats' ? matchStats(m) : match.tab === 'shots' ? matchShots(m) : match.tab === 'players' ? matchPlayers(m) : matchEvents(m);
      const info = [m.venue ? `${m.venue}${m.city ? `, ${m.city}` : ''}` : '', m.attendance ? `${m.attendance.toLocaleString('en-US')} watching` : '', m.state !== 'post' && m.tv.length ? `On ${m.tv.join(' · ')}` : ''].filter(Boolean);
      if (info.length) h += `<p class="minfo">${info.map(esc).join('<br>')}</p>`;
      if (match.error) h += '<p class="ai-note">Couldn’t refresh just now; this is the last update.</p>';
      const link = safeUrl(m.link) || safeUrl(g.link);
      if (link) h += `<a class="ai-open" href="${esc(link)}" target="_blank" rel="noopener">Open on ESPN</a>`;
    }
    const keep = matchBody.scrollTop;
    matchBody.innerHTML = h;
    matchBody.scrollTop = keep;
    const tabsEl = matchBody.querySelector('.mtabs');
    if (tabsEl) slide(tabsEl, tabsEl.querySelector('[aria-selected="true"]'), 'match-tabs', { jump: true });
  }

  async function loadMatch() {
    clearTimeout(matchTimer);
    if (!match) return;
    const run = ++matchRun, { l, game } = match;
    if (!match.data) { match.phase = 'loading'; renderMatch(); }
    try {
      const json = await espnGet(`/site/v2/sports/${l.path}/summary?event=${encodeURIComponent(game.id)}`);
      if (run !== matchRun || !matchOpen) return;
      const prev = match.data;
      match.data = normalizeMatch(json, l); match.error = false; match.phase = 'done';
      if (!prev && match.data.state === 'pre' && match.data.lineups.length && !match.tabPicked) match.tab = 'players';
    } catch (err) {
      if (run !== matchRun || !matchOpen) return;
      match.error = true; match.phase = match.data ? 'done' : 'error';
    }
    renderMatch();
    if (matchOpen && document.visibilityState === 'visible' && match.data && match.data.state === 'in') matchTimer = setTimeout(loadMatch, 45e3);
  }

  function openMatch(leagueId, id) {
    const l = (leagues || []).find(x => x.id === leagueId);
    const game = l && [...(scores[l.id] || []), ...(fixtures[l.id] || [])].find(g => String(g.id) === String(id));
    if (!l || !game || !matchKind(l)) return;
    match = { l, game, phase: 'loading', data: null, tab: 'events', tabPicked: false, shot: null, error: false };
    matchBody.scrollTop = 0;
    if (!matchOpen) {
      matchOpen = true;
      matchWrap.hidden = false;
      document.documentElement.classList.add('locked');
      requestAnimationFrame(() => requestAnimationFrame(() => matchWrap.classList.add('open')));
      matchSheetEl.focus({ preventScroll: true });
    }
    loadMatch();
  }

  function closeMatch() {
    if (!matchOpen) return;
    matchOpen = false; matchRun++;
    clearTimeout(matchTimer);
    matchWrap.classList.remove('open');
    document.documentElement.classList.remove('locked');
    const hide = () => { if (!matchOpen) matchWrap.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide(); else setTimeout(hide, 330);
  }

  const openFromRow = el => { const g = el.closest('[data-match]'); if (g) openMatch(g.dataset.mlg, g.dataset.match); return !!g; };
  feedEl.addEventListener('click', e => { if (e.target.closest('[data-match]') && openFromRow(e.target)) e.preventDefault(); });
  feedEl.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-match]')) { e.preventDefault(); openFromRow(e.target); } });
  matchWrap.addEventListener('click', e => {
    if (e.target.closest('[data-action="close-match"]')) return closeMatch();
    if (e.target.closest('[data-action="retry-match"]')) return loadMatch();
    const t = e.target.closest('[data-mtab]');
    if (t && match) { match.tab = t.dataset.mtab; match.tabPicked = true; renderMatch(); return; }
    const s = e.target.closest('[data-shot]');
    if (s && match) { match.shot = +s.dataset.shot === match.shot ? null : +s.dataset.shot; renderMatch(); }
  });
  matchWrap.addEventListener('keydown', e => {
    const s = (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-shot]');
    if (s && match) { e.preventDefault(); match.shot = +s.dataset.shot === match.shot ? null : +s.dataset.shot; renderMatch(); }
  });
  document.addEventListener('visibilitychange', () => { if (matchOpen && document.visibilityState === 'visible') loadMatch(); else clearTimeout(matchTimer); });

  function kickoff(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === new Date().toDateString()) return time;
    const soon = d.getTime() - Date.now() < 6 * 864e5;
    return `${d.toLocaleDateString('en-US', soon ? { weekday: 'short' } : { day: 'numeric', month: 'short' })}<br>${time}`;
  }

  // One game on one line: its time or clock on the left (where to watch, small, under it), then the two sides facing
  // each other across the score, or v (at, for the US leagues) before kick-off.
  function gameRow(g, l, timeOnly) {
    const decided = g.state === 'post' && (g.home.winner || g.away.winner);
    const stat = g.state === 'in' ? `<span class="live-dot" aria-hidden="true"></span>${esc(g.detail || 'Live')}`
      : g.state === 'post' ? esc(g.detail || 'FT') : timeOnly ? esc(new Date(g.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) : kickoff(g.start).replace('<br>', ' ');
    const crest = t => safeUrl(t.logo) ? `<img class="glogo" src="${esc(t.logo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '<span class="glogo"></span>';
    const score = t => g.state === 'pre' || t.score == null ? '' : esc(t.score);
    const [first, second] = l.homeFirst ? [g.home, g.away] : [g.away, g.home];
    const team = (t, side) => `<span class="gteam ${side}${t.winner ? ' win' : ''}">${side === 'b' ? crest(t) : ''}<span class="gname">${esc(t.short || t.name)}</span>${side === 'a' ? crest(t) : ''}</span>`;
    const mid = g.state === 'pre' || first.score == null ? `<span class="gmid vs">${l.homeFirst ? 'v' : 'at'}</span>`
      : `<span class="gmid"><span class="gscore${first.winner ? ' win' : ''}">${score(first)}</span><span class="gdash">–</span><span class="gscore${second.winner ? ' win' : ''}">${score(second)}</span></span>`;
    // Where to watch (US TV/streaming from ESPN), until the game is over.
    const tv = g.state !== 'post' && Array.isArray(g.tv) && g.tv.length
      ? `<span class="gtv" title="${esc(g.tv.join(' · '))}" aria-label="On ${esc(g.tv.join(', '))}">${esc(g.tv[0])}</span>` : '';
    const body = `<div class="gstat ${esc(g.state)}"><span class="gclock">${stat}</span>${tv}</div><div class="gteams">${team(first, 'a')}${mid}${team(second, 'b')}</div>`;
    const cls = `game ${esc(g.state)}${decided ? ' decided' : ''}`;
    // A football or rugby game opens its own page (see "match"); the other sports go to ESPN's.
    if (matchKind(l) && g.id) return `<div class="${cls} tap" role="button" tabindex="0" data-match="${esc(g.id)}" data-mlg="${esc(l.id)}" aria-label="${esc(`${g.home.short || g.home.name} v ${g.away.short || g.away.name}: match details`)}">${body}</div>`;
    return safeUrl(g.link) ? `<a class="${cls}" href="${esc(g.link)}" target="_blank" rel="noopener">${body}</a>` : `<div class="${cls}">${body}</div>`;
  }

  const STATE_ORDER = { in: 0, pre: 1, post: 2 };

  // Which league a pill shows. A league you picked stays while it has games;
  // otherwise the Premier League, or every league while a team filter is on
  // (a team plays in several), or every league if the Premier League is quiet.
  function leagueShown(which, secs) {
    const ids = secs.map(x => x.l.id), saved = pickedLeague[which];
    if (saved === LEAGUE_ALL || ids.includes(saved)) return saved;
    if (!pickList.length) return ids.includes(LEAGUE_HOME) ? LEAGUE_HOME : LEAGUE_ALL;
    // a sport picked: its main league (the Premier League, else the first pinned one: Premiership Rugby), as All starts on one
    if (barOn()) { const pin = secs.find(x => x.l.pin); return ids.includes(LEAGUE_HOME) ? LEAGUE_HOME : pin ? pin.l.id : LEAGUE_ALL; }
    return LEAGUE_ALL;
  }

  // The header of one block (Scores, Coming up): its name and a pill to pick the league.
  function blockHead(which, title, secs, shown) {
    const name = secs.length === 1 ? secs[0].l.label : shown === LEAGUE_ALL ? 'All leagues' : secs.find(x => x.l.id === shown).l.label;
    if (quickOn()) return `<div class="sect-head"><h3>${esc(title)}</h3></div>`;   // a team's page: every league it plays in, each under its name; nothing to pick
    if (secs.length < 2) return `<div class="sect-head"><h3>${esc(title)}</h3>${secs.length ? `<span class="fb-summary one">${esc(name)}</span>` : ''}</div>`;
    const count = x => which === 'scores' ? x.games.length : x.next.length;
    const row = (id, label, n, live) => `<button type="button" role="menuitem" data-league="${esc(id)}" data-for="${which}" aria-selected="${id === shown}">
        <span class="k">${live ? '<span class="live-dot" aria-hidden="true"></span>' : ''}${esc(label)}</span><span class="sub">${n}</span>${ICON.tick}</button>`;
    const total = secs.reduce((n, x) => n + count(x), 0);
    // Pinned leagues (leagues.json "pin") sit at the top, under All leagues; the rest follow, live ones first.
    const line = x => row(x.l.id, x.l.label, count(x), which === 'scores' && x.live);
    const pinned = secs.filter(x => x.l.pin), others = secs.filter(x => !x.l.pin);
    const list = pinned.map(line).join('') + (pinned.length && others.length ? '<hr>' : '') + others.map(line).join('');
    return `<div class="sect-head"><h3>${esc(title)}</h3>
      <div class="pillwrap">
        <button type="button" class="chip pill" data-menu-btn="${which}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(title)}: ${esc(name)}">${which === 'scores' && secs.some(x => x.live && (shown === LEAGUE_ALL || x.l.id === shown)) ? '<span class="live-dot" aria-hidden="true"></span>' : ''}<span class="lbl">${esc(name)}</span>${ICON.down}</button>
        <div class="pmenu" role="menu" data-menu="${which}" aria-label="${esc(title)} league" hidden>${row(LEAGUE_ALL, 'All leagues', total, false)}${list}</div>
      </div></div>`;
  }

  // Scores: today's games (live, then to come, then finished). With next (a team's page), Coming up too.
  function renderScores({ next: withComing = false } = {}) {
    if (!leagues || (scoresLoading && !allGames().length)) return skeleton();
    const now = Date.now();
    const secs = relevantLeagues()
      .map((l, i) => {
        const current = scores[l.id] || [];
        const games = current.filter(g => gameMatches(g, l))
          .sort((a, b) => (STATE_ORDER[a.state] ?? 1) - (STATE_ORDER[b.state] ?? 1) || (a.start || '').localeCompare(b.start || ''));
        // The next fixtures not already on today's scoreboard.
        const ids = new Set(current.map(g => g.id));
        const next = (fixtures[l.id] || []).filter(g => !ids.has(g.id) && Date.parse(g.start) > now && gameMatches(g, l));
        return { l, i, games, next, live: games.some(g => g.state === 'in') };
      })
      .sort((a, b) => (b.live - a.live) || (a.i - b.i));
    const withGames = secs.filter(x => x.games.length), withNext = withComing ? secs.filter(x => x.next.length) : [];
    const when = scoresAt ? ago(new Date(scoresAt).toISOString()) : '';
    const fixWhen = snap && withNext.length ? ago(snap.generatedAt) : '';
    const foot = `<p class="status">Scores from ESPN${when ? ` · updated ${esc(when.toLowerCase())}` : ''}${scoresSource === 'copy' ? ' · saved copy, ESPN unreachable just now' : ''}${fixWhen ? ` · fixtures checked ${esc(fixWhen.toLowerCase())}` : ''}</p>`;
    if (!withGames.length && !withNext.length) {
      if (!scoresAt) return notice('Scores unavailable', 'Couldn’t reach ESPN or the saved copy. Check your connection and try again.', '<button data-action="retry-scores">Try again</button>');
      if (focusLabel()) return notice(`No games for ${esc(focusLabel())}`, barOn() && !relevantLeagues().length ? 'Sports has its headlines, but no league of it to follow.' : withComing ? 'Nothing on now or in the next two weeks.' : 'Nothing on today.', focusBack('Show all leagues') + (withComing || !relevantLeagues().length ? '' : '<button class="secondary" data-go="fixtures">See fixtures</button>')) + foot;
      return pickList.length
        ? notice('No games for your filters', '', '<button data-action="reset-picks">Reset filters</button><button class="secondary" data-action="edit-picks">Edit filters</button>') + foot
        : notice('No games today', withComing ? '' : 'Fixtures has every game coming up.', withComing ? '' : '<button data-go="fixtures">See fixtures</button>') + foot;
    }

    // One block per question: what's on (Scores) and what's next (Coming up),
    // each showing one league until you pick another, or every league.
    const block = (which, title, list, cards) => {
      if (!list.length) return '';
      const shown = leagueShown(which, list);
      const chosen = shown === LEAGUE_ALL ? list : list.filter(x => x.l.id === shown);
      const body = chosen.map(x => `${shown === LEAGUE_ALL ? `<h4 class="lg-name">${esc(x.l.label)}</h4>` : ''}${cards(x, shown)}`).join('');
      return `<section class="sect">${blockHead(which, title, list, shown)}${body}</section>`;
    };
    const scoreCard = x => `<div class="card scores">${x.games.map(g => gameRow(g, x.l)).join('')}</div>`;
    // Coming up: a few a league, or a gameweek's worth of one league, with Show more.
    const nextCard = (x, shown) => {
      const single = shown !== LEAGUE_ALL, cap = single ? (nextMore ? 10 : 5) : (pickList.length ? 5 : 3);
      const rows = x.next.slice(0, cap);
      const more = single && !nextMore && x.next.length > cap ? `<button type="button" class="more" data-action="more-next">Show ${x.next.length - cap} more</button>` : '';
      return `<div class="card scores">${rows.map(g => gameRow(g, x.l)).join('')}${more}</div>`;
    };
    return (withGames.length ? block('scores', 'Scores', withGames, scoreCard)
        : `<section class="sect"><div class="sect-head"><h3>Scores</h3></div><p class="gnone">No games on right now.</p></section>`)
      + block('next', 'Coming up', withNext, nextCard) + foot;
  }

  function setLeague(which, id) {
    if (which === 'fixtures') {
      fixFilter = id; store.set('sports.fixtures.filter', id);
      openMenu = null;
      renderFeed();
      return;
    }
    if (which === 'table') {
      if (quickOn()) teamTable[quick] = id;
      else { tableLeague = id; store.set('sports.table.league', id); }
      openMenu = null;
      renderFeed();
      fetchTable();
      return;
    }
    pickedLeague[which] = id;
    store.set(which === 'scores' ? 'sports.scores.league' : 'sports.scores.next', id);
    nextMore = false;
    openMenu = null;
    renderFeed();
  }

  // A page, by name (a link, Ipsy): My teams, Scores, Fixtures, the table or News. (The Overview, and a link's
  // ?view=table, are named as they were.)
  const PAGE_OF = { teams: 'teams', scores: 'scores', overview: 'scores', fixtures: 'fixtures', table: 'tables', tables: 'tables', news: 'news' };
  function setMode(mode) {
    const to = PAGE_OF[mode] || 'scores';
    if (to !== view) { view = to; store.set('sports.view', view); fixDay = null; }
    render();
    keepBarInPlace();
    refreshSport();
  }

  // ---- data ----
  // One fetch at a time; a second call (Refresh, Ipsy) waits for the one under way.
  let loadP = null;
  function load() { return loadP || (loadP = fetchNews().finally(() => { loadP = null; })); }
  async function fetchNews() {
    loading = true;
    if (!data) renderFeed();
    try {
      const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next = await res.json();
      if (!next || !Array.isArray(next.stories)) throw new Error('Bad data');
      data = next;
      lastFetch = Date.now();
      store.set('sports.data', data);
    } catch (err) {
      console.warn('News update failed:', err);
    } finally {
      loading = false;
      render();
    }
  }

  async function loadCatalog() {
    try {
      const res = await fetch(CATALOG_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.json();
      catalog = buildCatalog(raw);
      store.set('sports.catalog', raw);
      catalogFailed = false;
      facts = new WeakMap();          // sports were unknown until now
      refreshPicks();
    } catch (err) {
      catalogFailed = true;
      console.warn('Sport list failed to load:', err);
    } finally {
      render();
      if (sheetOpen) renderSheet();
    }
  }

  // Bring the start of the new list (your teams) to just under the clock.
  function keepBarInPlace() {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;height:var(--inset-top);visibility:hidden';
    document.body.append(probe);
    const inset = probe.offsetHeight;
    probe.remove();
    const anchor = filterEl;
    const top = anchor.getBoundingClientRect().top + window.scrollY - inset - 8;
    if (window.scrollY > top) window.scrollTo({ top });
  }

  function select(id) {
    if (id === view) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    view = id;
    store.set('sports.view', view);
    fixDay = null;
    render();
    keepBarInPlace();
    if (view === 'fixtures' && savedPickList.length) refreshSport();   // the leagues you don't follow too
  }

  // ---- events ----
  viewBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (!viewMenu.hidden) return closeViewMenu();
    drawViewMenu(); viewMenu.hidden = false; viewBtn.setAttribute('aria-expanded', 'true');
    const on = viewMenu.querySelector('[aria-selected="true"]');
    if (on) on.scrollIntoView({ block: 'nearest' });
  });
  viewMenu.addEventListener('click', e => {
    if (e.target.closest('[data-action="edit-picks"]')) { closeViewMenu(); return openSheet(); }
    const b = e.target.closest('[data-view]');
    if (!b) return;
    closeViewMenu();
    select(b.dataset.view);
  });
  document.addEventListener('click', e => { if (!viewMenu.hidden && !e.target.closest('#viewMenu, #viewBtn')) closeViewMenu(); });
  document.addEventListener('click', e => { if (openMenu && !e.target.closest('.pillwrap')) setMenu(null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openMenu) { const b = document.querySelector(`[data-menu-btn="${openMenu}"]`); setMenu(null); if (b) b.focus(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !viewMenu.hidden) { closeViewMenu(); viewBtn.focus(); } });
  filterEl.addEventListener('click', e => {
    const mb = e.target.closest('[data-menu-btn]');
    if (mb) return setMenu(mb.dataset.menuBtn);
    if (e.target.closest('[data-quick-clear]')) { openMenu = null; return clearFocus(); }
    const sp = e.target.closest('[data-sport]');
    if (sp) { openMenu = null; return setSport(sp.dataset.sport); }
    const q = e.target.closest('[data-quick]');
    if (q) { openMenu = null; return setQuick(q.dataset.quick); }
    if (e.target.closest('[data-action="edit-picks"]')) { openMenu = null; syncMenus(); return openSheet(); }
    if (e.target.closest('[data-action="reset-picks"]')) { openMenu = null; syncMenus(); return resetFromResults(); }
  });
  feedEl.addEventListener('click', e => {
    if (e.target.closest('[data-action="retry"]')) return load();
    const go = e.target.closest('[data-go]');
    if (go) {
      if (go.dataset.for === 'fixtures' && go.dataset.league) { fixFilter = go.dataset.league; store.set('sports.fixtures.filter', fixFilter); fixStart = true; }
      return select(go.dataset.go);
    }
    const fd = e.target.closest('[data-fixday]');
    if (fd) return setFixDay(fd.dataset.fixday);
    if (e.target.closest('[data-action="retry-scores"]')) return fetchScores();
    if (e.target.closest('[data-action="retry-table"]')) { tableFailed.clear(); return fetchTable(); }
    const mb = e.target.closest('[data-menu-btn]');
    if (mb) return setMenu(mb.dataset.menuBtn);
    const lg = e.target.closest('[data-league]');
    if (lg) return setLeague(lg.dataset.for, lg.dataset.league);
    if (e.target.closest('[data-action="more-next"]')) { nextMore = true; return renderFeed(); }
    if (e.target.closest('[data-action="table-full"]')) { tableFull = !tableFull; store.set('sports.table.full', tableFull); return renderFeed(); }
    if (e.target.closest('[data-quick-clear]')) return clearFocus();
    const q = e.target.closest('[data-quick]');
    if (q) return setQuick(q.dataset.quick);
    if (e.target.closest('[data-action="edit-picks"]')) return openSheet();
    if (e.target.closest('[data-action="reset-picks"]')) return resetFromResults();
  });
  setBtn.addEventListener('click', openSetSheet);
  setWrap.addEventListener('click', e => { if (e.target.closest('[data-action="close-set"]')) closeSetSheet(); });

  segEl.addEventListener('click', e => {
    const b = e.target.closest('[data-seg]');
    if (!b || b.dataset.seg === sheetSeg) return;
    sheetSeg = b.dataset.seg;
    renderSheet(true);
  });
  sheetWrap.addEventListener('click', e => {
    if (e.target.closest('[data-action="close-sheet"]')) return closeSheet();
    if (e.target.closest('[data-action="reset-picks"]')) return setPicks([]);
    const add = e.target.closest('[data-add]');
    if (add) {
      const id = `kw:${add.dataset.add}`;
      if (!picks.includes(id)) setPicks([...picks, id]);
      return;
    }
    const b = e.target.closest('[data-pick]');
    if (b) {
      const id = b.dataset.pick;
      setPicks(picks.includes(id) ? picks.filter(x => x !== id) : [...picks, id]);
    }
  });
  searchEl.addEventListener('input', () => renderSheet(true));
  searchEl.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const add = sheetBody.querySelector('[data-add]');
    const hits = sheetBody.querySelectorAll('[data-pick]');
    if (add) add.click(); else if (hits.length === 1) hits[0].click();
    searchEl.blur();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.querySelector('.ipsy-wrap:not([hidden])')) return;   // Escape puts Ipsy's chat away first
    if (e.key === 'Escape' && sheetOpen) closeSheet();
    if (e.key === 'Escape' && aiOpen) closeAi();
    if (e.key === 'Escape' && matchOpen) closeMatch();
    if (e.key === 'Escape' && setOpen) closeSetSheet();
  });

  // Broken or refused images: try the original, then drop the frame.
  feedEl.addEventListener('error', e => {
    const im = e.target;
    if (im.tagName !== 'IMG') return;
    if (im.classList.contains('glogo')) { im.style.visibility = 'hidden'; return; }
    if (im.dataset.fallback) { im.src = im.dataset.fallback; delete im.dataset.fallback; return; }
    const frame = im.closest('.thumb, .img');
    if (frame) frame.remove();
  }, true);

  // Swipe left/right on the page to move between the views.
  let sx = 0, sy = 0, st = 0;
  feedEl.addEventListener('touchstart', e => {
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now();
  }, { passive: true });
  feedEl.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (sx < 24 || sx > window.innerWidth - 24) return;           // leave edge swipes to the OS
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - st > 600) return;
    if (e.target.closest && e.target.closest('.tscroll, .teamchips, .daystrip')) return;   // a wide table scrolls sideways itself, and so do the days
    const ids = VIEWS.map(v => v.id);
    const i = ids.indexOf(view) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < ids.length) select(ids[i]);
  }, { passive: true });

  // Redraw when the date changes (Today and Tomorrow in Fixtures, a kick-off's day): at midnight
  // if the app is open, or on coming back to it on a later day.
  let shownDay = dayKey(new Date());
  function redrawIfNewDay() {
    if (dayKey(new Date()) === shownDay) return;
    shownDay = dayKey(new Date());
    $('today').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
    render();
  }
  (function atMidnight() {
    const next = new Date(); next.setHours(24, 0, 1, 0);
    setTimeout(() => { redrawIfNewDay(); atMidnight(); }, next - Date.now());
  })();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') redrawIfNewDay();
    if (document.visibilityState === 'visible' && Date.now() - lastFetch > STALE_MS) load();
    if (document.visibilityState === 'visible') refreshSport();
    else clearTimeout(scoresTimer);
  });

  $('today').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });

  // Opened from Calendar's Sports layer or a link: ?view=teams|scores|fixtures|table|news opens that page (this open only,
  // not remembered), and ?league=<id>&game=<id> that game's own page over Scores, once the fixtures are read.
  // (?sport=scores is the old link from News' days.)
  const link = new URLSearchParams(location.search), want = link.get('view') || (link.get('sport') === 'scores' ? 'scores' : '');
  if (PAGE_OF[want]) view = PAGE_OF[want];
  if (link.get('game')) view = 'scores';
  // Last copy of the sport list first, so picks apply from the first frame.
  try { const raw = store.get('sports.catalog'); if (raw) catalog = buildCatalog(raw); } catch {}
  refreshPicks();
  render();
  load();
  const catalogP = loadCatalog(), leaguesP = loadLeagues();
  if (link.get('league') && link.get('game')) leaguesP.then(() => getSnapshot(15 * 60e3)).then(() => openMatch(link.get('league'), link.get('game')));
  // Calendar's layer, on every open: once the lists are read and the page has loaded (welcome.js, deferred, gives AllisonOS.layer)
  Promise.all([catalogP, leaguesP, new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r))]).then(shareCalSoon);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // Ipsy (../home/ipsy.js), the helper you chat with: its tools (ipsy-tools.js) read these same scores, fixtures,
  // tables and headlines, summarize through the same route, and change only what you can change here (the teams
  // you follow, the one-tap team), each with Undo. Claude answers through functions/sports/api (ipsy).
  if (window.AllisonOS && window.AllisonOS.ipsy && window.SportsIpsy) {
    // What's on screen, for Ipsy's note on each question.
    const screen = () => {
      if (aiOpen && ai) return 'the summary of the story "' + ai.title + '"' + (ai.source ? ' (' + ai.source + ')' : '');
      if (matchOpen && match) return 'the match page for ' + (match.game.home.name || '?') + ' v ' + (match.game.away.name || '?') + ' (' + match.l.label + ')';
      if (sheetOpen) return 'the filters panel (sports and teams)';
      const q = quickTeam(), b = barSport(), who = q ? ', ' + q.label + '’s page' : b ? ', ' + b.label + ' only' : '';
      if (view === 'fixtures') { const s = fixtureScope(); return 'the Fixtures page' + who + (s.league ? ' (' + s.league.label + ')' : s.key === FIX_TEAMS ? ' (My teams)' : s.key === FIX_MINE ? ' (your filters)' : ''); }
      if (view === 'news') return 'the News page' + who;
      if (view === 'teams') return quickTeam() ? quickTeam().label + '’s page (its games, table and news)' : 'the My teams page';
      if (view === 'tables') { const l = tableLeagueNow(); return 'the Tables page' + who + (l ? ' (' + l.label + ')' : ''); }
      return 'the Scores page' + who;
    };
    // A sheet of Sports' own stays dimmed (html.locked) while it's open, even after Ipsy's chat closes over it.
    const sheetUp = () => aiOpen || matchOpen || sheetOpen || setOpen;
    new MutationObserver(() => { if (sheetUp() && !document.documentElement.classList.contains('locked')) document.documentElement.classList.add('locked'); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.AllisonOS.ipsy.mount({
      app: 'sports', name: 'Sports', endpoint: '../sports/api/ipsy', headers: { 'X-Sports': '1' },
      ...window.SportsIpsy({
        get data() { return data; }, load, storiesFor, safeUrl, ago,
        get view() { return view; },
        summarize: url => aiCall('summarize', { url }), aiSay, openAi,
        ready: () => Promise.all([catalogP, leaguesP]),
        get leagues() { return leagues || []; }, get scores() { return scores; }, get fixtures() { return fixtures; },
        get scoresAt() { return scoresAt; }, get scoresSource() { return scoresSource; },
        fetchBoards, loadSnapshot, getSnapshot, get snapAt() { return snap ? Date.parse(snap.generatedAt) || 0 : 0; },
        relevantLeagues, gameMatches, sameTeam, hasPage: l => !!matchKind(l), loadTable, followed,
        setMode, setLeague, openMatch,
        get catalog() { return catalog; }, get picks() { return picks; }, pickEntry, setPicks,
        get quick() { return quick; }, quickTeam, setQuick, barSport, setSport, clearFocus,
        screen,
      }),
    });
  }

  // For the tests (sports/scripts/app-test.mjs) only.
  window.__sports = { shared: () => shared, fixtureItems, fixtureDays };
})();
