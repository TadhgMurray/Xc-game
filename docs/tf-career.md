# Careers and coaching in every event

A career can be in distance, sprints (with hurdles), jumps, throws or multis, and a coach can have any of those groups or the whole
team. Distance is as it was. Everything else is in the `tf*` files.

| File | What's in it |
| --- | --- |
| `js/game/tfGroups.js` | the groups, their events, types of athlete, what a high schooler can do in the fall |
| `js/game/tfTrain.js` | kinds of week, the days in them, what a week does |
| `js/game/tfMeets.js` | calendars, who else is there, an event worked out, a school's strength in each group |
| `js/game/tfTeam.js` | a championship scored 10-8-6-5-4-3-2-1 over every event |
| `js/game/tfCareer.js` | an athlete's career: seasons, meets, rivals, changing group, pro money |
| `js/game/tfCoach.js` | the sprints, jumps, throws and head coach |
| `js/ui/tfHub.js`, `js/ui/tfTeam.js`, `js/ui/tfPlan.js` | their pages |

So far only the coaching can be reached. `OWN_CAREERS` in `tfGroups.js` set to `true` opens the athlete's own careers: the Event row of a
new career, and moving there from distance.

## Saves

An athlete's career has `c.grp` (`spr`, `jmp`, `thr`, `mul`; none is distance) and `c.tf`. The ratings are `c.ath.tf`.
A coach's save has `d.job` (`spr`, `jmp`, `thr`, `head`; none is distance) and is kept in the same five slots.
A save without them opens as distance.

Teams, fields and athletes are reckoned on a distance runner's scale (50 high school, 69 college, 84 pro). Only `ath.tf` is on the
event ratings' own, where 80 is a state champion. `toEv` and `fromEv` in `tfGroups.js` go between them, and `allRound` gives what a
multi-eventer needs in each event.

`allEv` is the first season a team's track titles are scored from every event. A new save has 1. A save from before gets its next
season when it's opened. Titles already won stay. A distance coach is still judged on distance points.

## A year

Fall is training: ten weeks and a sport or the weight room in high school, three blocks of four weeks in college. Then indoors where the
school has it, and outdoors. College goes conference, regional (the top 12 go on), NCAA. A pro has the Diamond League, US
championships and the Worlds or Olympics.

An athlete can change group in the fall. Technique starts low in the new one and the body ratings stay.

## Coaching

- In high school the sprints coach has the jumps and multis. In college they are their own job. `JUMPS_APART` in `tfCoach.js` set to
  `false` gives them to the sprints coach there too.
- The goal is points at the conference meet, or at State in high school: what the group should score on paper and 5% more.
- The head coach hires a coach for each group, can coach one group (not distance), and splits 45 places in college.
- Offers for the same job at a stronger school come from a reputation of 46, head coach from 60 and three seasons. A distance coach can be offered
  a head coach's job from 60 and the fourth season. It carries on in the same save.

## For the events that can be played

`setEventPlayer({ can(ev), play(app, setup) })` in `js/ui/tfHub.js`. `play` gives back your row (`time` or `mark`, `wind`), or null to
have it worked out. The others' results are made around it.

## For the colleges

`groupStrength` in `tfMeets.js` reads `p.grp.M.spr` (and `jmp`, `thr`, `mul`; `F` for women), 0 to 100, when a program has it. Until then it's
worked out from prestige and the league.
