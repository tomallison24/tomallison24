// MEDIA: the Signal dashboard's SN3 cards (ha-config, views_signal/media.yaml)
// as two views, Speakers and TV. Same rules:
//   - the card (Quiet stack, picked in labs/speakers): the album art as a square
//     cover, the play button beside it, and under them Next and the volume as a
//     meter of 20 bars, 5% each (tap a bar, or drag across; the lit bars bounce
//     while it plays). Every speaker has a card: what is playing (or paused, or
//     on the TV) a full one; the rest a slim one, one row of a small cover (a
//     tap plays), the name and the state, and the meter. Speakers grouped
//     together share the leader's card, with each one's own meter under it.
//     The popup has the same cover, big (it had a glass record until
//     2026-11-04), and the same meter, big, for its volume;
//     the art, blurred, tints the sky (half while playing, less when paused)
//   - a Sonos is "TV" when its source is TV (or it plays the TV stream); the
//     LG TV whenever it is on
//   - what each player can do is what it tells Home Assistant it can do
//     (supported_features): the Nest Mini has no skip or seek, the LG no
//     volume, and only the Apple TV and the Arc choose a source
//   - Sonos extras: favourites (sensor.sonos_favorites, which ships disabled -
//     empty until it is turned on), shuffle / repeat / crossfade / loudness,
//     volume presets lit within 3%, the sleep timer (script.signal_media_sleep,
//     which keeps its end time in input_text.signal_media_sleep), sound (tone
//     and loudness, each speaker's own: in a group, pick whose),
//     grouping (an offline peer can't be joined, so House party joins only
//     the reachable ones) and Hand off (script.sonos_handoff, tapped twice)
//   - the Arc's home theatre: night sound, speech, sub, surround, levels
// "Lounge" is media_player.living_room_sonos_living_room_sonos and "Apple TV"
// is media_player.living_room_living_room: the registry's names, not typos.
'use strict';
const SPEAKERS = [
  { id: 'kt', name: 'Kitchen', ent: 'media_player.kitchen_sonos_kitchen_sonos', pre: 'kitchen_sonos_kitchen_sonos', acc: '226,194,166', kind: 'sonos', mic: 'binary_sensor.kitchen_sonos_kitchen_sonos_microphone' },
  { id: 'lo', name: 'Lounge', ent: 'media_player.living_room_sonos_living_room_sonos', pre: 'living_room_sonos_living_room_sonos', acc: '190,182,222', kind: 'sonos' },
  { id: 'of', name: 'Office', ent: 'media_player.office_sonos_office_sonos', pre: 'office_sonos_office_sonos', acc: '176,196,224', kind: 'sonos', mic: 'binary_sensor.office_sonos_office_sonos_microphone' },
  { id: 'ar', name: 'Arc Sub', ent: 'media_player.sonos_arc_sub_sonos_arc_sub', pre: 'sonos_arc_sub_sonos_arc_sub', acc: '168,206,198', tvAcc: '178,204,230', kind: 'sonos', ht: true, mic: 'binary_sensor.sonos_arc_sub_sonos_arc_sub_microphone' },
  { id: 'mv', name: 'Move', ent: 'media_player.move', pre: 'move', acc: '224,186,198', kind: 'sonos', mic: 'binary_sensor.move_microphone', battery: 'sensor.move_battery', charging: 'binary_sensor.move_charging' },
  { id: 'nm', name: 'Nest Mini', ent: 'media_player.nest_mini', acc: '172,204,206', kind: 'nest' },
];
const TVS = [
  { id: 'atv', name: 'Apple TV', ent: 'media_player.living_room_living_room', acc: '196,198,206', kind: 'atv', apps: ['Netflix', 'YouTube', 'Spotify', 'Prime Video', 'Disney+', 'HBO Max'] },
  { id: 'tv', name: 'Living Room TV', ent: 'media_player.65_oled', acc: '170,188,230', kind: 'tv' },
];
const PLAYERS = [...SPEAKERS, ...TVS];
// Each player's colour in the Vintage design (Retro: mustard, teal, burnt orange, olive), by id; tv: the Arc playing the TV
const MEDIA_V = { kt: '227,167,47', lo: '47,140,134', of: '216,87,42', ar: '140,155,60', arTv: '47,140,134', mv: '184,69,43', nm: '196,170,120', atv: '227,167,47', tv: '47,140,134' };
// MediaPlayerEntityFeature bits; a player that doesn't report them gets its kind's.
const MF = { pause: 1, seek: 2, vol: 4, mute: 8, prev: 16, next: 32, on: 128, off: 256, source: 2048, shuffle: 32768, repeat: 262144, group: 524288 };
const MF_KIND = { sonos: 1 | 2 | 4 | 8 | 16 | 32 | 32768 | 262144 | 524288, nest: 1 | 4 | 8 | 256, atv: 1 | 2 | 4 | 8 | 16 | 32 | 128 | 256 | 2048, tv: 128 | 256 | 2048 };
const SLEEP = 'input_text.signal_media_sleep';
const mmss = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
// A muted sky in the player's own colour: the accent laid over the card's base.
// What a player reports (a title, an artist, a source): shown as it is, in any language.
const asIs = s => `<span translate="no">${esc(s)}</span>`;
const tone = (acc, k) => '#' + acc.split(',').map((v, i) => Math.round([0x16, 0x17, 0x1B][i] + (Number(v) - [0x16, 0x17, 0x1B][i]) * k).toString(16).padStart(2, '0')).join('');

// The volume as a meter: 20 bars rising left to right, 5% each, lit to the level.
// A level between steps (38%) lights the nearest bar (40%); the number beside it stays exact.
const METER = 20;
function meterHTML(key, vol, tint, o = {}) {
  const v = vol == null ? null : Math.round(vol * 100), lit = v == null ? 0 : Math.round(v / 5);
  const bars = Array.from({ length: METER }, (_, i) => `<b class="${i < lit ? 'on' : ''}${i < lit && i >= 17 ? ' hot' : ''}" style="--h:${Math.round(28 + 72 * i / (METER - 1))}%;--d:${(0.32 + ((i * 7) % 11) / 22).toFixed(2)}s;--dl:-${(((i * 5) % 7) / 10).toFixed(1)}s"></b>`).join('');
  return `<div class="vmeter${o.sm ? ' sm' : ''}${o.lg ? ' lg' : ''}${o.dis ? ' dis' : ''}" data-a="vol5" data-v="${key}" role="slider" tabindex="${o.dis ? -1 : 0}" aria-label="${esc(o.aria || 'Volume')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v == null ? 0 : v}"${o.dis ? ' aria-disabled="true"' : ''} style="--tint:${tint}">${bars}</div>`;
}
const meterAt = (m, x) => { const b = m.getBoundingClientRect(), f = (x - b.left) / b.width; return f <= 0 ? 0 : Math.min(METER, Math.floor(f * METER) + 1) * 5; };
function meterShow(m, v) {
  const lit = Math.round(v / 5);
  m.querySelectorAll('b').forEach((b, i) => { b.classList.toggle('on', i < lit); b.classList.toggle('hot', i < lit && i >= 17); });
  m.setAttribute('aria-valuenow', v);
  const n = m.parentElement.querySelector('.vnum'); if (n) n.textContent = v;
}
function meterSet(m, v) {
  const host = m.closest('[data-dv]'); if (!host) return;
  const [fid, id] = host.dataset.dv.split(':'), f = FAMILIES.find(x => x.id === fid);
  if (f && f.vol5) f.vol5(id, m.dataset.v, v);
}
// A tap lights the bar under it and every one before it; a drag across goes in 5% steps,
// and off the left end is silent. Up and down still scrolls (touch-action: pan-y), and
// the meter is held (rangeHeld) while the finger is on it, so nothing redraws under it.
let mDrag = null;
document.addEventListener('pointerdown', e => {
  const m = e.target.closest && e.target.closest('.vmeter');
  if (!m || m.classList.contains('dis')) return;
  mDrag = { m, x: e.clientX, y: e.clientY, moved: false, v: null }; rangeHeld = m;
}, { passive: true });
document.addEventListener('pointermove', e => {
  if (!mDrag) return;
  const dx = e.clientX - mDrag.x, dy = e.clientY - mDrag.y;
  if (!mDrag.moved) {
    if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
    if (Math.abs(dy) > Math.abs(dx)) { mDrag = null; rangeHeld = null; return; }   // a scroll
    mDrag.moved = true; mDrag.m.classList.add('held');
  }
  mDrag.v = meterAt(mDrag.m, e.clientX); meterShow(mDrag.m, mDrag.v);
}, { passive: true });
document.addEventListener('pointerup', e => {
  if (!mDrag) return;
  const { m, moved } = mDrag, v = moved ? mDrag.v : meterAt(m, e.clientX);
  mDrag = null; rangeHeld = null; m.classList.remove('held');
  if (v != null) { meterShow(m, v); meterSet(m, v); }
});
document.addEventListener('pointercancel', () => { if (!mDrag) return; mDrag.m.classList.remove('held'); mDrag = null; rangeHeld = null; render(); });
document.addEventListener('keydown', e => {
  const m = e.target.closest && e.target.closest('.vmeter'); if (!m || m.classList.contains('dis')) return;
  const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (!d) return;
  e.preventDefault();
  const v = Math.max(0, Math.min(100, Math.round((Number(m.getAttribute('aria-valuenow')) + d) / 5) * 5));
  const host = m.closest('[data-dv]'), key = m.dataset.v;
  meterShow(m, v); meterSet(m, v);
  const again = host && host.querySelector(`.vmeter[data-v="${key}"]`); if (again && again !== m) again.focus();   // redrawn: keep the focus on it
});

function mediaFamily(cfg) {
  return family({
    ...cfg,
    eqOf: {},   // the speaker whose sound a group's popup shows, by the card's speaker; its own until another is picked
    whose: el => { const [id, k] = el.dataset.v.split('/'); return { x: cfg.list.find(q => q.id === id), k }; },
    read(p) {
      const d = dv(cfg.id, p.id, p.name), s = st(p.ent), A = s ? s.attributes : {};
      const offline = gone(p.ent);
      const state = offline ? (s ? s.state : 'unknown') : held(d, 'state', s.state);
      const playing = state === 'playing' || state === 'buffering';
      const on = !offline && state !== 'off' && state !== 'standby';
      const tv = p.kind === 'tv' ? ['on', 'playing', 'paused', 'idle'].includes(state) : p.kind === 'sonos' && on && (A.source === 'TV' || /htastream/.test(A.media_content_id || ''));
      const mood = offline ? 'offline' : tv ? 'tv' : playing ? 'playing' : state === 'paused' ? 'paused' : 'idle';
      const sf = Number.isFinite(A.supported_features) ? A.supported_features : MF_KIND[p.kind];
      const vol = held(d, 'vol', A.volume_level), muted = !!held(d, 'mute', A.is_volume_muted);
      const group = Array.isArray(A.group_members) && A.group_members.length ? A.group_members : [p.ent];
      const dur = Number(A.media_duration) || 0;
      let pos = Number(A.media_position) || 0;
      if (playing && A.media_position_updated_at) pos += (Date.now() - Date.parse(A.media_position_updated_at)) / 1000;
      pos = held(d, 'pos', dur ? Math.min(pos, dur) : pos);
      return { d, A, state, offline, playing, on, tv, mood, can: k => (sf & MF[k]) !== 0, vol, muted, group, dur, pos,
        art: haPic(A.entity_picture), shuffle: !!held(d, 'shuffle', A.shuffle), repeat: held(d, 'repeat', A.repeat || 'off') };
    },
    acc(p, r) { if (materialLook()) return '26,115,232';   // Material: every speaker and screen in the primary blue, as Google Home has them
      const v = vintageLook(); return r.mood === 'tv' && p.tvAcc ? (v ? MEDIA_V[p.id + 'Tv'] : p.tvAcc) : (v && MEDIA_V[p.id]) || p.acc; },
    sky(p, r) {
      const a = this.acc(p, r);
      if (r.mood === 'offline') return grad('#121316', '#1C1D21', '#2C2E34');
      if (r.mood === 'idle') return grad(tone(a, 0.03), tone(a, 0.08), tone(a, 0.16));
      const k = r.mood === 'paused' ? 0.6 : 1;
      return grad(tone(a, 0.06 * k), tone(a, 0.14 * k), tone(a, 0.28 * k));
    },
    words(p, r) {
      const A = r.A;
      if (r.offline) return { title: offWord(p.ent), sub: p.id === 'mv' ? 'Asleep or out of range' : 'Not reachable' };
      if (p.kind === 'tv') return { title: r.on ? (A.media_title || A.source ? asIs(A.media_title || A.source) : 'On') : 'Off', sub: r.on ? [A.source ? asIs(A.source) : '', r.playing ? 'Playing' : ''].filter(Boolean).join(' · ') : 'Standby' };
      if (r.tv) return { title: 'TV', sub: 'Sound from the TV' + (val('sensor.' + p.pre + '_audio_input_format') ? ' · ' + asIs(val('sensor.' + p.pre + '_audio_input_format')) : '') };
      if (r.playing || r.mood === 'paused') return { title: A.media_title || A.media_channel ? asIs(A.media_title || A.media_channel) : 'Playing', sub: [A.media_artist, A.app_name && p.kind !== 'sonos' ? A.app_name : A.source].filter(Boolean).map(asIs).join(' · ') || (r.playing ? 'Playing' : 'Paused') };
      return { title: r.state === 'off' ? 'Off' : 'Not playing', sub: [A.source, A.app_name].filter(Boolean).map(asIs).join(' · ') || 'Idle' };
    },
    withWho(p, r) {
      if (r.group.length < 2) return '';
      const names = r.group.filter(e => e !== p.ent).map(e => (PLAYERS.find(x => x.ent === e) || { name: e }).name);
      return (r.group[0] === p.ent ? 'With ' : 'Following ') + names.join(', ');
    },
    // The cover: the album art, square (lg: the popup's); without art, the player's colour and what it plays.
    cover(p, r, size = '') {
      const a = this.acc(p, r);
      const bg = r.art ? `background-image:url('${esc(r.art)}')` : `background:radial-gradient(circle at 35% 30%, rgba(${a},0.95), rgba(${a},0.45))`;
      return `<div class="mcover${size ? ' ' + size : ''}${r.art ? '' : ' none'}" style="--a:${a};${bg}">${r.art ? '' : svg(p.kind === 'tv' || r.tv ? 'tv' : p.kind === 'atv' ? 'apps' : 'music', size === 'lg' ? 64 : size === 'sm' ? 18 : 26)}</div>`;
    },
    fx(p, r, top) {
      const a = this.acc(p, r);
      return skyHTML(this.sky(p, r), a, { pool: r.playing ? 'breathe' : r.mood === 'tv' ? 'pulse' : '', poolA: r.mood === 'tv' ? 0.14 : 0.1, art: r.playing || r.mood === 'paused' ? r.art : '', artPaused: r.mood === 'paused', seed: 61 }, top);
    },
    // Beside the cover: play or pause (the TV: its power).
    button(p, r) {
      const a = this.acc(p, r);
      if (p.kind === 'tv') return pwrBtn(r.on, a, (r.on ? 'Turn off ' : 'Turn on ') + p.name, { a: 'tvpower', dis: r.offline, wait: tWaiting(r.d, 'state') });
      return pwrBtn(r.playing, a, r.playing ? 'Pause' : 'Play', { a: 'pp', icon: r.playing ? 'pause' : 'play', dis: r.offline || r.tv || !r.can('pause'), wait: tWaiting(r.d, 'state') });
    },
    // Under it: Next and the volume meter (a group's: its loudest speaker's level).
    controls(p, r, members) {
      const a = this.acc(p, r);
      if (p.kind === 'tv') return `<div class="srcline">${r.on && r.A.source ? asIs(r.A.source) : r.on ? 'On' : 'Off'}</div>`;
      const dis = r.offline || r.tv, gv = members ? Math.max(...members.map(([, mr]) => mr.vol || 0)) : r.vol;
      return `<button class="disc sm" data-a="next" aria-label="Next"${dis || !r.can('next') ? ' disabled' : ''}>${svg('next', 20)}</button>`
        + (r.can('vol') ? meterHTML(members ? 'grp' : p.id, gv, a, { aria: (members ? 'Group' : p.name) + ' volume', dis: r.offline }) + `<span class="vnum">${gv == null ? '--' : Math.round(gv * 100)}</span>` : '<span class="srcline">No volume</span>');
    },
    // A group's card: each speaker's own meter under the group's; its name opens its sound (bass, treble).
    membersHTML(members) {
      return `<div class="mmems">${members.map(([x, mr]) => `<div class="mmem"><button data-a="eq" data-v="${x.id}" translate="no" aria-label="${esc(x.name)}'s bass and treble"><span>${esc(x.name)}</span>${svg('tune', 13)}</button>${meterHTML(x.id, mr.vol, this.acc(x, mr), { sm: true, aria: x.name + ' volume', dis: mr.offline })}</div>`).join('')}</div>`;
    },

    mount(el) {
      el.innerHTML = cfg.list.map(p => this.shell(p)).join('');
      // The seek bar moves with the song while a popup is open.
      setInterval(() => { if (openD && openD.f === this && !rangeHeld) { const p = cfg.list.find(x => x.id === openD.id); if (p && this.read(p).playing) renderDev(); } }, 1000);
    },
    render() {
      let n = 0;
      const R = new Map(cfg.list.map(p => [p.id, this.read(p)]));
      // Speakers: what plays (or is paused, or on the TV) has a full card, the rest a slim one;
      // a speaker following another one that plays is on that one's card.
      const live = r => !r.offline && (r.playing || r.mood === 'paused' || r.tv);
      const leader = (p, r) => { if (r.group.length < 2) return p; const L = cfg.list.find(x => x.ent === r.group[0]); return L && live(R.get(L.id)) ? L : p; };
      for (const p of cfg.list) {
        const r = R.get(p.id);
        if (r.playing || (p.kind === 'tv' && r.on)) n++;
        let shown = true, members = null, slim = false;
        if (cfg.slim) {
          shown = leader(p, r) === p; slim = !live(r);
          const ms = r.group.map(e => cfg.list.find(x => x.ent === e)).filter(Boolean);
          if (shown && !slim && ms.length > 1) members = ms.map(x => [x, R.get(x.id)]);
        }
        for (const card of cardsOf(cfg.id + ':' + p.id)) { card.hidden = !shown; if (shown) this.paint(card, p, r, members, slim); }
      }
      this.sum = cfg.summary(n);
    },
    // One card, wherever it is (its own view; on Favorites a speaker playing is a Running Now chip).
    shell(p) { return cardHTML(cfg.id + ':' + p.id, `
        <div class="mtop"><div data-r="hero"></div><div class="dg-info" data-r="info"></div><div data-r="btn"></div></div>
        <div class="dg-ctl mctl" data-r="ctl"></div><div data-r="mem"></div>`, 'mcard'); },
    // members: a group's speakers ([p, reading] each, this one first among them), or null.
    // slim: a speaker not playing - one row of its cover (a tap plays), its name and state, and its meter.
    paint(card, p, r = this.read(p), members = null, slim = false) {
      const R = k => card.querySelector(`[data-r="${k}"]`), w = this.words(p, r);
      card.classList.toggle('slim', slim);
      put(R('fx'), this.fx(p, r, 60));
      if (slim) {
        const a = this.acc(p, r), word = r.offline ? (p.id === 'mv' ? 'Asleep' : 'Offline') : r.state === 'off' ? 'Off' : 'Not playing';
        put(R('hero'), `<div class="mslim-cv">${this.cover(p, r, 'sm')}${r.offline || !r.can('pause') ? '' : `<button class="mcplay" data-a="pp" aria-label="Play ${esc(p.name)}">${svg('play', 16)}</button>`}</div>`);
        put(R('info'), infoHTML2(p.name, '', word));
        put(R('btn'), '');
        put(R('ctl'), r.can('vol') ? meterHTML(p.id, r.vol, a, { aria: p.name + ' volume', dis: r.offline }) + `<span class="vnum">${r.vol == null ? '--' : Math.round(r.vol * 100)}</span>` : '');
        put(R('mem'), '');
        card.classList.toggle('offline', r.offline); card.classList.toggle('muted', r.muted); card.classList.remove('playing');
        shadow(card, a);
        return;
      }
      put(R('hero'), this.cover(p, r));
      const who = members ? '' : this.withWho(p, r), bat = p.battery && !gone(p.battery) ? `${svg('battery', 13)}${Math.round(num(p.battery))}%` : '';
      put(R('info'), infoHTML2(members ? members.map(([x]) => x.name).join(' + ') : p.name, w.title, w.sub, (who || bat || r.muted) ? `<div class="alerts">${r.muted ? `<span class="alert">${svg('mute', 13)}Muted</span>` : ''}${who ? `<span class="alert">${svg('group', 13)}${esc(who)}</span>` : ''}${bat ? `<span class="alert">${bat}</span>` : ''}</div>` : ''));
      put(R('btn'), this.button(p, r));
      put(R('ctl'), this.controls(p, r, members));
      put(R('mem'), members ? this.membersHTML(members) : '');
      card.classList.toggle('offline', r.offline);
      card.classList.toggle('muted', r.muted);
      card.classList.toggle('playing', r.playing && !r.tv);   // the meter's lit bars bounce
      shadow(card, this.acc(p, r));
    },

    sheet(id) {
      const p = cfg.list.find(x => x.id === id), r = this.read(p), a = this.acc(p, r), A = r.A, w = this.words(p, r);
      const sonos = p.kind === 'sonos', dis = r.offline;
      const pill = r.offline ? 'Offline' : r.tv ? 'TV' : r.playing ? 'Playing' : r.mood === 'paused' ? 'Paused' : r.on ? 'Idle' : 'Off';
      const peers = SPEAKERS.filter(x => x.kind === 'sonos' && x.id !== p.id);
      const sl = this.sleepLeft(p);
      const favs = sonos ? Object.entries(attr('sensor.sonos_favorites', 'items') || {}).slice(0, 6) : [];
      // Each speaker has its own sound (tone, loudness, the Arc's home theater), grouped or not: a group is on one
      // card, so its popup sets any of its speakers, the one picked (eqOf). x: whose control it is, in data-v as "of/bass".
      const inGroup = sonos ? r.group.map(e => cfg.list.find(x => x.ent === e)).filter(Boolean) : [];
      const who = inGroup.find(x => x.id === this.eqOf[p.id]) || p, many = inGroup.length > 1;
      const ht = p.ht ? p : inGroup.find(x => x.ht), htR = ht && this.read(ht), named = x => many ? ' · ' + asIs(x.name) : '';
      const sw = (x, k, label, ic, o = {}) => { const id2 = 'switch.' + x.pre + '_' + k, d = dv(cfg.id, x.id, x.name); return st(id2) ? swRow('sw', label, ic, held(d, k, val(id2)) === 'on', a, { v: x.id + '/' + k, dis: gone(id2), wait: tWaiting(d, k), ...o }) : ''; };
      const numSl = (x, k, label) => {
        const id2 = 'number.' + x.pre + '_' + k; if (!st(id2)) return '';
        const v = Number(held(dv(cfg.id, x.id, x.name), k, val(id2))), mn = attr(id2, 'min') ?? -10, mx = attr(id2, 'max') ?? 10, stp = attr(id2, 'step') ?? 1;
        // zf: where 0 sits on a range either side of it (bass, treble, balance, the levels) - the tick.
        return sliderHTML('num', isNaN(v) ? 0 : v, mn, mx, stp, { v: x.id + '/' + k, label, aria: many ? x.name + ' ' + label.toLowerCase() : label, tint: a, cls: 'inrow', dis: gone(id2), unit: attr(id2, 'unit_of_measurement') ? ' ' + attr(id2, 'unit_of_measurement') : '', zf: mn < 0 && mx > 0 ? -mn / (mx - mn) : null });
      };
      const status = [
        A.source && p.kind !== 'tv' ? readRow('input', 'Source', asIs(A.source)) : '',
        p.mic && st(p.mic) ? readRow('mic', 'Microphone', isOn(p.mic) ? 'On' : 'Off') : '',
        p.battery && st(p.battery) ? readRow('battery', 'Battery', gone(p.battery) ? '—' : Math.round(num(p.battery)) + '%' + (isOn(p.charging) ? ' · Charging' : '')) : '',
        A.queue_size != null ? readRow('music', 'In the queue', esc(A.queue_size)) : '',
      ].join('');
      return {
        title: p.name, accent: a, fx: this.fx(p, r, 150), pill: pillHTML2(pill),
        parts: [
          ['hero', `<div class="uhero">${this.cover(p, r, 'lg')}<div class="dg-title">${w.title}</div><div class="dg-sub">${w.sub}</div>
            ${this.withWho(p, r) ? `<div class="alerts" style="justify-content:center"><span class="alert">${svg('group', 13)}${esc(this.withWho(p, r))}</span></div>` : ''}</div>`],
          r.dur > 0 && r.can('seek') && !r.tv ? ['seek', sliderHTML('seek', Math.round(r.pos), 0, Math.round(r.dur), 1, { cls: 'seek', tint: a, label: mmss(r.pos), shown: mmss(r.dur), aria: 'Position', dis })] : null,
          p.kind !== 'tv' ? ['transport', `<div class="transport">
              <button class="disc" data-a="prev" aria-label="Previous"${dis || r.tv || !r.can('prev') ? ' disabled' : ''}>${svg('prev', 22)}</button>
              <button class="disc" data-a="seek15" data-v="-15" aria-label="Back 15 seconds"${dis || r.tv || !r.can('seek') || !r.dur ? ' disabled' : ''}>${svg('back15', 22)}</button>
              ${pwrBtn(r.playing, a, r.playing ? 'Pause' : 'Play', { a: 'pp', icon: r.playing ? 'pause' : 'play', dis: dis || r.tv || !r.can('pause'), wait: tWaiting(r.d, 'state') }).replace('class="pwr', 'class="pwr big')}
              <button class="disc" data-a="seek15" data-v="15" aria-label="Forward 15 seconds"${dis || r.tv || !r.can('seek') || !r.dur ? ' disabled' : ''}>${svg('fwd15', 22)}</button>
              <button class="disc" data-a="next" aria-label="Next"${dis || r.tv || !r.can('next') ? ' disabled' : ''}>${svg('next', 22)}</button></div>`] : null,
          r.can('vol') ? ['vol', `<div class="volrow mvol${r.playing && !r.tv ? ' playing' : ''}"><div class="mvbox"><span class="gsl-top"><span>Volume</span><b><span class="vnum">${r.vol == null ? '--' : Math.round(r.vol * 100)}</span>%</b></span>${meterHTML(p.id, r.vol, a, { lg: true, aria: p.name + ' volume', dis })}</div>
            ${r.can('mute') ? `<button class="disc${r.muted ? ' lit' : ''}${tWaiting(r.d, 'mute') ? ' wait' : ''}" data-a="mute" aria-pressed="${r.muted}" aria-label="${r.muted ? 'Unmute' : 'Mute'}"${dis ? ' disabled' : ''}>${svg(r.muted ? 'mute' : 'vol', 20)}</button>` : ''}</div>`
            + (sonos ? chipsHTML('vpre', [[15, '15'], [25, '25'], [50, '50'], [75, '75'], [100, '100']], r.vol == null ? null : r.vol * 100, { near: 3, dis }) : '')] : null,
          sonos ? ['tone', lbl('Sound' + named(who)) + (many ? chipsHTML('eq', inGroup.map(x => [x.id, asIs(x.name)]), who.id, { cls: 'nodrag eqwho' }) : '')
            + `<div class="group tsl">${numSl(who, 'bass', 'Bass')}${numSl(who, 'treble', 'Treble')}${numSl(who, 'balance', 'Balance')}</div>` + grp(sw(who, 'loudness', 'Loudness', 'loud'))] : null,
          p.kind === 'atv' ? ['apps', lbl('Apps') + `<div class="tiles nodrag">${p.apps.map(x => `<button class="tile${A.source === x || A.app_name === x ? ' on' : ''}" data-a="app" data-v="${esc(x)}"${dis ? ' disabled' : ''}>${asIs(x)}</button>`).join('')}</div>`] : null,
          p.kind === 'tv' && Array.isArray(A.source_list) && r.on ? ['src', lbl('Source') + `<div class="tiles nodrag">${A.source_list.slice(0, 9).map(x => `<button class="tile${A.source === x ? ' on' : ''}" data-a="app" data-v="${esc(x)}"${dis ? ' disabled' : ''}>${asIs(x)}</button>`).join('')}</div>`] : null,
          p.kind !== 'sonos' ? ['power', grp(p.kind === 'nest'
            ? actRow('turnoff', 'Turn off', 'power', { dis: dis || r.state === 'off' })
            : swRow('tvpower', 'Power', 'power', r.on, PAL.on, { dis, wait: tWaiting(r.d, 'state') }), true)] : null,
          sonos && favs.length ? ['favs', lbl('Favorites') + `<div class="tiles nodrag">${favs.map(([fid, t]) => `<button class="tile${[A.media_title, A.media_album_name, A.media_playlist, A.media_channel].includes(t) ? ' on' : ''}" data-a="fav" data-v="${esc(fid)}"${dis ? ' disabled' : ''}>${asIs(t)}</button>`).join('')}</div>`] : null,
          sonos ? ['play', lbl('Playback') + grp(
            (r.can('shuffle') ? swRow('shuffle', 'Shuffle', 'shuffle', r.shuffle, a, { dis, wait: tWaiting(r.d, 'shuffle') }) : '')
            + sw(p, 'crossfade', 'Crossfade', 'crossfade'))
            + (r.can('repeat') ? `<div class="glbl">Repeat</div>` + segHTML('repeat', [['off', 'Off'], ['all', 'All'], ['one', 'One']], r.repeat, { dis, wait: tWaiting(r.d, 'repeat') }) : '')] : null,
          sonos ? ['sleep', lbl('Sleep timer' + (sl ? ' · ' + sl.left + ' min left' : '')) + chipsHTML('sleep', [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [0, 'Off']], sl ? sl.mins : 0, { dis })] : null,
          sonos && r.can('group') ? ['group', lbl('Group') + `<div class="chips nodrag">${peers.map(x => {
              const inG = r.group.includes(x.ent), off = gone(x.ent);
              return `<button class="chip2" data-a="grp" data-v="${x.ent}" aria-pressed="${inG}"${dis || off ? ' disabled' : ''}>${asIs(x.name)}</button>`;
            }).join('')}<button class="chip2 party" data-a="party"${dis ? ' disabled' : ''}>${svg('party', 15)}House party</button></div>`] : null,
          sonos && r.mood !== 'idle' && !r.offline ? ['hand', lbl('Hand off to') + `<div class="chips nodrag">${peers.map(x => {
              const k = 'ho' + p.id + x.id, arm = isArmed(k);
              return `<button class="chip2${arm ? ' armed' : ''}" data-a="handoff" data-v="${x.ent}"${gone(x.ent) ? ' disabled' : ''}>${arm ? 'Tap to move to ' : ''}${asIs(x.name)}</button>`;
            }).join('')}</div>`] : null,
          ht ? ['ht', lbl('Home theater' + named(ht)) + grp(sw(ht, 'night_sound', 'Night sound', 'night') + sw(ht, 'speech_enhancement', 'Speech enhancement', 'speech')
            + sw(ht, 'subwoofer_enabled', 'Subwoofer', 'sub') + sw(ht, 'surround_enabled', 'Surround', 'surround')
            + sw(ht, 'surround_music_full_volume', 'Surround music at full volume', 'music', { sub: held(htR.d, 'surround_music_full_volume', val('switch.' + ht.pre + '_surround_music_full_volume')) === 'on' ? 'Full' : 'Ambient' }))
            + `<div class="group tsl">${numSl(ht, 'sub_gain', 'Sub level')}${numSl(ht, 'surround_level', 'Surround level')}${numSl(ht, 'music_surround_level', 'Music surround level')}${numSl(ht, 'audio_delay', 'Audio delay')}</div>`
            + grp(actRow('tvsrc', 'Switch to TV', 'tv', { v: ht.id, dis: htR.offline || htR.A.source === 'TV', right: htR.A.source === 'TV' ? 'On TV' : null })
              + readRow('input', 'Input format', asIs(val('sensor.' + ht.pre + '_audio_input_format') || '—')))] : null,
          status ? ['status', lbl('Status') + grp(status)] : null,
          p.ent === TV_ENT ? energyPart([['Now', fmtW(tvW())], ['Today', fmtKwh(num('sensor.tv_daily_energy'))], ['Month', fmtKwh(num('sensor.tv_monthly_energy'), 1)]], true) : null,
        ],
      };
    },
    sleepLeft(p) {
      const m = new RegExp('(?:^|;)' + p.id + '=(\\d+):(\\d+)').exec(val(SLEEP) || '');
      if (!m) return null;
      const ms = Number(m[1]) * 1000 - Date.now(), left = Math.max(1, Math.round(ms / 60000));
      return ms > 0 ? { left, mins: Number(m[2]) } : null;
    },
    act(id, a, b) {
      if (a === 'vol5') return;   // the meter's taps and drags are its own (meterSet)
      const p = cfg.list.find(x => x.id === id), r = this.read(p), d = r.d, e = p.ent;
      const send = (f, svc, data, v) => { if (f) { tset(d, f, v); render(); } return tsend(d, 'media_player', svc, { entity_id: e, ...data }, f ? [f] : []); };
      if (a === 'pp') return send('state', 'media_play_pause', {}, r.playing ? 'paused' : 'playing');
      if (a === 'next') return fire(p.name, 'media_player', 'media_next_track', { entity_id: e });
      if (a === 'prev') return fire(p.name, 'media_player', 'media_previous_track', { entity_id: e });
      if (a === 'seek15') { const to = Math.max(0, Math.min(r.dur, r.pos + Number(b.dataset.v))); return send('pos', 'media_seek', { seek_position: Math.round(to) }, to); }
      if (a === 'mute') return send('mute', 'volume_mute', { is_volume_muted: !r.muted }, !r.muted);
      if (a === 'vpre') return send('vol', 'volume_set', { volume_level: Number(b.dataset.v) / 100 }, Number(b.dataset.v) / 100);
      if (a === 'shuffle') return send('shuffle', 'shuffle_set', { shuffle: !r.shuffle }, !r.shuffle);
      if (a === 'repeat') { if (r.repeat !== b.dataset.v) send('repeat', 'repeat_set', { repeat: b.dataset.v }, b.dataset.v); return; }
      if (a === 'eq') { this.eqOf[id] = b.dataset.v; if (b.closest('.sheet')) return render();
        openDev(this, id); const t = dsheet.querySelector('[data-p="tone"]'); if (t) t.scrollIntoView({ block: 'center' }); return; }
      if (a === 'sw') { const { x, k } = this.whose(b), d = dv(cfg.id, x.id, x.name), id2 = 'switch.' + x.pre + '_' + k; tset(d, k, val(id2) === 'on' ? 'off' : 'on'); render(); return tsend(d, 'switch', 'toggle', { entity_id: id2 }, [k]); }
      if (a === 'fav') return fire(p.name, 'media_player', 'play_media', { entity_id: e, media_content_id: b.dataset.v, media_content_type: 'favorite_item_id' });
      if (a === 'sleep') return fire(p.name, 'script', 'signal_media_sleep', { player: e, key: p.id, minutes: Number(b.dataset.v) });
      if (a === 'grp') {
        const peer = b.dataset.v;
        return r.group.includes(peer) ? fire(p.name, 'media_player', 'unjoin', { entity_id: peer }) : fire(p.name, 'media_player', 'join', { entity_id: e, group_members: [peer] });
      }
      if (a === 'party') return fire(p.name, 'media_player', 'join', { entity_id: e, group_members: SPEAKERS.filter(x => x.kind === 'sonos' && x.ent !== e && !gone(x.ent)).map(x => x.ent) });
      if (a === 'handoff') {
        const x = PLAYERS.find(q => q.ent === b.dataset.v);
        if (twice('ho' + p.id + x.id)) { fire(p.name, 'script', 'turn_on', { entity_id: 'script.sonos_handoff', variables: { from_player: e, to_player: x.ent } }); toast(`Moving to the ${x.name}…`); }
        return;
      }
      if (a === 'app') return send('', 'select_source', { source: b.dataset.v });
      if (a === 'tvsrc') { const x = cfg.list.find(q => q.id === b.dataset.v) || p; return tsend(dv(cfg.id, x.id, x.name), 'media_player', 'select_source', { entity_id: x.ent, source: 'TV' }, []); }
      if (a === 'tvpower') return send('state', r.on ? 'turn_off' : 'turn_on', {}, r.on ? 'off' : 'on');
      if (a === 'turnoff') return send('state', 'turn_off', {}, 'off');
    },
    // The meter: one speaker's level, or a group's (key 'grp' on the leader's card). A group's
    // level is its loudest speaker's; moving it moves every speaker in it by as much.
    vol5(id, key, v) {
      const set = (x, to) => { const d = dv(cfg.id, x.id, x.name); to = Math.max(0, Math.min(1, Math.round(to * 100) / 100)); tset(d, 'vol', to); tsend(d, 'media_player', 'volume_set', { entity_id: x.ent, volume_level: to }, ['vol']); };
      if (key === 'grp') {
        const lead = cfg.list.find(x => x.id === id), ms = this.read(lead).group.map(e => cfg.list.find(x => x.ent === e)).filter(x => x && !this.read(x).offline);
        const top = Math.max(...ms.map(x => this.read(x).vol || 0)), dlt = v / 100 - top;
        for (const x of ms) set(x, (this.read(x).vol || 0) + dlt);
      } else { const x = cfg.list.find(q => q.id === key); if (x) set(x, v / 100); }
      render();
    },
    slide(id, a, v, el) {
      const p = cfg.list.find(x => x.id === id), d = this.read(p).d;
      if (a === 'vol') { tset(d, 'vol', v / 100); return tsend(d, 'media_player', 'volume_set', { entity_id: p.ent, volume_level: v / 100 }, ['vol']); }
      if (a === 'seek') { tset(d, 'pos', v); return tsend(d, 'media_player', 'media_seek', { entity_id: p.ent, seek_position: v }, ['pos']); }
      if (a === 'num') { const { x, k } = this.whose(el), d = dv(cfg.id, x.id, x.name); tset(d, k, String(v)); return tsend(d, 'number', 'set_value', { entity_id: 'number.' + x.pre + '_' + k, value: v }, [k]); }
    },
    samples: cfg.samples,
    preview: cfg.preview,
  });
}

mediaFamily({
  id: 'speakers', name: 'Speakers', icon: 'speaker', group: 'Media', order: 1, list: SPEAKERS, slim: true,
  summary: n => n ? n + ' playing' : 'Quiet',
  samples(e) {
    const now = new Date().toISOString(), K = 'media_player.kitchen_sonos_kitchen_sonos', O = 'media_player.office_sonos_office_sonos';
    const tracks = [['Harvest Moon', 'Neil Young'], ['Pink Moon', 'Nick Drake'], ['Holocene', 'Bon Iver']];
    const sonos = (pre, extra) => ({
      [`number.${pre}_bass`]: e(2, { min: -10, max: 10, step: 1 }), [`number.${pre}_treble`]: e(0, { min: -10, max: 10, step: 1 }), [`number.${pre}_balance`]: e(0, { min: -100, max: 100, step: 1 }),
      [`switch.${pre}_crossfade`]: e('off'), [`switch.${pre}_loudness`]: e('on'), ...extra });
    const playing = { media_title: 'Harvest Moon', media_artist: 'Neil Young', media_album_name: 'Harvest Moon', media_duration: 303, media_position: 84, media_position_updated_at: now, _tracks: tracks, source: 'Spotify' };
    return {
      [K]: e('playing', { ...playing, volume_level: 0.32, is_volume_muted: false, group_members: [K, O], shuffle: false, repeat: 'off', queue_size: 24 }),
      [O]: e('playing', { ...playing, volume_level: 0.2, is_volume_muted: false, group_members: [K, O], shuffle: false, repeat: 'off' }),
      'media_player.living_room_sonos_living_room_sonos': e('paused', { media_title: 'Kind of Blue', media_artist: 'Miles Davis', media_album_name: 'Kind of Blue', media_duration: 545, media_position: 210, media_position_updated_at: now, volume_level: 0.25, group_members: ['media_player.living_room_sonos_living_room_sonos'], shuffle: true, repeat: 'all', source: 'AirPlay' }),
      'media_player.sonos_arc_sub_sonos_arc_sub': e('playing', { source: 'TV', source_list: ['TV'], media_content_id: 'x-sonos-htastream:RINCON_1:spdif', volume_level: 0.4, group_members: ['media_player.sonos_arc_sub_sonos_arc_sub'] }),
      'media_player.move': e('unavailable'),
      'media_player.nest_mini': e('idle', { volume_level: 0.5 }),
      ...sonos('kitchen_sonos_kitchen_sonos', { 'binary_sensor.kitchen_sonos_kitchen_sonos_microphone': e('on') }),
      ...sonos('living_room_sonos_living_room_sonos'),
      ...sonos('office_sonos_office_sonos', { 'binary_sensor.office_sonos_office_sonos_microphone': e('off') }),
      ...sonos('sonos_arc_sub_sonos_arc_sub', {
        'binary_sensor.sonos_arc_sub_sonos_arc_sub_microphone': e('off'),
        'switch.sonos_arc_sub_sonos_arc_sub_night_sound': e('off'), 'switch.sonos_arc_sub_sonos_arc_sub_speech_enhancement': e('on'),
        'switch.sonos_arc_sub_sonos_arc_sub_subwoofer_enabled': e('on'), 'switch.sonos_arc_sub_sonos_arc_sub_surround_enabled': e('on'),
        'switch.sonos_arc_sub_sonos_arc_sub_surround_music_full_volume': e('off'),
        'number.sonos_arc_sub_sonos_arc_sub_sub_gain': e(2, { min: -15, max: 15, step: 1 }), 'number.sonos_arc_sub_sonos_arc_sub_surround_level': e(0, { min: -15, max: 15, step: 1 }),
        'number.sonos_arc_sub_sonos_arc_sub_music_surround_level': e(0, { min: -15, max: 15, step: 1 }), 'number.sonos_arc_sub_sonos_arc_sub_audio_delay': e(0, { min: 0, max: 5, step: 1 }),
        'sensor.sonos_arc_sub_sonos_arc_sub_audio_input_format': e('Dolby 5.1') }),
      ...sonos('move', { 'binary_sensor.move_microphone': e('unavailable'), 'sensor.move_battery': e('unavailable'), 'binary_sensor.move_charging': e('unavailable') }),
      [SLEEP]: e(''),
    };
  },
  // The two scripts, as Home Assistant would run them. The hand-off waits
  // to see the new speaker playing, so it is started (script.turn_on), not waited for.
  preview(domain, service, d) {
    if (domain !== 'script') return false;
    if (service === 'signal_media_sleep') {
      const p = SPEAKERS.find(x => x.ent === d.player), kept = (val(SLEEP) || '').split(';').filter(x => x && !x.startsWith(p.id + '='));
      if (d.minutes > 0) kept.push(`${p.id}=${Math.round(Date.now() / 1000 + d.minutes * 60)}:${d.minutes}`);
      patchEnt(SLEEP, kept.join(';'));
      return true;
    }
    if (service === 'turn_on' && d.entity_id === 'script.sonos_handoff') {
      d = d.variables;
      const from = st(d.from_player).attributes;
      patchEnt(d.to_player, 'playing', { media_title: from.media_title, media_artist: from.media_artist, media_album_name: from.media_album_name, media_duration: from.media_duration, media_position: from.media_position, media_position_updated_at: from.media_position_updated_at, group_members: [d.to_player] });
      patchEnt(d.from_player, 'paused', { group_members: [d.from_player] });
      return true;
    }
    return false;
  },
});

mediaFamily({
  id: 'tv', name: 'TV', icon: 'tv', group: 'Media', order: 2, list: TVS,
  summary: n => n ? (n === 1 ? 'On' : n + ' on') : 'Off',
  samples: e => ({
    'media_player.living_room_living_room': e('playing', { media_title: 'The Bear', media_artist: 'Season 3 · Episode 4', app_name: 'Disney+', source: 'Disney+', source_list: TVS[0].apps, media_duration: 1860, media_position: 600, media_position_updated_at: new Date().toISOString(), volume_level: 0.5 }),
    'media_player.65_oled': e('on', { source: 'Apple TV', source_list: ['Apple TV', 'HDMI 2', 'Live TV', 'YouTube', 'Netflix'] }),
  }),
});
