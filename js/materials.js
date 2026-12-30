// Material slots. Records and baked tiles come from the Material Manager library (matlib.json, mats/*.webp);
// any material without a ready tile is baked on the spot by the library's own MatKit.
import * as THREE from 'three';
export const lib = { recs: [], byId: new Map(), groups: [], tiles: {}, ready: false }; export const NEWG = 'Vehicle interior';
const load = fetch(new URL('../matlib.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('library ' + r.status); return r.json(); }).then(j => { lib.groups = j.groups; lib.tiles = j.tiles; lib.recs = j.records.map(r => ({ id: r[0], name: r[1], group: j.groups[r[2]], color: r[3], metal: r[4], rough: r[5], coat: r[6], coatRough: r[7], sheen: r[8], sheenColor: r[9], film: r[10], filmNm: r[11], trans: r[12], emit: r[13], glow: r[14] })); lib.byId = new Map(lib.recs.map(r => [r.id, r])); lib.ready = true; });
export const loadLib = () => load;
const cache = new Map(), waiting = new Map(); export const onTile = { f: () => {} };
const tex = (cv, srgb) => { const t = cv instanceof HTMLCanvasElement ? new THREE.CanvasTexture(cv) : cv; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
let kitP = null; const matkit = () => (kitP ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('./matkit.js', import.meta.url).href; s.onload = () => ok(window.MatKit); s.onerror = no; document.head.append(s); }));
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
async function make(id) {
  const T = lib.tiles[id]; if (T) { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL('../mats/' + id + '.webp', import.meta.url).href; }), s = im.height, cut = k => { const c = document.createElement('canvas'); c.width = c.height = s; c.getContext('2d').drawImage(im, k * s, 0, s, s, 0, 0, s, s); return c; }; const a = cut(0); return { color: tex(a, true), normal: tex(cut(1)), orm: tex(cut(2)), m: T[0], avg: lin(T[1]), neutral: !!T[2], cv: a }; }
  const K = await matkit(), S = 256, B = await K.bake(id, { size: S, srgb: true }), d = (a, srgb) => { const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return tex(t, srgb); }, c = B.maps.color; let r = 0, g = 0, b = 0, n = 0; const L = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; for (let i = 0; i < c.length; i += 68) { r += L(c[i]); g += L(c[i + 1]); b += L(c[i + 2]); n++; } const cv = document.createElement('canvas'); cv.width = cv.height = S; cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(c), S, S), 0, 0);
  return { color: d(c, true), normal: d(B.maps.normal), orm: d(B.maps.orm), m: B.meters[0], avg: [r / n, g / n, b / n], neutral: false, cv };
}
export function tile(id) { const t = cache.get(id); if (t) { t.used = performance.now(); return t; } if (!waiting.has(id)) waiting.set(id, make(id).then(q => { q.used = performance.now(); cache.set(id, q); waiting.delete(id); onTile.f(id); return q; }, e => { console.warn('no tile for', id, e?.message || e); cache.set(id, { none: true, used: 0 }); waiting.delete(id); onTile.f(id); })); return null; }
export const tileReady = id => waiting.get(id) || Promise.resolve(cache.get(id));
// Recolour a tile: keep how light and dark its pattern is, replace its hue
const srgb8 = Uint8Array.from({ length: 4097 }, (_, i) => { const l = i / 4096; return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)); }), lin8 = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
function tinted(T, hex) { T.tints ||= new Map(); let t = T.tints.get(hex); if (t) return t; const s = T.cv.width, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(T.cv, 0, 0); const d = x.getImageData(0, 0, s, s), p = d.data, k = lin(hex), avg = 0.3 * T.avg[0] + 0.59 * T.avg[1] + 0.11 * T.avg[2], w = Math.min(1, avg / 0.02); for (let i = 0; i < p.length; i += 4) { const l = 1 + (Math.min(3.4, (0.3 * lin8[p[i]] + 0.59 * lin8[p[i + 1]] + 0.11 * lin8[p[i + 2]]) / Math.max(avg, 1e-4)) - 1) * w; p[i] = srgb8[Math.min(4096, k[0] * l * 4096 | 0)]; p[i + 1] = srgb8[Math.min(4096, k[1] * l * 4096 | 0)]; p[i + 2] = srgb8[Math.min(4096, k[2] * l * 4096 | 0)]; } x.putImageData(d, 0, 0); t = tex(c, true); T.tints.set(hex, t); if (T.tints.size > 6) { const [a, b] = T.tints.entries().next().value; b.dispose(); T.tints.delete(a); } return t; }
export function trimTiles(keep) { const l = [...cache].filter(([k, t]) => !t.none && !keep.has(k)).sort((a, b) => a[1].used - b[1].used); while (l.length > 14) { const [k, t] = l.shift(); t.color.dispose(); t.tints?.forEach(q => q.dispose()); t.normal.dispose(); t.orm.dispose(); cache.delete(k); } }

export const SLOTS = { seat: 'Seat main', insert: 'Seat inserts', stitch: 'Stitching and piping', shell: 'Seat shells', dash: 'Upper dash', dashL: 'Lower dash', trim: 'Trim', metal: 'Metal parts', wall: 'Door cards and walls', floor: 'Floor', liner: 'Roof lining', pillar: 'Pillars', structure: 'Frames', belt: 'Belts', wheel: 'Wheel and grips', soft: 'Beds and cushions', hard: 'Controls', skin: 'Door skins' };
const FIXED = { gloss: { color: '#060708', metal: 0, rough: 0.08, coat: 1 }, rubber: { color: '#131314', metal: 0, rough: 0.82 }, tint: { color: '#ffffff', metal: 0, rough: 0.42 }, brass: { color: '#d8b25a', metal: 1, rough: 0.28 } };

// ---- light inside the cabin, shared by every material ----
export const U = { uSkyT: { value: null }, uOpenT: { value: null }, uLampT: { value: null }, uOcc: { value: null }, uB0: { value: new THREE.Vector3() }, uB1: { value: new THREE.Vector3(1, 1, 1) }, uCell: { value: 0.05 }, uOpen: { value: 0 }, uLampK: { value: 1 }, uAcc: { value: new THREE.Color(0, 0, 0) }, uAmb: { value: 1 }, uBounce: { value: new THREE.Color(0.5, 0.5, 0.5) }, uHave: { value: 0 }, uInv: { value: new THREE.Matrix4() } };
const HEAD = `
#ifndef CABIN
#define CABIN
precision highp sampler3D;
uniform sampler3D uSkyT, uOpenT, uLampT, uOcc; uniform vec3 uB0, uB1; uniform float uCell, uOpen, uLampK, uAmb, uHave; uniform vec3 uBounce, uAcc; uniform mat4 uInv; varying vec3 vCab;
vec4 cabSH(vec3 q){ vec4 a = texture(uSkyT, q), b = texture(uOpenT, q); vec4 s = mix(a, b, uOpen); float c = s.a * s.a; return vec4((s.rgb * 2.0 - 1.0) * c * 2.0, c); }
#endif
`;
const LIGHT = `
#include <lights_fragment_maps>
if (uHave > 0.5) {
  vec3 cN = normalize(mat3(uInv) * inverseTransformDirection(normal, viewMatrix)), cR = normalize(mat3(uInv) * inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix)), sz = uB1 - uB0;
  vec3 gN = normalize(mat3(uInv) * inverseTransformDirection(nonPerturbedNormal, viewMatrix));
  float o1 = texture(uOcc, (vCab + gN * uCell * 2.3 - uB0) / sz).r, o2 = texture(uOcc, (vCab + gN * uCell * 5.0 - uB0) / sz).r;
  float ao = (1.0 - 0.72 * smoothstep(0.06, 0.8, o1)) * (1.0 - 0.38 * smoothstep(0.05, 0.75, o2));
  vec3 q = (vCab + gN * uCell * 2.6 - uB0) / sz; vec4 sh = cabSH(q); float vis = max(sh.a + dot(sh.rgb, cN), 0.0), opn = 0.62 + 0.3 * cN.y, k = clamp(vis / opn, 0.0, 1.3);
  vec4 lq = texture(uLampT, (vCab + cN * uCell * 3.2 - uB0) / sz); lq = lq * lq * 4.0; vec3 lamp = lq.rgb * uLampK + uAcc * lq.a;
  #if defined( USE_ENVMAP ) && defined( STANDARD )
  iblIrradiance *= k * ao * uAmb; iblIrradiance += (uBounce * (sh.a * 0.55 + 0.035) * uAmb + lamp) * ao * PI;
  float so = clamp((sh.a + dot(sh.rgb, cR) * 1.15) / (0.55 + 0.35 * cR.y + 0.1), 0.0, 1.15) * mix(ao, 1.0, 0.35); radiance *= so * uAmb; radiance += (lamp * 0.8 + uBounce * sh.a * 0.12) * ao;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= so * uAmb; clearcoatRadiance += lamp * 0.5 * ao;
  #endif
  #endif
}
`;
export function hook(m, extra) { m.onBeforeCompile = s => { Object.assign(s.uniforms, U, m.userData.u || {}); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCab; uniform mat4 uInv;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 cw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ncw = instanceMatrix * cw;\n#endif\nvCab = (uInv * modelMatrix * cw).xyz; }'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <lights_fragment_maps>', LIGHT.replace('nonPerturbedNormal', s.fragmentShader.includes('nonPerturbedNormal') ? 'nonPerturbedNormal' : 'nonPerturbedNormal')); if (extra) extra(s); }; m.customProgramCacheKey = () => 'cab' + (m.userData.key || ''); return m; }

const col = new THREE.Color();
// Make a three.js material for a slot. a = { id, tint, scale }
export function slotMaterial(slot, a, rec) {
  const T = a && !FIXED[slot] ? tile(a.id) : null, r = FIXED[slot] || rec || { color: '#777777', metal: 0, rough: 0.7 }, phys = (r.coat || 0) > 0.05 || (r.sheen || 0) > 0.05 || r.film > 0.05, m = phys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial(); m.name = slot + (a ? ':' + a.id : ''); m.vertexColors = slot === 'tint';
  const tint = a?.tint || (T?.neutral ? r.color : null);
  if (T && !T.none) { const rep = (a.scale || 1) / T.m, cl = t => { const c = t.clone(); c.repeat.set(rep, rep); if (a.turn) { c.rotation = Math.PI / 2; } c.needsUpdate = true; return c; }; m.map = cl(tint ? tinted(T, tint) : T.color); m.normalMap = cl(T.normal); m.roughnessMap = m.metalnessMap = m.aoMap = null; const o = cl(T.orm); m.roughnessMap = o; m.metalnessMap = o; m.userData.own = [m.map, m.normalMap, o]; m.roughness = 1; m.metalness = 1; }
  else { m.color.set(tint || r.color); m.roughness = Math.max(0.04, r.rough); m.metalness = r.metal; }
  if (phys) { m.clearcoat = r.coat || 0; m.clearcoatRoughness = r.coatRough || 0.05; m.sheen = Math.min(0.6, r.sheen || 0); m.sheenRoughness = 0.6; if (r.sheen) { m.sheenColor.set(tint || r.color).lerp(new THREE.Color('#fff'), 0.25); } if (r.film > 0.05) { m.iridescence = r.film; m.iridescenceThicknessRange = [r.filmNm * 0.7, r.filmNm * 1.2]; } }
  if (r.glow > 0 && T && !T.none && a.id === 'cabin.starlight') { m.emissiveMap = m.map; m.emissive.set('#dfe8ff'); m.emissiveIntensity = 0; m.userData.star = true; m.userData.key = 'star'; }
  else if (r.glow > 0) { m.emissive.set(r.emit); m.emissiveIntensity = Math.min(1.6, r.glow * 0.5); }
  m.normalScale?.set(1, 1); const isStar = m.userData.star; hook(m, isStar ? s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(0.35, 0.9, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))) * 3.0;'); } : null); return m;
}
export function disposeMat(m) { for (const t of m.userData.own || []) t.dispose(); m.dispose(); }
export function threadTexture() { const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d'); x.clearRect(0, 0, 64, 32); const g = x.createLinearGradient(0, 4, 0, 28); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#e8e8e8'); g.addColorStop(1, '#777'); x.strokeStyle = g; x.lineCap = 'round'; x.lineWidth = 19; x.beginPath(); x.moveTo(17, 18); x.lineTo(47, 14); x.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
