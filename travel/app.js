"use strict";

// Travel: every flight, hotel and rental car in one place.
//
// - Bookings come from Gmail (read on the phone, read-only), from a pasted
//   confirmation, or typed in. parse.js does the reading.
// - Bookings close together in time make a trip; each trip is a timeline.
// - Flights close to departure get live status from travel/api/flight (a
//   Cloudflare Pages Function holding the flight data key).
// - The family's Google Sheet, through aOS, is the record: trips are shared
//   with the family, except a booking or trip marked Just me (aOS/SHEETS.md).
// - Explore and each trip link out to Google Flights, Google Hotels,
//   Marriott and rental car searches, filled in.
// - Two designs, picked in Settings > Design: Vintage (the default) and Standard
//   (Sea glass), kept on this phone (../home/design.js, as in Clock).

// Refuse to run inside another site's frame; this same site may (see Mail's app.js for why).
if (window.top !== window.self && (() => { try { return window.top.location.origin !== location.origin; } catch { return true; } })()) {
  document.body.textContent = 'Travel can’t be opened inside another page.';
  throw new Error('Travel refuses to run inside a frame');
}

(function () {
  const P = window.TravelParse;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del: k => { try { localStorage.removeItem(k); } catch {} },
    json: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
  };
  const plural = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
  const pad = n => String(n).padStart(2, '0');
  const H = 3600e3, D = 24 * H;

  // ---------------------------------------------------------------------
  // Configuration
  // ---------------------------------------------------------------------
  // Mail's OAuth client (not a secret: see mail/app.js). Travel's own address
  // must be added to it as a redirect URI once - travel/README.md, "Gmail".
  const CLIENT_ID = '804406956056-e91hbdndc4cqgerh9sffl9fmt76nfpua.apps.googleusercontent.com';
  const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
  const KEY = 'allison-travel-v1';
  const K = {
    token: 'travel.token', state: 'travel.state', silent: 'travel.silent', silentFail: 'travel.silentFail', lastAuth: 'travel.lastAuth', hint: 'travel.hint', me: 'travel.me',
    seen: KEY + '-seen', lastScan: KEY + '-scan', queryV: KEY + '-query-v', live: KEY + '-live', lookups: KEY + '-lookups', tab: KEY + '-tab', when: KEY + '-when',
    sync: KEY + '-sync', graves: KEY + '-graves', syncAt: KEY + '-sync-at', explore: KEY + '-explore', family: KEY + '-family', who: KEY + '-who', people: KEY + '-people',
    calOn: KEY + '-cal-on', aiOn: KEY + '-ai-on', ai: KEY + '-ai', aiLast: KEY + '-ai-last', revive: KEY + '-revive', scanLog: KEY + '-scan-log', scanInfo: KEY + '-scan-info', smartAt: KEY + '-smart-at',
    done: KEY + '-done', ipsyAuto: KEY + '-ipsy-auto', verified: KEY + '-verified', verifyAt: KEY + '-verify-at', drive: KEY + '-drive', ipsyTried: KEY + '-ipsy-tried', cut: KEY + '-scan-cut', more: KEY + '-scan-more',
  };
  // Inside aOS, reading Gmail (and the checks after it) count as an update under way: aOS doesn't put Travel away
  // or start it again until it's done (../home/welcome.js AllisonOS.updating).
  const updating = (task, on) => { try { AllisonOS.updating(task, on); } catch {} };
  const FIRST_SCAN = 'newer_than:1y';
  // Gmail lets one person use 6,000 quota units a minute, and reading a whole email costs 60 (its usage limits page, Oct 2026):
  // 100 emails a minute. So a pass reads 90 (room for the list calls), newest first, and the rest follow after a minute's break.
  const BATCH = 90;                  // emails read in one pass
  const PASS_BREAK = 65e3;           // the break between passes
  const MAX_LIST = 1000;             // emails listed in one look at most
  const LOOKUPS_A_MONTH = 250;       // per phone; meant to stay inside AeroDataBox's free plan (README, "What I could not verify")
  // Booking emails: the subjects they use, and the senders you book with.
  const SENDERS = [
    // airlines
    'united.com', 'delta.com', 'aa.com', 'southwest.com', 'alaskaair.com', 'jetblue.com', 'flyfrontier.com', 'flybreeze.com', 'spirit.com', 'hawaiianairlines.com',
    'allegiantair.com', 'suncountry.com', 'aveloair.com', 'aircanada.com', 'westjet.com', 'britishairways.com', 'virginatlantic.com', 'lufthansa.com', 'klm.com',
    'airfrance.com', 'iberia.com', 'emirates.com', 'qatarairways.com', 'etihad.com', 'turkishairlines.com', 'singaporeair.com', 'cathaypacific.com', 'qantas.com',
    'aeromexico.com', 'copaair.com', 'latam.com', 'icelandair.com', 'norwegian.com', 'ryanair.com', 'easyjet.com', 'volaris.com',
    // hotels (Hilton's group blocks come through Cvent and Passkey)
    'marriott.com', 'res-marriott.com', 'hilton.com', 'hyatt.com', 'ihg.com', 'wyndhamhotels.com', 'choicehotels.com', 'bestwestern.com', 'radissonhotels.com',
    'accor.com', 'omnihotels.com', 'fourseasons.com', 'sonesta.com', 'cvent.com', 'passkey.com',
    // rental cars, trains, and the sites that book all of it
    'nationalcar.com', 'enterprise.com', 'alamo.com', 'hertz.com', 'avis.com', 'budget.com', 'dollar.com', 'thrifty.com', 'sixt.com', 'turo.com', 'amtrak.com',
    'booking.com', 'expedia.com', 'hotels.com', 'airbnb.com', 'vrbo.com', 'priceline.com', 'kayak.com', 'orbitz.com', 'travelocity.com', 'hopper.com'];
  const SUBJECTS = ['confirmation', 'confirmed', 'itinerary', 'reservation', 'booking', 'eticket', '"e-ticket"', 'receipt', '"your trip"',
    '"your flight"', '"your stay"', '"check in"', 'cancelled', 'canceled', 'cancellation'];
  // Plus anything Mail's Travel auto-tag has labelled (rides, Hopper, gate and
  // delay notices): Gmail keeps that label up to date as mail arrives.
  const QUERY = '-in:chats -in:spam -in:trash -category:promotions {label:Travel ' + SUBJECTS.map(s => 'subject:' + s).join(' ') + ' ' + SENDERS.map(s => 'from:' + s).join(' ') + '}';
  // Bump QUERY_V whenever the reader (parse.js) or QUERY changes: the next scan then reads the last year again, once, and what the old
  // reader made of those emails is rebuilt (travel/scripts/reader-version-test.mjs fails if parse.js changes and this does not).
  const QUERY_V = '11';

  const I = {
    lock: '<svg class="lk" viewBox="0 0 24 24"><rect x="4.6" y="10.4" width="14.8" height="10.4" rx="3"/><path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8"/></svg>',
    me: '<svg class="lk" viewBox="0 0 24 24"><circle cx="12" cy="8.2" r="3.8"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3.2l1.9 5 5 1.9-5 1.9-1.9 5-1.9-5-5-1.9 5-1.9z"/><path d="M18.6 15.4l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/></svg>',
    flight: '<svg viewBox="0 0 24 24"><path d="M3.2 13.6l5.4 1.3L6 19.6l1.9.5 4.4-4.3 5.6 1.4a2 2 0 0 0 2.4-1.5v0a2 2 0 0 0-1.4-2.4l-5.6-1.4-1.6-6-1.9-.5-.4 5.4-3.1-.8-1.5-2-1.4-.4.5 3.5z"/></svg>',
    hotel: '<svg viewBox="0 0 24 24"><path d="M3.2 19.6V6.4"/><path d="M3.2 15.2h17.6v4.4"/><path d="M20.8 15.2v-3.4a3 3 0 0 0-3-3h-6.6v6.4"/><circle cx="7.4" cy="11.4" r="2"/></svg>',
    car: '<svg viewBox="0 0 24 24"><path d="M4 15.8v-3.2l1.8-4.5a2.4 2.4 0 0 1 2.2-1.5h8a2.4 2.4 0 0 1 2.2 1.5l1.8 4.5v3.2a1.4 1.4 0 0 1-1.4 1.4H5.4A1.4 1.4 0 0 1 4 15.8z"/><path d="M4 12.6h16"/><path d="M6.6 17.2v1.6M17.4 17.2v1.6"/><circle cx="7.6" cy="14.8" r=".6" class="fs"/><circle cx="16.4" cy="14.8" r=".6" class="fs"/></svg>',
    other: '<svg viewBox="0 0 24 24"><rect x="3.8" y="4.6" width="16.4" height="16" rx="3.2"/><path d="M3.8 9.6h16.4M8.4 2.8v3.6M15.6 2.8v3.6"/></svg>',
    plane: '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="2.8" y="5" width="18.4" height="14" rx="3.4"/><path d="M3.6 7.4l7.2 5a2 2 0 0 0 2.4 0l7.2-5"/></svg>',
    map: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.6-5.6-6.6-11a6.6 6.6 0 0 1 13.2 0c0 5.4-6.6 11-6.6 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
    nav: '<svg viewBox="0 0 24 24"><path d="M20 4L4.6 10.7a.6.6 0 0 0 .1 1.1l6 1.6 1.6 6a.6.6 0 0 0 1.1.1z"/></svg>',
    parking: '<svg viewBox="0 0 24 24"><rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3.6"/><path d="M9.6 17V7.4h3.3a2.8 2.8 0 0 1 0 5.6H9.6"/></svg>',
    qr: '<svg viewBox="0 0 24 24"><rect x="3.6" y="3.6" width="6.4" height="6.4" rx="1.2"/><rect x="14" y="3.6" width="6.4" height="6.4" rx="1.2"/><rect x="3.6" y="14" width="6.4" height="6.4" rx="1.2"/><path d="M14 14h2.6v2.6H14zM17.8 17.8h2.6v2.6h-2.6zM14 19.6v.8M19.6 14h.8"/></svg>',
    tick: '<svg viewBox="0 0 24 24" class="b"><path d="M4.6 12.8l4.3 4.3a.7.7 0 0 0 1 0L19.4 7.6"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3.4" y="4.6" width="17.2" height="16" rx="3.2"/><path d="M3.4 9.6h17.2M8 2.8v3.6M16 2.8v3.6"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="7.2"/><path d="M16.2 16.2l4.3 4.3"/></svg>',
    ext: '<svg viewBox="0 0 24 24"><path d="M13.6 4h6.4v6.4"/><path d="M20 4l-9 9"/><path d="M17.6 13.6v3.6a2.8 2.8 0 0 1-2.8 2.8H6.8A2.8 2.8 0 0 1 4 17.2V9.2a2.8 2.8 0 0 1 2.8-2.8h3.6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 11.2a8 8 0 0 0-14.6-4.4L4 8.4"/><path d="M4 3.8v4.6h4.6"/><path d="M4 12.8a8 8 0 0 0 14.6 4.4l1.4-1.6"/><path d="M20 20.2v-4.6h-4.6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" class="b"><path d="M12 5.2v13.6M5.2 12h13.6"/></svg>',
    out: '<svg viewBox="0 0 24 24"><path d="M9.6 20H6.8A2.8 2.8 0 0 1 4 17.2V6.8A2.8 2.8 0 0 1 6.8 4h2.8"/><path d="M15.4 16.6l4.1-4.1a.7.7 0 0 0 0-1l-4.1-4.1M19.6 12H9.4"/></svg>',
  };
  const TYPE_NAME = { flight: 'Flight', hotel: 'Hotel', car: 'Rental car', other: 'Other' };
  // a rental car's company, or "Rental car" (older bookings were saved as "Car hire")
  const carCo = b => b.company && b.company !== 'Car hire' ? b.company : 'Rental car';

  // ---------------------------------------------------------------------
  // Data: bookings (and trip names), kept like Notes keeps notes
  // ---------------------------------------------------------------------
  const saved = ls.json(KEY, null);
  let bookings = saved && Array.isArray(saved.bookings) ? saved.bookings : [];
  let trips = saved && Array.isArray(saved.trips) ? saved.trips : [];        // {id (the trip's: its first booking's id, or its pin), name, updated}
  // A flight kept with its airline written out ("Frontier", the number "F9 3073"), as the edit sheet once let it be: its
  // code and number again, so its name, live status and the calendar have them right.
  for (const b of bookings) if (b && b.type === 'flight' && (b.airlineCode || b.flightNo)) {
    const t = P.tidyFlight(b.airlineCode, b.flightNo, b.airline);
    if (/^[A-Z0-9]{2}$/.test(t.code) && (t.code !== b.airlineCode || t.no !== b.flightNo)) { b.airlineCode = t.code; b.flightNo = t.no; b.airline = P.AIRLINES[t.code] || b.airline || ''; }
  }
  // A parking pass, or one an older reader kept as an 'other' titled Parking (before passes were marked parking)
  const passLike = b => !!(b && b.type === 'other' && !b.ride && b.conf && (b.parking || /^Parking\b/i.test(b.title || '')));
  // One parking pass kept twice (read once with its lot's name, once without, so two ids; or once by a reader from before
  // passes were marked parking: an 'other' titled Parking, which this missed, so the pass showed twice): one card. The
  // reading marked parking wins over an older one (its times, plate and QR code are what the email says: the older reader
  // took the exit's time for the entry), then the one you edited or checked (else the fuller one); it keeps what only the
  // other had, and what you gave either (checked, notes, private, its trip). The other goes (and from the Sheet).
  const doubled = [];   // the ids that went: graves for the Sheet, below
  {
    const passes = new Map();
    for (const b of bookings) if (passLike(b)) { const k = String(b.conf).toUpperCase(); passes.set(k, [...(passes.get(k) || []), b]); }
    const drop = new Set();
    for (const list of passes.values()) {
      if (list.length < 2) continue;
      const score = b => (b.parking ? 16 : 0) + (b.edited ? 8 : 0) + (b.checked ? 4 : 0) + (b.place ? 2 : 0) + (b.status !== 'cancelled' ? 1 : 0);
      const keep = list.slice().sort((x, y) => score(y) - score(x) || ((y.source && y.source.date) || 0) - ((x.source && x.source.date) || 0))[0];
      for (const x of list) if (x !== keep) {
        for (const k of ['place', 'title', 'airport', 'plate', 'qr', 'start', 'end', 'notes', 'trip', 'tripWith']) if (!keep[k] && x[k]) keep[k] = x[k];
        for (const k of ['private', 'checked', 'tripApart']) if (x[k]) keep[k] = x[k];
        trips.forEach(t => { if (t.id === x.id && !trips.some(u => u.id === keep.id)) t.id = keep.id; });
        drop.add(x); doubled.push(x.id);
        keep.parking = true; keep.updated = Date.now();
      }
    }
    if (drop.size) bookings = bookings.filter(b => !drop.has(b));
  }
  // A flight an older reader made from which leg it was ("Flight 1 . Tue Dec 15" in Alaska's emails read as AS 1, then
  // given a route and times by the AI on another phone): it goes, once the same email gave that airline's real flights
  // (AS 474, AS 434) at least as many as its number. Not one you edited or checked.
  {
    const real = (b, x) => x !== b && x.type === 'flight' && x.airlineCode === b.airlineCode && /^\d{2,4}$/.test(x.flightNo || '')
      && x.source && b.source && x.source.msgId === b.source.msgId;
    const legs = bookings.filter(b => b && b.type === 'flight' && /^\d$/.test(b.flightNo || '') && !b.edited && !b.checked
      && b.source && b.source.msgId && bookings.filter(x => real(b, x)).length >= +b.flightNo);
    if (legs.length) { bookings = bookings.filter(b => !legs.includes(b)); for (const b of legs) doubled.push(b.id); }
  }
  let graves = ls.json(K.graves, {});
  for (const id of doubled) graves['bookings:' + id] = Date.now();
  let seen = new Set(ls.json(K.seen, []));
  let live = ls.json(K.live, {});
  // Stages ticked off on the Next cards (this phone only): gone from the carousel, still on their trip
  let heroDone = new Set(ls.json(K.done, []));
  const saveDone = () => { heroDone = new Set([...heroDone].filter(id => bookings.some(b => b.id === id && !isPast(b)))); ls.set(K.done, JSON.stringify([...heroDone])); };                                            // booking id -> {at, leg, error}
  const shadow = new Map();
  let ipsy = null;      // Ipsy's handle (../home/ipsy.js), once it is mounted at the bottom of this file
  const st = { tab: ls.get(K.tab, 'trips'), when: ls.get(K.when, 'upcoming'), trip: null, booking: null, isNew: false, scanning: false, scanDone: 0, scanTotal: 0 };
  let lastSyncAt = +ls.get(K.syncAt, 0) || 0;

  // Whose a booking is. In the family's Sheet each booking and trip name is its own person's (by,
  // stamped by the Sheet), shared with the family unless that person made it Just me (only). One
  // not synced yet has no by: it's yours. Who you are: your family sign-in, or (signed out) who
  // the Sheet last said you were.
  const signedIn = () => !!(window.AllisonOS && AllisonOS.account && AllisonOS.account.token());
  const meId = () => { const u = window.AllisonOS && AllisonOS.account && AllisonOS.account.user(); return (u && u.id) || ls.get(K.who, ''); };
  const mine = b => !!b && (!b.by || b.by === meId());
  const whose = b => (ls.json(K.people, {})[b.by] || '').trim();
  // A booking whose email is in this phone's Gmail (read here, or yours): someone else's shared booking came from theirs.
  const myMail = b => !!(b && b.source && b.source.msgId && (seen.has(b.source.msgId) || mine(b)));

  // The IndexedDB copy of the Sheet link and code this phone kept before aOS kept them: read once
  // to hand them over to aOS (handOver, below), then deleted. Opened once the old Travel Vintage
  // app's copy is moved over, at its address (../home/design.js).
  const keep = (() => {
    let db = null;
    const open = () => db || (db = Promise.resolve(window.aosDesign && aosDesign.moved).catch(() => {}).then(() => new Promise((res, rej) => {
      const r = indexedDB.open('allison-travel', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    })));
    const tx = (mode, fn) => open().then(d => new Promise((res, rej) => {
      const t = d.transaction('kv', mode), q = fn(t.objectStore('kv'));
      t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error);
    }));
    return {
      get: k => tx('readonly', s => s.get(k)).catch(() => null),
      set: (k, v) => tx('readwrite', s => v == null ? s.delete(k) : s.put(v, k)).catch(() => {}),
    };
  })();

  // What each item looked like at the last save: any change stamps a new
  // 'updated' time, and anything that vanished becomes a grave for the Sheet.
  const kinds = () => [['bookings', bookings], ['trips', trips]];
  function initShadow() {
    shadow.clear();
    kinds().forEach(([kind, arr]) => arr.forEach(it => {
      if (!it.updated) it.updated = it.created || 1;
      const { updated, ...rest } = it; shadow.set(kind + ':' + it.id, JSON.stringify(rest));
    }));
  }
  function track() {
    const now = Date.now(), have = new Set();
    kinds().forEach(([kind, arr]) => arr.forEach(it => {
      const k = kind + ':' + it.id, { updated, ...rest } = it, j = JSON.stringify(rest);
      have.add(k);
      if (shadow.get(k) !== j) { it.updated = now; shadow.set(k, j); delete graves[k]; }
    }));
    shadow.forEach((j, k) => { if (!have.has(k)) { graves[k] = now; shadow.delete(k); } });
  }
  initShadow();
  if (doubled.length) { ls.set(KEY, JSON.stringify({ bookings, trips })); ls.set(K.graves, JSON.stringify(graves)); }
  let storeWarned = false;
  function persist() {
    const ok = ls.set(KEY, JSON.stringify({ bookings, trips })) && ls.set(K.graves, JSON.stringify(graves));
    if (!ok && !storeWarned) { storeWarned = true; toast('This phone couldn’t save Travel: storage is full.' + (lastSyncAt ? ' Your bookings are safe in the family’s Google Sheet.' : ' Back up soon.')); }
    shareCal();
  }
  // Calendar's Travel layer: your bookings, just the fields Calendar shows, kept in your
  // own family account (home/welcome.js AllisonOS.layer), since Calendar can't read
  // this app's storage on an iPhone.
  const CAL_FIELDS = ['type', 'status', 'id', 'conf', 'notes', 'dep', 'depIso', 'arr', 'arrIso', 'airlineCode', 'flightNo', 'airline', 'from', 'to', 'fromName', 'toName', 'checkIn', 'checkOut', 'name', 'address', 'city', 'pickup', 'pickupIso', 'company', 'pickupPlace', 'dropoff', 'dropoffIso', 'dropPlace', 'start', 'end', 'title', 'place'];
  // The layer's name: 'travelv' at the old Travel Vintage address (it opens this same app, ../home/design.js),
  // 'travel' everywhere else, as the two apps did. On a phone with both on the Home Screen, each keeps its own
  // copy up to date and neither overwrites the other's; the server shows the two together as Travel
  // (functions/aOS/api, GET layer).
  const LAYER = /^\/travelvintage\//.test(location.pathname) ? 'travelv' : 'travel';
  function calLayer() {
    // a private booking goes with its email's ids, so Calendar's Ipsy leaves that email out too
    const priv = b => b.private ? { private: true, msgId: (b.source && b.source.msgId) || '', threadId: (b.source && b.source.threadId) || '' } : {};
    // a flight's true moments, once live status knows them (depIsoOf): Calendar places it right in any zone
    const when = b => b.type !== 'flight' ? {} : { ...(depIsoOf(b) ? { depIso: depIsoOf(b) } : {}), ...(arrIsoOf(b) ? { arrIso: arrIsoOf(b) } : {}) };
    return { bookings: bookings.filter(b => b && b.status !== 'cancelled' && !b.fromCal && !b.calUid && !b.calSig).map(b => ({ ...Object.fromEntries(CAL_FIELDS.filter(k => b[k] != null && b[k] !== '').map(k => [k, typeof b[k] === 'string' ? b[k].slice(0, 500) : b[k]])), ...when(b), ...priv(b) })) };
  }
  function shareCal() {
    const L = window.AllisonOS && AllisonOS.layer; if (!L) return;
    L.share(LAYER, calLayer());
  }
  addEventListener('load', () => { if (ls.get(KEY, null)) shareCal(); });
  function save() { track(); persist(); if (signedIn()) scheduleSync(); }
  const saveSeen = () => ls.set(K.seen, JSON.stringify([...seen].slice(-4000)));
  const saveLive = () => ls.set(K.live, JSON.stringify(live));

  // ---------------------------------------------------------------------
  // Dates
  // ---------------------------------------------------------------------
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const todayStr = () => ymd(new Date());
  // A wall time like "2026-10-16T07:05" as a moment: exact when the email
  // gave the time zone, otherwise read as this phone's own time.
  const moment = (at, iso) => { const t = Date.parse(iso || ''); if (!isNaN(t)) return t; if (!at) return NaN; return Date.parse(at.length === 10 ? at + 'T12:00' : at); };
  const dOf = at => at ? new Date(at.slice(0, 10) + 'T12:00') : null;
  const fmtDay = (at, o = {}) => { const d = dOf(at); return d ? d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...o }) : ''; };
  const fmtTime = at => { if (!at || at.length < 16) return ''; const [h, m] = at.slice(11, 16).split(':').map(Number); const d = new Date(2000, 0, 1, h, m); return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  function fmtRange(a, b) {
    const da = dOf(a), db = dOf(b || a);
    if (!da) return '';
    const sameYear = da.getFullYear() === db.getFullYear(), thisYear = da.getFullYear() === new Date().getFullYear();
    if (a.slice(0, 10) === (b || a).slice(0, 10)) return da.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(thisYear ? {} : { year: 'numeric' }) });
    const left = da.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
    const right = db.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear && thisYear ? {} : { year: 'numeric' }) });
    return left + ' – ' + right;
  }
  function until(t) {
    const m = Math.round((t - Date.now()) / 6e4);
    if (m < 0) return '';
    if (m < 60) return 'in ' + m + ' min';
    if (m < 36 * 60) { const h = Math.floor(m / 60), r = m % 60; return 'in ' + h + ' h' + (r && h < 10 ? ' ' + r + ' min' : ''); }
    const days = Math.round((dOf(ymd(new Date(t))) - dOf(todayStr())) / D);   // both on this phone's calendar (toISOString is UTC: a late flight read as the day after)
    return days <= 1 ? 'tomorrow' : 'in ' + days + ' days';
  }
  const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };

  // ---------------------------------------------------------------------
  // Bookings -> trips
  // ---------------------------------------------------------------------
  // A check-in with no time given sorts after that day's flights, and a
  // check-out with none before them: you arrive, then check in.
  const startOf = b => b.type === 'flight' ? b.dep : b.type === 'hotel' ? (b.checkIn ? b.checkIn + 'T' + (b.checkInTime || '23:00') : '') : b.type === 'car' ? b.pickup : b.start;
  const endOf = b => (b.type === 'flight' ? b.arr : b.type === 'hotel' ? (b.checkOut ? b.checkOut + 'T' + (b.checkOutTime || '06:00') : '') : b.type === 'car' ? b.dropoff : b.end) || startOf(b);
  // A flight's live leg (refreshLive) knows the true moment of its scheduled departure and arrival
  // (departure.scheduled.utc). For a booking read from the words of an email, with no zone of its own, that is
  // the instant to count down to, call Now, open the live window on and send to Calendar, so it is right when
  // this phone is in another zone. A zone the email gave comes first; with no live leg, the wall clock is read
  // as this phone's (moment, above).
  const liveIso = (b, k) => {
    const x = live[b.id], s = x && x.leg && x.leg[k] && x.leg[k].scheduled && x.leg[k].scheduled.utc;
    const t = s ? Date.parse(String(s).replace(' ', 'T').replace(/(T\d\d:\d\d)Z$/, '$1:00Z')) : NaN;
    return isNaN(t) ? '' : new Date(t).toISOString();
  };
  const depIsoOf = b => b.depIso || (b.type === 'flight' ? liveIso(b, 'departure') : '');
  const arrIsoOf = b => b.arrIso || (b.type === 'flight' ? liveIso(b, 'arrival') : '');
  const startT = b => b.type === 'flight' ? moment(b.dep, depIsoOf(b)) : b.type === 'car' ? moment(b.pickup, b.pickupIso) : moment(startOf(b));
  const endT = b => b.type === 'flight' ? moment(b.arr || b.dep, b.arr ? arrIsoOf(b) : depIsoOf(b)) : b.type === 'car' ? moment(b.dropoff || b.pickup, b.dropoff ? b.dropoffIso : b.pickupIso) : moment(endOf(b));
  const alive = () => bookings.filter(b => startOf(b));
  // A booking with no date (Frontier's emails sometimes leave it out) isn't on any day yet:
  // it waits in "To check" for a date from the calendar, the AI or you.
  // (One whose email is months old is long past by now, so it isn't listed: reading the last year of mail again must not make a backlog.)
  const staleUndated = b => !startOf(b) && !!(b.source && b.source.date) && Date.now() - b.source.date > 120 * D;
  const undated = () => bookings.filter(b => !startOf(b) && b.status !== 'cancelled' && !b.ride && !staleUndated(b));
  const isPast = b => { const t = endT(b); return !isNaN(t) && t < Date.now() - 6 * H; };
  // To check: undated bookings, and upcoming ones read from the words of an email. Past ones are history, not a to-do.
  const checkList = () => [...undated(), ...alive().filter(b => b.guess && !isPast(b))];
  const city = code => P.AIRPORTS[code] || code || '';
  const flightName = b => ((b.airlineCode || '') + ' ' + (b.flightNo || '')).trim() || b.airline || 'Flight';
  function titleOf(b) {
    if (b.type === 'flight') return flightName(b) + ' · ' + (b.from || '?') + ' → ' + (b.to || '?');
    if (b.type === 'hotel') return b.name || 'Hotel';
    if (b.type === 'car') return carCo(b) + (b.carClass ? ' · ' + b.carClass : '');
    return b.title || 'Booking';
  }
  // ---------------------------------------------------------------------
  // Check in after the drive. On the day you fly in, the hotel's check-in comes after the flight lands
  // (BAGS_MIN to get off and collect bags), the car is picked up, and the drive from there to the hotel:
  // never before the hotel's own check-in time. The drive is from travel/api/drive (OpenStreetMap: Photon
  // finds the places, OSRM the route), kept on this phone by its two places; until it answers, or when it
  // can't, DRIVE_GUESS minutes.
  // ---------------------------------------------------------------------
  const BAGS_MIN = 30, DRIVE_GUESS = 45;
  // Wall-clock times ('2026-10-16T17:05', the place's own clock) plus minutes, still on that clock.
  const addMin = (at, m) => { const t = Date.parse(at.slice(0, 16) + ':00Z'); return isNaN(t) ? at : new Date(t + m * 6e4).toISOString().slice(0, 16); };
  const wall = at => /^20\d\d-\d\d-\d\dT\d\d:\d\d/.test(at || '') ? at.slice(0, 16) : '';
  function arrival(h, items) {
    if (h.type !== 'hotel' || !h.checkIn || h.status === 'cancelled') return null;
    const day = h.checkIn, ok = b => b !== h && b.status !== 'cancelled';
    const fl = items.filter(b => ok(b) && b.type === 'flight' && wall(b.arr).slice(0, 10) === day).sort((a, b) => a.arr.localeCompare(b.arr)).pop();
    if (!fl) return null;
    const landed = addMin(wall(fl.arr), BAGS_MIN);
    const car = items.filter(b => ok(b) && b.type === 'car' && wall(b.pickup).slice(0, 10) === day).pop();
    const ready = car && wall(car.pickup) > landed ? wall(car.pickup) : landed;
    const code = /^[A-Z]{3}$/.test(fl.to || '') ? fl.to : '';
    const from = (car && car.pickupPlace) || [code && code + ' airport', fl.toName || city(code)].filter(Boolean).join(', ');
    const to = h.address || [h.name, h.city].filter(Boolean).join(', ');
    const d = driveMin(from, to, car && car.pickupPlace ? '' : code);   // from the airport itself: Photon looks for the aerodrome
    const at = addMin(ready, d.min);
    const posted = h.checkInTime ? h.checkIn + 'T' + h.checkInTime : '';
    return { at: posted > at ? posted : at, min: d.min, routed: d.routed, from: car ? 'car' : (code || 'the airport'), posted };
  }
  const drives = ls.json(K.drive, {});
  const driving = new Set();
  // Minutes from one place to the other: {min, routed}. Asks the server once for a pair it doesn't have (a failed
  // answer is tried again the next day), then shows the trip again.
  function driveMin(from, to, code) {
    const k = (from + '|' + to).toLowerCase().slice(0, 400), x = drives[k];
    if (x && x.min) return { min: x.min, routed: true };
    if (from && to && !driving.has(k) && !(x && Date.now() - x.at < D)) {
      driving.add(k);
      setTimeout(async () => {
        if (liveAvail === false) { driving.delete(k); return; }   // no server here (liveAvail, below)
        let min = 0;
        try {
          const r = await aosFetch(API + 'drive?' + new URLSearchParams({ from: from.slice(0, 160), to: to.slice(0, 160), ...(code ? { airport: code } : {}) }), { headers: { 'X-Travel': '1' }, cache: 'no-store' }, true);
          const j = await r.json();
          if (j && j.ok && j.min > 0 && j.min < 600) min = Math.round(j.min);
          else if (j && j.error === 'signin') { driving.delete(k); return; }   // signed out: asked again once signed in
        } catch {}
        drives[k] = min ? { min, at: Date.now() } : { at: Date.now() };
        const keys = Object.keys(drives); keys.slice(0, Math.max(0, keys.length - 100)).forEach(o => delete drives[o]);
        ls.set(K.drive, JSON.stringify(drives));
        driving.delete(k);
        if (min && !$('tripPage').hidden && st.trip) renderTrip();
      }, 0);
    }
    return { min: DRIVE_GUESS, routed: false };
  }
  // Where people usually fly from: the most common first departure of a trip.
  let homeAirport = '';
  // A booking pinned to a trip (b.trip: its trip's id, from the Trip row on a booking or Ipsy's move_booking) is in that
  // trip whatever its dates, and pinned bookings take no part in the joining below; the rest are grouped by time as
  // ever. So a Savannah car and stay pinned together stay apart from a Jensen Beach trip on the same days.
  // (tripWith and tripApart, how a booking was moved before pins, still work for bookings that aren't pinned.)
  function groupTrips() {
    const dated = alive().filter(b => !b.ride).sort((a, b) => startOf(a).localeCompare(startOf(b)));
    const pins = new Map();
    for (const b of dated) if (b.trip) pins.set(b.trip, [...(pins.get(b.trip) || []), b]);
    const list = dated.filter(b => !b.trip);
    const groups = [];
    let cur = null;
    for (const b of list) {
      const s = startOf(b), e = endOf(b);
      if (cur && !b.tripApart && !cur.solo && (dOf(s) - dOf(cur.end)) / D <= 1) { cur.items.push(b); if (e > cur.end) cur.end = e; }
      else { cur = { items: [b], start: s, end: e, solo: !!b.tripApart }; groups.push(cur); }     // a booking taken out of its trip stands alone
    }
    // One reservation is one trip: neighbouring groups that share a confirmation code (an Alaska booking with a flight out and a
    // flight home), or where the next one leaves from the place the last one flew to (away from home, within two weeks), join up.
    const out = {}; dated.forEach(b => { if (b.type === 'flight' && b.from) out[b.from] = (out[b.from] || 0) + 1; });
    const home0 = Object.entries(out).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const fl = g => g.items.filter(b => b.type === 'flight' && b.status !== 'cancelled');
    const joinGroups = (a, c) => {
      a.ids = (a.ids || [a.items[0].id]).concat(c.ids || [c.items[0].id]);
      a.solo = false;
      a.items = a.items.concat(c.items).sort((x, y) => startOf(x).localeCompare(startOf(y)));
      if (c.start < a.start) a.start = c.start;
      if (c.end > a.end) a.end = c.end;
      groups.splice(groups.indexOf(c), 1);
    };
    for (let i = 0; i < groups.length - 1;) {
      const a = groups[i], c = groups[i + 1];
      // a code shared by two trips joins them when they are close in time (a flight out and one home); months apart is another trip
      const ca = new Set(a.items.map(b => b.conf).filter(Boolean)), shared = (dOf(c.start) - dOf(a.end)) / D <= 30 && c.items.some(b => b.conf && ca.has(b.conf));
      const last = fl(a).pop(), first = fl(c)[0];
      const chain = !!(last && first && last.to && last.to === first.from && last.to !== home0 && (dOf(c.start) - dOf(a.end)) / D <= 14);
      if (!a.solo && !c.solo && (shared || chain)) joinGroups(a, c); else i++;
    }
    // Bookings you put in a trip by hand ("put the hotel in the San Diego trip") point at one in the other trip.
    for (let again = true; again;) {
      again = false;
      for (const g of groups) {
        const hit = g.items.find(b => b.tripWith && groups.some(o => o !== g && o.items.some(x => x.id === b.tripWith)));
        if (hit) { const o = groups.find(o => o !== g && o.items.some(x => x.id === hit.tripWith)); const [first, second] = groups.indexOf(g) < groups.indexOf(o) ? [g, o] : [o, g]; joinGroups(first, second); again = true; break; }
      }
    }
    // The pinned trips: one each, from its first booking to its last, its id the pin's (so its name stays put)
    for (const [pin, items] of pins) groups.push({ items, pin, start: startOf(items[0]), end: items.reduce((e, b) => endOf(b) > e ? endOf(b) : e, endOf(items[0])) });
    groups.sort((a, b) => a.start.localeCompare(b.start));
    // An Uber or Lyft ride joins the trip it was taken on (a day either side,
    // for the ride to the airport); a ride at home isn't a trip, so it isn't shown.
    for (const r of alive().filter(b => b.ride)) {
      const t = +dOf(startOf(r)), g = (r.trip && groups.find(g => g.pin === r.trip)) || groups.find(g => t >= +dOf(g.start) - D && t <= +dOf(g.end) + D);
      if (g) g.items.push(r);
    }
    const origins = {};
    groups.forEach(g => { const f = g.items.find(b => b.type === 'flight' && b.from); if (f) origins[f.from] = (origins[f.from] || 0) + 1; });
    homeAirport = Object.entries(origins).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const names = new Map(trips.map(t => [t.id, t]));
    groups.forEach(g => {
      g.id = g.pin || g.items[0].id;
      g.auto = autoName(g);
      g.name = names.get(g.id)?.name || (g.ids || []).map(i => names.get(i)?.name).find(Boolean) || g.auto;
      g.live = g.items.filter(b => b.status !== 'cancelled');
      g.startT = Math.min(...g.items.map(startT).filter(x => !isNaN(x)));
      g.endT = Math.max(...g.items.map(endT).filter(x => !isNaN(x)));
      g.past = g.endT < Date.now() - 6 * H;
      g.check = g.items.filter(b => b.guess && !isPast(b)).length;
      g.gaps = g.items.filter(b => !b.private && !isPast(b) && b.status !== 'cancelled' && !b.ride && P.missingFields(b).length).length;     // something Have Ipsy check could be asked for
    });
    return groups;
  }
  function autoName(g) {
    const hotel = g.items.find(b => b.type === 'hotel' && b.status !== 'cancelled');
    if (hotel && hotel.city) return hotel.city;
    const flights = g.items.filter(b => b.type === 'flight' && b.status !== 'cancelled');
    const away = flights.find(f => f.to && f.to !== homeAirport);
    if (away) return (away.toName && !/airport|international/i.test(away.toName) ? away.toName : city(away.to));
    const car = g.items.find(b => b.type === 'car' && b.city);
    if (car) return car.city;
    if (hotel) return hotel.name;
    return titleOf(g.items[0]);
  }

  // ---------------------------------------------------------------------
  // Sheets (bottom sheets and pages), toast - the same behaviour as Notes
  // ---------------------------------------------------------------------
  const focusStack = [];
  const lockPage = () => document.documentElement.classList.toggle('locked', [...document.querySelectorAll('.sheetwrap')].some(w => !w.hidden));
  function openSheet(id) { focusStack.push(document.activeElement); $(id).hidden = false; lockPage(); }
  function closeSheet(id) { $(id).hidden = true; lockPage(); const f = focusStack.pop(); if (f && f.focus && document.contains(f)) f.focus(); }
  const closers = { bkSheet: () => finishBooking(), tripPage: () => finishTrip() };
  const closeWrap = w => (closers[w.id] || (() => closeSheet(w.id)))();
  document.querySelectorAll('.sheetwrap').forEach(w => w.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeWrap(w); }));
  if (window.visualViewport) {
    const vv = window.visualViewport, root = document.documentElement.style;
    const fit = () => { root.setProperty('--vvh', vv.height + 'px'); root.setProperty('--vvt', vv.offsetTop + 'px'); };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }
  document.addEventListener('focusin', e => {
    const el = e.target;
    if (el.matches && el.matches('input, textarea') && el.closest('.sheetbody')) setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 350);
  });
  // Drag a sheet down by its handle or title bar to close it.
  document.querySelectorAll('.sheetwrap').forEach(w => {
    const sheet = w.querySelector('.sheet'), scrim = w.querySelector('.scrim');
    if (sheet.classList.contains('page')) return;
    let y0 = null, t0 = 0, dy = 0, dragging = false, suppress = false;
    const reset = () => { sheet.classList.remove('dragging', 'settling'); sheet.style.transform = ''; scrim.style.opacity = ''; };
    const start = (y, target) => { if (!target.closest('.grab, .sheethead')) { y0 = null; return; } y0 = y; t0 = Date.now(); dy = 0; dragging = false; };
    const move = (y, e) => {
      if (y0 === null) return;
      dy = y - y0;
      if (!dragging) { if (dy < 8) return; dragging = true; sheet.classList.add('dragging'); }
      if (e.cancelable) e.preventDefault();
      const d = Math.max(0, dy);
      sheet.style.transform = 'translateY(' + d + 'px)';
      scrim.style.opacity = String(Math.max(0, 1 - d / sheet.offsetHeight));
    };
    const end = () => {
      if (y0 === null) return;
      y0 = null;
      if (!dragging) return;
      suppress = true; setTimeout(() => { suppress = false; }, 50);
      const fast = dy / Math.max(1, Date.now() - t0) > 0.5;
      sheet.classList.remove('dragging'); sheet.classList.add('settling');
      if (dy > 110 || (fast && dy > 30)) { sheet.style.transform = 'translateY(100%)'; scrim.style.opacity = '0'; setTimeout(() => { closeWrap(w); reset(); }, 260); }
      else { sheet.style.transform = ''; scrim.style.opacity = ''; setTimeout(reset, 300); }
    };
    sheet.addEventListener('touchstart', e => { if (e.touches.length === 1) start(e.touches[0].clientY, e.target); }, { passive: true });
    sheet.addEventListener('touchmove', e => move(e.touches[0].clientY, e), { passive: false });
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', end);
    sheet.addEventListener('mousedown', e => { if (e.button === 0) start(e.clientY, e.target); });
    window.addEventListener('mousemove', e => move(e.clientY, e));
    window.addEventListener('mouseup', end);
    sheet.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); } }, true);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = [...document.querySelectorAll('.sheetwrap')].reverse().find(w => !w.hidden);
    if (open) closeWrap(open);
  });
  // Switches with a sliding glass thumb: the shared AllisonOS one (home/slide.js),
  // for the section bar and the Trips filter.
  const slide = (window.AllisonOS && window.AllisonOS.slide) || (() => {});
  const tabBar = document.querySelector('.tabs'), whenBox = $('whenChips');
  const slideTabs = jump => slide(tabBar, tabBar.querySelector('.tab[aria-selected="true"]'), 'tabs', { jump });
  const slideWhen = jump => slide(whenBox, whenBox.querySelector('[aria-pressed="true"]'), 'when', { jump });
  window.addEventListener('resize', () => { slideTabs(true); slideWhen(true); });
  addEventListener('aos:design', () => requestAnimationFrame(() => { slideTabs(true); slideWhen(true); }));   // Futura and the system font are different widths
  let toastTimer;
  function toast(msg, undo, ms) {
    $('toastMsg').textContent = msg;
    $('toastAct').hidden = !undo;
    $('toastAct').onclick = () => { undo(); $('toast').hidden = true; };
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms || 4000);
  }
  function animateIn(el) { el.classList.add('enter'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('enter'), 900); }

  // The pill at the top while Gmail is read.
  let pillAt = 0, pillTimer = null;
  function busyPill(text) {
    const p = $('syncPill');
    if (text) {
      clearTimeout(pillTimer);
      if (p.hidden) pillAt = Date.now();
      p.classList.remove('out', 'done'); p.hidden = false; $('syncPillTxt').textContent = text;
      return;
    }
    if (p.hidden || p.classList.contains('out')) return;
    clearTimeout(pillTimer);
    pillTimer = setTimeout(() => { p.classList.add('out'); pillTimer = setTimeout(() => { p.hidden = true; p.classList.remove('out', 'done'); }, 450); }, Math.max(0, 900 - (Date.now() - pillAt)));
  }
  function pillDone(text) {
    const p = $('syncPill');
    if (p.hidden) return;
    clearTimeout(pillTimer);
    p.classList.add('done'); $('syncPillTxt').textContent = text;
    pillTimer = setTimeout(() => { p.classList.add('out'); pillTimer = setTimeout(() => { p.hidden = true; p.classList.remove('out', 'done'); }, 450); }, 1300);
  }

  // Files out: the phone's share menu, else a download.
  function download(file) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  async function shareOut(file, title) {
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'shared'; } }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
    download(file); return 'downloaded';
  }

  // ---------------------------------------------------------------------
  // Links out: searches and places
  // ---------------------------------------------------------------------
  const mdY = d => d ? d.slice(5, 7) + '/' + d.slice(8, 10) + '/' + d.slice(0, 4) : '';
  const LINKS = {
    // Google documents no URL format for these; a plain-words search in q=
    // is what the sites themselves put in the address bar.
    googleFlights: (from, to, out, back) => 'https://www.google.com/travel/flights?q=' + encodeURIComponent(['Flights', from ? 'from ' + from : '', to ? 'to ' + to : '', out ? 'on ' + out : '', back ? 'through ' + back : ''].filter(Boolean).join(' ')),
    googleHotels: (place, cin, cout) => 'https://www.google.com/travel/search?q=' + encodeURIComponent(['Hotels in', place || '', cin ? cin : '', cout ? 'to ' + cout : ''].filter(Boolean).join(' ')),
    marriott: (place, cin, cout) => 'https://www.marriott.com/search/findHotels.mi?' + new URLSearchParams({ 'destinationAddress.destination': place || '', ...(cin ? { fromDate: mdY(cin) } : {}), ...(cout ? { toDate: mdY(cout) } : {}) }),
    kayakCars: (place, a, b) => 'https://www.kayak.com/cars/' + encodeURIComponent(place || '') + (a ? '/' + a + (b ? '/' + b : '') : ''),
    national: () => 'https://www.nationalcar.com/',
    maps: q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q),
    directions: q => 'https://maps.apple.com/?daddr=' + encodeURIComponent(q) + '&dirflg=d',   // Apple Maps, driving directions from here
    mailApp: threadId => '../mail/?thread=' + encodeURIComponent(threadId),
    gmailWeb: msgId => 'https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(msgId),
  };
  // Where a booking's directions go (Apple Maps), or '': the hotel (its name and address), the car's pick-up (its return
  // once it's out), the parking lot, a flight's airport (where it leaves from; where it lands once it has left), a ride's
  // drop-off.
  function navTarget(b) {
    const now = Date.now(), airport = code => code ? (P.AIRPORTS[code] && P.AIRPORTS[code] !== code ? P.AIRPORTS[code] + ' ' : '') + code + ' Airport' : '';
    if (b.status === 'cancelled') return '';
    if (b.type === 'hotel') return [b.name, b.address || b.city].filter(Boolean).join(', ');
    if (b.type === 'car') { const out = b.pickup && moment(b.pickup, b.pickupIso) <= now; return (out && b.dropPlace) || b.pickupPlace || ''; }
    // the airport by its code ("Denver DEN Airport"): fromName and toName are the cities, which would route to the middle of town
    const port = (code, name) => airport(code) || (name ? (/airport/i.test(name) ? name : name + ' Airport') : '');
    if (b.type === 'flight') return startT(b) > now ? port(b.from, b.fromName) : port(b.to, b.toName);
    if (b.parking) return [b.place, b.airport && airport(b.airport)].filter(Boolean).join(', ');
    if (b.ride && b.place) return b.place.split(' → ').pop();
    return b.place || '';
  }
  const navLink = (b, cls) => { const q = navTarget(b); return q ? '<a class="' + cls + '" href="' + esc(LINKS.directions(q)) + '" target="_blank" rel="noopener noreferrer" aria-label="Directions to ' + esc(q) + ' in Maps">' + I.nav + '</a>' : ''; };
  const linkRow = (href, title, sub, icon, keep) => '<a class="rowbtn" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"><span class="ic">' + (icon || I.search) + '</span><span>' + esc(title) + (sub ? '<span class="sub"' + (keep ? ' translate="no"' : '') + '>' + esc(sub) + '</span>' : '') + '</span></a>';   // keep: the sub is the family's (a place), left as it is in Russian
  // A place in words for a search: a city name beats an airport code.
  const placeWords = x => (P.AIRPORTS[String(x || '').toUpperCase()] || x || '').replace(/ (JFK|LaGuardia|O'Hare|Midway|Hobby|Heathrow|Gatwick|Orly)$/i, '');

  // ---------------------------------------------------------------------
  // Render: the trips list
  // ---------------------------------------------------------------------
  // Airport parking (parse.js, parkingFromText). Each pass goes with the flight that leaves that airport on the day you drive
  // in: with passes for several trips in the email, the day sorts out which is which. Two for the same day (a changed
  // booking): the newest email's.
  const dayOf = v => String(v || '').slice(0, 10);
  const isParking = b => !!(b && b.type === 'other' && b.parking && b.status !== 'cancelled');
  function flightForParking(p) {
    if (!isParking(p) || !dayOf(p.start)) return null;
    return alive().filter(f => f.type === 'flight' && f.status !== 'cancelled' && dayOf(f.dep) === dayOf(p.start) && (!p.airport || !f.from || f.from === p.airport))
      .sort((a, b) => startT(a) - startT(b))[0] || null;
  }
  function parkingForFlight(f) {
    if (!f || f.type !== 'flight') return null;
    return alive().filter(p => isParking(p) && dayOf(p.start) === dayOf(f.dep) && flightForParking(p) === f)
      .sort((a, b) => ((b.source && b.source.date) || 0) - ((a.source && a.source.date) || 0))[0] || null;
  }
  const qrButton = p => '<button class="chip glass qrbtn" type="button" data-qr="' + esc(p.id) + '"><span class="ic">' + I.qr + '</span><span>Parking QR code<span class="sub" translate="no">' + esc(p.place || 'Show it at the gate') + '</span></span></button>';
  // The pass, full screen: its QR code drawn here (qrcode.js), black on white and large, as the gate's scanner wants it,
  // with the lot, the reference and the plate under it; works offline.
  function showQr(id) {
    const p = bookings.find(b => b.id === id); if (!p || !p.qr || !window.qrcode) return;
    let q;
    try { q = qrcode(0, 'M'); q.addData(p.qr); q.make(); } catch { return toast('Couldn’t draw this QR code. Open the email instead.'); }
    const n = q.getModuleCount(), m = 4;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    const f = flightForParking(p);
    const box = document.createElement('div');
    box.className = 'qrsheet'; box.id = 'qrSheet'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Parking QR code');
    box.innerHTML = '<div class="qrcard"><div class="qrhead"><div><p class="k">' + I.parking + 'Parking pass</p><h2 translate="no">' + esc(p.place || 'Parking') + '</h2></div>'
      + '<button class="iconbtn okbtn" type="button" id="qrDone" aria-label="Done">' + I.tick + '</button></div>'
      + '<svg class="qrcode" viewBox="0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m) + '" role="img" aria-label="QR code for ' + esc(p.conf || 'the parking pass') + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>'
      + '<dl class="qrfacts">' + [['Reference', p.conf], ['Plate', p.plate], ['In', p.start ? fmtDay(p.start) + (fmtTime(p.start) ? ' · ' + fmtTime(p.start) : '') : ''], ['Out', p.end ? fmtDay(p.end) + (fmtTime(p.end) ? ' · ' + fmtTime(p.end) : '') : ''],
        ['For', f ? flightName(f) + ' · ' + (f.from || '') + ' → ' + (f.to || '') : '']].filter(x => x[1]).map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd translate="no">' + esc(v) + '</dd></div>').join('') + '</dl>'
      + '<p class="hint">Turn your screen brightness up and hold the code about six inches from the scanner.</p></div>';
    const was = document.activeElement;
    const close = () => { box.remove(); document.removeEventListener('keydown', key, true); if (was && was.focus) try { was.focus({ preventScroll: true }); } catch {} };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    box.addEventListener('click', e => { if (e.target === box || e.target.closest('#qrDone')) close(); });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(box);
    $('qrDone').focus({ preventScroll: true });
  }
  function statusPill(b) {
    if (b.status === 'cancelled') return '<span class="st bad">Canceled</span>';
    const l = b.type === 'flight' && flightState(b);
    if (l && !(l.wait && b.guess)) return '<span class="st ' + l.cls + '">' + esc(l.text) + '</span>';
    if (!startOf(b)) return '<span class="st warn">Needs a date</span>';
    if (b.guess && !isPast(b)) return '<span class="st warn">Check details</span>';
    return '';
  }
  // The Next cards: the next thing to happen, then the trip's other stages still to come, a card each in the order they
  // happen (its parking, flight, rental car and hotel), swiped through like a carousel; the stage chips under them say
  // which is shown and jump to one. One stage: just its card.
  const STAGE = { parking: 'Parking', flight: 'Flight', car: 'Car', hotel: 'Hotel' };
  const stageOf = b => b.parking ? 'parking' : b.type;
  function heroHTML(groups) {
    const now = Date.now();
    const soon = alive().filter(b => !b.ride && b.status !== 'cancelled' && !heroDone.has(b.id) && endT(b) > now - H && startT(b) < now + 14 * D);
    const flightsIn = d => soon.filter(f => f.type === 'flight' && (f.dep || '').slice(0, 10) === d && startT(f) > now - 30 * 6e4);
    // On the day you fly in, the flight and the car come before the hotel check-in (arrival).
    const all = soon.slice();
    const key = b => {
      if (b.type !== 'hotel' || startT(b) <= now || !flightsIn(b.checkIn).length) return startT(b);
      const a = arrival(b, all);
      return Math.max(a ? moment(a.at) : startT(b), ...flightsIn(b.checkIn).map(endT)) + 1;
    };
    const next = soon.sort((a, b) => key(a) - key(b))[0];
    if (!next) return '';
    // the stages of next's trip still to come: the next of each kind, in the order they happen
    const trip = groups.find(g => g.items.some(b => b.id === next.id));
    const pool = trip ? soon.filter(b => trip.items.some(x => x.id === b.id)) : [next];
    const stages = [next];
    for (const kind of Object.keys(STAGE)) { const f = pool.find(b => stageOf(b) === kind); if (f && !stages.includes(f)) stages.push(f); }
    stages.sort((a, b) => key(a) - key(b));
    const label = (b, i) => { const s = startT(b); return s <= now ? 'Now' : (i ? (STAGE[stageOf(b)] || 'Then') : 'Next') + ' · ' + until(s); };
    // the parking pass for these stages, its QR code a tap away
    const pass0 = stages.find(b => isParking(b) && b.qr) || stages.map(b => b.type === 'flight' && parkingForFlight(b)).find(p => p && p.qr);
    const pass = pass0 && !heroDone.has(pass0.id) ? pass0 : null;   // ticked off (the pass or its card): gone from here, still on its trip
    const qr = p => '<div class="qrslot">' + qrButton(p) + '<button class="herodone" type="button" data-done="' + esc(p.id) + '" aria-label="Done with parking: take the pass off the Next cards">' + I.tick + '</button></div>';
    if (stages.length === 1) return heroCard(next, label(next, 0), now) + (pass ? qr(pass) : '');
    const at = Math.max(0, stages.findIndex(b => b.id === st.heroAt));
    return '<div class="herocar"><div class="herotrack" id="heroTrack" aria-label="This trip, a card for each stage">'
      + stages.map((b, i) => heroCard(b, label(b, i), now, i)).join('') + '</div>'
      + '<div class="chips stagebar" id="heroStages" role="group" aria-label="Show a stage">' + stages.map((b, i) => '<button class="chip glass" type="button" data-stage="' + i + '" data-id="' + esc(b.id)
        + '" aria-pressed="' + (i === at) + '">' + (b.parking ? I.parking : I[b.type] || I.other) + esc(STAGE[stageOf(b)] || titleOf(b)) + '</button>').join('') + '</div></div>'
      + (pass ? qr(pass) : '');
  }
  // One Next card. i: its place in the carousel, if it is in one.
  function heroCard(next, k, now, i) {
    let h = '<button class="hero glass" type="button" data-bk="' + esc(next.id) + '"' + (i != null ? ' data-slide="' + i + '"' : '') + ' style="--tint:var(--' + ({ flight: 'fl', hotel: 'ho', car: 'ca' }[next.type] || 'fl') + ')">';
    h += '<p class="k">' + (next.parking ? I.parking : I[next.type] || I.other) + esc(k) + '</p>';
    if (next.type === 'flight') {
      h += '<div class="route" translate="no"><div class="ap"><b>' + esc(next.from || '—') + '</b><span>' + esc(next.fromName || city(next.from)) + '</span></div><div class="line">' + I.plane + '</div>'
        + '<div class="ap r"><b>' + esc(next.to || '—') + '</b><span>' + esc(next.toName || city(next.to)) + '</span></div></div>';
      const tm = flightTimes(next);
      h += tm || '<div class="when" translate="no">' + esc(flightName(next)) + ' · ' + esc(fmtDay(next.dep)) + (fmtTime(next.dep) ? ' · ' + esc(fmtTime(next.dep)) : '') + '</div>';
      if (tm) h += '<div class="when" translate="no">' + esc(flightName(next)) + ' · ' + esc(fmtDay(next.dep)) + '</div>';
      const l = liveView(next);
      const bits = [];
      const gate = (l && l.gate) || next.gate, term = (l && l.terminal) || next.terminal;
      if (term) bits.push('Terminal ' + term);
      if (gate) bits.push('Gate ' + gate);
      if (next.seat) bits.push('Seat ' + next.seat);
      if (next.conf) bits.push('Conf. ' + next.conf);
      if (bits.length) h += '<div class="sub">' + esc(bits.join(' · ')) + '</div>';
    } else if (next.type === 'hotel') {
      const inStay = next.checkIn <= todayStr();
      h += '<h3' + (next.name ? ' translate="no"' : '') + '>' + esc(next.name || 'Hotel') + '</h3><div class="when">' + (inStay ? 'Check out ' + esc(fmtDay(next.checkOut)) : 'Check in ' + esc(fmtDay(next.checkIn)) + (next.checkInTime ? ' · from ' + esc(fmtTime(next.checkIn + 'T' + next.checkInTime)) : '')) + '</div>';
      h += '<div class="sub">' + esc([next.address, next.conf ? 'Conf. ' + next.conf : ''].filter(Boolean).join(' · ')) + '</div>';
    } else if (next.type === 'car') {
      const out = next.pickup && moment(next.pickup, next.pickupIso) <= now;
      h += '<h3' + (carCo(next) !== 'Rental car' ? ' translate="no"' : '') + '>' + esc(carCo(next)) + '</h3><div class="when">' + (out ? 'Return ' + esc(fmtDay(next.dropoff)) + ' · ' + esc(fmtTime(next.dropoff)) : 'Pick up ' + esc(fmtDay(next.pickup)) + (fmtTime(next.pickup) ? ' · ' + esc(fmtTime(next.pickup)) : '')) + '</div>';
      h += '<div class="sub">' + esc([out ? next.dropPlace : next.pickupPlace, next.conf ? 'Conf. ' + next.conf : ''].filter(Boolean).join(' · ')) + '</div>';
    } else if (next.parking) {
      const inLot = moment(next.start) <= now;
      h += '<h3 translate="no">' + esc(next.place || 'Parking') + '</h3><div class="when">' + (inLot ? 'Exit ' + esc(fmtDay(next.end)) + (fmtTime(next.end) ? ' · ' + esc(fmtTime(next.end)) : '') : 'In ' + esc(fmtDay(next.start)) + (fmtTime(next.start) ? ' · ' + esc(fmtTime(next.start)) : '')) + '</div>';
      h += '<div class="sub">' + esc([next.plate ? 'Plate ' + next.plate : '', next.conf ? 'Conf. ' + next.conf : ''].filter(Boolean).join(' · ')) + '</div>';
    } else {
      h += '<h3' + (next.title ? ' translate="no"' : '') + '>' + esc(titleOf(next)) + '</h3><div class="when">' + esc(fmtDay(startOf(next))) + '</div>';
    }
    const pill = statusPill(next);
    const x = next.type === 'flight' && liveView(next) && live[next.id];
    const asOf = x ? (inflight.has(next.id) ? 'Checking…' : 'Checked ' + ago(x.at)) : '';
    if (pill) h += '<div class="meta">' + pill + (asOf ? '<span class="asof">' + esc(asOf) + '</span>' : '') + '</div>';
    // its tick: done with this stage, off the Next cards (beside the card, not in it: a button can't hold a button)
    return '<div class="heroslot">' + h + '</button>' + navLink(next, 'heronav') + '<button class="herodone" type="button" data-done="' + esc(next.id) + '" aria-label="Done: take ' + esc(STAGE[stageOf(next)] ? STAGE[stageOf(next)].toLowerCase() : 'this') + ' off the Next cards">' + I.tick + '</button></div>';
  }
  // A flight's take-off and landing on its Next card, each in its own airport's time (as the email and the live status
  // give them): the live time when the airline or the airport has moved it, with the old one struck through as on the
  // flight's sheet (bestTime), and the day it lands when that isn't the day it leaves. '' with no time at all.
  function flightTimes(b) {
    const l = (liveView(b) || {}).l || {};
    const end = (e, wall, hhmm) => {
      const best = bestTime(e), at = best && localHM(best.local) ? best : null, sched = e && e.scheduled;
      const time = at ? localHM(at.local) : fmtTime(wall) || (hhmm ? fmtTime('2000-01-01T' + hhmm) : '');
      const old = at && sched && at !== sched && localHM(sched.local) && localHM(sched.local) !== time ? localHM(sched.local) : '';
      return { time, old, day: (at ? String(at.local) : String(wall || '')).slice(0, 10) };
    };
    const d = end(l.departure, b.dep, b.depTime), a = end(l.arrival, b.arr, b.arrTime);
    if (!d.time && !a.time) return '';
    const other = a.day && d.day && /^\d{4}-\d\d-\d\d$/.test(a.day) && a.day !== d.day ? ' ' + fmtDay(a.day, { day: undefined, month: undefined }) : '';
    const cell = (cls, label, x) => '<div class="tm' + cls + '"><span>' + esc(label) + '</span><b>' + esc(x.time) + '</b>' + (x.old ? '<s><span class="vh">was </span>' + esc(x.old) + '</s>' : '') + '</div>';
    return '<div class="times" translate="no">' + (d.time ? cell('', 'Takes off', d) : '<div class="tm"></div>') + (a.time ? cell(' r', 'Lands' + other, a) : '') + '</div>';
  }
  // A trip's next flight's status, for its card: "UA 123 · On time" from 36 hours before take-off, "Status from Thu 4:04 PM"
  // before that, or why there is none (flightState).
  function tripFlightPill(g) {
    if (g.past) return '';
    const f = g.live.filter(b => b.type === 'flight' && flightState(b)).sort((a, b) => startT(a) - startT(b))[0];
    const v = f && flightState(f);
    return v ? '<span class="st ' + v.cls + ' fs" translate="no">' + esc(flightName(f) + ' · ' + v.text) + '</span>' : '';
  }
  function tripCard(g, i) {
    const n = t => g.live.filter(b => b.type === t).length;
    const parks = g.live.filter(isParking).length;
    const counts = [['flight', n('flight'), 'flight'], ['hotel', n('hotel'), 'hotel'], ['car', n('car'), 'car']].filter(x => x[1])
      .map(([t, k, w]) => '<span class="count">' + I[t] + esc(plural(k, w === 'car' ? 'car' : w)) + '</span>').join('')
      + (parks ? '<span class="count">' + I.parking + 'Parking</span>' : '');
    const soon = !g.past && g.startT > Date.now() ? until(g.startT) : !g.past ? 'Now' : '';
    const ai = !g.past && g.gaps && aiOn() && aiAvail !== false;
    return '<div class="tripwrap" style="--i:' + i + '"><button class="trip glass' + (g.past ? ' past' : '') + (ai ? ' hasai' : '') + '" type="button" data-trip="' + esc(g.id) + '" style="--i:' + i + '">'
      + '<div class="tt"><h3 translate="no">' + esc(g.name) + '</h3>' + (soon ? '<span class="soon">' + esc(soon) + '</span>' : '') + '</div>'
      + '<div class="dates">' + esc(fmtRange(g.start, g.end)) + '</div>'
      + '<div class="icons">' + counts + tripFlightPill(g) + (g.items.every(b => b.only) ? justMePill : '') + (g.check ? '<span class="st warn">' + esc(g.check + ' to check') + '</span>' : '')
      + (g.live.length < g.items.length ? '<span class="st bad">' + esc((g.items.length - g.live.length) + ' canceled') + '</span>' : '') + '</div></button>'
      + (ai ? '<button class="chip glass aibtn" type="button" data-ai="' + esc(g.id) + '" aria-label="Have Ipsy check ' + esc(g.name) + '">' + I.spark + 'Have Ipsy check</button>' : '') + '</div>';
  }
  function render() {
    const groups = groupTrips();
    const up = groups.filter(g => !g.past), past = groups.filter(g => g.past).reverse();
    const check = checkList().length;
    const chips = [['upcoming', 'Upcoming', up.length], ['past', 'Past', past.length]];
    if (check) chips.push(['check', 'To check', check]);
    if (st.when === 'check' && !check) st.when = 'upcoming';
    $('whenChips').innerHTML = chips.map(([k, t, n]) => '<button class="chip glass" type="button" data-when="' + k + '" aria-pressed="' + (st.when === k) + '">' + esc(t) + ' <span class="n">' + n + '</span></button>').join('');
    slideWhen();
    const sub = [];
    if (up.length) sub.push(plural(up.length, 'trip') + ' coming up');
    if (st.scanning) sub.push('Reading Gmail…');
    else if (+ls.get(K.lastScan, 0)) sub.push('Gmail checked ' + ago(+ls.get(K.lastScan, 0)));
    const synced1 = syncState === 'error' ? 'Not synced' : syncState === 'syncing' ? 'Syncing…' : syncState === 'offline' ? 'Offline' : lastSyncAt ? 'Synced' : '';
    if (signedIn() && synced1) sub.push(synced1);
    $('tripsSub').textContent = sub.join(' · ');

    let h = '';
    if (!bookings.length) {
      h = '<div class="empty glass"><strong>No trips yet</strong></div><button class="btn" type="button" id="emptyGo">' + (hasGmail() ? 'Look in Gmail now' : 'Connect Gmail') + '</button>'
        + '<button class="btn quiet" type="button" id="emptyAdd">Add a booking by hand</button>';
    } else if (st.when === 'check') {
      const list = checkList().sort((a, b) => (startOf(a) || '9999').localeCompare(startOf(b) || '9999'));
      // Have Ipsy check these: the same check as a trip's page, for what's waiting here (checkBookings)
      if (aiOn() && aiAvail !== false && list.some(checkable)) h += '<div class="rgroup glass"><button class="rowbtn" type="button" id="ckAi"' + (st.aiBusy ? ' disabled' : '') + '><span class="ic">' + I.spark + '</span><span>'
        + (st.aiBusy ? 'Ipsy is reading the emails…' : 'Have Ipsy check these') + '<span class="sub">Reads the newest email for each booking and updates what changed</span></span></button></div>';
      h += '<div class="tl glass">' + list.map(b => evRow(b, startOf(b), 'start', true)).join('') + '</div>';
    } else {
      if (st.when === 'upcoming') h += heroHTML(groups);
      const list = st.when === 'past' ? past : up;
      if (list.length) h += list.map(tripCard).join('');
      else h += '<div class="empty glass"><strong>' + (st.when === 'past' ? 'No past trips' : 'Nothing coming up') + '</strong></div>';
      if (st.when === 'past') h += olderHTML();
    }
    $('list').innerHTML = h;
    wireHero();
    if ($('emptyGo')) $('emptyGo').onclick = () => hasGmail() ? scan({ loud: true }) : openSettings();
    if ($('emptyAdd')) $('emptyAdd').onclick = () => openAdd();
    if ($('olderBtn')) $('olderBtn').onclick = () => loadOlder(true);
    if ($('ckAi')) $('ckAi').onclick = () => checkBookings(checkList().filter(checkable));
    if (st.when === 'past' && st.tab !== 'explore') loadOlder(false);
    if (!$('tripPage').hidden && st.trip) renderTrip();
  }
  $('whenChips').addEventListener('click', e => {
    const b = e.target.closest('[data-when]'); if (!b) return;
    st.when = b.dataset.when; ls.set(K.when, st.when); render(); animateIn($('list'));
  });
  // The Next carousel: swiping moves the chosen stage chip (its glass thumb slides, home/slide.js); a chip scrolls to its card.
  // The stage you were on stays shown when the list is drawn again (every few minutes, after live status).
  function wireHero() {
    const track = $('heroTrack'), bar = $('heroStages'); if (!track || !bar) return;
    const cards = [...track.children], chips = [...bar.querySelectorAll('[data-stage]')];
    const show = i => { chips.forEach((c, j) => c.setAttribute('aria-pressed', String(j === i))); st.heroAt = chips[i] && chips[i].dataset.id; slide(bar, chips[i], 'stages'); };
    const at = Math.max(0, chips.findIndex(c => c.getAttribute('aria-pressed') === 'true'));
    if (at) track.scrollLeft = cards[at].offsetLeft - cards[0].offsetLeft;
    slide(bar, chips[at], 'stages', { jump: true });
    // A tapped chip scrolls the cards to its stage: until they get there, the chip stays the one tapped (the cards passing
    // under the edge on the way don't pull it back), unless a finger takes over.
    let raf = 0, going = -1, goTimer = 0;
    const arrived = () => { going = -1; clearTimeout(goTimer); };
    for (const ev of ['pointerdown', 'touchstart', 'wheel']) track.addEventListener(ev, arrived, { passive: true });
    track.addEventListener('scrollend', arrived);
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const x = track.scrollLeft, end = x >= track.scrollWidth - track.clientWidth - 2;   // at the end: the last card, which can't line up at the start
      if (going >= 0) { if (Math.abs(x - Math.min(cards[going].offsetLeft - cards[0].offsetLeft, track.scrollWidth - track.clientWidth)) <= 2) arrived(); return; }
      const i = end ? cards.length - 1 : cards.reduce((best, c, j) => Math.abs(c.offsetLeft - cards[0].offsetLeft - x) < Math.abs(cards[best].offsetLeft - cards[0].offsetLeft - x) ? j : best, 0);
      if (chips[i] && chips[i].getAttribute('aria-pressed') !== 'true') show(i);
    }); }, { passive: true });
    bar.addEventListener('click', e => {
      const c = e.target.closest('[data-stage]'); if (!c) return;
      const i = +c.dataset.stage; show(i);
      going = i; clearTimeout(goTimer); goTimer = setTimeout(arrived, 1200);   // in case the scroll never says it ended
      track.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }
  // A Next card's tick: that stage leaves the carousel (it stays on its trip), the one after it shows; Undo brings it back.
  function heroTick(id) {
    const slot = document.querySelector('.heroslot [data-done="' + CSS.escape(id) + '"]'), at = slot && slot.closest('.heroslot');   // the parking pass's tick has no card (.qrslot)
    const after = at && (at.nextElementSibling || at.previousElementSibling), then = after && after.querySelector('[data-done]');
    const was = st.heroAt;
    heroDone.add(id); saveDone();
    if (then) st.heroAt = then.dataset.done;
    render();
    toast('Taken off the Next cards. It’s still on its trip.', () => { heroDone.delete(id); saveDone(); st.heroAt = was === id || !was ? id : was; render(); }, 5000);
  }
  $('list').addEventListener('click', e => {
    const dn = e.target.closest('[data-done]'); if (dn) return heroTick(dn.dataset.done);
    const qb = e.target.closest('[data-qr]'); if (qb) return showQr(qb.dataset.qr);
    const a = e.target.closest('[data-ai]'); if (a) return checkTripWithAI(a.dataset.ai, a);
    const t = e.target.closest('[data-trip]'); if (t) return openTrip(t.dataset.trip);
    const b = e.target.closest('[data-bk]'); if (b) return openBooking(b.dataset.bk);
  });

  // ---------------------------------------------------------------------
  // A trip page: the timeline
  // ---------------------------------------------------------------------
  // One row of the timeline. side: 'start' | 'end' (a hotel's check-out, a car's return).
  function evRow(b, at, side, withDate, est) {
    const cx = b.status === 'cancelled' ? ' cx' : '';
    let t = '', s = '', time = fmtTime(at) || (!at ? (b.depTime ? fmtTime('2000-01-01T' + b.depTime) : '') || '—' : b.type === 'hotel' ? (side === 'start' ? 'Check in' : 'Check out') : 'All day');
    if (b.type === 'flight') {
      t = flightName(b) + ' · ' + (b.from || '?') + ' → ' + (b.to || '?');
      const lv = liveView(b), term = (lv && lv.terminal) || b.terminal, gate = (lv && lv.gate) || b.gate;
      s = [[b.fromName || city(b.from), b.toName || city(b.to)].filter(Boolean).join(' → '), b.arr ? 'lands ' + fmtTime(b.arr) + (b.arr.slice(0, 10) !== (b.dep || '').slice(0, 10) ? ' ' + fmtDay(b.arr, { weekday: undefined }) : '') : (b.arrTime ? 'lands ' + fmtTime('2000-01-01T' + b.arrTime) : ''),
        term ? 'Terminal ' + term : '', gate ? 'Gate ' + gate : ''].filter(Boolean).join(' · ');
    } else if (b.type === 'hotel') {
      t = (side === 'start' ? 'Check in · ' : 'Check out · ') + (b.name || 'Hotel');
      if (!fmtTime(at)) time = side === 'start' ? 'In' : 'Out';
      s = side === 'start' ? [b.address, b.checkOut ? plural(Math.max(1, Math.round((dOf(b.checkOut) - dOf(b.checkIn)) / D)), 'night') : ''].filter(Boolean).join(' · ') : '';
      // On the day you fly in: when you'll get there, after the flight, the car and the drive (arrival)
      if (est && side === 'start' && at !== est.posted) { time = '~' + time; s = [s, 'about ' + est.min + ' min drive from ' + (est.from === 'car' ? 'the car hire' : est.from), est.posted ? 'check-in from ' + fmtTime(est.posted) : ''].filter(Boolean).join(' · '); }
    } else if (b.type === 'car') {
      t = (side === 'start' ? 'Pick up · ' : 'Return · ') + carCo(b);
      s = [side === 'start' ? b.pickupPlace : (b.dropPlace || b.pickupPlace), side === 'start' ? b.carClass : ''].filter(Boolean).join(' · ');
    } else { t = b.title || 'Booking'; s = b.place || ''; }
    const meta = [statusPill(b), b.only && side === 'start' ? justMePill : '', b.conf && side === 'start' ? '<span class="st bare" translate="no">' + esc(b.conf) + '</span>' : ''].filter(Boolean).join('');
    const keepT = b.type === 'flight' || (b.type === 'other' && b.title), keepS = b.type === 'car' || b.type === 'other';   // the family's (a flight, a place): left as it is in Russian
    return '<button class="ev ' + esc(b.type) + cx + '" type="button" data-bk="' + esc(b.id) + '">'
      + '<span class="tm">' + esc(time) + (withDate ? '<small>' + esc(at ? fmtDay(at) : 'No date') + '</small>' : '') + '</span><span class="ic">' + (b.ride ? I.car : b.parking ? I.parking : I[b.type] || I.other) + '</span>'
      + '<span class="bd"><span class="t"' + (keepT ? ' translate="no"' : '') + '>' + esc(t) + '</span>' + (s ? '<span class="s"' + (keepS ? ' translate="no"' : '') + '>' + esc(s) + '</span>' : '') + (meta ? '<span class="m">' + meta + '</span>' : '') + '</span></button>';
  }
  function tripById(id) { return groupTrips().find(g => g.id === id || g.items.some(b => b.id === id)); }
  // Private: hidden from Ipsy (ipsy-tools.js), with its email; it still syncs, and an email can still update it.
  function setPrivate(ids, on) {
    bookings.forEach(b => { if (ids.includes(b.id)) { if (on) b.private = true; else delete b.private; } });
    save(); render();
  }
  // Just me: only you see it. It stays on your phones and in the family's Sheet, and the Sheet gives it to nobody
  // else (google-sheet-sync.gs); only its own person can make a booking Just me or shared again, so only yours change
  // here. It isn't put in the Family calendar either (the family sees that), and comes out if Travel put it there.
  function setJustMe(ids, on) {
    const list = bookings.filter(b => ids.includes(b.id) && mine(b));
    list.forEach(b => {
      if (on) { b.only = true; if (b.calSig) { dropFromCalendar(b); delete b.calSig; } }
      else delete b.only;
    });
    save(); render();
    return list.length;
  }
  // A trip is Just me when every booking in it is: its name goes with it (when the name is yours).
  function setTripJustMe(g, on) {
    const n = setJustMe(g.items.map(b => b.id), on);
    const t = trips.find(x => x.id === g.id), all = g.items.every(b => b.only);
    if (t && mine(t) && !!t.only !== (on && all)) { if (on && all) t.only = true; else delete t.only; save(); }
    return n;
  }
  const justMePill = '<span class="st info jm">' + I.me + 'Just me</span>';
  function openTrip(id) {
    const g = tripById(id); if (!g) return;
    st.trip = g.id;
    renderTrip();
    openSheet('tripPage');
    $('tpBody').scrollTop = 0;
    g.items.filter(b => b.type === 'flight').forEach(b => refreshLive(b, false, true));
  }
  function renderTrip() {
    const g = tripById(st.trip);
    if (!g) { closeSheet('tripPage'); st.trip = null; return; }
    st.trip = g.id;
    const events = [];
    for (const b of g.items) {
      const est = arrival(b, g.items);
      events.push({ b, at: est ? est.at : startOf(b), side: 'start', est });
      if (b.type === 'hotel' && b.checkOut) events.push({ b, at: endOf(b), side: 'end' });
      if (b.type === 'car' && b.dropoff) events.push({ b, at: endOf(b), side: 'end' });
    }
    events.sort((x, y) => x.at.localeCompare(y.at));
    const days = [];
    for (const e of events) { const d = e.at.slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, list: [] }); days[days.length - 1].list.push(e); }
    let h = '<div class="triphead"><input id="tpName" translate="no" value="' + esc(g.name) + '" aria-label="Trip name" placeholder="' + esc(g.auto) + '" enterkeyhint="done"><div class="dates">' + esc(fmtRange(g.start, g.end)) + '</div></div>';
    h += days.map((d, i) => '<div class="dayblock" style="--i:' + i + '"><p class="sechead"><span>' + esc(fmtDay(d.d, { weekday: 'long', month: 'long' })) + '</span></p><div class="tl glass">'
      + d.list.map(e => evRow(e.b, e.at, e.side, false, e.est)).join('') + '</div></div>').join('');
    if (events.some(e => e.est && e.est.routed)) h += '<p class="hint">Drive times: OSRM, map data © OpenStreetMap contributors.</p>';
    // Have Ipsy check this trip: every booking still to come, against its newest email (checkTrip)
    if (aiOn() && aiAvail !== false && g.items.some(checkable)) h += '<div class="rgroup glass"><button class="rowbtn" type="button" id="tpAi"' + (st.aiBusy ? ' disabled' : '') + '><span class="ic">' + I.spark + '</span><span>'
      + (st.aiBusy ? 'Ipsy is reading the emails…' : 'Have Ipsy check this trip') + '<span class="sub">Reads the newest email for each booking and updates what changed</span></span></button></div>';
    h += '<button class="btn quiet" type="button" id="tpAdd">' + I.plus + 'Add a booking to this trip</button>';
    const priv = g.items.filter(b => b.private).length, all = priv === g.items.length;
    // Just me trip: every booking in it that is yours (someone else's stays shared: only they can change that)
    const yours = g.items.filter(mine), only = yours.filter(b => b.only).length;
    const jm = !!yours.length && only === yours.length;
    // Private and Just me: the shared switch rows (home/settings.js)
    const S = AllisonOS.settings;
    h += S.section('', [
      S.toggle({ id: 'tpPriv', title: 'Private trip', sub: 'Hides this trip and its emails from Ipsy.', on: all }),
      yours.length ? S.toggle({ id: 'tpOnly', title: 'Just me trip', sub: 'Only you see it, not the family.', on: jm }) : '',
    ], { hint: yours.length ? '' : g.items.some(b => b.by) && whose(g.items[0]) ? whose(g.items[0]) + '’s trip, shared with the family.' : 'Shared with the family.' });
    // Search for more around this trip.
    const flights = g.live.filter(b => b.type === 'flight');
    const hotel = g.live.find(b => b.type === 'hotel');
    const dest = flights.find(f => f.to && f.to !== homeAirport)?.to || (hotel && hotel.city) || g.name;
    const from = homeAirport || flights[0]?.from || '';
    const d0 = g.start.slice(0, 10), d1 = g.end.slice(0, 10);
    const where = hotel && hotel.city || placeWords(dest);
    h += '<p class="sechead"><span>Find more for this trip</span></p><div class="rgroup glass">'
      + linkRow(LINKS.googleFlights(from, dest, d0, d1 > d0 ? d1 : ''), 'Google Flights', (from ? from + ' → ' : '') + dest + ' · ' + fmtRange(d0, d1), I.flight, true)
      + linkRow(LINKS.googleHotels(where, d0, d1), 'Google Hotels', where + ' · ' + fmtRange(d0, d1), I.hotel, true)
      + linkRow(LINKS.marriott(where, d0, d1), 'Marriott', where + ' · ' + fmtRange(d0, d1), I.hotel, true)
      + linkRow(LINKS.kayakCars(/^[A-Z]{3}$/.test(dest) ? dest : where, d0, d1), 'Rental cars (Kayak)', 'Compares National, Enterprise, Hertz and others', I.car)
      + linkRow(LINKS.national(), 'National Car Rental', 'Opens nationalcar.com', I.car)
      + '</div>';
    $('tpBody').innerHTML = h;
    $('tpAdd').onclick = () => openAdd(g.start.slice(0, 10));
    if ($('tpAi')) $('tpAi').onclick = () => checkTrip(g.id);
    $('tpPriv').onclick = () => { setPrivate(g.items.map(b => b.id), !all); renderTrip(); toast(all ? 'Ipsy can see this trip again' : 'Private: hidden from Ipsy'); };
    if ($('tpOnly')) $('tpOnly').onclick = () => { setTripJustMe(g, !jm); renderTrip(); toast(jm ? 'Shared with the family again' : 'Just me: only you see it'); };
  }
  function finishTrip() {
    const g = tripById(st.trip), inp = $('tpName');
    if (g && inp) {
      const name = inp.value.trim(), cur = trips.find(t => t.id === g.id);
      if (!name || name === g.auto) { if (cur) { trips = trips.filter(t => t !== cur); save(); } }
      // the name of a Just me trip (all of it yours) is Just me too
      else if (!cur) { trips.push({ id: g.id, name, ...(g.items.every(b => b.only && mine(b)) ? { only: true } : {}) }); save(); }
      else if (cur.name !== name) { cur.name = name; save(); }
    }
    st.trip = null; closeSheet('tripPage'); render();
  }
  $('tpBack').onclick = finishTrip;
  $('tpDone').onclick = finishTrip;
  $('tpBody').addEventListener('click', e => { const q = e.target.closest('[data-qr]'); if (q) return showQr(q.dataset.qr); const b = e.target.closest('[data-bk]'); if (b) openBooking(b.dataset.bk); });
  $('tpBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'tpName') e.target.blur(); });
  $('tpCal').onclick = async () => {
    const g = tripById(st.trip); if (!g) return;
    await addToCalendar(ics(g.live), g.name, 'the trip');
  };

  // ---------------------------------------------------------------------
  // One booking: details you can edit, live status, links
  // ---------------------------------------------------------------------
  const FIELDS = {
    flight: [['airlineCode', 'Airline code', 'UA'], ['flightNo', 'Flight number', '1234'], ['from', 'From (airport)', 'DEN'], ['to', 'To (airport)', 'BOS'],
      ['dep', 'Departs', '', 'datetime-local'], ['arr', 'Lands', '', 'datetime-local'], ['terminal', 'Terminal', ''], ['gate', 'Gate', ''],
      ['conf', 'Confirmation', ''], ['seat', 'Seat', ''], ['traveller', 'Traveler', '', '', 'w']],
    hotel: [['name', 'Hotel', 'Courtyard Boston', '', 'w'], ['address', 'Address', '', '', 'w'], ['city', 'City', ''], ['conf', 'Confirmation', ''],
      ['checkIn', 'Check in', '', 'date'], ['checkInTime', 'From', '', 'time'], ['checkOut', 'Check out', '', 'date'], ['checkOutTime', 'By', '', 'time'], ['phone', 'Phone', '', 'tel', 'w']],
    car: [['company', 'Company', 'National'], ['conf', 'Confirmation', ''], ['pickupPlace', 'Pick up at', '', '', 'w'], ['pickup', 'Pick up', '', 'datetime-local'],
      ['dropoff', 'Return', '', 'datetime-local'], ['dropPlace', 'Return to (if different)', '', '', 'w'], ['carClass', 'Car', ''], ['city', 'City', '']],
    other: [['title', 'What', 'Train, tour, restaurant…', '', 'w'], ['place', 'Where', '', '', 'w'], ['start', 'Starts', '', 'datetime-local'], ['end', 'Ends', '', 'datetime-local'], ['conf', 'Confirmation', '']],
  };
  function openBooking(id, fresh) {
    const b = fresh || bookings.find(x => x.id === id); if (!b) return;
    st.booking = JSON.parse(JSON.stringify(b)); st.isNew = !!fresh;
    renderBooking();
    openSheet('bkSheet');
    if (b.type === 'flight' && !fresh) refreshLive(b).then(() => { if (st.booking && st.booking.id === b.id) renderLiveBox(); });
  }
  function renderBooking() {
    const b = st.booking;
    $('bkLbl').textContent = st.isNew ? 'New ' + TYPE_NAME[b.type].toLowerCase() : b.parking ? 'Parking' : TYPE_NAME[b.type];
    let h = '';
    if (!st.isNew && !startOf(b)) h += '<div class="verify"><span>' + esc(P.missingFields(b).includes('date') && b.type !== 'hotel' ? 'The email has no date. Pick the day below (or your calendar may supply it).' : 'The email has no dates. Fill them in below.') + '</span></div>';
    else if (b.guess && !isPast(b)) h += '<div class="verify"><span>' + esc(b.filled ? 'Filled in ' + fillText(b) + '. Check these details.' : b.fromCal ? 'Made from an event in your calendar. Check these details.' : 'Read from the words of the email. Check these details.') + '</span><button class="textbtn" type="button" id="bkOk">Looks right</button></div>';
    if (b.type === 'flight' && !st.isNew) h += '<div class="live glass" id="bkLive"></div>';
    // the parking pass: its QR code (a pass), or the pass that goes with this flight
    const pass = b.parking ? bookings.find(x => x.id === b.id) : b.type === 'flight' && !st.isNew ? parkingForFlight(bookings.find(x => x.id === b.id)) : null;
    if (pass && pass.qr) h += '<div class="rgroup glass">' + qrButton(pass).replace('chip glass qrbtn', 'rowbtn') + '</div>';
    const dayField = !st.isNew && !startOf(b) && b.type !== 'hotel' ? [['_day', 'Date', '', 'date']] : [];
    h += '<div class="box glass"><div class="kv">' + dayField.concat(FIELDS[b.type]).map(([k, label, ph, type, w]) => {
      const v = b[k] || '';
      return '<div class="f' + (w ? ' w' : '') + '"><label for="bf_' + k + '">' + esc(label) + '</label><input id="bf_' + k + '" data-k="' + k + '" type="' + (type || 'text') + '" value="' + esc(type === 'datetime-local' ? v.slice(0, 16) : v) + '" placeholder="' + esc(ph) + '"'
        + (/^(airlineCode|from|to)$/.test(k) ? ' autocapitalize="characters"' : '') + '></div>';
    }).join('') + '<div class="f w"><label for="bf_notes">Notes</label><textarea id="bf_notes" data-k="notes" placeholder="Anything to remember">' + esc(b.notes || '') + '</textarea></div></div></div>';
    const rows = [];
    if (b.source && b.source.threadId && myMail(b)) {
      rows.push('<a class="rowbtn" href="' + esc(LINKS.mailApp(b.source.threadId)) + '"><span class="ic">' + I.mail + '</span><span>Open the email in Mail<span class="sub" translate="no">' + esc(b.source.subject || '') + '</span></span></a>');
      rows.push(linkRow(LINKS.gmailWeb(b.source.msgId), 'Open in Gmail', 'In the browser', I.ext));
    }
    const place = b.type === 'hotel' ? [b.name, b.address].filter(Boolean).join(', ') : b.type === 'car' ? b.pickupPlace : b.type === 'other' ? b.place : '';
    const goTo = !st.isNew && navTarget(b);
    if (goTo) rows.push(linkRow(LINKS.directions(goTo), 'Directions', goTo + ' · Apple Maps', I.nav, true));
    if (place) rows.push(linkRow(LINKS.maps(place), 'Map', place, I.map, true));
    if (!st.isNew && startOf(b)) rows.push('<button class="rowbtn" type="button" id="bkCal"><span class="ic">' + I.cal + '</span><span>Add to calendar</span></button>');
    if (b.type === 'flight' && b.from && b.to) rows.push(linkRow(LINKS.googleFlights(b.from, b.to, (b.dep || '').slice(0, 10)), 'This route on Google Flights', b.from + ' → ' + b.to, I.search, true));
    if (b.type === 'hotel' && (b.city || b.address)) rows.push(linkRow(LINKS.googleHotels(b.city || b.address, b.checkIn, b.checkOut), 'Other hotels nearby', 'Google Hotels, same dates', I.search));
    if (rows.length) h += '<div class="rgroup glass">' + rows.join('') + '</div>';
    if (b.source && b.source.from) h += '<p class="hint">From ' + esc(b.source.from.replace(/<[^>]*>/g, '').trim() || b.source.from) + (b.source.date ? ', ' + esc(new Date(b.source.date).toLocaleDateString()) : '') + '.</p>';
    if (!st.isNew) {
      const own = mine(b), who = whose(b);
      // Canceled, Private and Just me: the shared switch rows (home/settings.js)
      const S = AllisonOS.settings;
      h += S.section('', [
        tripRow(b),
        S.toggle({ id: 'bkCx', title: 'Canceled', on: b.status === 'cancelled' }),
        S.toggle({ id: 'bkPriv', title: 'Private', sub: 'Hides this booking and its email from Ipsy.', on: !!b.private }),
        // Just me is its own person's to set: someone else's booking just says whose it is
        own ? S.toggle({ id: 'bkOnly', title: 'Just me', sub: 'Only you see it, not the family.', on: !!b.only }) : '',
      ], own ? {} : { hint: (who ? who + '’s' : 'Someone else’s') + ' booking, shared with the family.', hintId: 'bkOnlyHint' });
      h += '<button class="btn quiet danger" type="button" id="bkDel">Delete booking</button>';
    }
    $('bkBody').innerHTML = h;
    if (b.type === 'flight' && !st.isNew) renderLiveBox();
  }
  // The Trip row: which trip a booking is in. Automatic (grouped with the bookings close to it in time), a trip near it
  // (pinned there whatever its dates), or a trip of its own (pinTo). A select (DESIGN.md, rule 5): how many trips are near it varies.
  function tripRow(b) {
    if (!startOf(b)) return '';
    const S = AllisonOS.settings, groups = groupTrips(), cur = groups.find(g => g.items.some(x => x.id === b.id));
    const t0 = startT(b) - 21 * D, t1 = endT(b) + 21 * D;
    const near = groups.filter(g => g === cur && cur.pin || g !== cur && g.endT >= t0 && g.startT <= t1);
    const twice = n => near.filter(g => g.name === n).length > 1 || (!!cur && !cur.pin && cur.name === n);   // two called the same: their dates too
    const options = [['auto', 'Automatic'], ...near.map(g => [g.id, g.name + (twice(g.name) ? ' · ' + fmtRange(g.start, g.end) : '')]), ['own', 'Its own trip']];
    return S.select({ id: 'bkTrip', title: 'Trip', value: cur && cur.pin ? cur.id : 'auto', options,
      sub: cur && cur.pin ? 'Stays in this trip, whatever its dates.' : cur ? 'In ' + cur.name + ', grouped by its dates.' : 'Grouped by its dates.' });
  }
  // A trip picked in the Trip row is kept at once (it isn't an edit of the booking: an email can still update it), with Undo.
  function pickTrip(to) {
    readFields();
    const typed = st.booking, o = checkEdit({ op: 'pin', id: typed.id, to });
    if (!o) return renderBooking();
    // the trip page behind keeps showing its trip (its id may be this booking's, if it was its first)
    const page = !$('tripPage').hidden && st.trip && tripById(st.trip), stay = page && !page.pin && page.items.find(x => x.id !== typed.id && !x.ride);
    if (stay) st.trip = stay.id;
    const r = applyEdits([o]);   // which draws the sheet again from the saved booking: what was typed in it goes back in (mirror)
    const open = () => !$('bkSheet').hidden && st.booking && st.booking.id === typed.id;
    const mirror = sheet => {
      const cur = bookings.find(x => x.id === typed.id);
      for (const k of ['trip', 'tripWith', 'tripApart', 'updated']) { if (cur && cur[k] !== undefined) sheet[k] = cur[k]; else delete sheet[k]; }
      st.booking = sheet; renderBooking();
    };
    mirror(typed);
    if (!r.n) return;
    const g = tripById(typed.id);
    toast(to === 'auto' ? 'Grouped by its dates again.' : to === 'own' ? 'Moved to a trip of its own.' : 'Moved to ' + (g ? g.name : 'that trip') + '.', () => {
      if (!open()) return r.undo();
      readFields(); const sheet = st.booking; r.undo(); mirror(sheet);
    });
  }
  $('bkBody').addEventListener('change', e => { if (e.target.id === 'bkTrip' && st.booking) pickTrip(e.target.value); });
  function readFields() {
    const b = st.booking;
    $('bkBody').querySelectorAll('[data-k]').forEach(inp => {
      let v = inp.value.trim();
      if (/^(airlineCode|from|to)$/.test(inp.dataset.k)) v = v.toUpperCase();
      if (inp.dataset.k === 'flightNo') v = v.replace(/\s+/g, '');
      b[inp.dataset.k] = v;
    });
    if (b._day !== undefined) { if (b._day && !startOf(b)) P.applyDate(b, b._day); delete b._day; }
    if (b.type === 'flight') {
      // "Frontier" or "F9 3073" as typed: the code and the number (P.tidyFlight)
      const t = P.tidyFlight(b.airlineCode, b.flightNo, b.airline);
      if (/^[A-Z0-9]{2}$/.test(t.code)) { b.airlineCode = t.code; b.flightNo = t.no; }
      b.airline = P.AIRLINES[b.airlineCode] || b.airline || '';
      if (!b.fromName || P.AIRPORTS[b.from]) b.fromName = P.AIRPORTS[b.from] || b.fromName || '';
      if (!b.toName || P.AIRPORTS[b.to]) b.toName = P.AIRPORTS[b.to] || b.toName || '';
    }
  }
  function finishBooking() {
    readFields();
    const b = st.booking;
    if (st.isNew) {
      if (startOf(b)) {
        b.id = b.id || P.idFor(b);
        b.created = Date.now(); b.edited = true;
        if (bookings.some(x => x.id === b.id)) b.id += '-' + Date.now().toString(36);
        bookings.push(b); save(); toast('Added');
      } else if (FIELDS[b.type].some(([k]) => b[k])) toast('Not added: it needs a date.');
    } else {
      const i = bookings.findIndex(x => x.id === b.id);
      if (i >= 0) {
        const before = JSON.stringify(bookings[i]);
        if (before !== JSON.stringify(b)) { b.edited = true; b.guess = false; delete b.filled; bookings[i] = b; if (b.type === 'flight') delete live[b.id]; save(); smartSoon(); }
      }
    }
    st.booking = null; closeSheet('bkSheet'); render();
  }
  $('bkDone').onclick = finishBooking;
  // After Private or Just me is kept (which stamps the booking's change time), the sheet's copy takes the same stamp,
  // so closing the sheet doesn't count it as an edit of yours.
  const keptStamp = b => { const cur = bookings.find(x => x.id === b.id); if (cur) b.updated = cur.updated; };
  $('bkBody').addEventListener('click', async e => {
    const b = st.booking; if (!b) return;
    const qb = e.target.closest('[data-qr]'); if (qb) return showQr(qb.dataset.qr);
    if (e.target.closest('#bkOk')) {
      readFields(); b.guess = false; b.checked = true;
      const i = bookings.findIndex(x => x.id === b.id);
      delete b.filled;
      if (i >= 0) { bookings[i] = JSON.parse(JSON.stringify(b)); save(); smartSoon(); }   // a copy: the sheet keeps editing its own
      renderBooking(); toast('Thanks. Marked as checked.'); return;
    }
    if (e.target.closest('#bkCx')) { b.status = b.status === 'cancelled' ? 'confirmed' : 'cancelled'; renderBooking(); return; }
    if (e.target.closest('#bkPriv')) {
      // Private is kept at once, on the booking itself (it isn't an edit: an email can still update it).
      readFields(); setPrivate([b.id], !b.private);
      if (b.private) delete b.private; else b.private = true;
      keptStamp(b); renderBooking(); return;
    }
    if (e.target.closest('#bkOnly')) {
      // Just me, like Private, is kept at once, on the booking itself.
      readFields();
      if (!setJustMe([b.id], !b.only)) return;
      if (b.only) delete b.only; else { b.only = true; delete b.calSig; }
      keptStamp(b); renderBooking(); toast(b.only ? 'Just me: only you see it' : 'Shared with the family again'); return;
    }
    if (e.target.closest('#bkCal')) { readFields(); await addToCalendar(ics([b]), titleOf(b), 'it'); return; }
    if (e.target.closest('#bkLiveGo')) { refreshLive(b, true).then(renderLiveBox); renderLiveBox(true); return; }
    if (e.target.closest('#bkDel')) {
      const del = $('bkDel');
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to delete'; setTimeout(() => { if (document.contains(del)) { delete del.dataset.armed; del.textContent = 'Delete booking'; } }, 3500); return; }
      const gone = bookings.find(x => x.id === b.id);
      bookings = bookings.filter(x => x.id !== b.id);
      st.booking = null; closeSheet('bkSheet'); save(); render(); dropFromCalendar(gone);
      toast('Deleted. It won’t come back from the email.', () => { bookings.push(gone); save(); render(); });
    }
  });

  // ---------------------------------------------------------------------
  // Add
  // ---------------------------------------------------------------------
  let addDate = '';
  function openAdd(date) {
    addDate = date || '';
    $('addTypes').innerHTML = ['flight', 'hotel', 'car', 'other'].slice(0, 3).map(t => '<button class="glass" type="button" data-type="' + t + '">' + I[t] + esc(TYPE_NAME[t]) + '</button>').join('');
    openSheet('addSheet');
  }
  $('fab').onclick = () => openAdd();
  $('addTypes').addEventListener('click', e => {
    const t = e.target.closest('[data-type]'); if (!t) return;
    closeSheet('addSheet');
    const type = t.dataset.type, d = addDate;
    const b = { type, status: 'confirmed', guess: false, conf: '', notes: '' };
    if (d) { if (type === 'flight') b.dep = d + 'T09:00'; if (type === 'hotel') { b.checkIn = d; b.checkOut = P.addDays(d, 1); } if (type === 'car') b.pickup = d + 'T10:00'; }
    openBooking(null, b);
  });
  $('addPaste').onclick = () => { closeSheet('addSheet'); pasteIn(); };

  // ---------------------------------------------------------------------
  // Paste: a confirmation
  // ---------------------------------------------------------------------
  async function pasteIn() {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {}
    if (text && oldSetupLink(text)) return;
    if (text && text.trim().length > 20) return readPasted(text);
    $('psText').value = ''; $('psHint').hidden = true; openSheet('pasteSheet'); setTimeout(() => $('psText').focus(), 300);
  }
  function readPasted(text) {
    const r = P.parseText(text);
    if (!r.bookings.length) {
      $('psText').value = text; $('psHint').textContent = 'No flight, hotel or car booking found in that text. Add it by hand with the + button instead.'; $('psHint').hidden = false;
      if ($('pasteSheet').hidden) openSheet('pasteSheet');
      return;
    }
    const res = r.bookings.map(b => upsert(b, true));
    save(); render();
    const n = res.filter(x => x === 'new').length;
    toast(n ? 'Added ' + plural(n, 'booking') + '. Check the details.' : 'Already here.');
    if (r.bookings.length === 1) openBooking(r.bookings[0].id);
  }
  $('pasteBtn').onclick = pasteIn;
  $('psAdd').onclick = () => { const t = $('psText').value; if (!t.trim()) return; if (oldSetupLink(t)) { closeSheet('pasteSheet'); return; } closeSheet('pasteSheet'); readPasted(t); };

  // ---------------------------------------------------------------------
  // Merge a booking found in an email
  // ---------------------------------------------------------------------
  const INFO_KEYS = ['depTime', 'arrTime', 'conf', 'traveller', 'airline', 'airlineCode', 'flightNo', 'from', 'fromName', 'to', 'toName', 'dep', 'depIso', 'arr', 'arrIso', 'terminal', 'gate', 'seat',
    'name', 'address', 'city', 'phone', 'checkIn', 'checkInTime', 'checkOut', 'checkOutTime', 'company', 'carClass', 'pickupPlace', 'pickup', 'pickupIso', 'dropPlace', 'dropoff', 'dropoffIso',
    'title', 'place', 'start', 'end'];
  const num = n => String(n || '').replace(/^0+(?=\d)/, '');
  const day = b => String(b.dep || '').slice(0, 10);
  const sameFlight = (a, b) => a.type === 'flight' && b.type === 'flight' && a.airlineCode === b.airlineCode && num(a.flightNo) === num(b.flightNo) && day(a) === day(b);
  const when = b => (b && b.source && b.source.date) || 0;
  // The same booking when one of the two has no date yet: same flight (number, and the confirmation code or the airports),
  // or the same hotel or car confirmation.
  function sameBooking(x, b) {
    if (x.type !== b.type || (startOf(x) && startOf(b))) return false;
    // The airline numbers a flight every day (Frontier's 3073 is every day's), so the same number is not enough: two different
    // confirmation codes are two different bookings, however alike.
    if (b.type === 'flight') return x.airlineCode === b.airlineCode && num(x.flightNo) === num(b.flightNo) && !!x.flightNo && !(x.conf && b.conf && x.conf !== b.conf)
      && ((b.conf && x.conf === b.conf) || (x.from && x.from === b.from && x.to && x.to === b.to));
    if (b.type === 'hotel' || b.type === 'car') return !!b.conf && x.conf === b.conf;
    return false;
  }
  let revive = new Set(ls.json(K.revive, []));   // the old reader's bookings, made again as their emails are read again (reviveFrom, in scan)
  function upsert(b, byHand) {
    upsert.id = b.id;
    if (graves['bookings:' + b.id] && !revive.has(b.id)) return 'gone';  // deleted on purpose: stays deleted
    let cur = bookings.find(x => x.id === b.id);
    // The same flight on the same day, whatever id it was given (a gate or time update that doesn't name the airports, a flight whose day you typed).
    if (!cur && b.type === 'flight') cur = bookings.find(x => sameFlight(x, b) && (!x.from || !b.from || x.from === b.from) && (!x.conf || !b.conf || x.conf === b.conf));
    // The same stay in two emails (one says the confirmation number is pending, the next has it).
    if (!cur && b.type === 'hotel') cur = bookings.find(x => x.type === 'hotel' && !x.fromCal && P.sameStay(x, b) && (!x.conf || !b.conf || x.conf === b.conf));
    // The same booking with and without its date (Frontier's confirmation has none; its check-in email does).
    if (!cur) cur = bookings.find(x => sameBooking(x, b));
    // The same parking pass, whatever id an older reading gave it (with or without its lot's name): its booking reference
    if (!cur && b.parking && b.conf) cur = bookings.find(x => passLike(x) && x.conf.toUpperCase() === b.conf.toUpperCase());
    // A booking made from a calendar event: the email about the same trip takes it over (nothing is listed twice).
    if (!cur) { const hits = bookings.filter(x => x.fromCal && !x.edited && P.sameThing(x, b)); if (hits.length === 1) cur = hits[0]; }
    // A trip that ended more than 90 days ago is kept in the family's Sheet, not on this phone: an email about it, read
    // again, doesn't make it over again here (a fresh copy would win over what the Sheet has, edits and all).
    if (!cur && !byHand && isOld(b)) return 'old';
    // The same flight number on another day in the same booking: the flight
    // was moved, and the newest email about it decides which day is right.
    if (b.type === 'flight' && b.conf) {
      const moved = bookings.filter(x => x !== cur && x.type === 'flight' && x.conf === b.conf && x.airlineCode === b.airlineCode && num(x.flightNo) === num(b.flightNo) && day(x) !== day(b));
      if (moved.some(x => x.edited || when(x) > when(b))) return 'old';
      if (moved.length) bookings = bookings.filter(x => !moved.includes(x));
    }
    if (!cur) { bookings.push({ ...b, created: Date.now(), notes: '', ...(byHand ? { source: null } : {}) }); return 'new'; }
    upsert.id = cur.id;
    if (b.status === 'cancelled' && cur.status !== 'cancelled') { cur.status = 'cancelled'; return 'changed'; }
    if (cur.edited) return 'same';                                        // what you typed wins over any email
    let changed = false;
    // A later email wins, except a best-guess read over exact booking data.
    const newer = when(b) >= when(cur) && (!b.guess || cur.guess);
    for (const k of INFO_KEYS) {
      if (b[k] && (newer ? cur[k] !== b[k] : !cur[k])) { cur[k] = b[k]; changed = true; }
    }
    if (newer && cur.guess && !b.guess) { cur.guess = false; changed = true; }
    if (b.source && b.source.msgId && (cur.fromCal || cur.filled)) { cur.fromCal = false; if (!b.guess) delete cur.filled; changed = true; }
    if (newer && b.source) cur.source = b.source;
    return changed ? 'changed' : 'same';
  }
  // A cancellation email that names a confirmation code but no bookings.
  function cancelByConf(conf) {
    let n = 0;
    if (!conf) return 0;
    bookings.forEach(b => { if (b.conf === conf && b.status !== 'cancelled') { b.status = 'cancelled'; n++; } });
    return n;
  }

  // ---------------------------------------------------------------------
  // Gmail: sign-in (as Mail does it) and reading
  // ---------------------------------------------------------------------
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
  class AuthError extends Error {}
  function ownToken() {
    try { const o = JSON.parse(ls.get(K.token, 'null')); if (o && o.exp > Date.now()) return o; } catch {}
    return null;
  }
  // Opened from AllisonOS Home, Mail's sign-in is in the same storage; its
  // permission (read, label, move) covers reading, so there's no second sign-in.
  function mailToken() {
    try { const o = JSON.parse(ls.get('mail.token', 'null')); if (o && o.exp > Date.now() && /gmail\.(modify|readonly)|mail\.google\.com/.test(o.scope || '')) return o; } catch {}
    return null;
  }
  // Mail's sign-in only when it's the same Gmail account as this app's own (or this one has none yet): another
  // account's inbox isn't where this app's emails are.
  const sameAccount = () => { const own = ls.get(K.hint, '') || ls.get(K.me, ''), theirs = ls.get('mail.hint', '') || ls.get('mail.me', ''); return !own || !theirs || own.toLowerCase() === theirs.toLowerCase(); };
  const getToken = () => ownToken() || (sameAccount() && mailToken()) || null;
  // A quiet sign-in happens by itself only if the last one didn't fail in the
  // past 12 hours, so a Google that wants a tap never causes a redirect on every open.
  const mayRenew = () => !!ls.get(K.token + '.ever', '') && Date.now() - +ls.get(K.lastAuth, 0) > 60e3 && Date.now() - +ls.get(K.silentFail, 0) > 12 * H;
  const hasGmail = () => !!getToken() || !!ls.get(K.token + '.ever', '') || !!ls.get('mail.token.ever', '');
  // Inside aOS 2 (aOS/home-tab.js) Google's sign-in page can't open in this app's frame: the whole aOS
  // window goes to Google instead and comes back to this page, which ../home/welcome.js then takes
  // back into aOS (aos.away). A quiet renewal waits while the app is out of sight there. Google takes
  // this page's place in the history (replace), not a step of its own for the back swipe to land on.
  function toGoogle(u, silent) {
    let inAOS = false; try { inAOS = window.top !== window && !!window.top.aosHome; } catch {}
    if (!inAOS) { location.replace(u); return; }
    const box = window.frameElement && window.frameElement.parentElement;
    if (silent && box && box.hidden) return;
    try { localStorage.setItem('aos.away', 'travel|' + Date.now()); } catch {}
    window.top.location.replace(u);
  }
  // Gmail kept signed in through aOS's server (home/account.js AllisonOS.gmail): set up there, a tap signs in with a
  // code and the hour-long keys come from the server, so this app isn't asked again for 30 days. Not set up: the
  // sign-in below, as before.
  const keepG = () => { const G = window.AllisonOS && window.AllisonOS.gmail; return G && G.on() ? G : null; };
  const renewKept = async () => { const G = keepG(); return !!G && await G.renewInto({ kind: 'read', store: K.token, me: K.me }); };
  const keptUntil = () => { const t = +ls.get(K.token + '.until', 0); return keepG() && t > Date.now() ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; };
  function signIn(opts = {}) {
    // kept signed in: no quiet hour-long sign-in on the phone (it would get round the 30 days); a tap signs in with a
    // code, through aOS's server
    if (opts.silent && keepG()) return;
    if (!opts.silent && !opts.legacy && keepG()) {
      ls.set(K.lastAuth, String(Date.now()));
      const hint = opts.choose ? '' : ls.get(K.hint, '') || ls.get('mail.hint', '');
      keepG().start({ kind: 'read', hint }).then(u => (u ? toGoogle(u, false) : signIn(Object.assign({}, opts, { legacy: true }))));
      return;
    }
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    ls.set(K.state, nonce); ls.set(K.lastAuth, String(Date.now()));
    const hint = ls.get(K.hint, '') || ls.get('mail.hint', '');
    const u = new URL(AUTH);
    u.search = new URLSearchParams({
      client_id: CLIENT_ID, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, include_granted_scopes: 'true', state: nonce,
      ...(hint && !opts.choose ? { login_hint: hint } : {}), ...(opts.choose ? { prompt: 'select_account' } : {}), ...(opts.silent ? { prompt: 'none' } : {}),
    });
    if (opts.silent) ls.set(K.silent, '1'); else ls.del(K.silent);
    toGoogle(u.toString(), !!opts.silent);
  }
  function signOut() {
    const tok = ownToken(), G = keepG();
    if (G) G.disconnect(ls.get(K.me, ''));   // kept signed in: revoked at Google and forgotten on aOS's server too
    ls.del(K.token + '.until');
    if (tok) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, body: new URLSearchParams({ token: tok.t }) }).catch(() => {});
    [K.token, K.token + '.ever', K.state, K.silent, K.silentFail, K.lastAuth, K.hint, K.me].forEach(ls.del);
    renderSettings(); render();
    toast('Signed out of Gmail. Your bookings stay.');
  }
  function consumeRedirect() {
    const kept = /^#gmail=(kept|error)/.exec(location.hash);   // back from the sign-in through aOS's server
    if (kept) { history.replaceState(null, '', redirectUri() + location.search); ls.del(K.silentFail); return kept[1] === 'kept' ? { ok: true, kept: true } : { error: 'access_denied' }; }
    const raw = location.hash.slice(1);
    if (!raw || !/(^|&)(access_token|error)=/.test(raw)) return null;
    const p = new URLSearchParams(raw);
    history.replaceState(null, '', redirectUri() + location.search);
    const want = ls.get(K.state, ''), silent = ls.get(K.silent, '') === '1';
    ls.del(K.state); ls.del(K.silent);
    if (p.get('error')) { if (silent) ls.set(K.silentFail, String(Date.now())); return { error: p.get('error'), silent }; }
    if (!want || p.get('state') !== want) return { error: 'state_mismatch' };
    const life = parseInt(p.get('expires_in') || '3600', 10);
    ls.set(K.token, JSON.stringify({ t: p.get('access_token'), exp: Date.now() + life * 1000 - 60e3, scope: p.get('scope') || '' }));
    ls.set(K.token + '.ever', '1'); ls.del(K.silentFail);
    return { ok: true };
  }
  async function gmail(path, params, tries = 0, renewed = false) {
    let tok = getToken();
    if (!tok && await renewKept()) tok = getToken();   // kept signed in: a new hour from aOS's server (Ipsy's checks and tools too)
    if (!tok) throw new AuthError('signed out');
    const url = new URL(GMAIL + path);
    for (const [k, v] of Object.entries(params || {})) if (v != null) url.searchParams.set(k, v);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    let res, text;
    try { res = await fetch(url, { headers: { Authorization: 'Bearer ' + tok.t }, signal: ctl.signal }); text = await res.text(); }
    catch { clearTimeout(timer); if (tries < 2) { await sleep(600 * 2 ** tries); return gmail(path, params, tries + 1); } throw new Error('No connection to Gmail'); }
    clearTimeout(timer);
    if (res.status === 401) { const own = ownToken(); if (own && own.t === tok.t) ls.del(K.token); if (!renewed && keepG() && await renewKept()) return gmail(path, params, tries, true); throw new AuthError('expired'); }   // the hour ran out mid-way: once more with a new one   // ownToken() parses afresh each call, so compare the token, not the object
    if (res.status === 429 || (res.status === 403 && /rate ?limit|quota/i.test(text))) { if (tries < 2) { await sleep(2500 + Math.random() * 1500); return gmail(path, params, tries + 1); } throw new Error('Gmail asked to slow down. Try again in a minute.'); }
    if (res.status >= 500 && tries < 2) { await sleep(800 * 2 ** tries); return gmail(path, params, tries + 1); }
    if (!res.ok) { let m = text.slice(0, 160); try { m = JSON.parse(text).error.message; } catch {} throw new Error(m || 'Gmail returned ' + res.status); }
    return text ? JSON.parse(text) : null;
  }
  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
  }
  function decodePart(data, charset) {
    const bin = atob(String(data).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
  }
  function bodies(payload) {
    let html = '', text = '';
    const walk = p => {
      if (!p) return;
      const type = String(p.mimeType || '').toLowerCase();
      const cs = (/charset="?([\w-]+)/i.exec((p.headers || []).find(h => /^content-type$/i.test(h.name))?.value || '') || [])[1];
      if (p.body && p.body.data && !(p.filename)) {
        if (type === 'text/html' && !html) html = decodePart(p.body.data, cs);
        else if (type === 'text/plain' && !text) text = decodePart(p.body.data, cs);
      }
      (p.parts || []).forEach(walk);
    };
    walk(payload);
    return { html, text };
  }
  const header = (m, name) => ((m.payload && m.payload.headers) || []).find(h => h.name.toLowerCase() === name)?.value || '';

  let scanErr = '';
  // -- what the last look at Gmail read: one line per email, and what became of it (Settings > What Travel read) --
  const senderName = f => (/^"?([^"<]+?)"?\s*</.exec(f || '') || [])[1] || String(f || '').replace(/^.*@/, '').replace(/>$/, '');
  const kindsText = bs => { const n = {}; bs.forEach(b => { const k = b.ride ? 'ride' : b.type === 'flight' ? 'flight' : b.type === 'hotel' ? 'hotel' : b.type === 'car' ? 'rental car' : 'booking'; n[k] = (n[k] || 0) + 1; }); return Object.entries(n).map(([k, c]) => plural(c, k)).join(', '); };
  function saveScanLog(notes, info) {
    const old = ls.json(K.scanLog, []), byId = new Map(old.map(e => [e.id, e]));
    notes.forEach((e, id) => byId.set(id, { ...(byId.get(id) || {}), ...Object.fromEntries(Object.entries(e).filter(([k, v]) => v || k === 'out')) }));
    ls.set(K.scanLog, JSON.stringify([...byId.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 200)));
    ls.set(K.scanInfo, JSON.stringify(info));
  }
  // The old reader's bookings to make again (revive, K.revive), when the reader changes or you ask Travel to read the last year
  // again. They stay on screen until their email is read again, so a long read in several passes leaves no hole; once the
  // whole read is done, the ones whose email wasn't found again go.
  function reviveFrom(list) {
    list.forEach(b => revive.add(b.id));
    ls.set(K.revive, JSON.stringify([...revive]));
    seen = new Set(); saveSeen(); ls.del(K.lastScan); ls.set(K.more, '1');
  }
  let nextPass = 0;
  async function scan({ loud } = {}) {
    if (st.scanning) return;
    if (!getToken()) await renewKept();   // kept signed in: an hour-long key from aOS's server, no sign-in
    if (!getToken()) {
      // Check now, tapped: Google's sign-in, where you can see it (a quiet try fails without a word when Google
      // wants you to sign in again, and Settings alone said nothing, so the tap seemed to do nothing)
      if (loud) { if (hasGmail()) toast('Gmail needs you to sign in again.'); signIn(); return; }
      if (mayRenew()) signIn({ silent: true });
      return;
    }
    clearTimeout(nextPass);
    st.scanning = true; scanErr = ''; render();
    updating('gmail', true);
    ls.set(K.cut, '1');   // until this read ends: one cut off (Travel closed, the phone) goes on as soon as Travel is back
    busyPill('Reading Gmail');
    const startedAt = Date.now();
    const rebuild = ls.get(K.queryV, '') !== QUERY_V;   // the reader changed: read the mail again once, and make again what the old reader made of it
    if (rebuild) {
      // What you edited, checked or deleted, and what was filled in by AI or came from the calendar, stays; the rest was made by the
      // old reader and is made again by the new one. Only bookings from emails read on this phone (someone else's shared booking
      // came from their Gmail, which this phone can't read again), and not those kept in the Sheet past the 90 days.
      reviveFrom(bookings.filter(b => b.source && b.source.msgId && seen.has(b.source.msgId) && !isOld(b) && !b.edited && !b.checked && !b.filled && !b.fromCal));
      ls.set(K.queryV, QUERY_V);
    }
    const last = +ls.get(K.lastScan, 0);   // none yet (or reading again): back a year (seen mail is skipped)
    const since = last ? 'after:' + Math.floor(last / 1000 - 3 * 86400) : FIRST_SCAN;
    let added = 0, changed = 0, cancelled = 0, read = 0, failed = 0, listed = 0, found = 0, more = 0;
    const failedIds = new Set();
    const notes = new Map();   // what each email came to, for Settings > What Travel read
    const note = (m, msg, out) => notes.set(m.id, { id: m.id, at: +(msg && msg.internalDate) || 0, from: msg ? senderName(header(msg, 'from')) : '', subj: msg ? header(msg, 'subject').trim().slice(0, 100) : '', out });
    try {
      if (!ls.get(K.me, '')) gmail('/profile').then(p => { if (p && p.emailAddress) { ls.set(K.me, p.emailAddress); ls.set(K.hint, p.emailAddress); } }).catch(() => {});
      const ids = [];
      let pageToken;
      do {
        const r = await gmail('/messages', { q: since + ' ' + QUERY, maxResults: 100, pageToken });
        (r.messages || []).forEach(m => ids.push(m));
        pageToken = r.nextPageToken;
      } while (pageToken && ids.length < MAX_LIST);
      listed = ids.length;
      // newest first, BATCH at a time: the rest is read in the next pass, after a break
      const unread = ids.filter(m => !seen.has(m.id)), todo = unread.slice(0, BATCH);
      more = unread.length - todo.length;
      st.scanTotal = todo.length; st.scanDone = 0;
      await pool(todo, 4, async m => {
        let msg;
        try { msg = await gmail('/messages/' + m.id, { format: 'full' }); }
        catch (e) { if (e instanceof AuthError) throw e; failed++; failedIds.add(m.id); note(m, null, 'couldn’t be downloaded'); return; }        // one bad message doesn't stop the rest
        const { html, text } = bodies(msg.payload);
        let doc = null;
        if (html && /itemscope/i.test(html) && window.DOMParser) { try { doc = new DOMParser().parseFromString(html, 'text/html'); } catch {} }
        const r = P.parseEmail({ html, text, doc, subject: header(msg, 'subject'), from: header(msg, 'from'), date: +msg.internalDate || Date.now(), id: msg.id, threadId: msg.threadId });
        // read again: what the old reader made of this email gives way to what the new one makes of it
        if (revive.size) bookings = bookings.filter(b => !(revive.has(b.id) && b.source && b.source.msgId === m.id && !b.edited && !b.checked));
        r.bookings.forEach(b => {
          const x = upsert(b); if (x === 'new') added++; else if (x === 'changed') changed++;
          revive.delete(upsert.id);     // found again: kept
        });
        if (r.cancelled && !r.bookings.length) cancelled += cancelByConf(P.findConf(P.htmlToText(html) || text));
        found += r.bookings.length;
        note(m, msg, r.bookings.length ? kindsText(r.bookings) : r.cancelled ? 'cancellation' : 'no booking found in it');
        seen.add(m.id); read++;
        st.scanDone++;
        if (st.scanDone % 10 === 0) busyPill('Reading Gmail · ' + st.scanDone + ' of ' + st.scanTotal);
        if (st.scanDone % 25 === 0) { ls.set(K.revive, JSON.stringify([...revive])); track(); persist(); saveSeen(); }    // kept as it goes, so a read cut off loses at most the last few
      });
      // Reading again (an update, or Read the last year again) counts as done when (nearly) all of it came down; otherwise it is
      // tried again (as is a pass that downloaded nothing, rather than another pass straight after).
      if ((revive.size || !read) && failed > 3) scanErr = plural(failed, 'email') + ' could not be downloaded';
      else if (more) ls.set(K.more, '1');
      else {
        ls.set(K.lastScan, String(startedAt)); ls.del(K.more);
        // the whole read is done: what the old reader made, and the new one didn't find again, goes (an email that couldn't be downloaded keeps its old version)
        if (revive.size) bookings = bookings.filter(b => !revive.has(b.id) || b.edited || b.checked || !(b.source && b.source.msgId) || failedIds.has(b.source.msgId));
        revive = new Set(); ls.del(K.revive);
      }
    } catch (e) {
      scanErr = e instanceof AuthError ? 'auth' : e.message;
    } finally {
      if (revive.size) ls.set(K.revive, JSON.stringify([...revive]));
      saveSeen(); save();
      saveScanLog(notes, { at: startedAt, ok: !scanErr, err: scanErr === 'auth' ? 'signed out' : scanErr, listed, read, failed, found, more, rebuilt: rebuild });
      st.scanning = false;
      if (scanErr !== 'auth') ls.del(K.cut);   // cut off by a sign-in that ran out out of sight: renewed once Travel is on screen
      updating('gmail', false);
      render();
      const bits = [];
      if (added) bits.push(plural(added, 'new booking'));
      if (changed) bits.push(plural(changed, 'update'));
      if (cancelled) bits.push(plural(cancelled, 'cancellation'));
      if (scanErr === 'auth') { busyPill(); if (loud) { toast('Gmail needs you to sign in again.'); openSettings(); } else if (mayRenew()) signIn({ silent: true }); }
      else if (scanErr) { busyPill(); if (loud) toast(scanErr); }
      else if (more) {
        // a break between passes, then the next one, while Travel is open (else when it's back: scanDue)
        busyPill('Reading Gmail · ' + plural(more, 'more email') + ' in a moment');
        nextPass = setTimeout(() => { if (document.visibilityState === 'visible') scan({ loud }); else busyPill(); }, PASS_BREAK);
      } else {
        pillDone(bits.length ? bits.join(', ') : 'Up to date');
        if (loud && !bits.length) toast(read ? 'Read ' + plural(read, 'email') + '. Nothing new.' : 'Nothing new in Gmail.');
      }
      alive().filter(b => b.type === 'flight').forEach(b => refreshLive(b));
      smartPass();
    }
  }
  $('scanBtn').onclick = () => scan({ loud: true });
  // Due every half hour, and straight away once the search has widened.
  const scanDue = () => !!ls.get(K.cut, '') || !!ls.get(K.more, '') || ls.get(K.queryV, '') !== QUERY_V || Date.now() - +ls.get(K.lastScan, 0) > 30 * 6e4;

  // ---------------------------------------------------------------------
  // Live flight status (travel/api/flight, a Cloudflare Pages Function). Travel's route, named from
  // the site root's side so it is the same from the old Travel Vintage address, which opens this same
  // app (../home/design.js).
  // ---------------------------------------------------------------------
  let liveAvail = null;   // null: not asked yet; true/false once the server has answered
  const API = new URL('../travel/api/', location.href).href;
  // calls to the locked server routes go signed in (home/account.js), once accounts are on. quiet: a call nobody tapped
  // for (live status on open and its timer, the ping, the calendar and flight-board passes): signed out, the 401 comes
  // back as it is, with no sign-in sheet, and the app shows what it has; a tap (Check again, Have Ipsy check) asks for Face ID
  const aosFetch = (u, o, quiet) => window.AllisonOS && AllisonOS.account ? AllisonOS.account.fetch(u, o, quiet ? { quiet: true } : undefined) : fetch(u, o);
  function lookupsThisMonth() { const o = ls.json(K.lookups, {}); const m = todayStr().slice(0, 7); return o.m === m ? o.n || 0 : 0; }
  function countLookup() { const m = todayStr().slice(0, 7), n = lookupsThisMonth() + 1; ls.set(K.lookups, JSON.stringify({ m, n })); }
  const liveWindow = b => {
    if (b.type !== 'flight' || b.status === 'cancelled' || !b.flightNo || !b.airlineCode || !b.dep) return false;
    const s = startT(b), e = endT(b);
    return s - Date.now() < 36 * H && Date.now() - e < 4 * H;
  };
  const inflight = new Map();
  const liveNote = {};   // why a flight in its window has no status yet: 'signin' (the quiet check was turned away signed out), 'offline'
  // fresh: Travel just opened (or came back on screen, or a trip opened): what is over 10 minutes old is checked again,
  // so the status on the cards isn't stale; the timer while it stays open checks hourly until 6 hours out.
  function refreshLive(b, force, fresh) {
    if (!liveWindow(b) || liveAvail === false) return Promise.resolve();
    const cur = live[b.id];
    const soon = fresh || startT(b) - Date.now() < 6 * H;
    if (!force && cur && Date.now() - cur.at < (soon ? 10 : 60) * 6e4) return Promise.resolve();
    if (!force && lookupsThisMonth() >= LOOKUPS_A_MONTH) return Promise.resolve();
    if (inflight.has(b.id)) return inflight.get(b.id);
    const p = (async () => {
      let data;
      const ask = liveAsk(b);
      try { data = await flightData(ask.no, ask.date, !force); } catch { liveNote[b.id] = 'offline'; return; }
      if (data.error === 'signin') { liveNote[b.id] = 'signin'; return; }   // signed out: what it has stays, until a tap or a sign-in
      if (data.error === 'no-key') return;
      delete liveNote[b.id];
      countLookup();
      keepLive(b, data, ask);
    })().finally(() => { inflight.delete(b.id); render(); if (st.booking && st.booking.id === b.id) renderLiveBox(); });
    inflight.set(b.id, p);
    render();   // "Checking…" on the cards while it asks
    return p;
  }
  // One flight on one day, from travel/api/flight: {ok, found, legs} or {error}. Throws when nothing answers; no server here
  // at all (e.g. GitHub Pages), or no key there, turns live status off. Used by refreshLive, and by Ipsy (ipsy-tools.js).
  // What to ask the status service for: the airline's 2-character code and the number ("F93073") and the day it leaves
  // (YYYY-MM-DD), tidied, so a number kept with its airline in it ("F9 3073"), a leading zero, spaces or a date written
  // another way still ask rightly.
  function liveAsk(b) {
    const { code, no: num } = P.tidyFlight(b.airlineCode, b.flightNo, b.airline);
    const dep = String(b.dep || ''), pad = n => String(n).padStart(2, '0');
    let m = /(20\d\d)-(\d{1,2})-(\d{1,2})/.exec(dep), date = m ? m[1] + '-' + pad(m[2]) + '-' + pad(m[3]) : '';
    if (!date && (m = /(\d{1,2})\/(\d{1,2})\/(20\d\d)/.exec(dep))) date = m[3] + '-' + pad(m[1]) + '-' + pad(m[2]);
    if (!date) { const t = startT(b); if (!isNaN(t)) { const d = new Date(t); date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); } }
    return { no: code + num, date };
  }
  async function flightData(no, date, quiet) {
    let r, data;
    try {
      r = await aosFetch(API + 'flight?' + new URLSearchParams({ no, date }), { headers: { 'X-Travel': '1' }, cache: 'no-store' }, quiet);
      data = await r.json();
    } catch (e) { if (r && !/json/.test(r.headers.get('content-type') || '')) liveAvail = false; throw e; }
    if (!data || typeof data !== 'object') throw new Error('bad answer');
    liveAvail = data.error !== 'no-key';
    return data;
  }
  // What came back for a booking's flight, kept for the app to show (its leg: the one from or to the booking's airports).
  function keepLive(b, data, ask) {
    if (data.error) live[b.id] = { at: Date.now(), error: data.error, asked: ask ? ask.no + ' on ' + ask.date : '' };
    else {
      const legs = (data.legs || []).filter(l => !l.cargo);
      // A number can fly more than one leg a day: the one between the booking's airports, else from or to one of them,
      // else (no airports known, as in a check-in email) the one leaving nearest the booking's time
      const near = () => { const t = startT(b); return isNaN(t) ? legs[0] : legs.slice().sort((x, y) => Math.abs(legUtc(x) - t) - Math.abs(legUtc(y) - t))[0]; };
      const legUtc = l => { const s = l.departure && l.departure.scheduled; const v = s && utc(s.utc); return isNaN(v) || !v ? Infinity : v; };
      const leg = (b.from && b.to && legs.find(l => l.departure.iata === b.from && l.arrival.iata === b.to))
        || (b.from && legs.find(l => l.departure.iata === b.from)) || (b.to && legs.find(l => l.arrival.iata === b.to)) || near() || null;
      live[b.id] = { at: Date.now(), leg, found: !!leg };
    }
    saveLive();
    if (!data.error && !b.depIso) shareCal();   // the layer now has the flight's true moments
  }
  // The airport's departure board, from travel/api/find: {ok, candidates: [{number, to, local}]} or {error}. Used by
  // findNumbers, and by Ipsy.
  async function boardData(q, quiet) {
    const r = await aosFetch(API + 'find?' + new URLSearchParams(q), { headers: { 'X-Travel': '1' }, cache: 'no-store' }, quiet);
    return r.json();
  }
  const utc = s => { const t = Date.parse(String(s || '').replace(' ', 'T').replace(/Z$/, ':00Z').replace(/:(\d\d):00Z$/, ':$1:00Z')); return isNaN(t) ? Date.parse(String(s || '').replace(' ', 'T')) : t; };
  const localHM = s => { const m = /\d\d:\d\d/.exec(String(s || '')); if (!m) return ''; const [h, mi] = m[0].split(':').map(Number); return new Date(2000, 0, 1, h, mi).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  // The latest word on one end of a leg: its revised time when the airline or airport has moved it; else AeroDataBox's
  // predicted time (a revised time that only repeats the schedule isn't news, and a delay can show in the prediction
  // first); else whatever there is.
  function bestTime(e) {
    if (!e) return null;
    const s = e.scheduled && utc(e.scheduled.utc), r = e.revised && utc(e.revised.utc);
    if (e.revised && !(s && r === s)) return e.revised;
    return e.predicted || e.revised || e.scheduled || null;
  }
  // Minutes late at one end (negative: early).
  const lateAt = e => { const s = e && e.scheduled && utc(e.scheduled.utc), b = bestTime(e), t = b && utc(b.utc); return s && t ? Math.round((t - s) / 6e4) : 0; };
  // What to show for a flight's live status, or null.
  function liveView(b) {
    const x = live[b.id];
    if (!x || !x.leg) return null;
    const l = x.leg, d = l.departure || {}, a = l.arrival || {};
    // Late leaving; before take-off, a later landing counts too (a delay can show on the arrival first)
    const s = String(l.status || '').toLowerCase(), up = !/departed|enroute|approaching|arrived/.test(s);
    const late = Math.max(lateAt(d), up ? lateAt(a) : -Infinity);
    let text = 'Scheduled', cls = 'info';
    if (/cancel/.test(s)) { text = 'Canceled'; cls = 'bad'; }
    else if (/divert/.test(s)) { text = 'Diverted'; cls = 'bad'; }
    else if (/arrived/.test(s)) { text = 'Landed'; cls = 'ok'; }
    else if (/departed|enroute|approaching/.test(s)) { text = 'In the air'; cls = 'ok'; }
    else if (/boarding/.test(s)) { text = 'Boarding'; cls = 'ok'; }
    else if (/gateclosed/.test(s)) { text = 'Gate closed'; cls = 'warn'; }
    else if (late >= 15 || /delay/.test(s)) { text = late > 0 ? 'Delayed ' + (late >= 60 ? Math.floor(late / 60) + ' h ' + (late % 60 ? late % 60 + ' min' : '') : late + ' min') : 'Delayed'; cls = 'warn'; }
    else if (/checkin/.test(s)) { text = 'Check-in open'; cls = 'ok'; }
    else if (late > 4) { text = 'Late ' + late + ' min'; cls = 'warn'; }
    else if (/expected|scheduled/.test(s)) { text = 'On time'; cls = 'ok'; }
    return { text: text.trim(), cls, late, gate: d.gate, terminal: d.terminal, arrGate: a.gate, arrTerminal: a.terminal, belt: a.belt, l, at: x.at };
  }
  // What a flight's card says about its status, always something for an upcoming flight with a number: the live status,
  // or when it starts (36 hours out), or why there is none (signed out, not found, the service). null: nothing to say.
  const statusFrom = b => startT(b) - 36 * H;
  const whenShort = t => { const d = new Date(t); return d.toLocaleDateString(undefined, t - Date.now() < 6 * D ? { weekday: 'short' } : { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  function flightState(b) {
    if (b.type !== 'flight' || b.status === 'cancelled' || isPast(b)) return null;
    const v = liveView(b);
    if (v) return v;
    if (!b.flightNo || !b.airlineCode || !b.dep) return null;
    if (statusFrom(b) > Date.now()) return { text: 'Status from ' + whenShort(statusFrom(b)), cls: 'info', wait: true };
    if (!liveWindow(b)) return null;
    if (inflight.has(b.id)) return { text: 'Checking…', cls: 'info' };
    if (liveAvail === false) return { text: 'No live status', cls: 'info' };
    if (liveNote[b.id] === 'signin') return { text: 'Sign in for status', cls: 'warn' };
    const x = live[b.id];
    if (x && x.error || liveNote[b.id] === 'offline') return { text: 'Status unavailable', cls: 'warn' };
    if (x && !x.found) return { text: 'No status yet', cls: 'info' };
    if (lookupsThisMonth() >= LOOKUPS_A_MONTH) return { text: 'Status paused this month', cls: 'info' };
    return { text: 'Checking…', cls: 'info' };
  }
  // Why there is no status, in words, for the flight's sheet; anything else names its code, so it can be looked into.
  const liveWhy = (e, asked) => ({
    limit: 'The flight data service’s monthly allowance is used up.',
    'key-refused': 'The flight data service refused the key.',
    unreachable: 'Couldn’t reach the flight data service.',
    'bad-request': 'Travel couldn’t ask for ' + (asked || 'this flight') + ': check its flight number and date.',
    setup: 'Family accounts aren’t set up on the server yet.',
    'accounts-off': 'Family accounts aren’t set up on the server yet.',
  }[e] || 'Couldn’t get the status just now (' + String(e).slice(0, 40) + ').');
  function renderLiveBox(loading) {
    const box = $('bkLive'), b = st.booking;
    if (!box || !b) return;
    const v = liveView(b), x = live[b.id];
    let h = '<div class="row"><b class="grow">Live status</b>';
    if (v) h += '<span class="st ' + v.cls + '">' + esc(v.text) + '</span>';
    h += '<button class="iconbtn" type="button" id="bkLiveGo" aria-label="Check again">' + I.refresh + '</button></div>';
    if (loading || inflight.has(b.id)) h += '<p class="hint" style="margin:0">Checking…</p>';
    else if (liveAvail === false) h += '<p class="hint" style="margin:0">Live status isn’t set up on this copy of the site.</p>';
    else if (!liveWindow(b)) h += '<p class="hint" style="margin:0">' + (statusFrom(b) > Date.now() && !isPast(b) ? 'Shows from ' + esc(whenShort(statusFrom(b))) + ', 36 hours before take-off.' : 'Shows from 36 hours before take-off.') + '</p>';
    else if (liveNote[b.id] === 'signin' && !v) h += '<p class="hint" style="margin:0">Sign in to see it: tap ↻ to check with Face ID.</p>';
    else if (x && x.error) h += '<p class="hint" style="margin:0">' + esc(liveWhy(x.error, x.asked)) + '</p>';
    else if (x && !x.found) h += '<p class="hint" style="margin:0">No live data for ' + esc(flightName(b)) + ' on this date yet.</p>';
    else if (v) {
      const d = v.l.departure || {}, a = v.l.arrival || {};
      const cell = (label, big, small, old) => '<div class="cell"><span>' + esc(label) + '</span><b>' + esc(big || '—') + '</b>' + (old ? '<s>' + esc(old) + '</s>' : '') + (small ? '<i>' + esc(small) + '</i>' : '') + '</div>';
      const t = e => { const best = bestTime(e); return best ? localHM(best.local) : ''; };
      const was = e => { const best = bestTime(e); return best && e.scheduled && best !== e.scheduled && localHM(best.local) !== localHM(e.scheduled.local) ? localHM(e.scheduled.local) : ''; };
      h += '<div class="grid2">' + cell('Departs ' + (d.iata || b.from || ''), t(d), [d.terminal ? 'Terminal ' + d.terminal : '', d.gate ? 'Gate ' + d.gate : ''].filter(Boolean).join(' · '), was(d))
        + cell('Lands ' + (a.iata || b.to || ''), t(a), [a.terminal ? 'Terminal ' + a.terminal : '', a.gate ? 'Gate ' + a.gate : '', a.belt ? 'Bags: belt ' + a.belt : ''].filter(Boolean).join(' · '), was(a)) + '</div>';
      h += '<p class="hint" style="margin:0">Checked ' + esc(ago(v.at)) + (v.l.aircraft ? ' · ' + esc(v.l.aircraft) : '') + '. Local times.</p>';
    } else h += '<p class="hint" style="margin:0">Not checked yet.</p>';
    box.innerHTML = h;
  }

  // ---------------------------------------------------------------------
  // Calendar files, and the Family calendar
  // ---------------------------------------------------------------------
  // Where the site is on Cloudflare, the Calendar app's function puts the
  // events straight into the iCloud Family calendar (calendar/README.md);
  // anywhere else, or if that fails, a calendar file as before.
  const CAL_API = new URL('../calendar/api/', location.href).href;
  let calAvail = null;
  async function addToCalendar(text, title, what) {
    if (calAvail !== false) {
      try {
        const r = await aosFetch(CAL_API + 'import', { method: 'POST', headers: { 'X-Calendar': '1', 'Content-Type': 'text/calendar; charset=utf-8' }, body: text, cache: 'no-store' });
        let d = null; try { d = await r.json(); } catch {}
        if (r.ok && d && d.ok) { calAvail = true; toast('Added ' + what + ' to the ' + (d.calendar && d.calendar.name || 'Family') + ' calendar.'); return; }
        if (r.status === 404 || (d && d.error === 'no-account')) calAvail = false;
        else if (d && d.error) toast('The Family calendar couldn’t take it (' + d.error + '). Saving a calendar file instead.');
      } catch {}
    }
    const r = await shareOut(new File([text], fileName(title) + '.ics', { type: 'text/calendar' }), title);
    if (r === 'downloaded') toast('Calendar file saved. Open it to add ' + what + ' to your calendar.');
  }
  const fileName = s => (s || 'trip').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'trip';
  function ics(list) {
    const e2 = v => String(v || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\r\n|\r|\n/g, '\\n');   // \r too: a lone \r would start a line of its own
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const utcS = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const floating = at => at.replace(/[-:]/g, '').slice(0, 13) + '00';
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Allison OS//Travel//EN', 'CALSCALE:GREGORIAN'];
    // Exact (UTC) when the email gave the time zone; otherwise "floating",
    // which the calendar shows at that clock time wherever you are.
    const timed = (at, iso) => ({ s: iso && !isNaN(Date.parse(iso)) ? 'DTSTART:' + utcS(Date.parse(iso)) : 'DTSTART:' + floating(at) });
    let priv = false;   // the booking being written is private: hidden from Ipsy in Calendar too (calendar/ical.js)
    const ev = (uid, summary, start, endLine, loc, desc, alarmMin) => {
      L.push('BEGIN:VEVENT', 'UID:' + uid + '@allison-travel', 'DTSTAMP:' + stamp, start, endLine, 'SUMMARY:' + e2(summary));
      if (priv) L.push('X-AOS-PRIVATE:TRUE');
      if (loc) L.push('LOCATION:' + e2(loc));
      if (desc) L.push('DESCRIPTION:' + e2(desc));
      if (alarmMin != null) L.push('BEGIN:VALARM', 'TRIGGER:-PT' + alarmMin + 'M', 'ACTION:DISPLAY', 'DESCRIPTION:' + e2(summary), 'END:VALARM');
      L.push('END:VEVENT');
    };
    const endFor = (startAt, startIso, endAt, endIso, fallbackMin) => {
      if (endIso && startIso && !isNaN(Date.parse(endIso))) return 'DTEND:' + utcS(Date.parse(endIso));
      // the start's zone known but not the end's: the two wall-clock times are in different zones (DEN 07:05 → BOS 12:45
      // is 3h40, not 5h40), so the usual length rather than their difference
      if (startIso && !isNaN(Date.parse(startIso))) return 'DTEND:' + utcS(Date.parse(startIso) + fallbackMin * 6e4);
      if (endAt && endAt.length >= 16) return 'DTEND:' + floating(endAt);
      const d = new Date(Date.parse(startAt) + fallbackMin * 6e4);
      return 'DTEND:' + floating(ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()));
    };
    for (const b of list) {
      priv = !!b.private;
      const desc = [b.conf ? 'Confirmation: ' + b.conf : '', b.notes].filter(Boolean).join('\n');
      if (b.type === 'flight' && b.dep) {
        const dep = b.dep.length >= 16 ? b.dep : b.dep + 'T09:00';
        ev(b.id, '✈ ' + flightName(b) + ' ' + (b.from || '') + ' → ' + (b.to || ''), timed(dep, depIsoOf(b)).s, endFor(dep, depIsoOf(b), b.arr, arrIsoOf(b), 120), b.fromName || city(b.from), desc, 180);
      } else if (b.type === 'hotel' && b.checkIn) {
        const out = b.checkOut && b.checkOut > b.checkIn ? b.checkOut : P.addDays(b.checkIn, 1);
        ev(b.id, '🏨 ' + (b.name || 'Hotel'), 'DTSTART;VALUE=DATE:' + b.checkIn.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + out.replace(/-/g, ''), [b.name, b.address].filter(Boolean).join(', '), desc, null);
      } else if (b.type === 'car' && b.pickup) {
        const pu = b.pickup.length >= 16 ? b.pickup : b.pickup + 'T10:00';
        ev(b.id + '-pu', '🚗 Pick up · ' + carCo(b), timed(pu, b.pickupIso).s, endFor(pu, b.pickupIso, '', '', 30), b.pickupPlace, desc, 60);
        if (b.dropoff) { const dr = b.dropoff.length >= 16 ? b.dropoff : b.dropoff + 'T10:00'; ev(b.id + '-dr', '🚗 Return · ' + carCo(b), timed(dr, b.dropoffIso).s, endFor(dr, b.dropoffIso, '', '', 30), b.dropPlace || b.pickupPlace, desc, 60); }
      } else if (b.start) {
        const s = b.start.length >= 16 ? b.start : b.start + 'T09:00';
        ev(b.id, b.title || 'Booking', 'DTSTART:' + floating(s), endFor(s, '', b.end, '', 60), b.place, desc, 60);
      }
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  // ---------------------------------------------------------------------
  // Smart help: the Family calendar both ways, and filling in what is missing
  // ---------------------------------------------------------------------
  // A booking that has everything is left alone: nothing is looked up for it. A missing detail is looked for in this
  // order: other emails about the same booking (the merge above), the Family calendar, the airport's flight board and,
  // last, the AI, which only reads the email's own words and has to quote them. Anything found this way is marked
  // "To check" (with where it came from) until you tap "Looks right" or edit it.
  const FILLED = { calendar: 'from your calendar', ai: 'by AI from the email', board: 'from the airport’s flight board' };
  const FILLED_WHAT = { date: 'the date', flightNo: 'the flight number', airlineCode: 'the airline', from: 'the departure airport', to: 'the arrival airport', time: 'the time', arr: 'the landing time', name: 'the hotel', checkIn: 'the check-in date', checkOut: 'the check-out date', company: 'the company', address: 'the address', pickupPlace: 'the pick-up place', dropoff: 'the return' };
  const fill = (b, field, source) => { (b.filled = b.filled || {})[field] = source; b.guess = true; };
  const fillText = b => {
    const bySrc = {};
    Object.entries(b.filled || {}).forEach(([f, s]) => (bySrc[s] = bySrc[s] || []).push(FILLED_WHAT[f] || f));
    return Object.entries(bySrc).map(([s, fs]) => fs.join(', ') + ' ' + (FILLED[s] || '')).join('; ');
  };

  // -- the Family calendar --
  const calOn = () => ls.get(K.calOn, '1') !== '0';
  let calBusy = false;
  const calStamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const icsName = uid => uid.trim().replace(/[^A-Za-z0-9._@-]+/g, '-').slice(0, 200) + '.ics';
  const uidsOf = b => [...ics([b]).matchAll(/UID:(.+)\r\n/g)].map(m => m[1]);
  const sigOf = text => P.hash(text.replace(/DTSTAMP:.*\r\n/g, ''));
  async function calFetch(path, init, quiet) {
    const r = await aosFetch(CAL_API + path, { cache: 'no-store', ...(init || {}), headers: { 'X-Calendar': '1', ...((init && init.headers) || {}) } }, quiet);
    let d = null; try { d = await r.json(); } catch {}
    return { r, d };
  }
  // Takes a booking's events out of the calendar (cancelled or deleted here). Only events this app wrote.
  async function dropFromCalendar(b) {
    if (!b || !b.calSig || !calOn() || calAvail === false) return;
    try { for (const uid of uidsOf(b)) await calFetch('event?name=' + encodeURIComponent(icsName(uid)), { method: 'DELETE' }); } catch {}
  }
  async function syncCalendar() {
    if (!calOn() || calAvail === false || calBusy) return;
    calBusy = true;
    let changed = false;
    try {
      const a = new Date(); a.setDate(a.getDate() - 1); const z = new Date(); z.setDate(z.getDate() + 400);
      const { r, d } = await calFetch('events?start=' + calStamp(a) + '&end=' + calStamp(z), null, true);   // runs by itself: signed out, nothing happens
      if (!r.ok || !d || !d.ok) { if (r.status === 404 || (d && d.error === 'no-account')) calAvail = false; return; }
      calAvail = true;
      const today = todayStr();
      const events = [];
      for (const it of d.items || []) for (const e of P.eventsFromIcs(it.ics)) { const b = P.bookingFromEvent(e); if (b) events.push({ e, b }); }
      // 1. The calendar into Travel. Events this app wrote are skipped (they are its own bookings).
      for (const { e, b } of events) {
        const linked = bookings.find(x => x.calUid === e.uid);
        if (linked) {
          // A booking made from this event follows the event (moved, renamed) until you edit it or an email takes it over.
          if (linked.fromCal && !linked.edited && !linked.checked) {
            for (const k of ['dep', 'arr', 'from', 'to', 'fromName', 'toName', 'flightNo', 'airlineCode', 'airline', 'checkIn', 'checkOut', 'pickup', 'dropoff', 'name', 'company', 'address'])
              if (b[k] && b[k] !== linked[k]) { linked[k] = b[k]; changed = true; }
          }
          continue;
        }
        if (graves['bookings:cal-' + P.hash(e.uid)]) continue;
        const hits = bookings.filter(x => x.status !== 'cancelled' && !x.ride && P.sameThing(x, b));
        if (hits.length === 1) {                                   // already here (from an email, or by hand): link it, add nothing
          const x = hits[0];
          if (!x.calUid) { x.calUid = e.uid; changed = true; }
          if (x.type === 'flight' && !startOf(x) && b.dep) { P.applyDate(x, b.dep.slice(0, 10)); fill(x, 'date', 'calendar'); changed = true; }
          if (x.type === 'flight' && b.flightNo && !x.flightNo && !x.edited) { x.flightNo = b.flightNo; x.airlineCode = x.airlineCode || b.airlineCode; x.airline = x.airline || b.airline; fill(x, 'flightNo', 'calendar'); changed = true; }
          continue;
        }
        if (hits.length > 1) continue;                             // could be more than one: leave it to you
        const when0 = b.type === 'hotel' ? b.checkOut : b.type === 'car' ? b.pickup : b.dep;
        if (String(when0 || '').slice(0, 10) < today) continue;    // history isn't imported
        bookings.push({ ...b, id: 'cal-' + P.hash(e.uid), calUid: e.uid, fromCal: true, created: Date.now(), notes: '', source: { msgId: '', threadId: '', subject: e.title.slice(0, 200), from: 'Calendar', date: 0 } });
        changed = true;
      }
      // 2. Travel into the calendar: only what is plainly right and still to come, once, and never beside
      // an event that is already there for the same trip.
      const wrote = [];
      for (const b of bookings.slice()) {
        if (b.fromCal || b.ride) continue;
        // a Just me booking isn't put in the Family calendar (the family sees that), and comes out if it was
        if (b.status === 'cancelled' || b.only) { if (b.calSig) { await dropFromCalendar(b); delete b.calSig; changed = true; } continue; }
        const start = startOf(b);
        if (b.guess || !start || start.slice(0, 10) < today || b.type === 'other') continue;
        if (b.type === 'flight' && (start.length < 16 || !(b.from && b.to))) continue;
        if (!b.calSig) {
          const there = events.find(x => P.sameThing(b, x.b));
          if (there) { if (!b.calUid) { b.calUid = there.e.uid; changed = true; } continue; }
          if (b.calUid) continue;
        }
        const text = ics([b]), sig = sigOf(text);
        if (b.calSig !== sig) wrote.push({ b, text, sig });
      }
      for (const w of wrote) {
        const { r: wr, d: wd } = await calFetch('import', { method: 'POST', headers: { 'Content-Type': 'text/calendar; charset=utf-8' }, body: w.text }, true);
        if (wr.ok && wd && wd.ok) { w.b.calSig = w.sig; changed = true; }
        else if (wr.status === 404 || (wd && wd.error === 'no-account')) { calAvail = false; break; }
      }
    } catch {} finally {
      calBusy = false;
      if (changed) { save(); render(); }
    }
  }

  // -- the AI and the flight board --
  // Ipsy's own check had a switch of its own (K.ipsyAuto); it's this one now. Turned off there, it stays off here, once.
  if (ls.get(K.ipsyAuto, '') === '0') ls.set(K.aiOn, '0');
  ls.del(K.ipsyAuto);
  // Claude turned off for Travel on this phone (Settings > AI helper, Use Claude in Travel; ../home/account.js): Ipsy doesn't fill in anything either
  const claudeOn = () => !(window.AllisonOS && AllisonOS.claude) || AllisonOS.claude.on('travel');
  const aiOn = () => claudeOn() && ls.get(K.aiOn, '1') !== '0';
  let aiAvail = null, findAvail = null, aiModels = null;
  // Which models answer: what the function says it is set to use, and, for Check, what the last answer said it came from (kept
  // on this phone). Ipsy's answers go to the chat as they come, so only the model it is set to use is named.
  const modelName = id => { const m = /claude-(haiku|sonnet|opus|fable)-(\d+)-(\d+)/i.exec(String(id || '')); return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + m[2] + '.' + m[3] : String(id || '').slice(0, 40); };
  function noteModel(which, id) { if (!id) return; const o = ls.json(K.aiLast, {}); o[which] = String(id).slice(0, 60); ls.set(K.aiLast, JSON.stringify(o)); }
  function modelsLine() {
    if (!aiModels) return '';
    const last = ls.json(K.aiLast, {});
    const bit = (label, cfg, served) => label + ' ' + modelName(cfg) + (served ? (modelName(served) === modelName(cfg) ? ' (the last answer came from it)' : ' (but the last answer came from ' + modelName(served) + ')') : '');
    return 'Models: ' + bit('Check', aiModels.check, last.check) + (aiModels.ipsy ? '; Ipsy ' + modelName(aiModels.ipsy) : '') + '.';
  }
  const FIND_A_MONTH = 30;                                // board lookups per phone; the free allowance is small
  function aiUse() { const o = ls.json(K.ai, {}), m = todayStr().slice(0, 7); return o.m === m ? { tried: {}, ai: 0, find: 0, ...o } : { m, ai: 0, find: 0, tried: o.tried || {} }; }
  const aiSave = o => ls.set(K.ai, JSON.stringify({ ...o, tried: Object.fromEntries(Object.entries(o.tried).slice(-300)) }));
  // What each kind of booking can be missing, as the function names the fields.
  const ASK = {
    flight: { airline: 'airlineCode', flightNo: 'flightNo', from: 'from', to: 'to', date: 'date', time: 'depTime' },
    hotel: { name: 'name', date: 'checkIn', checkOut: 'checkOut' },
    car: { company: 'company', date: 'pickupDate', time: 'pickupTime' },
  };
  const knownFor = b => Object.fromEntries(Object.values(ASK[b.type] || {}).filter(k => typeof b[k] === 'string' && b[k] && !/^(date|depTime|checkIn|checkOut|pickupDate|pickupTime)$/.test(k)).map(k => [k, b[k]]));
  function applyAi(b, f) {
    const ok = (re, v) => typeof v === 'string' && re.test(v);
    let any = false;
    const set = (k, v, field) => { if (v && !b[k]) { b[k] = v; fill(b, field || k, 'ai'); any = true; } };
    if (b.type === 'flight') {
      if (ok(/^[A-Z0-9]{2}$/, f.airlineCode)) { if (!b.airlineCode) { b.airlineCode = f.airlineCode; b.airline = P.AIRLINES[f.airlineCode] || b.airline || ''; fill(b, 'airlineCode', 'ai'); any = true; } }
      if (ok(/^\d{1,4}[A-Z]?$/, f.flightNo)) set('flightNo', f.flightNo);
      if (ok(/^[A-Z]{3}$/, f.from) && !b.from) { b.from = f.from; b.fromName = P.AIRPORTS[f.from] || b.fromName || ''; fill(b, 'from', 'ai'); any = true; }
      if (ok(/^[A-Z]{3}$/, f.to) && !b.to) { b.to = f.to; b.toName = P.AIRPORTS[f.to] || b.toName || ''; fill(b, 'to', 'ai'); any = true; }
      const hm = ok(/^([01]\d|2[0-3]):[0-5]\d$/, f.depTime) ? f.depTime : '';
      if (hm) { if (startOf(b)) { if (b.dep.length < 16) { b.dep += 'T' + hm; fill(b, 'time', 'ai'); any = true; } } else if (!b.depTime) { b.depTime = hm; any = true; } }
      if (ok(/^([01]\d|2[0-3]):[0-5]\d$/, f.arrTime) && !startOf(b) && !b.arrTime) b.arrTime = f.arrTime;
      if (ok(/^20\d\d-\d\d-\d\d$/, f.date) && !startOf(b)) { P.applyDate(b, f.date); fill(b, 'date', 'ai'); any = true; }
    } else if (b.type === 'hotel') {
      if (typeof f.name === 'string' && f.name && (!b.name || b.name === 'Hotel')) { b.name = f.name.slice(0, 90); fill(b, 'name', 'ai'); any = true; }
      set('address', typeof f.address === 'string' ? f.address.slice(0, 160) : '');
      if (ok(/^20\d\d-\d\d-\d\d$/, f.checkIn) && !b.checkIn) { b.checkIn = f.checkIn; fill(b, 'checkIn', 'ai'); any = true; }
      if (ok(/^20\d\d-\d\d-\d\d$/, f.checkOut) && !b.checkOut) { b.checkOut = f.checkOut; fill(b, 'checkOut', 'ai'); any = true; }
      if (b.checkIn && (!b.checkOut || b.checkOut <= b.checkIn)) b.checkOut = P.addDays(b.checkIn, 1);
    } else if (b.type === 'car') {
      if (typeof f.company === 'string' && f.company && !b.company) { b.company = f.company.slice(0, 40); fill(b, 'company', 'ai'); any = true; }
      if (ok(/^20\d\d-\d\d-\d\d$/, f.pickupDate) && !startOf(b)) { P.applyDate(b, f.pickupDate); if (ok(/^([01]\d|2[0-3]):[0-5]\d$/, f.pickupTime)) b.pickup = f.pickupDate + 'T' + f.pickupTime; fill(b, 'date', 'ai'); any = true; }
    }
    return any;
  }
  // queue: [{bid, text, subject, date, msgId}] - the emails of bookings that still lack something. A press of Have Ipsy
  // check gets here, and Ipsy's own check (ipsyAutoCheck). Returns {asked, filled, nothing, done,
  // changes, stop}: calls made, details filled in, bookings whose email does not state what is missing, the bookings
  // now missing nothing (complete: out of To check, in Upcoming),
  // looked at, what changed ({id, before, after} for Undo), and why it stopped early ('' if it didn't). quiet: no Face ID
  // prompt (Ipsy's own check uses the session it has, or stops).
  async function aiPass(queue, quiet) {
    const out = { asked: 0, filled: 0, complete: 0, nothing: 0, unread: 0, done: new Set(), changes: [], stop: '' };
    if (!aiOn() || !queue.length) return out;
    if (aiAvail === null) await pingLive(quiet);
    if (!aiAvail) return out;
    const use = aiUse();
    let changed = false;
    for (const q of queue) {
      const b = bookings.find(x => x.id === q.bid);
      if (!b || b.private || b.edited || b.status === 'cancelled' || b.ride || staleUndated(b) || (startOf(b) && isPast(b))) { out.done.add(q.bid); continue; }     // history isn't looked up
      const map = ASK[b.type]; if (!map) { out.done.add(q.bid); continue; }
      let miss = P.missingFields(b);                       // nothing missing: nothing is asked, nothing is sent
      if (!miss.length) { out.done.add(q.bid); continue; }
      // A date the email never states can't be read out of it: ask for the date only if the text has one.
      if (!P.realDates(q.text, q.date).length) miss = miss.filter(m => m !== 'date' && m !== 'checkOut');
      const ask = [...new Set(miss.map(m => map[m]).filter(Boolean))];
      if (!ask.length) { out.nothing++; out.done.add(q.bid); continue; }
      // email addresses, phone, card and account numbers stay on the phone (home/redact.js): placeholders go, the real ones come back
      const M = (window.AllisonOS && AllisonOS.redact ? AllisonOS.redact.make() : { hide: x => x, show: x => x });
      const init = { method: 'POST', headers: { 'X-Travel': '1', 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ type: b.type, missing: ask, known: knownFor(b), text: M.hide(q.text.slice(0, 8000)), subject: M.hide(q.subject), emailDate: new Date(q.date).toISOString() }) };
      out.asked++;
      let res, d = null;
      try {
        res = await aosFetch(API + 'extract', init, quiet);      // quiet: no session, or none any more: a 401 stops it, never a Face ID prompt
        if (quiet && res.status === 401) { out.stop = 'signin'; break; }
        d = await res.json();
      } catch { if (quiet) { out.stop = 'offline'; break; } continue; }
      if (d && d.error === 'no-key') { aiAvail = false; out.stop = 'no-key'; break; }
      if (d && d.error === 'ai-budget') { out.stop = 'ai-budget'; out.until = d.until; break; }
      if (!d || d.error === 'limit') { out.stop = 'limit'; break; }
      out.done.add(q.bid);
      if (d.error === 'too-big') { out.unread++; continue; }      // the server would not take the email: not read, said so (below), not asked again
      const before = JSON.parse(JSON.stringify(b)), had = Object.keys(b.filled || {}).length;
      if (d.ok) noteModel('check', d.model);
      if (d.ok && applyAi(b, M.show(d.fields || {}))) {
        changed = true; out.filled += Math.max(1, Object.keys(b.filled || {}).length - had);
        // nothing missing any more: it leaves To check for Upcoming (Undo, in Ipsy's chat, puts it back)
        if (!P.missingFields(b).length) { b.guess = false; out.complete++; }
        out.changes.push({ id: b.id, before, after: sameAs(b) });
      }
    }
    if (changed) { save(); render(); }
    return out;
  }
  // The emails behind some bookings, read again from Gmail (each email once): the queue aiPass takes, and how many
  // bookings didn't come from an email. Throws AuthError when Gmail needs a sign-in.
  async function mailQueue(list) {
    const mails = new Map(), queue = [];
    let noMail = 0;
    for (const b of list) {
      const mid = b.source && b.source.msgId;
      if (!mid) { noMail++; continue; }
      if (!mails.has(mid)) {
        try {
          const msg = await gmail('/messages/' + mid, { format: 'full' });
          const { html, text } = bodies(msg.payload);
          mails.set(mid, { text: P.htmlToText(html) || text || '', subject: header(msg, 'subject'), date: +msg.internalDate || Date.now() });
        } catch (e) { if (e instanceof AuthError) throw e; mails.set(mid, null); }
      }
      const m = mails.get(mid);
      if (m) queue.push({ bid: b.id, msgId: mid, ...m });
    }
    return { queue, noMail };
  }
  // Undo for what a check filled in: each booking goes back to how it was, unless it has changed again since.
  const sameAs = b => { const { updated, by, ...rest } = b; return JSON.stringify(rest); };     // save() stamps updated, the Sheet's sync by
  const undoChanges = changes => () => {
    let any = false;
    for (const c of changes) {
      const i = bookings.findIndex(x => x.id === c.id);
      if (i < 0 || sameAs(bookings[i]) !== c.after) continue;
      bookings[i] = bookings[i].by ? { ...c.before, by: bookings[i].by } : c.before; any = true;
    }
    if (any) { save(); render(); smartSoon(); }
  };
  // what became of them: complete ones are in Upcoming, the rest wait in To check
  const doneSay = r => !r.complete ? 'Marked Check.' : r.complete === r.changes.length ? 'Nothing is missing now: in Upcoming.' : r.complete + ' complete, in Upcoming; the rest marked Check.';
  const filledLine = r => 'Filled in ' + plural(r.filled, 'detail') + ' on ' + (r.changes.length === 1 ? titleOf(bookings.find(b => b.id === r.changes[0].id) || {}) : plural(r.changes.length, 'booking')) + '. ' + doneSay(r);
  // Have Ipsy check, on a trip card: reads the emails behind the trip's bookings that still lack something and
  // asks Claude only about what they lack. You press it, so you decide when anything is sent.
  async function checkTripWithAI(id, btn) {
    if (st.aiBusy) return;
    const g = tripById(id); if (!g) return;
    st.aiBusy = true;
    if (btn) { btn.disabled = true; btn.innerHTML = I.spark + 'Checking…'; }
    if (ipsy) ipsy.working(true);
    try {
      if (aiAvail === null) await pingLive();
      if (!aiAvail) { toast('AI isn’t set up on this copy of the site.'); return; }
      if (!getToken()) { toast('Connect Gmail first, so Travel can read the emails.'); return; }
      const todo = g.items.filter(b => !b.private && !isPast(b) && b.status !== 'cancelled' && !b.ride && P.missingFields(b).length);
      const { queue, noMail } = await mailQueue(todo);
      const r = await aiPass(queue);
      await findNumbers();
      const bits = [];
      if (r.stop === 'ai-budget') bits.push(AllisonOS.budgetSay(r.until));
      else if (r.filled) bits.push('Ipsy filled in ' + plural(r.filled, 'detail') + '. ' + (r.complete === r.changes.length ? 'Nothing is missing now.' : 'They’re marked to check.'));
      else if (r.asked > r.unread) bits.push('Ipsy read the email. It doesn’t say anything more.');
      else if (r.unread) bits.push('Ipsy couldn’t read the emails just now.');
      else if (r.nothing) bits.push('The email doesn’t state what’s missing, so Ipsy has nothing to read. Your calendar, or you, can add it.');
      if (noMail) bits.push(plural(noMail, 'booking') + ' didn’t come from an email.');
      const undo = r.changes.length ? undoChanges(r.changes) : null;
      if (undo && ipsy) ipsy.change(filledLine(r), undo);
      toast(bits.join(' ') || 'Nothing is missing.', undo, undo ? 6000 : 0);
    } catch (e) {
      toast(e instanceof AuthError ? 'Gmail needs you to sign in again.' : 'Couldn’t check just now. Try again in a moment.');
    } finally { st.aiBusy = false; if (ipsy) ipsy.working(false); render(); }
  }
  // Have Ipsy check this trip, on a trip's page: keeps it up to date. Each booking still to come (not Private, not a ride,
  // from an email in this phone's Gmail) is read again by Claude from its newest email: the newest one in Gmail that names
  // its confirmation code, or the one it came from. Every detail is asked for (not only what is missing) and compared; what
  // the email says differently goes onto the booking, with Undo in Ipsy's chat (it leaves To check, settle(), unless something
  // is still missing), and an email that says it
  // was cancelled marks it cancelled. A booking you edited stays as you typed it (as with any email).
  const CHECK_ASK = {
    flight: ['airlineCode', 'flightNo', 'from', 'to', 'date', 'depTime', 'arrTime'],
    hotel: ['name', 'address', 'checkIn', 'checkOut'],
    car: ['company', 'pickupPlace', 'pickupDate', 'pickupTime', 'returnDate', 'returnTime'],
  };
  const CHECK_SAY = { airlineCode: 'airline', flightNo: 'flight number', from: 'departure airport', to: 'arrival airport', date: 'date', time: 'time', arr: 'landing time',
    name: 'hotel', address: 'address', checkIn: 'check-in date', checkOut: 'check-out date', company: 'company', pickupPlace: 'pick-up place', pickup: 'pick-up', dropoff: 'return', status: 'status' };
  const checkable = b => !b.private && !b.ride && b.status !== 'cancelled' && !!CHECK_ASK[b.type] && !(startOf(b) && isPast(b)) && myMail(b);
  // What is on file, as the function names the fields.
  function onFile(b) {
    const t = v => String(v || '').slice(11, 16), d = v => String(v || '').slice(0, 10);
    const o = b.type === 'flight' ? { airlineCode: b.airlineCode, flightNo: b.flightNo, from: b.from, to: b.to, date: d(b.dep), depTime: t(b.dep) || b.depTime, arrTime: t(b.arr) || b.arrTime }
      : b.type === 'hotel' ? { name: b.name, address: b.address, checkIn: b.checkIn, checkOut: b.checkOut }
      : { company: b.company, pickupPlace: b.pickupPlace, pickupDate: d(b.pickup), pickupTime: t(b.pickup), returnDate: d(b.dropoff), returnTime: t(b.dropoff) };
    return Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'string' && v));
  }
  // The same words, give or take ("Courtyard Boston" and "Courtyard by Marriott Boston" aren't a change).
  const squashed = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const sameWords = (a, b) => { a = squashed(a); b = squashed(b); return !!a && !!b && (a.includes(b) || b.includes(a)); };
  // What the email says differently goes onto the booking: the names of what changed.
  function applyCheck(b, f) {
    const ch = [], mark = (field, label) => { fill(b, field, 'ai'); if (!ch.includes(label)) ch.push(label); };
    const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/, YMD = /^20\d\d-\d\d-\d\d$/;
    const ok = (re, v) => typeof v === 'string' && re.test(v);
    if (b.type === 'flight') {
      if (ok(/^[A-Z0-9]{2}$/, f.airlineCode) && f.airlineCode !== b.airlineCode) { b.airlineCode = f.airlineCode; b.airline = P.AIRLINES[f.airlineCode] || ''; mark('airlineCode', CHECK_SAY.airlineCode); }
      if (ok(/^\d{1,4}[A-Z]?$/, f.flightNo) && num(f.flightNo) !== num(b.flightNo)) { b.flightNo = f.flightNo; mark('flightNo', CHECK_SAY.flightNo); }
      if (ok(/^[A-Z]{3}$/, f.from) && f.from !== b.from) { b.from = f.from; b.fromName = P.AIRPORTS[f.from] || ''; mark('from', CHECK_SAY.from); }
      if (ok(/^[A-Z]{3}$/, f.to) && f.to !== b.to) { b.to = f.to; b.toName = P.AIRPORTS[f.to] || ''; mark('to', CHECK_SAY.to); }
      const day0 = String(b.dep || '').slice(0, 10), t0 = String(b.dep || '').slice(11, 16) || (day0 ? '' : b.depTime || '');
      const nd = ok(YMD, f.date) ? f.date : day0, nt = ok(HHMM, f.depTime) ? f.depTime : t0;
      if (nd && (nd !== day0 || nt !== t0)) {
        b.dep = nd + (nt ? 'T' + nt : ''); b.depIso = ''; if (nt) b.depTime = nt;
        if (nd !== day0) mark('date', CHECK_SAY.date);
        if (nt !== t0) mark('time', CHECK_SAY.time);
      }
      const at = ok(HHMM, f.arrTime) ? f.arrTime : '';
      if (nd && (at || nd !== day0)) {
        const a0 = String(b.arr || '').slice(0, 16), t = at || a0.slice(11, 16) || b.arrTime || '';
        const arr = t ? (nt && t < nt ? P.addDays(nd, 1) : nd) + 'T' + t : '';
        if (arr && arr !== a0) { b.arr = arr; b.arrIso = ''; b.arrTime = t; if (at && at !== a0.slice(11, 16)) mark('arr', CHECK_SAY.arr); }
      }
      if (ch.length) delete live[b.id];
    } else if (b.type === 'hotel') {
      if (typeof f.name === 'string' && f.name.length >= 3 && !sameWords(f.name, b.name)) { b.name = f.name.slice(0, 90); mark('name', CHECK_SAY.name); }
      if (typeof f.address === 'string' && f.address.length >= 6 && !sameWords(f.address, b.address)) { b.address = f.address.slice(0, 160); mark('address', CHECK_SAY.address); }
      if (ok(YMD, f.checkIn) && f.checkIn !== b.checkIn) { b.checkIn = f.checkIn; mark('checkIn', CHECK_SAY.checkIn); }
      if (ok(YMD, f.checkOut) && f.checkOut !== b.checkOut && f.checkOut > b.checkIn) { b.checkOut = f.checkOut; mark('checkOut', CHECK_SAY.checkOut); }
      if (b.checkIn && (!b.checkOut || b.checkOut <= b.checkIn)) b.checkOut = P.addDays(b.checkIn, 1);
    } else if (b.type === 'car') {
      if (typeof f.company === 'string' && f.company.length >= 2 && !sameWords(f.company, b.company)) { b.company = f.company.slice(0, 40); mark('company', CHECK_SAY.company); }
      if (typeof f.pickupPlace === 'string' && f.pickupPlace.length >= 3 && !sameWords(f.pickupPlace, b.pickupPlace)) { b.pickupPlace = f.pickupPlace.slice(0, 120); mark('pickupPlace', CHECK_SAY.pickupPlace); }
      const when2 = (cur, d, t) => { const d0 = String(cur || '').slice(0, 10), t0 = String(cur || '').slice(11, 16), nd = ok(YMD, d) ? d : d0, nt = ok(HHMM, t) ? t : t0; return nd ? nd + (nt ? 'T' + nt : '') : ''; };
      const pu = when2(b.pickup, f.pickupDate, f.pickupTime), dr = when2(b.dropoff, f.returnDate, f.returnTime);
      if (pu && pu !== String(b.pickup || '').slice(0, 16)) { b.pickup = pu; b.pickupIso = ''; mark('date', CHECK_SAY.pickup); }
      if (dr && dr !== String(b.dropoff || '').slice(0, 16) && dr > b.pickup) { b.dropoff = dr; b.dropoffIso = ''; mark('dropoff', CHECK_SAY.dropoff); }
    }
    if (f.cancelled === 'yes' && b.status !== 'cancelled') { b.status = 'cancelled'; ch.push('cancelled'); }
    return ch;
  }
  // Once Ipsy has read a booking against its email (and put right what the email says differently), it no longer waits in To
  // check, unless Ipsy couldn't settle it: something is still missing, or a detail filled in from elsewhere (the calendar,
  // the flight board) is one the email doesn't state. f: what Ipsy read from the email. True when it came out of To check.
  const SAID = { time: ['depTime'], arr: ['arrTime'], date: ['date', 'pickupDate'], dropoff: ['returnDate'] };
  function settle(b, f) {
    if (!b.guess || !startOf(b) || P.missingFields(b).length) return false;
    const said = k => (SAID[k] || [k]).some(n => typeof f[n] === 'string' && f[n] !== '');
    if (Object.entries(b.filled || {}).some(([k, src]) => src !== 'ai' && !said(k))) return false;
    b.guess = false;
    return true;
  }
  // The newest email in this Gmail about a booking: the newest that names its confirmation code since the one it came
  // from (a schedule change, new dates), or that one. Never an email of a Private booking.
  async function newestId(b) {
    const src = b.source, hidden = new Set(bookings.filter(x => x.private && x.source).flatMap(x => [x.source.msgId, x.source.threadId]).filter(Boolean));
    if (/^[A-Z0-9]{5,}$/i.test(b.conf || '')) {
      try {
        const r = await gmail('/messages', { q: '"' + b.conf + '"' + (src.date ? ' after:' + Math.floor(src.date / 1000) : ''), maxResults: 5 });
        const m = (r && r.messages || []).find(x => !hidden.has(x.id) && !hidden.has(x.threadId));
        if (m) return m.id;
      } catch (e) { if (e instanceof AuthError) throw e; }
    }
    return src.msgId;
  }
  async function newestMail(b, id) {
    id = id || await newestId(b);
    const msg = await gmail('/messages/' + id, { format: 'full' });
    const { html, text } = bodies(msg.payload);
    return { id, threadId: msg.threadId || '', text: P.htmlToText(html) || text || '', subject: header(msg, 'subject'), from: header(msg, 'from'), date: +msg.internalDate || Date.now() };
  }
  function checkTrip(id) {
    const g = tripById(id);
    if (g) return checkBookings(g.items.filter(checkable));
  }
  // Bookings read again against their newest emails (the core of Have Ipsy check, and of Ipsy's own check below): what
  // changed ({id, before, after} for Undo), a line for each, emails read, and why it stopped early ('' if it didn't).
  // Every email read for a booking is remembered (K.verified, booking id : email id), so Ipsy's own check (quiet) sends
  // each one to Claude once; a press of Have Ipsy check reads them again. max: the most emails sent, each time (capped
  // says there were more). quiet: no Face ID prompt (the session it has, or it stops). Email addresses, phone, card and
  // account numbers stay on the phone (home/redact.js), as everywhere Claude reads an email.
  async function verifyPass(list, { quiet, max = 8 } = {}) {
    const out = { changes: [], said: [], read: 0, cancelled: 0, cleared: 0, flagged: 0, stop: '', until: '', capped: false };
    const seen = new Set(ls.json(K.verified, [])), sent = new Set();
    try {
      for (const b of list) {
        let id;
        try { id = await newestId(b); } catch (e) { if (e instanceof AuthError) throw e; continue; }
        const tag = b.id + ':' + id;
        if (quiet && seen.has(tag)) continue;
        if (sent.size >= max) { out.capped = true; break; }
        let m;
        try { m = await newestMail(b, id); } catch (e) { if (e instanceof AuthError) throw e; continue; }
        if (m.text.length < 40) { seen.add(tag); continue; }
        const M = (window.AllisonOS && AllisonOS.redact ? AllisonOS.redact.make() : { hide: x => x, show: x => x });
        const init = { method: 'POST', headers: { 'X-Travel': '1', 'Content-Type': 'application/json' }, cache: 'no-store',
          body: JSON.stringify({ check: true, type: b.type, missing: CHECK_ASK[b.type], known: onFile(b), text: M.hide(m.text.slice(0, 8000)), subject: M.hide(m.subject), emailDate: new Date(m.date).toISOString() }) };
        sent.add(tag);
        let d = null;
        try {
          const res = await aosFetch(API + 'extract', init, quiet);    // quiet: a 401 stops it, never a Face ID prompt
          if (quiet && res.status === 401) { out.stop = 'signin'; break; }
          d = await res.json();
        } catch { out.stop = 'offline'; break; }
        if (d && d.error === 'no-key') { aiAvail = false; out.stop = 'no-key'; break; }
        if (d && (d.error === 'limit' || d.error === 'signin' || d.error === 'ai-budget')) { out.stop = d.error; out.until = d.until; break; }
        seen.add(tag);
        if (!d || !d.ok) continue;
        out.read++; noteModel('check', d.model);
        const cur = bookings.find(x => x.id === b.id);
        if (!cur || cur.edited) continue;                     // edited while Ipsy was reading: yours wins
        const before = JSON.parse(JSON.stringify(cur)), f = M.show(d.fields || {});
        const ch = applyCheck(cur, f), settled = settle(cur, f);    // read and put right: out of To check, unless Ipsy couldn't settle it
        if (!ch.length) { if (settled) out.cleared++; continue; }
        if (cur.guess) out.flagged++;
        // read from a newer email: the booking follows it, so the older one, read again, doesn't put the old details back
        if (m.id !== (cur.source && cur.source.msgId) && m.date >= when(cur)) cur.source = { msgId: m.id, threadId: m.threadId, subject: m.subject.slice(0, 200), from: m.from, date: m.date };
        if (ch.includes('cancelled')) out.cancelled++;
        out.changes.push({ id: cur.id, before, after: sameAs(cur) });
        out.said.push(titleOf(cur) + ': ' + (ch.includes('cancelled') ? 'cancelled' : ch.slice(0, 4).join(', ')));
      }
    } finally {
      ls.set(K.verified, JSON.stringify([...seen].slice(-500)));
      if (out.changes.length || out.cleared) { save(); smartSoon(); }
    }
    return out;
  }
  // The same for any bookings: a trip's (above), or what's waiting in To check (render). Eight at most, each time.
  async function checkBookings(all) {
    if (st.aiBusy) return;
    if (!getToken()) { toast('Connect Gmail first, so Travel can read the emails.'); return; }
    st.aiBusy = true; render();
    if (ipsy) ipsy.working(true);
    const list = all.slice(0, 8), mine2 = list.filter(b => !b.edited);
    try {
      if (aiAvail === null) await pingLive();
      if (!aiAvail) { toast('AI isn’t set up on this copy of the site.'); return; }
      const { changes, said, read, cancelled, flagged, stop, until } = await verifyPass(mine2);
      const undo = changes.length ? undoChanges(changes) : null;
      if (undo && ipsy) ipsy.change('Updated ' + said.join('; ') + '.' + (flagged ? ' Still in To check.' : ''), undo);
      const bits = [];
      if (changes.length) bits.push('Ipsy updated ' + plural(changes.length, 'booking') + (cancelled ? ' (' + cancelled + ' cancelled)' : '') + '.' + (flagged ? ' ' + (flagged === changes.length ? (flagged === 1 ? 'It’s' : 'They’re') : flagged) + ' still in To check.' : ''));
      else if (read) bits.push('Ipsy read ' + plural(read, 'email') + '. Everything matches.');
      if (stop === 'limit') bits.push('That’s enough AI for today. Try again tomorrow.');
      else if (stop === 'ai-budget') bits.push(AllisonOS.budgetSay(until));
      else if (stop === 'signin') bits.push('Sign in with Face ID in aOS to use Ipsy.');
      else if (stop === 'offline') bits.push('Couldn’t reach Ipsy. Try again in a moment.');
      else if (!read && !changes.length && mine2.length) bits.push('Ipsy couldn’t read the emails just now.');
      if (list.length > mine2.length) bits.push(plural(list.length - mine2.length, 'booking') + ' you edited stay' + (list.length - mine2.length === 1 ? 's' : '') + ' as you typed.');
      toast(bits.join(' ') || 'Nothing to check.', undo, undo ? 6000 : 0);
    } catch (e) {
      toast(e instanceof AuthError ? 'Gmail needs you to sign in again.' : 'Couldn’t check just now. Try again in a moment.');
    } finally { st.aiBusy = false; if (ipsy) ipsy.working(false); render(); }
  }
  // Ipsy checks by itself: after Travel reads Gmail, opens or you change a booking (smartPass, once the calendar and the
  // flight board have had their go), every upcoming booking still missing something that came from an email is
  // checked once per email, at most 10 at a time, quietly, the way Have Ipsy check does. On with Settings > Smart help >
  // Ipsy fills in what's missing (the one switch for Ipsy's checks, this phone's own). A booking it completes goes to Upcoming; one still missing something waits in To check; Undo in Ipsy's chat.
  let autoBusy = false, signinSaid = false;
  async function ipsyAutoCheck() { updating('check', true); try { await ipsyAutoCheckNow(); } finally { updating('check', false); } ipsyVerify(); }
  async function ipsyAutoCheckNow() {
    if (!ipsy || autoBusy || st.aiBusy || st.scanning || !aiOn() || window.__travelNoAuto) return;   // __travelNoAuto: tests only
    if (!getToken() && !(await renewKept())) return;   // kept signed in: a new hour from aOS's server
    if (autoBusy || st.aiBusy || st.scanning) return;
    const tried = new Set(ls.json(K.ipsyTried, [])), tag = b => b.id + ':' + b.source.msgId;
    const todo = bookings.filter(b => !b.private && myMail(b) && !b.edited && b.status !== 'cancelled' && !b.ride && !staleUndated(b)
      && !(startOf(b) && isPast(b)) && P.missingFields(b).length && !tried.has(tag(b))).slice(0, 10);
    if (!todo.length) return;
    if (aiAvail === null) await pingLive(true);
    if (!aiAvail) return;
    autoBusy = true; ipsy.working(true);
    let r = null, stop = '';
    try {
      const { queue } = await mailQueue(todo);
      r = await aiPass(queue, true);
      stop = r.stop;
    } catch (e) { stop = e instanceof AuthError ? 'auth' : 'error'; }
    if (r) {
      // looked at: marked tried. Stopped early (no sign-in, offline, the limit): the rest waits for next time.
      todo.forEach(b => { if (!stop || r.done.has(b.id)) tried.add(tag(b)); });
      ls.set(K.ipsyTried, JSON.stringify([...tried].slice(-500)));
    }
    autoBusy = false; ipsy.working(false); render();
    if (r && r.changes.length) {
      ipsy.change(filledLine(r), undoChanges(r.changes));
      const n = r.changes.length, rest = n - r.complete;
      ipsy.hint('I filled in ' + plural(r.filled, 'detail') + ' on ' + plural(n, 'booking') + '. ' + (!r.complete ? (n === 1 ? 'It’s' : 'They’re') + ' in To check for you to look over.'
        : !rest ? 'Nothing is missing now, so ' + (n === 1 ? 'it’s' : 'they’re') + ' in Upcoming.' : r.complete + ' ' + (r.complete === 1 ? 'is' : 'are') + ' in Upcoming now; ' + plural(rest, 'booking') + ' still missing something ' + (rest === 1 ? 'is' : 'are') + ' in To check.'));
    } else if (r && r.done.size) ipsy.note('Checked ' + plural(r.done.size, 'booking') + ' missing details: ' + (r.done.size === 1 ? 'its email doesn’t' : 'their emails don’t') + ' say any more.');
    else if (stop === 'signin' && !signinSaid) { signinSaid = true; ipsy.hint('Sign in with Face ID in aOS and I can fill in what your bookings are missing.'); }
    else if (stop === 'ai-budget') ipsy.hint(AllisonOS.budgetSay(r.until));
  }
  // Ipsy keeps upcoming bookings up to date by itself: each time Travel opens (once Gmail is read and what's missing is
  // filled in), every booking still to come that came from an email is checked against its newest email, the way Have
  // Ipsy check this trip does, but only when that email is one Ipsy hasn't read for it yet: a schedule change, new dates
  // or a cancellation lands with no press, and a booking is sent to Claude once per email. Soonest first, 8 at a time
  // (then the next 8); the Gmail look-ups at most every 20 minutes. Same switch as filling in (Settings > Ipsy fills in
  // what's missing). What changed is put right and leaves To check (unless something is still missing), with Undo in Ipsy's chat; a booking you edited stays as you typed it.
  let verifyBusy = false, verifyMore = false;
  async function ipsyVerify() { updating('verify', true); try { await ipsyVerifyNow(); } finally { updating('verify', false); } }
  async function ipsyVerifyNow() {
    if (!ipsy || verifyBusy || autoBusy || st.aiBusy || st.scanning || !aiOn() || window.__travelNoAuto || window.__travelNoVerify) return;   // tests only
    if (!getToken() && !(await renewKept())) return;   // kept signed in: a new hour from aOS's server
    if (verifyBusy || autoBusy || st.aiBusy || st.scanning) return;
    if (!verifyMore && Date.now() - +ls.get(K.verifyAt, 0) < 20 * 6e4) return;
    verifyMore = false;
    const t = s => String(s || '9999');
    const todo = bookings.filter(b => checkable(b) && !b.edited && !staleUndated(b)).sort((a, b) => t(startOf(a)).localeCompare(t(startOf(b))));
    if (!todo.length) { ls.set(K.verifyAt, String(Date.now())); return; }
    if (aiAvail === null) await pingLive(true);
    if (!aiAvail) return;
    verifyBusy = true; ipsy.working(true);
    let r = null;
    try { r = await verifyPass(todo, { quiet: true }); } catch (e) { r = null; }
    verifyBusy = false; ipsy.working(false); render();
    if (r && r.capped && !r.stop) { verifyMore = true; setTimeout(ipsyVerify, 1500); }   // more waiting: the next 8, while Travel is open
    else ls.set(K.verifyAt, String(Date.now()));
    if (!r) return;
    if (r.changes.length) {
      ipsy.change('Updated ' + r.said.join('; ') + '.' + (r.flagged ? ' Still in To check.' : ''), undoChanges(r.changes));
      ipsy.hint('I checked your upcoming bookings against their newest emails and updated ' + plural(r.changes.length, 'booking') + (r.cancelled ? ' (' + r.cancelled + ' cancelled)' : '') + '.' + (r.flagged ? ' ' + plural(r.flagged, 'booking') + ' still ' + (r.flagged === 1 ? 'is' : 'are') + ' in To check.' : ''));
    } else if (r.read) ipsy.note('Checked ' + plural(r.read, 'upcoming booking') + ' against ' + (r.read === 1 ? 'its newest email' : 'their newest emails') + ': everything matches.');
    else if (r.stop === 'signin' && !signinSaid) { signinSaid = true; ipsy.hint('Sign in with Face ID in aOS and I can keep your bookings up to date.'); }
    else if (r.stop === 'ai-budget') ipsy.hint(AllisonOS.budgetSay(r.until));
  }
  // -- Changes Ipsy makes (ipsy-tools.js): "delete the Sheraton", "put the hotel in the San Diego trip", "add a dinner on the 16th" --
  // A short list of changes (set or clear a field, add a booking, delete, cancel or bring back, mark checked, join trips, take a
  // booking out of its trip, rename a trip), each checked here against what is in the app, and made the way the booking sheet
  // makes them: what is changed is yours (an email never overwrites it again), and a deleted booking stays deleted.
  const DT = /^20\d\d-\d\d-\d\d(?:T\d\d:\d\d)?$/, D8 = /^20\d\d-\d\d-\d\d$/, HM = /^\d\d:\d\d$/, CONFRE = /^[A-Za-z0-9]{0,12}$/;
  const tx = n => new RegExp('^.{0,' + n + '}$'), wd = (lo, hi) => new RegExp('^.{' + lo + ',' + hi + '}$');
  // Every field you can edit by hand, by kind, and the shape its value must have; an empty value clears it, except the ones in EDIT_NEEDED.
  const EDIT_FIELDS = {
    flight: { airlineCode: /^[A-Z0-9]{2}$/, flightNo: /^\d{1,4}[A-Z]?$/, from: /^[A-Z]{3}$/, to: /^[A-Z]{3}$/, dep: DT, arr: DT, terminal: tx(10), gate: tx(10), conf: CONFRE, seat: tx(8), traveller: tx(60), notes: tx(300) },
    hotel: { name: wd(2, 80), address: tx(140), city: tx(60), conf: CONFRE, checkIn: D8, checkInTime: HM, checkOut: D8, checkOutTime: HM, phone: tx(30), notes: tx(300) },
    car: { company: wd(2, 60), conf: CONFRE, pickupPlace: tx(120), pickup: DT, dropoff: DT, dropPlace: tx(120), carClass: tx(40), city: tx(60), notes: tx(300) },
    other: { title: wd(2, 80), place: tx(120), start: DT, end: DT, conf: CONFRE, notes: tx(300) },
  };
  const EDIT_NEEDED = { flight: ['dep', 'airlineCode', 'flightNo', 'from', 'to'], hotel: ['checkIn', 'name', 'checkOut'], car: ['pickup', 'company'], other: ['start', 'title'] };
  const EDIT_LABEL = { flightNo: 'flight number', airlineCode: 'airline', from: 'from', to: 'to', dep: 'departs', arr: 'arrives', terminal: 'terminal', gate: 'gate', conf: 'confirmation', seat: 'seat', traveller: 'traveler', notes: 'notes',
    name: 'name', address: 'address', city: 'city', checkIn: 'check-in', checkInTime: 'check-in time', checkOut: 'check-out', checkOutTime: 'check-out time', phone: 'phone',
    company: 'company', pickupPlace: 'pick-up place', pickup: 'pick-up', dropoff: 'drop-off', dropPlace: 'drop-off place', carClass: 'car', title: 'title', place: 'place', start: 'starts', end: 'ends' };
  const clipS = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
  // One field and value of a kind, normalised, or null when it is not allowed.
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   // a kind or field named like Object's own (constructor, __proto__) is not one of ours
  function checkField(kind, field, value) {
    const re = own(EDIT_FIELDS, kind) && own(EDIT_FIELDS[kind], field) && EDIT_FIELDS[kind][field];
    if (!re) return null;
    let v = clipS(value, 300);
    if (/^(airlineCode|from|to|conf)$/.test(field)) v = v.toUpperCase();
    if (v === '') return EDIT_NEEDED[kind].includes(field) ? null : { field, value: '' };
    return re.test(v) ? { field, value: v } : null;
  }
  // One proposed change, or null when it does not check out against what is here.
  function checkEdit(o, tids = new Set()) {
    if (!o || typeof o !== 'object') return null;
    const id = clipS(o.id, 48), b = bookings.find(x => x.id === id);
    if (o.op === 'set') { const f = b && checkField(b.type, clipS(o.field, 20), o.value); return f ? { op: 'set', id, field: f.field, value: f.value } : null; }
    if (o.op === 'add') {
      const kind = clipS(o.kind, 10);
      if (!own(EDIT_FIELDS, kind) || !Array.isArray(o.pairs)) return null;
      const fields = {};
      for (const p of o.pairs.slice(0, 20)) { const f = p && checkField(kind, clipS(p.field, 20), p.value); if (!f) return null; if (f.value) fields[f.field] = f.value; }
      return EDIT_NEEDED[kind].every(k => fields[k]) ? { op: 'add', kind, pairs: Object.entries(fields).map(([field, value]) => ({ field, value })) } : null;
    }
    if (o.op === 'delete' || o.op === 'check') return b ? { op: o.op, id } : null;
    if (o.op === 'status') { const v = clipS(o.value, 12); return b && (v === 'cancelled' || v === 'confirmed') ? { op: 'status', id, value: v } : null; }
    // a booking's trip: auto (grouped by its dates), own (a trip of its own) or a trip's id (or the id of a booking in it)
    if (o.op === 'pin') { const to = clipS(o.to, 60), g = to !== 'auto' && to !== 'own' && tripById(to); return b && startOf(b) && (to === 'auto' || to === 'own' || g) ? { op: 'pin', id, to: g ? g.id : to } : null; }
    if (o.op === 'rename') { const name = clipS(o.name, 60); return tids.has(id) && name.length >= 2 ? { op: 'rename', id, name } : null; }
    return null;
  }
  const dayWords = v => v ? (String(v).length > 10 ? v.replace('T', ' ') : v) : 'nothing';
  // A day alone keeps the time the booking has.
  const keepTime = (field, value, old) => /^(dep|arr|pickup|dropoff|start|end)$/.test(field) && value.length === 10 && String(old).length > 10 ? value + String(old).slice(10) : value;
  function setField(b, field, value) {
    value = keepTime(field, value, b[field] || '');
    b[field] = value; b.edited = true; b.guess = false; delete b.filled;
    if (field === 'dep' || field === 'arr' || field === 'pickup' || field === 'dropoff') delete b[field + 'Iso'];
    if (field === 'dep') delete b.depTime;
    if (field === 'airlineCode') b.airline = P.AIRLINES[value] || b.airline || '';
    if (field === 'from') b.fromName = P.AIRPORTS[value] || '';
    if (field === 'to') b.toName = P.AIRPORTS[value] || '';
    if (b.type === 'flight') delete live[b.id];
  }
  function newBooking(kind, pairs) {
    const b = { type: kind, status: 'confirmed', guess: false, conf: '', notes: '', edited: true, created: Date.now() };
    pairs.forEach(p => setField(b, p.field, p.value));
    b.id = P.idFor(b);
    if (bookings.some(x => x.id === b.id)) b.id += '-' + Date.now().toString(36);
    return b;
  }
  // Pins (groupTrips): puts booking b in a trip whatever its dates (to: a trip's id), in a trip of its own ('own'), or back
  // with the bookings close to it in time ('auto'). Pinning it to a trip that is grouped by dates pins all of that trip
  // with it, as it is, so the trip stays together (and keeps its name) whatever else is near it in time. A named trip it
  // leaves keeps its name. touch and touchName note what is about to change, for Undo. Returns whether anything changed.
  const newPin = () => 'pin-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function pinTo(b, to, touch = () => {}, touchName = () => {}) {
    const from = tripById(b.id), target = to === 'auto' || to === 'own' ? null : tripById(to);
    if (to !== 'auto' && to !== 'own' && !target) return false;
    if (to === 'auto' ? !b.trip && !b.tripWith && !b.tripApart : to === 'own' ? from && from.pin && from.items.length === 1 : from && from.pin && from.id === target.id) return false;
    const stays = from && from.name !== from.auto && from.items.find(x => x.id !== b.id && !x.ride);
    const was = stays ? { name: from.name, other: stays.id } : null;
    const put = (x, pin) => { touch(x); if (pin) x.trip = pin; else delete x.trip; delete x.tripWith; delete x.tripApart; };
    let pin = to === 'auto' ? '' : to === 'own' ? newPin() : target.pin;
    if (target && !pin) { pin = newPin(); target.items.forEach(x => put(x, pin)); }
    put(b, pin);
    // A name stays with its trip: the one picked keeps the name it was picked by, and the trip it left keeps its own (its
    // first booking, which a name given by hand was kept under, may be another one now).
    const keepName = (g, name) => {
      if (!g || g.name === name || trips.some(t => t.id === g.id)) return;
      touchName(g.id); trips.push({ id: g.id, name, ...(g.items.every(x => x.only && mine(x)) ? { only: true } : {}) });
    };
    if (target) keepName(tripById(b.id), target.name);
    if (was) keepName(tripById(was.other), was.name);
    return true;
  }
  // A change in words, for Ipsy's chat (worked out before it is made).
  function editText(o) {
    const b = bookings.find(x => x.id === o.id);
    const nm = x => titleOf(x) + (startOf(x) ? ' (' + startOf(x).slice(0, 10) + ')' : '');
    if (o.op === 'set') return 'Changed ' + titleOf(b) + ': ' + EDIT_LABEL[o.field] + ' from ' + dayWords(b[o.field]) + ' to ' + dayWords(keepTime(o.field, o.value, b[o.field] || ''));
    if (o.op === 'add') { const t = { type: o.kind }; o.pairs.forEach(p => { t[p.field] = p.value; }); return 'Added ' + nm(t) + (t.checkOut ? ' to ' + t.checkOut : ''); }
    if (o.op === 'delete') return 'Deleted ' + nm(b);
    if (o.op === 'status') return (o.value === 'cancelled' ? 'Marked ' + nm(b) + ' as canceled' : 'Brought back ' + nm(b));
    if (o.op === 'check') return 'Marked ' + titleOf(b) + ' as checked';
    if (o.op === 'pin') {
      if (o.to === 'own') return 'Took ' + titleOf(b) + ' out of its trip, into a trip of its own';
      if (o.to === 'auto') return 'Grouped ' + titleOf(b) + ' by its dates again';
      const g = tripById(o.to);
      return 'Put ' + titleOf(b) + ' in the trip ' + (g ? g.name : '');
    }
    const g = tripById(o.id);
    return 'Renamed the trip' + (g ? ' “' + g.name + '”' : '') + ' to “' + o.name + '”';
  }
  // Makes changes that checked out (checkEdit). Returns how many, the ids of bookings it added, and an undo that puts back just
  // the bookings and trip names these changes touched (Ipsy shows each change in its chat with Undo).
  function applyEdits(ops) {
    const copy = x => JSON.parse(JSON.stringify(x));
    const before = new Map(), names = new Map(), added = [], gone = [];
    const touch = b => { if (!before.has(b.id)) before.set(b.id, copy(b)); };
    const touchName = id => { if (!names.has(id)) { const cur = trips.find(t => t.id === id); names.set(id, cur ? copy(cur) : null); } };
    let n = 0;
    for (const o of ops) {
      const b = o.op === 'add' || o.op === 'rename' ? null : bookings.find(x => x.id === o.id);
      if (b) touch(b);
      if (o.op === 'add') { const nb = newBooking(o.kind, o.pairs); bookings.push(nb); added.push(nb.id); n++; }
      else if (o.op === 'set' && b) { setField(b, o.field, o.value); n++; }
      else if (o.op === 'delete' && b) { bookings = bookings.filter(x => x !== b); gone.push(b); n++; }
      else if (o.op === 'status' && b) { b.status = o.value; b.edited = true; n++; }
      else if (o.op === 'check' && b) { b.guess = false; b.checked = true; delete b.filled; n++; }
      else if (o.op === 'pin' && b) { if (pinTo(b, o.to, touch, touchName)) n++; }
      else if (o.op === 'rename') {
        const g = tripById(o.id);
        if (g) {
          const cur = trips.find(t => t.id === g.id);
          touchName(g.id);
          if (cur) cur.name = o.name; else trips.push({ id: g.id, name: o.name });
          n++;
        }
      }
    }
    save(); smartSoon(); gone.forEach(dropFromCalendar); render(); refreshOpen();
    const undo = () => {
      bookings = bookings.filter(x => !added.includes(x.id));
      before.forEach((was, id) => {
        const i = bookings.findIndex(x => x.id === id), b = copy(was);
        // the calendar as it is now: one taken out of it (deleted or canceled) is written to it again on the next sync
        if (i >= 0 && bookings[i].calSig) b.calSig = bookings[i].calSig; else delete b.calSig;
        if (i >= 0) bookings[i] = b; else bookings.push(b);
      });
      names.forEach((was, id) => { trips = trips.filter(t => t.id !== id); if (was) trips.push(was); });
      save(); smartSoon(); render(); refreshOpen();
    };
    return { n, added, undo };
  }
  // The booking sheet edits its own copy: after a change made from the chat, it shows the booking as it is now (or
  // closes, if it was deleted), so closing it can't write the old copy back.
  function refreshOpen() {
    if ($('bkSheet').hidden || !st.booking || st.isNew) return;
    const b = bookings.find(x => x.id === st.booking.id);
    if (b) { st.booking = JSON.parse(JSON.stringify(b)); renderBooking(); }
    else { st.booking = null; closeSheet('bkSheet'); }
  }

  // A flight with an airline, the airports, the day and the time but no number: the airport's departure board has it.
  async function findNumbers() {
    if (findAvail === null && liveAvail === null) await pingLive(true);
    if (!findAvail) return;
    const use = aiUse();
    let changed = false;
    for (const b of bookings) {
      if (b.type !== 'flight' || b.flightNo || b.status === 'cancelled' || b.edited || b.ride || !b.airlineCode || !b.from || !b.to || String(b.dep || '').length < 16 || isPast(b)) continue;
      const tried = 'find:' + b.id + ':' + b.dep;
      if (use.tried[tried]) continue;
      if (use.find >= FIND_A_MONTH) break;
      use.tried[tried] = Date.now(); use.find++; aiSave(use);
      try {
        const d = await boardData({ airline: b.airlineCode, from: b.from, to: b.to, date: b.dep.slice(0, 10), time: b.dep.slice(11, 16) }, true);
        if (d && d.error === 'signin') { delete use.tried[tried]; use.find--; aiSave(use); break; }   // signed out: not counted, asked again signed in
        if (d && d.error === 'no-key') { findAvail = false; break; }
        if (d && d.error === 'limit') break;
        if (d && d.ok && d.candidates && d.candidates.length === 1 && /^\d{1,4}[A-Z]?$/.test(d.candidates[0].number)) { b.flightNo = d.candidates[0].number; fill(b, 'flightNo', 'board'); changed = true; }
      } catch {}
    }
    if (changed) { save(); render(); }
  }
  // After a read of Gmail, when the app opens, and after an edit: the cheap steps first.
  let smartBusy = false;
  async function smartPass() { updating('smart', true); try { await smartPassNow(); } finally { updating('smart', false); } }
  async function smartPassNow() {
    if (smartBusy) return;
    smartBusy = true;
    try {
      ls.set(K.smartAt, String(Date.now()));
      await syncCalendar();
      await findNumbers();
    } catch {} finally { smartBusy = false; }
    ipsyAutoCheck();                // last: what the calendar and the flight board fill in isn't asked of Claude
  }
  let calTimer = 0;
  const smartSoon = () => { clearTimeout(calTimer); calTimer = setTimeout(() => smartPass(), 3000); };

  // ---------------------------------------------------------------------
  // Explore
  // ---------------------------------------------------------------------
  const ex = Object.assign({ from: '', to: '', out: '', back: '' }, ls.json(K.explore, {}));
  function renderExplore() {
    $('exFrom').value = ex.from || homeAirport || ''; $('exTo').value = ex.to; $('exOut').value = ex.out; $('exBack').value = ex.back;
    drawLinks();
  }
  function drawLinks() {
    const from = $('exFrom').value.trim(), to = $('exTo').value.trim(), out = $('exOut').value, back = $('exBack').value;
    Object.assign(ex, { from, to, out, back }); ls.set(K.explore, JSON.stringify(ex));
    const where = placeWords(to) || 'anywhere', when = out ? fmtRange(out, back || out) : 'any dates';
    $('exLinks').innerHTML = linkRow(LINKS.googleFlights(from, to, out, back), 'Google Flights', (from || 'From anywhere') + ' → ' + (to || 'anywhere') + ' · ' + when, I.flight)
      + linkRow(LINKS.googleHotels(placeWords(to), out, back), 'Google Hotels', where + ' · ' + when, I.hotel)
      + linkRow(LINKS.marriott(placeWords(to), out, back), 'Marriott', where + ' · ' + when, I.hotel)
      + linkRow(LINKS.kayakCars(to || '', out, back), 'Rental cars (Kayak)', where + ' · ' + when, I.car)
      + linkRow(LINKS.national(), 'National Car Rental', 'Opens nationalcar.com', I.car);
  }
  ['exFrom', 'exTo', 'exOut', 'exBack'].forEach(id => $(id).addEventListener('input', drawLinks));
  $('exSwap').onclick = () => { const a = $('exFrom').value; $('exFrom').value = $('exTo').value; $('exTo').value = a; drawLinks(); };
  $('exForm').onsubmit = e => e.preventDefault();

  // ---------------------------------------------------------------------
  // Tabs
  // ---------------------------------------------------------------------
  function setTab(t) {
    if (st.tab !== t) window.scrollTo(0, 0);
    st.tab = t; ls.set(K.tab, t);
    $('tripsView').hidden = t !== 'trips';
    $('exploreView').hidden = t !== 'explore';
    document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    slideTabs();
    if (t === 'trips') slideWhen();   // hidden until now, so not measured
    if (t === 'explore') renderExplore(); else animateIn($('list'));
  }
  document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

  // ---------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------
  function scanSummary() {
    const i = ls.json(K.scanInfo, null);
    if (!i) return 'Nothing yet';
    return i.ok ? 'Last look ' + ago(i.at) + ': ' + plural(i.read, 'email') + ' read, ' + plural(i.found, 'booking') + ' found' + (i.failed ? ', ' + i.failed + ' not downloaded' : '') + (i.more ? ', ' + i.more + ' more to read' : '')
      : 'Last look ' + ago(i.at) + ' stopped: ' + (i.err || 'something went wrong');
  }
  function openLog() {
    const list = ls.json(K.scanLog, []), i = ls.json(K.scanInfo, null);
    let h = '';
    if (!list.length) h = '<div class="box glass"><span class="hint" style="margin:0">No emails read yet.</span></div>';
    else h = '<div class="rgroup glass">' + list.map(e => '<div class="logrow"><div class="lgt" translate="no"><b>' + esc(e.subj || '(no subject)') + '</b><span>' + esc([e.from, e.at ? new Date(e.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ')) + '</span></div><span class="lgo' + (/^(no booking|couldn)/.test(e.out || '') ? ' no' : '') + '">' + esc(e.out || '') + '</span></div>').join('') + '</div>';
    $('lgBody').innerHTML = h;
    $('lgHint').textContent = i ? plural(i.listed, 'email') + ' matched Travel’s search in the last look.' : '';
    $('lgHint').hidden = !i;
    closeSheet('setSheet'); openSheet('logSheet');
  }
  // Settings, as in every app (../home/settings.js): Design · Trips · Connected accounts · Ipsy · Your data
  function renderSettings() {
    const S = AllisonOS.settings, own = ownToken(), viaMail = !own && sameAccount() && mailToken(), ever = ls.get(K.token + '.ever', '');
    const me = ls.get(K.me, ''), last = +ls.get(K.lastScan, 0), n = lookupsThisMonth();
    const PV = window.AllisonOS && window.AllisonOS.ipsy && window.AllisonOS.ipsy.privacy;
    const ml = aiOn() && aiAvail !== false ? modelsLine() : '';
    const gmail = own || viaMail || ever ? [
      S.info({ id: 'stGmailWho', title: 'Gmail', sub: own || keptUntil() || viaMail ? (me || (viaMail && !keptUntil() ? 'Mail’s sign-in' : 'Signed in')) + ', read-only' + (keptUntil() ? ', signed in until ' + keptUntil() : '') + '.' : (me ? me + ': s' : 'S') + 'igned out; Check now signs in again.' }),
      S.action({ id: 'stScan', icon: 'refresh', title: 'Check now', sub: last ? 'Last checked ' + ago(last) + '.' : 'Not checked yet.' }),
      S.nav({ id: 'stLog', title: 'What Travel read', sub: scanSummary() }),
      S.action({ id: 'stRescan', icon: 'refresh', title: 'Read the last year again', sub: 'Bookings you edited, checked or deleted stay as they are.' }),
      own || ever ? S.danger({ id: 'stOut', icon: 'out', title: 'Disconnect Gmail' }) : '',
    ] : [S.action({ id: 'stIn', icon: 'mail', title: 'Connect Gmail', sub: 'Read-only: Travel can’t change or send anything.' })];
    $('stBody').innerHTML = (window.aosDesign ? S.section('Design', S.raw(aosDesign.picker(), { id: 'stDesign' })) : '')
      + S.section('Trips', [
        S.toggle({ id: 'stCalOpt', title: 'Family calendar', sub: calAvail === false ? 'Not available on this copy of the site.' : 'Shares bookings with the Family calendar, both ways.', on: calOn() && calAvail !== false, disabled: calAvail === false }),
        S.info({ id: 'stLive', title: 'Live flight status', sub: liveAvail === true ? 'Working: ' + plural(n, 'lookup') + ' this month, of ' + LOOKUPS_A_MONTH + '.' : liveAvail === false ? 'Not available on this copy of the site.' : 'Checking…' }),
      ])
      + S.section('Connected accounts', gmail, { id: 'stGmail', open: !getToken(), hint: viaMail ? 'Using Mail’s sign-in from this browser.' : '' })
      + S.section('AI helper', [
        S.claude('travel'),
        S.toggle({ id: 'stAiOpt', title: 'Ipsy fills in what’s missing', sub: aiAvail === false ? 'Not set up on this copy of the site.' : 'Completes new bookings from their emails and checks upcoming ones against their newest emails, each time Travel opens, on this phone.', on: aiOn() && aiAvail !== false, disabled: aiAvail === false || !claudeOn() }),
        PV ? S.toggle({ id: 'stIpsyGmailOpt', title: 'Ipsy can search Gmail', sub: 'Lets Ipsy search and read your email in chats.', on: PV.gmail('travel') }) : '',
      ], { hint: ml, hintId: 'stModels' })
      + S.section('Your data', [
        S.action({ id: 'stExport', icon: 'upload', title: 'Back up everything', sub: 'One file with every booking.' }),
        S.action({ id: 'stImport', icon: 'download', title: 'Import a backup', sub: 'Adds what isn’t here already.' }),
      ]);
    if (window.aosDesign) aosDesign.bind($('stDesign'));
  }
  function openSettings() {
    renderSettings(); openSheet('setSheet');
    if (liveAvail === null) pingLive(true).then(renderSettings);
  }
  // quiet (on open, Settings, the passes that run by themselves): signed out, nothing is asked and nothing is decided
  // (the answer stays unknown, so a tap asks again); a tap's ping asks for Face ID
  async function pingLive(quiet) {
    try {
      const r = await aosFetch(API + 'ping', { headers: { 'X-Travel': '1' }, cache: 'no-store' }, quiet);
      if (r.status === 401) return;
      const d = await r.json();
      liveAvail = !!d.status; aiAvail = !!d.ai; findAvail = !!d.find; aiModels = d.models && d.models.check ? d.models : null;
    } catch { liveAvail = false; aiAvail = false; findAvail = false; }
  }
  $('setBtn').onclick = openSettings;
  addEventListener('aos:claude', () => { renderSettings(); render(); });   // Use Claude in Travel turned (home/settings.js)
  $('stBody').addEventListener('click', e => {
    const b = e.target.closest('button[id]'); if (!b || b.disabled) return;
    const id = b.id;
    if (id === 'stCalOpt') { ls.set(K.calOn, calOn() ? '0' : '1'); renderSettings(); if (calOn()) smartSoon(); }
    else if (id === 'stAiOpt') { const on = !aiOn(); ls.set(K.aiOn, on ? '1' : '0'); renderSettings(); render(); if (on) { ls.del(K.ipsyTried); ipsyAutoCheck(); } }
    else if (id === 'stIpsyGmailOpt') { const PV = window.AllisonOS.ipsy.privacy; PV.gmail('travel', !PV.gmail('travel')); renderSettings(); }
    else if (id === 'stIn') signIn({ choose: true });
    else if (id === 'stScan') { closeSheet('setSheet'); scan({ loud: true }); }
    else if (id === 'stLog') openLog();
    else if (id === 'stRescan') {
      // Start over: bookings read from email (and not edited or checked by
      // you) are made again as their emails are read again, so an improved reader replaces its
      // old mistakes. Anything not found again goes, on both phones.
      // Only those whose email was read on this phone (as when the reader changes, in scan), and none past the 90 days.
      if (st.scanning) return;
      reviveFrom(bookings.filter(b => b.source && b.source.msgId && seen.has(b.source.msgId) && !isOld(b) && !b.edited && !b.checked));
      closeSheet('setSheet'); scan({ loud: true });
    }
    else if (id === 'stOut') { if (AllisonOS.settings.armed(b, 'Tap again to disconnect')) signOut(); }
    else if (id === 'stExport') exportBackup();
    else if (id === 'stImport') $('stFile').click();
  });
  async function exportBackup() {
    const file = new File([JSON.stringify({ app: 'allison-travel', v: 1, kind: 'backup', saved: new Date().toISOString(), bookings, trips }, null, 2)], 'travel-backup-' + todayStr() + '.json', { type: 'application/json' });
    const r = await shareOut(file, 'Travel backup');
    toast({ shared: 'Backup saved', downloaded: 'Backup saved to Downloads', cancelled: 'Backup canceled' }[r] || 'Couldn’t save the backup');
  }
  $('stFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch { toast('That file isn’t a Travel backup.'); return; }
    if (!data || data.app !== 'allison-travel' || !Array.isArray(data.bookings)) { toast('That file isn’t a Travel backup.'); return; }
    const have = new Set(bookings.map(b => b.id));
    const ok = b => b && typeof b.id === 'string' && /^(flight|hotel|car|other)$/.test(b.type);
    const add = data.bookings.filter(b => ok(b) && !have.has(b.id));
    bookings.push(...add);
    (data.trips || []).forEach(t => { if (t && typeof t.id === 'string' && typeof t.name === 'string' && !trips.some(x => x.id === t.id)) trips.push(t); });
    save(); render(); closeSheet('setSheet');
    toast('Restored ' + plural(add.length, 'booking'));
  });

  // ---------------------------------------------------------------------
  // The family's Google Sheet: the record of everyone's trips, each booking
  // and trip name marked with whose it is, and shared with the family unless
  // its own person made it Just me (aOS/SHEETS.md, family mode). This phone
  // keeps a working copy: every booking still to come, the last 90 days of
  // the rest, and every trip name; older trips come from the Sheet when you
  // look back (Past). Syncs go through aOS (../home/sheet.js,
  // functions/sheet/api), signed in, so the phone holds no Sheet link or
  // phrase, and never gets anyone else's Just me bookings.
  // ---------------------------------------------------------------------
  const APP = 'allison-travel-sync';
  const SH = () => window.AllisonOS && AllisonOS.sheet;
  // errShown: a quiet sync shows one toast a session at most, for a real error (aOS sets the Sheet up, so not
  // for 'signin' or 'no-sheet').
  let syncing = false, syncAgain = false, syncTimer = null, syncState = 'idle', syncErr = '', errShown = false;
  // Synced with the family Sheet at least once: from then on the phone keeps 90 days of past trips.
  let synced = ls.get(K.family, '') === '1';
  const KEEP_DAYS = 90;
  const olderIds = new Set();   // past bookings fetched from the Sheet to look back (until the next tidy-up)
  const pruneFrom = () => synced ? P.addDays(todayStr(), -(KEEP_DAYS - 1)) : null;
  const endDay = b => String(endOf(b) || '').slice(0, 10);
  // A booking that ended before the 90 days (one with no date yet never has): kept in the Sheet, not here.
  const isOld = b => { const f = pruneFrom(); return !!f && !!startOf(b) && endDay(b) < f; };
  const keepHere = b => !isOld(b) || olderIds.has(b.id);
  function prune() {
    if (!pruneFrom()) return;
    const n = bookings.length;
    bookings = bookings.filter(b => { if (keepHere(b)) return true; shadow.delete('bookings:' + b.id); return false; });   // no grave: the Sheet keeps it
    if (bookings.length !== n) persist();
  }
  const SYNC_ERRORS = {
    signin: 'Sign in to sync with the family’s Google Sheet. Until then, Travel keeps everything on this phone.',
    'no-sheet': 'The family’s Travel Sheet isn’t set up yet. The owner sets it up in aOS: Account → Google Sheets.',
    'wrong-secret': 'aOS’s phrase for the Travel Sheet doesn’t match its script any more. The owner updates it in aOS: Account → Google Sheets.',
    'old-script': 'The Travel Sheet is still on its old script. The owner pastes in the new one and deploys a new version (aOS/SHEETS.md).',
    'secret-not-set': 'The Travel Sheet’s script still says SECRET = ‘CHANGE-ME’. The owner changes it and deploys a new version.',
    busy: 'The Sheet was busy. Trying again shortly.',
    offline: 'Offline. Changes will sync when you’re back online.',
    'sheet-unreachable': 'Couldn’t reach the Sheet. Trying again later.',
    'not-json': 'The Sheet didn’t answer as expected. Trying again later.',
  };
  // The link and phrase this phone used to keep (before aOS kept them): on the owner's phone they go
  // to aOS once (it keeps them from then on); on every phone, once aOS has them, they're forgotten here.
  async function handOver() {
    const old = ls.json(K.sync, null) || await keep.get('sync');
    if (!old || !old.secret || !SH() || !signedIn()) return;
    if (await SH().adopt('travel', old)) { ls.del(K.sync); keep.set('sync', null); }
  }
  // sent: each item's change time as this sync sent it. What changed here since goes with the next sync; what was sent
  // and isn't in the answer (an id that is someone else's Just me booking) isn't sent again and again.
  function applyRemote(res, sent) {
    Object.keys(res.graves || {}).forEach(k => { const t = +res.graves[k] || 0; if ((graves[k] || 0) < t) graves[k] = t; });
    if (res.by) ls.set(K.who, String(res.by));
    if (res.people && typeof res.people === 'object') ls.set(K.people, JSON.stringify(res.people));
    const who = res.by || meId();
    let localNewer = false;
    const newer = (kind, l) => (+l.updated || 0) > (sent.get(kind + ':' + l.id) || 0);
    const mergeKind = (kind, local, remote) => {
      const map = new Map(local.map(x => [x.id, x]));
      remote.forEach(r => {
        const l = map.get(r.id);
        if (!l || (+r.updated || 0) > (+l.updated || 0)) map.set(r.id, r);
        else if ((+l.updated || 0) > (+r.updated || 0)) { if (newer(kind, l)) localNewer = true; }
        else {
          // the same version: whose it is, as the Sheet says (kept in place, as other code may be holding this booking)
          if (r.by && l.by !== r.by) l.by = r.by;
          if (!!r.only !== !!l.only) { if (r.only) l.only = true; else delete l.only; }
        }
      });
      const remoteIds = new Set(remote.map(r => r.id));
      local.forEach(l => {
        if (remoteIds.has(l.id) || graves[kind + ':' + l.id]) return;
        // someone else's that the Sheet no longer gives this phone: its own person made it Just me (one past the 90 days,
        // fetched for Past, isn't in this answer anyway: it goes at the tidy-up)
        if (l.by && l.by !== who) { if (kind !== 'bookings' || !isOld(l)) map.delete(l.id); }
        else if (newer(kind, l)) localNewer = true;
      });
      return [...map.values()].filter(x => { const g = graves[kind + ':' + x.id]; return !(g && g >= (+x.updated || 0)); });
    };
    const ok = x => x && typeof x.id === 'string';
    // Only bookings of a type this app knows, as the backup import requires. Past trips older than the 90 days went to
    // the Sheet with this sync: kept there, not here (initShadow below leaves no graves for them).
    bookings = mergeKind('bookings', bookings.filter(keepHere), (res.bookings || []).filter(b => ok(b) && /^(flight|hotel|car|other)$/.test(b.type)).filter(keepHere));
    trips = mergeKind('trips', trips, (res.trips || []).filter(ok));
    initShadow(); persist();
    if (localNewer) syncAgain = true;
    render();
  }
  // Always quietly, when signed in: aOS sets the Sheet up, and Travel syncs by itself.
  async function sync() {
    if (!SH() || !signedIn()) { syncState = signedIn() ? 'idle' : 'signin'; renderSyncStatus(); return false; }
    if (syncing) { syncAgain = true; return false; }
    if (!navigator.onLine) { syncState = 'offline'; renderSyncStatus(); return false; }
    syncing = true; syncState = 'syncing';
    let ok = false;
    try {
      track(); persist();
      const sent = new Map();
      kinds().forEach(([kind, arr]) => arr.forEach(it => sent.set(kind + ':' + it.id, +it.updated || 0)));
      const res = await SH().sync('travel', { action: 'sync', v: 2, window: KEEP_DAYS, today: todayStr(), bookings, trips, graves });
      if (res.app && res.app !== APP) throw new Error('not-json');
      if (!res.aos) throw new Error('old-script');
      lastSyncAt = Date.now(); ls.set(K.syncAt, String(lastSyncAt));
      if (!synced) { synced = true; ls.set(K.family, '1'); }
      syncState = 'ok'; syncErr = ''; ok = true;
      applyRemote(res, sent);
      prune();
    } catch (e) {
      syncState = e.message === 'signin' ? 'signin' : e.message === 'offline' ? 'offline' : 'error'; syncErr = e.message;
      if (!errShown && syncState === 'error' && syncErr !== 'no-sheet') { errShown = true; toast(SYNC_ERRORS[syncErr] || 'Sync didn’t work. Trying again later.', null, 6000); }
    } finally {
      syncing = false; renderSyncStatus();
      if (syncAgain) { syncAgain = false; scheduleSync(800); }
    }
    return ok;
  }
  function scheduleSync(ms) { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), ms == null ? 2000 : ms); }
  // Looking back (Past): the trips that ended before the 90 days this phone keeps come from the Sheet, once a
  // session when Past is shown (or when you tap Show older trips), and go from the phone at the next tidy-up.
  let older = '';   // '', 'loading', 'done' or 'failed'
  async function loadOlder(ask) {
    const floor = pruneFrom();
    if (!floor || !SH() || older === 'loading' || older === 'done') return;
    if (!ask && (older === 'failed' || !signedIn() || !navigator.onLine)) return;
    older = 'loading'; render();
    try {
      const res = await SH().sync('travel', { action: 'range', from: '2000-01-01', to: P.addDays(floor, -1) }, { ask: !!ask });
      let n = 0;
      for (const b of (res.bookings || []).filter(b => b && typeof b.id === 'string' && /^(flight|hotel|car|other)$/.test(b.type))) {
        olderIds.add(b.id);
        if (bookings.some(x => x.id === b.id) || graves['bookings:' + b.id]) continue;
        const { updated, ...rest } = b;
        bookings.push(b); shadow.set('bookings:' + b.id, JSON.stringify(rest)); n++;
      }
      older = 'done';
      if (n) persist();
    } catch (e) {
      older = 'failed';
      if (ask) toast(SYNC_ERRORS[e.message] || 'Couldn’t get older trips from the Sheet. Try again later.', null, 6000);
    }
    render();
  }
  // The end of Past: where older trips are, and a button to get them when they didn't come by themselves.
  function olderHTML() {
    if (!pruneFrom() || older === 'done') return '';
    if (older === 'loading') return '<p class="hint" id="olderHint">Getting older trips from the Sheet…</p>';
    return '<button class="btn quiet" type="button" id="olderBtn">Show older trips from the Sheet</button>' + (signedIn() ? '' : '<p class="hint" id="olderHint">Sign in to see older trips.</p>');
  }
  // The sync's state shows only in the trips' subtitle (Synced, Syncing…, Not synced, Offline).
  function renderSyncStatus() {
    if (!$('tripsView').hidden) render();
  }
  // An old setup link (#sync=…, pasted): aOS keeps the family's Sheet now, so there's nothing to set up.
  function oldSetupLink(text) {
    if (!/#sync=[\w-]+/.test(String(text))) return false;
    toast('That’s an old Sheet setup link: there’s nothing to set up. Just sign in.', null, 6000);
    return true;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - lastSyncAt > 30000) sync();
    if (getToken() && scanDue()) scan();
    else ipsyVerify();                // not read just now: still checked against the newest emails (every 20 minutes at most)
    alive().filter(b => b.type === 'flight').forEach(b => refreshLive(b, false, true));
    render();
  });
  // back on screen inside aOS, after another app: a read cut off out of sight goes on (its sign-in renewed if it ran out)
  addEventListener('aos:shown', () => {
    if (getToken() && scanDue()) scan();
    else if (!getToken() && ls.get(K.cut, '') && mayRenew()) signIn({ silent: true });
    else ipsyVerify();
  });
  window.addEventListener('online', () => sync());
  addEventListener('aos:account', e => { if (e.detail) handOver().then(() => sync()); else { syncState = 'signin'; renderSyncStatus(); } });

  // ---------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------
  const back = consumeRedirect();
  // An old setup link from another phone (#sync=…): aOS keeps the Sheet now, so it's only taken off the address.
  if (location.hash.startsWith('#sync=')) history.replaceState(null, '', location.pathname + location.search);
  setTab(st.tab === 'explore' ? 'explore' : 'trips');
  render();
  if (back && back.error) {
    if (!(back.silent && /^(interaction|login|consent|account_selection)_required$/.test(back.error))) toast(back.error === 'access_denied' ? 'Gmail access was declined.' : 'Gmail sign-in didn’t work (' + back.error + ').', null, 6000);
    else toast('Gmail needs one tap to sign in again: Settings → Connect Gmail.', null, 6000);
  }
  // Read Gmail on open: always after a sign-in, else if it's been a while.
  if (getToken() && (back && back.ok || scanDue())) setTimeout(() => scan({ loud: !!(back && back.ok) }), 400);
  else if (!getToken() && keepG() && (back && back.ok || scanDue())) setTimeout(() => scan({ loud: !!(back && back.ok) }), 400);   // kept signed in
  else if (!getToken() && mayRenew() && Date.now() - +ls.get(K.lastScan, 0) > 6 * H) setTimeout(() => signIn({ silent: true }), 800);
  alive().filter(b => b.type === 'flight').forEach(b => refreshLive(b, false, true));
  if (Date.now() - +ls.get(K.smartAt, 0) > 20 * 6e4) setTimeout(() => smartPass(), 2500);
  else setTimeout(() => ipsyAutoCheck(), 2500);
  if (aiOn()) setTimeout(() => pingLive(true).then(render), 1500);
  setTimeout(() => handOver().finally(() => sync()), 600);
  // Refresh "in 3 h" labels and live status while open.
  setInterval(() => { if (document.visibilityState === 'visible') { alive().filter(b => b.type === 'flight').forEach(b => refreshLive(b)); render(); } }, 5 * 6e4);
  // "Updated" pill, once, when a new version arrives (as in Notes).
  (function () {
    const src = [...document.querySelectorAll('style')].map(e => e.textContent).join('') + String(document.scripts.length);
    let h = 2166136261;
    for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619); }
    const ver = (h >>> 0).toString(36) + (window.TRAVEL_BUILD || ''), VK = KEY + '-version';
    const prev = ls.get(VK, null);
    ls.set(VK, ver);
    if (!prev || prev === ver) return;
    const pill = $('updPill'); pill.hidden = false;
    setTimeout(() => { pill.classList.add('out'); setTimeout(() => { pill.hidden = true; pill.classList.remove('out'); }, 450); }, 5000);
  })();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // Ipsy (../home/ipsy.js), the helper you chat with, above the tabs at the bottom left: its tools (ipsy-tools.js) work on
  // these same bookings, through the same checks and saves, this same Gmail sign-in and this app's own flight look-ups;
  // Claude answers through functions/travel/api (ipsy).
  if (window.AllisonOS && window.AllisonOS.ipsy && window.TravelIpsy) {
    const WHEN_NAMES = { upcoming: 'the Upcoming trips', past: 'the Past trips', check: 'the To check list' };
    ipsy = window.AllisonOS.ipsy.mount({
      app: 'travel', name: 'Travel', endpoint: '../travel/api/ipsy', headers: { 'X-Travel': '1' }, slot: $('ipsySlot'),
      ...window.TravelIpsy({
        P, get bookings() { return bookings; }, groupTrips, checkList, tripById, autoName, startOf, endOf, isPast, titleOf, fillText, liveView, liveWindow,
        checkField, checkEdit, applyEdits, editText, EDIT_FIELDS, EDIT_NEEDED, EDIT_LABEL, render, openTrip, openBooking,
        flightData, liveAsk, keepLive, boardData,
        // the same monthly allowances on this phone as the app's own look-ups
        allowance: { flight: () => LOOKUPS_A_MONTH - lookupsThisMonth(), countFlight: countLookup, board: () => FIND_A_MONTH - aiUse().find, countBoard: () => { const u = aiUse(); u.find++; aiSave(u); } },
        gmail, bodies, header, getToken, hasGmail, renew: renewKept, kept: () => !!keepG(), AuthError,
        screen() {
          if (!$('bkSheet').hidden && st.booking && !st.isNew) return st.booking.private ? 'a private booking' : 'the booking ' + st.booking.id + ' (' + titleOf(st.booking) + ')';
          const g = !$('tripPage').hidden && st.trip && tripById(st.trip);
          if (g) return g.items.some(b => b.private) ? 'a trip with private bookings' : 'the trip ' + g.id + ' ("' + g.name + '")';
          if (st.tab === 'explore') return 'Explore, which opens Google Flights, Google Hotels and others with a search filled in';
          return WHEN_NAMES[st.when] || 'the trips';
        },
      }),
    });
  }

  // For the tests (travel/scripts/app-test.mjs) only.
  window.__travel = { layer: LAYER, navTarget, get bookings() { return bookings; }, get trips() { return trips; }, graves: () => graves, sync, pruneFrom, loadOlder, setJustMe, checkEdit, applyEdits, tripById, upsert, groupTrips, ics, liveView, flightState, liveWhy, liveAsk, heroTick, live, render, arrival, scan, save, smartPass, syncCalendar, aiPass, findNumbers, checkList, undated, checkTrip, applyCheck, P, startT, endT, keepLive, calLayer };
})();
