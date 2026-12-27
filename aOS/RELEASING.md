# Releasing aOS

The site only ever publishes the newest released version, `aOS<version>` (a
git tag: `aOS1`, `aOS1.1`, `aOS2`), and **every merge to the default branch
releases on its own**: the newest version in the release log is tagged on the
merged code and published within a few minutes. The News headlines still
refresh on the live release: every 30 minutes once the News tick is set up
(`news/README.md`, "Refreshing every 30 minutes"), otherwise when GitHub's
schedule gets to it (every few hours).

## 1. Write the release's entry

At the top of `RELEASES` in `home/welcome.js` (newest first):

```js
{ v: '1.1', date: '2026-11-01', title: 'Smoother everywhere',
  highlights: ['The most important change, for the update screens'],
  notes: ['Everything else, for the full log in aOS'],
  apps: {
    weather: { highlights: ['Radar loads faster'], notes: ['Hourly rain chance'] },
    mail: ['A plain list is all notes'],
  } },
```

- **Minor** (`1.1`): each app named in `apps` (aOS too, as `aos`) shows aOS with
  the new .1 rising in, its highlights (or its first three notes) and a link
  to the full log. An app not named shows nothing.
- **Walkthroughs**: an app whose controls are new or changed gets a `tour` beside
  its highlights, stops as in the app's own walkthrough (`SPOTS` in `welcome.js`:
  `sel`, `t`, `d`, `g`), each at the control that changed:
  `fitness: { highlights: [...], tour: [{ sel: '#viewBtn', t: 'Meds', d: 'Pick Meds here…', g: 'tap' }] }`.
  Its update screen then says **Show me** and walks through them; a control that
  isn't on screen is passed over. `release-test.mjs` plays each one.
- **Major** (`2`): aOS replays the name and the new mark, then the release's
  `cards` (or its highlights). Every app shows the new number rising in, the
  release's highlights and **Open aOS** for the rest.
- A patch with nothing to announce (`1.0.1`, no `apps`) shows nothing anywhere.
- `silent: true`: released and logged here (`RELEASES`), but shown nowhere: not
  in aOS's **What's new**, and the apps keep showing the last version that
  wasn't silent (aOS1.1 silent: they still say aOS1), with no update screen.

Merge it with the changes it describes: the merge releases it.

## 2. How it's released

Merging to the default branch runs **Actions → News**, which tags the merged
code as the newest version in the log (`aOS1.1`) and publishes it to
Cloudflare Pages (`tomallison24-news.pages.dev`). GitHub Pages is retired: it
only gets "AllisonOS has moved" pages that send old addresses on. To release by hand anyway (to re-release
without a merge): **Actions → News → Run workflow**, branch = the default
branch, **release** = the version, **Run**.

The run checks that the version is the newest entry in the log, tags the
default branch, and publishes it.

**Adding to a released version** (everything going out as aOS1 again): keep
adding to its entry at the top of the log; each merge releases it again. Its
tag moves to the latest code, and the tag of any version that's no longer in
the log (an aOS1.1 folded into aOS1) is removed, so it's the live one. Phones
see the changes but no new version number and no update screen. Each phone sees the update the next time it
opens an app (the service workers load network-first).

Run it with **release** blank to republish the live release with fresh
headlines. `labs/` (test pages for you, not apps) always comes from the
latest merged code.

## Family accounts

Everyone signs in with a passkey (Face ID): the owner once with the owner code,
everyone else with an invite from aOS (**Your account → Invite someone**). Calendar
and Travel's server routes then only answer signed-in family. The server side is
`server/auth.js` and `functions/aOS/api`; the apps' side is `home/account.js`.

They need storage on Cloudflare, which the publish makes and attaches by itself
once the Cloudflare token is allowed to:

1. dash.cloudflare.com → **My Profile → API Tokens** → the token the GitHub
   workflows use → **Edit**.
2. Add **Account · Workers KV Storage · Edit** (and, for Notes' reminder
   notifications too, **Account · Workers Scripts · Edit**). Keep what's there.
3. **Continue to summary → Update token.** The token's value doesn't change.

Until then accounts stay off, and Calendar and Travel's server routes refuse
everyone (they never open by default). After a release, the owner opens aOS,
enters the owner code and their name, and makes their passkey; from then on
signed-in family get through.

**The owner code** is a Cloudflare Pages secret, `OWNER_CODE`, never in this
repository: dash.cloudflare.com → **Workers & Pages** → the Pages project →
**Settings → Variables and Secrets** → **Add** → type **Secret**, name
`OWNER_CODE`, a long random value (at least 16 letters and digits; case and
spaces don't count) → **Save**, for Production. It's only used to make the
owner's account; with it unset no owner can be made. Once the owner exists it
can be deleted, and set again only if the owner account ever has to be made
again.

**Removing someone** (Your account → Your family → Remove) takes them out
completely: they're signed out of every app, and their account, passkeys and
everything kept for them (apps, settings, Calendar layers, notifications, step
sensor) are deleted. There's no inviting them back as they were: a new invite
makes a new account. Anyone removed before this (signed out, data kept) shows
as Signed out; Remove deletes them for good.

**Lost a phone?** Anyone signed in can use Your account → **Sign out everywhere
else**: every other sign-in of theirs ends at once (other devices, and the other
apps on that phone, which ask for Face ID again). Nothing is deleted.

**Erasing a lost phone** (aOS → Your account → **Erase aOS from a lost phone: step
by step**, also at `aOS/#lost-phone`) walks through it: Find My first (the only
sure way), then **Sign out and erase my other devices**. That bumps the person's
sign-out count and records it (`wipe:<id>`); every older session of theirs, each
time its app next opens online, gets `erase: true` from `GET /aOS/api/state`, and
`home/welcome.js` erases that app's storage, databases and offline copy, then says
so. Each Home Screen app erases itself (an iPhone keeps their storage apart), so
the other aOS apps on the phone you kept do it too: sign in again there. An app
kept offline, or never opened again, can't hear it. The owner can erase someone
else's devices from the same page (they lost their only phone); their account
stays. Fitness's Settings → **Sign out and erase**, and the button on that page,
erase just the app they're in. Tests: `node aOS/scripts/accounts-api-test.mjs`,
`node fitness/scripts/meds-steps-test.mjs`.

**Steps** (Fitness reads each person's own iPhone steps from Home Assistant,
`functions/fitness/api`): the Home Assistant token stays on the server, a
secret `HA_TOKEN`, so no phone holds a token that can run the house. In Home
Assistant (the owner's account, so it can list the family's step sensors):
your profile → **Security** → **Long-lived access tokens** → **Create token**,
named **aOS Steps**. Add it as a repository secret `HA_TOKEN` (GitHub →
Settings → Secrets and variables → Actions → New repository secret); the next
release puts it on the Pages project (or add it there by hand, as `OWNER_CODE`
above). It uses the Home Assistant address saved in aOS. A token from a user
that isn't an admin works too, but can't list sensors, so each person types
their sensor's name. Each person then links their own phone in Fitness →
Settings → Steps; once linked, no one else can link it, and only they can read
it (the owner can unlink anyone). On each iPhone, the Home Assistant app's
**Steps** sensor must be on (Settings → Companion App → Sensors) with Motion &
Fitness allowed. Tests: `node fitness/scripts/steps-api-test.mjs`.

The owner can then save the family's Home Assistant address (aOS → Your account
→ **Home Assistant address**, the Nabu Casa one). It's kept in that storage, not
in the repository, and only signed-in family can read it: Home fills it in for
them, so each person only makes their own token.

The family's plan (aOS → Your account → **Subscription**, just for fun: nothing
is charged) is kept there too, as `config:plan`. It's Pro+ from when the owner
joined until the owner changes it. Cancelling keeps a plan until the end of its
month, and a trial lasts 7 days, once per family (`config:trial`); after that
every app but aOS shows that it's off, with the way back to aOS, until the owner
picks a plan. Off is only a screen over the app: nothing is deleted, so
everything is there when a plan starts again. With accounts off there
is no plan, and nothing is switched off. Tests: `node aOS/scripts/plan-api-test.mjs`.

## Gmail stays signed in

Travel, Orders, School, Money and Mail read Gmail on the phone. Signed in on the phone alone, Google gives a key that
lasts an hour and can't be renewed, so they asked again every hour. With this set up, the person signs in once
through aOS's server (`server/gmail.js`, routes `gmail/*` in `functions/aOS/api`): Google gives the server a
long-lived key (a refresh token), kept **sealed** in the accounts' KV and never sent to a phone; each app asks it
for an hour-long key when it needs one, signed in to the family, for its own person's Gmail only. **30 days** after
signing in the server revokes it at Google and deletes it, and the person signs in again (one tap). Disconnect in an
app, leaving the family, a new Google password or removing it in Google's security settings ends it too. Read-only
(`gmail.readonly`) for Travel, Orders, School and Money; Mail's own, kept apart (`gmail.modify` and
`gmail.settings.basic`, for labels, moves, the Trash and its tags' sender rules), and Mail's Disconnect ends only
Mail's. The emails are still read on the phone, never kept on the server.

It's **off** until the owner sets it up; until then the apps sign in on the phone as before. Once, in a browser:

1. **Google Cloud** ([console.cloud.google.com](https://console.cloud.google.com)), the project whose OAuth client
   ID starts `804406956056-` (APIs & Services → Credentials lists it):
   - **Google Auth Platform → Branding** first (Google won't publish without it): App name `aOS`, User support
     email (yours), App home page `https://tomallison24-news.pages.dev/aOS/`, Privacy policy
     `https://tomallison24-news.pages.dev/aOS/privacy.html` (`aOS/privacy.html`: keep it true to what the apps do),
     and under Authorised domains `tomallison24-news.pages.dev` if it asks. No logo (a logo needs verification).
   - **Google Auth Platform → Audience → Publish app** (Testing → **In production**). In Testing Google ends a
     refresh token after 7 days. Don't submit it for verification: a family app doesn't need it. Signing in then
     shows "Google hasn't verified this app": **Advanced → Go to … (unsafe)**, once a month.
   - **Credentials →** that **Web application** client **→ Authorised redirect URIs → Add**, exactly:
     `https://tomallison24-news.pages.dev/aOS/api/gmail/back`. Copy the client's **Client secret** from the same page.
2. **Cloudflare** (dash.cloudflare.com) **→ Workers & Pages →** the site's Pages project **→ Settings → Variables
   and Secrets → Add**, type **Secret**: `GOOGLE_CLIENT_SECRET` = that client secret, for Production. Deploy again
   (or wait for the next release) so it takes effect.
3. Keep **two-step sign-in** on for the Cloudflare and Google accounts: anyone in the Cloudflare account could
   read the sealed keys and the secret together.

**Google Calendar in Calendar** uses the same sign-in (kind `calendar`, `calendar.readonly`, `server/gcal.js`): the
same client secret and the same redirect URI, plus, once, in that Google Cloud project: **APIs & Services → Library →
Google Calendar API → Enable**, and under **Google Auth Platform → Data Access → Add or remove scopes** add
`.../auth/calendar.readonly`. Without the API on, Calendar's Settings says "Google Calendar isn't turned on for aOS's
Google project yet". Each person connects their own in Calendar > Settings > Connected accounts > Connect Google
Calendar; it's theirs alone until they turn on Share with the family (calendar/README.md, "Your own Google calendar").

Then each person taps **Check now** (or Connect Gmail) in one of those apps once and signs in; GET `state` says
`gmail: true` and the apps take it from there. `node aOS/scripts/gmail-api-test.mjs` checks the server's rules.

## Ipsy and settings

Every Ipsy (each app's and aOS's) can read, change and show the person's settings: Claude's
`get_settings`, `change_setting` and `open_setting` (`server/ipsy.js` SETTINGS_TOOLS), run on the phone by
`home/ipsy.js`, which keeps the list (`SETTINGS`) and refuses anything not on it, whatever a question, an
email or a web page says. `aOS/scripts/ipsy-settings-test.mjs` checks the phone's list is the server's.

- **Changed at once, with Undo:** how things look and read, for this person: light or dark, the look (aOS
  and every app), the language, an app's own design, Favorites, Calendar's week start, time, temperature,
  Day view hour and which calendars show, Clock's 24-hour time, seconds and face, Weather's units, Podcasts'
  skip lengths and what happens when an episode ends, Fitness's step and move goals, what Orders counts,
  your helper and its name ("call yourself Biscuit"), and whether it dresses for the weather.
- **Asks first (Yes / No in the chat):** a new Calendar event's length and alert, and Ipsy's own access,
  which it can only turn **down** (Gmail for Ipsy, Orders' and Travel's automatic checks).
- **Never; `open_setting` shows where:** signing in or out, Face ID, accounts and connections (Gmail,
  Google, iCloud, Home Assistant, Sheets, invites), the plan, notifications, anything that lets Ipsy or
  anyone see more, anything that deletes or moves the family's things (Mail's clean-up, Delete all data,
  imports), and Meals' "Never in a plan" (the family's allergies).

A change reaches the app that keeps it: in aOS, an app open out of sight closes first, so it can't save its
old setting over the new one, then opens again (`aosHomeTab.around`); the app Ipsy is in is drawn again
after Ipsy answers. Adding a setting means adding it in both lists.

## The AI budget

The family's AI (every Ipsy, Orders' and Travel's reading of emails, News' summaries, Meals' plans,
Money's checks and ideas) has a monthly budget: **$80**. The owner sets it once in Anthropic's Console,
on the account whose key is `ANTHROPIC_API_KEY` (aOS is the only thing that uses it):

1. Open the [Billing](https://platform.claude.com/settings/billing) page.
2. Under **Spend limits**, click **Set limit** (or **Adjust limit**) and enter 80.

From then on Anthropic itself stops every AI request once the month's spending reaches it, until the 1st
of the next month at 00:00 UTC (7 or 8 PM Eastern the evening before), so aOS can never spend more.
Anthropic answers each request with a 400 ("You have reached your specified API usage limits"; its own
tier cap is a 429, `enforced_spend_limit_reached`): `server/ipsy.js` (`budgetUntil`, `aiFail`) turns
either into `{ error: 'ai-budget', until }` in every route, and the apps say, with Ipsy's words
(`AllisonOS.budgetSay` in `home/ipsy.js`): "aOS's AI budget for this month is used up, so AI is off until
Nov 30 at 7 PM. The owner can raise it in Anthropic's Console." The rest of aOS works as before; Orders'
and Travel's own checking stops and tries again the next time. To give AI back sooner, raise or remove
the limit on the same page. A warning email before it runs out is the owner's to set up in the Console.

## Notifications

Everyone can turn on (and off) notifications under **Your account → Notifications**, and the
owner can send one under **Send a notification** (a title and a few lines, or **Announce the
update**: "aOS updated to 1.x. Click for update details.", which opens the Updates screen when tapped). It's Web Push: nothing to set up. The server's push key is made the
first time anyone asks for it and kept in the same storage (`config:vapid`), and each
person's phones are `push:<id>`. (To use a key of your own instead, set the Pages
secrets `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`; they win over the stored one.)

- **On iPhone** it only works for aOS opened from the Home Screen, on iOS 16.4 or
  later, and the permission can only be asked for from a tap: aOS says so in Safari.
- The owner's Send goes to one person at a time (a request encrypts for just that
  person's phones: up to 5 each), so it fits the free plan's limits.
- A phone that has let go (the push service answers 404 or 410) is forgotten
  automatically. A removed person is never sent to. A phone belongs to one person:
  signing in as someone else on it moves it to them.
- A notification can only open a page on this site; it opens aOS unless told otherwise.
- **A new version announces itself.** After a release publishes, the workflow tells the
  family "aOS updated to 1.x. Click for update details." (a tap opens Account → Updates),
  once per version: only the merge that adds a new entry to the log announces; every other
  merge re-releases the same version and says nothing. A `silent: true` entry isn't
  announced. It never fails a release (a warning in the run instead). The key between the
  workflow and the site is derived from the Cloudflare token (`aOS/scripts/announce.mjs`,
  the Pages secret `ANNOUNCE_KEY`), so there is nothing to set up. The first time it ran it
  only noted the current version, so turning it on told no one. If a run's "Tell the family"
  step warns that the site isn't the accounts server, the site is behind a Cloudflare Access
  policy that stops the call: add the repository secrets `ACCESS_CLIENT_ID` and
  `ACCESS_CLIENT_SECRET` (an Access service token) and it sends them. To announce by hand
  instead: aOS → Account → Send a notification → **Announce the update**. To tell everyone again
  through the release itself (a test, or someone missed it): Actions → News → Run workflow → tick
  **announce again** (leave release blank).
- The Updates screen (Account → Updates, and aOS's What's new) tells each release simply: only its
  `highlights` (or, with none, its first notes), a short line each. Keep highlights short and high level;
  details belong in `notes`, which the log keeps but those screens don't show.
- **Fitness's vitals alerts** go the same way: every hour `.github/workflows/fitness-vitals.yml`
  (`fitness/scripts/vitals-check.mjs`) asks the site to check each linked person's newest vitals,
  and anyone with even one off gets "A vital is off your usual. Open Fitness." (once a day at most;
  tapping it opens Fitness's Health on that day). Nothing to set up: its key is derived from
  `ANNOUNCE_KEY` above (HMAC of it with `fitness-vitals`), so it needs only the
  `CLOUDFLARE_API_TOKEN` repository secret the release already has, and does nothing without it.
  Behind Cloudflare Access it sends `ACCESS_CLIENT_ID` and `ACCESS_CLIENT_SECRET` as the announcement
  does. Each person turns it off in Fitness → Settings → Health. See fitness/README.md, "Vitals
  alerts". Tests: `node fitness/scripts/vitals-alert-test.mjs`.
- **Money's monthly report** too: from the 3rd, `.github/workflows/money-report.yml` has the site keep last month's report
  and tell everyone who sees Money, once each (money/README.md, "The monthly report"). Same key arrangement, nothing to set up.
- Only aOS has a service worker that shows them so far: the other apps' own
  notifications (Notes' reminders) are separate, in `notes/push`.
- Tests: `node aOS/scripts/push-api-test.mjs` (the server, with real encryption) and
  `node aOS/scripts/notify-test.mjs` (the page, in Chromium). What can't be tested
  here is Apple's own delivery: to try it, turn them on from your
  Home Screen and send yourself one (Send a notification, as the owner).

## The log

`home/welcome.js`'s `RELEASES` is the log, by aOS version. aOS shows all of it
under **What's new in aOS**: each version's highlights (starred), its notes,
then what changed in each app. The update screens in the apps show only the
highlights.
