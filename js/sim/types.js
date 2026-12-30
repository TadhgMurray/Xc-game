// Shared domain types for the race sim: courses, runners, races, the weather.
// Types only (JSDoc): import them with `import('../sim/types.js').Runner` and so on.

// --- courses ------------------------------------------------------------------------------

/** @typedef {'grass'|'dirt'|'woods'|'mud'|'paved'|'gravel'|'sand'|'track'} Terrain */
/** @typedef {'clear'|'overcast'|'rain'|'drizzle'|'fog'|'indoors'} Sky the venue's usual race-day sky */
/** @typedef {'hsB'|'hsG'|'colM'|'colW'|'proM'|'proW'} DivKey */
/** @typedef {'sash'|'stripe'|'band'|'yoke'|'plain'|'hoops'} KitStyle a singlet's pattern (hoops are drawn plain) */
/** @typedef {'hs'|'college'|'pro'} Tier */
/** @typedef {'M'|'F'} Sex */

/** A stretch of a lap: lap meters from and to, its name, the ground, its width (m). */
/** @typedef {[start: number, end: number, name: string, terrain: Terrain, width: number]} Section */

/**
 * @typedef {{ type: 'hay'|'mill'|'roof'|'water'|'bridge'|'barn', at: number,
 *   len?: number, hall?: boolean, log?: boolean, leap?: boolean }} Feature something on the course, at lap meters; a barn: a building the race runs through (hall: the castle's, La Mandria); log: a log to jump, not bales; leap: water small enough to jump
 */

/**
 * A landmark drawn on the map and in the scenery (render code reads the extra fields).
 * @typedef {{ kind: string, at?: [number, number], dir?: number, dist?: number, base: number,
 *   name?: string, zoom?: number, wall?: string, roof?: string, open?: boolean }} Landmark
 */

/** @typedef {'autumn' | 'summer' | 'eucalyptus' | 'conifer' | 'palm' | 'poplar' | 'bare' | 'oak'} TreeKind */
/**
 * How a venue looks.
 * @typedef {{ sky: [string, string], sun: [number, number, string], backdrop: string, back: string,
 *   trees: TreeKind, grass: string, rough: string, dirt: string, crowd: number, leaves?: boolean,
 *   heat?: boolean, packed?: boolean, clouds?: number, dry?: boolean, oaks?: boolean, pines?: boolean, breath?: boolean, board?: number, lights?: boolean, roof?: 'barrel'|'flat',
 *   crowdBy?: number[][], hall?: Hall, mat?: string, sprint?: number, floor?: number, sprintCol?: string, lanes2?: string, rail?: number }} Theme
 * hall: what is around an indoor track. mat: its landing pads. sprint: how many sprint lanes are painted on the floor. floor: how many people are on it. sprintCol: the sprint lanes and runways. lanes2: every other lane.
 * rail: how many stand around the outside.
 * @typedef {{ roof: [string, string], wall: [string, string], truss: string, banners: string[], windows?: [number, number, string, boolean?][], row?: string, frame?: string, net?: string, duct?: string, strut?: string }} Hall windows: from and to how high up the wall,
 * as shares of it, and their color. (true: one long band of panels). row: small banners
 * in a row along the walls. frame: the frames the hall stands on. net: a curtain gathered up around the infield. strut: columns along the walls
 */

/** An indoor oval: straight length, lanes, lane width (m), banking (degrees). */
/** @typedef {{ str: number, lanes: number, laneW: number, bank?: number, outdoor?: boolean }} OvalSpec outdoor: a 400 m track with its straights made longer (sprintRace.js) */

/** A stand by a track: lap meters from and to, depth and height (m), what it is. */
/**
 * @typedef {[p0: number, p1: number, depth: number, height: number,
 *   kind: 'grand'|'open'|'bleach'|'berm'|'arena']} Stand
 */

/**
 * A cross country course or a track. One lap of it; position 0 is the finish line.
 * Tracks carry `track: true` and the track-only fields.
 * @typedef {object} Course
 * @property {string} id
 * @property {string} name
 * @property {string} [place]
 * @property {string} [country]
 * @property {string} [region]
 * @property {string} blurb
 * @property {string} [meets]
 * @property {number} lap meters
 * @property {Partial<Record<DivKey|'hs', number>>} [dist] race distance by division, where not the usual
 * @property {number} mud 0..1
 * @property {number} temp usual race-day °C
 * @property {{ div: DivKey, k: number }} [mild] a track where warmth costs a division's long races less, being run after dark: k of it (trackDay.js heatIn)
 * @property {Sky} weather
 * @property {[number, number][]} elev lap meters, meters above sea level
 * @property {Section[]} s
 * @property {Feature[]} features
 * @property {Landmark[]} landmarks
 * @property {[number, number][]} map the course drawn on a 0-100 map, y down
 * @property {{ at: [number, number], turn: number, lanes: number, ease: number, col?: string, str?: number, r?: number }} [oval400] the running track the course goes onto, as it was measured: its middle
 *   (map units), which way its straights lie (radians, world), its lanes, over how many meters before it the course bends to meet it, its color if not red,
 *   and the length of its straights and the radius to its curb where they were measured too (m; else a standard track's)
 * @property {{ out: number, back: number, terr: Terrain, w: number, at: [number, number][] }} [link] raced for more than a lap, the way
 *   from each lap to the next where the course ends away from its start: how far before the finish it leaves the lap and how far after
 *   the start it joins it (m; it is as long as the two together), its ground and width, and where it goes (map units, evenly spaced)
 * @property {boolean} [exact] traced point for point off a detailed map: laid out as traced, no smoothing of its bends or wiggle
 * @property {{ map: string, elev: string, approx?: boolean }} [source]
 * @property {import('./route.js').Route} [route] made for one race, from its real route (route.js): the lap is the race
 * @property {Theme} theme
 * @property {Record<string, Terrain>} [drawn] stretches, by name, whose ground is drawn as another kind than they are run as
 * @property {number} [rough] tussocks and plow: a cost on every meter
 * @property {[number, number, number]} [ease] from and to on the lap, and what a meter there costs of what it would: a stretch moved to where it
 *   really goes, longer and higher than its meters say, takes as long as before
 * @property {number} [funnel] meters over which the wide start narrows to the course's own width (520)
 * @property {number} [alt] altitude, meters
 * @property {true} [track]
 * @property {string} [surface] the track's color
 * @property {Stand[]} [stands]
 * @property {[number, number, string, string, number?][]} [painted] a sprint's own lines on the track (sprintRace.js), in place of the usual
 * @property {boolean} [indoor]
 * @property {OvalSpec} [oval] an indoor 200 m oval
 * @property {boolean} [local] a local indoor venue (localIndoor)
 * @property {import('../game/ownCourse.js').OwnDoc} [own] a player's own course: what it is made from
 * @property {'in'|'out'} [water] which side of the second bend the steeple's water jump is
 */

/**
 * A division: who races, how far.
 * @typedef {{ label: string, short: string, sex: Sex, dist: number, tier: Tier, key: string,
 *   track?: { cs: number, dprime: number, jump: number }, far?: [number, number][] }} Division
 */

// --- runners ------------------------------------------------------------------------------

/** @typedef {'front'|'pack'|'even'|'kick'} Tactic */
/** @typedef {{ end: number, spd: number, hil: number, mud: number, kck: number, iq: number, con: number }} Ratings */

/**
 * @typedef {{ skin: string, hair: string, hairStyle: string, height: number, shoe: string, sock: string,
 *   gait: number, arm: number }} Look
 */

/**
 * An athlete: who a runner is, between races. Career code adds its own fields.
 * @typedef {object} Athlete
 * @property {string} id
 * @property {string} first
 * @property {string} last
 * @property {boolean} [mono] known by one name
 * @property {Sex} sex
 * @property {number} age
 * @property {string|null} nation
 * @property {Ratings} a
 * @property {number} pot
 * @property {Tactic} tactic
 * @property {Look} look
 * @property {number} fitness
 * @property {number} fatigue
 * @property {number} injury
 * @property {number} [hrd] hurdling, for the steeple
 * @property {number|string} [spec] the event they specialize in
 * @property {string} [star] a real runner: their kind (js/data/stars.js)
 * @property {number} [past] a star from an earlier era
 * @property {number} [relayLeg] the relay leg they're picked for
 * @property {string} [tm] a team career member's uid (js/game/teamRace.js)
 * @property {string} [league] a league friend's uid, in a live league race (js/ui/leagueLive.js)
 */

/**
 * Ratings turned into the race model: critical speed and its drift, the W' tank, top speed,
 * and how hills, mud and the kick treat them. Speeds m/s, W' meters.
 * @typedef {{ cs: number, dprime: number, vmax: number, drift: number, upK: number, downK: number,
 *   mudK: number, kickEff: number, noise: number, startBoost: number, hill: number, kick: number, kickM: number, kicker?: number,
 *   kickKind?: import('./athlete.js').KickKind, kickBase?: number }} Physiology
 */

/**
 * A human runner's controls.
 * @typedef {{ auto: boolean, effort: number, surge: boolean, follow: boolean, touched?: boolean,
 *   dialSet?: boolean, base?: number, steer?: number, dip?: boolean, held?: boolean, kick?: boolean, steerAssist?: boolean, jump?: boolean, letgo?: boolean }} Ctrl
 * (letgo: held, letting go down a hill, downhill.js; jump: a tap to time the jump ahead, jumpTiming.js; kick: the finishing kick, latched: top speed to the line, moments.js; steerAssist: false for manual steering,
 * the runner holds its line until steered; unset or true, the AI picks the line after a few seconds without steering)
 */

/** @typedef {{ t0: number, dur: number, side: number }} Fall */
/** @typedef {{ at: number, water: boolean, n: number }} Jump a steeple barrier, in race meters */

/**
 * A runner in a race. s is meters along the course, l meters from the left tape.
 * @typedef {object} Runner
 * @property {Athlete} ath
 * @property {string} teamId
 * @property {Team|undefined} team
 * @property {Physiology} ph
 * @property {number} idx
 * @property {number} bib
 * @property {boolean} isPlayer
 * @property {Tactic} tactic
 * @property {number} s
 * @property {number} l
 * @property {number} lt the lane they're steering for
 * @property {number} lv sideways speed
 * @property {number} v
 * @property {number} vEq effort, as a speed on flat ground
 * @property {number} es effort smoothed over a few seconds (NaN before the first step: a number from the start, or each new one is an object)
 * @property {number} w what's left in the tank
 * @property {number} target
 * @property {number} decideIn
 * @property {number} noise
 * @property {number} laneBias
 * @property {number} passT
 * @property {number} [steerT] race time the player last steered
 * @property {boolean} blocked
 * @property {boolean} draft
 * @property {boolean} bonk
 * @property {boolean} bonkLogged
 * @property {number} [bonks]
 * @property {number} [csPen] critical speed lost to blowing up
 * @property {boolean} done
 * @property {number|null} time
 * @property {number} place
 * @property {number[]} splits
 * @property {number[]} kmPlace
 * @property {number} phase stride phase, for drawing
 * @property {number} hop
 * @property {Ctrl|null} ctrl
 * @property {{ type: 'push'|'settle'|'go', until: number, k?: number }|null} order a coach's call (k: how hard, when not the usual)
 * @property {{ until: number }|null} [tuck] told to tuck in behind the runner ahead (coachSpot.js)
 * @property {Runner|null} [tuckOn] who they're tucked in behind
 * @property {import('./teamPlan.js').Part|null} job their part in a coach's plan (teamPlan.js)
 * @property {{ k: number, until: number }|null} [lift] a lift from the coach's voice: critical speed up by k (coachSpot.js)
 * @property {{ to: number, k: number }|null} [hillAtk] attacking a climb, to this meter (moments.js)
 * @property {import('./moments.js').Moment|null} [moment] a question the race is asking the player (moments.js)
 * @property {import('./downhill.js').Rolling} [roll] letting go down the hills: the balance gone and what it won (downhill.js)
 * @property {import('./guillotine.js').Out} [out] out at a cut, in a guillotine race
 * @property {import('./jumpTiming.js').Tap | null} [tap] the last jump they timed (jumpTiming.js)
 * @property {import('./jumpTiming.js').TapTally} [taps] and all of them
 * @property {import('./packCall.js').PackCall[]} [calls] the calls they made to their team (packCall.js)
 * @property {number} kickLeft the kick they still have, meters of the reserve (athlete.js kickPhysiology)
 * @property {number} judge how far they misjudge it, of the tank: under 0, they go out too hard (race.js saving)
 * @property {boolean} [went] they've gone for the line with it
 * @property {number} [told] how many who went they've been told of
 * @property {boolean} kickOpen in the last ph.kickM: it's in the tank with the rest
 * @property {number} [kickNo] meters to go when the player said not yet to the kick
 * @property {import('./moments.js').Tally} [tally] what the race kept for the breakdown (moments.js)
 * @property {string|null} packLeader
 * @property {number} curPlace
 * @property {number} contact
 * @property {number} lean
 * @property {number} wPrev how wide the course was a step ago (NaN before the first)
 * @property {{ who: Runner, until: number, from?: number }|null} [cover]
 * @property {string} [coverSeen]
 * @property {number} [coverT]
 * @property {number} [moveSaid]
 * @property {number} [ref800]
 * @property {number|null} [mudO] the mud line they've chosen, meters right of the middle
 * @property {Fall|null} [fall]
 * @property {number} [fallT0]
 * @property {number} [falls]
 * @property {number} [stopT] when they came to a stop past the line, on the race's clock
 * @property {number} [heldAt] when they were last held up behind someone
 * @property {number[]} [fallAt]
 * @property {number} [hurt]
 * @property {number} [dipAt]
 * @property {number} [dipLate]
 * @property {boolean} [dive]
 * @property {boolean} [photo]
 * @property {number} [finL]
 * @property {number} [accK] how quickly they pick up speed
 * @property {number} [lane] 800 m lane draw
 * @property {boolean} [alley] in the outer group of a split track start, held to the outer half to the break
 * @property {number} [nj] steeple: the next jump
 * @property {{ J: Jump, to: number, f: number, loss: number, fall?: boolean }|null} [jmp]
 * @property {number} [wet] steeple: where they came out of the water
 * @property {boolean} [blindJump]
 * @property {import('./sprintRace.js').Doing} [tp] a sprinter's pose (sprintRace.js); lane: theirs, from 0
 * @property {number} [lane]
 * @property {number} [blindLogT]
 * @property {number} [jumpFalls]
 * @property {{ n: number, lost: number }} [jumps]
 * @property {string} [pid] multiplayer: the player's id
 * @property {string} [pname] multiplayer: the name shown for the player
 * @property {string} [tag] multiplayer: the player's color
 * @property {string} [says] your ghost: the words on its tag (js/game/ghost.js)
 * @property {string|null} [prof] the stats profile a player's result goes to
 * @property {import('./relay.js').RelayState} [relay] a relay team's slot: its legs and exchanges
 * @property {string|null} [baton] the baton's color, when it's in hand
 * @property {number} [s0] relay: where they were a step ago
 * @property {number} [vs] relay: ground speed along the race line
 * @property {number} [vl] drawing: the displayed lane, easing toward l
 * @property {number} [dep] drawing: depth from the near tape this frame
 * @property {number|null} [_sx] drawing: screen position of the head this frame
 * @property {number} [_sy]
 * @property {number} [_ord] drawing: their place in the order things were drawn last frame
 * @property {number} [_stT] drawing: the shared tick the stride last moved on
 */

/**
 * A team in a race (a school, a college, a club or a nation).
 * @typedef {{ id: string, name: string, short?: string, colors: string[], region?: string, conf?: string,
 *   prestige?: number, nation?: string, kitStyle?: KitStyle }} Team
 */

/**
 * Who starts a race.
 * @typedef {{ ath: Athlete, teamId: string, bib?: number, dayForm?: number, freshness?: number,
 *   tactic?: Tactic, packLeader?: string|null }} Entrant
 */

/** @typedef {'info'|'player'|'move'|'lead'|'section'|'split'|'win'|'bonk'|'weather'|'relay'|'net'} LogType 'net': an online race's own lines (js/ui/multiNet.js) */
/**
 * A line in the race log: one this game's race wrote, or (net) one an online race's host sent,
 * whose type is whatever the host's game called it (js/ui/multiNet.js).
 * @typedef {{ t: number, text: string, type: LogType, who: string|null, where?: string, net?: undefined }
 *   | { t: number, text: string, type: string, who: string|null, where?: undefined, net: true }} LogEvent
 */

// --- the weather --------------------------------------------------------------------------

/** @typedef {{ speed: number, to: number }} Wind to: the direction it blows toward, radians in map space */
/** @typedef {'rain'|'sleet'|'snow'} Precip */

/**
 * A race-day forecast: plain data, made before the race exists. Its chances are the ones the
 * race uses. pHeavier and pEase are set when it is raining at the start, pRain when not.
 * @typedef {object} Forecast
 * @property {number} [month] when in the year, 1 to 13, where its date is known
 * @property {number} v
 * @property {string} course
 * @property {number} temp
 * @property {'clear'|'overcast'|'fog'} sky
 * @property {import('../data/climate.js').WxKind} [type] the kind of day it is (forecast.js); one of before says none
 * @property {'bright'|'clear'|'hazy'|'misty'|'none'} [sun] how it shines; bright: a rare day of very clear air
 * @property {number} rain0 rain at the start, 0..1
 * @property {Precip|null} kind0
 * @property {number} ground how soft the ground is against an ordinary day
 * @property {number} pFrozen
 * @property {number} base
 * @property {number} [pHeavier]
 * @property {number} [pEase]
 * @property {number} [pRain]
 * @property {[number, number]} window
 * @property {number} peak
 * @property {number} tempDrop
 * @property {Wind} wind
 * @property {number} pWind
 * @property {'up'|'swing'} windKind
 */

/**
 * What the weather does during a race, at a fraction f of it.
 * @typedef {{ say: 'starts', f: number, rain: number, kind: Precip, temp: number }
 *   | { say: 'heavier', f: number, rain: number, kind: Precip|null, temp?: number }
 *   | { say: 'easing'|'stops', f: number, rain: number }
 *   | { say: 'windup'|'swing', f: number, wind: Wind }} WeatherEvent
 */

// --- the engine's classes -----------------------------------------------------------------

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./race.js').Track} Track */
/** @typedef {import('./weather.js').LiveWeather} Weather */

export {};
