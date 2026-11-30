// /sports/api/* - Sports' reading helper and its Ipsy, as News' (functions/news/api): a story's summary and
// questions about it, and one step of Ipsy's chat. Locked to signed-in family by _middleware.js (the app itself
// needs no sign-in: the scores, fixtures and tables are read on the phone, from ESPN).
//
//   POST summarize  { url } -> { title, source, summary, takeaways, basis, truncated, cached }
//                     url: a story in Sports' published headlines (sports/data/news.json), never another address.
//   POST ask        { url, question, history: [{ q, a }] } -> { answer }
//   POST ipsy       { messages } -> Anthropic's answer, as it comes: this adds Ipsy's instructions and tools
//                     (IPSY_SYSTEM, IPSY_CLIENT_TOOLS; SPORTS_IPSY_MODEL names another model than Claude Sonnet 5.5);
//                     the phone runs the tools (sports/ipsy-tools.js). Only a count is kept,
//                     sports:ipsy:<user id>:<day>.
//
// The reading, the model and the route are server/stories.js, shared with News: the summaries (news:sum:<hash>) and
// each person's count of them for the day (news:ai:<user id>:<day>, DAILY_LIMIT) are the family's, whichever app asked.
// The X-Sports header stops other web pages calling this.

import { IPSY_MODEL, IPSY_DAILY, T, modelOf as ipsyModelFor, persona, requestHead } from '../../../server/ipsy.js';
import { storyRoute } from '../../../server/stories.js';
export * from '../../../server/stories.js';

export { IPSY_MODEL, IPSY_DAILY };
export const ipsyModelOf = env => ipsyModelFor(env, 'SPORTS_IPSY_MODEL');
const STR = description => ({ type: 'string', ...(description ? { description } : {}) });
export const IPSY_CLIENT_TOOLS = [
  T('find_stories', 'Find stories in the sport headlines Sports has published (refreshed about every 30 minutes from the feeds of BBC Sport, The Guardian, Sky Sports, CBS Sports and Yahoo Sports). With no filters, the newest. Returns each story\'s id, headline, source, when it was published and the feed\'s short description.', {
    query: STR('Words that must all appear in the headline, description, source or tags'),
    source: STR('Part of a source\'s name, e.g. "BBC" or "Guardian"'),
    days: { type: 'integer', description: 'Only stories from today (1) or today and the days before it' },
    limit: { type: 'integer', description: 'Most to return (default 20, at most 60)' },
  }),
  T('get_story', 'Everything Sports has on some stories: headline, source, when, the feed\'s description, the address and tags, and whether the person\'s team or filters hide it from the list.', {
    ids: { type: 'array', items: { type: 'string' }, description: 'Story ids from find_stories, at most 10' },
  }, ['ids']),
  T('summarize_story', 'Claude\'s summary of one story in the headlines (two sentences and three to five takeaways), made by reading the publisher\'s page. Only stories in the published headlines can be summarized. Each counts toward the person\'s daily limit unless someone in the family already summarized it this week, so summarize one or two, not many.', {
    id: STR('A story id from find_stories'),
  }, ['id']),
  T('show_story', 'Show one story on the person\'s screen, behind the chat: the News list, scrolled to it and marked; or, with summary: true, its summary sheet (the one the sparkle opens, with the link to the full article).', {
    id: STR(), summary: { type: 'boolean' },
  }, ['id']),
  T('sport_scores', 'Today\'s games (live, finished, still to come, with scores and where to watch in the US) and the fixtures coming up in the next two weeks, from ESPN, for the leagues Sports covers (football in England, Scotland and Europe, the NFL, NBA, MLB, NHL, rugby union and league). Kick-off times are in the person\'s own time zone. Give a league, a team, or both; with neither, every league.', {
    league: STR('A league id or name, e.g. eng.1 or "Premier League", "Champions League", "Premiership Rugby", "NFL"'),
    team: STR('A team name, e.g. "Liverpool", "Northampton", "Chiefs"'),
    mine: { type: 'boolean', description: 'Only the games of the sports and teams the person follows in Sports' },
    coming_up: { type: 'integer', description: 'How many fixtures to list a league (default 5 with a league or team, else 2; at most 10)' },
  }),
  T('league_table', 'A league\'s standings from ESPN, as the Table view shows them: rank, team and the main columns (for football: played, won, drawn, lost, goal difference, points), each group or conference on its own, with ESPN\'s zones (Champions League, relegation), who\'s playing now and the teams the person follows. Many cups and rugby competitions have no table.', {
    league: STR('A league id or name (default: Premier League)'),
  }),
  T('show_sport', 'Open a page of Sports on the person\'s screen, behind the chat: teams (My teams, the teams they follow), scores (today\'s games, for a league), fixtures (every game coming up by date, for a league), table (the Tables page, for a league) or news; or a football or rugby game\'s own match page (game_id from sport_scores, where has_match_page is true).', {
    view: { type: 'string', enum: ['news', 'scores', 'table', 'fixtures', 'teams'] }, league: STR('A league id or name'), game_id: STR(),
  }),
  T('find_sport_options', 'The sports, competitions and teams the person follows in Sports (its filters, on this phone), the one-tap teams and which is on, and, with a query, the entries in Sports\' lists of sports, competitions and teams that match it, with their ids.', {
    query: STR('Part of a sport, competition or team name'),
  }),
  T('set_sport_filters', 'Change what the person follows in Sports (on this phone): its scores, fixtures, table and news then show only that. Each item is an id from find_sport_options, or a name; a name not in the lists is followed as a word in headlines (a player, a driver). clear: true removes everything first.', {
    follow: { type: 'array', items: { type: 'string' } },
    unfollow: { type: 'array', items: { type: 'string' } },
    clear: { type: 'boolean' },
  }),
  T('set_my_team', 'Turn on one of the one-tap teams (Sports then shows only that team, men\'s games only), or turn it off with an empty team to go back to the person\'s filters. Use the key or the name from find_sport_options.', {
    team: STR('A one-tap team\'s key or name, or "" for none'),
  }, ['team']),
];

export const IPSY_SYSTEM = persona({
  app: 'Sports',
  about: 'an iPhone app a family uses to follow sport: their teams\' games, live scores, fixtures by date, league tables and the sport headlines',
  can: [
    'Check today\'s scores, the fixtures coming up and league tables, from ESPN (sport_scores, league_table).',
    'Look through the sport headlines Sports has published (find_stories, get_story) and summarize one by reading its page (summarize_story).',
    'Show a story, a part of the app or a match page on their screen (show_story, show_sport).',
    'Change, on this phone, the sports and teams they follow and the one-tap team (find_sport_options, set_sport_filters, set_my_team).',
  ],
  rules: [
    'Scores, fixtures and tables come from ESPN through the app: give them as they are, say how fresh they are, and say when they come from the saved copy. Kick-off times are already in the person\'s time zone.',
    'For news, answer from Sports\' own headlines first, and say where each story comes from ("BBC Sport reports…"). They are refreshed about every 30 minutes; when something isn\'t in them, or the question needs anything newer, search the web and say that you did ("I searched the web…").',
    'Report what the stories say, plainly and neutrally.',
    'Use summarize_story when asked what a story says; it only reads stories in the published headlines. Say when a summary came from the headline only (a paywall, perhaps).',
    'When the person asks to change what they follow, do it: it\'s only on their phone and shows in the chat with an Undo, so you don\'t need to ask first. Ask only when it\'s unclear which team they mean.',
    'Show a story or a page on their screen when they ask, or when it plainly helps.',
  ],
  bold: 'a headline, a team or a score',
  privacy: false,
});

export const ipsyRequestHead = env => requestHead({ model: ipsyModelOf(env), system: IPSY_SYSTEM, tools: IPSY_CLIENT_TOOLS });

// What this route answers (POST each): server/stories.js does the work.
export const ROUTES = ['summarize', 'ask', 'ipsy'];
export const onRequest = storyRoute({ header: 'X-Sports', app: 'sports', feed: '/sports/data/news.json', routes: ROUTES, ipsyHead: ipsyRequestHead });
