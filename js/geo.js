// Geometry kit. Everything is in metres, +Y up, +Z toward the front of the vehicle, +X to its left.
import * as THREE from 'three';
export const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rngOf = seed => { let a = seed >>> 0 || 1; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.pick = l => l[Math.floor(f() * l.length)]; f.range = (a, b) => a + (b - a) * f(); f.chance = p => f() < p; return f; };
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
};
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
// matrix from a position, turns (pitch x, yaw y, roll z, applied yaw first) and a scale
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(P3.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S3.set(sx, sy, sz));
// matrix whose Z axis points along `z` and whose Y axis leans toward `y`
export const look = (p, z, y = [0, 1, 0]) => { const f = V.norm(z); let s = V.cross(y, f); if (V.len(s) < 1e-5) s = V.cross([0, 0, 1], f); s = V.norm(s); const u = V.cross(f, s); return new THREE.Matrix4().set(s[0], u[0], f[0], p[0], s[1], u[1], f[1], p[1], s[2], u[2], f[2], p[2], 0, 0, 0, 1); };

export class Geo { constructor() { this.p = []; this.n = []; this.u = []; this.i = []; } get tris() { return this.i.length / 3; } }
export const join = (...gs) => { const o = new Geo(); for (const g of gs) { const b = o.p.length / 3; for (const v of g.p) o.p.push(v); for (const v of g.n) o.n.push(v); for (const v of g.u) o.u.push(v); for (const v of g.i) o.i.push(v + b); } return o; };

// Surface from f(u, v). Repeating a row or column makes a hard edge there. `cut` splits it along u into several pieces that share smooth normals.
export function grid(nu, nv, f, { wu = false, wv = false, flip = false, cut = null, uv = null } = {}) {
  const W = nu + 1, H = nv + 1, P = new Float64Array(W * H * 3), N = new Float64Array(W * H * 3), bad = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = f(i / nu, j / nv, i, j), o = (j * W + i) * 3; P[o] = q[0]; P[o + 1] = q[1]; P[o + 2] = q[2]; }
  const near = (a, b) => Math.abs(P[a] - P[b]) + Math.abs(P[a + 1] - P[b + 1]) + Math.abs(P[a + 2] - P[b + 2]) < 1e-6;
  const span = (o, a, b) => { let p = a, q = b; if (a !== o && b !== o) { const na = near(o, a), nb = near(o, b); if (na && !nb) p = o; else if (nb && !na) q = o; } return [P[q] - P[p], P[q + 1] - P[p + 1], P[q + 2] - P[p + 2]]; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const o = (j * W + i) * 3, ia = i ? i - 1 : wu ? nu - 1 : 0, ib = i < nu ? i + 1 : wu ? 1 : nu, ja = j ? j - 1 : wv ? nv - 1 : 0, jb = j < nv ? j + 1 : wv ? 1 : nv;
    const a = span(o, (j * W + ia) * 3, (j * W + ib) * 3), b = span(o, (ja * W + i) * 3, (jb * W + i) * 3); let x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; const l = Math.hypot(x, y, z);
    if (l < 1e-14) { bad.push([i, j]); continue; } const k = (flip ? -1 : 1) / l; N[o] = x * k; N[o + 1] = y * k; N[o + 2] = z * k;
  }
  for (const [i, j] of bad) { let x = 0, y = 0, z = 0; const add = (a, b) => { if (a < 0 || b < 0 || a > nu || b > nv) return; const o = (b * W + a) * 3; x += N[o]; y += N[o + 1]; z += N[o + 2]; }; if (j === 0 || j === nv) { const r = j ? j - 1 : 1; for (let a = 0; a < W; a++) add(a, r); } else if (i === 0 || i === nu) { const c = i ? i - 1 : 1; for (let b = 0; b < H; b++) add(c, b); } else { add(i - 1, j); add(i + 1, j); add(i, j - 1); add(i, j + 1); } const l = Math.hypot(x, y, z) || 1, o = (j * W + i) * 3; N[o] = x / l; N[o + 1] = y / l || (l === 1 ? 1 : 0); N[o + 2] = z / l; }
  let U = null, Vv = null;
  if (!uv) { // lengths along the middle row and column, in metres
    U = [0]; Vv = [0]; const jm = nv >> 1, im = Math.floor(nu / 3); for (let i = 1; i < W; i++) { const a = (jm * W + i) * 3, b = a - 3; U.push(U[i - 1] + Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); } for (let j = 1; j < H; j++) { const a = (j * W + im) * 3, b = a - W * 3; Vv.push(Vv[j - 1] + Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); }
  }
  const piece = (a, b) => { const g = new Geo(), w = b - a + 1; for (let j = 0; j < H; j++) for (let i = a; i <= b; i++) { const o = (j * W + i) * 3; g.p.push(P[o], P[o + 1], P[o + 2]); g.n.push(N[o], N[o + 1], N[o + 2]); if (uv) { const q = uv(i / nu, j / nv, i, j); g.u.push(q[0], q[1]); } else g.u.push(U[i], Vv[j]); } for (let j = 0; j < nv; j++) for (let i = 0; i < w - 1; i++) { const p = j * w + i, q = p + 1, r = p + w, s = r + 1; if (flip) g.i.push(p, s, q, p, r, s); else g.i.push(p, q, s, p, s, r); } return g; };
  if (!cut) return piece(0, nu); const o = []; for (let k = 0; k + 1 < cut.length; k++) o.push(piece(cut[k], cut[k + 1])); return o;
}

// Box with rounded edges, centred. s = segments per edge.
export function box(w, h, d, r = 0.006, s = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2) - 1e-6; if (r < 5e-5) { r = 0; s = 0; } const H = [w / 2 - r, h / 2 - r, d / 2 - r], g = new Geo(), L = []; for (let k = 0; k <= s; k++) L.push([-1, s ? Math.tan((k / s - 1) * Math.PI / 4) : -1]); for (let k = 0; k <= s; k++) L.push([1, s ? Math.tan(k / s * Math.PI / 4) : 1]);
  const n = L.length; for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const b = (ax + 1) % 3, c = (ax + 2) % 3, base = g.p.length / 3; for (const [sb, tb] of L) for (const [sc, tc] of L) { const q = [0, 0, 0], t = r ? [0, 0, 0] : null; q[ax] = sg; q[b] = r ? tb : 0; q[c] = r ? tc : 0; const l = Math.hypot(q[0], q[1], q[2]), m = [q[0] / l, q[1] / l, q[2] / l], p = [0, 0, 0]; p[ax] = sg * H[ax] + m[ax] * r; p[b] = sb * H[b] + m[b] * r; p[c] = sc * H[c] + m[c] * r; void t; g.p.push(...p); g.n.push(...m); const uv = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]; g.u.push(uv[0], uv[1]); }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const p = base + i * n + j, q = p + n; if (sg > 0) g.i.push(p, q, q + 1, p, q + 1, p + 1); else g.i.push(p, q + 1, q, p, p + 1, q + 1); }
  } return g;
}

// Turn a profile of [radius, y] around the Y axis. Repeat a point for a hard edge. Goes up the outside.
export const lathe = (pr, n = 20, arc = TAU, a0 = 0) => grid(n, pr.length - 1, (u, v, i, j) => { const a = a0 - u * arc; return [Math.cos(a) * pr[j][0], pr[j][1], Math.sin(a) * pr[j][0]]; }, { wu: arc === TAU });
export const cyl = (r, h, n = 16, b = 0, r2 = r) => lathe(b ? [[0, 0], [r - b, 0], [r - b, 0], [r, b], [r, b], [r2, h - b], [r2, h - b], [r2 - b, h], [r2 - b, h], [0, h]] : [[0, 0], [r, 0], [r, 0], [r2, h], [r2, h], [0, h]], n);
export const ball = (r, n = 14, sy = 1) => lathe(Array.from({ length: n / 2 + 1 | 0 }, (_, k, m = n / 2 | 0) => { const a = -Math.PI / 2 + k / m * Math.PI; return [Math.max(0, Math.cos(a)) * r, Math.sin(a) * r * sy]; }), n);
export const ringTorus = (R, r, n = 28, m = 8, arc = TAU, a0 = 0) => grid(n, m, (u, v) => { const a = a0 + u * arc, b = v * TAU; return [Math.cos(a) * (R + r * Math.cos(b)), Math.sin(a) * (R + r * Math.cos(b)), r * Math.sin(b)]; }, { wu: arc === TAU, wv: true });

// frames along a path, without twist
export function frames(path, closed = false, up = null) {
  const n = path.length, T = path.map((p, i) => V.norm(V.sub(path[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], path[closed ? (i + n - 1) % n : Math.max(i - 1, 0)]))), A = [], B = [];
  if (up) for (let i = 0; i < n; i++) { const u = typeof up === 'function' ? up(i, path[i]) : up; let s = V.cross(u, T[i]); if (V.len(s) < 1e-4) s = A[i - 1] || V.cross([0, 0, 1], T[i]); s = V.norm(s); A.push(s); B.push(V.cross(T[i], s)); }
  else { let a = Math.abs(T[0][1]) < 0.9 ? V.norm(V.cross([0, 1, 0], T[0])) : V.norm(V.cross([1, 0, 0], T[0])); for (let i = 0; i < n; i++) { a = V.norm(V.add(a, T[i], -V.dot(a, T[i]))); A.push(a); B.push(V.cross(T[i], a)); } if (closed) { let tw = Math.atan2(V.dot(V.add(a, T[0], -V.dot(a, T[0])), B[0]), V.dot(a, A[0])); for (let i = 0; i < n; i++) { const g = -tw * i / n, c = Math.cos(g), s = Math.sin(g), a0 = A[i], b0 = B[i]; A[i] = V.add([a0[0] * c, a0[1] * c, a0[2] * c], b0, s); B[i] = V.cross(T[i], A[i]); } } }
  return { T, A, B };
}
// Sweep a 2D profile [side, up] along a path.
export function sweep(path, prof, { closed = false, loop = true, up = null, caps = true, scale = null } = {}) {
  const F = frames(path, closed, up), n = path.length, m = prof.length, nu = loop ? m : m - 1, nv = closed ? n : n - 1;
  const g = grid(nu, nv, (u, v, i, j) => { const q = prof[i % m], k = j % n, s = scale ? scale(k / (n - 1)) : 1; return V.add(V.add(path[k], F.A[k], q[0] * s), F.B[k], q[1] * s); }, { wu: loop, wv: closed, flip: true });
  if (caps && loop && !closed) for (const e of [0, n - 1]) { const b = g.p.length / 3, s = scale ? scale(e ? 1 : 0) : 1, d = e ? 1 : -1; let cx = 0, cy = 0; for (const q of prof) { cx += q[0] / m; cy += q[1] / m; } const put = (x, y) => { g.p.push(...V.add(V.add(path[e], F.A[e], x * s), F.B[e], y * s)); g.n.push(F.T[e][0] * d, F.T[e][1] * d, F.T[e][2] * d); g.u.push(x, y); }; put(cx, cy); for (const q of prof) put(q[0], q[1]); let ar = 0; prof.forEach((q, k) => { const r = prof[(k + 1) % m]; ar += q[0] * r[1] - r[0] * q[1]; }); for (let k = 0; k < m; k++) { const p = b + 1 + k, q = b + 1 + (k + 1) % m; if ((ar > 0) === (e > 0)) g.i.push(b, p, q); else g.i.push(b, q, p); } }
  return g;
}
const RP = {}; export const round = (r, n = 8, ry = r) => (RP[r + ',' + n + ',' + ry] ||= Array.from({ length: n }, (_, k) => { const a = -k / n * TAU; return [Math.cos(a) * r, Math.sin(a) * ry]; }));
export const flatProf = (w, t, r = t * 0.45) => [[-w / 2 + r, t], [-w / 2 + r, t], [w / 2 - r, t], [w / 2 - r, t], [w / 2, t - r], [w / 2, t - r], [w / 2, 0], [w / 2, 0], [-w / 2, 0], [-w / 2, 0], [-w / 2, t - r], [-w / 2, t - r]];
export const tube = (path, r = 0.01, n = 8, o = {}) => sweep(path, round(r, n), o);
// smooth curve through points
export function curve(pts, k = 6, closed = false) { const o = [], n = pts.length, at = i => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)]; for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let s = 0; s < k; s++) { const t = s / k, t2 = t * t, t3 = t2 * t; o.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } if (!closed) o.push(pts[n - 1].slice()); return o; }

// Rounded outline in 2D, counter-clockwise
export function rrect(w, h, r = 0.01, k = 4, cx = 0, cy = 0) { r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5); const o = []; for (const [sx, sy, a] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= k; i++) { const t = (a + i / k * 90) * Math.PI / 180; o.push([cx + sx * (w / 2 - r) + Math.cos(t) * r, cy + sy * (h / 2 - r) + Math.sin(t) * r]); } return o; }
export const circle = (r, n = 20, cx = 0, cy = 0) => Array.from({ length: n }, (_, k) => [cx + Math.cos(k / n * TAU) * r, cy + Math.sin(k / n * TAU) * r]);
export function inset(p, d) { const n = p.length; return p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], e = [q[0] - a[0], q[1] - a[1]], f = [b[0] - q[0], b[1] - q[1]], le = Math.hypot(...e) || 1, lf = Math.hypot(...f) || 1, n1 = [-e[1] / le, e[0] / le], n2 = [-f[1] / lf, f[0] / lf]; let m = [n1[0] + n2[0], n1[1] + n2[1]]; const l = Math.hypot(...m) || 1, c = Math.max(0.35, (m[0] * n1[0] + m[1] * n1[1]) / l); return [q[0] + m[0] / l * d / c, q[1] + m[1] / l * d / c]; }); }
const v2 = p => p.map(q => new THREE.Vector2(q[0], q[1]));
// Flat plate from an outline (counter-clockwise), front face at z = depth, with a small bevel and real holes.
export function prism(outline, depth, { bevel = 0.0015, holes = [], back = true } = {}) {
  const g = new Geo(), rings = [outline, ...holes.map(h => [...h].reverse())], b = Math.min(bevel, depth / 2);
  const cap = (z, s, ins) => { const R = rings.map(r => ins ? inset(r, ins) : r), t = THREE.ShapeUtils.triangulateShape(v2(R[0]), R.slice(1).map(v2)), o = g.p.length / 3; for (const r of R) for (const q of r) { g.p.push(q[0], q[1], z); g.n.push(0, 0, s); g.u.push(q[0], q[1]); } for (const f of t) s > 0 ? g.i.push(o + f[0], o + f[1], o + f[2]) : g.i.push(o + f[0], o + f[2], o + f[1]); };
  cap(depth, 1, b); if (back) cap(0, -1, 0);
  for (const r of rings) { const n = r.length, R2 = b ? inset(r, b) : r, en = r.map((q, i) => { const c = r[(i + 1) % n], l = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1; return [(c[1] - q[1]) / l, -(c[0] - q[0]) / l]; }); let len = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = r[i], c = r[j], e = en[i], pr = en[(i + n - 1) % n], nx = en[j], soft = (x, y) => (x[0] * y[0] + x[1] * y[1] > 0.8 ? V.norm([x[0] + y[0], x[1] + y[1], 0]) : [x[0], x[1], 0]), na = soft(e, pr), nc = soft(e, nx), l = Math.hypot(c[0] - a[0], c[1] - a[1]); let o = g.p.length / 3;
      g.p.push(a[0], a[1], 0, c[0], c[1], 0, c[0], c[1], depth - b, a[0], a[1], depth - b); g.n.push(...na, ...nc, ...nc, ...na); g.u.push(len, 0, len + l, 0, len + l, depth, len, depth); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
      if (b) { o += 4; const k = Math.SQRT1_2, A = R2[i], C = R2[j]; g.p.push(a[0], a[1], depth - b, c[0], c[1], depth - b, C[0], C[1], depth, A[0], A[1], depth); for (const q of [na, nc, nc, na]) g.n.push(q[0] * k, q[1] * k, k); g.u.push(len, depth, len + l, depth, len + l, depth + b, len, depth + b); g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); } len += l; } }
  return g;
}
export const plate = (w, h, d = 0.004, r = 0.006, o = {}) => prism(rrect(w, h, r, o.k || 3), d, o);
// Soft pillow: a rounded slab that swells in the middle
export const pillow = (w, h, d, { r = 0.3, puff = 1, nu = 14, nv = 12 } = {}) => { const e = t => Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.6)); return grid(nu * 2, nv, (u, v) => { const a = u * TAU, b = (v - 0.5) * Math.PI, cb = Math.cos(b), sb = Math.sin(b), p = r, q = x => Math.sign(x) * Math.pow(Math.abs(x), p); void e; return [w / 2 * q(Math.cos(a)) * Math.pow(Math.max(cb, 0), p), h / 2 * q(Math.sin(a)) * Math.pow(Math.max(cb, 0), p), d / 2 * Math.sign(sb) * Math.pow(Math.abs(sb), 0.75) * puff]; }, { wu: true }); };
