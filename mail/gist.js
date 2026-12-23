// The point of an email, for its row in the list: a short headline (the subject, less what the row already
// says) and the one fact you'd open it for: a sign-in code, an amount, or a day. Worked out here, on the
// phone, from the subject and the line of preview Gmail sends with every row: no server, no Claude.
//
// Wrong is worse than nothing, so a fact shows only when the words beside it say what it is: two different
// amounts and no "total" shows neither, a day that has passed shows none, a code is gone after an hour. The
// caller asks only for companies Gmail confirmed, never people or promotions (app.js, rowHTML).
//   MailGist.headline(subject, sender) -> 'Your statement is ready'
//   MailGist.fact({ subject, snippet, date }, now) -> { kind: 'code' | 'money' | 'day', text } or null
(() => {
  'use strict';
  const DAY = 86400e3, CODE_FOR = 3600e3;
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function headline(subject, sender) {
    const was = String(subject || '').trim();
    let s = was, before;
    do {
      before = s;
      s = s.replace(/^(?:re|fwd?|aw|wg)\s*:\s*/i, '').replace(/^\[(?:external|ext)\]\s*/i, '').replace(/^(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\s)+/u, '');
    } while (s !== before);
    const who = String(sender || '').trim();
    if (who.length > 1) s = s.replace(new RegExp('^\\[?' + escRe(who) + '\\]?\\s*[:|\\u2013\\u2014-]\\s+', 'i'), '').replace(new RegExp('\\s+[|\\u2013\\u2014-]\\s+' + escRe(who) + '$', 'i'), '');
    s = s.trim();
    return s.length > 2 ? s[0].toUpperCase() + s.slice(1) : was;
  }

  // ---- a sign-in code ----
  const NUM = '((?:[A-Z]-)?\\d{4,8}|\\d{3}[ -]\\d{3})(?![\\d%])';
  const CODE_WORD = '(?:verification|security|sign[- ]?in|log[- ]?in|one[- ]?time|authentication|access|login|passcode|confirm(?:ation)?)';
  const CODES = [
    new RegExp('\\b' + CODE_WORD + '\\s+(?:code|pin|passcode|password)\\b[^.\\d]{0,40}?(?<![\\d$.,/#])' + NUM, 'i'),
    new RegExp('(?<![\\d$.,/#])\\b' + NUM + '\\s+(?:is|as|to)\\s+(?:your|the|finish|sign|log|verify)\\b[^.]{0,40}', 'i'),
    new RegExp('\\b(?:your|the|this|enter|use)\\s+(?:[\\w&]+\\s+){0,3}code\\b(?:\\s+is|:)?\\s*' + NUM, 'i'),
  ];
  function code(t) {
    if (!/\b(?:code|passcode|pin|sign(?:ing)?[- ]?in|log(?:ging)?[- ]?in|verif\w+)\b/i.test(t) || /\b(?:promo|discount|coupon|zip|area|order|tracking)\s+(?:code|number)\b/i.test(t)) return null;
    for (const re of CODES) {
      const m = re.exec(t); if (!m) continue;
      const c = m[1].replace(/^[A-Z]-/i, '');
      return /^\d{6}$/.test(c) ? c.slice(0, 3) + ' ' + c.slice(3) : c.replace('-', ' ');
    }
    return null;
  }

  // ---- a day, as the email says it, from the day it was sent ----
  const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const WHEN = new RegExp('\\b(?:(today|tonight)|(tomorrow)|(' + WEEK.join('|') + '|sun|mon|tues?|wed|thur?s?|fri|sat)(?:,?\\s+(?=' + MON.join('|') + '|\\d{1,2}/))?(?![a-z])|(' + MON.join('|') + ')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d\\d))?|(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?(?![\\d/]))', 'i');
  const midnight = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };
  const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function dayIn(t, sent) {
    let m = WHEN.exec(t); if (!m) return null;
    let end = m.index + m[0].length;
    if (m[3]) { const next = WHEN.exec(t.slice(end)); if (next && next.index < 2 && (next[4] || next[7])) { m = next; end += next.index + next[0].length; } }   // "Friday, December 28": the date
    const base = midnight(sent);
    let d;
    if (m[1]) d = base;
    else if (m[2]) d = plus(base, 1);
    else if (m[3]) d = plus(base, (WEEK.findIndex(w => w.startsWith(m[3].toLowerCase().slice(0, 3))) - base.getDay() + 7) % 7);
    else {
      const mo = m[4] ? MON.indexOf(m[4].toLowerCase()) : +m[7] - 1, day = +(m[5] || m[8]), yr = m[6] || m[9];
      if (mo < 0 || mo > 11 || day < 1 || day > 31) return null;
      const y = yr ? +(String(yr).length === 2 ? '20' + yr : yr) : base.getFullYear();
      d = new Date(y, mo, day);
      if (d.getMonth() !== mo) return null;
      if (!yr && d < plus(base, -60)) d = new Date(y + 1, mo, day);       // "January 4", written in December
    }
    const h = /^[^.]{0,14}?\b(\d{1,2})(?::(\d\d))?\s?([ap])\.?m\b/i.exec(t.slice(end));
    const time = h && +h[1] >= 1 && +h[1] <= 12 ? +h[1] + (h[2] && h[2] !== '00' ? ':' + h[2] : '') + ' ' + h[3].toUpperCase() + 'M' : '';
    return { d, time };
  }
  function sayDay({ d, time }, now) {
    const n = Math.round((midnight(d) - midnight(now)) / DAY);
    if (n < 0) return null;
    const day = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? d.toLocaleDateString('en-US', { weekday: 'short' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return time && n < 7 ? (n === 1 ? 'Tmrw' : day) + ' ' + time : day;
  }
  // The first day said soon after one of these words.
  function dayAfter(t, words, sent, reach = 60) {
    const re = new RegExp('\\b(?:' + words + ')', 'gi'); let m;
    while ((m = re.exec(t))) { const d = dayIn(t.slice(m.index, m.index + m[0].length + reach), sent); if (d) return d; }
    return null;
  }

  // ---- an amount ----
  const MONEY = /(?<![\w.])\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d\d)?(?![\d%])/g;
  const PAID = /\b(?:charged?|payment|paid|total|balance|due|receipt|refund(?:ed)?|deposit(?:ed)?|amount|bill|invoice|transaction|purchase|expense|spent|withdrawal|transfer(?:red)?|renew(?:s|al|ed)?)\b/i;
  const BEST = /\b(?:order total|grand total|total|amount due|balance(?: due)?|payment due|amount)\b[^$\d]{0,24}$/i;
  const OFFER = /\b(?:off|save|savings|free|under|starting|gift|win|earn|bonus|reward|up to|over|minimum|limit|credit line|as low as|alert(?:s)? (?:for|over|above))\b/i;
  function money(t) {
    const all = [];
    for (const m of t.matchAll(MONEY)) {
      const pre = t.slice(Math.max(0, m.index - 40), m.index), post = t.slice(m.index + m[0].length, m.index + m[0].length + 28);
      if (OFFER.test(pre.slice(-24)) || /^\s*(?:off|or more|bonus|credit|gift|\/)/i.test(post) || !(PAID.test(pre) || PAID.test(post))) continue;
      all.push({ v: '$' + m[1] + (m[2] || ''), best: BEST.test(pre) });
    }
    const vals = new Set(all.map(x => x.v)), best = new Set(all.filter(x => x.best).map(x => x.v));
    return best.size === 1 ? [...best][0] : vals.size === 1 ? [...vals][0] : null;
  }

  const ARRIVES = 'arriv\\w+|out for delivery|estimated delivery|expected|deliver(?:y|ed)? (?:by|on|date|window)|(?:will be|be) delivered';
  const EVENT = 'appointment|reservation|flight|check[- ]?in|depart\\w*|pick[- ]?up|dismissal|meeting|scheduled|starts?|begins?|rsvp|reminder|conference|webinar|visit|event|game|practice|closed';
  function fact({ subject, snippet, date }, now = Date.now()) {
    const t = (String(subject || '') + '. ' + String(snippet || '')).replace(/[\u200B-\u200F\u034F\u00AD\u2007\uFEFF]/g, '').replace(/\s+/g, ' ');
    const c = code(t);
    if (c) return now - date < CODE_FOR ? { kind: 'code', text: c } : null;
    if (/^(?:your (?:package|order|delivery)[^.]{0,30})?\s*(?:was |has been |is )?delivered\b/i.test(String(subject || '').trim()) || /\b(?:was|has been) delivered\b/i.test(t)) return { kind: 'day', text: 'Delivered' };
    const say = d => { const s = d && sayDay(d, now); return s ? { kind: 'day', text: s } : null; };
    let d = dayAfter(t, ARRIVES, date);
    if (!d && /\bout for delivery\b/i.test(t)) d = { d: midnight(date), time: '' };
    if (d) return say(d);
    const m = money(t);
    if (m) return { kind: 'money', text: m };
    d = dayAfter(t, '(?:payment |is |are )?due\\b|due date', date, 30);
    if (d) { const s = say(d); return s && { kind: 'day', text: 'Due ' + s.text.replace(/^T/, 't') }; }
    return say(dayAfter(t, EVENT, date));
  }
  globalThis.MailGist = { headline, fact };
})();
