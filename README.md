# Harrier

A cross country running game in the browser: race the sport's most famous courses as a runner, play a career from freshman year to the world championships, or run a programme as its coach.

No build step and no dependencies. It is plain ES modules, a canvas and two web fonts.

```bash
npm start
```

Then open http://localhost:8080. Any static file server works (`python3 -m http.server` too). It has to be served over HTTP, because browsers block ES modules on `file://`.

## Modes

**Career.** Create a runner: name, look, school, talent and type (all-rounder, grinder, climber, kicker, mudder). Each week you plan your training, then race the meets on your schedule.
- **The training week.** Each week is seven real days: easy runs on Monday, Wednesday and Saturday, strides on Friday, key sessions on Tuesday and Thursday, and the long run on Sunday. Pick a preset week (base, threshold, intervals, hills, speed, terrain, track or recovery), then swap either session or the long run. The sessions are tempo runs, cruise intervals, 6 × 1 km at 5K pace, fast 400s, hill repeats, fartlek, race-pace reps, long runs, trail runs and progression runs. Set the mileage and turn on doubles (the same miles in more, shorter runs, which is easier on shins and feet). In a race week Saturday is the race, Friday is a jog and Thursday goes light. The week's miles drop by a fifth unless you train through it. Each session shows what it builds and what it loads.
- **Coach's plan.** By default your coach writes the week. You can take it over at any time and hand it back with one tap. In college the plan comes from your college coach's philosophy.
- **The season plan.** You peak for one championship (the last one you're sure of running, or the one you pick). The weeks count down to it: base (mileage, hills and fartlek), build (threshold and 5K-pace work), sharpen (race-pace work, a little less volume) and taper (less mileage, short and sharp). Race-pace work makes you sharper for race day. Too many weeks of it in a row leave you stale, and an easier week clears that. After the target race you're told whether the peak landed and, if it didn't, why: too much fatigue, stale legs or not sharp enough.
- **Workout results.** The key sessions are run against targets set from your coach's read of your fitness. They come back with rep splits, how they felt, and the 5K shape they show. Tired legs fade on the last reps, and a fresh runner hits the targets with room to spare. A team-mate in about your shape runs the session with you, and now and then you hear what a rival ran.
- **Decisions.** Some weeks bring one choice, with a default so it never holds you up. You might run with the top group or stick to your paces, do both sessions on heavy legs or ease off, join a team-mate for a trail long run, go to homecoming, follow the coach's suggestion, or (as a pro) go to altitude in Flagstaff. On race day you pick a warm-up: a long one pays off in the cold and a short one in the heat.
- **Progress you can see.** The hub shows fitness and fatigue, the last 12 weeks of mileage by phase, your 5K shape from workouts with an estimate for your event, and where this season's rating gains came from (mileage, which sessions, races). After each week every gain is shown with the session that made it.
- Fitness and fatigue follow an impulse-response model.
- **Niggles and injuries.** Six sites (Achilles, shin, knee, hamstring, foot, hip) build up niggles from mileage jumps, training tired, hills, speed work, spikes, hard or downhill courses and falls, and settle with easy weeks. The hub's Body panel shows each one and why. A niggle that flares asks you to rest, cross-train or train through it, and an injury only comes from a site that has already warned you. Injuries are real ones with realistic time out: shin splints, Achilles tendinopathy, plantar fasciitis, ITB syndrome, hamstring and hip flexor strains, ankle sprains from falls, and 6–10 week stress fractures when the load is high and you're worn down. Rehab is rest, cross-training or physio, which heals faster but costs money as a pro. Come back early and the risk of breaking down again is higher. Racing on a niggle, or in your first races back, costs a little speed, and the results say how much.
- Championships qualify you for the next round: conference, state, regional, then nationals.
- The weekly hub shows your race-day form for the plan you've chosen (fitness against fatigue, and what it's worth in seconds over the next race), with a 16-week form chart.
- **Recruiting.** From sophomore year college coaches start watching, based on your big-meet results and your best course-adjusted 5K. Their letters, calls and offers arrive in an inbox. Offers show the scholarship (full, partial or none; Ivy League schools give no athletic scholarships, so they offer need-based aid instead), the coach and their training philosophy, the conference, the home course and where you'd sit on the roster. Strong juniors get early offers.
- **Visits and signing day.** As a senior you get five official visits, where you see the exact roster you'd join and a coach may improve the offer. Commit, decommit, then sign on signing day. A weak career still gets walk-on tryouts.
- **College.** Four seasons of eligibility at one of 66 real NCAA Division I programmes, with 8K and 10K races for men and 6K for women. The schedule runs from a home opener through the Four Lakes and Pre-Nationals invitationals to your conference championship, your NCAA region's regional and the NCAA meet. The NCAA championships move between LaVern Gibson in Terre Haute, Apalachee Regional Park in Tallahassee and the OSU course in Stillwater, and pre-nationals are run on that year's NCAA course. Teams qualify from regionals or through at-large bids from a moving national poll, and individuals can qualify alone.
- **Programmes.** The schools, their colours, their 2026 conferences (Big Ten, Big 12, SEC, ACC, Big East, Ivy League, Big Sky, Pac-12, Mountain West and American) and their NCAA regions (Northeast, Mid-Atlantic, Southeast, South, Great Lakes, Midwest, South Central, Mountain and West) are real. Each school has a men's and a women's strength based on recent results, so NC State's women are a power and their men are good, and West Virginia, Utah and Oregon State have women's teams only. The programmes that live at altitude (Northern Arizona, BYU, Colorado, Air Force, New Mexico, Wyoming and others) give your endurance gains an altitude bonus. Coaches, their training philosophies and every athlete are invented. High school teams are fictional.
- The coach picks the travelling seven on rating and form, so fitness decides whether you race the big meets. Your coach's philosophy changes your training, injury risk and morale. You can redshirt once, and with no scholarship you work a campus job.
- **Transfer portal.** Between seasons, stay or enter the portal. Transferring changes your coach, teammates, conference and home meets.
- After college, turn pro (or not) and race the senior circuit: Cinque Mulini, Edinburgh, Parliament Hill, national trials and the World Championships, which rotate between Belgrade, Bathurst and Aarhus.
- **Track season.** After every cross country season comes a winter break and a spring outdoor track season, on the same weekly training (with a *Track sessions* focus: race-pace reps, 200s and strides for speed and kick). Pick a main event and, if you like, a second one to double: 800 m, 1600 m, 3200 m, 5000 m or the 2000 m steeplechase in high school; 800 m, 1500 m, 3000 m steeplechase, 5000 m or 10,000 m in college; and as a pro, those plus the 3000 m. Not every meet holds every event. When a meet doesn't hold yours you run the nearest one it does (the event picker says which): a high school 1600 runner runs the mile at nationals, a steepler runs the 3200 at an ordinary high school meet, and a men's 1500 runner runs the Bowerman Mile at the Pre and the Dream Mile at Bislett. Qualifying goes by the event you chose. Each meet is raced live or simulated, one event after the other; the second race of a double costs about 1%. A save taken between the two races picks up where it left off. Track season is optional: you can skip straight to the off-season.
  - High school: a home opener, a local invitational, the Arcadia Invitational (the country's big high school distance meet), the big relays meet near home (the Penn Relays at Franklin Field in the Northeast, the Mt. SAC Relays at Hilmer Lodge Stadium in the West, the Drake Relays in the Midwest, or Hayward Field in the Northwest), league, sectional, state, and Outdoor Nationals at Hayward. Ordinary high school meets hold the 800, 1600 and 3200; nationals, like Nike Outdoor Nationals, holds the 800, mile, two mile, 5000 and 2000 m steeplechase. The top four at the sectional (or anyone under the state standard) go to state, and the top three at state (or under the nationals standard) go to nationals. Most meets allow a double; Arcadia, the relays meet and nationals are one event.
  - College: a home opener, an early relays meet (the Mt. SAC Relays for western schools, the Texas Relays at Mike A. Myers Stadium for everyone else), the Penn Relays for eastern and southern schools or the Drake Relays for the rest (they're run on the same weekend), the Payton Jordan Invitational at Stanford's Cobb Track & Angell Field, where the fast distance marks are run, the conference championships, the NCAA East or West First Round and the NCAA Outdoor Championships at Hayward. A season best under the First Round standard puts you on the regional list (the hub shows roughly where you rank), and the top 3 in an 800 or 1500 heat, 4 in a steeple heat, 6 in a 5000 heat or 12 in the 10,000 at the First Round make the final. College meets hold the 800, 1500, steeple, 5000 and 10,000 (not the 10,000 at the home opener). Top eight at the final is an All-American, and that helps a pro contract too.
  - Pros: the Payton Jordan Invitational, the Prefontaine Classic at Hayward, the Bislett Games in Oslo, the NYC Grand Prix at Icahn Stadium, the US Championships, where the top three make the national team, Herculis at Monaco's Stade Louis II, and Weltklasse Zürich at the Letzigrund as the Diamond League final. Each Diamond League meet holds its own programme: the 800, steeple and 5000 everywhere, the 1500 for women and the mile for men at the Pre and Bislett, the 1500 elsewhere, and the 3000 at the NYC Grand Prix and Herculis. The programmes are a simplification; a real meet's events change from year to year.
  - Personal records and season bests are kept for every event, with the track results history, in the hub, the season summary and the career summary. Fields are 12–16 runners (8 in an 800, at most 14 in a steeple, 20–24 in a 10,000), one per school or club, and there's no team score. The fields are event specialists: an 800 field is drawn from the runners with the most speed, a steeple field from the best hurdlers.
  - Hurdling is a rating of its own (0–99), shown with the steeple in the event picker. It starts where your speed and racecraft put it and improves a little with every steeple you run. Saves from before the steeplechase get the rating their other ratings imply.
  - High school track PRs and track championship results count in recruiting: coaches mention your 1600 or 3200 in their letters and offers, and the recruiting board shows your track PRs and big track results. Signing day comes at the end of senior year, after the track season.
- **Indoor season, only some places.** Where winter track is a real season, the end of cross country offers a 10-week indoor season on 200 m tracks before the outdoor one, which then follows straight on with no break. Elsewhere it's the winter break as before, and indoors can always be skipped. The rule is in `js/game/indoor.js`:
  - High school: Northeast and Midwest schools only. You pick from the 800, 1000, mile and two mile. Meets near home (the opener, league and state) hold the 800, 1000, 1600 and 3200, so a miler runs the 1600 there; nationals holds the 800, mile and two mile, and the Millrose high school race is a mile. The picker says what each meet holds for each event. The season: an opener at a local fieldhouse, the Millrose Games high school mile at the Armory (Northeast, invitation only: a PR under the state standard or a state medal gets you in) or a big invitational (Midwest), league, the state indoor meet on a banked track, then New Balance Nationals Indoor at The TRACK at New Balance for the top three at state or anyone under the nationals standard.
  - College: every programme except those in the Pac-12, the one conference in the game with no indoor championship (`NO_INDOOR_CONFS`). You race the 800, mile, 3000 or 5000: a flat home fieldhouse, the Tyson Invitational, BU's David Hemery Valentine Invitational, the conference indoor meet, then the NCAA Indoor Championships at the Randal Tyson Track Center in Fayetteville. The NCAA field comes from the national list, about 16 in the 3000 and 5000 and 10 in the mile, and the hub shows where your season best sits on it. Top eight is an All-American.
  - Pros, all optional, racing the mile (a 1500 at the US championships) or the 3000: the New Balance Indoor Grand Prix, the Millrose Games (with the two mile), the Valentine Invitational at BU and the US Indoor Championships, where the top two make the World Indoor team.
  - Indoor season bests and results are kept apart from outdoor ones. PRs are by event, so an indoor 1600 counts as a 1600 PR (and the mile is not a 1600). Indoor meets count in recruiting and for pro contracts.
  - Relays: the high school state meet holds a 4×800, and nationals a DMR and a 4×800; the college conference meets a DMR and a 4×800, and the NCAA championships a DMR. The coach picks the school's best four from you and your teammates and sets the order (in a 4×800 the second-best leads off and the best anchors; in a DMR the best miler anchors, the quickest runs the 400 and the better 800 runner the 800). If you're in the four, you run your leg after your own events (the 4×800 if your event is the 800 or 1000, the DMR otherwise), live or simulated, and your teammates run the other legs. The team's place and time and your split go in the season summary and your results, but not in PRs, qualifying or recruiting. Pros run no relays. The code is `js/game/careerRelay.js`.
- **Rivals.** Five named rivals grow up alongside you (`js/game/rivals.js`): one in your league, two more from your region and two from elsewhere. Each has a style (kicker, grinder, climber, mudder or all-rounder, racing to match: sitting and kicking, going from the front, running in the pack or at even pace) and a level near yours. They train every week as you do, and each summer they are pulled part of the way back towards your level, so they stay rivals. They race where they really would: the league rival at the league meet, the region's runners at the invitational, state and the regional, everyone at the big invitationals now and then, and a qualifiers-only meet only if they got through the round before (or, if you didn't see that round, if they are good enough). In cross country a rival brings their team, as strong as their programme, so fields keep their size and scoring. When you move on they do too: some high school rivals stop running, the rest go where they signed, often one to a school in your conference, and new rivals fill the cast with at least one in your conference. As a pro, many college rivals stop, the rest race for other US clubs, and runners from abroad join. Older pros retire. Saves from before get their rivals made on load.
- **Head to head.** Your record is kept against every runner you race more than once: your rivals and your own team-mates (everyone else in a field is new each meet). The meet preview on the hub lists the rivals entered, the race preview's *Watch for* names them with your record and how they race, and the results say how it went ("You beat Lena Riley for the first time, by 2.5 s. 1–1 against her now."). The hub's Rivals panel shows each rival's team, style, record, last meeting, best winning margin and PRs (from your races, and a season's best in their event from the races you didn't see); *Head to head* lists everyone.
- **Honours.** At the end of each part of the season (cross country, indoors, outdoors) your championship results earn honours (`js/game/awards.js`), shown on the season-end page with your performance of the season (the best performance rating), noted in the diary and kept on the hub's Honours list and the career summary. The rules are the game's, modelled on the usual ones: in high school, All-League for the top 7 (first team) and 8th–14th (second team) at the league cross country meet and the top 3 in an event at league track meets, All-State for the top 15 at state cross country and the top 6 in an event at state, All-American for the top 15 at cross country nationals and the top 6 at indoor or outdoor nationals. In college, All-Conference for the top 7 and 8th–14th at conference cross country and the top 3 in an event at conference track meets, All-Region for the top 25 at the NCAA regional, NCAA All-American for the top 40 at the NCAA cross country championships and the top 8 (first team) and 9th–16th (second team) at the NCAA indoor and outdoor championships. As a pro, the national team (top 6 at the cross country trials, top 3 at the US Championships, top 2 at the US Indoor Championships), world cross country medals, and the Diamond League: a podium at a meeting, points for the top 8 at each one (8 for a win down to 1 for 8th) and the title for winning the final in Zürich. Honours come from the results, so old saves have theirs.

**Team manager.** Take over a high school or college programme as a rebuild, contender or powerhouse.
- Set the racing seven, each runner's racing style and training load, and a pack leader for the pack runners to follow.
- **Training groups.** The racing seven train as the varsity group and everyone else as the JV, each on its own week of sessions (the same presets and swaps as the career). The coach's plan can write both, following the phases toward the championship you're peaking for and backing a tired group off. Each runner's load (easy, normal or push) scales their week.
- **Team workouts.** Each group's Tuesday session is run by everyone in it. The workout sheet shows each runner's average rep against the target, how it felt, whether they faded, and the 5K shape it shows, with the change since last time. The week's report says who was flying and who couldn't hold the pace.
- **Personalities and buy-in.** Every runner is a team leader, racer, grinder, worrier, freelancer or steady. Buy-in (shown as a bar) scales how much a runner gets out of training. Racers lose it when they're left out of the seven, grinders when the mileage drops, and freelancers run their easy days too fast until they buy in. One runner can be your project: more of your attention, more development and more buy-in.
- **Warnings before injuries.** A runner on a heavy load may report a sore shin, Achilles, calf, hamstring, foot or hip. Ease their load and it settles. Keep training and an injury is two and a half times as likely.
- **Team talk.** Before a championship, pick a talk: calm and clear, fired up, or no pressure. It changes race-day form by personality: worriers like calm, racers like fired up, freshmen like no pressure.
- **Walk-ons.** Walk-ons are keen, and about a quarter are late bloomers with more room to grow than their ratings suggest.
- Coach the race live: tap a runner to follow them, and tell them to *Push* or *Settle*. Or simulate it.
- Teams qualify through state and regional meets (or at-large bids from the national poll in college). College teams race their real conference championship and their NCAA region's regional.
- Seniors graduate every year. In college you scout and recruit, spending points on visits and offers, and not every recruit says yes. In high school, you pick freshmen at tryouts.
- The athletic director sets a goal each season based on preseason rank, and prestige moves with your results.

**Quick race.** Any course, any division, three ability levels. This mode is about tactics, not training: there is no fitness or form, and everyone starts fresh. You pick what kind of runner you are (all-rounder, kicker, grinder, climber or mudder), and the briefing gives you a goal place, the wind and the three rivals to watch, with their strengths and how they like to race. Wind matters: a headwind costs more on open ground, and tucking in behind someone saves most of it. When you surge, rivals decide whether to go with you, based on how close they are, how they race and how much they have left. The HUD shows who's near you and whether they look easy, are working, are hurting or have blown up.

**Track.** Quick race has a second tab for the track, with eleven stadiums: Hayward Field (Eugene), Drake Stadium (Des Moines), Hilmer Lodge Stadium (Walnut), Franklin Field (Philadelphia, the Penn Relays), Mike A. Myers Stadium (Austin, the Texas Relays), Cobb Track & Angell Field (Stanford, the Payton Jordan Invitational), Arcadia High School (the Arcadia Invitational), Icahn Stadium (New York, the NYC Grand Prix), Bislett Stadium (Oslo), Stade Louis II (Monaco) and the Letzigrund (Zurich). Each has its own stands (covered grandstands, open tiers, bleachers or a grass bank, with open ends where the real stadium has them), track colour, weather and scenery. High schoolers run the 800 m, 1600 m, 3200 m, mile, two mile, 5000 m and 2000 m steeplechase; college runners the 800 m, 1500 m, 3000 m steeplechase, 5000 m and 10,000 m; and pros the 800 m, 1500 m, mile, 3000 m, steeplechase, 5000 m and 10,000 m. It's one runner per school or club and there's no team score. Pick *Steepler* as your strength for a good hurdler. The 1500 starts on the waterfall line at the 100 m mark and the 5000 at the 200 m mark. After the break everyone cuts in to lane one, and a lane out costs you about 7 m a lap on the bends. The HUD counts laps, gives your last lap split and pace per lap, and the bell rings for the last lap.

**The 800.** Eight runners, one to a lane, on a one-bend stagger worked out from the same bend geometry, then everyone breaks for the inside at the end of the first bend. The first 200 is close to a sprint, the second lap is slower, and the race is decided by who slows down least over the last 200 m (a real kicker can still speed up). The mile and two mile are run over their real 1609.344 m and 3218.688 m.

**The steeplechase.** The rules are World Athletics': 28 barriers and 7 water jumps in the 3000 m, 18 and 5 in the 2000 m, five jumps a lap with the water jump fourth, and barriers 914 mm high for men and 762 mm for women. Nothing is jumped on the part-lap from the start (except in a 2000 m with the water jump outside, where the five water jumps need it). The water jump is on the second bend, inside it at most stadiums (a lap of about 396 m, and the 3000 m starts on the back straight) and outside it at Franklin Field (about 419 m). The race is run over exactly 3000 m or 2000 m either way. Every barrier costs a little time and a little reserve, and the water jump about two and a half times as much: more when you're tired, in a crowd, or a poor hurdler, and less for women over their lower barrier. Wet spikes cost a little for a few strides after the water. A runner close in front of you hides the barrier, which costs more and makes a fall likelier; the AI moves out to see the barriers, and the HUD tells you when your view is blocked. Falls at the barriers are rare: more likely late, tired, in a pack or for a poor hurdler, about one race in two. Both cameras show the barriers, the water jump and its pit, and the path off the oval to it, and the runners hurdle the barriers, step on the water barrier and land in the pit.

**Indoors.** Five indoor venues sit on the same tab, each a banked six-lane 200 m oval under a roof:
- **The Armory**, Washington Heights, New York: on the third floor of the Fort Washington Avenue Armory, home of the Millrose Games since 2012.
- **BU Track & Tennis Center**, Boston: opened in 2002. 52 men broke four minutes for the mile there on one day in February 2023, and Grant Fisher ran the 12:44.09 indoor 5000 world record there in 2025.
- **Randal Tyson Track Center**, Fayetteville: Arkansas's arena, opened in 2000 and the most frequent host of the NCAA Indoor Championships.
- **Albuquerque Convention Center**: a portable track with 12° banking and 42-inch lanes, about 1,510 m up. It hosted the US Indoor Championships ten times between 2010 and 2024.
- **The TRACK at New Balance**, Brighton, Boston: hydraulically banked, home of New Balance Nationals Indoor.

High schoolers run the 800, 1000, 1600, mile, 3200 and two mile; college runners the 800, 1000, mile, 3000 and 5000; and pros the 800, 1000, 1500, mile, 3000 and 5000. Indoors the 800 starts in six lanes and breaks after the first bend. The 1000 is five laps from a waterfall start: it is paced like the 800 (a quick first lap, then a kick) but a little more evenly, and runs about 1.32 times an 800 and 0.59 times a mile for the same field.

A 200 m lap is two 35 m straights and two tight bends, so:
- Running a lane out costs more per lap than outdoors.
- Runners hold their place round the bends and pass on the straights.
- The bank gives back most of what the tight turn costs.

A flat, unbanked 200 m track (the local fieldhouses in the career) is slower again. Albuquerque's thin air lowers critical speed by about 2.4% per 1,000 m above 300 m, which a bigger anaerobic tank only partly makes up: a mile there is a little slower and a 5000 well slower.

The arena has a roof of trusses, rows of lights, close stands and no sky. In the camera behind, the track tilts up on the bends, and the camera rolls with the bank by about a third of it, easing in and out of each bend. In the side view the near straight runs past, and the bank rises at each end of it. Lane lines, the lap counter, the splits (every 200 m) and the bell all follow the 200 m lap. A mile's first split comes at 209 m.

Assumed rather than checked:
- The bank angles are World Athletics' standard 10° (Albuquerque's 12° is from the city), and Tyson's six lanes are assumed.
- Track colours are not claimed to be the real ones.
- The US Indoor Championships are always held at Albuquerque in the game. The 2025 and 2026 meets were really at Ocean Breeze on Staten Island.
- The state indoor meets and local fieldhouses are generic.
- Midwest high schools are treated as having a winter track season, although that varies by state.

**Relays.** The track tab also has relays: the 4×400, 4×800 and distance medley (1200, 400, 800, 1600) for college and pro teams, and the 4×400, 4×800 and 4×1600 for high schools. Pick which leg you run, or watch. The 4×400 runs its first leg and the first bend of the second in lanes and the 4×800 its first bend; the stagger comes from the same bend geometry as the rest of the track. The next runner waits in the 20 m zone and judges when to go, so a good exchange costs a few hundredths and a bad one most of a second, and about one race in eight has a dropped baton. The results show every team's legs, with the fastest split on each leg starred. Simulated championship winners: college men 4×400 3:03, DMR 9:30; women 3:29 and 11:01; high school boys 4×800 7:50.

Indoors the relays are the 4×400 and DMR for college teams, plus the 4×800 for high schools and pros. With six lanes there are at most six teams, and the 4×400 leadoff runs its first three turns in lanes (the 3-turn stagger) before cutting in. The 4×800 and DMR start on a waterfall line. College teams run the 4×800 indoors too. The career runs indoor relays at championship meets (see the indoor season above).

**Sound.** The crowd, rain, wind and footsteps that change with the ground, plus the gun, the bell and the finish beep, all made in the browser with no audio files. The speaker button or M mutes it.

**Records book.** Every race you finish in any mode goes in: course records and an all-time top 10 per course or stadium, division and distance, meet records, your personal bests, the real-world mark where it's known (Beatrice Chepkoech's 8:44.32 steeplechase world record at Monaco in 2018, for one) and your career's championship history. The results page says when you've set one. There is also an all-time list by performance rating for each division, across every course and track (see *Course and performance ratings* below).

**Course atlas.** Orienteering-style maps (contours and hill shading, open land and forest, the course in magenta with km marks), elevation profiles and notes for all 23 courses, with each course's rating and where its time goes.

## Courses

Van Cortlandt Park · Mt. SAC (Walnut) · Franklin Park · Holmdel Park · Balboa Park · Glendoveer · LaVern Gibson (Terre Haute) · Thomas Zimmer (Madison) · Parliament Hill · Holyrood Park · Moesgaard (Aarhus 2019) · Mount Panorama (Bathurst 2023) · Cinque Mulini · Apalachee Regional Park (Tallahassee) · Greiner Family OSU Course (Stillwater) · Kentucky Horse Park (Lexington) · Friendship Park (Belgrade 2024) · Crystal Springs (Belmont) · Goodman Campus (Lehigh, the Paul Short Run) · Gans Creek (Columbia, NCAA 2025) · Sport Ireland Campus (Abbotstown, the 2021 Europeans) · Itálica (Santiponce) · Elgoibar.

Each course has its own elevation profile, named sections, terrain, width, weather and obstacles: hay bales, the Moesgaard roof and water, the Bathurst hay and water, and the Belgrade hay maze. Each also has its own scenery and the landmarks you'd know it by: the Van Cortlandt House beside the Flats, the stadiums at Mt. SAC and Franklin Park, the California Tower over Balboa Park, the London skyline from Parliament Hill, Arthur's Seat above Holyrood, the Moesgaard manor, the Mount Panorama pit buildings, the mills and church at San Vittore Olona, Boone Pickens Stadium beyond the Stillwater course, the Kentucky Horse Park barns and the Man o' War statue, the Ušće towers over Friendship Park, the water tanks on the hill at Crystal Springs, Goodman Stadium at Lehigh, the National Aquatic Centre beside Abbotstown, the Roman amphitheatre at Itálica and the San Roke hermitage above Elgoibar. Landmarks keep their place on the map, so they come into view as the course turns towards them.

Eleven courses are traced on real map data: Van Cortlandt Park, Mt. SAC, Franklin Park, Holmdel Park, Glendoveer, LaVern Gibson, Thomas Zimmer, Parliament Hill, Holyrood Park, Apalachee Regional Park and the OSU course. Their maps follow the park paths, tracks and mown lanes in OpenStreetMap, or cross open grass where the race does. Their profiles are sampled every 20 m along the traced route from a terrain model and lightly smoothed. The US courses use USGS NED 10 m, and Parliament Hill and Holyrood use EU-DEM 25 m. Landmarks on these courses sit at their real positions. The route a race takes through a park is reconstructed from course descriptions and the mapped paths, so a meet's exact turns can differ. These courses carry a `source` field in `js/data/courses.js`. Balboa Park, Moesgaard, Mount Panorama, Cinque Mulini, Kentucky Horse Park and Friendship Park are still approximations built from public descriptions, because their race routes are laid out across open fields that the map doesn't show. Their layouts aren't surveyed, and their landmark positions are approximate. Kentucky Horse Park and Friendship Park take their heights from NED and EU-DEM along the approximate route, inside the park boundary from OpenStreetMap; Friendship Park's arch bridges are short paved rises, and its start and finish straights outside the lap aren't modelled.

Six courses were added later. Five are traced like the first eleven. Gans Creek is mapped in OpenStreetMap as one path. Crystal Springs follows the mapped fire roads from the start and finish lines (the traced loop is about 11% shorter than the 2.95-mile course, so it is stretched to fit). Goodman Campus follows the mown cross country lanes mapped across the fields west of Goodman Stadium: the north edge, the woods, the loop round the big field and the long diagonal back to the finish. Itálica follows the park paths round the pond and the amphitheatre, and crosses the grass down the amphitheatre's east side. Elgoibar follows the meadow tracks south of the Mintxeta ground and the zig-zag path up the hill and back. The exact race routes at Itálica and Elgoibar aren't published as maps, so their turns can differ from a given year's course. Their heights are sampled every 20 m along the traced loops (NED for Lehigh, EU-DEM for the two in Spain) and lightly smoothed. Abbotstown is still a loop laid out by hand on the open grass south of the National Indoor Arena, because OpenStreetMap has no paths across the campus fields. Its heights are real, sampled along that loop, but the loop is not the race route. Its `source` field has `approx: true`, and the atlas and quick race say so.

Course maps traced on OpenStreetMap data © OpenStreetMap contributors (ODbL). Elevation from the USGS National Elevation Dataset (10 m) and EU-DEM (25 m), served by OpenTopoData. The Apalachee and Stillwater routes follow the course maps in the NCAA championship meet manuals, and section names come from those manuals and race coverage where known. The atlas shows each course's sources.

## Distances and times

The distances are the real ones. High school races are 5K, except at Van Cortlandt Park, where they're 2.5 miles (4.02 km), and Mt. SAC, where the course is 2.93 miles. College men run 8K and college women 6K, NCAA nationals are 10K and 6K, and the pros run 10K, except at Parliament Hill, where the English National is 12K for men and 8K for women. Moesgaard and Bathurst use their championship distances: 10.24 km for Aarhus 2019 and 10 km for Bathurst 2023. Belgrade is 10 km on the 2 km lap of the 2024 world championships, and the NCAA courses at Apalachee and Stillwater are 10K and 6K at nationals, like Terre Haute. Crystal Springs is 2.95 miles for high schools; Gans Creek is 10K and 6K at nationals (8K and 6K otherwise); the Paul Short Run at Lehigh is 8K and 6K; Abbotstown uses the 2021 European distances (10 km and 8 km); Itálica is 9.55 km for both races and Elgoibar 9.707 km and 7.62 km, as in 2026.

Winning times are calibrated against real races. An average-strength field at a championship should land close to real results:

| Race | Simulated winner, men / women |
| --- | --- |
| Van Cortlandt HS, 2.5 mi | 12:16 / 14:01 |
| Mt. SAC HS, 2.93 mi | 14:35 / 16:39 |
| LaVern Gibson, college 8K / 6K (a regional-strength field) | 23:21 / 19:43 |
| LaVern Gibson, NCAA final 10K / 6K | 29:02 / 19:21 |
| Apalachee, NCAA final 10K / 6K | 29:08 / 19:28 |
| Stillwater (OSU), NCAA final 10K / 6K | 29:04 / 19:38 |
| Aarhus 2019, 10.24 km | 31:41 / 36:06 |
| Bathurst 2023, 10 km | 29:12 / 33:18 |
| Belgrade 2024, 10 km | 27:36 / 31:25 |
| Crystal Springs HS, 2.95 mi | 14:37 / 16:44 |
| Goodman Campus (Paul Short), college 8K / 6K | 23:07 / 19:23 |
| Gans Creek, NCAA final 10K / 6K | 28:31 / 19:02 |
| Abbotstown, 10 km / 8 km | 29:52 / 26:56 |
| Itálica, 9.55 km | 27:10 / 31:00 |
| Elgoibar, 9.707 km / 7.62 km | 29:09 / 26:06 |
| Track, high school 800 / 1600 / 3200 | 1:53 / 4:13 / 9:12 · 2:09 / 4:54 / 10:35 |
| Track, high school mile / two mile / 5000 (nationals) | 4:11 / 9:07 / 14:32 · 4:52 / 10:26 / 16:37 |
| Track, high school 2000 m steeplechase | 5:47 · 6:34 |
| Track, college 800 | 1:45 · 2:01 |
| Track, college 1500 / 5000 / 10,000 | 3:33 / 13:38 / 28:07 · 4:12 / 15:54 / 32:43 |
| Track, college 3000 m steeplechase | 8:27 · 9:31 |
| Track, pro 800 / mile / 3000 | 1:42 / 3:47 / 7:42 · 1:56 / 4:22 / 8:48 |
| Track, pro 1500 / 5000 / 10,000 | 3:26 / 13:19 / 27:38 · 4:00 / 15:14 / 31:26 |
| Track, pro 3000 m steeplechase | 8:11 · 9:11 |

The NCAA final is the deepest field of the year, so it is drawn three levels stronger than the other big college meets. Fields are narrower than they were: a championship field is mostly runners close to the winner's level, so the gaps behind the winner (about 40 s to 10th and a minute and a half to 50th in a college 8K) match real results.

The three world championships can be checked against their results: Aarhus 2019 was won in 31:40 and 36:14, Bathurst 2023 in 29:17 and 33:48, and Belgrade 2024 in 28:09 and 31:05 (an unusually small gap between the men and women, so the simulation is a little fast for the men there and slow for the women). The NCAA meets at Apalachee in 2021 were won in 28:33.1 and 19:25.4, and at Stillwater in 2022 in 28:43.6 and 19:27.7, so the simulated men's 10K runs about 1.5% slow and the women's 6K is about right; one field strength can't fit both, because the model's 10K is a little slower relative to the 6K than real racing. The six newer courses are tuned with their `rough` factor: Gans Creek against the 2025 NCAA final (28:33.9 and 18:25.4, the women's reported as a course record), Lehigh against the Paul Short records (23:02.4 in 2022 and 19:23.8 in 2024), Abbotstown against the 2021 Europeans (30:15 and 26:34, a slow, tactical men's race), Itálica against 2026 (27:36 and about 30:41) and Elgoibar against 2026 (29:33 and 25:23, where the women's race comes out about 3% slow). Crystal Springs has no verified course record; it is tuned to about 14:30 for the boys, near the 14:27 reported on a forum and typical section-final winners. The other courses were tuned to typical winning times at their big meets, and the track to typical NCAA and professional winning times. The simulated track times are within about 3% of those. The steeplechase was tuned to winning times near 8:20 and 9:30 at the NCAA meet and 8:00–8:15 and 9:00–9:15 in the Diamond League; the pro women's flat events run a few percent slower than the real Diamond League.

Indoors, the same fields in calm air (simulated winners):

| Race | Outdoor 400 m | Banked 200 m | Flat 200 m | Albuquerque (1,510 m, banked) |
| --- | --- | --- | --- | --- |
| Pro men, mile | 3:47.5 | 3:50.7 (+1.4%) | 3:52.9 (+2.4%) | 3:51.4 (+1.7%) |
| Pro men, 3000 | 7:49.5 | 7:55.1 (+1.2%) | 7:57.7 (+1.8%) | 7:59.5 (+2.1%) |
| Pro men, 5000 | 13:27.7 | 13:35.7 (+1.0%) | 13:41.2 (+1.7%) | 13:48.2 (+2.5%) |
| College men, mile | 3:57.1 | 4:00.6 (+1.5%) | 4:02.2 (+2.1%) | 4:00.0 (+1.2%) |
| College men, 5000 | 13:51.2 | 14:00.0 (+1.1%) | 14:05.4 (+1.7%) | 14:14.0 (+2.7%) |
| High school boys, two mile | 9:21.6 | 9:27.6 (+1.1%) | 9:31.7 (+1.8%) | 9:33.0 (+2.0%) |
| Pro women, 5000 | 15:21.7 | 15:30.6 (+1.0%) | 15:36.0 (+1.6%) | 15:49.1 (+3.0%) |

The same six runners at the Armory over 800 m, 1000 m and the mile (simulated winners, four seeds): pro men 1:46.7, 2:21.0 and 3:57.8; pro women 2:01.6, 2:40.3 and 4:35.1; college men 1:52.4, 2:27.9 and 4:11.8; high school girls 2:22.1, 3:06.9 and 5:18.6. Like the 800, the 1000 has its own factor in the ratings (`K1000`: 1.054 for men, 1.028 for women), set so a field rates about the same over all three: the pro and college fields within about 10 points, high schoolers within about 20.

Real indoor marks sit about 1–2% behind outdoor ones: the world records are 3:46.63 against 3:43.13 for the mile, 7:22.91 against 7:17.55 for the 3000, and 12:44.09 against 12:35.36 for the 5000. NCAA conversions from flat tracks add a further 0.4–0.6%. In 2026 the NCAA indoor mile was won in 3:58.94 and the 5000 in 13:36.58, both at Tyson. The records book holds the real marks at each indoor venue:
- At the Armory: Yared Nuguse's 3:46.63 and Grant Fisher's 7:22.91 world indoor records, Josh Kerr's 8:00.67 two-mile world best and Elle St. Pierre's 4:16.41 Wanamaker Mile.
- At BU: Fisher's 12:44.09 and Owen Powell's 3:56.66 national high school indoor mile record.
- At Tyson: the 2026 NCAA winners.
- At Albuquerque: the 2024 US Indoor 3000 winners.

Women's critical speed is 12% below men's of the same rating, about 13.5% more time per km, which is the gap seen at every level. Cross-country ground costs 1.5% more than a measured road even on good grass, and rough courses (Moesgaard's tussocks) add more. On the track, short events lean on the anaerobic tank more than long ones, so a pure endurance runner has a smaller tank there.

## Course and performance ratings

Times on different courses, and on different days, can't be compared: 16:30 at Van Cortlandt is a better run than 16:30 at Balboa Park. Ratings take the course and the day out, so you can tell your actual best race. They are worked out in `js/sim/rating.js` from the race engine's own cost model, not typed in.

**Course rating.** A reference runner (one who runs 15:00 for 5000 m on a track) runs the course metre by metre at an even effort, paying what the engine charges for grade, the surface, the course's usual mud, hay bales and water, and gaining what the engine gives on the inside of the bends. The same runner runs a flat 400 m track at the same effort. The difference is the course rating, shown as seconds per 5 km against a flat track: Van Cortlandt is about +40 s per 5 km (hills +18 s, mud +15 s, grass and trail +9 s), LaVern Gibson +14 s, Balboa Park +2 s, Parliament Hill +1:43 (nearly all of it mud), Moesgaard +2:12, and Belgrade's firm lawns −9 s. It is in the quick race course picker, the atlas (with the parts and the rating at each division's distance), the pre-race card and the results page. Heat isn't part of a course's rating: it belongs to the day.

**The day.** Heat above 18 °C, the wind (the share a runner pays over a race, sitting in a pack about half the time) and ground heavier or firmer than the course's usual are a separate adjustment, measured the same way: "Today: 26°C +29 s, wind 4.2 m/s +3 s".

**Performance rating.** For every finisher, the time, the course and the day give the ability that would run it, on the same critical-speed model every runner in a race uses. That ability gives the time the run was worth on a flat track ("worth 14:52 for 5000 m on a flat track"; 10,000 m for cross country races of 7.5 km and up, and the race's own event on the track), and the rating:

- The rating is **World Athletics scoring-table points for the men's 5000 m**, applied to the flat-track 5000 m the run was worth: points = 0.002778 × (1440 − t)², with t in seconds. These are the coefficients of the 2025 WA tables (1000 points is 14:00.02, 1200 is 13:02.75).
- A woman's performance is put on the men's scale with the game's own 12% sex gap first (the man of the same ability), so a rating means the same level for anyone. On the real WA tables women score more than that at lower levels (an 18:25 woman and a 15:03 man both get 800), so a woman's Harrier rating is lower than her real WA points for the same time.
- What the numbers mean (men's 5000 m / women's): 1200 is 13:03 / 14:50, world class. 1000 is 14:00 / 15:55, a runner in an NCAA final. 800 is 15:03 / 17:07, a state champion. 600 is 16:15 / 18:28, a good varsity runner. 400 is 17:40 / 20:05, and 200 is 19:32 / 22:12.
- Track races are rated the same way, so a 4:13 1600 (854) and a 12:16 at Van Cortlandt (832) can be compared. A 1600 or 1500 is converted with the runner's own model, so a kicker's track rating can sit a little above their cross country one, as it would for a real miler.

**It holds up.** The same field, raced at Van Cortlandt, on flat courses and on the track at every distance, rates within about 15 points (5 s per 5 km) course to course and event to event, for men and women, at high school, college and pro level. The engine's runners don't run even efforts (they go with the start, cover moves and kick), and over longer races that costs more than the even-effort model expects, about 0.09% per km on the track beyond 5 km and 0.23% per km over the country beyond 5.6 km; the ratings correct for that. One runner's rating still moves from race to race with tactics, falls, and whether the course suits them: a climber rates higher on hills.

**Where you see it.** The results page has a rating column for every runner, your rating and flat-track time under your time, the course and the day in the header, and your season and career bests (or, in quick race, your best rating in the records book). The career hub has a *Best performances* panel with season and career bests by rating; the season review and the career summary list them too. The records book has an all-time list by rating per division. Recruiting shows your best high school rating, and in team manager each runner's card shows their best rating.

Results from before ratings (career saves, records books, team manager course bests) are rated when they load, on each course's usual day, because the wind and temperature of those races weren't kept. They are marked ≈ in the career panel.

## Racing

| Key | Action |
| --- | --- |
| ↑ / ↓ or W / S | Effort up / down |
| Space (hold) | Surge |
| D (or Space in the last 25 m) | Dip at the line |
| F | Follow the runner ahead |
| A | Auto-pace |
| ← / → (hold) | Steer across the course: take the inside of bends, get out of a box |
| 1–6 | Sim speed 1× to 32× |
| V | Switch between the broadcast side view and the camera behind you |
| G | Switch between cartoon and realistic graphics |
| C | Follow another runner |
| M | Sound on / off |
| P / Esc | Pause |

The console has the same controls as buttons, so it works on touch screens.

**Watching.** When you finish, *Watch the rest* swaps your controls for a spectator console. You can also pick *Watch it* in quick race. The **Director** camera picks what's worth seeing: a fight for places, someone closing on the line, your teammates or the leaders. It holds a shot long enough to see it play out and moves on when that runner finishes. **Finish line** parks the side-view camera on the line and calls the next runner in. **Leader**, **Your team** and ◀ ▶ follow a runner yourself. Below the buttons are the last four finishers with their gaps, the live team scores and how many are still out. It runs at 4×. The speed buttons still work, and **Results** skips to the end.

**You can run a bad race.** The effort dial goes from 70% to 140% of your critical speed, and nothing paces you unless you turn on auto-pace. Run the tank dry before the last 150 m and you blow up: you slow to 80–94% of your critical speed until the reserve is a third full again, and each blow-up costs you 2% for the rest of the race. Go out too hard and you can lead at 1K and finish 40th.

**Falls.** Packs jostle. Rubbing shoulders, clipping the heels of the runner in front, or steering into someone carries a small chance of going down. The chance is higher in the start crush, in mud, on downhills and at hay bales and water, and when you've blown up. Good racecraft lowers it. A fall costs about 3–6 seconds and a little of your reserve, and a runner down in front of you can take you with them. Expect about one fall in an 84-runner high school race and a handful in a 200-runner championship. Falls are rare on the track, except at the steeplechase barriers. The HUD warns you when it's getting physical (on Hints and Full assists). In the career a bad fall can cost you a week with a twisted ankle.

**Commentary.** The race feed calls what matters: the leaders reaching a section that changes the race (a climb, a descent, mud, the woods, a narrowing, hay or water), each kilometre or lap with the gap and the shape of the pack, a new leader only once they've held it, runners making real ground, falls, and where you are at each split.

**Dips and photo finishes.** A race is timed when the torso crosses the line, so leaning in the last stride is worth a few hundredths. In the last 25 m the Surge button becomes **Dip** (or press D or Space): dip a stride out (about 1–1.5 m) and your chest gets there first; dip too early and you run the last metres off balance, too late and you're still upright at the line. The results page tells you which. The AI dips when someone is on its shoulder, the better racers at the right moment, and once in a while a desperate runner dives across the line and goes down. When a podium place or yours is decided by under a tenth, the results show the photo finish: a line-scan picture where each runner appears at the instant their torso crossed, with the time scale in hundredths.

**Mud that gets worse.** Every runner who crosses soft ground cuts it up a little more. On a wet course the back of the field runs on heavier ground than the leaders, and on a lapped course like Cinque Mulini the second and third time round is slower than the first. The commentary says when a section has gone. The courses are calibrated to real races, which were run on churned ground, so the ground starts a little firmer and the average cost is unchanged.

**Assists** (chosen on the start screen, remembered):

- **Full**: the green pacing arrow, the "kick now" call and auto-pace.
- **Hints**: warnings only ("empty in 300 m", bends ahead). You judge the pace.
- **None**: the gauge, the reserve and your legs.

**Racing line.** Bends are measured from the course map. Running the inside of a bend covers fewer metres and running wide covers more, up to 12% on a tight turn. The AI cuts to the inside, and better racecraft cuts it tighter. Your line is yours: hold ← or → to move, let go to hold that line.

**Two cameras.** The side view is a broadcast-style 2.5D shot that scrolls along the course. The camera behind (*Behind* button, or V) sits over your shoulder and looks down the course: the course map's bends, elevation from the profile (slightly exaggerated), section scenery, tape, km markers, crowds, hay bales, water, the Moesgaard roof and the bridges. Your choice is remembered.

**Course marking and hills.** Cross country courses are marked the way real ones are: white rope on thin stakes every few metres, sagging between them, with flags on some stakes. Behind your shoulder the rope is drawn in depth order with the runners, so it passes behind and in front of them. Hills are exaggerated in both views so a climb looks like one. The camera behind doesn't tilt to match the slope, so a hill rises in front of you, and runners lean into climbs with quicker, shorter steps. The console shows the hill you're on: how steep it is, and how far it is to the top or bottom.

**Stadiums.** Every track has its real layout of stands round the oval: covered grandstands with a roof, open tiers, aluminium bleachers or a grass bank, with a fence where there's nothing. A padded wall of ad boards runs all the way round the outside. Venues with lights have floodlight masts, and the scoreboard on the infield shows the race clock and the laps to go. From the side you see whatever is across the infield, so the stands change as you go round.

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
- **Race-day weather** (`js/sim/weather.js`). Before the gun there's a forecast: the temperature, the sky, the state of the ground after the week, and the chances that rain arrives (or gets heavier, or clears), that the wind picks up or swings round, and at the cold venues that it comes as sleet or snow. The percentages are the real chances the race uses. During the race the weather follows from the forecast, seeded by the race, so a seed always gives the same day. Rain soaks the soft ground (grass, dirt, woods and mud; not paved, gravel or sand), and wet ground churns up faster under the field. Rain also costs a little by itself, and snow lying on the grass costs more. A wind change re-weights every section's headwind. Heavy rain from the gun is about 1.5–3% slower than a dry day, and 4–6% on a course already soaked; the commentary calls each change and names the section that will suffer. The career and team-manager meet previews show the same forecast the race then uses. With the weather on, the calibration table's fields average about 0.5% slower, because some days it rains; the table is run with the weather held at the venue's usual.
- **Covering moves.** A surge (relative to a runner's recent effort, so a downhill doesn't count) makes nearby rivals decide whether to go with it.
- **Team scoring** is standard XC: the top five score and the 6th and 7th displace. The 6th runner breaks ties. Pro meets score four of six.

## Tests

```bash
npm test
```

Headless checks of every course's data (sections, heights, map, landmarks, theme, climate and wind), the newer courses' distances, records and calibration against real winning times, the race-day weather (honest forecasts, the same weather for the same seed, wet days slower by a believable amount, rain, wind and snow arriving mid-race, the career preview matching the race), believable winning times (cross country and track), the scoring rules, a full career season, a full manager season with recruiting, and the college career: offers, visits, signing day, a college season, redshirting, transfers and old saves loading, the track season (full high school, college and pro track seasons, doubles, PRs and season bests, qualifying by place and by standard, track PRs in recruiting, and saves from before the track season or taken mid-meet), the indoor season (`tests/indoor.test.js`: the 200 m oval and its lap splits, indoor against outdoor times and the altitude cost, indoor relays and their lanes, the indoor records, who gets an indoor season, a full high school indoor season into the outdoor one, the college and pro schedules, and old saves; `tests/indoorEvents.test.js`: the 1000 m and its timing against the 800 and mile, ratings that agree across the three, the 800 in six lanes, what each high school meet holds and qualifying for nationals through the 1600, and relay legs in the career: who is picked, the leg order, and relay results kept out of PRs), the track events (barrier and water-jump counts and the part-lap at every stadium, the steeplechase lap and distance, what the jumps cost, 800 m lanes and the break, the mile's extra 0.344 m, steeple and 800 winning times, which meets hold which events and entering by the nearest one), and that every college programme has a real conference and region and that every conference championship has enough teams. The rating tests race one field at Van Cortlandt, LaVern Gibson and on the track (and a college field as men and as women, at Apalachee, over 1500 m and 10,000 m) and check that the ratings agree, plus the course factors, the points scale, the day's conditions, and old career saves and records books getting ratings, and the training model: preset weeks and swaps, workout results (fresh runners hit targets, tired ones fade), sharpening and staleness, the season phases and peaking, the coach's plan, weekly decisions, race-day warm-ups, realistic gains over a season, and team coaching (old saves, training groups, team workouts, buy-in, sore runners, team talks and walk-ons). The rivals tests (`tests/rivals.test.js`) check the cast, that rivals persist across seasons, age, stay near your level and move on to college and the pros with you, where they race and that fields keep their size, head-to-head counts, margins and lines (by hand and over a simulated season), the honours rules at every level, the honours in the diary, and old saves getting rivals on load.

## Layout

```
index.html, css/style.css, css/career.css, css/training.css
js/main.js                 boot, title screen with a live attract-mode race
js/util.js                 RNG, formatting, DOM and colour helpers
js/data/                   courses, divisions, team and name pools; the indoor venues and events (indoor.js);
                           track geometry for 400 m and 200 m ovals, turn and altitude costs (oval.js)
js/sim/athlete.js          ratings → physiology
js/sim/race.js             the race engine and team scoring
js/sim/plan.js             the course plan on the ground: smoothed map, tangents, curvature
js/sim/rating.js           course ratings, the day's conditions and performance ratings
js/sim/weather.js          race-day weather: the forecast, changes during the race, wet ground and snow
js/sim/trackEvents.js      track event rules: the 800's lanes and pacing, the steeplechase (barriers,
                           water jump, the detour off the oval, hurdling), event specialists
js/data/events.js          the track events: distances, steeplechase barrier counts, nearest events
js/render/                 side-view scene, chase camera (chase.js), landmarks, runner figures, maps and profiles,
                           steeplechase barriers and water jump (steeple.js),
                           realistic-style lighting and textures (realism.js)
js/game/                   training, schedules, fields, career and manager logic, college programmes
                           and conferences (programs.js), recruiting and transfers (recruiting.js),
                           the career track season (track.js), ratings on career results (bests.js), who races indoors and the indoor schedule (indoor.js), relay legs at indoor meets (careerRelay.js),
                           training weeks, workouts and the season plan (workouts.js), training
                           groups, buy-in and team talks (coaching.js), the career's rivals and
                           head-to-head records (rivals.js), season honours (awards.js)
js/ui/                     screens: quick race, race HUD, results, career, recruiting, manager,
                           and the training week, workout and progress panels shared by both (training.js),
                           rivals, head to head and honours (rivals.js)
```

Saves are kept in the browser's localStorage. Saves from versions with the old fictional colleges still load: each fictional school becomes a similar real programme (`LEGACY_IDS` in `js/game/programs.js`).
