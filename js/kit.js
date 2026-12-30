// Collects geometry into nodes. A node is one moving piece (or one fixed side of the cabin); inside it, geometry is grouped by material slot.
import * as THREE from 'three';
import { Geo, M, box, plate, prism, rrect, cyl, grid } from './geo.js';
const I = new THREE.Matrix4(), t3 = new THREE.Matrix3(), WHITE = [1, 1, 1];
const hex = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
export const SIDES = ['L', 'R', 'T', 'F', 'K', 'B'];

export class Node {
  constructor(name, o = {}) { this.name = name; this.label = o.label || name; this.side = o.side || 'B'; this.parent = o.parent || null; this.local = o.m ? o.m.clone() : new THREE.Matrix4(); this.acts = o.acts || null; this.role = o.role || ''; this.v = o.v || 0; this.want = this.v; this.speed = o.speed || 3; this.tap = o.tap !== false; this.steps = o.steps || 1; this.group = o.group || ''; this.buf = new Map(); }
  world() { return this.parent ? this.parent.world().multiply(this.local) : this.local.clone(); }
}
export class Pen {
  constructor(kit, node, m = I) { this.kit = kit; this.node = node; this.m = m; }
  sub(m) { return new Pen(this.kit, this.node, this.m.clone().multiply(m)); }
  at(...a) { return this.sub(M(...a)); }
  world() { return this.node.world().multiply(this.m); }
  add(slot, g, m = null, col = null) {
    if (!g) return this; if (Array.isArray(g)) { g.forEach(q => this.add(slot, q, m, col)); return this; }
    let b = this.node.buf.get(slot); if (!b) { b = new Geo(); if (slot === 'tint') b.c = []; this.node.buf.set(slot, b); }
    const X = m ? this.m.clone().multiply(m) : this.m, e = X.elements, o = b.p.length / 3, neg = X.determinant() < 0; t3.getNormalMatrix(X); const n = t3.elements, P = g.p, N = g.n;
    for (let k = 0; k < P.length; k += 3) { const x = P[k], y = P[k + 1], z = P[k + 2], a = N[k], c = N[k + 1], d = N[k + 2]; b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); let nx = n[0] * a + n[3] * c + n[6] * d, ny = n[1] * a + n[4] * c + n[7] * d, nz = n[2] * a + n[5] * c + n[8] * d; const l = Math.hypot(nx, ny, nz) || 1; b.n.push(nx / l, ny / l, nz / l); }
    for (const v of g.u) b.u.push(v); if (b.c) { const c = col ? hex(col) : WHITE; for (let k = 0; k < P.length; k += 3) b.c.push(c[0], c[1], c[2]); }
    const T = g.i; if (neg) for (let k = 0; k < T.length; k += 3) b.i.push(T[k] + o, T[k + 2] + o, T[k + 1] + o); else for (const v of T) b.i.push(v + o); return this;
  }
  // New moving piece with its pivot at m. With keep, geometry is still given in this pen's own coordinates.
  node_(name, m, o = {}) { const n = new Node(name, { side: this.node.side, ...o, parent: this.node.fixed ? null : this.node, m: this.node.fixed ? this.world().multiply(m) : this.m.clone().multiply(m) }); this.kit.nodes.push(n); return new Pen(this.kit, n, o.keep ? m.clone().invert() : I); }
  zone(label, act, w, h, d, m = I) { this.kit.zones.push({ label, act, node: this.node, m: this.m.clone().multiply(m), inv: null, half: [w / 2, h / 2, d / 2] }); return this; }
  // Small switch drawn as an instance: toggle, push, knob, breaker, rocker
  sw(type, m, o = {}) { this.kit.sw.push({ type, node: this.node, m: this.m.clone().multiply(m), v: o.v || 0, c: o.c || '#ffffff', label: o.label || '', fn: o.fn || '' }); return this; }
  // Lit display. The picture is packed into one shared atlas afterwards.
  screen(w, h, kind, o = {}, m = null) { const id = this.kit.screens.length, n = o.bend ? 10 : 1, g = grid(n, 1, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, o.bend ? (u - 0.5) ** 2 * 4 * o.bend : 0]); if (o.round) { const c = new Geo(); c.p.push(0, 0, 0); c.n.push(0, 0, 1); c.u.push(0.5, 0.5); for (let k = 0; k <= 28; k++) { const a = k / 28 * Math.PI * 2; c.p.push(Math.cos(a) * w / 2, Math.sin(a) * h / 2, 0); c.n.push(0, 0, 1); c.u.push(0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2); if (k) c.i.push(0, k, k + 1); } g.p = c.p; g.n = c.n; g.u = c.u; g.i = c.i; } else { const U = g.u, W = U.length / 2; for (let k = 0; k < W; k++) { U[k * 2] = (k % (n + 1)) / n; U[k * 2 + 1] = k > n ? 1 : 0; } }
    const slot = o.holo ? 'holo' : 'screen', b = this.node.buf.get(slot), start = b ? b.u.length / 2 : 0; this.add(slot, g, m); const X = m ? this.m.clone().multiply(m) : this.m.clone(); this.kit.screens.push({ id, kind, w, h, node: this.node, slot, start, count: g.u.length / 2, o, m: X, page: o.page || 0 }); return this; }
  // screen with a glossy bezel
  panel(w, h, kind, o = {}, m = null) { const p = m ? this.sub(m) : this, b = o.bezel ?? 0.008; p.add(o.frame || 'gloss', plate(w + b * 2, h + b * 2, o.t || 0.012, Math.min(0.01, b * 1.4)), M(0, 0, -(o.t || 0.012) - 0.0006)); return p.screen(w, h, kind, o); }
  lamp(p, c, power, size = 0.05) { this.kit.lamps.push({ p, c, power, size, node: this.node, m: this.m.clone() }); return this; }
}
export class Kit {
  constructor(q = 1) { this.q = q; this.nodes = []; this.zones = []; this.sw = []; this.screens = []; this.lamps = []; this.eyes = []; this.notes = []; this.count = {}; this.S = {}; for (const s of SIDES) { const n = new Node('Cabin_' + s, { side: s, tap: false }); n.fixed = true; this.nodes.push(n); this.S[s] = new Pen(this, n); } }
  seg(n, min = 3) { return Math.max(min, Math.round(n * this.q)); }
  eye(name, p, dir = [0, -0.08, 1], o = {}) { this.eyes.push({ name, p, dir, ...o }); }
  tally(k, n = 1) { this.count[k] = (this.count[k] || 0) + n; }
}
void box; void prism; void rrect; void cyl;
