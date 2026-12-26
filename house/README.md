# Home (`house/`)

Home Assistant as an AllisonOS app: plain HTML talking to Home Assistant
directly, instead of Lovelace and its community cards. It is called **Home**
on the screen; the folder is `house/` because `home/` was the AllisonOS
launcher (retired; it now holds the scripts every app shares), and its
`localStorage` keys are `house.*`. It has every device on the Signal
dashboard in six views, every automation in a seventh and every Home Assistant update in an eighth, picked from a floating Liquid Glass bar at the
bottom of the screen, in reach of a thumb: one icon per view, one tap to each,
the one you're on lit. The view's name is the title at the top. It has two
designs (**Settings → Design**; see "The two designs" below): **Vintage**,
mid-century modern over the Vintage sky, the default, and **Standard**, Sea
glass. In Standard, behind it all, the page is a quiet tone (dark, or pale in light mode) - Slate, a blue-grey as Google Home's,
by default - with something slow moving behind the glass, small faint
Bubbles by default (`bg.js`; both picked in **Settings →
Background** and kept on the phone). Every card is as clear as the energy
tiles: the faint tile over the background, a hairline edge, and its own
colour only as a light tint.

**Light and dark** follow the phone (Settings → Display & Brightness), and
switch live with it. Light mode is the same designs with the ink flipped:
dark text on a pale twin of the picked colour, frosted white glass instead of
smoked, the card and popup skies in their own hue but light, the moving
backgrounds as faint ink. Camera pictures keep their white labels. Most of
the light rules are generated from the dark ones by `tools/lightgen.py`
(between the `LIGHT-BEGIN`/`LIGHT-END` markers in `index.html` and
`devices.css`; re-run it after changing a colour); the rest are written by
hand just after the block in `index.html`.

- **Favorites** (where it opens): what is on the dashboard's Favorites
- **Climate**: Thermostats, Heaters, Air Purifiers (the Dysons), Dehumidifiers
- **Lights**: every light, by room
- **Media**: Speakers (the Sonos, the Move, the Nest Mini) and TV
- **Security**: the Blink system and cameras, the Nest doorbell
- **Around the house**: Vacuums, Blinds, Nursery (Olivia's Hatch), Printer, Energy
- **Automations**: every Home Assistant automation, what it does and whether it is on, with a switch to turn each on or off (see "Automations" below)
- **Updates**: every update Home Assistant has waiting (Core, the OS, add-ons, HACS, firmware), to install here (see "Updates" below)

On a phone the views are a floating glass bar of icons at the bottom, in reach of a thumb: one tap to each,
no menu to open, the one you're on lit by a circle that slides across to each view you tap (VoiceOver reads each
icon's name). On a larger screen (700 points wide or more: an iPad, a computer) the same bar is at the top instead,
with names, and stays there as you scroll (iPad upright: the names alone, so all fit). Both are `#vtop`
(`drawTopNav` in `app.js`); hidden under a popup.

A view with several kinds of device has a small heading over each, with
what that part is doing. Each view says beside its name at the top what is running or needs you ("4 running",
"3 playing · TV on", "Toner low"). Every family works the same way: a compact card with
the controls used every day, everything else in its popup (tap the card),
taps shown at once and held until Home Assistant confirms them, and sample
readings in the preview.

The look is the Signal dashboard's DG1 dehumidifier card (ha-config,
`views_signal/all_devices.yaml`, the `dg_*` block): the frosted glass tank
over a water fill at the room humidity, the per-unit skies (Cube sea-glass,
Upstairs mist blue, rose when the tank is full), mist and motes while drying.
Same entities, same colours.

- **The cards** are compact, so both units fit on one screen: the tank, what
  the unit is doing ("Drying to 50%", fan, mode, temperature) and the two
  controls used every day on one row, **Power** and **Target** (35 to 85 in
  5s, as the units' panels do). Target taps add up: tap + three times and
  one `set_humidity` goes 0.6 s after the last tap.
- **Only what needs you shows on a card**: "Empty the tank" and "Replace
  filter" appear when they are true and not otherwise.
- **Everything else is in the unit's popup**: tap a card (or its name). A
  sheet in that unit's own sky, with the big tank, Target, a Power switch,
  **Fan** and **Mode** as sliding glass switches (`home/slide.js`, as in the
  other apps; only the modes the unit lists in `available_modes`),
  **Readings** (temperature, water tank, filter), **Features** (Ion, Pump,
  Beep as switches; Ion and Pump only while available, so the Cube shows Beep
  alone) and **Energy** (the Tapo plug: now, today, this month). The Cube's
  plug still has its old `m_d_dyson_*` ids; it is the Cube's real draw. Close
  it with ✕, a tap above it, Escape, or a swipe down.
- **Live**: a tap blinks softly until Home Assistant reports the change, so
  you can see when the unit has actually done it. A change made anywhere else
  (the unit's panel, an automation) shows straight away, on the card and in
  an open popup. If Home Assistant turns a call down, a note says why.
- **Preview**: with no Home Assistant set up, the app runs on sample readings
  and the controls change those, so the design can be tried first.

## The two designs

One app, one house: the design changes only how Home looks, at once, and is
kept on this phone (**Settings → Design**, the first section of Settings), as
in Clock. `../home/design.js`, loaded in `<head>`, applies it before the page
is drawn. Every tap, popup, connection and setting works the same in both.

- **Vintage** (the default): mid-century modern in the Retro colours, from
  the aOS Design Styles canvas. A cream ground and cards (walnut in dark mode),
  flat and round-cornered, in place of glass, skies, mist and motes; mustard,
  teal, burnt orange and olive, including the per-device colours the scripts
  draw (heat is orange, cooling teal, a full tank orange, a light with no
  colour of its own mustard, a switch that is on teal); the lights' colour
  swatches stay true colours. A mustard sun behind the title and three little
  bars under it; a walnut bar at the bottom for the views, a
  mustard disc behind the one you're on; outlined and solid-orange buttons; Futura (built into iOS,
  nothing downloaded).
- **Standard**: Sea glass, as described above and below: the DG1 glass,
  the card and popup skies, and the background picked in **Settings →
  Background** (`bg.js`).

**The sky.** In Vintage the page behind the title is the shared **Vintage
sky** (`../home/sky.js`, as in every Vintage design): by day a ground washed
with mustard, the sun and rays that turn very slowly; after sunset a ground
washed with deep teal, the moon and twinkling stars; each over cream (Light)
or walnut (Dark). Sunrise and sunset are for the phone's place (only if the
app already has location permission: it never asks), else its time zone, and
the sky changes by itself while the app is open; it holds still with reduced
motion. Nothing moves behind it, and **Background** (the background's
colour and movement, `bg.js`) is hidden in Vintage: it is Standard's, and
what is picked there is kept for Standard.

How: the Vintage look is the `<style id="vintage">` block after the glass
styles in `index.html` (and after the generated light rules, so it does not
need regenerating); Standard is that block switched off (`media="not all"`),
with `data-look="glass"` on `<html>`, which `sky.js` reads to draw no sky. The
colours the scripts draw follow it through `dual(glass, vintage)` in `app.js`
(each palette, `PAL`, `T_ACC`, the units' `accents`, the Dysons', the
speakers' and the rest, read at the moment they are drawn), and the page is
drawn again on `aos:design`. The choice is `localStorage` `design.house`.
What iOS reads when Home is added to the Home Screen follows it: the icon
(`icon-180.png`, Vintage; `icon-glass-180.png`, Standard), the status bar
style (`default` in Vintage, where `black-translucent`'s white clock would
vanish on the cream) and the bar colours.

**The old Home Vintage app.** Home Vintage used to be an app of its own
(`housevintage/`, with its own storage, `housev.…`). Its address now opens
this same app (the deploy copies `house/` there, `.github/workflows/news.yml`),
so a phone that added it keeps it. The first time it opens there, `design.js`
moves that app's data on the phone over to Home's names (`housev.…` →
`house.…`: the Home Assistant address and token, the PIN, favorites,
schedules, everything; and what it had seen, so no walkthrough again), unless
Home already has data on that phone; nothing old is deleted. A phone that had
connected Home Vintage with its own token keeps using that token. Its only
server call (`../aOS/api/home`, the family's address) already works from
either address.

## Thermostats

The three thermostats are the Signal dashboard's TF1 "Frost" card (ha-config,
`views_signal/signal_templates.yaml`, `tf_card`) in this app's layout, with
the same rules:

- **Living Room** (`climate.living_room_living_room`) and **Office**
  (`climate.office_office`), both Nests: Heat / Cool / Auto / Off. In Auto,
  Heat and Cool each have a stepper, are kept 3° apart, and are always sent
  together (the Nest needs both). Fan is a switch (on / auto).
- **Nest Eco** is a preset, not a mode: the mode stays Heat / Cool / Auto and
  Home Assistant reports the Eco temperatures (set in the Nest app) as the
  targets. The card says "Eco · 62–82°" (or "Heating to 62°" while it heats)
  and swaps the steppers for the Eco temperatures and **Exit Eco** - a single
  target can't be changed in Eco (Home Assistant only takes a Heat + Cool
  pair then, and quietly ignores one on its own). The popup has an **Eco**
  switch to turn it back on. Only shown on a Nest that lists `eco` in its
  `preset_modes`; the Windmill's Eco is its own mode, above.
- **Inside and outside** on the cards: the room's own temperature leads the
  header as the biggest bold number, with a house and the word **INSIDE** (36 px,
  under the room's name); the big thin numbers are the targets (HEAT / COOL, or
  ECO LOW / ECO HIGH), and the outside temperature is a separate line at the
  foot with its own weather icon and "outside" ("Idle  ☁ 52° outside"). Each
  reading has an accessible name ("Inside, 70 degrees"). The popup's own line
  is unchanged.
- **Vacation lighting** (the Lights view, under All on | All off): a switch for Home
  Assistant's `input_boolean.vacation_lighting`. While it is on and nobody is home,
  ha-config's "Lights - vacation lighting" runs the lights the way the family does
  (the living room and lounge lamps from about sunset, the kitchen through dinner,
  Sofia's lamp at bedtime, the bedroom lamps, every indoor light off by 21:30 (the
  outdoor front at about 22:40), the kitchen on dark
  weekday mornings; each step 0-20 min late at random), and the Sunset Ladder,
  Manual Off Suppresses and Outdoor Front Off at 22:30 stand down. It turns itself
  off when Tom or Elena is home (with a push to Tom); switched off by hand while
  the house is empty, the lights it uses go off. Its second line says what it is
  doing ("running the lights until someone is home", or "starts when everyone has
  left"). Switched on mid-evening, its catch-up turns on straight away what should
  already be on, rather than waiting for the next step. Signal's Lights view has
  the same switch.
- **Schedule** (the Living Room and Office Nests' popups): Home Assistant's own
  schedule, every step with its time and its heat-cool setpoints (Living Room:
  Morning 06:00, Day 08:00 Mon-Fri, Evening 17:00, Night at Goodnight; Office:
  Morning 07:00, Evening 19:00, Night at Goodnight), then Eco (when away) and
  Vacation. The step under way is lit with a **Now** tag: it is the profile
  helper Home Assistant moves (`input_select.thermostat_lr_phase` /
  `_of_phase`), so it changes the moment Home Assistant does, and the next step
  says when ("5 PM", "At Goodnight"; read again each minute while the popup is
  open). Vacation, the sitter hold or Eco in front of the schedule is lit
  instead, the step it is holding back says **Paused**, and a line says why. A
  Mon-Fri step reads "Not today" at the weekend. The numbers are in
  `schedule.js` (`HA_SCHED`) and MUST MATCH `script.thermostat_apply` in
  ha-config, where they take effect. Any Scheduler-integration schedules for a
  thermostat are still listed under it.
- **Vacation** (the Living Room and Office Nests): a switch in a Nest's popup, not on
  the card, so the card stays clean. It is Home Assistant's
  `input_boolean.thermostat_vacation`, one for the house: turned on, "Thermostat -
  vacation" runs `script.thermostat_apply`, which puts both Nests in Auto at 55 heat /
  85 cool and keeps them there (it beats the schedule, Eco and the sitter hold) until
  it is turned off, by hand or when Tom or Elena gets home (ha-config's "Thermostat -
  someone home"; a house-sitter doesn't end it), when they go back to the schedule's
  step for the time of day (or Eco if the house is empty).
  While it is on, both Nest cards have a **Vacation · 55–85°** chip. The Windmill has
  no switch. Signal's Nest cards have the same switch, under the chevron on the
  Climate view (ha-config, tf_card `vac`). It was 90 cool until 2026-11-27, but
  the Nests never applied it (90° is 32.2°C, past their cool limit) and the script
  carries on past a refused setpoint without saying so.
- **Away, the house's Eco** (the Living Room and Office Nests): Home Assistant has
  its own Eco, a flag of the house, `input_boolean.thermostat_eco`: it turns on
  five minutes after the last person leaves ("Away - everyone out" starts
  `script.thermostat_eco_leave`, which re-checks that the house is still empty
  and not on the sitter hold, then `script.thermostat_apply` holds both Nests at
  64-80) and off when the first person is home ("Thermostat - someone home").
  The card listens to that flag and does nothing else: while it is on both Nest
  cards take the Eco look - the moss sky and drifting leaves *even while the Nest
  heats or cools* (its words, "Heating to 64°", and the power button still say
  so) - with an **Away · Eco** leaf chip, Eco low / Eco high under the numbers
  and, in the popup, a line saying why. Unlike the Nest's own Eco (above) the two
  numbers are ordinary setpoints Home Assistant has written, so the steppers stay:
  a tap is yours until the next change of profile. The Windmill is left alone. The
  Signal dashboard's Nest cards have had this theme since 2026-10-02 (its `eco`
  variable in `views_signal/templates/thermostat.yaml`); this brings Home to the
  same flag, where before it only knew the Nest's own preset.
- **Windmill AC** (`climate.windmill_ac`): Cool / Eco / Fan / Off - its Eco
  is Home Assistant's `auto`. It never says what it's doing, so in Cool or
  Eco with the room above the target it counts as cooling. Fan is Auto / Low /
  Medium / High. **Follow the Office** switches the sync automation
  (`automation.hvac_sync_window_ac_with_main_thermostat` - the id says
  window/main, the registry's, not a typo): it keeps the AC 3° under the
  Office (2° at 80° and up) and turns it off with the Office.
- **The card** says as little as it can: its name with the room beside it
  ("Living Room › 70° inside"), the next schedule change, Power, and **the
  targets as the hero** (Labs' design B): each a big thin number - Heat
  amber, Cool blue, Auto's two joined by a dash - with a soft chevron above
  to raise it and below to lower it, its name under it, and "Idle · 52°
  outside" beneath. Taps add up into one call; Auto keeps 3° between Heat and
  Cool. Off and Fan only show the word. Power remembers the mode it was in.
  The popup has the rest (mode, fan, humidity, runtime).
- **Eco** (the Living Room and Office Nests) keeps its own view, as before
  design B: a moss-green sky with slow drifting motes and a green glow, and
  a ruler in green and fixed - the Eco range as a band with thin pins at its
  edges, **Eco low** and **Eco high** over them (one of them in Heat or Cool
  mode), the room a dot, and a line saying where the room is ("70° inside ·
  within Eco, resting", or heating / cooling to the edge). The Eco
  temperatures are set in the Nest app, so there is nothing to step; **Exit
  Eco** goes back to your own temperatures. Heating or cooling in Eco shows
  the ember or frost sky as usual.
- **The sky** is what the unit is doing: embers and one small flickering flame
  (an outer flame with a brighter core, on the right) while heating, frost and a
  few small snowflakes that fall slowly, swaying and turning, while cooling,
  airflow with the fan, graphite when off. All of it is faint and still under
  Reduce Motion (the flakes stay out of sight, the flame stays put). The
  Windmill AC takes the same cooling sky. Idle, each room has its
  own palette (Living Room a warm graphite, Office a cool slate, Windmill
  breeze; no pink or purple), a touch brighter as the sun climbs and darker
  after sunset (`sun.sun`). The HEAT / COOL / ECO labels are plain black or
  white (with light or dark mode); the colour stays on the power button and
  the sky.
- **The popup** (tap a card): what it is doing, the room / mode / humidity /
  outside (`weather.forecast_home`), the same targets (larger), Power,
  Mode, Fan, the Windmill's
  sync, and Readings (humidity or the compressor, running today from
  `sensor.*_ac_runtime_today`, outside).
- **Taps show at once and stay** until the unit reports them, or 20 s - the
  Windmill goes through a slow cloud and would otherwise flick back. Target
  taps add up into one call 0.6 s after the last. A change the unit turns
  down lets go at once, with a note saying why.

## Favorites

The dashboard's landing view (`views_signal/favorites.yaml`), in its order:

- **Away** (Home only for now; the dashboard has no pill): a softly pulsing glass pill
  at the very top of the view, above the energy strip, while Home Assistant has
  the house in Eco - **Away from the house**, and "Thermostats in Eco · since
  11:12 PM" (when the flag came on). Green; a slow glow behind the glass and a ring
  easing out from its dot every 2.4 s, both still with Reduce Motion. It is not
  a button. It appears five minutes after the last person leaves (Home
  Assistant waits that long, in case a phone only flickered out of the home
  zone), not at once; and not at all while the Babysitter hold is on, which stops
  Home Assistant putting the Nests in Eco. Favorites says "Away" beside its
  name meanwhile. Nothing in the app decides who is home: change the
  automations in Home Assistant (`away_everyone_out`, `thermostat_someone_home`)
  and the pill follows.
- **Running Now**: every device that is doing something (heating, cooling,
  a fan, drying, cleaning, a speaker playing music: every speaker that plays,
  grouped ones too, the Arc playing the TV not), as chips; tap one to go to it with its popup open.
  A green dot with a faint ring easing out from it every 2.4 s marks one that
  is working; a dehumidifier only holding (or with a full tank) has a still
  grey dot. Still with Reduce Motion.
- **Weather**: a full-width glass pill over the automations - the
  condition's icon (the night's after sunset), the temperature outside and
  the condition with today's high and low small and dim beneath it (the
  Weather app's own day, hidden when it isn't today's or when Home
  Assistant's reading stands in), with a glow of its colour - that opens the AllisonOS
  Weather app (`../weather/`). The reading is the Weather app's own, from its
  shared `../weather/data.js` (NWS corrected by the nearest station, or
  Open-Meteo), for home (`zone.home`), so the two agree. It is fetched when
  10 minutes old, checked every minute and on coming back to the app, and
  kept on the phone. Home Assistant's `weather.forecast_home` (Met.no, which
  HA fetches only about hourly) stands in until there is a reading, or when
  the reading is over 3 hours old.
- **Activity**: a pill under it, the same glass, with the latest event
  (what, what happened, how long ago) and a glow of its colour; it opens
  the last 10 from the house's activity log (`sensor.signal_activity_log`,
  the dashboard's own), newest first - each with its icon, the time, and
  **Auto** (an automation or script did it) or **You** (a tap).
- **Automations** (Liquid Glass tiles, three across: each carries a glow of
  its colour behind the glass - Goodnight indigo, Evening Lights amber, Mom's
  Awake gold, Report a Bug grey, Babysitter rose, Hatch Green green - and
  turns white glass when lit): Goodnight, Evening Lights, Mom's Awake,
  Report a Bug, Babysitter, Hatch Green. A routine's pill runs its script
  (`script.turn_on`, so it returns at once) and is lit while the script holds
  its acknowledgement helper on (3 s). Babysitter is a mode: lit, "Sitter
  armed", while it is on. Hatch Green is the bedtime script with the green
  light, lit while it runs. Report a Bug fills the dashboard's form helpers
  and runs `script.log_bug`, which adds it to `bug_log.md`. The tiles are
  short (icon over name) since 2026-10-26, to make room for:
- **Yard camera**: a pill under the tiles with only the Yard Blink's pause
  (30 min, 1, 2 or 4 hours: `script.pause_yard_camera_motion_detection`, as
  its Security card), its state beside it. It opens nothing. Signal's
  Favorites still has its camera cards: this is Home's alone.
- **Thermostats** (Living Room and Office; the Windmill is left out, as on
  the dashboard), **Lights** (All on / All off, Tom's and Elena's lamps, each with its slider
  and the 1 / 25 / 50 / 75 / 100% presets right on the pill).

These are the same cards as in their own views and change together.
Weather, Activity, Updates and the changelog, also on the dashboard's
Favorites, are not devices and are not here.

## The other families

Each is the Signal dashboard's own card for it (ha-config, `views_signal/`),
with the same entities, colours and rules, in this app's layout. Where the
dashboard's comments record a quirk, the app keeps it:

- **Heaters** (HT1 "Ember", `climate.yaml`): seven glass fins behind the
  target. They have no thermometer, so the target is the hero; heating means
  drawing over 20 W. Power, target (50-86), Wattage 750 W / 1500 W (the
  level), Mode Eco / Comfort / Boost (the climate's presets), a Countdown
  (1, 2, 4 or 8 h: Home Assistant's `timer.*_heater_countdown`, which turns
  the heater off when it ends; the unit's own countdown isn't in Home
  Assistant), Child lock, Backlight, today's power, hours and kWh. Since Home Assistant 2026.10 an on
  heater reads `unknown` (Tuya's `eco` mode has no hvac_mode), so `unknown` is
  on; offline is only `unavailable`, or `unknown` with the power plug unreadable.
- **Air Purifiers** (DY1 rotor, `climate.yaml`): ten blades lit to the speed
  (1-10), turning faster with it, the room temperature in the hub. Speed,
  Mode Off / Cool / Heat and the heat target, Auto / Manual, Airflow (Focus /
  Diffuse on the girls' units, Front / Back on M&D), Swing, Night, Sensing, air
  sensitivity, air quality (the worst sensor's band), filter (reset takes two
  taps), running and heating today. On the card: power and speed, and in Heat
  the heat target under them (Signal's HEAT TO on the card face, `templates/dyson.yaml`).
- **Lights** (LP1 "Halo", `lights.yaml`): each light a faint pane (the same
  card as every AllisonOS app) with one warm amber glowing behind it
  (255,196,128, the same for every light); rooms as drawers - closed when
  the app opens and again whenever you leave Lights, sliding open with
  their lights coming in one after another - and a disc that
  turns a whole room off (or on), All on / All off (the dashboard's list:
  not outdoors, the garage or the heaters' backlights). Each light: its
  colour mixed with warm grey, a halo by brightness, a slider and, on every
  light that dims, the 1 / 25 / 50 / 75 / 100% presets right on the pill, one
  tap each, as on the dashboard's LP1 pill (they were in the popup until
  2026-11-02); its popup has the slider and the lamps in its group. The TV strip has the
  dashboard's swatches and Custom, and sits in Living Room (2026-11-11; it was in Lounge).
  A room with two or more lights that dim (Living Room, Lounge, Kitchen, Outdoor) opens with
  an **All lights** pill: a sun for its badge, a slider and the same presets, setting every
  one of those lights at once (not the Fireplace, which is on / off only) and reading their
  average ("3 of 4 · 51%" while some are off). It sends to the lights themselves; Signal's
  pill is on a light group per room (`light.all_<room>_lights`, `configuration.yaml`).
- **Speakers and TV** (SN3, `media.yaml`): the card is Quiet stack (picked in
  `labs/speakers`, 2026-11-04; the Signal dashboard keeps its record): the
  album art as a square cover, play / pause beside it, and Next and the volume
  under them, the volume a meter of 20 bars at 5% each (tap a bar, or drag
  across; off the left end is silent; a level between steps lights the
  nearest, the number beside it exact; the lit bars bounce while it plays).
  Every speaker has a card: the ones playing, paused or on the TV a full one;
  speakers grouped together share the leader's, its meter at the loudest one's
  level, moving them all by as much, with each speaker's own meter under it
  (its name opens its bass and treble);
  the rest a slim one (a small cover that plays it, the name and state, and
  the meter; until 2026-11-04 they were chips under Not playing). The TVs have the
  same card, one each. The popup has the same cover, big (200px; it had a
  glass record until 2026-11-04), the art tinting the sky, and its volume is
  the same meter, big (it was a slider until 2026-11-04). In the popup: seek, ±15 s, mute, volume presets, shuffle,
  repeat, crossfade, favourites (`sensor.sonos_favorites` ships disabled:
  empty until it is turned on), the sleep timer, grouping, House party
  and Hand off (two taps); under the volume, Sound: bass, treble, balance and
  loudness, each speaker's own - in a group, pick whose; the Arc's home theatre
  settings, whichever speaker leads its group; the
  Apple TV's apps; the LG's power and sources. What each player can do is
  what it reports to Home Assistant.
- **Cameras** (`security.yaml`): Arm / Disarm (one tap, as on the dashboard),
  the indoor motion alert (tap to silence), the Blink cameras' latest
  stills with ACTIVE / STANDBY / OFF, how old each still is, Low battery on the
  still when `binary_sensor.<cam>_battery` is on (Blink reports only low or OK), Snapshot (Blink
  sends stills, not video; a new one takes ~8 s), motion detection, and
  pausing it for 30 min to 4 h - on the Yard's card itself, as it is used
  often, and in every camera's popup. While a pause runs, the minutes left
  show discreetly, in white, beside "Pause motion detection" (and the length picked is
  lit); another length restarts it. The pause script only says it is
  running, so the minutes are kept on the phone that started it - a pause
  started elsewhere (the dashboard, another phone) just shows "Paused".
- **The doorbell's live view**: Home Assistant's own way - it asks what the
  camera offers, then WebRTC (with the data channel a Nest asks for) or HLS.
  Checked against Home Assistant 2026.7.4's camera code and a stand-in in
  the tests, **not yet against the real doorbell**: if it fails, the popup
  says what Home Assistant answered.
- **Vacuums** (SG2, `all_devices.yaml`): the battery arc, Start / Pause,
  Dock, Stop, Find, suction (deliberately crossed: the Shark's `eco` runs
  harder, so Eco sends `normal`), Normal / Matrix, the three room buttons
  (which room is which is not known). The Ecovacs is shown, but its
  integration is not signing in, so it is unavailable.
- **Blinds** (`all_devices.yaml`): taps set the blinds' target helpers, not
  the covers, as the dashboard does (the VELUX cloud is slow; automations
  move the blinds). Both, or each; Guest mode; the departure-mode warning.
- **Nursery** (HG1, `all_devices.yaml`): the Hatch's lamp under glass. Light,
  Sound (select_sound_mode; never media_play), volume in 5s, sounds,
  Bedtime, Morning (script.hatch_bedtime with the green light), brightness,
  colours, the clock, Toddler lock. The clock's Off is only sent while the
  clock is on: on this model it is a toggle. (The dashboard's own Off button
  does not check this.)
- **Printer**: status and the four toners (20% and under is low).
- **Energy**: the estimate tiles from every view and the two Tapo plugs.
  Only the plugs and heaters are metered; Total is lighting, climate, and
  fans & dehumidifiers, not the whole house.

Scripts that wait (Snapshot, the motion pause, Hand off) are started with
`script.turn_on`, so the app is not left waiting on them.

## Energy

Each view with estimated devices starts with a round Liquid Glass pill (the
bolt in a gold disc): their power **now**,
**today** and **this month** (with the month's cost at $0.13/kWh), from Home
Assistant's own totals - the house on Favorites, climate plus fans &
dehumidifiers on Climate, lighting on Lights, the TV on Media. Tap it for
each device's power now. Each device's popup has an **Energy** section.

- **Metered**: the two heaters (now, today) and the two dehumidifiers (now,
  today, month), from their own power sensors and plugs.
- **Estimated**, with Home Assistant's formulas: lights 10 W a bulb (12 W the
  TV strip) by brightness; the ACs while cooling (2,710 / 2,060 / 730 W;
  heating isn't counted, the Living Room's is gas); a Dyson 1,500 W while its
  element heats, 6 W while the fan runs (today from its heating and running
  hours); the TV 120 W on, 0.5 W off (today and month: it is the whole TV
  total).
- Nothing is shown for a device Home Assistant doesn't estimate: speakers,
  Apple TV, cameras, vacuums, the Hatch, the printer, outdoor lights.
- **Today per device**: Home Assistant keeps a daily meter for each estimated
  device (ha-config's `sensor.est_<device>_daily_energy`: the lights, ACs and
  Dysons; daily only), shown once that sensor exists - they count from Home
  Assistant's restart after that change. Month stays per category.
- The Windmill counts while it is inferred to be cooling, here and in Home
  Assistant's climate total (it never reports cooling itself).

## Thermostat schedules

Each thermostat shows where it is in its schedule, as Home Assistant's
scheduler card does. The schedules are the **Scheduler** integration's
(`custom_components/scheduler`), kept inside Home Assistant rather than in
ha-config, so the app finds each `switch.schedule_…` that lists the
thermostat in its `entities`.

- **The card** says the next change and what it sets ("10 PM → 64–78°"),
  from the schedule that changes next.
- **The popup** has a Schedule section: each schedule, the days it runs, every
  step with its time and what it sets, the step under way lit as **Now**, the
  next one with when it starts, and a switch to pause or resume the schedule.
- The step under way is Scheduler's `current_slot`; a schedule of start times
  only leaves that empty, so it is then the step before `next_slot`.
- A thermostat with no schedule says so (a schedule kept in the Nest app
  isn't visible to Home Assistant).

## Automations

Every automation in Home Assistant (`automations.js`), each with a switch
to turn it on or off. Nothing here runs one - that stays in Home Assistant.

- **The view is the names and their switches**, by group, so it stays
  uncluttered: "Off" or "Running now" under a name only when it is. The
  line beside its name says how many are running, ran today and are off.
- **The switch** (on the row, and **On** in the popup) calls
  `automation.turn_on` / `turn_off`. It shows the tap at once and holds it
  until Home Assistant reports it (or 20 s), as every device's switch does.
  An automation that is off won't run until it is switched back on. One
  that is unavailable, or only in the copy, has no switch to use.
- **Tap a name** for its popup: its **status** (On, Off, Running now) and when
  it last ran, then the devices it **controls**, each with what it does to it
  on the right ("Turns off", "Sets to 25%", "Opens") and its state now under
  its name ("Now 25%"), and those it **watches**, then what it does (its description's
  first sentence), when it **runs** (its triggers in words: "At 8:30 AM",
  "1 h before sunset", "When Elena arrives home"), **only if**, who it
  notifies, the scripts it starts, the helpers it uses and the whole
  description.
- **The list and status** are Home Assistant's own `automation.*` entities,
  live.
- **Where the configs come from**: Home Assistant gives an automation's config
  only to an admin's token (`automation/config` is `require_admin`). So the
  view asks once when it is opened, and with any other token reads Home's copy,
  `automations-data.js`: ha-config's `automations.yaml` and the scripts they
  start, from `scripts.yaml`, matched on the automation's id. **Re-run
  `python3 house/tools/automations.py ../ha-config` after the automations
  change** (it writes the copy; an automation made in Home Assistant's editor
  and not in the copy says so in its popup). One in the copy that Home
  Assistant doesn't have is listed under **Not in Home Assistant**: removed
  there, or turned down by Home Assistant for a mistake in it.
- **Devices** are read out of the config: every `entity_id`, every entity a
  template or variable names, and those worked through a template: the
  entities of that kind handed to the script it starts (Home's three cameras,
  not the Yard only named in its push), else those it names anywhere, else
  those its template makes from others (`replace('input_number.', 'cover.') |
  replace('_target', '')`: the blinds; `'camera.' ~ r` over a list). The
  actions' (and their scripts') are what it controls; the triggers' and
  conditions', what it watches. Sensors and people are only ever watched; a
  script a template only checks is read, not started; a script's own
  notification isn't the automation's.
- **Groups**, as Home Assistant's own list of them: Routines (Goodnight, Mom's
  Awake and its reminder, Away, Home, Babysitter, or anything working three
  kinds of device), then by its name ("Blinds - ...", "Hatch - ...") or the
  kind it works most: Climate, Lights, Blinds, Security, Media, Nursery;
  Notifications (sends one and works no device); Behind the scenes (only the
  dashboard's helpers).
- **Preview**: the copy's automations, all on, with the sample devices.

The Signal dashboard has had its own Automations view since 2026-10-22
(ha-config `views_signal/automations.yaml`): the same switches, grouped as
ha-config's `AUTOMATIONS.md`, with what starts each and when it last ran on
the row; its details are Home Assistant's own dialog, not a popup like this.

## Updates

Every update Home Assistant has waiting, to install from Home instead of Home Assistant's own Settings > Updates
(`updates.js`). Each is one of Home Assistant's `update.*` entities, live: on while a newer version is out, with
its installed and latest versions, a summary, a link to the release notes and, while installing, how far it has got.

- **The view**: **Home Assistant** first (Core, the OS, the Supervisor), then **Add-ons and devices**, then
  **Skipped**. Each on a line with its versions ("2026.11.3 → 2026.12.0") and **Install**; while it installs, a
  progress bar. Nothing waiting: "Everything is up to date". How many are waiting is on the view's icon in the bar.
- **Install** calls `update.install`. Core and the OS restart Home Assistant (the OS, the whole machine), so they
  take a second tap ("Tap again", and the line says Home Assistant restarts); Home reconnects by itself.
- **Back up first**: in an update's popup, for those that can make one (Home Assistant's `backup` option): on to
  start with for Core and the OS, off for the rest; the switch is remembered until Home is closed.
- **Update all** (two or more waiting, a second tap): installs them one after another, each waiting for the last
  to finish (`update.install` answers once it is in): add-ons and devices, then the Supervisor, then Core, which
  restarts Home Assistant at the end. The OS restarts the machine, so it is left out, for its own tap, and says so.
- **The popup** (tap a name): installed and new versions, Install, Back up first, **Skip this version**
  (`update.skip`; **Don't skip** brings it back, `update.clear_skipped`), and **What's new**: Home Assistant's own
  release notes (`update/release_notes`, asked for when the popup opens; Markdown shown as plain words), else the
  summary, and **Full release notes** (its `release_url`, https only).
- **Who can**: everyone in the family with Home connected. Home Assistant decides what a token may do, and a
  refusal shows as it comes. **Not yet tried against a real Home Assistant**: the tests use the preview's sample
  updates; whether Home Assistant lets a non-admin user's token install Core, OS and add-on updates (they go
  through the Supervisor) is unconfirmed.
- **In aOS**: while connected, Home keeps how many are waiting on the phone (`house.updates`: the count, three
  names, when), and aOS shows the count on Home's icon and a line in the morning brief ("3 Home Assistant updates
  waiting: …"), for three days after Home last saw them (`aOS/home-find.js`). The preview tells aOS nothing.

## Labs

**Labs** is a view for trying ideas live before they replace anything; it
is left out of the view bar while it has none - as now. From here so far:
the thermostat cards (design B of the second round, after G of the first),
the automation tiles (design D of four) and the backgrounds.

The backgrounds that were tried here moved to **Settings →
Background** (`bg.js`): a popup with **Colour** - **Temperature** (the
default: Google Home's grey at 72.5°F outside, eased toward a very faint
blue at 60°F and a faint red at 85°F, held beyond them; the weather pill's
reading, rechecked every 30 s and on every update), or a fixed Slate, Navy,
Sage, Dusk, Sand, Graphite, Black -
and **Movement** - Bubbles (the default: nine small, very faint glass
bubbles drifting and bouncing off the edges), Constellation, Ripples,
Aurora, Beach, None. Each colour has a pale twin for light mode. Kept on the phone; drawn on one canvas at ~30 fps,
paused while the app is hidden, still with reduced motion.

## Connecting to Home Assistant

The gear (top right) opens Settings, laid out like every other aOS app's (`../home/settings.js`:
Design, Background, Connected accounts, and a Done tick): the Home Assistant **address** and a
**long-lived access token**. Both are kept in `localStorage` on that phone
and go nowhere except to that address.

- **Address**: it has to be **https** and reachable from the phone, such as
  your **Nabu Casa** address (`https://….ui.nabu.casa`; in Home Assistant,
  Settings → Home Assistant Cloud, under Remote Access). A local
  `http://homeassistant.local:8123` address does not work: the app is served
  over https, and browsers block an https page from opening an http
  connection. A pasted dashboard link is fine; only its origin is kept.
  For the family it fills itself in: the owner saves it once in aOS (Your
  account → **Home Assistant address**), and Home, signed in to the family
  account (`../home/account.js`), puts it in the box while the box is empty.
  Signed out, **Use your family's address** asks for Face ID first.
- **Token**: in the Home Assistant app, **☰** → your name (bottom of the
  menu) → **Security** (bottom bar) → **Long-lived access tokens** → **Create
  token**, named **AllisonOS <your name>**, then **Copy** (it's shown only
  once). The token can do anything your user can, so it is worth making one
  just for this app, which you can delete there at any time to cut it off.

**Shown, not just told** (`haguide.js`): while no token is saved, the top of
the sheet plays those steps on a small iPhone running the Home Assistant app
(drawn after its 2026.9 screens, dark; a likeness, with a made-up token),
with a finger and a numbered caption, named after the signed-in person. With
a token saved it's behind **Show me how**. The first time Home opens from the
Home Screen with nothing saved, the sheet opens by itself once its
walkthrough has finished (once only: `house.guided`).

Once saved, the sheet opens **locked**: it shows the address and "Saved"
for the token, never the token itself, and nothing is put back in a text box.
When editing, leave the token box blank to keep the saved one.

### Settings PIN

**Change** and **Disconnect** need a 4-digit PIN, so the address and token
cannot be changed or wiped by accident. You choose it once the first
connection works (or the first time you change or disconnect, if you
connected before PINs existed). Five wrong tries in a row and the pad rests
for 30 s. **Forgot PIN?** (two taps) erases the address, token and PIN
together, so it cannot be used to get round the PIN; paste them again to
reconnect. The PIN is kept as a salted SHA-256, not as the digits.

The PIN guards against accidents, not against someone with your unlocked
phone and the know-how to read browser storage: it does not encrypt the
token, because the app needs the token to connect without asking each time.

### Sharing with another device

Locked sheet → **Share with another device** (asks for the PIN). The token
itself never leaves the phone:

1. Home Assistant makes a **new long-lived token just for this share**
   (`Home share <time>`, good for one day at most).
2. The app shows a random **10-character code** (letters and digits) with a 5-minute countdown, and
   makes a link (`…/house/#join=…`) holding the address, that token and the
   time it runs out, encrypted with the code (AES-GCM, key by PBKDF2-SHA-256,
   310,000 rounds). **Send link** opens the share sheet; **Copy link** copies
   it. Tell the person the code separately (not in the same message).
3. On the other device, opening the link (or pasting it into **Address**)
   shows **Join Home**: the code and a name for the device. It connects with
   the share token, makes **its own** long-lived token
   (`Home · <name> (<date>)`, ten years), deletes the share token, and asks
   for its own settings PIN. On a device already connected, joining needs
   that device's PIN.
4. **The 5 minutes are enforced by Home Assistant**, not only by the app: at
   0:00 the sharing phone deletes the share token if it is still there.
   If the app was closed before then, any device signed in as you deletes
   share tokens over 5 minutes old when it next connects, and Home
   Assistant itself ends them after a day. Joining also refuses a link over
   5 minutes old.

Every joined device **connects as you**, with everything you can do in Home
Assistant. Remove one in Home Assistant: your profile → Security →
Long-lived access tokens → its `Home · …` token. On an iPhone, Safari and a
Home Screen app keep separate storage, so add Home to the Home Screen first,
then paste the link into Address there (the Join screen says so in Safari).
The link points at the copy of the site it was made on (GitHub Pages or the
Cloudflare one).

### Devices with access, and alerts

Locked sheet → **Devices with access** (asks for the PIN) lists everything
that can get into Home Assistant as you (`auth/refresh_tokens`), newest
first: devices that joined by a share link (`Home · <name>`), share links
still in flight, other long-lived tokens, and sign-ins from the Home
Assistant app or a browser. **Remove** (two taps) deletes one and it stops
working at once; this device's own is marked and left to Disconnect.

Alerts come from Home Assistant, not the app (ha-config: `access_watch.py`,
`sensor.home_access`, automation `security_new_access`). Once a minute HA
reads its own login store (`.storage/auth`) - names, ids, kinds and times,
never the token values - and pushes to Tom's and Elena's iPhones and the
Pixel Tablet whenever a new one appears. Because it reads HA's store rather
than anything the app reports, it also catches a token used by hand by
someone who got a link and its code.

### Security

- **Nothing secret is in this repository.** The address and token exist
  only in the phone's browser storage. Anyone copying the code gets an app
  that asks for *their* Home Assistant; the entity ids in it are names, not
  keys.
- **Camera stills and album art** load from your Home Assistant address with
  the short-lived token Home Assistant puts in each picture's address (it
  changes every few minutes); nothing else is loaded from anywhere.
- **The token can do anything your Home Assistant user can**, not only the
  devices here. If it might have leaked, delete it in your Home Assistant
  profile (Security → Long-lived access tokens) and it stops working at once.
- **Every app on the same site shares that storage**, so a bug in one
  AllisonOS app that ran someone else's script could read it. Keep that in
  mind when an app shows outside content.
- **The site is the Cloudflare one** (`tomallison24-news.pages.dev`), behind
  Cloudflare Access. The old GitHub Pages copy is retired: it only sends people
  on, and forgets what AllisonOS kept there (`.github/pages-moved.html`).

On iPhone, the app on the Home Screen keeps its own storage, apart from Safari,
so the token entered in Safari isn't there: enter it (or use a share code) once
in the installed app.

### How it talks to Home Assistant

One WebSocket to `<address>/api/websocket`, with the same messages Home
Assistant's own JavaScript client (home-assistant-js-websocket) uses:
`auth` with the token, `subscribe_entities` for the states and their
compressed changes, `call_service` for every control. WebSockets are not
subject to the browser's CORS rules, so nothing needs adding to
`configuration.yaml`. It pings every 30 s and on waking, and reconnects on
its own (1, 2, 5, 10, then every 30 s).

**Getting connected is a race.** A phone on a poor network, or Home Assistant's
remote link waking up, can stall one connection attempt for a long time while
the next goes straight through. So a socket that has not been answered in 4 s
is not given up on: a second opens beside it, a third at 9 s, and the first
Home Assistant answers is kept and the rest closed. Only when none has got
through in 25 s does it say so ("did not answer ... within 25 seconds") and
wait before a new round. (Each attempt used to get 12 s and then start again
from nothing: three stalled tries in a row took 44 s, and an answer that
needed more than 12 s never connected.) `scripts/connect-test.mjs` plays it
with a stand-in Home Assistant: stalled, slow, silent, token refused, hung up.

Signing in with your Home Assistant password (its OAuth flow) instead of a
token is possible later. It was left out of this first round because it makes
cross-origin `fetch` calls to `/auth/token` that may need CORS set up, and
because the redirect away and back is unreliable in an iPhone home-screen app.

## Adding devices

The dehumidifiers are `UNITS` and the thermostats `THERMOS` in `app.js`.
Every other family is its own file - `heaters.js`, `dysons.js`, `lights.js`,
`media.js`, `security.js`, `around.js`, `favorites.js` - with its devices in
a list at the top (entity ids, colours). `devices.js` has what they share:
`family()` adds a section to one of the views, and the cards, popup,
sample states and preview are the family's own.

## Ipsy in aOS

Home has no chat of its own, but Ipsy in aOS works the house through it: `ipsy-tools.js` (the last
script, so it reads the app's own lists and `ents` by name) offers aOS three tools as
`AllisonOS.ipsyTools`, described to Claude in `server/ipsy-house.js`. aOS opens Home out of sight and
runs them here, on this phone's own Home Assistant connection: the token never leaves the phone, and
Claude only sees device names and states.

- `list_devices`: every device on Home's cards, how it is now, and what Ipsy may do with it; the
  automations with kind `automation`.
- `control`: one device by its entity id, and only one on Home's cards. What it may do is decided here,
  by what the device is, never by what Claude asks:
  - **at once, with Undo** (it puts back how the device was): lights, thermostats, air purifiers,
    dehumidifiers, speakers and the TVs, vacuums (Undo sends a started vacuum home);
  - **asks first**, with Yes and No in the chat: heaters, the blinds, an automation on or off;
  - **never**: the alarm, cameras and the doorbell, locks. Ipsy can say how they are, and `open_home`
    opens Home for the person to do it.
- `open_home`: Home on screen, behind the chat.

In the preview (no Home Assistant on the phone) every tool says Home isn't connected. A change here
doesn't change how a device works on Home's cards or the Signal dashboard (ha-config): it is the same
service calls the cards make. `node house/scripts/ipsy-test.mjs` tests it against a stand-in Home
Assistant.

## Icons

`node house/scripts/make-icons.mjs` draws both designs' icons:
`icon-512.png` and `icon-180.png` from `icon.svg` (Vintage: a cream house on
mustard with a teal sun and a burnt-orange pill), and `icon-glass-512.png` and
`icon-glass-180.png` from `icon-glass.svg` (Standard: a white house with its
window cut out, on sand, one of the Sea glass tints). `../home/design.js` puts
the one for the design picked on the page.

## Tests

`node house/scripts/app-test.mjs` (CI runs it, `apps-check.yml`) opens Home in
its preview at iPhone size, light and dark: it opens on Favorites, the lamps'
night moon (1%) and sun (100%) chips work, every view in the bar at the bottom opens
in one tap with something in it, and nothing errors or trips the page's policy. It also
covers both designs: Vintage by default (Futura, flat cream or walnut cards,
the sky's ground, the mustard sun, the Retro colours the scripts draw, no
Background row), Standard (the Vintage block off, no sky, the Sea glass ground
and icon, the background back), Settings → Design switching both ways at once
and kept across a reload, and the old Home Vintage address (served from
`house/`, as the deploy does) moving that app's data over once.
`node house/scripts/connect-test.mjs` (CI too) plays the connection race.
