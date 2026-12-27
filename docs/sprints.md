# Sprints, hurdles and the 4x100

Run from Quick race, Track, under *Sprints and hurdles*. Which events there are depends on the level and the track (`js/data/sprints.js`): outdoors the 100, 200, 400, the 100 or 110 hurdles, the 400 hurdles (in high school the 300 too) and the 4x100; indoors the 60, 200 and 400 and the 60 hurdles (in high school the 55 and 300 and the 55 hurdles too). A dual meet is a straight final. An invitational has two heats and a championship three: the first of each and the fastest of the rest go to the final, and the best go in the middle lanes. Hurdle heights, spacings and lanes are those of `js/data/eventRules.js`.

## How one is run

**Push harder and the timing gets tighter.** One button does everything: Space (or Enter or J), a tap anywhere, or A on a controller. A patch in your lane is where it's wanted and a ring closes on your feet as you get there: the rise out of the drive, strides at top speed, each takeoff, sending the next runner off and passing the stick, and the lean.

- **Tap** (as it comes): tap on each patch, and pick Smooth, Hard or All out (up and down, or the buttons). Harder is faster, with shorter patches, and you tighten up sooner.
- **Hold**: hold to push and let go on the patch. At top speed ride just under a red line that comes down as you tire.

The way is picked on the lane draw page and kept (`harrier.sprintWay`). Which of the two comes first is one word in `sprintWay()` (`js/ui/sprintScreen.js`).

Going before the gun is a false start and you're out. In college and above so is going less than 0.1 s after it, as where the blocks have sensors; in high school it goes by the starter's eye. Left alone, you still get off the blocks, late, and run on badly: nobody is ever stuck.

## The parts

- `js/sim/sprint.js`: the running, the same `step()` for you and the rivals, 240 to the second. How it all feels is in `FEEL`. A rival presses the same button, a little off by how good they are.
- `js/sim/sprintSpec.js`: what each event is. `js/sim/sprintRace.js`: one race in lanes, on the track.
- `js/game/sprintMeet.js`: who is in it, heats, lane draw, who goes on, the final. It ends as a finished event (`docs/events-plan.md`, part 4), which the records book and a profile take. A relay has no book.
- `js/ui/sprintScreen.js`, `sprintSheet.js`, `sprintResults.js`: the screen, its cards, the results. Fetched when the first sprint starts.
- `js/render/sprintPoses.js`, `sprintDraw.js`: the pictures. `sprintArt.js` is where they are hung on the race's own drawing; it is empty in every other race.

Times are held to `quickEvent`'s for the same people by `tests/sprints.test.js`.

## Not in it

- Rivals never false start or fall. (`quickEvent`'s sometimes do.)
- The 4x200 and the sprint medley, and sprints in a multiplayer race.
- No records from all players for these.
