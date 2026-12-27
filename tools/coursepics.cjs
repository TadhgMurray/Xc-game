// The pictures the course pages and the link preview use (scripts/site.mjs), from a race in the behind view.
//
//   node tools/coursepics.cjs [--course mtsac,vcp] [--at 120]   img/course/<id>.jpg (1200x630) and .webp (640 wide); without
//                                                                --course, those that have none yet
//   node tools/coursepics.cjs --og 1 [--course vcp] [--at 256]  img/og-2.png, with the name and how many courses, and img/site/og.json (that count)
//
// About 12 s a course. The field is a college one: the pros in the game are named after real people. Needs python3 with Pillow, as film.cjs does.
const { chromium } = require('playwright'), { opt } = require('./pagekit.cjs');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coursepics-'));

/** seconds into the race, where 120 shows a lone runner, fog or a low front group @type {Record<string, string>} */
const AT = { mtsac: '184', vcp: '200', crystal: '150', mcalpine: '80', oldsettlers: '80', spa: '80', spokane: '80', pierce: '80', falkirk: '80', hopkinton: '200', mandria: '217', ungxc: '90', bathurst: '150', colfax: '90' };
const when = (/** @type {string} */ id) => opt('at', opt('og', '') ? '256' : AT[id] ?? '120');

/**
 * A race there, from behind its front group (film.cjs --poster): filmed wider and cut to them, or they'd be small above the ground the
 * game's own panel covers. @param {string} id @param {string} t @param {boolean} [og] for the link preview, whose name band covers the bottom 156 px @returns {string} the file
 */
function frame(id, t, og = false) {
  const [w, h] = og ? [1600, 840] : [1840, 966];
  execFileSync('node', [path.join(__dirname, 'film.cjs'), ...`--course ${id} --at ${t} --frames 1 --bare 1 --poster 1 --w ${w} --h ${h} --field 200 --worker 1 --out ${tmp}`.split(' ')], { stdio: 'pipe', timeout: 240000 });
  const x = JSON.parse(fs.readFileSync(path.join(tmp, 'meta.json'), 'utf8')).frames[0].cam.fx, f = path.join(tmp, 'f-000.png');
  execFileSync('python3', ['-c', CUT, f, String(x), og ? '44' : '58']);
  return f;
}
const CUT = `import sys
from PIL import Image
i = Image.open(sys.argv[1]).convert('RGB'); x = round(min(max(float(sys.argv[2]) * i.width - 600, 0), i.width - 1200)); y = int(sys.argv[3])
i.crop((x, y, x + 1200, y + 630)).save(sys.argv[1])`;
const SAVE = `import sys
from PIL import Image
i = Image.open(sys.argv[1]).convert('RGB'); o = sys.argv[2]
i.save(o + '.jpg', quality=72, optimize=True, progressive=True); i.resize((640, 336), Image.LANCZOS).save(o + '.webp', quality=72, method=6)`;
const SMALL = `import sys
from PIL import Image
Image.open(sys.argv[1]).convert('RGB').quantize(200, dither=0).save(sys.argv[2], optimize=True)`;

(async () => {
  const { COURSES } = await import('../js/data/courses.js'), dir = path.join(root, 'img/course');
  if (opt('try', '')) { // --try DIR: the frame alone (--band 1: as for the link preview), DIR/<id>-<at>.png
    const id = opt('course', 'mtsac'), at = when(id);
    fs.copyFileSync(frame(id, at, !!opt('band', '')), path.join(opt('try', '.'), `${id}-${at}.png`));
  } else if (opt('og', '')) {
    const { MANY } = await import('../scripts/site.mjs'), b64 = (/** @type {string} */ f) => fs.readFileSync(f).toString('base64');
    const pic = b64(frame(opt('course', 'vcp'), when('vcp'), true)), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
    await p.setContent(`<style>@font-face{font-family:J;src:url(data:font/woff2;base64,${b64(path.join(root, 'fonts/jersey15-latin.woff2'))})}
      body{margin:0;width:1200px;height:630px;background:url(data:image/png;base64,${pic}) center top;position:relative;overflow:hidden;font-family:J;color:#fff}
      div{position:absolute;left:0;right:0;bottom:0;background:#141a2e;border-top:8px solid #5a9b34;padding:14px 44px 20px;display:flex;align-items:center;justify-content:space-between}
      b{font-weight:400;font-size:150px;line-height:.8;text-shadow:5px 5px 0 #c4361f}p{margin:0;font-size:50px;line-height:1;text-align:right}</style>
      <div><b>Harrier</b><p>The cross country running game<br>${MANY} real courses</p></div>`);
    await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(tmp, 'og.png') }); await b.close();
    fs.mkdirSync(path.join(root, 'img/site'), { recursive: true });
    execFileSync('python3', ['-c', SMALL, path.join(tmp, 'og.png'), path.join(root, 'img/og-2.png')]);
    fs.writeFileSync(path.join(root, 'img/site/og.json'), `${JSON.stringify({ courses: MANY })}\n`);
    console.log(`img/og-2.png: ${MANY}`);
  } else {
    fs.mkdirSync(dir, { recursive: true });
    for (const id of opt('course', '') ? opt('course', '').split(',') : COURSES.map((c) => c.id).filter((c) => !fs.existsSync(path.join(dir, `${c}.jpg`)))) {
      try { execFileSync('python3', ['-c', SAVE, frame(id, when(id)), path.join(dir, id)]); console.log(id); } catch (e) { console.log(`${id}: ${String(/** @type {any} */ (e).stderr || e).slice(0, 300)}`); process.exitCode = 1; }
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
})();
