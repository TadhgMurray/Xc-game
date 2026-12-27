// Harrier accounts: a small store for the relay (server/relay.mjs) when the game is put up as an
// ordinary website. Sign up and sign in with a username and password, keep a profile's stats,
// and run leagues. No dependencies: node:crypto for passwords and tokens, JSON files for data.
//
// Data lives in one directory:
//   users.json            usernames, password hashes (scrypt, a salt per user)
//   tokens.json           sign-in tokens, stored hashed
//   profiles/<uid>.json   each person's profile and stats, as the game sends it
//   leagues/<code>.json   a league: members, each member's athlete entry and results
//   teams/<code>.json     a team career: owner, members and each member's row
//   numbers.json          every player's own number (server/numbers.mjs)
//   marks/                all players' records (server/marks.mjs, with its own calls: /api/marks)
//   share/                results someone shared, for 90 days (server/share.mjs: /api/share, and the pages at /api/r/)
// Every write goes to a temporary file first and is then renamed over the old one.
//
// HTTP API (JSON in and out; send the token as "Authorization: Bearer <token>"):
//   GET  /api/hello                        { accounts: true, google?: <client id> }
//   POST /api/signup   { user, pass, key? } { token, uid, user, no }   (key: the one their records are under, whose number they keep)
//   POST /api/signin   { user, pass }      { token, uid, user, no }
//   POST /api/signout                      { ok }
//   (with Google's client id set, server/google.mjs:)
//   POST /api/google/nonce                 { nonce }        for Google's button
//   POST /api/google   { credential }      signed in: links it, { linked }; else { token, uid, user, no }, or { ticket } if it is new here
//   POST /api/google/signup { ticket, user, key? }          a new account with it
//   POST /api/google/unlink { pass }       { ok }           only by their password: nobody is locked out, or moved to another's Google
//   GET  /api/google                       { linked, pass } (pass: they have a password)
//   POST /api/password { pass }            { ok }           a new password, just after signing in with Google or linking it
//   GET  /api/me                           { uid, user, no }
//   GET  /api/profile                      { profile }      (null before the first save)
//   PUT  /api/profile  { profile }         { ok }
//   GET  /api/names?ids=u1,u2              { names: { u1: 'user', ... }, nos: { u1: 1000, ... } }
//   POST /api/here     { room, pid, key? } { no }           this player of this online room is me
//   GET  /api/here?room=<room>&pids=p1,p2  { nos: { p1: 1000 } }   the numbers of those who have said so
//   POST /api/leagues  { name }            { code }
//   POST /api/leagues/<code>/join          { ok }
//   GET  /api/leagues/<code>               { code, name, owner, members, entries, results }
//   PUT  /api/leagues/<code>/entry   { entry }    your athlete in the league
//   PUT  /api/leagues/<code>/results { results }  your results in the league
//   POST /api/teams                        { code }        a new team career, yours
//   POST /api/teams/<code>/join            { ok }
//   POST /api/teams/<code>/leave           { ok }
//   GET  /api/teams/<code>                 { code, owner, members, rows }
//   PUT  /api/teams/<code>/row   { row }   your row on the team (js/game/teamCareer.js)
// Shared data holds account ids only; usernames come from /api/names.

import fs from 'node:fs';
import path from 'node:path';
import { googleSign } from './google.mjs';
import { marksApi } from './marks.mjs';
import { shareApi } from './share.mjs';
import { accountId, deviceId, playerNumbers, whosHere } from './numbers.mjs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const USER_RE = /^[a-z0-9_-]{3,20}$/;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TOKEN_DAYS = 90;
const MAX_BODY = 300 * 1024, MAX_PROFILE = 256 * 1024, MAX_ENTRY = 16 * 1024, MAX_RESULTS = 64 * 1024;
const MAX_LEAGUES_PER_USER = 20, MAX_MEMBERS = 24;
const MAX_TEAMS_PER_USER = 8, MAX_TEAM = 12, MAX_ROW = 200 * 1024;

const scrypt = (pass, salt) => new Promise((res, rej) => crypto.scrypt(pass, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const okPass = (s) => typeof s === 'string' && s.length >= 8 && s.length <= 200;
const okUid = (s) => typeof s === 'string' && /^u[a-z0-9]{6,32}$/.test(s);
const okCode = (s) => typeof s === 'string' && /^[A-Z0-9]{6}$/.test(s);

export function accountApi({ dir, origins = null, now = () => Date.now(), authPerMin = 10, trustProxy = false, google = null, log = () => {} }) {
  fs.mkdirSync(path.join(dir, 'profiles'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'leagues'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'teams'), { recursive: true });
  const file = (...p) => path.join(dir, ...p);
  const docCache = new Map();
  const respCache = new Map();
  const read = (f, d) => {
    if (docCache.has(f)) return docCache.get(f);
    try {
      const val = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (docCache.size > 512) docCache.delete(docCache.keys().next().value);
      docCache.set(f, val);
      return val;
    } catch { return d; }
  };
  const write = (f, obj) => {
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj));
    fs.renameSync(tmp, f);
    if (docCache.size > 512) docCache.delete(docCache.keys().next().value);
    docCache.set(f, obj);
    respCache.clear();
  };
  const users = read(file('users.json'), { byName: {}, users: {} });
  const tokens = read(file('tokens.json'), {});
  const numbers = playerNumbers(dir, Object.entries(users.users).map(([uid, u]) => ({ uid, created: u.created ?? 0 })));
  const here = whosHere(numbers, now);
  const noOf = (uid) => numbers.of(accountId(uid));
  const G = google?.clientId ? googleSign({ ...google, now }) : null;
  /** whose account a Google one is linked to @type {Map<string, string>} */
  const byGoogle = new Map(Object.entries(users.users).filter(([, u]) => u.google).map(([uid, u]) => [u.google, uid]));
  const saveUsers = () => write(file('users.json'), users);
  let soon = null;
  const saveTokens = () => { clearTimeout(soon); soon = null; write(file('tokens.json'), tokens); };
  // Many signing in at once: one write for them all, not the whole file for each. (The server gone in between: they sign in
  // again. Signing out, and a new password, are written at once: saveTokens.)
  const saveTokensSoon = () => { soon ??= setTimeout(() => { forget(); saveTokens(); }, 250); };
  /** tokens that have run out */
  function forget() { for (const [k, t] of Object.entries(tokens)) if (!(t.exp > now())) delete tokens[k]; }
  forget();

  // --- rate limits on signing up and in: per address and per username ------------------------
  const hits = new Map();
  function limited(key, max, span = 60000) {
    const t = now(), h = (hits.get(key) || []).filter((x) => t - x < span);
    if (h.length >= max) { hits.set(key, h); return true; }
    h.push(t); hits.set(key, h);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((x) => t - x < 36e5)) hits.delete(k);
    return false;
  }

  /** @param {string} uid @param {boolean} [g] signed in with Google just now: a new password may be set for a while */
  function newToken(uid, g = false) {
    const t = now();
    const token = crypto.randomBytes(32).toString('base64url');
    tokens[sha(token)] = { uid, exp: t + TOKEN_DAYS * 864e5, ...(g ? { g: t } : {}) };
    saveTokensSoon();
    return token;
  }
  function who(req) {
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || '');
    if (!m) return null;
    const key = sha(m[1]), t = tokens[key];
    if (!t || !(t.exp > now()) || !users.users[t.uid]) { if (t && !(t.exp > now())) delete tokens[key]; return null; }
    return { uid: t.uid, user: users.users[t.uid].user, key };
  }

  const leagueFile = (code) => file('leagues', code + '.json');
  const getLeague = (code) => (okCode(code) ? read(leagueFile(code), null) : null);
  const teamFile = (code) => file('teams', code + '.json');

  // --- handlers --------------------------------------------------------------------------------
  async function signup(body, ip) {
    const user = String(body.user || '').trim().toLowerCase(), pass = body.pass;
    if (!USER_RE.test(user)) return [400, { error: 'Usernames are 3 to 20 letters, numbers, - or _.' }];
    if (!okPass(pass)) return [400, { error: 'Passwords are at least 8 characters.' }];
    if (limited('su:' + ip, authPerMin)) return [429, { error: 'Too many tries. Wait a minute.' }];
    if (users.byName[user]) return [409, { error: 'That username is taken.' }];
    const lock = await locked(pass);
    if (users.byName[user]) return [409, { error: 'That username is taken.' }];
    return newAccount(user, lock, body.key);
  }
  async function locked(pass) {
    const salt = crypto.randomBytes(16);
    return { salt: salt.toString('hex'), hash: (await scrypt(pass, salt)).toString('hex') };
  }
  /** @param {string} user @param {{ salt: string, hash: string } | { google: string }} by how they sign in @param {unknown} key */
  function newAccount(user, by, key) {
    const uid = 'u' + crypto.randomBytes(9).toString('hex');
    users.users[uid] = { user, ...by, created: now() };
    if ('google' in by) byGoogle.set(by.google, uid);
    users.byName[user] = uid;
    saveUsers();
    numbers.move(deviceId(key), accountId(uid));
    const no = numbers.give(accountId(uid));
    log('signup', user);
    return [201, { token: newToken(uid, 'google' in by), uid, user, no }];
  }
  /** is this their password (the same work whether or not there is anyone) @param {{ salt: string, hash: string } | null} u @param {string} pass */
  async function opens(u, pass) {
    const want = u ? Buffer.from(u.hash, 'hex') : crypto.randomBytes(64);
    const got = await scrypt(pass.slice(0, 200), u ? Buffer.from(u.salt, 'hex') : crypto.randomBytes(16));
    return !!u && crypto.timingSafeEqual(got, want);
  }
  async function signin(body, ip) {
    const user = String(body.user || '').trim().toLowerCase(), pass = String(body.pass ?? '');
    if (limited('in:' + ip, authPerMin) || limited('iu:' + user, authPerMin)) return [429, { error: 'Too many tries. Wait a minute.' }];
    const uid = users.byName[user], x = uid && users.users[uid], u = x?.hash ? x : null; // (one made with Google may have no password)
    if (!await opens(u, pass)) return [401, { error: 'Wrong username or password.' }];
    return [200, { token: newToken(uid), uid, user: u.user, no: noOf(uid) }];
  }

  // --- Google ------------------------------------------------------------------------------------
  const FRESH_MS = 9e5; // how long after signing in with Google a new password may be set
  async function googleRoute(p, M, body, ip, me) {
    if (p === '/api/google/nonce' && M === 'POST') return limited('gn:' + ip, 30) ? [429, { error: 'Too many tries. Wait a minute.' }] : [200, { nonce: G.nonce() }];
    if (p === '/api/google' && M === 'GET') return me ? [200, { linked: !!users.users[me.uid].google, pass: !!users.users[me.uid].hash }] : [401, { error: 'Sign in first.' }];
    if (M !== 'POST') return null;
    if (limited('gg:' + ip, authPerMin)) return [429, { error: 'Too many tries. Wait a minute.' }];
    if (p === '/api/google/signup') {
      const sub = G.ticketFor(body.ticket), user = String(body.user || '').trim().toLowerCase();
      if (!sub || byGoogle.has(sub)) return [401, { error: 'Sign in with Google again.' }];
      if (!USER_RE.test(user)) return [400, { error: 'Usernames are 3 to 20 letters, numbers, - or _.' }];
      if (users.byName[user]) return [409, { error: 'That username is taken.' }];
      G.dropTicket(body.ticket);
      return newAccount(user, { google: sub }, body.key);
    }
    if (p === '/api/google/unlink') {
      if (!me) return [401, { error: 'Sign in first.' }];
      const u = users.users[me.uid];
      if (limited('iu:' + u.user, authPerMin)) return [429, { error: 'Too many tries. Wait a minute.' }];
      if (!u.hash || !await opens(u, String(body.pass ?? ''))) return [403, { error: 'Wrong password.' }];
      byGoogle.delete(u.google); delete u.google; saveUsers();
      for (const t of Object.values(tokens)) if (t.uid === me.uid) delete t.g;
      saveTokens();
      return [200, { ok: true }];
    }
    if (p !== '/api/google') return null;
    let sub;
    try { sub = await G.check(body.credential); } catch (e) { log('google', e.message); return [503, { error: 'Google can\'t be reached. Try again in a minute.' }]; }
    if (!sub) return [401, { error: 'Google sign-in didn\'t work. Try again.' }];
    const uid = byGoogle.get(sub);
    if (!me) return uid ? [200, { token: newToken(uid, true), uid, user: users.users[uid].user, no: noOf(uid) }] : [200, { ticket: G.ticket(sub) }];
    const mine = users.users[me.uid];
    if (uid && uid !== me.uid) return [409, { error: 'That Google account is linked to another player.' }];
    if (mine.google && mine.google !== sub) return [409, { error: 'You\'re linked to another Google account.' }];
    if (!uid) { mine.google = sub; byGoogle.set(sub, me.uid); saveUsers(); }
    tokens[me.key].g = now(); saveTokens();
    return [200, { linked: true }];
  }
  async function newPassword(body, ip, me) {
    if (!okPass(body.pass)) return [400, { error: 'Passwords are at least 8 characters.' }];
    if (!(now() - (tokens[me.key].g ?? -Infinity) < FRESH_MS)) return [403, { error: 'Sign in with Google again.' }];
    if (limited('np:' + ip, authPerMin)) return [429, { error: 'Too many tries. Wait a minute.' }];
    Object.assign(users.users[me.uid], await locked(body.pass)); saveUsers();
    // whoever else is signed in with the old one is out
    for (const [k, t] of Object.entries(tokens)) if (t.uid === me.uid && k !== me.key) delete tokens[k];
    if (tokens[me.key]) delete tokens[me.key].g;
    saveTokens();
    return [200, { ok: true }];
  }

  const marks = marksApi({ dir, numbers, now, limited, log, changed: () => respCache.clear() }); // all players' records
  const shared = shareApi({ dir, now, limited, log, trustProxy, home: origins?.find((o) => o.startsWith('https:')) }); // results shared by a link
  async function route(req, url, body, ip) {
    const p = url.pathname.replace(/\/+$/, ''), M = req.method;
    if (p === '/api/hello' && M === 'GET') return [200, { accounts: true, ...(G ? { google: G.clientId } : {}) }];
    if (p === '/api/signup' && M === 'POST') return signup(body, ip);
    if (p === '/api/signin' && M === 'POST') return signin(body, ip);
    if (p === '/api/names' && M === 'GET') {
      const ids = String(url.searchParams.get('ids') || '').split(',').filter(okUid).slice(0, 100).filter((id) => users.users[id]);
      return [200, { names: Object.fromEntries(ids.map((id) => [id, users.users[id].user])), nos: Object.fromEntries(ids.map((id) => [id, noOf(id)])) }];
    }
    const me = who(req);
    if (p.startsWith('/api/share')) return shared.route(p, M, body, ip) ?? [404, { error: 'Not found.' }];
    if (p.startsWith('/api/marks')) return marks.route(p, M, url, body, ip, me?.uid ?? null) ?? [404, { error: 'Not found.' }];
    if (p === '/api/here' && M === 'GET') return [200, { nos: here.who(String(url.searchParams.get('room')), String(url.searchParams.get('pids') || '').split(',').slice(0, 64)) }];
    if (p === '/api/here' && M === 'POST') {
      if (limited('he:' + ip, 60)) return [429, { error: 'Try again later.' }];
      respCache.clear();
      return [200, { no: here.sit(body.room, body.pid, me ? accountId(me.uid) : deviceId(body.key)) }];
    }
    if (G && /^\/api\/google(\/|$)/.test(p)) return await googleRoute(p, M, body, ip, me) ?? [404, { error: 'Not found.' }];
    if (!me) return [401, { error: 'Sign in first.' }];
    if (G && p === '/api/password' && M === 'POST') return newPassword(body, ip, me);
    if (p === '/api/signout' && M === 'POST') { delete tokens[me.key]; saveTokens(); return [200, { ok: true }]; }
    if (p === '/api/me' && M === 'GET') return [200, { uid: me.uid, user: me.user, no: noOf(me.uid) }];
    if (p === '/api/profile' && M === 'GET') return [200, { profile: read(file('profiles', me.uid + '.json'), null) }];
    if (p === '/api/profile' && M === 'PUT') {
      const prof = body.profile;
      if (!prof || typeof prof !== 'object' || Array.isArray(prof)) return [400, { error: 'No profile.' }];
      if (JSON.stringify(prof).length > MAX_PROFILE) return [413, { error: 'Too big.' }];
      write(file('profiles', me.uid + '.json'), prof);
      return [200, { ok: true }];
    }
    if (p === '/api/leagues' && M === 'POST') {
      const mine = users.users[me.uid].leagues ||= [];
      if (mine.length >= MAX_LEAGUES_PER_USER) return [400, { error: 'That is enough leagues for one account.' }];
      let code; do { code = Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join(''); } while (fs.existsSync(leagueFile(code)));
      const name = String(body.name || '').replace(/'/g, '\u2019').replace(/[\u0000-\u001f<>&"`\\]/g, '').trim().slice(0, 40) || 'League';
      write(leagueFile(code), { code, name, owner: me.uid, created: now(), members: [me.uid], entries: {}, results: {} });
      mine.push(code); saveUsers();
      return [201, { code }];
    }
    const lm = /^\/api\/leagues\/([A-Z0-9]{6})(\/join|\/entry|\/results)?$/.exec(p);
    if (lm) {
      const L = getLeague(lm[1]);
      if (!L) return [404, { error: 'No league with that code.' }];
      const member = L.members.includes(me.uid);
      if (lm[2] === '/join' && M === 'POST') {
        if (member) return [200, { ok: true }];
        if (L.members.length >= MAX_MEMBERS) return [400, { error: 'That league is full.' }];
        L.members.push(me.uid); write(leagueFile(L.code), L);
        return [200, { ok: true }];
      }
      if (!member) return [403, { error: 'Join the league first.' }];
      if (!lm[2] && M === 'GET') return [200, L];
      if (lm[2] === '/entry' && M === 'PUT') {
        if (!body.entry || typeof body.entry !== 'object' || JSON.stringify(body.entry).length > MAX_ENTRY) return [400, { error: 'Bad entry.' }];
        L.entries[me.uid] = body.entry; write(leagueFile(L.code), L);
        return [200, { ok: true }];
      }
      if (lm[2] === '/results' && M === 'PUT') {
        if (!Array.isArray(body.results) || JSON.stringify(body.results).length > MAX_RESULTS) return [400, { error: 'Bad results.' }];
        L.results[me.uid] = body.results; write(leagueFile(L.code), L);
        return [200, { ok: true }];
      }
    }
    if (p === '/api/teams' && M === 'POST') {
      const mine = users.users[me.uid].teams ||= [];
      if (mine.length >= MAX_TEAMS_PER_USER) return [400, { error: 'That is enough teams for one account.' }];
      let code; do { code = Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join(''); } while (fs.existsSync(teamFile(code)));
      write(teamFile(code), { code, owner: me.uid, created: now(), members: [me.uid], rows: {} });
      mine.push(code); saveUsers();
      return [201, { code }];
    }
    const tm = /^\/api\/teams\/([A-Z0-9]{6})(\/join|\/leave|\/row)?$/.exec(p);
    if (tm) {
      const T = read(teamFile(tm[1]), null);
      if (!T) return [404, { error: 'No team with that code.' }];
      const member = T.members.includes(me.uid);
      // a look before joining: the code is the key to the team anyway (anyone holding it may join)
      if (!tm[2] && M === 'GET') return [200, { code: T.code, owner: T.owner, members: T.members, rows: T.rows }];
      if (tm[2] === '/join' && M === 'POST') {
        if (member) return [200, { ok: true }];
        // full counts members with a runner: an old visit that only looked (or a join that never made one) holds no place
        if (T.members.filter((u) => { const r = T.rows[u]; return r && !r.left; }).length >= MAX_TEAM) return [400, { error: 'That team is full.' }];
        // every team an account is in counts toward its limit, joined or made
        const mine = users.users[me.uid].teams ||= [];
        if (mine.length >= MAX_TEAMS_PER_USER) return [400, { error: 'That is enough teams for one account.' }];
        T.members.push(me.uid); write(teamFile(T.code), T);
        mine.push(T.code); saveUsers();
        return [200, { ok: true }];
      }
      if (!member) return [403, { error: 'Join the team first.' }];
      if (tm[2] === '/leave' && M === 'POST') {
        T.members = T.members.filter((u) => u !== me.uid); delete T.rows[me.uid];
        if (T.owner === me.uid) T.owner = T.members[0] ?? null;
        const u = users.users[me.uid];
        if (u?.teams) { u.teams = u.teams.filter((c) => c !== T.code); saveUsers(); }
        // the last one out: the team goes (or making and leaving teams would fill the disk)
        if (!T.members.length) {
          const f = teamFile(T.code);
          docCache.delete(f); respCache.clear();
          try { fs.unlinkSync(f); } catch { /* already gone */ }
        } else write(teamFile(T.code), T);
        return [200, { ok: true }];
      }
      if (tm[2] === '/row' && M === 'PUT') {
        if (!body.row || typeof body.row !== 'object' || Array.isArray(body.row) || JSON.stringify(body.row).length > MAX_ROW) return [400, { error: 'Bad row.' }];
        // only the owner's row may hold the team itself
        const row = { ...body.row }; if (me.uid !== T.owner) delete row.team;
        T.rows[me.uid] = row; write(teamFile(T.code), T);
        return [200, { ok: true }];
      }
    }
    return [404, { error: 'Not found.' }];
  }

  // Handles a request under /api. Returns false for anything else.
  // totals for the stats page: how many accounts, signed in now, leagues and teams
  let countsAt = 0, countsVal = null;
  const counts = () => {
    if (countsVal && now() - countsAt < 30e3) return countsVal;
    const n = (d) => { try { return fs.readdirSync(file(d)).filter((f) => f.endsWith('.json')).length; } catch { return 0; } };
    const t = now(), signedIn = new Set(Object.values(tokens).filter((x) => x.exp > t).map((x) => x.uid)).size;
    const day = 864e5, created = Object.values(users.users).map((u) => u.created ?? 0);
    countsVal = { accounts: created.length, newToday: created.filter((c) => t - c < day).length,
      newWeek: created.filter((c) => t - c < 7 * day).length, signedIn, leagues: n('leagues'), teams: n('teams') };
    countsAt = t;
    return countsVal;
  };
  return Object.assign(function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith('/api/')) return false;
    const origin = req.headers.origin;
    const head = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin, Accept-Encoding' };
    if (origin) {
      if (origins && !origins.includes(origin)) { res.writeHead(403, head); res.end('{"error":"Origin not allowed."}'); return true; }
      Object.assign(head, {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'content-type, authorization, if-none-match',
        'access-control-expose-headers': 'etag',
        'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
        'access-control-max-age': '600',
      });
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, head); res.end(); return true; }
    const ip = (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
    let size = 0; const chunks = [];
    req.on('data', (d) => { size += d.length; if (size <= MAX_BODY) chunks.push(d); });
    req.on('end', async () => {
      let out;
      try {
        if (size > MAX_BODY) out = [413, { error: 'Too big.' }];
        else {
          let body = {};
          if (chunks.length) { try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { body = null; } }
          out = !body || typeof body !== 'object' ? [400, { error: 'Bad JSON.' }] : await route(req, url, body, ip);
        }
      } catch (e) { log('api error', e.message); out = [500, { error: 'Something went wrong.' }]; }
      const isGet200 = req.method === 'GET' && out[0] === 200;
      const cacheKey = isGet200 ? `${url.pathname}${url.search}|${req.headers.authorization || ''}` : '';
      let entry = cacheKey ? respCache.get(cacheKey) : null;
      if (!entry) {
        const raw = Buffer.from(JSON.stringify(out[1]));
        const etag = isGet200 ? '"' + crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 16) + '"' : '';
        entry = { raw, etag, br: null, gz: null };
        if (cacheKey) {
          if (respCache.size > 256) respCache.delete(respCache.keys().next().value);
          respCache.set(cacheKey, entry);
        }
      }
      if (isGet200) {
        head.etag = entry.etag;
        if (req.headers['if-none-match'] === entry.etag) { res.writeHead(304, head); res.end(); return; }
      }
      const ae = String(req.headers['accept-encoding'] || '');
      let payload = entry.raw;
      if (entry.raw.length >= 256) {
        if (ae.includes('br')) {
          payload = entry.br ??= zlib.brotliCompressSync(entry.raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } });
          head['content-encoding'] = 'br';
        } else if (ae.includes('gzip')) {
          payload = entry.gz ??= zlib.gzipSync(entry.raw, { level: 6 });
          head['content-encoding'] = 'gzip';
        }
      }
      res.writeHead(out[0], head);
      res.end(payload);
    });
    return true;
  }, { counts, page: shared.page, close: () => { if (soon) saveTokens(); marks.close(); } });
}
