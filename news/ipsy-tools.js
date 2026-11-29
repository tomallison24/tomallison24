"use strict";

// Ipsy's tools in News. Claude asks for them by name through functions/news/api (IPSY_CLIENT_TOOLS describes
// them to it); they run here, on the phone, against the same headlines the app shows, and what they return goes
// back to Claude. (Sport has its own app, Sports, with its own tools: sports/ipsy-tools.js.)
//
//   window.NewsIpsy(app) -> the options for AllisonOS.ipsy.mount (tools, label, context, words)
//   app: the app's own pieces (news/app.js passes them): data (the published headlines), load, topics,
//        topicLabel, storiesFor, select, summarize (the summaries route), openAi, filtersOf, sourceList,
//        setListFilters, screen
//
// Almost everything here only reads. The one change is one you can make in the app yourself, kept on this
// phone only: a topic's source and time filters (Stem cells). It goes through the app's own setter (so the
// screen and what's saved stay right) and comes back with an undo for the chat's Undo button.
window.NewsIpsy = function (app) {
  const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n);
  const low = s => String(s || '').toLowerCase();
  const fail = msg => { throw new Error(msg); };
  const when = iso => {
    const d = new Date(iso || '');
    if (isNaN(d)) return '';
    if (/T00:00:00(\.000)?Z$/.test(iso)) return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });   // a journal's date, no time
    return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const ago = ms => ms ? app.ago(new Date(ms).toISOString()) : '';

  // ---- the headlines ----
  async function headlines() {
    if (!app.data) await app.load();
    if (!app.data || !Array.isArray(app.data.stories)) fail('The headlines haven’t loaded on this phone (no connection?). Try again in a minute.');
    return app.data.stories;
  }
  const topicOf = q => {
    if (!q) return null;
    const t = [app.LATEST, ...app.topics()].find(x => low(x.id) === low(q) || low(x.label) === low(q));
    if (!t) fail('No topic "' + clip(q, 40) + '". The topics: ' + [app.LATEST, ...app.topics()].map(x => x.id + ' (' + x.label + ')').join(', ') + '.');
    return t.id;
  };
  const brief = s => ({ id: s.id, title: s.title, source: s.source, topic: app.topicLabel(s.topic), published: when(s.published),
    ...(s.summary ? { description: clip(s.summary, 220) } : {}) });
  const byId = (list, id) => list.find(s => s.id === id || s.url === id);
  // Is a story in its tab's list as the person has it (Stem cells' filters)?
  const onTab = s => app.storiesFor(s.topic).includes(s);

  const tools = {
    async find_stories(q) {
      const all = await headlines();
      const words = low(clip(q.query, 200)).split(/\s+/).filter(Boolean);
      const t = topicOf(q.topic), src = low(clip(q.source, 80));
      const days = Number.isInteger(q.days) && q.days > 0 ? Math.min(q.days, 60) : 0;
      const limit = Math.max(1, Math.min(60, Number.isInteger(q.limit) ? q.limit : 20));
      // By calendar date, as the app's Today / 7 days filter counts: a journal's day-only date (midnight UTC)
      // counts as that date, not as the evening before in the phone's time zone.
      const pad = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      const from = new Date(); from.setDate(from.getDate() - (days - 1));
      const fromDay = ymd(from), dayOf = iso => /T00:00:00(\.000)?Z$/.test(iso) ? iso.slice(0, 10) : ymd(new Date(iso));
      const pool = t === app.LATEST.id ? app.storiesFor(t) : all;           // Latest: as the app lists it
      const seen = new Set();
      const list = pool.filter(s => {
        if (seen.has(s.id)) return false; seen.add(s.id);
        if (t && t !== app.LATEST.id && s.topic !== t) return false;
        if (src && !low(s.source).includes(src)) return false;
        if (days && !(s.published && !isNaN(new Date(s.published)) && dayOf(s.published) >= fromDay)) return false;
        if (words.length) { const hay = low([s.title, s.summary, s.source, ...(s.tags || [])].join(' ')); if (!words.every(w => hay.includes(w))) return false; }
        return true;
      }).sort((a, b) => String(b.published || '').localeCompare(String(a.published || '')));
      return { content: { headlines_updated: app.data.generatedAt ? app.ago(app.data.generatedAt) : '', found: list.length, shown: Math.min(limit, list.length), stories: list.slice(0, limit).map(brief) } };
    },

    async get_story(q) {
      const all = await headlines();
      const ids = (Array.isArray(q.ids) ? q.ids : [q.id]).filter(Boolean).slice(0, 10);
      if (!ids.length) fail('Give a story id.');
      return { content: { stories: ids.map(id => {
        const s = byId(all, id);
        if (!s) return { id, missing: 'Not in today’s headlines (it may have dropped off since).' };
        return { ...brief(s), url: s.url, ...(s.doi ? { doi: s.doi } : {}), ...(s.tags && s.tags.length ? { tags: s.tags.slice(0, 12) } : {}),
          ...(onTab(s) ? {} : { hidden_on_its_tab: 'The person’s filters hide it on the ' + app.topicLabel(s.topic) + ' tab.' }) };
      }) } };
    },

    // Through the app's own summaries route, which reads only stories in the published headlines.
    async summarize_story(q) {
      const all = await headlines();
      const s = byId(all, clip(q.id, 2000));
      if (!s) fail('Not in today’s headlines, so it can’t be summarized here (the summaries only read published stories). Use web_fetch or web_search instead.');
      try {
        const j = await app.summarize(s.url);
        return { content: { id: s.id, title: j.title || s.title, source: s.source, summary: j.summary, takeaways: j.takeaways,
          read: j.basis === 'snippet' ? 'only the headline and description (the page wouldn’t load: a paywall, perhaps)' : j.truncated ? 'the first part of a very long article' : 'the whole article' } };
      } catch (e) { fail('Couldn’t summarize it: ' + app.aiSay(e && e.code)); }
    },

    async show_story(q) {
      const all = await headlines();
      const s = byId(all, clip(q.id, 2000));
      if (!s) fail('Not in today’s headlines.');
      if (q.summary) { app.openAi(s.url); return { content: { shown: s.id, note: 'Its summary is open behind the chat; closing the chat shows it.' } }; }
      if (app.topic !== s.topic) app.select(s.topic);
      const row = [...document.querySelectorAll('#feed a.row, #feed a.lead')].find(a => a.getAttribute('href') === app.safeUrl(s.url));
      if (!row) return { content: { shown: false, tab: app.topicLabel(s.topic), note: 'It isn’t in the list on the ' + app.topicLabel(s.topic) + ' tab: the person’s filters hide it. show_story with summary: true opens its summary instead.' } };
      row.scrollIntoView({ block: 'center' });
      row.classList.add('ipsy-spot');
      setTimeout(() => row.classList.remove('ipsy-spot'), 4000);
      return { content: { shown: s.id, tab: app.topicLabel(s.topic), note: 'It is marked in the list behind the chat; closing the chat shows it.' } };
    },

    async set_story_filters(q) {
      await headlines();
      const id = topicOf(q.topic || 'stemcells');
      if (!app.hasFilters(id)) fail('Only ' + app.topics().filter(t => app.hasFilters(t.id)).map(t => t.label).join(', ') + ' has source and time filters.');
      const before = app.filtersOf(id), next = {};
      if (q.days != null) { if (!app.WINDOWS.includes(q.days)) fail('days is 0 (all), 1 (today), 7 or 30.'); next.days = q.days; }
      if (Array.isArray(q.sources)) {
        const known = app.sourceList(id), bad = [];
        next.sources = [...new Set(q.sources.map(x => { const e = known.find(k => k.key === low(clip(x, 80)) || low(k.label) === low(clip(x, 80))) || known.find(k => k.key.includes(low(clip(x, 80)))); if (!e) bad.push(x); return e && e.key; }).filter(Boolean))];
        if (bad.length) fail('No source called ' + bad.map(b => '"' + clip(b, 40) + '"').join(', ') + ' on ' + app.topicLabel(id) + '. Its sources: ' + known.map(k => k.label).join(', ') + '.');
      }
      if (!Object.keys(next).length) fail('Give sources or days.');
      const after = { ...before, ...next };
      if (JSON.stringify(after) === JSON.stringify(before)) return { content: { filters: after, note: 'It already says that.' } };
      app.setListFilters(id, next);
      const label = app.topicLabel(id), range = after.days ? (after.days === 1 ? 'today' : 'last ' + after.days + ' days') : 'any time';
      return { content: { topic: label, sources: after.sources.length ? after.sources : 'all', days: after.days, stories_now: app.filteredStories(id).length },
        change: { text: label + ': ' + (after.sources.length ? after.sources.length + ' source' + (after.sources.length === 1 ? '' : 's') : 'all sources') + ', ' + range, undo: () => app.setListFilters(id, before) } };
    },
  };

  const LABELS = {
    find_stories: i => 'Looking through the headlines' + (i.query ? ': ' + clip(i.query, 50) : ''), get_story: () => 'Reading the story’s details',
    summarize_story: () => 'Summarizing the story', show_story: () => 'Showing the story',
    set_story_filters: () => 'Changing the filters',
  };

  return {
    tools,
    label: (name, input) => (LABELS[name] || (() => ''))(input || {}),
    context() {
      const d = app.data;
      return 'News has ' + (d && d.stories ? d.stories.length + ' headlines, updated ' + (d.generatedAt ? app.ago(d.generatedAt).toLowerCase() : 'recently') : 'no headlines loaded') + '. '
        + 'On screen: ' + app.screen() + '.';
    },
    intro: 'Hi, I’m Ipsy! I can find a story in today’s headlines, sum one up, narrow Stem cells to the sources you want, or look up anything newer on the web.',
    placeholder: 'Ask Ipsy about the news',
    suggestions: ['What are the top stories today?', 'What does the BBC say about the economy?', 'Anything new on stem cells this week?'],
    consent: 'Ipsy runs on Claude, by Anthropic. When you ask something, your question and whatever Ipsy looks at to answer it (the headlines in News) go to Claude through the family server, which keeps only a count of questions. Ipsy can change the Stem cells filters: each change shows here with Undo.',
  };
};
