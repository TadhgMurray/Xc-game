// Which race engine this is. A run can only be run again on the engine it was run on, so all players' records (game/
// boards.js) keep this number with each mark, and one set on another stays listed as set on an older version.
// Raise it with any change that makes races come out otherwise: tests/sameRace.test.js, whose numbers change with them,
// asks for it.
// 2: everyone has a kick, relay legs of 800 m and up run as the open race is, and high school track fields have a front as fast as
// the real one
// 3: runners take the inside when it is free, and wet hills and bends bring them down
export const ENGINE = 3;
