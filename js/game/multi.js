// Multiplayer: the uniforms players race in. Players in the same uniform run for the same team.
// (The races themselves are built in js/ui/quickMulti.js; the network is js/net.)

/** @typedef {{k:string, label:string, colors:[string, string], kitStyle:import('./career.js').KitStyle}} Kit */
/** @type {Kit[]} */
export const KITS = [
  { k: 'red', label: 'Red', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' },
  { k: 'blue', label: 'Blue', colors: ['#1f55c8', '#ffffff'], kitStyle: 'plain' },
  { k: 'green', label: 'Green', colors: ['#1d7a3a', '#f2d13a'], kitStyle: 'band' },
  { k: 'gold', label: 'Gold', colors: ['#f2b705', '#151515'], kitStyle: 'plain' },
  { k: 'purple', label: 'Purple', colors: ['#6a2c91', '#ffffff'], kitStyle: 'sash' },
  { k: 'black', label: 'Black', colors: ['#161616', '#e2231a'], kitStyle: 'plain' },
  { k: 'orange', label: 'Orange', colors: ['#f26a1b', '#151515'], kitStyle: 'band' },
  { k: 'sky', label: 'Sky', colors: ['#56b4e9', '#14315c'], kitStyle: 'plain' },
];
export const KIT_KEYS = KITS.map((k) => k.k);
/** @param {string|null|undefined} k */
export const kitOf = (k) => KITS.find((x) => x.k === k) ?? KITS[0];
// a team for a kit: generic club names, one per color
/** @param {string|null|undefined} k @param {import('./career.js').Tier} [tier] */
export const kitTeam = (k, tier) => {
  const K = kitOf(k);
  const name = `${K.label} ${tier === 'pro' ? 'Athletic' : 'Harriers'}`;
  return { id: 'k-' + K.k, name, short: K.label.slice(0, 3).toUpperCase(), colors: K.colors, kitStyle: K.kitStyle };
};
// the color of a player's name tag and ring: their kit's main color
/** @param {string|null|undefined} k */
export const tagColor = (k) => kitOf(k).colors[0];
