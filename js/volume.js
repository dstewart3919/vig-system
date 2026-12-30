// The cabin volume: cross-sections along the length, joined by smooth curves. Every part of an interior is placed by measuring this.
// A station is [t, floor, roof, half width at the floor, half width at the belt, half width at the roof]; t runs from 0 (front) to 1 (rear).
import { clamp, lerp } from './geo.js';
const bez = (a, b, c, t) => { const s = 1 - t; return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]]; };
const toward = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) / l * d, a[1] + (b[1] - a[1]) / l * d]; };
export const REG = ['floor', 'lower', 'upper', 'roof'];
export class Volume {
  constructor(v) { this.v = v; this.L = v.L; this.st = [...v.st].sort((a, b) => a[0] - b[0]); const n = this.st.length; this.slope = []; for (let k = 1; k < 6; k++) { const d = []; for (let i = 0; i < n - 1; i++) d.push((this.st[i + 1][k] - this.st[i][k]) / Math.max(1e-6, this.st[i + 1][0] - this.st[i][0])); const m = []; for (let i = 0; i < n; i++) { if (i === 0) m.push(d[0]); else if (i === n - 1) m.push(d[n - 2]); else m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); } this.slope[k] = m; } this.cache = new Map(); }
  z(t) { return this.L / 2 - t * this.L; } t(z) { return clamp((this.L / 2 - z) / this.L); }
  prop(k, t) { const S = this.st, n = S.length; if (t <= S[0][0]) return S[0][k]; if (t >= S[n - 1][0]) return S[n - 1][k]; let i = 0; while (t > S[i + 1][0]) i++; const h = S[i + 1][0] - S[i][0], s = (t - S[i][0]) / h, a = S[i][k], b = S[i + 1][k], m = this.slope[k], s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * b + (s3 - s2) * h * m[i + 1]; }
  dims(t) { const y0 = this.prop(1, t), y1 = Math.max(y0 + 0.12, this.prop(2, t)), v = this.v, crown = Math.min(v.crown, (y1 - y0) * 0.3), yR = y1 - crown, yb = clamp(lerp(v.belt[0], v.belt[1], t), y0 + 0.06, y0 + (yR - y0) * 0.93); return { y0, y1, yR, yb, wf: Math.max(0.08, this.prop(3, t)), wb: Math.max(0.1, this.prop(4, t)), wr: Math.max(0.05, this.prop(5, t)) }; }
  ring(t) {
    const key = Math.round(t * 2e4); let r = this.cache.get(key); if (r) return r; const d = this.dims(t), v = this.v, A = [0, d.y0], F = [d.wf, d.y0], B = [d.wb, d.yb], R = [d.wr, d.yR], ds = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const lo = ds(F, B), up = ds(B, R), cf = Math.min(v.rf, lo * 0.45, d.wf * 0.6), cb = Math.min(lo, up) * 0.48 * v.rb, cr = Math.min(up * (1 - 0.48 * v.rb), d.wr) * 0.96 * v.rr + 0.004; const N = 10, half = (a, b, c, f, g) => Array.from({ length: N + 1 }, (_, k) => bez(a, b, c, lerp(f, g, k / N)));
    const f0 = toward(F, A, cf), f1 = toward(F, B, cf), b0 = toward(B, F, cb), b1 = toward(B, R, cb), r0 = toward(R, B, cr), r1 = [Math.max(0, d.wr - cr), d.yR], arch = x => d.yR + (d.y1 - d.yR) * (1 - (x / d.wr) ** 2);
    const lift = q => [q[0], q[1] + (q[1] > d.yb ? (d.y1 - d.yR) * Math.max(0, 1 - (q[0] / d.wr) ** 2) * clamp((q[1] - d.yb) / Math.max(1e-3, d.yR - d.yb)) : 0)];
    const lower = [...half(f0, F, f1, 0.5, 1), ...half(b0, B, b1, 0, 0.5)], upper = [...half(b0, B, b1, 0.5, 1), ...half(r0, R, r1, 0, 0.5).map(lift)], roofH = half(r0, R, r1, 0.5, 1).map(lift); for (let k = 1; k <= 8; k++) { const x = r1[0] * (1 - k / 8); roofH.push([x, arch(x)]); }
    const mir = p => p.map(q => [-q[0], q[1]]).reverse(), fl = half(f0, F, f1, 0.5, 0); const floor = [...fl, ...mir(fl)], roof = [...roofH, ...mir(roofH)];
    const len = p => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return s; }; r = { d, lower, upper, roof, floor, wall: [...lower, ...upper, ...roofH] }; r.s = { lower: len(lower), upper: len(upper), roof: len(roof), floor: len(floor) }; if (this.cache.size > 1500) this.cache.clear(); this.cache.set(key, r); return r;
  }
  // point on the liner. v runs up the walls, and from left to right across the roof and floor
  pt(reg, t, v, sd = 1) { const r = this.ring(t), p = r[reg], s = r.s[reg], T = clamp(v) * s[s.length - 1]; let i = 1; while (i < s.length - 1 && s[i] < T) i++; const k = clamp((T - s[i - 1]) / Math.max(1e-9, s[i] - s[i - 1])); return [lerp(p[i - 1][0], p[i][0], k) * sd, lerp(p[i - 1][1], p[i][1], k), this.z(t)]; }
  size(reg, t) { const s = this.ring(t).s[reg]; return s[s.length - 1]; }
  // normal of the liner, pointing into the cabin
  nrm(reg, t, v, sd = 1) { const e = 0.004, a = this.pt(reg, clamp(t - e), v, sd), b = this.pt(reg, clamp(t + e), v, sd), c = this.pt(reg, t, clamp(v - 0.01), sd), d = this.pt(reg, t, clamp(v + 0.01), sd), p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n) || 1, m = this.pt(reg, t, v, sd), o = this.dims(t), cy = (o.y0 + o.y1) / 2, k = (reg === 'roof' ? -1 : reg === 'floor' ? 1 : 0) * n[1] + (reg === 'lower' || reg === 'upper' ? -m[0] * n[0] : 0) + 1e-6 * (cy - m[1]) * n[1] < 0 ? -1 : 1; return [n[0] / l * k, n[1] / l * k, n[2] / l * k]; }
  halfW(z, y) { const w = this.ring(this.t(z)).wall; if (y <= w[0][1]) return w[0][0]; let best = 0; for (let i = 1; i < w.length; i++) if (w[i][1] >= y && w[i - 1][1] <= y) { const k = (y - w[i - 1][1]) / Math.max(1e-6, w[i][1] - w[i - 1][1]); best = Math.max(best, lerp(w[i - 1][0], w[i][0], k)); } return best; }
  roofY(z, x = 0) { const w = this.ring(this.t(z)).wall; x = Math.abs(x); let y = w[w.length - 1][1]; for (let i = w.length - 1; i > 0; i--) { if (w[i][0] <= x && w[i - 1][0] >= x) return lerp(w[i][1], w[i - 1][1], (x - w[i][0]) / Math.max(1e-6, w[i - 1][0] - w[i][0])); } return Math.min(y, w[0][1]); }
  floorY(z) { return this.dims(this.t(z)).y0; }
  // narrowest half width over a box
  clearW(z0, z1, y0, y1) { let m = 9; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) m = Math.min(m, this.halfW(lerp(z0, z1, i / 4), lerp(y0, y1, j / 4))); return m; }
  clearH(z0, z1, x = 0) { let m = 9; for (let i = 0; i <= 5; i++) m = Math.min(m, this.roofY(lerp(z0, z1, i / 5), x)); return m; }
  floorTop(z0, z1) { let m = -9; for (let i = 0; i <= 5; i++) m = Math.max(m, this.floorY(lerp(z0, z1, i / 5))); return m; }
  peak() { let m = 0; for (let i = 0; i <= 40; i++) m = Math.max(m, this.prop(2, i / 40)); return m; }
  // first and last t where the roof has reached this share of its full height
  rise(f = 0.93) { const p = this.peak(); let a = 0, b = 1; const lvl = t => (this.prop(2, t) - this.dims(0).y0 * 0) / p; while (a < 1 && lvl(a) < f) a += 0.004; while (b > 0 && lvl(b) < f) b -= 0.004; return [a, b]; }
  cubic() { let v = 0; for (let i = 0; i < 60; i++) { const r = this.ring((i + 0.5) / 60).wall; for (let k = 1; k < r.length; k++) v += (r[k][0] + r[k - 1][0]) * (r[k][1] - r[k - 1][1]) * this.L / 60; } return Math.abs(v); }
  bounds() { let w = 0, a = 9, b = 0; for (let i = 0; i <= 30; i++) { const d = this.dims(i / 30); w = Math.max(w, d.wf, d.wb, d.wr); a = Math.min(a, d.y0); b = Math.max(b, d.y1); } return { w, y0: a, y1: b, z0: -this.L / 2, z1: this.L / 2 }; }
}
