// Every call to the graphics card in a whole race that can hold a real one (or the page) up for long, with when it came: a program
// compiled, linked or drawn with for the first time (or for the first time in a new way: many drivers finish a shader only when it is
// drawn with, for the blending, target and corners it is drawn with), a big texture or buffer made or sent, mipmaps, anything read
// back (readPixels, getImageData of the picture, a status asked for), a canvas's size changed. The drawing itself is left out (no GPU
// here), so it says what is asked for and when, not how long a card takes over it. The
// drawing is really done until the race is warm: from a sprite sheet never once drawn with, what is sent up piles up in the browser,
// and late in a race is dealt with in pauses of 60 to 300 ms no real race has (353 of them at mtsac; perf.cjs, which draws first too, none).
//
//   node tools/stalls.cjs [--root .] [--course shelby] [--div colM] [--field champ] [--speed 32] [--seed 1] [--size 1440x900] [--dpr 1] [--query '&x'] [--min 256]
//
// --before: also each way of drawing first used before the gun. --sky: the sky's key in the first frames.
// --min: the smallest texture or buffer listed, KB. Each line: race second, meter, frame, the frame's own time (ms), what, how many.
const { chromium } = require('playwright'), path = require('path'), { serve, patch, find, opt } = require('./pagekit.cjs');
const root = path.resolve(opt('root', path.join(__dirname, '..'))), course = opt('course', 'shelby'), seed = +opt('seed', 1), [w, h] = opt('size', '1440x900').split('x').map(Number);
/** in the page: the calls noted, the draws left out */
function note([min]) {
  const L = (globalThis.__L = { on: false, now: new Map(), seen: new Set(), n: {} }), G = WebGL2RenderingContext.prototype, C = CanvasRenderingContext2D.prototype, ids = new WeakMap(); let next = 0;
  const id = (o) => { if (!o) return 0; let i = ids.get(o); if (!i) ids.set(o, i = ++next); return i; };
  const at = () => (new Error().stack ?? '').split('\n').slice(3, 7).map((s) => /at (?:new )?([\w.$<>]+)?.*?([\w-]+\.js)[^:]*:(\d+)/.exec(s)).filter(Boolean).map((m) => `${m[1] ?? ''} ${m[2]}:${m[3]}`).filter((s) => !/evaluate/.test(s)).slice(0, 3).join(' < ');
  const add = (what) => { if (!L.on) return; const k = `${what}  [${at()}]`; L.now.set(k, (L.now.get(k) ?? 0) + 1); };
  const pre = (o, k, f) => { const g = o[k]; o[k] = function (...v) { f.call(this, v); return g.apply(this, v); }; };
  const gp = G.getParameter; G.getParameter = function (p) { add(`getParameter ${p}`); return p === 0x9246 || p === 0x1f01 ? 'A GPU (tools/stalls.cjs)' : gp.call(this, p); };
  for (const k of ['compileShader', 'linkProgram', 'generateMipmap', 'readPixels', 'getError', 'finish', 'fenceSync', 'clientWaitSync', 'getProgramParameter', 'getShaderParameter', 'getSyncParameter', 'getUniformLocation', 'checkFramebufferStatus', 'getBufferSubData', 'createFramebuffer', 'createProgram', 'deleteProgram']) pre(G, k, () => add(k));
  const kb = (n) => Math.round(n / 1024), px = (v) => (v.length > 6 ? v[3] * v[4] : (v[v.length - 1]?.width ?? 0) * (v[v.length - 1]?.height ?? 0));
  // (bytes a pixel: numbers' own, else four)
  const per = (v, i) => (v[i] === 0x1406 ? 16 : v[i - 1] === 0x8d94 || v[i - 1] === 0x1903 ? 1 : 4), send = (n) => { if (L.on) L.sent = (L.sent ?? 0) + n; };
  for (const k of ['texImage2D', 'texStorage2D']) pre(G, k, (v) => { const b = px(v) * (v.length > 6 ? per(v, 7) : 4), n = kb(b); if (v[v.length - 1]) send(b); if (n >= 16) add(`${k} ${n} KB`); });
  pre(G, 'texSubImage2D', (v) => { const b = v.length > 7 ? v[4] * v[5] * per(v, 7) : v[6].width * v[6].height * 4, n = kb(b); send(b); if (n >= min && v.length > 7) add(`texSubImage2D ${n} KB of numbers`); });
  for (const k of ['bufferData', 'bufferSubData']) pre(G, k, (v) => { const x = v.find((y) => ArrayBuffer.isView(y)), n = kb(x ? (v[4] ? v[4] * x.BYTES_PER_ELEMENT : x.byteLength) : typeof v[1] === 'number' ? v[1] : 0); if (x) send(n * 1024); if (n >= min) add(`${k} ${2 ** Math.floor(Math.log2(n))} KB or more`); });
  // the state a program is drawn with
  const S = new WeakMap(), st = (g) => { let s = S.get(g); if (!s) S.set(g, s = { p: null, fb: 0, on: new Set(), bf: '', va: new WeakMap(), vao: g, cm: 'true,true,true,true', dm: 'true' }); return s; };
  pre(G, 'useProgram', function (v) { st(this).p = v[0]; }); pre(G, 'bindFramebuffer', function (v) { st(this).fb = v[1] ? 'its own' : 'canvas'; });
  pre(G, 'enable', function (v) { st(this).on.add(v[0]); }); pre(G, 'disable', function (v) { st(this).on.delete(v[0]); });
  for (const k of ['blendFunc', 'blendFuncSeparate']) pre(G, k, function (v) { st(this).bf = v.join(); }); pre(G, 'colorMask', function (v) { st(this).cm = v.join(); }); pre(G, 'depthMask', function (v) { st(this).dm = String(v[0]); });
  pre(G, 'bindVertexArray', function (v) { st(this).vao = v[0] ?? this; });
  for (const k of ['vertexAttribPointer', 'vertexAttribIPointer']) pre(G, k, function (v) { const s = st(this); let m = s.va.get(s.vao); if (!m) s.va.set(s.vao, m = {}); m[v[0]] = v.slice(1, 4).join(); });
  const drew = (g, how) => { const s = st(g), v = `corners' list ${id(s.vao)}`; if (!L.seen.has(v)) { L.seen.add(v); add(`FIRST DRAW of a mesh (${v})`); } const k = `program ${id(s.p)} ${how} to ${s.fb || 'canvas'} blend ${s.on.has(3042) ? s.bf || 'default' : 'off'} depth ${s.on.has(2929)}/${s.dm} colors ${s.cm} corners ${Object.entries(s.va.get(s.vao) ?? {}).map((e) => e.join(':')).join(' ')}`;
    if (!L.seen.has(k)) { L.seen.add(k); if (!L.on) L.before = [...(L.before ?? []), `${k} [${at()}]`]; add(`FIRST DRAW ${k}`); } };
  for (const k of ['drawElements', 'drawElementsInstanced', 'drawArrays']) pre(G, k, function (v) { drew(this, `${/Inst/.test(k) ? 'instanced ' : ''}kind ${v[0]}`); });
  const ge = G.getExtension; G.getExtension = function (n) { const e = ge.call(this, n), g = this; if (n !== 'WEBGL_multi_draw' || !e) return e; return { multiDrawElementsWEBGL: (...v) => { drew(g, `kind ${v[0]}`); e.multiDrawElementsWEBGL(...v); }, ...('multiDrawArraysWEBGL' in e ? { multiDrawArraysWEBGL: (...v) => { drew(g, `kind ${v[0]}`); e.multiDrawArraysWEBGL(...v); } } : {}) }; };
  const gl = new WeakSet(), gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (/webgl/.test(t)) gl.add(this); const c = gc.call(this, t, ...r); if (!this.__got) { this.__got = 1; if (this.width * this.height > 65536 || /webgl/.test(t)) add(`new ${t} canvas ${this.width}x${this.height}`); } return c; };
  pre(C, 'getImageData', function (v) { if (this.canvas.width * this.canvas.height > 65536) add(`getImageData ${v[2]}x${v[3]} of ${this.canvas.width}x${this.canvas.height}${this.getContextAttributes?.().willReadFrequently ? '' : ' (on the GPU)'}`); });
  for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k); Object.defineProperty(HTMLCanvasElement.prototype, k, { ...d, set(v) { if (this.__got && this.width * this.height > 65536) add(`a big canvas's ${k} changed`); d.set.call(this, v); } }); }
}
(async () => {
  const sv = await serve(root), b = await chromium.launch(), pg = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +opt('dpr', 1) })).newPage(); pg.on('pageerror', (e) => console.log('ERR', e.message)); pg.on('console', (m) => /warn|error/.test(m.type()) && console.log('CONSOLE', m.text().slice(0, 200)));
  await pg.addInitScript(patch, [seed, false]); await pg.addInitScript(note, [+opt('min', 256)]);
  await pg.addInitScript(([q]) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, [{ kind: 'xc', course, div: opt('div', 'colM'), field: opt('field', 'champ') }]);
  await pg.goto(`${sv.url}?film&worker${opt('query', '')}`); await pg.click('[data-go=quick]'); await find(pg, course, { code: false }); await pg.waitForSelector(`[data-course=${course}]`); await pg.click(`[data-course=${course}]`);
  const click = (sel) => pg.evaluate(([sel, n]) => { globalThis.__reseed(n); document.querySelector(sel).click(); }, [sel, seed]);
  await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await click('[data-o=go]'); await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 60000 });
  const info = await pg.evaluate(async (speed) => {
    const S = globalThis.__film.screen; if (S.scene.view !== 'chase') throw new Error('not the behind view'); const L = globalThis.__L, nap = () => new Promise((r) => requestAnimationFrame(r)); S.hud(0); for (let i = 0; i < 4000 && !S.state.warm; i++) { S.draw(0); S.hud(1 / 60); await nap(); }
    globalThis.__K.stub = true; S.state.speed = speed; let fr = 0;
    globalThis.__go = async (n) => { const out = []; for (let i = 0; i < n && !S.race.done; i++) { await nap(); L.on = true; L.now.clear(); L.sent = 0; const t0 = performance.now(); S.filmStep(1 / 60); const ms = performance.now() - t0; L.on = false; fr++; const r = S.scene.follow ?? S.race.player; L.most = [...(L.most ?? []), [L.sent / 1048576, S.race.t, r?.s ?? 0, fr]].sort((a, b) => b[0] - a[0]).slice(0, 6); L.all = (L.all ?? 0) + L.sent / 1048576; if (L.now.size) out.push([S.race.t, r?.s ?? 0, fr, ms, [...L.now]]); else if (ms > 60) out.push([S.race.t, r?.s ?? 0, fr, ms, []]); } return [out, S.race.done, S.race.t, fr]; };
    globalThis.__sky = () => { const c = S.scene.chase; return `sky ${c?.scn?.skyKey}, view ${S.scene.W}x${S.scene.H} less ${S.scene.insetBottom} at the bottom`; };
    return `${S.race.runners.length} runners, ${S.race.D} m, view ${S.scene.view}, fine ${S.scene.pp?.f}, gq ${!!S.scene.gq}, art ${S.scene.art?.width}x${S.scene.art?.height}; before the gun ${globalThis.__sky()}`;
  }, +opt('speed', 32));
  console.log(`${course} at ${opt('speed', 32)}x, ${w}x${h} at ${opt('dpr', 1)}: ${info}`);
  if (process.argv.includes('--before')) console.log('before the gun:\n  ' + (await pg.evaluate(() => globalThis.__L.before ?? [])).join('\n  '));
  const by = new Map(); let end = []; if (process.argv.includes('--sky')) for (let i = 0; i < 4; i++) { await pg.evaluate(() => globalThis.__go(1)); console.log(`frame ${i + 1}: ${await pg.evaluate(() => globalThis.__sky())}`); }
  for (let done = false; !done;) { const [o, d, t, fr] = await pg.evaluate(() => globalThis.__go(200)); done = d; end = [t, fr];
    for (const [rt, s, f, ms, C] of o) { if (!C.length) C.push(['(a long frame, none of these in it)', 1]); for (const [k, n] of C) { let e = by.get(k); if (!e) by.set(k, e = { n: 0, fr: 0, at: [] }); e.n += n; e.fr++; e.at.push(`${rt.toFixed(0)}s ${s.toFixed(0)}m f${f} ${ms.toFixed(0)}ms${n > 1 ? ` x${n}` : ''}`); } } }
  console.log(`${end[1]} frames, ${end[0].toFixed(0)} race seconds. What came, the rarest first: times, frames, what, when`);
  for (const [k, e] of [...by].sort((a, b) => a[1].fr - b[1].fr)) console.log(`${String(e.n).padStart(6)} ${String(e.fr).padStart(5)}  ${k}\n               ${e.at.slice(0, 8).join('; ')}${e.at.length > 8 ? ` ... ${e.at[e.at.length - 1]}` : ''}`);
  const M = await pg.evaluate(() => [globalThis.__L.most, globalThis.__L.all]); console.log(`sent up a frame, MB: ${(M[1] / end[1]).toFixed(2)} on average; the most: ${M[0].map((m) => `${m[0].toFixed(2)} at ${m[1].toFixed(0)}s ${m[2].toFixed(0)}m f${m[3]}`).join(', ')}`);
  await b.close(); sv.close();
})().catch((e) => { console.error(e); process.exit(1); });
