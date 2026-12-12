// The stats page's numbers: GET /api/stats. Everyone online now (this relay's own sockets and each
// fast relay worker's, asked over localhost), races running, accounts, and the machine's load;
// with a day of history (a sample every 30 s) and the most ever online, kept in DATA/stats.json.
// Counts only: no names, ids or room codes.
//
// Visits: POST /api/visit { id } from every open copy of the game, when it loads and each minute while it's in view
// (js/net/visit.js). The id is a random one the device made for itself, nothing about the person: from them, who is on
// the site now, how many devices in the last day and week, and ever. Kept in DATA/visits.json.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const EVERY = 30e3, KEEP = 2880; // a day of samples

/**
 * @param {{ core: { stats(): Record<string, number> }, workerPorts?: number[], dir?: string | null,
 *   counts?: (() => Record<string, number>) | null, log?: (...a: unknown[]) => void, password?: string,
 *   trustProxy?: boolean, origins?: string[] | null }} o
 */
export function statsApi({ core, workerPorts = [], dir = null, counts = null, log = () => {}, password = process.env.STATS_PASSWORD || '',
  trustProxy = false, origins = null }) {
  // the stats page's password, checked here (not a browser pop-up, which phones and home-screen apps don't show):
  // the page sends it in x-stats-key. No password set (running locally): open.
  const hash = (/** @type {string} */ k) => crypto.createHash('sha256').update(k).digest();
  const want = password ? hash(password) : null;
  // each address's requests in the last minute (wrong passwords, new visitor ids), so one address can't lock the
  // owner out or fill the counts; the map pruned so it can't grow without end
  /** @type {Map<string, number[]>} */ const hits = new Map();
  /** @param {string} key @param {number} max */
  const over = (key, max) => {
    const t = Date.now(), h = (hits.get(key) || []).filter((x) => t - x < 60e3);
    if (h.length >= max) { hits.set(key, h); return true; }
    h.push(t); hits.set(key, h);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => t - x < 60e3)) hits.delete(k);
    return false;
  };
  /** @param {import('node:http').IncomingMessage} req */
  const ipOf = (req) => (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
  /** @param {import('node:http').IncomingMessage} req */
  const allowed = (req) => {
    if (!want) return true;
    const k = req.headers['x-stats-key'];
    if (typeof k !== 'string' || !k) return false;
    const ip = ipOf(req), wrongs = hits.get('pw ' + ip)?.filter((x) => Date.now() - x < 60e3).length ?? 0;
    if (wrongs >= 30) return false; // (at most 30 wrong tries a minute from one address, so it can't be guessed quickly)
    const ok = crypto.timingSafeEqual(hash(k), want);
    if (!ok) over('pw ' + ip, 30);
    return ok;
  };
  /** @param {import('node:http').ServerResponse} res */
  const deny = (res) => { res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end('{}'); };
  /** written whole or not at all (a crash part way through a plain write would leave half a file, read as none) @param {string} f @param {string} text */
  const writeAtomic = (f, text) => { const tmp = `${f}.${process.pid}.tmp`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, f); };
  const file = dir ? path.join(dir, 'stats.json') : null;
  /** @type {{ peak: number, peakAt: number, hist: [number, number, number][] }} */
  let keep = { peak: 0, peakAt: 0, hist: [] };
  try { if (file) keep = { ...keep, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* first run */ }
  const started = Date.now();

  // ---- visits: each device's random id, when first and last seen (seconds)
  const vfile = dir ? path.join(dir, 'visits.json') : null;
  /** @type {Map<string, [number, number]>} */ const seen = new Map();
  let gone = 0; // devices not seen for a month, let go of (still counted in "ever")
  try {
    if (vfile) { const v = JSON.parse(fs.readFileSync(vfile, 'utf8')); for (const [id, f, l] of v.ids ?? []) seen.set(id, [f, l]); gone = +v.gone || 0; }
  } catch { /* first run */ }
  let newThisMin = 0, minAt = 0, vDirty = false;
  const prune = () => {
    const t = Date.now() / 1000;
    for (const [id, [, l]] of seen) if (t - l > 30 * 86400) { seen.delete(id); gone++; vDirty = true; }
  };
  const ID = /^[a-z0-9]{12,32}$/;
  /** @param {string} id @param {string} ip */
  const visit = (id, ip) => {
    const t = Math.round(Date.now() / 1000), e = seen.get(id);
    if (e) { if (t - e[1] >= 15) { e[1] = t; vDirty = true; } return; }
    // (new devices: at most 600 a minute, so a flood of made-up ids can't fill the file)
    if (t - minAt >= 60) { minAt = t; newThisMin = 0; }
    // (and at most 20 a minute from one address)
    if (newThisMin >= 600 || seen.size >= 2e6 || over('id ' + ip, 20)) return;
    newThisMin++;
    seen.set(id, [t, t]); vDirty = true;
  };
  const visitCounts = () => {
    const t = Date.now() / 1000;
    let now = 0, day = 0, week = 0, newDay = 0;
    for (const [f, l] of seen.values()) {
      if (t - l <= 90) now++;
      if (t - l <= 86400) day++;
      if (t - l <= 7 * 86400) week++;
      if (t - f <= 86400) newDay++;
    }
    return { now, day, week, newDay, ever: seen.size + gone };
  };
  const saveVisits = () => {
    if (!vfile || !vDirty) return;
    vDirty = false;
    try { writeAtomic(vfile, JSON.stringify({ ids: [...seen].map(([id, [f, l]]) => [id, f, l]), gone })); }
    catch (e) { log('visits save', /** @type {Error} */ (e).message); }
  };
  let lastCpu = os.cpus().map((c) => c.times), cpuPct = 0;

  /** each worker's counts, or null if it doesn't answer in time @param {number} port */
  const ask = async (port) => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/stats`, { signal: AbortSignal.timeout(800) });
      return r.ok ? /** @type {Record<string, number>} */ (await r.json()) : null;
    } catch { return null; }
  };
  const gather = async () => {
    const ws = await Promise.all(workerPorts.map(ask));
    const all = [core.stats(), ...ws.filter((w) => w != null)];
    /** @param {string} k */
    const sum = (k) => all.reduce((a, w) => a + (w[k] ?? 0), 0);
    return {
      online: sum('conns'), racing: sum('racing'), browsing: sum('browsing'), races: sum('races'),
      rooms: sum('rooms'), biggest: Math.max(0, ...all.map((w) => w.biggest ?? 0)), msgs: sum('msgs'), bytes: sum('bytes'),
      workers: workerPorts.map((p, i) => (ws[i] ? { up: true, online: ws[i].conns, rss: ws[i].rss } : { up: false })),
    };
  };
  const cpu = () => {
    const now = os.cpus().map((c) => c.times);
    let busy = 0, total = 0;
    now.forEach((t, i) => {
      const a = lastCpu[i] ?? t, d = (k) => t[k] - a[k];
      const tot = d('user') + d('nice') + d('sys') + d('idle') + d('irq');
      busy += tot - d('idle'); total += tot;
    });
    lastCpu = now;
    if (total > 0) cpuPct = (busy / total) * 100;
  };

  let last = /** @type {Awaited<ReturnType<typeof gather>> | null} */ (null), msgs0 = 0, bytes0 = 0, at0 = Date.now();
  let rate = { msgs: 0, bytes: 0 };
  const sample = async () => {
    cpu();
    const g = await gather(), t = Date.now(), dt = (t - at0) / 1000;
    if (last && dt > 0) rate = { msgs: Math.max(0, (g.msgs - msgs0) / dt), bytes: Math.max(0, (g.bytes - bytes0) / dt) };
    msgs0 = g.msgs; bytes0 = g.bytes; at0 = t; last = g;
    keep.hist.push([Math.round(t / 1000), g.online, g.racing, visitCounts().now]);
    prune(); saveVisits();
    if (keep.hist.length > KEEP) keep.hist.splice(0, keep.hist.length - KEEP);
    if (g.online > keep.peak) { keep.peak = g.online; keep.peakAt = t; }
    if (file) try { writeAtomic(file, JSON.stringify(keep)); } catch (e) { log('stats save', /** @type {Error} */ (e).message); }
  };
  sample();
  const timer = setInterval(sample, EVERY);
  timer.unref?.();

  let cache = { at: 0, body: '' };
  const body = async () => {
    if (Date.now() - cache.at < 2000) return cache.body;
    const g = await gather(), t = Date.now(), dayAgo = t / 1000 - 86400;
    const today = keep.hist.filter((h) => h[0] >= dayAgo);
    const out = {
      at: t, ...g, msgsPerSec: Math.round(rate.msgs), kbPerSec: Math.round(rate.bytes / 1024),
      peak: Math.max(keep.peak, g.online), peakAt: g.online > keep.peak ? t : keep.peakAt,
      peakDay: Math.max(g.online, ...today.map((h) => h[1])),
      accounts: counts?.() ?? null,
      visits: visitCounts(),
      server: {
        cpu: Math.round(cpuPct), cores: os.cpus().length, load: os.loadavg().map((x) => Math.round(x * 100) / 100),
        memUsed: os.totalmem() - os.freemem(), memTotal: os.totalmem(), up: Math.round(os.uptime()),
        relayUp: Math.round((t - started) / 1000),
      },
      hist: today,
    };
    cache = { at: t, body: JSON.stringify(out) };
    return cache.body;
  };

  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  const handle = (req, res) => {
    const url = (req.url ?? '').split('?')[0];
    // the owner's own device taken out of the counts, and not counted again
    if (url === '/api/stats/forget' && req.method === 'POST') {
      if (!allowed(req)) { deny(res); return true; }
      let b = '';
      req.on('data', (d) => { b += d; if (b.length > 200) req.destroy(); });
      req.on('end', () => {
        try { const id = JSON.parse(b)?.id; if (typeof id === 'string' && seen.delete(id)) vDirty = true; } catch { /* not ours */ }
        cache.at = 0; res.writeHead(204, { 'cache-control': 'no-store' }); res.end();
      });
      return true;
    }
    if (url === '/api/visit' && req.method === 'POST') {
      // (only from the game's own pages, where the relay has been told which those are)
      const o = req.headers.origin;
      if (origins && o && !origins.includes(String(o))) { res.writeHead(403); res.end(); return true; }
      const ip = ipOf(req);
      let b = '';
      req.on('data', (d) => { b += d; if (b.length > 200) req.destroy(); });
      req.on('end', () => {
        try { const id = JSON.parse(b)?.id; if (typeof id === 'string' && ID.test(id)) visit(id, ip); } catch { /* not ours */ }
        res.writeHead(204, { 'cache-control': 'no-store' }); res.end();
      });
      return true;
    }
    if (url !== '/api/stats' || req.method !== 'GET') return false;
    if (!allowed(req)) { deny(res); return true; }
    body().then((b) => {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(b);
    }, () => { res.writeHead(500); res.end('{}'); });
    return true;
  };
  return Object.assign(handle, { stop: () => { clearInterval(timer); saveVisits(); } });
}
