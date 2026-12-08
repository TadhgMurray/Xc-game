// The stats page's numbers: GET /api/stats. Everyone online now (this relay's own sockets and each
// fast relay worker's, asked over localhost), races running, accounts, and the machine's load;
// with a day of history (a sample every 30 s) and the most ever online, kept in DATA/stats.json.
// Counts only: no names, ids or room codes.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EVERY = 30e3, KEEP = 2880; // a day of samples

/**
 * @param {{ core: { stats(): Record<string, number> }, workerPorts?: number[], dir?: string | null,
 *   counts?: (() => Record<string, number>) | null, log?: (...a: unknown[]) => void }} o
 */
export function statsApi({ core, workerPorts = [], dir = null, counts = null, log = () => {} }) {
  const file = dir ? path.join(dir, 'stats.json') : null;
  /** @type {{ peak: number, peakAt: number, hist: [number, number, number][] }} */
  let keep = { peak: 0, peakAt: 0, hist: [] };
  try { if (file) keep = { ...keep, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* first run */ }
  const started = Date.now();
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
    keep.hist.push([Math.round(t / 1000), g.online, g.racing]);
    if (keep.hist.length > KEEP) keep.hist.splice(0, keep.hist.length - KEEP);
    if (g.online > keep.peak) { keep.peak = g.online; keep.peakAt = t; }
    if (file) try { fs.writeFileSync(file, JSON.stringify(keep)); } catch (e) { log('stats save', /** @type {Error} */ (e).message); }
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
    if ((req.url ?? '').split('?')[0] !== '/api/stats' || req.method !== 'GET') return false;
    body().then((b) => {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(b);
    }, () => { res.writeHead(500); res.end('{}'); });
    return true;
  };
  return Object.assign(handle, { stop: () => clearInterval(timer) });
}
