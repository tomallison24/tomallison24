// Checks functions/sports/api/[[route]].js in plain Node, on an in-memory stand-in for Workers KV with real
// sessions from server/auth.js, and stand-ins for the headlines, the publisher's page and Anthropic's API (no
// network, no keys). The reading and the route are server/stories.js, shared with News and tested in full by
// news/scripts/ai-test.mjs; this checks what is Sports' own: its header, that only a story in SPORTS' published
// headlines is read (not one of News'), a summary kept for the family under the shared key, and Ipsy's step
// with Sports' instructions and tools, its own count and SPORTS_IPSY_MODEL.
//   node sports/scripts/api-test.mjs
import assert from 'assert/strict';
import { onRequest, ANTHROPIC_URL, IPSY_MODEL, IPSY_SYSTEM, IPSY_CLIENT_TOOLS } from '../../functions/sports/api/[[route]].js';
import { onRequest as newsRoute } from '../../functions/news/api/[[route]].js';
import { issue, putJSON } from '../../server/auth.js';

function fakeKV() {
  const m = new Map();
  return { m, get: async k => m.has(k) ? m.get(k) : null, put: async (k, v) => { m.set(k, String(v)); }, delete: async k => { m.delete(k); } };
}
const db = fakeKV();
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

const SPORT_URL = 'https://sport.example/football/derby', NEWS_URL = 'https://news.example/uk/library';
const PAGE = `<html><body><article>${[1, 2, 3, 4, 5, 6].map(i => `<p>Paragraph ${i}: the home side won the derby two one with a late goal in front of a full ground on Saturday.</p>`).join('')}</article></body></html>`;
const asked = [], fetched = [];
let answers = [];
const fetcher = async (url, init) => {
  url = String(url); fetched.push(url);
  if (url.endsWith('/sports/data/news.json')) return new Response(JSON.stringify({ stories: [{ url: SPORT_URL, title: 'A late winner in the derby', source: 'Example Sport', summary: 'Two one.', topic: 'sport' }] }));
  if (url.endsWith('/news/data/news.json')) return new Response(JSON.stringify({ stories: [{ url: NEWS_URL, title: 'Council votes to reopen the library', source: 'Example News', summary: '', topic: 'uk' }] }));
  if (url === ANTHROPIC_URL) {
    asked.push({ headers: init.headers, body: JSON.parse(init.body) });
    const a = answers.length ? answers.shift() : '{}';
    return new Response(JSON.stringify(typeof a === 'object' ? a : { content: [{ type: 'text', text: a }], stop_reason: 'end_turn' }));
  }
  if (url === SPORT_URL) return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  return new Response('', { status: 404 });
};
const A = { ANTHROPIC_API_KEY: 'ak' };
const call = async (route, { body, token, header = 'X-Sports', env = { ACCOUNTS: db, ...A }, on = onRequest, at = 'sports' } = {}) => {
  const h = {}; if (header) h[header] = '1'; if (token) h.Authorization = 'Bearer ' + token;
  const request = new Request('https://site.example/' + at + '/api/' + route, { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body || {}) });
  const res = await on({ request, params: { route: route.split('/') }, env }, fetcher);
  const text = await res.text();
  return { status: res.status, text, body: (() => { try { return JSON.parse(text); } catch { return null; } })() };
};
await db.put('owner', 'u1');
await putJSON(db, 'user:u1', { id: 'u1', name: 'Sam', role: 'owner', creds: [] });
const token = await issue(db, 'u1');
const SUM = JSON.stringify({ summary: 'The home side won the derby. The winner came late.', takeaways: ['Two one', 'A full ground', 'A late goal'] });

await test('its own header: X-Sports, not News\'; signed-in family only; no key says so', async () => {
  assert.equal((await call('summarize', { header: '' })).status, 404);
  assert.equal((await call('summarize', { header: 'X-News' })).status, 404);
  assert.equal((await call('state', { token })).status, 404);
  assert.equal((await call('summarize', { body: { url: SPORT_URL } })).body.error, 'signin');
  assert.equal((await call('summarize', { token, body: { url: SPORT_URL }, env: { ACCOUNTS: db } })).body.error, 'no-ai');
  assert.equal(asked.length, 0);
});
await test('only a story in Sports\' own headlines is read: one of News\' is unknown here, and Sports\' is unknown to News', async () => {
  const r = await call('summarize', { token, body: { url: NEWS_URL } });
  assert.equal(r.status, 404); assert.equal(r.body.error, 'unknown-story');
  assert.ok(fetched.some(u => u.endsWith('/sports/data/news.json')) && !fetched.some(u => u.endsWith('/news/data/news.json')), 'Sports reads its own headlines');
  const x = await call('summarize', { token, body: { url: SPORT_URL }, on: newsRoute, header: 'X-News', at: 'news' });
  assert.equal(x.body.error, 'unknown-story');
  assert.equal(asked.length, 0, 'nothing asked of the model');
});
await test('a sport story is summarized from its page, and kept for the family (a second ask is free)', async () => {
  answers = [SUM];
  const r = await call('summarize', { token, body: { url: SPORT_URL } });
  assert.equal(r.status, 200); assert.equal(r.body.title, 'A late winner in the derby'); assert.equal(r.body.basis, 'article'); assert.equal(r.body.cached, false);
  assert.equal(r.body.takeaways.length, 3);
  assert.match(asked.at(-1).body.messages[0].content, /Paragraph 6/);
  const n0 = asked.length;
  const again = await call('summarize', { token, body: { url: SPORT_URL } });
  assert.equal(again.body.cached, true); assert.equal(asked.length, n0);
  assert.ok([...db.m.keys()].some(k => k.startsWith('news:sum:')) && [...db.m.keys()].some(k => k.startsWith('news:ai:u1:')), 'the family\'s summaries and the day\'s count, shared with News');
  answers = ['Two one, late on.'];
  assert.equal((await call('ask', { token, body: { url: SPORT_URL, question: 'What was the score?' } })).body.answer, 'Two one, late on.');
});

const Q = [{ role: 'user', content: [{ type: 'text', text: '[From the app: today is Friday, October 16, 2026 (2026-10-16). On screen: the Scores page.]' }, { type: 'text', text: 'How did Liverpool get on?' }] }];
const ANSWER = { id: 'msg_1', type: 'message', role: 'assistant', stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'toolu_1', name: 'sport_scores', input: { team: 'Liverpool' } }] };
await test('ipsy: Sports\' instructions and tools, the web tools, the answer passed back untouched, counted on Sports\' own count', async () => {
  answers = [ANSWER];
  const r = await call('ipsy', { token, body: JSON.stringify({ messages: Q }) });
  assert.equal(r.status, 200); assert.deepEqual(r.body, ANSWER);
  const q = asked.at(-1);
  assert.equal(q.body.model, IPSY_MODEL);
  assert.deepEqual(q.body.system, [{ type: 'text', text: IPSY_SYSTEM, cache_control: { type: 'ephemeral' } }]);
  for (const s of ['inside Sports', 'ESPN', 'say where each story comes from', 'search the web and say that you did', 'Undo']) assert.ok(IPSY_SYSTEM.includes(s), 'the instructions say: ' + s);
  assert.deepEqual(IPSY_CLIENT_TOOLS.map(t => t.name), ['find_stories', 'get_story', 'summarize_story', 'show_story', 'sport_scores', 'league_table', 'show_sport', 'find_sport_options', 'set_sport_filters', 'set_my_team']);
  for (const t of IPSY_CLIENT_TOOLS) { assert.equal(t.input_schema.type, 'object'); assert.equal(t.input_schema.additionalProperties, false); assert.ok(t.description.length > 40, t.name); assert.ok(!/\bin News\b|News\' /.test(t.description), t.name + ' speaks of Sports, not News'); }
  assert.deepEqual(IPSY_CLIENT_TOOLS.find(t => t.name === 'show_sport').input_schema.properties.view.enum, ['news', 'scores', 'table', 'fixtures', 'teams']);
  assert.ok(!('topic' in IPSY_CLIENT_TOOLS.find(t => t.name === 'find_stories').input_schema.properties), 'no topics in Sports');
  assert.deepEqual(q.body.tools.map(t => t.name), [...IPSY_CLIENT_TOOLS.map(t => t.name), 'get_settings', 'change_setting', 'open_setting', 'log_improvement', 'list_improvements', 'update_improvement', 'web_search', 'web_fetch']);
  assert.deepEqual(q.body.messages, Q);
  assert.ok([...db.m.keys()].some(k => k.startsWith('sports:ipsy:u1:')) && ![...db.m.keys()].some(k => k.startsWith('news:ipsy:')), 'its own count');
});
await test('ipsy: SPORTS_IPSY_MODEL names another model (News\' setting does not)', async () => {
  answers = [ANSWER];
  await call('ipsy', { token, body: JSON.stringify({ messages: Q }), env: { ACCOUNTS: db, ...A, SPORTS_IPSY_MODEL: 'claude-haiku-5-5' } });
  assert.equal(asked.at(-1).body.model, 'claude-haiku-5-5');
  answers = [ANSWER];
  await call('ipsy', { token, body: JSON.stringify({ messages: Q }), env: { ACCOUNTS: db, ...A, NEWS_IPSY_MODEL: 'claude-haiku-5-5' } });
  assert.equal(asked.at(-1).body.model, IPSY_MODEL);
});

console.log(`all ${n} passed`);
