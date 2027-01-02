# Sports

Your teams, live scores, fixtures by date, league tables and the sport headlines as a home-screen web
app, light and dark, in the same designs as every aOS app (Vintage, the default, Linen and
Material), picked in **Settings → Design**. Sport was a topic in News until aOS 2.4;
this is that page, with a Fixtures view and its own headlines, helper and Calendar layer.

- **Data:** scores, standings and match details come from ESPN's public feeds, read on the phone while
  the app is open. `scripts/fetch-sports.mjs` (run by `.github/workflows/news.yml` on every publish,
  about every 30 minutes) writes the two files the app loads from its own folder:
  `data/scores.json`, a saved copy of every scoreboard with the fixtures coming up
  (`scripts/fetch-scores.mjs`), and `data/news.json`, the sport headlines from the feeds in
  `feeds.json` (BBC Sport, The Guardian, Sky Sports, CBS Sports, Yahoo Sports), read by News' feed
  reader (`news/scripts/fetch-news.mjs`, with `FEEDS_ROOT` set to this app). `data/` is generated,
  not committed.
- **On this phone only:** the sports and teams you follow (`sports.picks`), the one-tap team
  (`sports.quick`), the view (`sports.view`), the league each pill shows (`sports.scores.league`,
  `sports.scores.next`, `sports.table.league`), whether the table is shown in full
  (`sports.table.full`), and the last headlines, leagues and tables for when there is no connection.
  **From News:** the first time Sports opens, what News kept under its own names (`news.sport.picks`,
  `news.sport.quick`, `news.scores.*`, `news.table.*`) is copied over, each thing once and only where
  Sports has nothing of its own; nothing of News' is deleted.
- **No build step** for the app itself: `index.html`, `app.js` and `ipsy-tools.js` are the whole app;
  `sw.js` keeps it working offline.

## The five pages

The floating button at the bottom, in reach of a thumb, opens a menu of the pages (swiping the page sideways
moves between them too, in this order), with **Filter** under a line: My teams, Scores, Fixtures, Tables and
News. The page you were on is kept on the phone (`sports.view`); Sports first opens on Scores, and so does a
phone that kept the Overview, which had everything on one page and is gone. The header is the title and
Settings; there's no Refresh (the scores refresh themselves, below, and the headlines each time you come back).

**A bar of sports runs across the top of every page**:

- **All** (or **My filters**, with how many, once you've picked some under Filter),
- the sports: Soccer, Rugby (union and league), NFL, NBA, MLB, NHL, Cricket, F1, Tennis and Golf
  (the `bar` list in `sport-catalog.json`: a label and the sports it covers). Tap one and the scores,
  fixtures, table and headlines are that sport's; tap it again, or All, to go back. It is kept on the
  phone (`sports.sport`). Cricket, F1, Tennis and Golf have headlines but no league here, and say so.

**Filter** (in the menu, with how many you follow) opens the filter panel (below). What you follow there
narrows Scores, Tables and News; Fixtures starts on every game whatever you follow (its own pill, below).

**My teams.** Your favorite teams (Liverpool, England ⚽, England 🏉 and Northampton: the `quick` list),
each on one line with its game on now, today's result or its next game, then **Coming up**: their next six
games, soonest first, with **All N in Fixtures** for the rest (Fixtures on My teams, at the first day they play). With a sport picked,
only your teams of that sport. Tap a team for its own page: its games on now and today, what is coming up
(every league it plays in, each under its name, with no league to pick), its league's table (the first league
in `leagues.json` it has a game or fixture in; the pill picks another), then its news. Its name then leads the
bar with a ✕ until you tap it (back to the sport you were on) or All, and the other pages are that team's too.
A sport picked in the bar is for looking, not following: Calendar's layer keeps to the teams you follow.

**Scores.** Today's games (live, then to come, then finished), behind a league pill. **One line a game**: the
clock or kick-off time on the left with where to watch in the US small under it, then the two sides facing
each other across the score (v before kick-off; at, for the US leagues, which put the away side first). With
no games today it says so, with **See fixtures**.

**Fixtures.** Today's games and every one to come, one day at a time: it opens on today, and **the days across the top**
(two weeks, further when a game is) move to another; a day with no games is dimmed, and says when the next are.
The leagues are under their names (the pinned ones first) and each game has its kick-off time. Today has
all of its games: to come, on now with the live score, and over with the result. Leaving Fixtures goes back to today. **The pill at the top** (Showing) picks what: **All games** (to start
with, whatever you follow), **My teams** (the `quick` teams' games), **My filters** (what you follow, when you
follow something), then each league with games to come and how many, the pinned ones first. The pick is kept
on the phone (`sports.fixtures.filter`). With a sport picked
in the bar it is **All Soccer** (or Rugby…) and that sport's leagues; on a team's page there's no pill, only
that team's games. It reads today's scoreboards (every league's, whatever you follow) and the saved fixtures: up to 14 days
ahead and 10 a league, plus every fixture of the one-tap teams, looking 21 days ahead in their leagues to get
past international breaks. Fixtures are only as fresh as the last publish; the foot of the page says when.

**Tables.** One league's table (below).

**News.** Every sport headline, newest first, the newest large when it has a picture. Tap one for
the publisher's page, or the sparkle on it for Claude's summary (below).

## The league pills

Scores (and Coming up, on a team's page) shows the **Premier League** to start with. The pill's menu lists the
leagues that have games in that block, with how many (live ones have a red dot), and **All
leagues**, which gives every league its own heading. The **Premier League and Premiership Rugby**
are pinned: they come first under All leagues, above a line, whenever they have games (`"pin": true`
in `leagues.json`); the other leagues follow, ones in play first. If there's only one league with
games, it's named without a menu. Your pick is kept for as long as that league has games; with
none, the pill falls back to the Premier League, and with your own filters on it starts on All
leagues, since a team plays in several. Coming up shows 5 games of one league, with **Show N more**
for the rest the saved copy holds, or 3 a league (5 when filtered) under All leagues.

The leagues are the ones in `leagues.json`: Premier League, Championship, Scottish Premiership,
Champions/Europa/Conference League, FA Cup, League Cup, WSL, La Liga, Serie A, Bundesliga, Ligue 1,
MLS, NFL, NBA, MLB, NHL and rugby (Premiership Rugby, URC, Champions Cup, Top 14, Six Nations, Rugby
Championship, Super Rugby Pacific, Rugby World Cup, internationals and rugby league). The scores
refresh every minute when a game is live, every 5 minutes otherwise; when ESPN can't be reached the
saved copy is shown, and the page says so. ESPN's feed is public but undocumented, so it may change
or stop without notice.

## The filter panel

**Filter**, in the menu at the bottom, opens a panel with a search box and three lists: Sports, Competitions and Teams (from
`sport-catalog.json`). Tick anything you follow, or search for a player, driver or event and follow
it as a keyword. **Show N stories** closes the panel.

- A sport is recognised from the story's web address (`/football/`, `/f1/`), the publisher's own
  tags (the Guardian tags every sport story with its sport, competition and teams) or the sport's
  name in the headline.
- Teams and competitions only count when their sport matches too, so "Rangers" in football never
  picks up the Texas Rangers.
- To add teams or competitions to the lists, edit `sport-catalog.json`. The one-tap teams are its
  `quick` list: a label and the team ids it covers. All four are men's teams only (`menOnly`):
  women's leagues are left out, and so is any story mentioning a word in `womenTerms`.

## The table

The **Tables** page shows one league's standings at a time, with a pill to pick the league
(the same leagues as Scores, narrowed by your filters; it opens on the
Premier League). It reads ESPN's standings feed
(`site.web.api.espn.com/apis/v2/sports/<path>/standings`) and refreshes on the scores' timer: every minute while a game in
that league is in play, every 5 minutes otherwise, so a result moves its teams
as ESPN counts it. The table has a rank, the team and up to six stats, labelled
with ESPN's own abbreviations (played, won, drawn, lost, goal difference and
points for football; wins, losses, percentage and games behind for the US
leagues); leagues in conferences or groups show one table each. ESPN's own
zones (Champions League, relegation) are a coloured bar down the row's edge, with
a key; teams in play have a live dot; the teams you follow (My teams) are tinted.
The last table seen is kept on the phone for when ESPN can't be reached. A
competition ESPN publishes no table for (many cups and rugby competitions)
says so. ESPN's feed is public but undocumented, so every part is read
defensively and nothing is assumed beyond a team and its stats.
It was checked against ESPN's live Premier League answer on 11 October 2026, and
`scripts/table-test.mjs` plays that real answer (trimmed, in `scripts/fixtures/`) with
a stand-in ESPN. The standings are asked of `site.web.api.espn.com` first (answers
any page, CORS open) and then `site.api.espn.com`. ESPN sent one zone colour as
`##B5E7CE`, which is read as `#B5E7CE`.


## Match: a game's own page

Tapping a football or rugby game (under Scores, Coming up or in Fixtures) opens its own page instead of
ESPN's (the other sports still go to ESPN). It reads ESPN's match details
(`site.web.api.espn.com/apis/site/v2/sports/<path>/summary?event=<game id>`, then
`site.api.espn.com` if that fails; about 35 KB over the wire). The header is the same for
both: both crests, the score and the clock (a live dot while it is on) or the kick-off
time, and the league as the title. Below the tabs: the ground and city, the crowd when
ESPN gives one, where to watch in the US until the game is over, and **Open on ESPN**.
While a game is on it refreshes every 45 seconds, keeping the last answer (with a note)
if ESPN doesn't reply. A game ESPN has no details for says so and keeps the score from
the game row.

**Football** (every league in `leagues.json` with sport `football`): Events | Stats | Shots | Players.

- **Events:** goals (with the assist), cards and substitutions ("X for Y"), between
  Kick-off, Half time and Full time; latest first while the game is on, otherwise in
  order. Delays and the like are left out.
- **Stats:** possession, shots, shots on target, corners, fouls, offsides, yellow and red
  cards, saves, passes and pass accuracy (worked out from accurate passes over passes,
  as ESPN rounds its own to a tenth), the home side in the accent colour.
- **Shots:** a pitch with every shot ESPN placed (its commentary gives each one an x/y
  position): the home side attacks to the right, the away side to the left. Goals are
  solid, on target shaded, off target hollow, woodwork thick, blocked a cross. Tap one
  for who, when and how.
- **Players:** each side's formation and eleven in shape order with positions (a red
  mark for who went off, yellow and red cards), then the substitutes (green for who came
  on); once the game is under way, goals, assists, shots and shots on target for each
  player, and saves and goals conceded for the keeper (ESPN's roster stats). Before
  kick-off the page opens on the players when ESPN has them.

**Rugby** (union and league, every rugby league in `leagues.json`): Scoring | Summary | Line-ups.
ESPN gives rugby no key events or commentary, so the page is built from the scoring list.

- **Scoring:** tries, conversions, penalty goals, drop goals and cards in order, each with
  the points and the running score, between Kick-off, Half time and Full time.
- **Summary:** tries, conversions, penalty goals, drop goals and cards counted from the
  scoring list (ESPN has no team stats for most games).
- **Line-ups:** the starting side by shirt number (15, or 13 in league), the captain,
  then the bench; who came off and on is read from the substitutions.

`scripts/match-test.mjs` plays real answers from 11 October 2026 (two football games,
one finished and one in play; two rugby finals, Sale v Harlequins in the Premiership
and a rugby league game; trimmed, in `scripts/fixtures/`). Not yet seen on a live rugby
game (the shape of the scoring list while it is on is unconfirmed) or for own goals,
penalties and VAR in football. The other sports can follow, each with its own box score.


## Summaries

The sparkle at the end of a story's source line opens **Claude's summary of that story**: two
sentences, three to five takeaways, a link to the full article and a box to ask questions about it,
as in News. `functions/sports/api` (`/sports/api/summarize` and `/sports/api/ask`) answers them
through `server/stories.js`, the reader News' route shares: only a story in Sports' own published
headlines is read; signed-in family only; a story's summary is kept a week for the whole family and
each person's 60 a day are counted across both apps. The key and the model are News' (`news/README.md`,
"Summaries").

## Ipsy

Your helper is in the bottom left corner, as in every app. Ask in your own words: *How did
Liverpool get on?*, *Show me the Premier League table*, *Who do England play next?*, *Follow
Arsenal*, *What are the top sport stories?*

- **What it can do** (`ipsy-tools.js`, on the phone): today's scores, the fixtures coming up and a
  league's table, from ESPN as the app reads them (a team, a league, or the teams you follow); find
  stories in the published sport headlines and summarize one; show a page of the app (My teams, Scores,
  Fixtures or Tables, for a league, or News), a story or a match page on screen behind the chat. For
  anything newer it searches the web and says that it did.
- **What it changes**, only on this phone: the sports, teams and keywords you follow, and the one-tap
  team. Each change shows in the chat with **Undo**.
- **How:** `functions/sports/api` (`POST ipsy`, `server/ipsy.js`) adds Ipsy's instructions and tools
  and asks Claude Sonnet 5.5; `SPORTS_IPSY_MODEL` (optional repository secret) names another model.
  80 questions a person a day, counted apart from News'. It is also one of the apps aOS's own helper
  works across (`functions/aOS/api/ipsy.js`).
- **Not tried against the real API or on a phone:** the tests use stand-ins for Claude and ESPN.

## Calendar

Calendar shows the next two weeks of games for the sports and teams you follow (the one-tap team,
else your picks) as its **Sports** layer: `app.js` `fixtureItems`, from today's scoreboards and the
saved fixtures, 40 at most, handed over through `AllisonOS.layer.share('sports', …)`
(`home/welcome.js`) into your own family account on every open and when the picks change; nothing
when you follow nothing. Its links: `../sports/?league=<id>&game=<id>` opens a football or rugby
game's own page, `../sports/?view=fixtures` the Fixtures view (`?view=news`, `scores` or `table`
open those).

## Tests

```sh
node sports/scripts/app-test.mjs     # the app in Chromium at iPhone size, on made-up ESPN data
node sports/scripts/table-test.mjs   # the table, on ESPN's real Premier League answer (trimmed)
node sports/scripts/match-test.mjs   # match pages, football and rugby, on real answers (trimmed)
node sports/scripts/ipsy-test.mjs    # the helper, with stand-ins for Claude, ESPN and the summaries
node sports/scripts/api-test.mjs     # the server route, in plain Node
node sports/scripts/make-icons.mjs   # draws icon-*.png from icon.svg
```

## Run locally

```sh
node sports/scripts/fetch-sports.mjs   # writes sports/data/scores.json and news.json (Node 20+)
npx http-server . -p 8080              # then open http://localhost:8080/sports/
```
