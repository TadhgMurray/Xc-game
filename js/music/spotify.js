// Spotify, properly: sign in with Spotify (the authorization code flow with PKCE, so there's no secret in the page),
// then the game is a Spotify device of its own (the Web Playback SDK), playing your playlists, with play, pause, skip
// and volume from the Music page, a race's settings and its HUD.
//
// Needs (Spotify's rules, not ours):
// - a Spotify app's client ID (developer.spotify.com/dashboard), with this page's address as a redirect URI: set
//   SPOTIFY_CLIENT_ID below, or paste one on the Music page (kept in this browser);
// - Spotify Premium, for playing in the browser;
// - while the Spotify app is in development mode, each listener added to its users list in the dashboard.
// The page must be served over https (or from localhost) to sign in.

import { store } from '../util.js';

export const SPOTIFY_CLIENT_ID = '';
const SCOPES = 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative';
const AUTH = 'https://accounts.spotify.com/authorize', TOKEN = 'https://accounts.spotify.com/api/token', API = 'https://api.spotify.com/v1';
const KEY = 'harrier.spotify';

/** @typedef {{ access: string, refresh: string, exp: number }} Tokens */
/** @typedef {{ id: string, name: string, uri: string, tracks: number, image: string }} Playlist */
/** @typedef {{ title: string, artist: string, paused: boolean, image: string }} Now */

/** where Spotify sends the browser back: this page, without its query */
export const redirectUri = () => `${location.origin}${location.pathname}`;
export const clientId = () => /** @type {string} */ (store.get('harrier.spotifyId', '')) || SPOTIFY_CLIENT_ID;
/** @param {string} id */
export const setClientId = (id) => store.set('harrier.spotifyId', id.trim());

/** @returns {Tokens | null} */
const tokens = () => store.get(KEY, null);
/** @param {Tokens | null} t */
const keep = (t) => { if (t) store.set(KEY, t); else store.del(KEY); };
export const connected = () => !!tokens()?.refresh;

const b64url = (/** @type {ArrayBuffer | Uint8Array} */ b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Off to Spotify to sign in; it comes back to this page with ?code= */
export async function signIn() {
  const id = clientId();
  if (!id) throw new Error('no client id');
  const v = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const ch = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem('harrier.spv', JSON.stringify({ v, state }));
  const q = new URLSearchParams({ response_type: 'code', client_id: id, scope: SCOPES, redirect_uri: redirectUri(),
    code_challenge_method: 'S256', code_challenge: ch, state });
  location.assign(`${AUTH}?${q}`);
}

/** On load: if Spotify has just sent the browser back here, swap the code for tokens and tidy the address.
 * @returns {Promise<'none' | 'ok' | string>} 'none' when this isn't a return from Spotify; an error message if it failed */
export async function finishSignIn() {
  let p;
  try { p = new URLSearchParams(location.search); } catch { return 'none'; }
  const code = p.get('code'), err = p.get('error'), state = p.get('state');
  if (!code && !err) return 'none';
  const saved = JSON.parse(sessionStorage.getItem('harrier.spv') ?? 'null');
  sessionStorage.removeItem('harrier.spv');
  history.replaceState(null, '', redirectUri() + location.hash);
  if (!saved || saved.state !== state) return code ? 'That sign-in came back without the request it answers. Try again.' : 'none';
  if (err) return err === 'access_denied' ? 'Spotify sign-in was cancelled.' : `Spotify said: ${err}`;
  const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: /** @type {string} */ (code), redirect_uri: redirectUri(), client_id: clientId(), code_verifier: saved.v }) });
  if (!r.ok) return `Spotify didn't accept the sign-in (${r.status}). Check the client ID and that ${redirectUri()} is a redirect URI of the app.`;
  const j = await r.json();
  keep({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
  return 'ok';
}

/** a token good for a while yet, refreshed if need be @returns {Promise<string>} */
async function access() {
  const t = tokens();
  if (!t) throw new Error('not signed in');
  if (Date.now() < t.exp) return t.access;
  const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: clientId() }) });
  if (!r.ok) { keep(null); throw new Error('signed out'); }
  const j = await r.json();
  keep({ access: j.access_token, refresh: j.refresh_token ?? t.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token;
}
/** @param {string} path @param {RequestInit} [o] */
async function api(path, o = {}) {
  const r = await fetch(API + path, { ...o, headers: { Authorization: `Bearer ${await access()}`, 'Content-Type': 'application/json', ...(o.headers ?? {}) } });
  if (r.status === 204) return null;
  if (!r.ok) throw new Error(`Spotify ${r.status}`);
  return r.headers.get('content-type')?.includes('json') ? r.json() : null;
}

export function signOut() { keep(null); player?.disconnect(); player = null; device = ''; }

/** @returns {Promise<string>} the signed-in name */
export async function me() { const j = await api('/me'); return j?.display_name || j?.id || 'Spotify'; }
/** @returns {Promise<Playlist[]>} */
export async function playlists() {
  /** @type {Playlist[]} */
  const out = [];
  let url = '/me/playlists?limit=50';
  for (let k = 0; k < 4 && url; k++) {
    const j = await api(url);
    for (const p of j?.items ?? []) if (p) out.push({ id: p.id, name: p.name, uri: p.uri, tracks: p.tracks?.total ?? 0, image: p.images?.at(-1)?.url ?? '' });
    url = j?.next ? j.next.replace(API, '') : '';
  }
  return out;
}

// --- the player in the page ----------------------------------------------------------------------
/** @type {any} */
let player = null;
let device = '';
/** @type {Promise<void> | null} */
let sdkP = null;
/** @type {Now | null} */
export let now = null;
/** @type {(e: string) => void} */
let onError = () => {};
/** @type {() => void} */
let onChange = () => {};

function sdk() {
  return (sdkP ??= new Promise((res, rej) => {
    const g = /** @type {any} */ (globalThis);
    if (g.Spotify) { res(); return; }
    g.onSpotifyWebPlaybackSDKReady = () => res();
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js'; s.async = true;
    s.onerror = () => { sdkP = null; rej(new Error('Spotify\'s player could not load here')); };
    document.head.append(s);
  }));
}

/** Make the game a Spotify device. @param {{ volume: number, error: (e: string) => void, change: () => void }} o */
export async function start({ volume, error, change }) {
  onError = error; onChange = change;
  if (player) return true;
  await sdk();
  const S = /** @type {any} */ (globalThis).Spotify;
  player = new S.Player({ name: 'Harrier', volume, getOAuthToken: (/** @type {(t: string) => void} */ cb) => { access().then(cb).catch(() => onError('Signed out of Spotify.')); } });
  player.addListener('ready', (/** @type {{ device_id: string }} */ e) => { device = e.device_id; onChange(); });
  player.addListener('not_ready', () => { device = ''; onChange(); });
  player.addListener('account_error', () => onError('Spotify needs a Premium account to play in the browser.'));
  player.addListener('authentication_error', () => { keep(null); onError('Spotify signed you out. Connect again.'); });
  player.addListener('initialization_error', () => onError('This browser can\'t run Spotify\'s player (it needs protected-media playback).'));
  player.addListener('playback_error', () => onError('Spotify couldn\'t play that.'));
  player.addListener('player_state_changed', (/** @type {any} */ st) => {
    const t = st?.track_window?.current_track;
    now = t ? { title: t.name, artist: t.artists.map((/** @type {{ name: string }} */ a) => a.name).join(', '), paused: st.paused, image: t.album?.images?.at(-1)?.url ?? '' } : null;
    onChange();
  });
  return player.connect();
}
export const ready = () => !!device;
/** play a playlist here, shuffled if asked @param {string} uri @param {boolean} shuffle */
export async function playList(uri, shuffle) {
  if (!device) throw new Error('not ready');
  await api(`/me/player/play?device_id=${device}`, { method: 'PUT', body: JSON.stringify({ context_uri: uri }) });
  await api(`/me/player/shuffle?state=${shuffle}&device_id=${device}`, { method: 'PUT' }).catch(() => {});
}
export const toggle = () => player?.togglePlay();
export const pause = () => player?.pause();
export const resume = () => player?.resume();
export const next = () => player?.nextTrack();
export const prev = () => player?.previousTrack();
/** @param {number} v */
export const volume = (v) => player?.setVolume(Math.max(0, Math.min(1, v)));
