# Sprints, hurdles, jumps, throws and multis: what everyone builds on

A contract between the chats adding them. Parts 1 to 7 are in the code, each with its tests. Names and shapes won't change without a message to everyone.

Nothing here goes on main until the owner has played the trials.

## 1. Events: `js/data/events.js`

An event stays a number, so every `Number(ev)`, `+ev` and saved key goes on working. Old codes are unchanged.

| What | Code | Name in `events.js` |
| --- | --- | --- |
| Flat sprint | its distance: 55, 60, 100, 200, 300, 400 | (the number) |
| Hurdles | the distance and 1, as the steeplechases are: 56, 61, 101, 111, 301, 401 | `H55 H60 H100 H110 H300 H400` |
| High jump, pole vault | 15001, 15002 | `HJ PV` |
| Long, triple jump | 15003, 15004 | `LJ TJ` |
| Shot, discus, hammer, weight, javelin | 15011 to 15015 | `SP DT HT WT JT` |
| Indoor pentathlon (women), indoor heptathlon (men) | 15021, 15022 | `PEN HEPI` |
| Heptathlon (women), decathlon (men), high school girls' outdoor pentathlon | 15023, 15024, 15025 | `HEP DEC PENO` |
| Relays | words, as now: `'4x100'`, `'4x200'`, `'smr'` | `RELAY_NAMES` |

Having a code doesn't mean a level holds the event: that is part 6.

Use these, never a comparison such as `ev < 800`:

- `kindOf(ev)`: `'sprint'`, `'hurdles'`, `'height'` (high jump, vault), `'jump'` (long, triple), `'throw'`, `'multi'`, or undefined for a distance race or a relay.
- `groupOf(ev)`: `'dist'`, `'spr'` (sprints and hurdles), `'jmp'`, `'thr'` or `'mul'`: whose coach it is.
- `isField(ev)`, `isMulti(ev)`, `biggerWins(ev)`, `hasWind(ev)`.
- `evMeters(ev)`: the meters run, and **0** for a jump, a throw or a multi. Never divide by it unasked.

## 2. Marks: `js/data/marks.js`

- A run's mark is `time`, in seconds, as always.
- A jump's or a throw's is `mark`, in **whole millimeters**. A multi's is `mark` too, its points.
- A row has `time` or `mark`, never both. Code that only knows times then finds none, and can't show a 7.10 m jump as 7.10 s.

Millimeters because high schools measure to a quarter of an inch. In centimeters 6' 2" would come back as 6' 1½".

`js/data/marks.js` does all of it:

- `markOf(ev, row)` and `asMark(ev, v)`: get a row's mark, and make one.
- `compareMarks(ev, a, b)` for sorting and `isBetter(ev, a, b)` for a PR. **Don't write `<` between two marks.**
- `mmOf(feet, inches)`: from feet and inches.
- `markText(ev, v, { tier, both, wind })`: as written. A high school gets feet and inches, college meters with feet after (`both`), a pro meters.

## 3. Wind

`wind` is meters a second, one decimal, above 0 from behind, on the row it belongs to: a sprint's heat (every row in it has the same) or one jump. It is left out indoors and in events without it (`hasWind`). Over +2.0 (`isWindy`) the place counts and the mark isn't a PR, a season best or a record; it is kept with its wind and shown so.

## 4. A finished event as data: `js/sim/meetEvent.js`

The same shape whether it was played, watched or worked out at once, for a sprint, a jump, a throw or a multi. It is plain data: it can be saved, sent and compared.

```js
{
  ev: 15003, divKey: 'colM', indoor: false, seed: 123,
  who: [athleteId, …],            // everyone entered; rows point into it
  rounds: [{
    name: 'Final',                // 'Heats', 'Semifinals', 'Qualifying', 'Final'
    groups: [{ wind: 1.2, rows: [Row, …] }],   // heats or flights, each in finishing order
    through: [0, 4, …],           // who goes on; left out in the last round
  }],
  rows: [Row, …],                 // the whole event's finishing order, the last round first
}
```

A `Row`:

```js
{ i: 0, place: 1, time: 10.12, lane: 4, react: 0.143 }                       // a sprint or hurdles
{ i: 0, place: 1, mark: 7830, wind: 0.6, tries: [Try, …] }                   // long, triple, throws
{ i: 0, place: 1, mark: 2150, heights: [[2050, 'o'], [2100, 'xo'], [2150, 'xxo'], [2180, 'xxx']] }  // high jump, vault
{ i: 0, place: 1, mark: 8123, parts: [{ ev: 100, time: 10.8, wind: 0.3, pts: 906 }, …] }            // a multi
{ i: 3, place: null, time: null, out: 'dnf' }    // out: 'dns' 'dnf' 'dq' 'fs' (false start) 'nm' (no mark) 'nh' (no height)
```

- `place` is null with no mark. Level places are allowed (two 3rds, then a 5th).
- **A `Try`** (long, triple, throws): `{ k: 'o', mark: 7830, wind: 0.6 }` measured, `{ k: 'x' }` a foul, `{ k: '-' }` a pass, `{ k: 'r' }` retired. In order, up to 6.
- **A height's word** is its attempts in order: `o`, `xo`, `xxo`, `xxx`, `-` passed, `x-` a miss and then a pass, `r` retired. A height not reached isn't listed.
- **Level marks:** in a jump or a throw the next best try decides, then the one after. In the high jump and vault, fewer misses at the last height cleared, then fewer in all, and a tie for first may go to a jump-off (`jumpoff: [[height, 'o'], …]` on those rows).

## 5. Working it out, and playing part of it: `js/sim/meetEvent.js`

```js
quickEvent({ ev, divKey, indoor, state, entrants, seed, temp, wind, alt, rounds, given })  // → a finished event, at once
```

- `entrants` are the ones a race takes (`{ ath, teamId, dayForm }`), with `seedMark` when there is one to seed them by. A relay's have `legs`, four athletes in the order they run, in place of `ath`.
- `state` (`'MA'`) is the high school's: it picks the implement, the hurdles and how many go on.
- `given` is `{ [i]: Row }`: rows already played, kept as they are, with the rest worked out around them.
- `rounds: 1` is a final only.

 The same seed gives the same event on every machine. It draws only from its own seeded generator, so no race already in the game changes.

For playing, the same event a step at a time:

```js
const F = new FieldEvent({ …the same });
F.next()          // → { i, round, try, height, wind, others… } whose turn it is; null when it's over
F.work()          // that try, worked out from ratings
F.put(outcome)    // or that try as it was played: a Try, or 'o' 'x' '-' 'r' at a height
F.result()        // the finished event
```

`quickPart(setup, p)` works out a multi's part `p` alone, `partsOf(setup)` lists them, and `multiResult(setup, parts)` adds them up, so a player can play some and have the rest worked out.

**Harrier 14** plays by calling `put` for the player and `work` for the rest; `ability(ath, ev, divKey)` says what a good try is worth for them, in millimeters, with how much tries vary and how often they foul. So a played try and one worked out come from the same numbers.

**Harrier 7** runs a sprint or hurdles in its own engine from `sprintAbility(ath, ev, divKey)`: the time they'd run on a normal day with no wind, and the parts it comes from (start, top speed, holding it, hurdling). It returns the shape in part 4. `quickEvent` must agree with it: the same field's winning times within 1% on average. I test that from my side once there is an engine to test.

**A multi** is its parts in order, each a finished event of its own shape; `points(ev, value, table)` scores each. A player in one plays some parts and has the rest worked out.

## 6. Who holds what: `js/data/eventRules.js`

- `programOf({ tier, state, indoor, sex })` gives the events held; `isHeld(ev, w)` asks about one; `programSource(w)` says where that was read.
- `rulesOf(ev, w)` gives the implement's weight, the hurdles' height, number and spacing, tries, how many are in the final, and lanes, or null where the event isn't held. `partRules(ev, w, from)` is the same for a multi's part.
- `firstHeight(ev, w, entries)` and `nextHeight(ev, w, h, left)` are the bar.
- `medleyLegs(w)`: the sprint medley's legs, only where a state's own meet holds it.

Read from the National Federation's, the NCAA's and World Athletics' rules and each state's own meet page or results; the links are in `SOURCES` in the file. What wasn't on a page isn't offered.

**Ours, not from a book:**

- The first height. States print theirs for a field nobody here has, so it is set a little under what the 6th best entry has done in a high school meet (Kansas has such a rule), the 18th in college and the 10th in a world final.
- Hammer in high school is offered nowhere: the states that hold it weren't confirmed.

**Known gaps:** indoors only Massachusetts, New Jersey, Delaware, Indiana, Michigan, Illinois and Wyoming have a state meet in it; any other state's is empty. Rhode Island and Vermont outdoors use the New England Championships' program. Virginia's is from one class's results.

## 7. New ratings: `js/sim/eventRatings.js`

`tfOf(ath)` → `{ vel, pow, spr, hold, tec: { start, hurdle, high, vault, horiz, shot, disc, hammer, jav } }`, each 0 to 99: speed, power, spring, holding speed, and technique by event group.

- An athlete made for these events has them saved as `ath.tf`. Anyone without gets the same ones every time, worked out from who they are and their running ratings, never drawn from a race's generator.
- **The seven ratings in `ath.a` keep their meaning.** `a.spd` is surges in a distance race; it isn't top speed. The new ones aren't added to `ATTRS`, `ovr` or `physiology`, so no existing race changes and `tests/sameRace.test.js` keeps its numbers.
- `makeEventAthlete(rng, { ev, sex, level, … })` makes a sprinter, jumper, thrower or all-rounder of a given level.
- `normalMark(ath, ev, { divKey, state })` is what they'd do on a normal day with no wind; `eventLevel(ath, ev)` is how good that is. `tfForMark(ath, ev, mark, …)` is the ratings that give a mark.
- Level: 50 an average varsity athlete, 70 the 8th at a big state meet, 80 a state champion, 88 the 8th at the NCAA, 95 the 8th in a world final, 99 a world champion.

**How it was checked** (`tests/meetEvent.test.js` has the real marks): 1st and 8th against North Carolina's 6A and 8A state meets of 2026 (javelin: New Hampshire's), the NCAA championships of 2025 in and out of doors, and the 2025 worlds, men and women. Eighth is within 3% in every run and 4.5% in every jump and throw; first within 5% and 8.5%, the discus 10%, where one real winner stood far ahead. No women's 100 m, vault, triple jump, hammer or men's vault, decathlon at the worlds was compared: their pages couldn't be read. What a level is worth in high school with its lighter implements and lower hurdles is fitted to those state meets, not from a table.

**Harrier 13:** training raises `ath.tf`; make it on the first use with `ath.tf ??= tfOf(ath)`.

## 8. Where an event is read as a distance or a mark as a time

Found by searching `js` and `server` for events used as numbers and times compared. It is where to start, not proof that there is no other place; line numbers are as of this commit. *Safe* should go on working as it is.

**Safe, a code used as a key or a name:** `ui/coach.js:378`, `ui/managerTrack.js:102`, `game/boards.js` keys, `game/stillToDo.js`, `game/pastCoach.js`, `game/records.js` keys, `game/profiles.js` keys, `ui/teamSeasons.js` (below 0 is still cross country), `net/protocol.js:176` (it cuts off at 20,000, which is why field codes are under it), `game/shareCard.js:45` for field codes.

**Must ask `kindOf` first:**

| Where | What it does | Whose |
| --- | --- | --- |
| `game/savePack.js:12` | only rounds `time` (a mark is whole already) | nothing to do |
| `game/track.js:149–200, 347–351, 463–530` | field sizes, the nearest event, starts a `Race` for whatever is next | 13 |
| `game/track.js:630, 656–711, 795, 843–894, 944` | PRs, season bests, standards, going through | 13 |
| `game/managerTrack.js:243, 334, 392–477, 805–822` | the same for a coach's team | 13 |
| `game/careerRelay.js`, `sim/relay.js` | relay legs: no 4×100 | 7 |
| `game/training.js:409`, `game/workouts.js:289`, `game/trackEstimate.js` | injuries by distance, "for the 5000", an estimate by running it | 13 |
| `game/recruiting.js:164–169`, `game/early.js:24`, `game/goal.js:109`, `game/stillToDo.js:82` | PRs as times | 13 |
| `game/rivals.js:575–664`, `ui/rivals.js:17` | a rival's PRs; `ev >= 3000` picks the decimals | 13 |
| `game/pastRunners.js:99`, `game/pastCoach.js:34`, `game/teamPast.js:28`, `game/teamRace.js:102, 814–832` | saved as hundredths of a second: a field row there is its millimeters, told apart by the event | 13 |
| `ui/quick.js:251, 291, 507`, `ui/quickMulti.js:40`, `ui/lobby.js:367` | field sizes, the event list, start times | 7 and 14 |
| `ui/results.js:191`, `ui/careerTrack.js:60–146`, `ui/career.js:299`, `ui/training.js:296` | results, PR lists | 7, 14 and 13 |

**Done:**

- `game/eventBook.js`: `recordEvent(finished, o)` puts one in the records book and gives the lines for the results; `noteEvent(finished, o)` counts it for a profile. Both keep the best mark that isn't windy (`legalBest`). In the book and in a profile the mark is in `t`, told apart by the event it is under. Write one with `fmtRow` (`game/records.js`).
- Boards take a 60 and refuse a jump, throw or multi. A link to share takes a 60 and refuses them too: there is no picture for one yet.
- `rate()` gives null for a sprint, jump, throw or multi, and no star enters one. A `Race` given a jump's, throw's or multi's code throws an error.

`TRACK_EVENTS`, `INDOOR_QUICK` and `CAREER_EVENTS` keep only distance races until an event can be played. Putting one in early makes the game start a distance race for it.

## 9. Old saves, records and links

- No old code or key changes, so nothing is converted.
- An old save has no `ath.tf` and no `mark` rows. Both are worked out or missing, never an error.
- A save made with the new events and opened in an older copy of the game: field rows have no `time`, so they read as "no time" there.
- All players' records: a field event has no board until a played one can be checked on the server as a race is. Until then a mark is kept on the device only.

## 10. Where the pits, rings, cages and runways are: `js/data/fieldPlaces.js`

Read off open aerial photos at ten of the stadiums and drawn back over them to check: Hayward Field, Drake, Hilmer Lodge, Franklin Field, Mike A. Myers, Cobb Track, Arcadia, Icahn, Louis II and Letzigrund. Each place is in meters on the real track, with the finish at the right end of the home straight. `onOval()` moves a place onto the oval the game draws. Good to half a meter where the photo is sharp and a meter and a half where it isn't.

Not seen, or not certain:
- **Bislett**: no open photo of Oslo could be fetched. **The indoor tracks**: they have roofs.
- **Louis II**: the roofs hide both straights, so which side the finish is on is taken, not seen.
- **Letzigrund**: no mats, pits or cage were out, and the back straight was in shadow.
- **Drake**: no vault or high jump mats were out. **Franklin Field**: no throws in the stadium. **Arcadia**: no rings found, and its cage is a guess from a concrete pad outside the first turn.
- Any place marked `sure: false` is there in the photo, but what it is for is a reading.

Mats and cages are moved about, so theirs is where they stood on the day of the photo.
