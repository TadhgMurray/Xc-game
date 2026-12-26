// A number for every player, their own for good: at sign-up, or when their first record is listed. It is counted up,
// never picked and never given twice, also not after their marks are taken down.
//   numbers.json   { next, by: { <player as the boards know them>: number } }
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FIRST = 1000;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
/** how the boards know an account, and a game that isn't signed in (by the key it holds), or null */
export const accountId = (uid) => 'a' + sha('mark ' + uid);
export const deviceId = (key) => (typeof key === 'string' && /^[0-9a-f]{32,64}$/.test(key) ? 'd' + sha('mark ' + key) : null);

/** @param {string} dir @param {{ uid: string, created: number }[]} accounts those there already: numbered in the order they signed up */
export function playerNumbers(dir, accounts) {
  const file = path.join(dir, 'numbers.json');
  // (one that can't be read stops here: counting from the start again would give numbers twice)
  const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { next: FIRST, by: {} };
  const by = new Map(Object.entries(all.by));
  let next = Math.max(all.next, FIRST, ...[...by.values()].map((n) => n + 1));
  function save() {
    const tmp = `${file}.${process.pid}.tmp`, fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, JSON.stringify({ next, by: Object.fromEntries(by) })); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  }
  const late = accounts.map((a) => ({ id: accountId(a.uid), at: a.created })).filter((a) => !by.has(a.id)).sort((a, b) => a.at - b.at);
  for (const a of late) by.set(a.id, next++);
  if (late.length) save();
  return {
    /** @param {string} id */
    of: (id) => by.get(id) ?? 0,
    /** the number of this player, a new one if they have none @param {string} id */
    give(id) {
      if (!by.has(id)) { by.set(id, next++); save(); }
      return by.get(id);
    },
    /** signing up: the number they had by name only goes with them @param {string | null} from @param {string} to */
    move(from, to) {
      const n = from ? by.get(from) : 0;
      if (!n || by.has(to)) return;
      by.delete(from); by.set(to, n); save();
    },
  };
}

const ROOM = /^[A-Za-z0-9]{4,40}$/, PID = /^[a-z0-9_-]{2,40}$/i;
/** Who is who in an online lobby: each game says once that this player of this room is them, and the others ask. Nobody can say
 * they are someone else: the number is the one of whoever asked. In memory only, for a day.
 * @param {ReturnType<typeof playerNumbers>} numbers @param {() => number} now */
export function whosHere(numbers, now) {
  /** @type {Map<string, { id: string, at: number }>} */ const seats = new Map();
  return {
    /** @param {unknown} room @param {unknown} pid @param {string | null} id @returns {number} their number, 0 if they have none or the seat is another's */
    sit(room, pid, id) {
      const no = id ? numbers.of(id) : 0;
      if (!no || !id || !ROOM.test(String(room)) || !PID.test(String(pid))) return 0;
      const k = `${room} ${pid}`, was = seats.get(k);
      if (was && was.id !== id) return 0;
      seats.set(k, { id, at: now() });
      if (seats.size > 5000) for (const [q, s] of seats) { if (seats.size <= 4000 && now() - s.at < 864e5) break; seats.delete(q); }
      return no;
    },
    /** @param {string} room @param {string[]} pids @returns {Record<string, number>} */
    who: (room, pids) => Object.fromEntries(pids.flatMap((p) => { const s = seats.get(`${room} ${p}`), no = s ? numbers.of(s.id) : 0; return no ? [[p, no]] : []; })),
  };
}
