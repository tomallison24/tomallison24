// news's own script, moved out of index.html so the page's
// Content-Security-Policy can allow only this site's own files (script-src 'self').
// Two designs, picked in Settings > Design: Vintage (the default) and Standard
// (Sea glass), kept on this phone (../home/design.js, as in Clock).
(() => {
  'use strict';

  // News' own files and route (functions/news/api), named from the site root's side so they are the
  // same from the old News Vintage address, which opens this same app (../home/design.js): the
  // headlines are published once, under /news/data/ (.github/workflows/news.yml).
  // Sport was a topic here until aOS 2.4; it is an app of its own now, Sports (../sports/), and an old link to
  // News' scores goes there.
  if (new URLSearchParams(location.search).get('sport')) { location.replace('../sports/' + location.search); return; }
  const HOME = '../news/';
  const DATA_URL = HOME + 'data/news.json';
  const API = HOME + 'api/';
  const STALE_MS = 10 * 60 * 1000;          // refetch on return after this long
  const LATEST = { id: 'latest', label: 'Latest' };
  const LATEST_PER_TOPIC = 50;              // no one topic can crowd out Latest
  const GONE = new Set(['sport']);          // Sport is its own app now: a copy of the headlines saved before then still lists it
  const DEFAULT_TOPICS = [
    { id: 'uk', label: 'UK' }, { id: 'world', label: 'World' }, { id: 'us', label: 'US' },
    { id: 'business', label: 'Business' }, { id: 'tech', label: 'Tech' }, { id: 'ai', label: 'AI' },
    { id: 'science', label: 'Science' }, { id: 'stemcells', label: 'Stem cells' },
  ];
  // The dot before a story's source: in Vintage the Retro colours (--tc-*, set for light and dark by
  // index.html's Vintage block), in Standard these.
  const TOPIC_COLOURS = {
    uk: 'var(--tc-uk, #FF453A)', world: 'var(--tc-world, #30B0C7)', us: 'var(--tc-us, #0A84FF)', business: 'var(--tc-business, #FF9F0A)',
    tech: 'var(--tc-tech, #5E5CE6)', ai: 'var(--tc-ai, #BF5AF2)', science: 'var(--tc-science, #30D158)', stemcells: 'var(--tc-stemcells, #FF2D92)',
  };
  const ICON = {
    sliders: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.8 7.2h9.4M17.8 7.2h2.4M3.8 16.8h2.4M10.8 16.8h9.4"/><circle cx="15.5" cy="7.2" r="2.3"/><circle cx="8.5" cy="16.8" r="2.3"/></svg>',
    tick: '<svg class="i bold tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 12.6l4.4 4.4 9.2-9.6"/></svg>',
    x: '<svg class="i bold" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    chev: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(180deg)"><path fill="currentColor" d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>',
  };
  // The topic picker's icons, one per topic, filled like Home's (Material Design Icons); any other topic gets a tag.
  const topicSvg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  const TOPIC_ICONS = {
    latest: topicSvg('M4 7V19H19V21H4C2 21 2 19 2 19V7H4M21 5V15H8V5H21M21.3 3H7.7C6.76 3 6 3.7 6 4.55V15.45C6 16.31 6.76 17 7.7 17H21.3C22.24 17 23 16.31 23 15.45V4.55C23 3.7 22.24 3 21.3 3M9 6H12V11H9V6M20 14H9V12H20V14M20 8H14V6H20V8M20 11H14V9H20V11Z'),
    uk: topicSvg('M12 8L15 13.2L18 10.5L17.3 14H6.7L6 10.5L9 13.2L12 8M12 4L8.5 10L3 5L5 16H19L21 5L15.5 10L12 4M19 18H5V19C5 19.6 5.4 20 6 20H18C18.6 20 19 19.6 19 19V18Z'),
    world: topicSvg('M17.9,17.39C17.64,16.59 16.89,16 16,16H15V13A1,1 0 0,0 14,12H8V10H10A1,1 0 0,0 11,9V7H13A2,2 0 0,0 15,5V4.59C17.93,5.77 20,8.64 20,12C20,14.08 19.2,15.97 17.9,17.39M11,19.93C7.05,19.44 4,16.08 4,12C4,11.38 4.08,10.78 4.21,10.21L9,15V16A2,2 0 0,0 11,18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z'),
    us: topicSvg('M6.5,10H4.5V17H6.5V10M12.5,10H10.5V17H12.5V10M21,19H2V21H21V19M18.5,10H16.5V17H18.5V10M11.5,3.26L16.71,6H6.29L11.5,3.26M11.5,1L2,6V8H21V6L11.5,1Z'),
    business: topicSvg('M20,6C20.58,6 21.05,6.2 21.42,6.59C21.8,7 22,7.45 22,8V19C22,19.55 21.8,20 21.42,20.41C21.05,20.8 20.58,21 20,21H4C3.42,21 2.95,20.8 2.58,20.41C2.2,20 2,19.55 2,19V8C2,7.45 2.2,7 2.58,6.59C2.95,6.2 3.42,6 4,6H8V4C8,3.42 8.2,2.95 8.58,2.58C8.95,2.2 9.42,2 10,2H14C14.58,2 15.05,2.2 15.42,2.58C15.8,2.95 16,3.42 16,4V6H20M4,8V19H20V8H4M14,6V4H10V6H14Z'),
    tech: topicSvg('M6,4H18V5H21V7H18V9H21V11H18V13H21V15H18V17H21V19H18V20H6V19H3V17H6V15H3V13H6V11H3V9H6V7H3V5H6V4M11,15V18H12V15H11M13,15V18H14V15H13M15,15V18H16V15H15Z'),
    ai: topicSvg('M9 4L11.5 9.5L17 12L11.5 14.5L9 20L6.5 14.5L1 12L6.5 9.5L9 4M9 8.83L8 11L5.83 12L8 13L9 15.17L10 13L12.17 12L10 11L9 8.83M19 9L17.74 6.26L15 5L17.74 3.75L19 1L20.25 3.75L23 5L20.25 6.26L19 9M19 23L17.74 20.26L15 19L17.74 17.75L19 15L20.25 17.75L23 19L20.25 20.26L19 23Z'),
    science: topicSvg('M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6M13,16L14.34,14.66L16.27,18H7.73L10.39,13.39L13,16M12.5,12A0.5,0.5 0 0,1 13,12.5A0.5,0.5 0 0,1 12.5,13A0.5,0.5 0 0,1 12,12.5A0.5,0.5 0 0,1 12.5,12Z'),
    stemcells: topicSvg('M4,2H6V4C6,5.44 6.68,6.61 7.88,7.78C8.74,8.61 9.89,9.41 11.09,10.2L9.26,11.39C8.27,10.72 7.31,10 6.5,9.21C5.07,7.82 4,6.1 4,4V2M18,2H20V4C20,6.1 18.93,7.82 17.5,9.21C16.09,10.59 14.29,11.73 12.54,12.84C10.79,13.96 9.09,15.05 7.88,16.22C6.68,17.39 6,18.56 6,20V22H4V20C4,17.9 5.07,16.18 6.5,14.79C7.91,13.41 9.71,12.27 11.46,11.16C13.21,10.04 14.91,8.95 16.12,7.78C17.32,6.61 18,5.44 18,4V2M14.74,12.61C15.73,13.28 16.69,14 17.5,14.79C18.93,16.18 20,17.9 20,20V22H18V20C18,18.56 17.32,17.39 16.12,16.22C15.26,15.39 14.11,14.59 12.91,13.8L14.74,12.61M7,3H17V4L16.94,4.5H7.06L7,4V3M7.68,6H16.32C16.08,6.34 15.8,6.69 15.42,7.06L14.91,7.5H9.07L8.58,7.06C8.2,6.69 7.92,6.34 7.68,6M9.09,16.5H14.93L15.42,16.94C15.8,17.31 16.08,17.66 16.32,18H7.68C7.92,17.66 8.2,17.31 8.58,16.94L9.09,16.5M7.06,19.5H16.94L17,20V21H7V20L7.06,19.5Z'),
  };
  const topicIcon = id => TOPIC_ICONS[id] || topicSvg('M21.41 11.58L12.41 2.58A2 2 0 0 0 11 2H4A2 2 0 0 0 2 4V11A2 2 0 0 0 2.59 12.42L11.59 21.42A2 2 0 0 0 13 22A2 2 0 0 0 14.41 21.41L21.41 14.41A2 2 0 0 0 22 13A2 2 0 0 0 21.41 11.58M13 20L4 11V4H11L20 13M6.5 5A1.5 1.5 0 1 1 5 6.5A1.5 1.5 0 0 1 6.5 5Z');

  const $ = id => document.getElementById(id);
  const feedEl = $('feed'), filterEl = $('filterbar'), refreshBtn = $('refresh');
  const viewBtn = $('viewBtn'), viewMenu = $('viewMenu');
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  let data = store.get('news.data');
  let topic = store.get('news.topic') || LATEST.id;
  let loading = false;
  let lastFetch = 0;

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

  // Tabs run A to Z after Latest, whatever order the data lists them in.
  function topics() {
    const list = (data && Array.isArray(data.topics) && data.topics.length) ? data.topics : DEFAULT_TOPICS;
    return list.filter(t => !GONE.has(t.id)).sort((a, b) => a.label.localeCompare(b.label, 'en-US'));
  }
  function topicLabel(id) { return (topics().find(t => t.id === id) || {}).label || id; }
  // Newest first on every tab, whatever order the data lists them in.
  function topicStories(id) { return (data && Array.isArray(data.stories)) ? data.stories.filter(s => s.topic === id).sort(byTime) : []; }

  function storiesFor(id) {
    if (id !== LATEST.id) return hasFilters(id) ? filteredStories(id) : topicStories(id);
    const seen = new Set();
    return topics()
      .flatMap(t => topicStories(t.id).slice(0, LATEST_PER_TOPIC))
      .filter(s => !seen.has(s.id) && seen.add(s.id))
      .sort(byTime)
      .slice(0, 80);
  }

  // "New" tag: on topics with "newTag" in feeds.json (Stem cells), stories
  // published on today's date (a day-only date counts as that date),
  // wherever they show. Gone once the day is.
  function isToday(iso, now = new Date()) {
    if (!iso) return false;
    return (dateOnly(iso) ? iso.slice(0, 10) : dayKey(new Date(iso))) === dayKey(now);
  }
  const tagsNew = s => !!(data?.topics || []).find(t => t.id === s.topic)?.newTag && isToday(s.published);

  function meta(s, showTopic) {
    const parts = [];
    if (tagsNew(s)) parts.push('<span class="new">New</span>');
    if (showTopic) parts.push(`<span class="dot" style="background:${TOPIC_COLOURS[s.topic] || 'var(--muted)'}"></span><span>${esc(topicLabel(s.topic))}</span>`);
    parts.push(`<span translate="no">${esc(s.source)}</span>`);
    const when = ago(s.published);
    if (when) parts.push(`<span>${esc(when)}</span>`);
    // No dot between the tag and what follows.
    const html = parts[0]?.startsWith('<span class="new">') ? parts[0] + ' ' + parts.slice(1).join('<span class="sep">·</span>') : parts.join('<span class="sep">·</span>');
    // The sparkle summarises the story (see "Summaries"); it sits inside the story's link, so a tap on it is caught before the link opens.
    const sum = safeUrl(s.url) ? `<span class="sum-btn" role="button" tabindex="0" data-sum="${esc(safeUrl(s.url))}" aria-label="Summarize: ${esc(s.title)}">${TOPIC_ICONS.ai}</span>` : '';
    return `<div class="meta">${html}${sum}</div>`;
  }

  // ---- switches with a sliding glass thumb: the shared AllisonOS one (home/slide.js) ----
  // Called after each redraw; a label newly chosen gets .ink (see the CSS).
  const slide = (window.AllisonOS && window.AllisonOS.slide) || (() => {});
  // Stem cells' bar: the time range.
  function slideBar(jump) {
    const modes = filterEl.querySelector('.modes');
    if (modes) slide(modes, modes.querySelector('[aria-selected="true"]'), `modes:${topic}`, { jump });
  }
  window.addEventListener('resize', () => slideBar(true));
  // Futura (Vintage) and the system font (Standard) are different widths: the thumbs are measured again.
  window.addEventListener('aos:design', () => requestAnimationFrame(() => slideBar(true)));

  // ---- render ----
  // The topic picker: the pill shows the chosen topic, the menu lists them all.
  function renderTabs() {
    const list = [LATEST, ...topics()];
    if (!list.some(t => t.id === topic)) topic = LATEST.id;
    const now = list.find(t => t.id === topic);
    $('vbName').textContent = now.label;
    if ($('vbIcon').dataset.t !== now.id) { $('vbIcon').dataset.t = now.id; $('vbIcon').innerHTML = topicIcon(now.id); }
    if (!viewBtn.querySelector('.vb-chev svg')) viewBtn.querySelector('.vb-chev').innerHTML = ICON.chev;
    if (!viewMenu.hidden) drawViewMenu();
  }
  function drawViewMenu() {
    viewMenu.innerHTML = [LATEST, ...topics()].map(t =>
      `<button type="button" role="option" data-topic="${esc(t.id)}" aria-selected="${t.id === topic}">
        <span class="ic">${topicIcon(t.id)}</span><span class="k">${esc(t.label)}</span><span class="tick">${ICON.tick}</span></button>`).join('');
  }
  function closeViewMenu() { viewMenu.hidden = true; viewBtn.setAttribute('aria-expanded', 'false'); }

  // A topic with its own filters (Stem cells): the time range and the sources, in a bar under the title.
  function renderFilterbar() {
    filterEl.hidden = !hasFilters(topic);
    if (filterEl.hidden) return;
    filterEl.setAttribute('aria-label', `${topicLabel(topic)} filters`);
    renderListFilters();
  }

  function renderFeed() {
    if (!data) { feedEl.innerHTML = loading ? skeleton() : notice('No stories yet', 'Couldn’t reach the news service. Check your connection and try again.', '<button data-action="retry">Try again</button>'); return; }

    const isLatest = topic === LATEST.id;
    const stories = storiesFor(topic);
    if (!stories.length) {
      if (hasFilters(topic) && filtersOn(topic)) {
        feedEl.innerHTML = notice('Nothing matches your filters', '',
          '<button data-action="reset-list-filters">Show everything</button>') + status();
        return;
      }
      feedEl.innerHTML = notice('Nothing here right now', '', '<button data-action="retry">Try again</button>') + status();
      return;
    }

    feedEl.innerHTML = storiesHtml(stories, isLatest) + status();
  }

  // Lead: the newest story, shown large when it has a picture. Only the
  // newest, so the list stays strictly newest first.
  function storiesHtml(stories, isLatest) {
    const lead = safeUrl(stories[0].image) ? stories[0] : null;
    const rest = lead ? stories.slice(1) : stories;
    let html = '';
    if (lead) {
      html += `<a class="lead" href="${esc(safeUrl(lead.url))}" target="_blank" rel="noopener">
        <div class="img">${img(lead.image, '', true)}</div>
        <div class="body">${meta(lead, isLatest)}<h2 translate="no">${esc(lead.title)}</h2>${lead.summary ? `<p translate="no">${esc(lead.summary)}</p>` : ''}</div>
      </a>`;
    }
    if (rest.length) {
      html += `<div class="list">${rest.map(s => `
        <a class="row" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">
          <div class="text">${meta(s, isLatest)}<h3 translate="no">${esc(s.title)}</h3></div>
          ${safeUrl(s.image) ? `<div class="thumb">${img(s.image, '', false)}</div>` : ''}
        </a>`).join('')}</div>`;
    }
    return html;
  }

  function status() {
    if (!data) return '';
    const sources = [...new Set((data.feeds || []).filter(f => f.ok).map(f => String(f.source || '').replace(/ News$/, '')).filter(Boolean))];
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

  // ---- source and time filters: topics with "filters" in feeds.json (Stem cells) ----
  // Newest first always; the bar narrows the list to some sources and/or a
  // time range. Saved on this device, per topic.
  const WINDOWS = [[0, 'All'], [1, 'Today'], [7, '7 days'], [30, '30 days']];
  let listFilters = store.get('news.filters') || {};
  const hasFilters = id => !!topics().find(t => t.id === id)?.filters;
  function filtersOf(id) {
    const f = listFilters[id] || {};
    return {
      sources: Array.isArray(f.sources) ? f.sources.filter(x => typeof x === 'string') : [],
      days: WINDOWS.some(([d]) => d === f.days) ? f.days : 0,
    };
  }
  const filtersOn = id => { const f = filtersOf(id); return !!(f.sources.length || f.days); };
  // Sources match whatever the capitals: Europe PMC writes "Stem cell reports".
  const sourceKey = s => String(s.source || '').trim().toLowerCase();
  // Today, or today and the days before it, by calendar date (a day-only
  // journal date counts as that date, as for the New tag).
  function withinDays(s, days) {
    if (!days) return true;
    if (!s.published || Number.isNaN(new Date(s.published).getTime())) return false;
    const from = new Date(); from.setDate(from.getDate() - (days - 1));
    const day = dateOnly(s.published) ? s.published.slice(0, 10) : dayKey(new Date(s.published));
    return day >= dayKey(from);
  }
  function filteredStories(id) {
    const { sources, days } = filtersOf(id);
    return topicStories(id)
      .filter(s => (!sources.length || sources.includes(sourceKey(s))) && withinDays(s, days))
      .sort(byTime);
  }
  // Every source in the topic, with how many stories it has in the chosen
  // time range; most first. Its name as written with the most capitals.
  function sourceList(id) {
    const { sources, days } = filtersOf(id);
    const all = new Map();
    for (const s of topicStories(id)) {
      const k = sourceKey(s);
      if (!k) continue;
      const e = all.get(k) || { key: k, names: [], n: 0 };
      e.names.push(String(s.source).trim());
      if (withinDays(s, days)) e.n++;
      all.set(k, e);
    }
    for (const k of sources) if (!all.has(k)) all.set(k, { key: k, names: [k], n: 0 });
    const caps = n => (n.match(/[A-Z]/g) || []).length;
    return [...all.values()]
      .map(e => ({ key: e.key, n: e.n, label: e.names.sort((a, b) => caps(b) - caps(a))[0] }))
      .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'en-US'));
  }

  function renderListFilters() {
    const { sources, days } = filtersOf(topic);
    const names = sourceList(topic).filter(e => sources.includes(e.key)).map(e => e.label);
    const windows = `<div class="modes four" role="tablist" aria-label="How recent">${WINDOWS.map(([d, label]) =>
      `<button class="seg" role="tab" data-days="${d}" aria-selected="${d === days}">${label}</button>`).join('')}</div>`;
    const chip = sources.length
      ? `<button class="chip" data-action="edit-sources" aria-label="Sources, ${sources.length} chosen">${ICON.sliders}Sources<span class="n">${sources.length}</span></button>
         <button class="chip icon" data-action="reset-sources" aria-label="Show all sources">${ICON.x}</button>
         <span class="fb-summary" translate="no">${esc(names.join(', '))}</span>`
      : `<button class="chip" data-action="edit-sources">${ICON.sliders}All sources</button>`;
    filterEl.innerHTML = windows + `<div class="fb-row">${chip}</div>`;
    slideBar();
  }

  function setListFilters(id, next) {
    listFilters = { ...listFilters, [id]: { ...filtersOf(id), ...next } };
    store.set('news.filters', listFilters);
    if (srcOpen) { renderSrcSheet(); return; }
    renderFilterbar();
    renderFeed();
    keepBarInPlace();
  }

  // ---- Settings, as in every app (../home/settings.js): Design, and Ipsy (Use Claude in News), at once and just on this phone ----
  // ../home/design.js draws the Design rows (the same in every app) and keeps the choice; nothing to save; settings.js turns Claude.
  const setWrap = $('set-sheet'), setSheetEl = setWrap.querySelector('.sheet'), setBody = $('set-body'), setBtn = $('setBtn');
  let setOpen = false, setReturn = null;
  if (window.aosDesign) {
    const S = AllisonOS.settings;
    setBody.innerHTML = S.section('Design', S.raw(aosDesign.picker(), { id: 'set-design' })) + S.section('AI helper', S.claude('news'));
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

  const srcWrap = $('src-sheet'), srcSheetEl = srcWrap.querySelector('.sheet'), srcBody = $('src-body');
  const srcSearch = $('src-search'), srcReset = $('src-reset'), srcShow = $('src-show');
  let srcOpen = false;

  function renderSrcSheet(resetScroll) {
    const { sources, days } = filtersOf(topic);
    const q = srcSearch.value.trim().toLowerCase();
    const rows = sourceList(topic).filter(e => !q || e.label.toLowerCase().includes(q)).map(e =>
      `<button class="opt" data-source="${esc(e.key)}" aria-pressed="${sources.includes(e.key)}">
        <span class="label" translate="no">${esc(e.label)}<span class="sub"> · ${e.n}</span></span>${ICON.tick}</button>`);
    const range = (WINDOWS.find(([d]) => d === days) || WINDOWS[0])[1];
    const title = days ? `Stories: ${range.toLowerCase() === 'today' ? 'today' : `last ${range}`}` : 'Stories on this tab';
    const scroll = srcBody.scrollTop;
    srcBody.innerHTML = rows.length ? section(title, rows) : '<p class="sheet-note">No source by that name.</p>';
    srcBody.scrollTop = resetScroll ? 0 : scroll;
    srcReset.disabled = !sources.length;
    const n = filteredStories(topic).length;
    srcShow.textContent = !sources.length ? 'Show all sources' : n ? `Show ${n} ${n === 1 ? 'story' : 'stories'}` : 'Done';
  }

  function openSrcSheet() {
    if (srcOpen) return;
    srcOpen = true;
    srcSearch.value = '';
    renderSrcSheet(true);
    srcWrap.hidden = false;
    document.documentElement.classList.add('locked');
    requestAnimationFrame(() => requestAnimationFrame(() => srcWrap.classList.add('open')));
    srcSheetEl.focus({ preventScroll: true });
  }

  function closeSrcSheet() {
    if (!srcOpen) return;
    srcOpen = false;
    srcWrap.classList.remove('open');
    document.documentElement.classList.remove('locked');
    const hide = () => { if (!srcOpen) srcWrap.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) hide(); else setTimeout(hide, 330);
    renderFilterbar();
    renderFeed();
    keepBarInPlace();
    const back = filterEl.querySelector('[data-action="edit-sources"]');
    if (back) back.focus({ preventScroll: true });
  }

  // ---- summaries: Claude's two-sentence summary, key takeaways and questions about one story ----
  // The server (functions/news/api) reads the story's page and asks Claude; the app only
  // sends the story's address, which must be one of the published headlines.
  const aiWrap = $('ai-sheet'), aiSheetEl = aiWrap.querySelector('.sheet'), aiBody = $('ai-body');
  const aiAsk = $('ai-ask'), aiInput = $('ai-input'), aiSend = $('ai-send');
  let aiOpen = false, aiRun = 0, ai = null;     // ai: { url, title, source, phase: 'loading' | 'done' | 'error', sum, error, qa: [{ q, a, wait, error }] }
  const AI_SAY = {
    'no-ai': 'Summaries need the owner to add Anthropic’s key first (see News’ README).',
    'ai-off': 'Claude is turned off for News on this phone (Settings, AI helper), so there are no summaries.',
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
    const opts = { method: 'POST', cache: 'no-store', headers: { 'X-News': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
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

  function section(title, rows) {
    return rows.length ? `<div class="sect">${title ? `<h3>${esc(title)}</h3>` : ''}<div class="card">${rows.join('')}</div></div>` : '';
  }

  // ---- data ----
  // One fetch at a time; a second call (Refresh, Ipsy) waits for the one under way.
  let loadP = null;
  function load() { return loadP || (loadP = fetchNews().finally(() => { loadP = null; })); }
  async function fetchNews() {
    loading = true;
    refreshBtn.classList.add('spinning');
    if (!data) renderFeed();
    try {
      const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next = await res.json();
      if (!next || !Array.isArray(next.stories)) throw new Error('Bad data');
      data = next;
      lastFetch = Date.now();
      store.set('news.data', data);
    } catch (err) {
      console.warn('News update failed:', err);
    } finally {
      loading = false;
      refreshBtn.classList.remove('spinning');
      render();
    }
  }

  // Bring the start of the new list (or Stem cells' controls) to just under the clock.
  function keepBarInPlace() {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;height:var(--inset-top);visibility:hidden';
    document.body.append(probe);
    const inset = probe.offsetHeight;
    probe.remove();
    const anchor = !filterEl.hidden ? filterEl : feedEl;
    const top = anchor.getBoundingClientRect().top + window.scrollY - inset - 8;
    if (window.scrollY > top) window.scrollTo({ top });
  }

  function select(id) {
    if (id === topic) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    topic = id;
    store.set('news.topic', topic);
    render();
    keepBarInPlace();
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
    const b = e.target.closest('[data-topic]');
    if (!b) return;
    closeViewMenu();
    select(b.dataset.topic);
  });
  document.addEventListener('click', e => { if (!viewMenu.hidden && !e.target.closest('#viewMenu, #viewBtn')) closeViewMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !viewMenu.hidden) { closeViewMenu(); viewBtn.focus(); } });
  filterEl.addEventListener('click', e => {
    const d = e.target.closest('[data-days]');
    if (d) return setListFilters(topic, { days: Number(d.dataset.days) });
    if (e.target.closest('[data-action="edit-sources"]')) return openSrcSheet();
    if (e.target.closest('[data-action="reset-sources"]')) return setListFilters(topic, { sources: [] });
  });
  feedEl.addEventListener('click', e => {
    if (e.target.closest('[data-action="retry"]')) return load();
    if (e.target.closest('[data-action="reset-list-filters"]')) return setListFilters(topic, { sources: [], days: 0 });
  });
  refreshBtn.addEventListener('click', load);
  setBtn.addEventListener('click', openSetSheet);
  setWrap.addEventListener('click', e => { if (e.target.closest('[data-action="close-set"]')) closeSetSheet(); });

  srcWrap.addEventListener('click', e => {
    if (e.target.closest('[data-action="close-src"]')) return closeSrcSheet();
    if (e.target.closest('[data-action="src-reset"]')) return setListFilters(topic, { sources: [] });
    const b = e.target.closest('[data-source]');
    if (!b) return;
    const k = b.dataset.source, { sources } = filtersOf(topic);
    setListFilters(topic, { sources: sources.includes(k) ? sources.filter(x => x !== k) : [...sources, k] });
  });
  srcSearch.addEventListener('input', () => renderSrcSheet(true));
  srcSearch.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); srcSearch.blur(); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.querySelector('.ipsy-wrap:not([hidden])')) return;   // Escape puts Ipsy's chat away first
    if (e.key === 'Escape' && srcOpen) closeSrcSheet();
    if (e.key === 'Escape' && aiOpen) closeAi();
    if (e.key === 'Escape' && setOpen) closeSetSheet();
  });

  // Broken or refused images: try the original, then drop the frame.
  feedEl.addEventListener('error', e => {
    const im = e.target;
    if (im.tagName !== 'IMG') return;
    if (im.dataset.fallback) { im.src = im.dataset.fallback; delete im.dataset.fallback; return; }
    const frame = im.closest('.thumb, .img');
    if (frame) frame.remove();
  }, true);

  // Swipe left/right on the list to move between topics.
  let sx = 0, sy = 0, st = 0;
  feedEl.addEventListener('touchstart', e => {
    const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now();
  }, { passive: true });
  feedEl.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (sx < 24 || sx > window.innerWidth - 24) return;           // leave edge swipes to the OS
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - st > 600) return;
    const ids = [LATEST.id, ...topics().map(t => t.id)];
    const i = ids.indexOf(topic) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < ids.length) select(ids[i]);
  }, { passive: true });

  // Redraw when the date changes, so yesterday's "New" tags go: at midnight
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
  });

  $('today').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });

  render();
  load();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // Ipsy (../home/ipsy.js), the helper you chat with: its tools (ipsy-tools.js) read these same
  // headlines, summarize through the same route, and change only what you can change here
  // (Stem cells' filters), with Undo. Claude answers through functions/news/api (ipsy).
  if (window.AllisonOS && window.AllisonOS.ipsy && window.NewsIpsy) {
    // What's on screen, for Ipsy's note on each question.
    const screen = () => {
      if (aiOpen && ai) return 'the summary of the story "' + ai.title + '"' + (ai.source ? ' (' + ai.source + ')' : '');
      if (srcOpen) return 'the ' + topicLabel(topic) + ' sources panel';
      const f = hasFilters(topic) ? filtersOf(topic) : null;
      return 'the ' + (topic === LATEST.id ? 'Latest' : topicLabel(topic)) + ' tab'
        + (f && f.days ? ', ' + (f.days === 1 ? 'today' : 'the last ' + f.days + ' days') : '')
        + (f && f.sources.length ? ', only ' + f.sources.join(', ') : '');
    };
    // A sheet of News' own stays dimmed (html.locked) while it's open, even after Ipsy's chat closes over it.
    const sheetUp = () => aiOpen || srcOpen || setOpen;
    new MutationObserver(() => { if (sheetUp() && !document.documentElement.classList.contains('locked')) document.documentElement.classList.add('locked'); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.AllisonOS.ipsy.mount({
      app: 'news', name: 'News', endpoint: '../news/api/ipsy', headers: { 'X-News': '1' },
      ...window.NewsIpsy({
        get data() { return data; }, load, topics, topicLabel, storiesFor, LATEST, select, safeUrl, ago,
        get topic() { return topic; },
        summarize: url => aiCall('summarize', { url }), aiSay, openAi,
        hasFilters, filtersOf, sourceList, setListFilters, filteredStories, WINDOWS: WINDOWS.map(([d]) => d),
        screen,
      }),
    });
  }
})();
