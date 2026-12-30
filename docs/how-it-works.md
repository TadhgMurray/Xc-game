# How it works

## How the simulation works

Each runner has ratings (Madden-style, 0–99): endurance, speed, hills, terrain, kick, racecraft and consistency. They map onto a critical-speed model:

- **Critical speed (CS)** is the pace you can hold. It comes from endurance, then gets small adjustments from day-to-day form and freshness.
- **W′ (the anaerobic tank)** comes from speed. Running above CS drains it and running below refills it. An empty tank before the closing 150 m means a blow-up: a hard slowdown until it refills to 35%, and 2% off CS for the rest of the race (up to 10%). In the closing 150 m an empty tank only caps you at 97% of CS.
- **Course cost.** Every meter costs something: grade (uphill hurts, downhill helps until it gets too steep), terrain and mud, heat above 18 °C, and obstacles like hay bales and water. Hills and terrain ratings change how much those costs hurt.
- **Mud lines** (`js/sim/mudLines.js`). The mud a runner pays for is the mud on their own line: soft ground is split into 1.5 m strips across the course, each churned by the runners who cross it, saturating after a few hundred passes (faster and deeper in the rain). A well-used strip can churn up to 2.2 times as deep as the meter as a whole could, and an unused one stays firmer than the course's starting going, set so a field's average time is about what it was before the ground had strips. The pacing integral still uses the meter's average.
- **Sustainable effort** comes from integrating the course cost over the rest of the race. Auto-pace and the AI use it to pick a pace that empties the tank right at the line.
- **AI tactics** (front-runner, pack, even pace, sit-and-kick) decide when they spend W′.
- **Pack running.** Drafting saves about 3%. Narrow sections cause blocking, and runners need to find a gap to pass.
- **Wind.** Each venue has a typical wind, randomized per race. Its effect depends on how exposed each section is: full on open grass, a quarter of it in the woods. Sitting in behind someone saves about three quarters of the extra cost.
- **Race-day weather** (`js/sim/weather.js`). Before the gun there's a forecast: the temperature, the sky, the state of the ground after the week, and the chances that rain arrives (or gets heavier, or clears), that the wind picks up or swings around, and at the cold venues that it comes as sleet or snow. The percentages are the real chances the race uses. During the race the weather follows from the forecast, seeded by the race, so a seed always gives the same day. Rain soaks the soft ground (grass, dirt, woods and mud; not paved, gravel or sand), and wet ground churns up faster under the field. Rain also costs a little by itself, and snow lying on the grass costs more. A wind change re-weights every section's headwind. Heavy rain from the gun is about 1.5–3% slower than a dry day, and 4–6% on a course already soaked; the commentary calls each change and names the section that will suffer. The temperature follows the time of year: each venue's usual race-day temperature is for the month of the meet it is best known for, and a meet in another month starts from the venue's climate in that month (`SEASON` in `js/sim/weather.js`), so an early September opener at Belmont Plateau is warm and the regional on the same ground in late November is cold. A meet's month comes from its week in the calendar (high school from late August to the first weekend of December, college to the NCAA championships before Thanksgiving, pros through the winter to the World Championships in March; `meetMonth` in `js/game/schedule.js`). The career and team-manager meet previews show the same forecast the race then uses, and the race-day warm-up goes by that forecast's temperature. With the weather on, the calibration table's fields average about 0.5% slower, because some days it rains; the table is run with the weather held at the venue's usual.
- **What the weather is** (`js/sim/forecast.js`, `js/data/climate.js`). Clear, partly cloudy, overcast, mist, fog, drizzle, rain, heavy rain, windy, hot, sleet or snow, each as often as the hourly records of 2005 to 2024 have it at that course in its race hours and season. It is random; a quick race or an online host can pick a kind instead, of those that come there, and it then stays all race. The table is made by `tools/climate/climate.py` (needs the network): for a new course, `pick DIR id`, `fetch DIR id` and `build DIR id`, with DIR a folder for the downloads. Races from before it (old runs, team careers begun before 2027, the race of the day before January 1, 2027, Same runner boards) go by `makeForecast` as they did. A place's odds stay as they are once players have them: the race of the day and a career's meets are worked out from them each time, so changing them would change races already run. New places are only added.
- **Weather on outdoor tracks** (`js/sim/trackDay.js`, `js/render/wetTrack.js`). Outdoor tracks have the same odds and the same choice; indoor tracks have no weather. The track's times were set against real results, which were run in ordinary weather, so each track's average day is the zero: a better day is faster than that and a worse one slower. Heat goes by the distance (`heatTime(meters, °C)`, for any event): it helps the sprints up to 400 m by 0.1% a degree and an 800 by 0.04%, does nothing to a 1500, and costs 0.2% a degree over 18°C at 3000 m and all it costs in cross country (0.4%) from 5000 m. At the world championships of 1999 to 2011, races above 25°C were about 1% faster in the sprints and 3% slower in the endurance events (Guy and others 2015, doi 10.1007/s40279-014-0277-4); 5000 m times lose 0.3% a degree past their best (Mantzios and others 2022, doi 10.1249/MSS.0000000000002769); and in 420,000 results the sprints are quickest at about 30°C and the 800 up at about 23 (Aragón and Rezazadeh, SFU discussion paper 25-02). **The slope from 800 to 3000 m is an estimate**, as no figures by themselves were found for those races, nor any for men and women apart: it is the same for both. A relay leg goes by its own length. At Monaco, whose meet is run after dark, warmth costs the pro men's races from 3000 m up a quarter of that (`mild`, docs/times.md). Rain leaves the track darker and shining, with the sky, the stands, the boards and the runners in it and a few small puddles, never muddy, and it stays wet for the rest of the race. Career and coach meets have it, shown before the meet; a team career's track meets don't yet, because players on an older version would run another race. A race saved before it has no forecast and is run again as it was, and the records of tracks have no boards by weather.
- **Snow on the ground** (`js/render/snow.js`, the `SNOW` parts of `js/render/chaseGL.js`). On a day of snow some already lies at the gun and more builds up as it falls: on the grass, on roofs, on the tops of trees, thinner where the pack runs. It is only seen; the race goes by what falls in it. Nothing lies under a roof (`roofsOf`, `sheltered`), and the rope is drawn darker against it. A race that can have no snow is drawn by the same shaders as ever.
- **Time of day** (`js/data/hours.js`). Every meet has a start time, always the same for the same meet: the real one where it is known (`js/data/startTimes.js`, each with its source), else one usual for its kind. It sets the light the race is seen in, morning, day, evening or night, and never its result. Tracks are lit at night by their masts, and courses by lamps along the way; none is run at night unless it is picked, but for the meets that really are run under lights (at Galway Downs, Great Park, Toka Sticks, Yankton Trail and Brookside, and the Terre Haute Invitational). Mist lies on about a quarter of the early morning races, where the night was cool and still, by the race's own forecast. A quick race and an online one are at random, one of the times such races really have there by the race's own seed, or at any of the four you pick; career races and the race of the day keep their own.
- **Covering moves.** A surge (relative to a runner's recent effort, so a downhill doesn't count) makes nearby rivals decide whether to go with it.
- **Team scoring** is standard XC: the top five score and the 6th and 7th displace. The 6th runner breaks ties. Pro meets score four of six.

## Layout

The home page's sidebar on a computer is one commit of its own ("Home page: the buttons in a sidebar on a computer"). To have the old home page back, find it with `git log --oneline -- css/home.css` and run `git revert` on it. The phone's home page isn't part of it.

```
index.html, css/style.css, css/career.css, css/training.css, css/tutorial.css, css/coach.css, css/multi.css, css/profile.css, css/online.css, css/split.css, css/board.css, css/courses.css, css/community.css, css/creator.css, css/field.css, css/logbook.css, css/look.css, css/manager.css, css/raceday.css, css/sprint.css
js/main.js                 boot, title screen with a live attract-mode race
js/util.js                 RNG, formatting, DOM and colour helpers
js/data/                   courses, divisions, team and name pools; the indoor venues and events (indoor.js);
                           track geometry for 400 m and 200 m ovals, turn and altitude costs (oval.js)
js/sim/athlete.js          ratings → physiology
js/sim/naming.js           runner and coach names from the pools, no repeats in a field
js/sim/stars.js            real runners in senior fields (data in js/data/stars.js)
js/sim/race.js             the race engine and team scoring
js/sim/plan.js             the course plan on the ground: smoothed map, tangents, curvature
js/sim/rating.js           course ratings, the day's conditions and performance ratings
js/sim/weather.js          race-day weather: the forecast, changes during the race, wet ground and snow
js/sim/forecast.js         what the weather is: how often each kind comes at each course (js/data/climate.js)
js/sim/trackDay.js         what the weather does on an outdoor track: the average day as the zero, heat by distance (heatTime)
js/game/meetFront.js       how strong the fields of the summer's track meets are, set to their real winning times
js/sim/mudLines.js         mud lines: the going across the course, churned where the field runs
js/sim/trackEvents.js      track event rules: the 800's lanes and pacing, the steeplechase (barriers,
                           water jump, the detour off the oval, hurdling), event specialists
js/data/hours.js           when each meet starts: the real time where known (startTimes.js), else one usual for it
js/render/light.js         the light by the time of day a race is run at (morning, day, evening, night), its
                           lamps; lightOver.js lays it over the finished picture; by day nothing is done
js/data/events.js          the track events: distances, steeplechase barrier counts, nearest events
js/render/                 side-view scene, chase camera (chase.js), landmarks, runner figures, maps and profiles,
                           cross country side-view scenery: sky, tree lines, field, running line and mud,
                           crowd and race-day furniture (sideScenery.js),
                           the behind view's cross country ground, sky and race-day scenery (chaseScenery.js),
                           the behind view's course plan, with bends no tighter than the course is wide (chasePlan.js),
                           steeplechase barriers and water jump (steeple.js), stadium stands, ad boards,
                           track markings and infield in both views (trackScenery.js),
                           a banked bend's padded side and the far side's raised band in the side view (bank.js),
                           realistic-style lighting and textures (realism.js), the pixel style: the
                           style setting, palette and sprite baking (pixel.js), pixel runners and
                           crowds (pixelPeople.js), the fans they will want next made ahead on a worker
                           (spriteBake.js, js/spriteWorker.js, spriteCrew.js), and the finer grid they are drawn on
                           (pixelFine.js), pixel trees (pixelArt.js) and the pixel ground,
                           banded skies and flat backdrops (pixelGround.js), the sun fading as the
                           weather turns (skyEase.js), baked backdrops, tree sprites and skies kept
                           between races on the same course and style (bakeCache.js)
js/game/                   training, schedules, fields, career and manager logic, college programmes
                           and conferences (programs.js), recruiting and transfers (recruiting.js),
                           the career track season (track.js), ratings on career results (bests.js), who races indoors and the indoor schedule (indoor.js), relay legs at indoor meets (careerRelay.js),
                           training weeks, workouts and the season plan (workouts.js), training
                           groups, buy-in and team talks (coaching.js), the career's rivals and
                           head-to-head records (rivals.js), season honours (awards.js), coach mode's
                           group, trust, reputation and race plans (coach.js)
js/ui/board.js            the coach's pages as papers on a board: columns, sections, parts under tabs on a phone (css/board.css)
js/ui/                     screens: quick race, race HUD, results, career, recruiting, manager,
                           coach mode (coach.js), and the training week, workout and progress panels shared by all
                           three (training.js), rivals, head to head and honours (rivals.js),
                           the training tour for new players (tutorial.js; its state on the save: js/game/tutorial.js),
                           the menus' look: runner sprites on the hub and profile, course colours for headers (look.js),
                           "Report a problem" on the title menu and the pause screen (report.js: a note, the screen, the last
                           screens and errors (errorLog.js) and a small picture, sent to server/reports.mjs and read on
                           the stats page, never shown in the game),
                           multiplayer: the way in and the online lobby (lobby.js, its teams lobbyTeams.js), the list of open races
                           and quick join (browse.js), races with several
                           players and the quick race's player rows (quickMulti.js), and the race screen's
                           multiplayer hooks: shared keyboards, controllers, touch halves, host and guest (multi.js),
                           split screen: a view each on one screen (splitScreen.js),
                           everyone's courses: the list, a course's page and sharing one (community.js)
js/game/multi.js           the kits players race in
js/game/teamCareer.js      team careers: the team, its clock, sheets of meets, catching up (no DOM)
js/ui/teamCareer.js        team career screens: making and joining a team, the team page, race day
js/net/teamStore.js        where team careers are kept: the claude.ai page database or the relay's accounts
js/net/                    online play: the wire format and its checks (protocol.js), the lobby and the
                           host's and guests' sessions, handing the lobby on (session.js), ways to connect: the
                           claude.ai room, a WebSocket relay, tabs of one browser (transport.js), the list of
                           open races (directory.js), the relay's address (config.js)
js/net/courses.js          everyone's courses, as asked for from server/courses.mjs; the game's own: js/data/starterCourses.js
server/relay.mjs           the WebSocket relay for online races (Node, no dependencies)
server/fast.mjs            the same relay on uWebSockets.js, one process per core, for a big server (server/Caddyfile)
```

Saves are kept in the browser's localStorage. Saves from versions with the old fictional colleges still load: each fictional school becomes a similar real program (`LEGACY_IDS` in `js/game/programs.js`).
