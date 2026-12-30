import { createRequire } from 'module'; const rq = createRequire(import.meta.url);
const { chromium } = rq('/opt/npm-tools/node_modules/playwright'); const sharp = rq('./node/node_modules/sharp'); import fs from 'fs';
const ids = process.argv[2] === 'test' ? ['fabric.leather', 'car.seat_perforated', 'wood.walnut'] : fs.readFileSync('ids.txt', 'utf8').split(/\s+/).filter(Boolean);
const S = 512, out = process.env.HOME + '/cabin/mats/'; const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto('http://localhost:8123/blank.html'); await p.addScriptTag({ url: 'http://localhost:8123/kit/matkit.js' });
const meta = fs.existsSync('baked.json') ? JSON.parse(fs.readFileSync('baked.json')) : {};
for (const id of ids) {
  if (meta[id] && process.argv[2] !== 'test') continue; const t = Date.now();
  const r = await p.evaluate(async ([id, S]) => { try { const B = await MatKit.bake(id, { size: S, srgb: true }); const e = a => { let s = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }; return { m: B.meters, d: B.depth, keys: Object.keys(B.maps).map(k => [k, B.maps[k]?.constructor?.name, B.maps[k]?.length]), color: e(B.maps.color), normal: e(B.maps.normal), orm: e(B.maps.orm), glow: B.maps.glow ? e(B.maps.glow) : null }; } catch (e) { return { err: String(e) }; } }, [id, S]);
  if (r.err) { console.log(id, r.err); continue; }
  if (process.argv[2] === 'test') console.log(r.keys, r.m, r.d);
  const ch = Buffer.from(r.color, 'base64').length / S / S, img = async k => { const d = Buffer.from(r[k], 'base64'), n = d.length / S / S; return sharp(d, { raw: { width: S, height: S, channels: n } }).flip().removeAlpha().png().toBuffer(); };
  const [c, n, o] = await Promise.all(['color', 'normal', 'orm'].map(img)); const st = await sharp(c).stats();
  await sharp({ create: { width: S * 3, height: S, channels: 3, background: '#808080' } }).composite([{ input: c, left: 0, top: 0 }, { input: n, left: S, top: 0 }, { input: o, left: S * 2, top: 0 }]).webp({ quality: 74, smartSubsample: true }).toFile(out + id + '.webp');
  meta[id] = { m: r.m.map(v => +v.toFixed(3)), d: r.d }; fs.writeFileSync('baked.json', JSON.stringify(meta)); console.log(id, r.m, r.d, ch, Date.now() - t + 'ms', (fs.statSync(out + id + '.webp').size / 1024 | 0) + 'KB');
}
await b.close();
