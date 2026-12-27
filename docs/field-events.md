# Jumps, throws and multis, as they are played

Quick race, Field events. Careers use the same screens (`js/ui/eventPlay.js`). The base (codes, ratings, rules, results) is in
`docs/events-plan.md`, the sprints in `js/sim/sprint.js`.

One button. Press at the mark, hold, let go. Before a try you pick how hard: Smooth, Hard or All out, the sprints' words. Harder goes
further and leaves less time to press. The strip under the picture shows real time, so what it shows is what counts.

| Event | Press | Hold and let go |
| --- | --- | --- |
| Long | at the board; over it is a foul | the angle |
| Triple | at the board, then as the foot lands | the third is held, for the angle |
| High | on the takeoff mark | over the bar, to snap the legs clear |
| Vault | as the pole is planted | at the top, to turn over the bar |
| Shot, discus, hammer, weight | on the beat of each turn | straight down the middle; off it goes to the side or into the cage |
| Javelin | at the line; over it is a foul | the angle, by the wind |

| File | What's in it |
| --- | --- |
| `js/field/rules.js` | how each event feels: windows, speeds, what a miss costs. Change the feel here |
| `js/field/runway.js`, `over.js`, `ring.js` | an attempt: long and triple; high and vault; the throws |
| `js/field/stage.js`, `bake.js`, `dress.js`, `figure.js`, `poses.js` | the stadium painted once by the races' own code, the pit or cage on it, the people |
| `js/game/fieldMeet.js` | who is there, the table, what you need, tiredness |
| `js/ui/fieldPlay.js`, `fieldStrip.js` | the screen: keys, touch, controller, the strip |
| `js/ui/fieldMeet.js` | a competition from the warm-up to the last try; a multi's cards |
| `js/ui/fieldRuns.js` | a multi's runs: sprints and hurdles on their own screen, 800 to 1500 as a race |
| `js/ui/field.js` | the setup page and the results |

Marks: `M` is what somebody's ratings are good for, and the best of six by a hand about 0.03 s off is that, within 3.5%
(`tests/field.test.js`). The others in the field are worked out from the same ratings by `js/sim/meetEvent.js`.

A multi: tries and presses add tiredness, which makes the windows shorter, and a night's sleep takes most of it off. Any try, event
or the rest of a multi can be decided for you, from your ratings.

`node tools/fieldplay.cjs --ev long --pics dir` plays an event in a browser and takes pictures; `--whole` goes to the results.
