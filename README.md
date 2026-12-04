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
- Recruiting offers come in senior year, depending on your results.
- College runs four seasons, ending at the NCAA meet. After that, turn pro (or not) and race the senior circuit: Cinque Mulini, Edinburgh, Parliament Hill, national trials and the World Championships.
- Three rivals grow up alongside you and keep turning up at the big meets. Head-to-head records are kept.

**Team manager.** Take over a high school or college programme as a rebuild, contender or powerhouse.
- Set the racing seven, each runner's racing style and training load, and a pack leader for the pack runners to follow.
- Write the team's weekly training.
- Coach the race live: tap a runner to follow them, and tell them to *Push* or *Settle*. Or simulate it.
- Teams qualify through state and regional meets (or at-large bids from the national poll in college).
- Seniors graduate every year. In college you scout and recruit, spending points on visits and offers, and not every recruit says yes. In high school, you pick freshmen at tryouts.
- The athletic director sets a goal each season based on preseason rank, and prestige moves with your results.

**Quick race.** Any course, any division, three ability levels. You are one runner in a full field.

**Course atlas.** Maps, elevation profiles and notes for all 13 courses.

## Courses

Van Cortlandt Park · Mt. SAC (Walnut) · Franklin Park · Holmdel Park · Balboa Park · Glendoveer · LaVern Gibson (Terre Haute) · Thomas Zimmer (Madison) · Parliament Hill · Holyrood Park · Moesgaard (Aarhus 2019) · Mount Panorama (Bathurst 2023) · Cinque Mulini.

Each course has its own elevation profile, named sections, terrain, width, weather and obstacles: hay bales, the Moesgaard roof and water, and the Bathurst hay and water. Each also has its own scenery. Layouts are approximations of the real courses, built from public descriptions. They are not surveyed.

## Racing

| Key | Action |
| --- | --- |
| ↑ / ↓ or W / S | Effort up / down |
| Space (hold) | Surge |
| F | Follow the runner ahead |
| A | Auto-pace |
| ← / → | Move across the course (get out of a box) |
| 1–6 | Sim speed 1× to 32× |
| V | Switch between the broadcast side view and the camera behind you |
| C | Follow another runner |
| P / Esc | Pause |

The console has the same controls as buttons, so it works on touch screens.

**Two cameras.** The side view is a broadcast-style 2.5D shot that scrolls along the course. The camera behind (*Behind* button, or V) sits over your shoulder and looks down the course: the course map's bends, elevation from the profile (slightly exaggerated), section scenery, tape, km markers, crowds, hay bales, water, the Moesgaard roof and the bridges. Your choice is remembered.

The simulation advances in equal sub-steps every frame, at any speed, so the motion stays smooth at 32×.

## How the simulation works

Each runner has ratings (Madden-style, 0–99): endurance, speed, hills, terrain, kick, racecraft and consistency. They map onto a critical-speed model:

- **Critical speed (CS)** is the pace you can hold. It comes from endurance, then gets small adjustments from day-to-day form and freshness.
- **W′ (the anaerobic tank)** comes from speed. Running above CS drains it and running below refills it. An empty tank means you bonk.
- **Course cost.** Every metre costs something: grade (uphill hurts, downhill helps until it gets too steep), terrain and mud, heat above 18 °C, and obstacles like hay bales and water. Hills and terrain ratings change how much those costs hurt.
- **Sustainable effort** comes from integrating the course cost over the rest of the race. Auto-pace and the AI use it to pick a pace that empties the tank right at the line.
- **AI tactics** (front-runner, pack, even pace, sit-and-kick) decide when they spend W′.
- **Pack running.** Drafting saves about 3%. Narrow sections cause blocking, and runners need to find a gap to pass.
- **Team scoring** is standard XC: the top five score and the 6th and 7th displace. The 6th runner breaks ties. Pro meets score four of six.

## Tests

```bash
npm test
```

Headless checks of every course, believable winning times, the scoring rules, a full career season and a full manager season with recruiting.

## Layout

```
index.html, css/style.css
js/main.js                 boot, title screen with a live attract-mode race
js/util.js                 RNG, formatting, DOM and colour helpers
js/data/                   courses, divisions, team and name pools
js/sim/athlete.js          ratings → physiology
js/sim/race.js             the race engine and team scoring
js/render/                 side-view scene, chase camera (chase.js), runner figures, maps and profiles
js/game/                   training, schedules, fields, career and manager logic
js/ui/                     screens: quick race, race HUD, results, career, manager
```

Saves are kept in the browser's localStorage.
