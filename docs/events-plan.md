# Sprints, hurdles, jumps, throws and multis: what everyone builds on

A contract between the chats adding them. **Now** is in the code already (`js/data/events.js`, `js/data/marks.js`, `tests/eventMarks.test.js`). **Next** is agreed here and still to be written; its names and shapes won't change without a message to everyone.

Nothing here goes on main until the owner has played the trials.

## 1. Events (now)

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
- `isField(ev)`, `isMulti(ev)`, `biggerWins(ev)`, `hasWind(ev)`.
- `evMeters(ev)`: the meters run, and **0** for a jump, a throw or a multi. Never divide by it unasked.

## 2. Marks (now)

- A run's mark is `time`, in seconds, as always.
- A jump's or a throw's is `mark`, in **whole millimeters**. A multi's is `mark` too, its points.
- A row has `time` or `mark`, never both. Code that only knows times then finds none, and can't show a 7.10 m jump as 7.10 s.

Millimeters because high schools measure to a quarter of an inch. In centimeters 6' 2" would come back as 6' 1½".

`js/data/marks.js` does all of it:

- `markOf(ev, row)` and `asMark(ev, v)`: get a row's mark, and make one.
- `compareMarks(ev, a, b)` for sorting and `isBetter(ev, a, b)` for a PR. **Don't write `<` between two marks.**
- `mmOf(feet, inches)`: from feet and inches.
- `markText(ev, v, { tier, both, wind })`: as written. A high school gets feet and inches, college meters with feet after (`both`), a pro meters.

## 3. Wind (now the helpers, next the rest)

`wind` is meters a second, one decimal, above 0 from behind, on the row it belongs to: a sprint's heat (every row in it has the same) or one jump. It is left out indoors and in events without it (`hasWind`). Over +2.0 (`isWindy`) the place counts and the mark isn't a PR, a season best or a record; it is kept with its wind and shown so.

## 4. A finished event as data (next: `js/sim/meetEvent.js`)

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

## 5. Working it out, and playing part of it (next)

```js
quickEvent({ ev, divKey, indoor, entrants, seed, temp, wind, alt, rounds })  // → a finished event, at once
```

`entrants` are the ones a race takes (`{ ath, teamId, dayForm }`). The same seed gives the same event on every machine. It draws only from its own seeded generator, so no race already in the game changes.

For playing, the same event a step at a time:

```js
const F = new FieldEvent({ …the same });
F.next()          // → { i, round, try, height, wind, others… } whose turn it is; null when it's over
F.work()          // that try, worked out from ratings
F.put(outcome)    // or that try as it was played: a Try, or 'o' 'x' '-' 'r' at a height
F.result()        // the finished event
```

**Harrier 14** plays by calling `put` for the player and `work` for the rest; `ability(ath, ev, divKey)` says what a good try is worth for them, in millimeters, with how much tries vary and how often they foul. So a played try and one worked out come from the same numbers.

**Harrier 7** runs a sprint or hurdles in its own engine from `sprintAbility(ath, ev, divKey)`: the time they'd run on a normal day with no wind, and the parts it comes from (start, top speed, holding it, hurdling). It returns the shape in part 4. `quickEvent` must agree with it: the same field's winning times within 1% on average. I test that from my side once there is an engine to test.

**A multi** is its parts in order, each a finished event of its own shape; `points(ev, value, table)` scores each. A player in one plays some parts and has the rest worked out.

## 6. Who holds what (next: `js/data/eventRules.js`)

`programOf({ tier, state, indoor, sex })` → the events held, and `rulesOf(ev, { tier, state, indoor, sex })` → the implement's weight, hurdle height and spacing and number, starting height and how it goes up, tries, how many are in the final, and lanes. Each value has its source beside it. **One not found in a rule book or an official meet page is null, and the event isn't offered there.** Nothing is guessed.

## 7. New ratings (next: `js/sim/eventRatings.js`)

`tfOf(ath)` → `{ vel, pow, spr, hold, tec: { start, hurdle, high, vault, horiz, shot, disc, hammer, jav } }`, each 0 to 99: speed, power, spring, holding speed, and technique by event group.

- An athlete made for these events has them saved as `ath.tf`. Anyone without gets the same ones every time, worked out from who they are and their running ratings, never drawn from a race's generator.
- **The seven ratings in `ath.a` keep their meaning.** `a.spd` is surges in a distance race; it isn't top speed. The new ones aren't added to `ATTRS`, `ovr` or `physiology`, so no existing race changes and `tests/sameRace.test.js` keeps its numbers.
- `makeEventAthlete(rng, { ev, sex, level, … })` makes a sprinter, jumper, thrower or all-rounder of a given level.

**Harrier 13:** training raises `ath.tf`; make it on the first use with `ath.tf ??= tfOf(ath)`.

## 8. Where an event is read as a distance or a mark as a time

Found by searching `js` and `server` for events used as numbers and times compared. It is where to start, not proof that there is no other place; line numbers are as of this commit. *Safe* should go on working as it is.

**Safe, a code used as a key or a name:** `ui/coach.js:378`, `ui/managerTrack.js:102`, `game/boards.js` keys, `game/stillToDo.js`, `game/pastCoach.js`, `game/records.js` keys, `game/profiles.js` keys, `ui/teamSeasons.js` (below 0 is still cross country), `net/protocol.js:176` (it cuts off at 20,000, which is why field codes are under it), `game/shareCard.js:45` for field codes.

**Must ask `kindOf` first:**

| Where | What it does | Whose |
| --- | --- | --- |
| `game/boards.js` `okKey` | three to five digits, so a 60 is refused | me |
| `game/boards.js` `faster`; `server/marks.mjs:87`; `net/marks.js:34,51,54` | the lower number wins | me |
| `game/records.js:476, 607–697, 752, 788` | the lower time is the record; `gapS` words | me |
| `game/shareCard.js:45` | 100 m at least | me |
| `game/profiles.js:493–524` | `time > 0`, so a field PR is left out | me |
| `game/savePack.js:12` | only rounds `time` (a mark is whole already) | nothing to do |
| `game/track.js:149–200, 347–351, 463–530` | field sizes, the nearest event, starts a `Race` for whatever is next | 13 |
| `game/track.js:630, 656–711, 795, 843–894, 944` | PRs, season bests, standards, going through | 13 |
| `game/managerTrack.js:243, 334, 392–477, 805–822` | the same for a coach's team | 13 |
| `game/careerRelay.js`, `sim/relay.js` | relay legs: no 4×100 | 7 |
| `game/training.js:409`, `game/workouts.js:289`, `game/trackEstimate.js` | injuries by distance, "for the 5000", an estimate by running it | 13 |
| `game/recruiting.js:164–169`, `game/early.js:24`, `game/goal.js:109`, `game/stillToDo.js:82` | PRs as times | 13 |
| `game/rivals.js:575–664`, `ui/rivals.js:17` | a rival's PRs; `ev >= 3000` picks the decimals | 13 |
| `game/pastRunners.js:99`, `game/pastCoach.js:34`, `game/teamPast.js:28`, `game/teamRace.js:102, 814–832` | saved as hundredths of a second: a field row there is its millimeters, told apart by the event | 13 |
| `sim/rating.js:455–589`, `sim/stars.js:48`, `game/bests.js` | a run's rating from its time: none for these events yet | me |
| `ui/quick.js:251, 291, 507`, `ui/quickMulti.js:40`, `ui/lobby.js:367` | field sizes, the event list, start times | 7 and 14 |
| `ui/results.js:191`, `ui/careerTrack.js:60–146`, `ui/career.js:299`, `ui/training.js:296` | results, PR lists | 7, 14 and 13 |
| `sim/trackEvents.js:56`, `sim/race.js` | a `Race` given a field code: must refuse | me |

`TRACK_EVENTS`, `INDOOR_QUICK` and `CAREER_EVENTS` keep only distance races until an event can be played. Putting one in early makes the game start a distance race for it.

## 9. Old saves, records and links

- No old code or key changes, so nothing is converted.
- An old save has no `ath.tf` and no `mark` rows. Both are worked out or missing, never an error.
- A save made with the new events and opened in an older copy of the game: field rows have no `time`, so they read as "no time" there.
- All players' records: a field event has no board until a played one can be checked on the server as a race is. Until then a mark is kept on the device only.

## 10. Order

1. This page, codes and marks.
2. `eventRules.js` with sources, then `eventRatings.js`, `meetEvent.js` and `quickEvent`, checked against real state meets, NCAA championships and world finals, men and women.
3. The places marked *me* above.
4. Where each pit, ring, cage and runway is at the game's stadiums, for drawing.
