# Harrier

A cross country running game in the browser: race the sport's most famous courses as a runner, play a career from freshman year to the world championships, or run a programme as its coach.

No build step and no dependencies. It is plain ES modules, a canvas and two web fonts.

```bash
npm start
```

Then open http://localhost:8080. Any static file server works (`python3 -m http.server` too). It has to be served over HTTP, because browsers block ES modules on `file://`.

## Modes

**Career.** Create a runner: name, look, school, talent and type (all-rounder, grinder, climber, kicker, mudder). Each week you choose a training focus and mileage, then race the meets on your schedule.
- Fitness and fatigue follow an impulse-response model.
- Injury risk rises when you train tired or jump your mileage.
- Championships qualify you for the next round: conference, state, regional, then nationals.
- The weekly hub shows your race-day form for the plan you've chosen (fitness against fatigue, and what it's worth in seconds over the next race), with a 16-week form chart.
- **Recruiting.** From sophomore year college coaches start watching, based on your big-meet results and your best course-adjusted 5K. Their letters, calls and offers arrive in an inbox. Offers show the scholarship (full, partial or none; Ivy League schools give no athletic scholarships, so they offer need-based aid instead), the coach and their training philosophy, the conference, the home course and where you'd sit on the roster. Strong juniors get early offers.
- **Visits and signing day.** As a senior you get five official visits, where you see the exact roster you'd join and a coach may improve the offer. Commit, decommit, then sign on signing day. A weak career still gets walk-on tryouts.
- **College.** Four seasons of eligibility at one of 66 real NCAA Division I programmes, with 8K and 10K races for men and 6K for women. The schedule runs from a home opener through the Four Lakes and Pre-Nationals invitationals to your conference championship, your NCAA region's regional and the NCAA meet. Teams qualify from regionals or through at-large bids from a moving national poll, and individuals can qualify alone.
- **Programmes.** The schools, their colours, their 2026 conferences (Big Ten, Big 12, SEC, ACC, Big East, Ivy League, Big Sky, Pac-12, Mountain West and American) and their NCAA regions (Northeast, Mid-Atlantic, Southeast, South, Great Lakes, Midwest, South Central, Mountain and West) are real. Each school has a men's and a women's strength based on recent results, so NC State's women are a power and their men are good, and West Virginia, Utah and Oregon State have women's teams only. The programmes that live at altitude (Northern Arizona, BYU, Colorado, Air Force, New Mexico, Wyoming and others) give your endurance gains an altitude bonus. Coaches, their training philosophies and every athlete are invented. High school teams are fictional.
- The coach picks the travelling seven on rating and form, so fitness decides whether you race the big meets. Your coach's philosophy changes your training, injury risk and morale. You can redshirt once, and with no scholarship you work a campus job.
- **Transfer portal.** Between seasons, stay or enter the portal. Transferring changes your coach, teammates, conference and home meets.
- After college, turn pro (or not) and race the senior circuit: Cinque Mulini, Edinburgh, Parliament Hill, national trials and the World Championships.
- **Track season.** After every cross country season comes a winter break and a spring outdoor track season, on the same weekly training (with a *Track sessions* focus: race-pace reps, 200s and strides for speed and kick). Pick a main event and, if you like, a second one to double: 1600 m and 3200 m in high school, 1500 m, 5000 m and 10,000 m in college and as a pro. Each meet is raced live or simulated, one event after the other; the second race of a double costs about 1%. A save taken between the two races picks up where it left off. Track season is optional: you can skip straight to the off-season.
  - High school: a home opener, a local invitational, the big relays meet (Mt. SAC Relays at Hilmer Lodge Stadium, the Drake Relays, or Hayward Field), league, sectional, state, and Outdoor Nationals at Hayward. The top four at the sectional (or anyone under the state standard) go to state, and the top three at state (or under the nationals standard) go to nationals. Most meets allow a double; the relays meet and nationals are one event.
  - College: a home opener, the Mt. SAC Relays, the Drake Relays, the conference championships, the NCAA East or West First Round and the NCAA Outdoor Championships at Hayward. A season best under the First Round standard puts you on the regional list (the hub shows roughly where you rank), and the top 3 in a 1500 heat, 6 in a 5000 heat or 12 in the 10,000 at the First Round make the final. Top eight at the final is an All-American, and that helps a pro contract too.
  - Pros: the Mt. SAC and Drake Relays, the Prefontaine Classic at Hayward, and the US Championships, where the top three make the national team.
  - Personal records and season bests are kept for every event, with the track results history, in the hub, the season summary and the career summary. Fields are 12–16 runners (20–24 in a 10,000), one per school or club, and there's no team score.
  - High school track PRs and track championship results count in recruiting: coaches mention your 1600 or 3200 in their letters and offers, and the recruiting board shows your track PRs and big track results. Signing day comes at the end of senior year, after the track season.
- Three rivals grow up alongside you and keep turning up at the big meets, cross country and track. Head-to-head records are kept.

**Team manager.** Take over a high school or college programme as a rebuild, contender or powerhouse.
- Set the racing seven, each runner's racing style and training load, and a pack leader for the pack runners to follow.
- Write the team's weekly training.
- Coach the race live: tap a runner to follow them, and tell them to *Push* or *Settle*. Or simulate it.
- Teams qualify through state and regional meets (or at-large bids from the national poll in college). College teams race their real conference championship and their NCAA region's regional.
- Seniors graduate every year. In college you scout and recruit, spending points on visits and offers, and not every recruit says yes. In high school, you pick freshmen at tryouts.
- The athletic director sets a goal each season based on preseason rank, and prestige moves with your results.

**Quick race.** Any course, any division, three ability levels. This mode is about tactics, not training: there is no fitness or form, and everyone starts fresh. You pick what kind of runner you are (all-rounder, kicker, grinder, climber or mudder), and the briefing gives you a goal place, the wind and the three rivals to watch, with their strengths and how they like to race. Wind matters: a headwind costs more on open ground, and tucking in behind someone saves most of it. When you surge, rivals decide whether to go with you, based on how close they are, how they race and how much they have left. The HUD shows who's near you and whether they look easy, are working, are hurting or have blown up.

**Track.** Quick race has a second tab for the track: Hayward Field, Drake Stadium or Hilmer Lodge Stadium. High schoolers run the 1600 m and 3200 m, and college and pro runners run the 1500 m, 5000 m and 10,000 m. It's one runner per school or club and there's no team score. The 1500 starts on the waterfall line at the 100 m mark and the 5000 at the 200 m mark. After the break everyone cuts in to lane one, and a lane out costs you about 7 m a lap on the bends. The HUD counts laps, gives your last lap split and pace per lap, and the bell rings for the last lap.

**Course atlas.** Orienteering-style maps (contours and hill shading, open land and forest, the course in magenta with km marks), elevation profiles and notes for all 13 courses.

## Courses

Van Cortlandt Park · Mt. SAC (Walnut) · Franklin Park · Holmdel Park · Balboa Park · Glendoveer · LaVern Gibson (Terre Haute) · Thomas Zimmer (Madison) · Parliament Hill · Holyrood Park · Moesgaard (Aarhus 2019) · Mount Panorama (Bathurst 2023) · Cinque Mulini.

Each course has its own elevation profile, named sections, terrain, width, weather and obstacles: hay bales, the Moesgaard roof and water, and the Bathurst hay and water. Each also has its own scenery and the landmarks you'd know it by: the Van Cortlandt House beside the Flats, the stadiums at Mt. SAC and Franklin Park, the California Tower over Balboa Park, the London skyline from Parliament Hill, Arthur's Seat above Holyrood, the Moesgaard manor, the Mount Panorama pit buildings and the mills and church at San Vittore Olona. Landmarks keep their place on the map, so they come into view as the course turns towards them.

Nine courses are traced on real map data: Van Cortlandt Park, Mt. SAC, Franklin Park, Holmdel Park, Glendoveer, LaVern Gibson, Thomas Zimmer, Parliament Hill and Holyrood Park. Their maps follow the park paths, tracks and mown lanes in OpenStreetMap, or cross open grass where the race does. Their profiles are sampled every 20 m along the traced route from a terrain model and lightly smoothed. The US courses use USGS NED 10 m, and Parliament Hill and Holyrood use EU-DEM 25 m. Landmarks on these courses sit at their real positions. The route a race takes through a park is reconstructed from course descriptions and the mapped paths, so a meet's exact turns can differ. These courses carry a `source` field in `js/data/courses.js`. Balboa Park, Moesgaard, Mount Panorama and Cinque Mulini are still approximations built from public descriptions, because their race routes are laid out across open fields that the map doesn't show. Their layouts aren't surveyed, and their landmark positions are approximate.

Course maps traced on OpenStreetMap data © OpenStreetMap contributors (ODbL). Elevation from the USGS National Elevation Dataset (10 m) and EU-DEM (25 m), served by OpenTopoData. The atlas shows each course's sources.

## Distances and times

The distances are the real ones. High school races are 5K, except at Van Cortlandt Park, where they're 2.5 miles (4.02 km), and Mt. SAC, where the course is 2.93 miles. College men run 8K and college women 6K, NCAA nationals are 10K and 6K, and the pros run 10K, except at Parliament Hill, where the English National is 12K for men and 8K for women. Moesgaard and Bathurst use their championship distances: 10.24 km for Aarhus 2019 and 10 km for Bathurst 2023.

Winning times are calibrated against real races. An average-strength field at a championship should land close to real results:

| Race | Simulated winner, men / women |
| --- | --- |
| Van Cortlandt HS, 2.5 mi | 12:15 / 14:02 |
| Mt. SAC HS, 2.93 mi | 14:27 / 16:32 |
| LaVern Gibson, NCAA 8K / 6K (men run 10K at nationals: about 28:25) | 23:11 / 19:32 |
| Aarhus 2019, 10.24 km | 31:36 / 35:57 |
| Bathurst 2023, 10 km | 29:03 / 33:05 |
| Track, college 1500 / 5000 / 10,000 | 3:35 / 13:35 / 27:52 · 4:11 / 15:34 / 31:55 |
| Track, pro 1500 / 5000 / 10,000 | 3:31 / 13:27 / 27:37 · 4:03 / 15:15 / 31:31 |

The two world championships can be checked against their results: Aarhus 2019 was won in 31:40 and 36:14, and Bathurst 2023 in 29:17 and 33:48. The other courses were tuned to typical winning times at their big meets, and the track to typical NCAA and professional winning times. The simulated track times are within about 3% of those.

Women's critical speed is 12% below men's of the same rating, about 13.5% more time per km, which is the gap seen at every level. Cross-country ground costs 1.5% more than a measured road even on good grass, and rough courses (Moesgaard's tussocks) add more. On the track, short events lean on the anaerobic tank more than long ones, so a pure endurance runner has a smaller tank there.

## Racing

| Key | Action |
| --- | --- |
| ↑ / ↓ or W / S | Effort up / down |
| Space (hold) | Surge |
| F | Follow the runner ahead |
| A | Auto-pace |
| ← / → (hold) | Steer across the course: take the inside of bends, get out of a box |
| 1–6 | Sim speed 1× to 32× |
| V | Switch between the broadcast side view and the camera behind you |
| G | Switch between cartoon and realistic graphics |
| C | Follow another runner |
| P / Esc | Pause |

The console has the same controls as buttons, so it works on touch screens.

**Watching.** When you finish, *Watch the rest* swaps your controls for a spectator console. You can also pick *Watch it* in quick race. The **Director** camera picks what's worth seeing: a fight for places, someone closing on the line, your teammates or the leaders. It holds a shot long enough to see it play out and moves on when that runner finishes. **Finish line** parks the side-view camera on the line and calls the next runner in. **Leader**, **Your team** and ◀ ▶ follow a runner yourself. Below the buttons are the last four finishers with their gaps, the live team scores and how many are still out. It runs at 4×. The speed buttons still work, and **Results** skips to the end.

**You can run a bad race.** The effort dial goes from 70% to 140% of your critical speed, and nothing paces you unless you turn on auto-pace. Run the tank dry before the last 150 m and you blow up: you slow to 80–94% of your critical speed until the reserve is a third full again, and each blow-up costs you 2% for the rest of the race. Go out too hard and you can lead at 1K and finish 40th.

**Falls.** Packs jostle. Rubbing shoulders, clipping the heels of the runner in front, or steering into someone carries a small chance of going down. The chance is higher in the start crush, in mud, on downhills and at hay bales and water, and when you've blown up. Good racecraft lowers it. A fall costs about 3–6 seconds and a little of your reserve, and a runner down in front of you can take you with them. Expect about one fall in an 84-runner high school race and a handful in a 200-runner championship. Falls are rare on the track. The HUD warns you when it's getting physical (on Hints and Full assists). In the career a bad fall can cost you a week with a twisted ankle.

**Assists** (chosen on the start screen, remembered):

- **Full**: the green pacing arrow, the "kick now" call and auto-pace.
- **Hints**: warnings only ("empty in 300 m", bends ahead). You judge the pace.
- **None**: the gauge, the reserve and your legs.

**Racing line.** Bends are measured from the course map. Running the inside of a bend covers fewer metres and running wide covers more, up to 12% on a tight turn. The AI cuts to the inside, and better racecraft cuts it tighter. Your line is yours: hold ← or → to move, let go to hold that line.

**Two cameras.** The side view is a broadcast-style 2.5D shot that scrolls along the course. The camera behind (*Behind* button, or V) sits over your shoulder and looks down the course: the course map's bends, elevation from the profile (slightly exaggerated), section scenery, tape, km markers, crowds, hay bales, water, the Moesgaard roof and the bridges. Your choice is remembered.

**Two graphics styles.** *Cartoon* is flat colour and clean shapes. *Realistic* lights everything from the sun's side: trees built from leaf clusters, textured grass, mud and dirt, shaded clouds, haze over distant scenery and a filmic colour grade. It is drawn, not photographic. Switch on the start screen, in the pause menu or with G.

On phones the console stays one height so the picture doesn't jump, the side view zooms in when the phone is upright, and a phone held sideways gets a slim console.

The simulation advances in equal sub-steps every frame, at any speed, so the motion stays smooth at 32×.

## How the simulation works

Each runner has ratings (Madden-style, 0–99): endurance, speed, hills, terrain, kick, racecraft and consistency. They map onto a critical-speed model:

- **Critical speed (CS)** is the pace you can hold. It comes from endurance, then gets small adjustments from day-to-day form and freshness.
- **W′ (the anaerobic tank)** comes from speed. Running above CS drains it and running below refills it. An empty tank before the closing 150 m means a blow-up: a hard slowdown until it refills to 35%, and 2% off CS for the rest of the race (up to 10%). In the closing 150 m an empty tank only caps you at 97% of CS.
- **Course cost.** Every metre costs something: grade (uphill hurts, downhill helps until it gets too steep), terrain and mud, heat above 18 °C, and obstacles like hay bales and water. Hills and terrain ratings change how much those costs hurt.
- **Sustainable effort** comes from integrating the course cost over the rest of the race. Auto-pace and the AI use it to pick a pace that empties the tank right at the line.
- **AI tactics** (front-runner, pack, even pace, sit-and-kick) decide when they spend W′.
- **Pack running.** Drafting saves about 3%. Narrow sections cause blocking, and runners need to find a gap to pass.
- **Wind.** Each venue has a typical wind, randomised per race. Its effect depends on how exposed each section is: full on open grass, a quarter of it in the woods. Sitting in behind someone saves about three quarters of the extra cost.
- **Covering moves.** A surge (relative to a runner's recent effort, so a downhill doesn't count) makes nearby rivals decide whether to go with it.
- **Team scoring** is standard XC: the top five score and the 6th and 7th displace. The 6th runner breaks ties. Pro meets score four of six.

## Tests

```bash
npm test
```

Headless checks of every course, believable winning times (cross country and track), the scoring rules, a full career season, a full manager season with recruiting, and the college career: offers, visits, signing day, a college season, redshirting, transfers and old saves loading, the track season (full high school, college and pro track seasons, doubles, PRs and season bests, qualifying by place and by standard, track PRs in recruiting, and saves from before the track season or taken mid-meet), and that every college programme has a real conference and region and that every conference championship has enough teams.

## Layout

```
index.html, css/style.css, css/career.css
js/main.js                 boot, title screen with a live attract-mode race
js/util.js                 RNG, formatting, DOM and colour helpers
js/data/                   courses, divisions, team and name pools
js/sim/athlete.js          ratings → physiology
js/sim/race.js             the race engine and team scoring
js/sim/plan.js             the course plan on the ground: smoothed map, tangents, curvature
js/render/                 side-view scene, chase camera (chase.js), landmarks, runner figures, maps and profiles,
                           realistic-style lighting and textures (realism.js)
js/game/                   training, schedules, fields, career and manager logic, college programmes
                           and conferences (programs.js), recruiting and transfers (recruiting.js),
                           the career track season (track.js)
js/ui/                     screens: quick race, race HUD, results, career, recruiting, manager
```

Saves are kept in the browser's localStorage. Saves from versions with the old fictional colleges still load: each fictional school becomes a similar real programme (`LEGACY_IDS` in `js/game/programs.js`).
