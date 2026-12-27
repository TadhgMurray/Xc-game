// How many places each state's championship gives medals (or its own award) to: [cross country, track]. 0: its papers that
// were read don't say. From the state associations' own handbooks, bulletins and meet packets for 2026 and 2026-27, and an
// older one where that is the newest there was (Alabama's track, Minnesota's and Maryland's cross country).
// Where the number goes by the class it is the largest's (Alaska, Ohio, Washington), and by the meet the one for the state
// championships and not an open or all-class meet after them (Connecticut, New Jersey, New York).

/** @type {Record<string, [number, number]>} */
export const STATE_MEDALS = {
  AK: [15, 4], AL: [15, 3], AZ: [21, 0], CO: [10, 9], CT: [12, 6], DC: [15, 8], FL: [15, 8],
  HI: [20, 8], IA: [15, 0], IL: [25, 9], KS: [0, 8], LA: [10, 3], MA: [15, 8], MD: [25, 6],
  MI: [30, 8], MN: [10, 9], MO: [30, 8], MS: [14, 3], NC: [3, 3], ND: [0, 8], NE: [15, 8],
  NH: [25, 6], NJ: [10, 6], NM: [0, 6], NV: [7, 4], NY: [20, 6], OH: [20, 8], OK: [15, 6],
  OR: [10, 8], PA: [25, 8], SC: [3, 3], SD: [25, 0], TN: [15, 8], TX: [10, 0], VT: [10, 0],
  WA: [16, 0], WI: [10, 6], WY: [10, 8],
};
