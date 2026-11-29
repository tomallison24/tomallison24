// /news/api/* - News's reading helper: a two-sentence summary of a story, its key
// takeaways, and follow-up questions about it, written by Claude. Locked to signed-in
// family by _middleware.js (the news app itself needs no sign-in).
//
//   POST summarize  { url } -> { title, source, summary, takeaways, basis, truncated, cached }
//                     url: a story in the published headlines (data/news.json), never an
//                     address the app made up, so this can't be pointed at other sites.
//                     summary: two sentences; takeaways: 3 to 5 short bullets.
//                     basis: 'article' (the publisher's page was read) or 'snippet' (it
//                     wouldn't load, a paywall or a page that needs scripts, so only the
//                     headline and the feed's short description were summarised).
//                     truncated: a very long article was read up to a point.
//                     Kept for a week for the whole family (one summary a story), so a
//                     second reader costs nothing.
//   POST ask        { url, question, history: [{ q, a }] } -> { answer }
//                     a question about that story, answered from its text alone.
//   POST ipsy       { messages } -> Anthropic's answer, as it comes (one step of Ipsy's chat)
//                     messages: the whole conversation so far, as the Messages API takes it, kept on
//                     the phone (home/ipsy.js). This adds Ipsy's instructions and tools (IPSY_SYSTEM,
//                     IPSY_CLIENT_TOOLS), asks Claude Sonnet 5.5 (NEWS_IPSY_MODEL names another) and
//                     passes the answer back untouched (server/ipsy.js): the phone runs the tools that
//                     read the headlines (news/ipsy-tools.js; its summaries come
//                     through summarize above, so only a published story is read), adds their results
//                     and asks again. Web search and web pages run at Anthropic. Nothing about the
//                     conversation is kept here: only a count, news:ipsy:<user id>:<day>, of IPSY_DAILY
//                     questions a person a day (the steps a question takes aren't counted).
//
// The model: Claude Sonnet 5.5, at low effort, through Anthropic's API with the key the owner
// adds as a Pages secret, ANTHROPIC_API_KEY (the same one Meals uses; news.yml puts it).
// NEWS_AI_MODEL names another model (claude-haiku-5-5 is the cheapest). No key: everything
// answers { error: 'no-ai' }. Sonnet 5.5's safety classifiers can decline a request, and
// science stories (Stem cells) can set them off, so the request opts into Anthropic's
// server-side fallbacks; a story it still won't read answers { error: 'ai-refused' }.
//
// At most DAILY_LIMIT calls a person a day; the count and the summaries live in the
// accounts' Workers KV (ACCOUNTS, server/auth.js):
//   news:sum:<hash of the story's address>  { at, title, source, summary, takeaways, basis, truncated }
//   news:ai:<user id>:<day>                 how many calls that person has made today
//
// The X-News header stops other web pages calling this (as X-Meals does). The reading and the route itself are
// server/stories.js, shared with Sports (functions/sports/api), which has the scores, fixtures and tables.


import { IPSY_MODEL, IPSY_DAILY, T, modelOf as ipsyModelFor, persona, requestHead } from '../../../server/ipsy.js';
import { storyRoute } from '../../../server/stories.js';
export * from '../../../server/stories.js';

// ---- Ipsy: the helper you chat with (server/ipsy.js, shared by every app with Ipsy) ----
// The phone keeps the conversation and runs News' tools; Anthropic runs web search and web fetch.
export { IPSY_MODEL, IPSY_DAILY };
export const ipsyModelOf = env => ipsyModelFor(env, 'NEWS_IPSY_MODEL');
const STR = description => ({ type: 'string', ...(description ? { description } : {}) });
export const IPSY_CLIENT_TOOLS = [
  T('find_stories', 'Find stories in the headlines News has published (refreshed about every 30 minutes from the feeds of BBC News, The Guardian, NPR, Sky News and others; Stem cells has its own sources). With no filters, the newest. Returns each story\'s id, headline, source, topic, when it was published and the feed\'s short description.', {
    query: STR('Words that must all appear in the headline, description, source or tags'),
    topic: STR('A topic id or name: latest, uk, world, us, business, tech, ai, science, stemcells'),
    source: STR('Part of a source\'s name, e.g. "BBC" or "Guardian"'),
    days: { type: 'integer', description: 'Only stories from today (1) or today and the days before it' },
    limit: { type: 'integer', description: 'Most to return (default 20, at most 60)' },
  }),
  T('get_story', 'Everything News has on some stories: headline, source, topic, when, the feed\'s description, the address, tags and DOI, and whether the person\'s filters hide it on its tab.', {
    ids: { type: 'array', items: { type: 'string' }, description: 'Story ids from find_stories, at most 10' },
  }, ['ids']),
  T('summarize_story', 'Claude\'s summary of one story in the headlines (two sentences and three to five takeaways), made by reading the publisher\'s page. Only stories in the published headlines can be summarized. Each counts toward the person\'s daily limit unless someone in the family already summarized it this week, so summarize one or two, not many.', {
    id: STR('A story id from find_stories'),
  }, ['id']),
  T('show_story', 'Show one story on the person\'s screen, behind the chat: its topic\'s list, scrolled to it and marked; or, with summary: true, its summary sheet (the one the sparkle opens, with the link to the full article).', {
    id: STR(), summary: { type: 'boolean' },
  }, ['id']),
  T('set_story_filters', 'Narrow a topic that has its own filters (Stem cells) to some sources and/or a time range, on this phone. sources: names from that topic\'s stories ([] shows every source); days: 0 (all), 1 (today), 7 or 30.', {
    topic: STR('Default stemcells'), sources: { type: 'array', items: { type: 'string' } }, days: { type: 'integer', enum: [0, 1, 7, 30] },
  }),
];

export const IPSY_SYSTEM = persona({
  app: 'News',
  about: 'an iPhone app a family uses to read the day\'s headlines by topic (UK, World, US, Business, Tech, AI, Science, Stem cells). Sport has its own app, Sports, with its own headlines, scores, fixtures and tables: say so if asked about sport here',
  can: [
    'Look through the headlines News has published (find_stories, get_story) and summarize one by reading its page (summarize_story).',
    'Show a story on their screen (show_story).',
    'Change, on this phone, Stem cells\' source and time filters (set_story_filters).',
  ],
  rules: [
    'Answer from News\' own headlines first, and say where each story comes from ("BBC News reports…"). The headlines are refreshed about every 30 minutes; when something isn\'t in them, or the question needs anything newer, search the web and say that you did ("I searched the web…").',
    'Report what the stories say, plainly and neutrally; on contested or political matters, give what each side says as reported, not your own view.',
    'Use summarize_story when asked what a story says; it only reads stories in the published headlines. Say when a summary came from the headline only (a paywall, perhaps).',
    'When the person asks to change a filter, do it: it\'s only on their phone and shows in the chat with an Undo, so you don\'t need to ask first.',
    'Show a story on their screen when they ask, or when it plainly helps.',
  ],
  bold: 'a headline or a name',
});

export const ipsyRequestHead = env => requestHead({ model: ipsyModelOf(env), system: IPSY_SYSTEM, tools: IPSY_CLIENT_TOOLS });

// What this route answers (POST each): server/stories.js does the work.
export const ROUTES = ['summarize', 'ask', 'ipsy'];
export const onRequest = storyRoute({ header: 'X-News', app: 'news', feed: '/news/data/news.json', routes: ROUTES, ipsyHead: ipsyRequestHead });
