// Race-day weather: a forecast before the gun, and weather that can change while the race
// is on. Rain soaks the soft ground (and the field churns it up faster), wind can freshen
// or swing round, the temperature drops when the rain comes, and at the cold venues it can
// fall as sleet or snow.
//
// The forecast is honest: its percentages are the chances the race actually uses. A forecast
// is plain data (it is shown in the career's meet preview before the race exists); the race
// rolls what really happens from it with its own seeded stream, so a seed always gives the
// same weather and the rest of the race's randomness is untouched.

import { RNG, clamp, lerp, hashStr } from '../util.js';

// Each venue's weather in its racing season: the chance it rains at some point in a race,
// and the chance that rain falls as sleet or snow when it's cold enough. Courses not listed
// fall back on their usual sky.
export const CLIMATE = {
  vcp: { rain: 0.22 }, mtsac: { rain: 0.04 }, franklin: { rain: 0.25, snow: 0.03 }, holmdel: { rain: 0.22 },
  balboa: { rain: 0.08 }, glendoveer: { rain: 0.6, snow: 0.04 }, lavern: { rain: 0.3, snow: 0.12 },
  zimmer: { rain: 0.2, snow: 0.05 }, parliament: { rain: 0.45, snow: 0.08 }, holyrood: { rain: 0.35, snow: 0.18 },
  moesgaard: { rain: 0.45, snow: 0.06 }, bathurst: { rain: 0.08 }, cinque: { rain: 0.25, snow: 0.08 },
  apalachee: { rain: 0.12 }, osu: { rain: 0.15, snow: 0.08 }, khp: { rain: 0.3, snow: 0.04 }, belgrade: { rain: 0.15 },
  crystal: { rain: 0.1 }, lehigh: { rain: 0.25 }, ganscreek: { rain: 0.2, snow: 0.06 },
  abbotstown: { rain: 0.5, snow: 0.06 }, italica: { rain: 0.18 }, elgoibar: { rain: 0.5, snow: 0.12 },
};
// how hard it usually rains on race day at a venue whose usual sky is wet: the calibrated
// times were run in it, so only rain above (or below) this changes the ground
const TYPICAL = { rain: 0.3, drizzle: 0.15 };
const climate = (c) => CLIMATE[c.id] || { rain: { rain: 0.55, drizzle: 0.45, overcast: 0.3, fog: 0.25 }[c.weather] ?? 0.15 };

// How fast the ground responds: an hour of heavy rain turns a firm course soft.
const SOAK = 6e-4; // ground wetness per second at full intensity above the venue's usual
const RAIN_COST = 0.004; // wet kit, cold hands, water in the eyes: per unit of intensity
const SNOW_COST = 0.06; // a full cover of snow on the grass

export const intensityWord = (r) => (r < 0.04 ? 'dry' : r < 0.25 ? 'light' : r < 0.55 ? 'steady' : 'heavy');
const kindWord = (k, r) => (k === 'snow' ? 'snow' : k === 'sleet' ? 'sleet' : r < 0.25 ? 'drizzle' : 'rain');

// compass point the wind comes from. Course maps are north-up with y down; wind.to is the
// direction it blows toward in map coordinates.
export function windFrom(to) {
  const dx = -Math.cos(to), dy = -Math.sin(to); // where it comes from
  const a = (Math.atan2(-dy, dx) * 180) / Math.PI; // 0 east, 90 north
  const pts = ['east', 'northeast', 'north', 'northwest', 'west', 'southwest', 'south', 'southeast'];
  return pts[(((Math.round(a / 45) % 8) + 8) % 8)];
}

// --- the forecast ----------------------------------------------------------------
// rng: a seeded RNG (or a number). wind: the race's wind if it's already known.
export function makeForecast(course, rng, { wind = null, typicalWind = 2 } = {}) {
  if (!(rng instanceof RNG)) rng = new RNG(typeof rng === 'number' ? rng : hashStr(String(rng ?? course.id)));
  const cl = climate(course), B = TYPICAL[course.weather] || 0;
  const pr = cl.rain;
  // already raining at the start? Likelier where it usually rains on race day.
  const wetVenue = course.weather === 'rain' || course.weather === 'drizzle';
  const rainingNow = rng.chance(wetVenue ? 0.55 : pr * 0.35);
  const rain0 = rainingNow ? clamp(rng.normal(wetVenue ? B + 0.05 : 0.25, 0.12), 0.1, 0.75) : 0;
  let temp = Math.round(course.temp + rng.normal(0, 2.6) - (rainingNow ? 1.5 : 0));
  const frozenOK = (cl.snow || 0) > 0;
  const pFrozen = frozenOK ? clamp((cl.snow || 0) * 3 + (temp <= 2 ? 0.45 : temp <= 4 ? 0.15 : 0), 0, 0.85) * (temp <= 5 ? 1 : 0) : 0;
  const kind0 = rainingNow ? (pFrozen > 0.4 && rng.chance(pFrozen) ? (temp <= 0 ? 'snow' : 'sleet') : 'rain') : null;
  let sky = course.weather === 'fog' && !rainingNow ? 'fog' : rainingNow || course.weather !== 'clear' ? 'overcast' : 'clear';
  if (sky === 'clear' && rng.chance(pr * 0.8)) sky = 'overcast'; // cloud building
  // the days before: a wet week leaves the ground soft, a dry spell firm
  const ground = clamp(rng.normal(0, 0.12) + (rain0 - B) * 0.3, -0.3, 0.45);
  // what might change: a forecaster's honest chances
  const fc = {
    v: 1, course: course.id, temp, sky, rain0: +rain0.toFixed(2), kind0, ground: +ground.toFixed(2),
    pFrozen: +pFrozen.toFixed(2), base: B,
  };
  // the day's own chance of rain: venues vary around their usual, and a cloudy start makes it likelier
  const q = clamp(pr + rng.normal(0, 0.18) + (sky === 'overcast' ? 0.1 : sky === 'clear' ? -0.05 : 0), 0.02, 0.9);
  if (rainingNow) {
    fc.pHeavier = +clamp(0.2 + q * 0.4 + rng.normal(0, 0.08), 0.05, 0.6).toFixed(2);
    fc.pEase = +clamp(0.35 - q * 0.3 + rng.normal(0, 0.08), 0.05, 0.5).toFixed(2);
  } else fc.pRain = +(Math.round(q * 20) / 20).toFixed(2);
  const early = rng.chance(0.4);
  fc.window = early ? [0.1, 0.55] : [0.35, 0.9];
  fc.peak = +clamp(rng.normal(0.3 + q * 0.4, 0.12), 0.15, 0.9).toFixed(2);
  fc.tempDrop = Math.round(rng.range(1, 4));
  // wind: today's strength, and whether it might freshen or swing round
  const w = wind || { speed: typicalWind * rng.range(0.4, 1.35), to: rng.range(0, Math.PI * 2) };
  fc.wind = { speed: +w.speed.toFixed(2), to: +w.to.toFixed(3) };
  fc.pWind = +clamp(0.12 + typicalWind * 0.03 + (q > 0.4 ? 0.12 : 0) + rng.normal(0, 0.05), 0.05, 0.5).toFixed(2);
  fc.windKind = rng.chance(0.55) ? 'up' : 'swing';
  return fc;
}

// What the forecast says, in a few plain lines.
export function forecastLines(fc, course) {
  const out = [];
  const sky = fc.rain0 > 0 ? `${intensityWord(fc.rain0)} ${kindWord(fc.kind0, fc.rain0)}` : fc.sky === 'fog' ? 'fog' : fc.sky;
  const w = fc.wind.speed < 1.5 ? 'barely any wind' : `wind ${Math.round(fc.wind.speed)} m/s from the ${windFrom(fc.wind.to)}`;
  out.push(`Now: ${fc.temp}°C, ${sky}, ${w}.`);
  const soft = course && course.s.some((x) => ['mud', 'woods', 'dirt'].includes(x[3]));
  out.push(fc.ground > 0.18 ? 'Ground: soft and heavy after a wet week.' : fc.ground > 0.06 ? 'Ground: a little soft after recent rain.' : fc.ground < -0.12 ? 'Ground: firm and fast after a dry spell.' : 'Ground: about as usual for this course.');
  const half = fc.window[0] < 0.3 ? 'in the first half' : 'in the second half';
  const fz = fc.pFrozen >= 0.3 ? ` Cold enough that it could come as sleet or snow.` : '';
  if (fc.rain0 > 0) {
    out.push(`Rain: ${pct(fc.pHeavier)} chance it gets heavier during the race, ${pct(fc.pEase)} chance it clears.${fz}${soft ? ' Heavier rain would cut up the soft sections.' : ''}`);
  } else if (fc.pRain >= 0.05) {
    const how = fc.peak > 0.55 ? 'and it could be heavy' : fc.peak > 0.3 ? 'probably steady rather than heavy' : 'probably light';
    out.push(`Rain: ${pct(fc.pRain)} chance it arrives during the race, most likely ${half}; ${how}.${fz}`);
  } else out.push('Rain: not expected.');
  out.push(fc.pWind >= 0.2 ? `Wind: ${pct(fc.pWind)} chance it ${fc.windKind === 'up' ? 'picks up' : 'swings round'} during the race.` : 'Wind: should hold steady.');
  return out;
}
const pct = (p) => `${Math.round(p * 100)}%`;
export const forecastShort = (fc) => `${fc.temp}°C, ${fc.rain0 > 0 ? `${intensityWord(fc.rain0)} ${kindWord(fc.kind0, fc.rain0)}` : fc.sky}${fc.rain0 > 0 ? '' : fc.pRain >= 0.25 ? `, ${pct(fc.pRain)} chance of rain` : ''}`;

// --- what really happens -----------------------------------------------------------
// events at fractions of the race (by the leader's distance)
export function realise(fc, rng) {
  const ev = [];
  const inW = () => rng.range(fc.window[0], fc.window[1]);
  const frozen = fc.pFrozen > 0 && rng.chance(fc.pFrozen);
  const fkind = (t) => (frozen ? (t <= 0 ? 'snow' : 'sleet') : 'rain');
  const x = rng.next();
  if (fc.rain0 > 0) {
    if (x < fc.pHeavier) {
      const f = inW(), r = clamp(fc.rain0 + rng.range(0.25, 0.45), 0.3, 1);
      ev.push({ f, rain: r, kind: fc.kind0 === 'rain' && frozen ? fkind(fc.temp - 2) : fc.kind0, temp: fc.temp - rng.range(0.5, 2), say: 'heavier' });
    } else if (x < fc.pHeavier + fc.pEase) ev.push({ f: inW(), rain: 0, say: 'stops' });
  } else if (x < fc.pRain) {
    const f = inW(), peak = clamp(rng.normal(fc.peak, 0.15), 0.12, 1), t = fc.temp - rng.range(1, fc.tempDrop);
    const k = fkind(t);
    if (peak > 0.45 && rng.chance(0.65)) {
      ev.push({ f, rain: peak * 0.5, kind: k, temp: t, say: 'starts' });
      ev.push({ f: Math.min(0.97, f + rng.range(0.08, 0.22)), rain: peak, kind: k, say: 'heavier' });
    } else ev.push({ f, rain: peak, kind: k, temp: t, say: 'starts' });
    if (rng.chance(0.25)) ev.push({ f: Math.min(0.98, ev[ev.length - 1].f + rng.range(0.15, 0.35)), rain: peak * 0.25, say: 'easing' });
  }
  if (rng.chance(fc.pWind)) {
    const f = rng.range(0.2, 0.8), w = fc.wind;
    if (fc.windKind === 'up') ev.push({ f, wind: { speed: Math.max(w.speed + 2, w.speed * rng.range(1.5, 2.1)), to: w.to + rng.normal(0, 0.3) }, say: 'windup' });
    else ev.push({ f, wind: { speed: w.speed * rng.range(0.9, 1.3) + 0.5, to: w.to + (rng.chance(0.5) ? 1 : -1) * rng.range(1.2, 2.4) }, say: 'swing' });
  }
  return ev.sort((a, b) => a.f - b.f);
}

// --- the weather on the course, second by second -----------------------------------------
export class LiveWeather {
  constructor(race, fc, rng) {
    this.race = race; this.fc = fc;
    this.events = realise(fc, rng);
    this.ei = 0;
    this.rain = fc.rain0; this.kind = fc.kind0 || 'rain';
    this.tgt = { rain: fc.rain0, temp: fc.temp, wind: { ...fc.wind } };
    this.temp = fc.temp;
    this.wind = { ...fc.wind };
    // ground wetness against an ordinary day here. Rain only ever adds to it (nothing dries in
    // half an hour), so where it usually rains on race day the ground starts a little firmer
    // and a typical day's rain brings it back to the calibrated going by halfway.
    const tEst = race.D / 5.2;
    this.off = fc.base * SOAK * tEst * 0.5; // the start-line allowance for a venue that is usually wet
    this.wet = fc.ground - this.off;
    this.snow = 0; // snow lying on the grass, 0-1
    this.fog = fc.sky === 'fog' ? 1 : 0;
    this.hist = [];
    this.said = [];
    this.windT = 0; this.eT = 0; this.wetE = this.wet; this.windE = { ...this.wind };
    this.apply(true);
  }
  // fraction of the race the leader has run
  lead() { let m = 0; for (const r of this.race.runners) if (r.s > m) m = r.s; return clamp(m / this.race.D, 0, 1); }
  step(dt) {
    const race = this.race, f = this.lead();
    while (this.ei < this.events.length && this.events[this.ei].f <= f) this.fire(this.events[this.ei++]);
    const k = (tau) => 1 - Math.exp(-dt / tau);
    this.rain += (this.tgt.rain - this.rain) * k(25);
    this.temp += (this.tgt.temp - this.temp) * k(60);
    const tw = this.tgt.wind;
    this.wind.speed += (tw.speed - this.wind.speed) * k(30);
    this.wind.to += (tw.to - this.wind.to) * k(30);
    if (this.rain > 0.2) this.fog = Math.max(0, this.fog - dt / 240); // rain clears the mist
    const frozen = this.kind === 'snow' || this.kind === 'sleet';
    this.wet = Math.min(1.2, this.wet + dt * SOAK * (frozen ? 0.5 : 1) * this.rain);
    if (frozen && this.temp <= 1.5) this.snow = clamp(this.snow + dt * this.rain * (this.kind === 'snow' ? 1 : 0.15) / 500, 0, 1);
    else this.snow = Math.max(0, this.snow - dt / 1500);
    this.apply(false, dt);
    // the race's average weather, for rating the results (rating.js raceDay)
    const tr = race.track, A = (this.acc ||= { t: 0, wet: 0, wx: 0, heat: 0 });
    A.t += dt; A.wet += tr.wet * dt; A.wx += tr.wxK * dt; A.heat += tr.heat * dt;
    if (!this.hist.length || f - this.hist[this.hist.length - 1].f >= 0.05) this.hist.push({ f, t: race.t, rain: this.rain, kind: this.kind, temp: this.temp, wind: this.wind.speed, to: this.wind.to });
  }
  // push the weather into the course: soft ground, the wind on each stretch, the heat
  apply(force, dt = 0) {
    const race = this.race, tr = race.track;
    tr.wet = this.wet + this.snow * 0.3;
    tr.wxK = 1 + RAIN_COST * this.rain + SNOW_COST * this.snow;
    tr.heat = this.temp > 18 ? 1 + (this.temp - 18) * 0.004 : 1;
    this.windT += dt; this.eT += dt;
    const dw = Math.abs(this.wind.speed - this.windE.speed) + Math.abs(this.wind.to - this.windE.to) * 2;
    if (force || (this.windT > 2 && dw > 0.15)) {
      this.windT = 0; this.windE = { ...this.wind }; this.eT = 0; this.wetE = this.wet;
      race.wind = { speed: this.wind.speed, to: this.wind.to };
      tr.setWind(race.plan, race.wind); // recomputes the pacing integral too
    } else if (this.eT > 2 && Math.abs(this.wet - this.wetE) > 0.02) {
      this.eT = 0; this.wetE = this.wet;
      tr.refreshE();
    }
  }
  fire(e) {
    const race = this.race;
    if (e.rain != null) this.tgt.rain = e.rain;
    if (e.kind) this.kind = e.kind;
    if (e.temp != null) this.tgt.temp = Math.round(e.temp);
    if (e.wind) this.tgt.wind = { ...e.wind };
    const line = this.line(e);
    if (line) { race.log(line, 'weather'); this.said.push({ t: race.t, f: e.f, text: line }); }
    if (e.say === 'starts' || e.say === 'heavier') { this.rainFrom ??= e.f; }
  }
  line(e) {
    const race = this.race, tr = race.track, K = kindWord(e.kind || this.kind, e.say === 'easing' || e.say === 'stops' ? this.rain : e.rain ?? this.rain);
    // the soft stretch the field will feel it on: the most cut-up so far, else the lowest
    const soft = tr.sections.filter((x) => x.end - x.start > 80 && tr.soak[Math.min(tr.D, x.start + 10)] > 0.3);
    let spot = null;
    if (soft.length) {
      let best = -1;
      for (const x of soft) { const i = Math.min(tr.D, (x.start + x.end) >> 1), v = (tr.mudness[i] - (tr.mud0?.[i] ?? tr.mudness[i])) * 3 - (tr.elev[i] - tr.minE) / Math.max(1, tr.maxE - tr.minE) + tr.soak[i]; if (v > best) { best = v; spot = x; } }
    }
    const low = spot && tr.elev[Math.min(tr.D, (spot.start + spot.end) >> 1)] < tr.minE + (tr.maxE - tr.minE) * 0.35 && tr.maxE - tr.minE > 8;
    const where = spot ? `${low ? 'the bottom of ' : ''}${spot.name}` : null;
    const cap = (s) => s[0].toUpperCase() + s.slice(1);
    switch (e.say) {
      case 'starts': return K === 'snow' ? `Snow is starting to fall${this.temp <= 1 ? ', and it\'s cold enough to settle' : ''}.` : K === 'sleet' ? 'Sleet now, driving in on the wind.' : `${cap(K)} starting to fall at ${race.course.name}.${e.rain > 0.3 && where ? ` ${cap(where)} will soften first.` : ''}`;
      case 'heavier': return K === 'snow' ? 'The snow is getting heavier and starting to lie on the grass.' : K === 'sleet' ? 'The sleet is coming down harder: cold hands, heavy ground.' : `The rain's getting heavier.${where ? ` ${cap(where)} is churning up.` : ' Puddles forming on the course.'}`;
      case 'easing': return `The ${K} is easing off.`;
      case 'stops': return `The ${K} has stopped. The ground stays soft for now.`;
      case 'windup': return `The wind's picked up to ${Math.round(e.wind.speed)} m/s from the ${windFrom(e.wind.to)}.${this.exposed(e.wind)}`;
      case 'swing': return `The wind has swung round: it's coming from the ${windFrom(e.wind.to)} now.${this.exposed(e.wind)}`;
    }
    return null;
  }
  // the most exposed stretch running into a given wind
  exposed(w) {
    const tr = this.race.track, P = this.race.plan;
    if (!P?.TX) return '';
    const wx = Math.cos(w.to), wy = Math.sin(w.to);
    let best = null, bh = 0.9;
    const s0 = this.lead() * tr.D;
    for (const x of tr.sections) {
      if (x.end - x.start < 150 || x.terrain === 'woods' || x.end < s0 + 50) continue;
      let h = 0, n = 0;
      for (let i = x.start; i < x.end; i += 10) { const p = (tr.offset + i) % tr.lap | 0, tx = P.TX[p], ty = P.TY[p], L = Math.hypot(tx, ty) || 1; h += -(wx * tx + wy * ty) / L; n++; }
      h /= Math.max(1, n);
      if (h > bh * 0.75 && (!best || h > bh)) { best = x; bh = h; }
    }
    return best ? ` A headwind on ${best.name}.` : '';
  }
  // what the renderers and the HUD need, now
  state() {
    const frozen = this.kind === 'snow' || this.kind === 'sleet';
    return { rain: this.rain, kind: this.kind, snowing: frozen && this.rain > 0.05, temp: this.temp, wind: this.wind, wet: this.wet, snow: this.snow, fog: this.fog,
      dark: clamp((this.fc.sky === 'clear' ? 0 : 0.15) + this.rain * 0.55, 0, 0.6) };
  }
  chip() {
    const r = this.rain, w = this.wind.speed;
    const sky = r > 0.05 ? `${cap1(intensityWord(r))} ${kindWord(this.kind, r)}` : this.fog > 0.4 ? 'Fog' : this.fc.sky === 'clear' && !this.rainFrom ? 'Dry' : 'Dry, cloudy';
    const ground = this.snow > 0.25 ? 'snow lying' : this.wet > 0.35 ? 'ground heavy' : this.wet > 0.12 ? 'ground soft' : this.wet + this.off < -0.12 ? 'ground firm' : '';
    return { text: `${sky} · ${Math.round(this.temp)}°C · wind ${Math.round(w)} m/s${ground ? ' · ' + ground : ''}`, wet: r > 0.05 || this.wet > 0.2, cold: this.temp <= 3 };
  }
  // the conditions for the results page
  summary() {
    const h = this.hist.length ? this.hist : [{ f: 0, rain: this.rain, kind: this.kind, temp: this.temp, wind: this.wind.speed, to: this.wind.to }];
    const D = this.race.D, km = (f) => (this.race.course.country === 'USA' && D < 7000 ? `${((f * D) / 1609.344).toFixed(1)} mi` : `${Math.max(1, Math.round((f * D) / 1000))} km`);
    const first = h[0], last = h[h.length - 1];
    const peak = h.reduce((a, b) => (b.rain > a.rain ? b : a), first);
    const parts = [];
    const K = kindWord(peak.kind, peak.rain);
    if (peak.rain < 0.06) parts.push(this.fc.sky === 'fog' ? 'Fog, dry' : this.fc.sky === 'clear' ? 'Dry and clear' : 'Dry, overcast');
    else if (first.rain >= 0.06 && last.rain >= 0.06) parts.push(peak.rain - first.rain > 0.2 ? `${cap1(kindWord(first.kind, first.rain))} from the start, ${intensityWord(peak.rain)} by ${km(this.events.find((e) => e.say === 'heavier')?.f ?? peak.f)}` : `${cap1(intensityWord(peak.rain))} ${K} throughout`);
    else if (first.rain < 0.06) {
      const on = this.events.find((e) => e.say === 'starts'), off = this.events.find((e) => e.say === 'easing' && e.f < this.lead());
      parts.push(`${cap1(K)} from ${km(on ? on.f : peak.f)}${off ? `, easing by ${km(off.f)}` : peak.rain > 0.55 ? ', heavy by the finish' : ''}`);
    }
    else { const off = this.events.find((e) => e.say === 'stops' || e.say === 'easing'); parts.push(`${cap1(K)} until ${km(off ? off.f : 0.5)}`); }
    const t0 = Math.round(first.temp), t1 = Math.round(last.temp);
    parts.push(Math.abs(t1 - t0) >= 2 ? `${t0}°C falling to ${t1}°C` : `${t0}°C`);
    const w0 = first.wind, w1 = last.wind, swing = Math.abs(last.to - first.to) > 1;
    parts.push(swing ? `wind swung round to the ${windFrom(last.to)}, ${Math.round(w1)} m/s` : w1 - w0 > 1.5 ? `wind rising from ${Math.round(w0)} to ${Math.round(w1)} m/s` : `wind ${Math.round(w0)} m/s`);
    const g = this.wet;
    if (this.snow > 0.25) parts.push('snow on the ground');
    else if (g > 0.35) parts.push('heavy ground');
    else if (g > 0.12) parts.push('soft ground');
    else if (this.fc.ground < -0.12) parts.push('firm ground');
    return parts.join(' · ');
  }
}
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
