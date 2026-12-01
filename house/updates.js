// UPDATES: every update Home Assistant has waiting (Core, the OS, the Supervisor, add-ons, HACS, a device's
// firmware), to install from here instead of Home Assistant's own Settings > Updates.
//
// Each is one of Home Assistant's update.* entities, live: on while a newer version is out, with its
// installed and latest versions, a summary, a link to the release notes, and whether it is installing (and
// how far). Install calls update.install (with a backup first where the update can make one: on to start
// with for Core and the OS, off for the rest; a switch in its popup changes it). Skip calls update.skip and
// a skipped one is listed under Skipped, where Don't skip (update.clear_skipped) brings it back. Its
// release notes are Home Assistant's own (update/release_notes), asked for when its popup opens.
//
// Core and the OS restart Home Assistant, so they take a second tap ("Tap again: Home Assistant restarts")
// and Home reconnects by itself. Update all installs them one after another, each waiting for the last to
// finish (update.install answers once it has): the rest first, then the Supervisor, then Core, which
// restarts Home Assistant at the end. The OS restarts the whole machine, so it is left for its own tap.
//
// Anyone in the family with Home connected can install: Home Assistant decides what a token may do, and a
// refusal is shown as it comes. How many are waiting is kept on the phone (house.updates) for aOS: the count
// on Home's icon and a line in the morning brief (aOS/home-find.js).
'use strict';

const UP_INSTALL = 1, UP_PROGRESS = 4, UP_BACKUP = 8, UP_NOTES = 16;   // UpdateEntityFeature
// Home Assistant itself: these restart it (the OS, the whole machine).
const upKind = id => /home_assistant_operating_system|(^|\.)hassos/.test(id) ? 'os' : /home_assistant_core/.test(id) ? 'core'
  : /home_assistant_supervisor/.test(id) ? 'supervisor' : '';
const UP_ORDER = { supervisor: 1, os: 2, core: 3 };   // Home Assistant's own, in this order; the rest after them by name

const UPD = family({
  id: 'updates', name: 'Updates', icon: 'update', group: 'Updates', order: 1,
  backup: {},      // entity -> back up first (as the switch in its popup was left)
  notes: {},       // entity@version -> { text } | { error } | { wait: true }
  queue: null,     // Update all: { ids, at, done } while it runs
  gone: {},        // entity -> the version just installed, until Home Assistant says so (the row waits)

  // What Home Assistant has: [{ id, name, kind, from, to, ... }], waiting first
  list() {
    return Object.keys(ents).filter(id => id.startsWith('update.')).map(id => this.read(id)).filter(Boolean);
  },
  read(id) {
    const s = st(id); if (!s) return null;
    const A = s.attributes || {}, f = Number(A.supported_features) || 0, kind = upKind(id);
    const name = String(A.title || A.friendly_name || auCap(id.split('.')[1])).replace(/\s+(update|firmware update)$/i, '').trim()
      || auCap(id.split('.')[1]);
    const busy = A.in_progress === true || (typeof A.in_progress === 'number' && A.in_progress > 0);
    const pct = Number.isFinite(Number(A.update_percentage)) && A.update_percentage != null ? Number(A.update_percentage)
      : typeof A.in_progress === 'number' ? A.in_progress : null;
    const skipped = s.state === 'off' && A.skipped_version && A.skipped_version === A.latest_version;
    const sent = this.gone[id] && this.gone[id] === A.latest_version && s.state === 'on';
    return { id, name, kind, from: A.installed_version || '', to: A.latest_version || '', summary: A.release_summary || '', url: A.release_url || '',
      waiting: s.state === 'on', skipped, busy: busy || !!sent, pct: busy ? pct : null, unavailable: s.state === 'unavailable',
      canInstall: !!(f & UP_INSTALL), canBackup: !!(f & UP_BACKUP), hasNotes: !!(f & UP_NOTES), auto: !!A.auto_update,
      restarts: kind === 'core' || kind === 'os', pic: A.entity_picture || '' };
  },
  sorted(rs) {
    return rs.sort((a, b) => (UP_ORDER[a.kind] || 9) - (UP_ORDER[b.kind] || 9) || a.name.localeCompare(b.name));
  },
  backupOn(r) { return r.canBackup && (this.backup[r.id] != null ? this.backup[r.id] : r.restarts); },

  // "2026.11.3 → 2026.12.0", or how far it has got
  line(r) {
    if (r.busy) return 'Installing…' + (r.pct != null ? ' ' + Math.round(r.pct) + '%' : '');
    if (r.skipped) return 'Skipped ' + r.to;
    return r.from && r.to ? `${r.from} → ${r.to}` : r.to ? 'New: ' + r.to : 'Update available';
  },
  // Update all: what it would install, in order (the rest, the Supervisor, then Core), and what it leaves (the OS)
  batch(rs) {
    const can = rs.filter(r => r.waiting && r.canInstall && !r.busy);
    const go = can.filter(r => r.kind !== 'os');
    return { go: [...go.filter(r => !r.kind), ...go.filter(r => r.kind === 'supervisor'), ...go.filter(r => r.kind === 'core')], os: can.find(r => r.kind === 'os') || null };
  },

  // The count for aOS (the badge on Home's icon, the brief's line): only what Home Assistant itself says, live.
  share(waiting) {
    if (mode !== 'live' || HA.status !== 'live' || !Object.keys(ents).length) return;
    const v = { n: waiting.length, names: waiting.slice(0, 3).map(r => r.name), at: Date.now() };
    const was = (() => { try { return JSON.parse(localStorage.getItem('house.updates')) || {}; } catch { return {}; } })();
    if (was.n === v.n && String(was.names) === String(v.names) && Date.now() - (was.at || 0) < 3600e3) return;
    try { localStorage.setItem('house.updates', JSON.stringify(v)); } catch {}
  },

  mount(el) {
    el.innerHTML = `<div data-r="note"></div><div data-r="all"></div><div class="au-groups" data-r="groups"></div>`;
    window.addEventListener('viewchange', e => { if (e.detail.to === 'updates') this.render(); });
  },

  rowHTML(r) {
    const key = esc('updates:' + r.id), label = esc(r.name);
    const armed = isArmed('up:' + r.id);
    const btn = r.busy ? `<span class="up-busy" aria-hidden="true"><i style="width:${r.pct != null ? Math.max(4, Math.min(100, r.pct)) : 30}%"${r.pct == null ? ' class="indet"' : ''}></i></span>`
      : r.skipped ? '' : r.canInstall && r.waiting ? `<button type="button" class="chip2 up-go${armed ? ' armed' : ''}" data-a="install" aria-label="${armed ? 'Tap again to install ' + label : 'Install ' + label}">${armed ? 'Tap again' : 'Install'}</button>` : '';
    return `<div class="rowi dvc up-row${r.busy ? ' busy' : ''}" data-dv="${key}">
      <button type="button" class="au-open" data-a="open" aria-label="${label}: what's new"><span class="k"><span translate="no">${label}</span><small>${esc(this.line(r))}${armed && r.restarts ? ' · Home Assistant restarts' : ''}</small></span></button>${btn}</div>`;
  },

  render() {
    const all = this.sorted(this.list());
    const waiting = all.filter(r => r.waiting || r.busy), skipped = all.filter(r => r.skipped && !r.busy);
    const nBusy = waiting.filter(r => r.busy).length;
    this.sum = nBusy ? `${nBusy} installing` : waiting.length ? `${waiting.length} available` : '';
    this.share(waiting.filter(r => r.waiting));
    for (const id in this.gone) { const s = st(id); if (!s || s.state !== 'on' || (s.attributes || {}).latest_version !== this.gone[id]) delete this.gone[id]; }
    if (curView !== 'updates') return;
    const R = k => this.el.querySelector(`[data-r="${k}"]`);
    put(R('note'), mode === 'live' && HA.status !== 'live' && !all.length ? '<p class="tnote">Connecting to Home Assistant…</p>'
      : !waiting.length ? `<div class="up-done">${svg('check', 28)}<b>Everything is up to date</b><small>${mode === 'live' ? (all.length ? all.length + ' things checked by Home Assistant' : 'Home Assistant lists no updates') : 'The preview has nothing waiting'}</small></div>` : '');
    const b = this.batch(waiting), q = this.queue;
    const n = b.go.length, armed = isArmed('up:all');
    put(R('all'), q ? `<div class="group first up-allbox" data-dv="updates:all"><div class="rowi">${icon('sync')}<span class="k">Updating ${Math.min(q.done + 1, q.ids.length)} of ${q.ids.length}<small>${esc((this.read(q.ids[q.done]) || {}).name || '')}</small></span></div></div>`
      : n >= 2 ? `<div class="group first up-allbox" data-dv="updates:all">${actRow('upall', armed ? `Tap again to update ${n}` : `Update all (${n})`, 'download',
        { right: '', warn: armed })}${armed && b.go.some(r => r.kind === 'core') ? '<p class="tnote up-allnote">Home Assistant restarts after Core, last.</p>' : ''}${b.os ? '<p class="tnote up-allnote">Home Assistant OS restarts the machine, so it isn\'t in Update all: install it on its own.</p>' : ''}</div>` : '');
    const sys = waiting.filter(r => r.kind), rest = waiting.filter(r => !r.kind);
    const group = (title, rs) => rs.length ? `<div class="au-group"><div class="vsec-h"><span>${title}</span><em class="au-n">${rs.length}</em></div><div class="group">${rs.map(r => this.rowHTML(r)).join('')}</div></div>` : '';
    put(R('groups'), group('Home Assistant', sys) + group('Add-ons and devices', rest) + group('Skipped', skipped));
  },

  sheet(id) {
    if (id === 'all') return null;
    const r = this.read(id); if (!r) return null;
    const acc = '120,200,170', armed = isArmed('up:' + id), key = id + '@' + r.to;
    if (r.hasNotes && mode === 'live' && !this.notes[key]) this.askNotes(id, key);
    const n = this.notes[key] || (mode !== 'live' && r.summary ? { text: r.summary } : null);
    const notes = n && n.text ? `<div class="au-desc au-full up-notes" translate="no">${this.notesHTML(n.text)}</div>`
      : n && n.wait ? '<p class="tnote">Getting the release notes…</p>' : r.summary ? `<div class="au-desc au-full up-notes" translate="no">${this.notesHTML(r.summary)}</div>` : '';
    const link = /^https:\/\//.test(r.url) ? `<a class="rowi up-link" href="${esc(r.url)}" target="_blank" rel="noopener">${icon('link')}<span class="k">Full release notes</span>${svg('chevR', 18)}</a>` : '';
    return {
      title: r.name, accent: acc, pill: pillHTML2(esc(r.busy ? 'Installing' : r.skipped ? 'Skipped' : r.waiting ? 'Update available' : 'Up to date')),
      fx: skyHTML(grad('#16211F', '#1D2A27', '#2C3A36'), acc, {}, 150),
      parts: [
        ['stats', statsHTML([['Installed', esc(r.from || '—')], [r.waiting || r.skipped ? 'New' : 'Latest', esc(r.to || '—')]])],
        r.busy ? ['busy', `<div class="up-bar"><span class="up-busy"><i style="width:${r.pct != null ? Math.max(4, Math.min(100, r.pct)) : 30}%"${r.pct == null ? ' class="indet"' : ''}></i></span><p class="tnote">Installing${r.pct != null ? ': ' + Math.round(r.pct) + '%' : '…'}${r.restarts ? ' Home Assistant restarts when it is done, and Home reconnects.' : ''}</p></div>`] : null,
        r.waiting && !r.busy && r.canInstall ? ['go', grp(actRow('install', armed ? 'Tap again to install' : 'Install ' + esc(r.to), 'download', { right: '', warn: armed })
          + (r.canBackup ? swRow('upbk', 'Back up first', 'shield', this.backupOn(r), acc, { sub: r.restarts ? 'Recommended: Home Assistant restarts' : 'A backup of this add-on' }) : ''), true)
          + (armed && r.restarts ? `<p class="tnote">${r.kind === 'os' ? 'The machine Home Assistant runs on restarts.' : 'Home Assistant restarts.'} Home reconnects by itself.</p>` : '')] : null,
        r.waiting && !r.busy && !r.canInstall ? ['cant', '<p class="tnote">Home Assistant can\'t install this one itself. Update it in its own app.</p>'] : null,
        r.waiting && !r.busy ? ['skip', grp(actRow('skip', 'Skip this version', 'close', { right: '' }), true)] : null,
        r.skipped ? ['unskip', grp(actRow('unskip', 'Don\'t skip', 'sync', { right: '' }), true)] : null,
        notes || link ? ['notes', lbl('What\'s new') + notes + (link ? grp(link, true) : '')] : null,
        r.auto ? ['auto', '<p class="tnote">Home Assistant installs this one by itself.</p>'] : null,
      ],
    };
  },

  // Release notes are Markdown: headings, lists and paragraphs, as plain words (links as their words).
  notesHTML(md) {
    const lines = String(md).replace(/\r/g, '').split('\n').slice(0, 120), out = [];
    let list = [];
    const flush = () => { if (list.length) { out.push(`<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>`); list = []; } };
    const inline = t => esc(t.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/[*_`]{1,3}/g, '')).trim();
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) { flush(); continue; }
      const h = /^#{1,6}\s+(.*)/.exec(l), li = /^[-*+]\s+(.*)/.exec(l);
      if (h) { flush(); const t = inline(h[1]); if (t) out.push(`<p class="up-h">${t}</p>`); }
      else if (li) { const t = inline(li[1]); if (t) list.push(t); }
      else { flush(); const t = inline(l); if (t) out.push(`<p>${t}</p>`); }
    }
    flush();
    return out.join('');
  },
  askNotes(id, key) {
    this.notes[key] = { wait: true };
    HA.send({ type: 'update/release_notes', entity_id: id }).then(t => { this.notes[key] = typeof t === 'string' && t.trim() ? { text: t } : { none: true }; render(); },
      () => { this.notes[key] = { error: true }; render(); });
  },

  install(r) {
    const data = { entity_id: r.id };
    if (r.canBackup) data.backup = this.backupOn(r);
    this.gone[r.id] = r.to;
    if (mode === 'preview') { previewCall('update', 'install', data); return Promise.resolve(); }
    // update.install answers once the update is in: give it as long as an add-on or Core takes
    return HA.send({ type: 'call_service', domain: 'update', service: 'install', service_data: data }, 30 * 60e3)
      .catch(e => { if (HA.status === 'live' && !(r.restarts && /not connected|did not answer/i.test(e.message))) { delete this.gone[r.id]; toast(`${r.name}: ${e.message}`); throw e; } })
      .finally(() => render());
  },
  // Wait until Home Assistant reports it in (or no longer installing): for the next in Update all.
  settled(id, max = 30 * 60e3) {
    const t0 = Date.now();
    return new Promise(res => { const tick = () => { const r = this.read(id); if (!r || (!r.busy && !r.waiting) || (!r.busy && Date.now() - t0 > 8000) || Date.now() - t0 > max) return res(); setTimeout(tick, 1500); }; tick(); });
  },
  async runAll(ids) {
    this.queue = { ids, done: 0 }; render();
    for (; this.queue.done < ids.length; this.queue.done++) {
      const r = this.read(ids[this.queue.done]); if (!r || !r.waiting) continue;
      render();
      let failed = false;
      await this.install(r).catch(() => { failed = true; });
      if (failed) break;
      if (r.kind === 'core') break;   // Home Assistant is restarting: Core is always last
      await this.settled(r.id);
    }
    this.queue = null; render();
  },

  act(id, a) {
    if (id === 'all') {
      if (a !== 'upall' || this.queue) return;
      const b = this.batch(this.list().filter(r => r.waiting || r.busy));
      if (b.go.length < 2) return;
      if (!twice('up:all')) return;
      return this.runAll(b.go.map(r => r.id));
    }
    const r = this.read(id); if (!r) return;
    if (a === 'install') {
      if (!r.waiting || r.busy || !r.canInstall || this.queue) return;
      if (r.restarts && !twice('up:' + id)) return;
      return this.install(r).catch(() => {});
    }
    if (a === 'upbk') { this.backup[id] = !this.backupOn(r); return render(); }
    if (a === 'skip') return fire(r.name, 'update', 'skip', { entity_id: id });
    if (a === 'unskip') return fire(r.name, 'update', 'clear_skipped', { entity_id: id });
  },

  // The preview: a few updates as Home Assistant lists them, and what it does when one is installed.
  samples(e) {
    const u = (state, title, from, to, f, more = {}) => e(state, { title, friendly_name: title + ' Update', installed_version: from, latest_version: to,
      supported_features: f, in_progress: false, update_percentage: null, auto_update: false, skipped_version: null, release_url: 'https://www.home-assistant.io/blog/', ...more });
    return {
      'update.home_assistant_core_update': u('on', 'Home Assistant Core', '2026.11.3', '2026.12.0', 1 | 4 | 8 | 16,
        { release_summary: '## Highlights\n- A new look for the energy dashboard\n- Faster automations editor\n- 12 new integrations' }),
      'update.home_assistant_operating_system_update': u('on', 'Home Assistant Operating System', '16.2', '16.3', 1 | 4 | 8 | 16, { release_summary: 'Bug fixes and a newer Linux kernel.' }),
      'update.home_assistant_supervisor_update': u('off', 'Home Assistant Supervisor', '2026.11.2', '2026.11.2', 1 | 16, { auto_update: true }),
      'update.mosquitto_broker_update': u('on', 'Mosquitto broker', '6.5.1', '6.5.2', 1 | 4 | 8 | 16, { release_summary: '- Fixes a crash when a client reconnects' }),
      'update.studio_code_server_update': u('on', 'Studio Code Server', '5.19.0', '5.20.1', 1 | 4 | 8 | 16, { release_summary: '- Newer VS Code\n- Smaller download' }),
      'update.mushroom_update': u('on', 'Mushroom', 'v4.4.0', 'v4.5.0', 1 | 4 | 16, { release_summary: 'New chip styles and fixes for the climate card.' }),
      'update.esphome_update': u('off', 'ESPHome Device Builder', '2026.10.4', '2026.11.0', 1 | 4 | 8 | 16, { skipped_version: '2026.11.0' }),
      'update.file_editor_update': u('off', 'File editor', '5.8.0', '5.8.0', 1 | 8 | 16),
    };
  },
  preview(domain, service, d) {
    if (domain !== 'update') return false;
    const id = d.entity_id, s = ents[id]; if (!s) return true;
    const A = s.attributes;
    if (service === 'skip') patchEnt(id, 'off', { skipped_version: A.latest_version });
    else if (service === 'clear_skipped') patchEnt(id, A.installed_version !== A.latest_version ? 'on' : 'off', { skipped_version: null });
    else if (service === 'install') {
      patchEnt(id, null, { in_progress: true, update_percentage: 0 });
      let p = 0;
      const step = () => { const now = ents[id]; if (!now || !now.attributes.in_progress) return;
        p += 25;
        if (p < 100) { patchEnt(id, null, { update_percentage: p }); render(); setTimeout(step, 400); }
        else { patchEnt(id, 'off', { in_progress: false, update_percentage: null, installed_version: now.attributes.latest_version, skipped_version: null }); render(); } };
      setTimeout(step, 400);
    } else return false;
    return true;
  },
});
