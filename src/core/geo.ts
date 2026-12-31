// Géométrie : tout le jeu travaille en mètres locaux (x vers l'est, y vers le nord)
// obtenus par Mercator remis à l'échelle au centre de la région, ce qui colle
// exactement au fond de carte et reste juste à ~1 % près en distance.
export type Pt = [number, number];
export type Flat = number[]; // x0,y0,x1,y1…

const R = 6378137;
export class Projection {
  readonly c: number; readonly x0: number; readonly y0: number;
  constructor(readonly lon: number, readonly lat: number) {
    this.c = Math.cos((lat * Math.PI) / 180);
    this.x0 = (R * lon * Math.PI) / 180;
    this.y0 = Projection.my(lat);
  }
  static my(lat: number) { return R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)); }
  fwd(lon: number, lat: number): Pt {
    return [((R * lon * Math.PI) / 180 - this.x0) * this.c, (Projection.my(lat) - this.y0) * this.c];
  }
  inv(x: number, y: number): Pt {
    const mx = x / this.c + this.x0, my = y / this.c + this.y0;
    return [(mx / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(my / R)) - Math.PI / 2) * (180 / Math.PI)];
  }
}

export const hyp = (dx: number, dy: number) => Math.sqrt(dx * dx + dy * dy);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function cumul(p: Flat): number[] {
  const c = [0];
  for (let i = 2; i < p.length; i += 2) c.push(c[c.length - 1] + hyp(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  return c;
}
export const flatLen = (p: Flat) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += hyp(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };

/** Position et cap (radians) à l'abscisse s d'une polyligne. */
export function at(p: Flat, c: number[], s: number): { x: number; y: number; a: number } {
  let lo = 0, hi = c.length - 1;
  s = clamp(s, 0, c[hi]);
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const d = c[hi] - c[lo] || 1, t = (s - c[lo]) / d;
  const x0 = p[lo * 2], y0 = p[lo * 2 + 1], x1 = p[hi * 2], y1 = p[hi * 2 + 1];
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, a: Math.atan2(y1 - y0, x1 - x0) };
}

export function nearestOn(p: Flat, x: number, y: number): { d: number; s: number; x: number; y: number } {
  let best = { d: Infinity, s: 0, x: 0, y: 0 }, acc = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const t = l2 ? clamp(((x - p[i]) * dx + (y - p[i + 1]) * dy) / l2, 0, 1) : 0;
    const qx = p[i] + dx * t, qy = p[i + 1] + dy * t, d = hyp(x - qx, y - qy);
    if (d < best.d) best = { d, s: acc + l * t, x: qx, y: qy };
    acc += l;
  }
  return best;
}

/** Sous-polyligne entre deux abscisses. */
export function slice(p: Flat, c: number[], s0: number, s1: number): Flat {
  const a = at(p, c, s0), b = at(p, c, s1), o = [a.x, a.y];
  for (let i = 0; i < c.length; i++) if (c[i] > s0 + 0.01 && c[i] < s1 - 0.01) o.push(p[i * 2], p[i * 2 + 1]);
  o.push(b.x, b.y);
  return o;
}
export function reversed(p: Flat): Flat { const o: Flat = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; }

export function simplify(p: Flat, tol: number): Flat {
  const n = p.length / 2; if (n < 3) return p.slice();
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const st: [number, number][] = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop()!; let m = -1, md = tol;
    const ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, l = hyp(dx, dy);
    for (let i = a + 1; i < b; i++) {
      const ex = p[i * 2] - ax, ey = p[i * 2 + 1] - ay;
      const d = l < 1e-6 ? hyp(ex, ey) : Math.abs(dx * ey - dy * ex) / l;
      if (d > md) { md = d; m = i; }
    }
    if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); }
  }
  const o: Flat = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]);
  return o;
}

/** Rééchantillonne à pas régulier. */
export function resample(p: Flat, step: number): Flat {
  const c = cumul(p), L = c[c.length - 1], n = Math.max(1, Math.round(L / step)), o: Flat = [];
  for (let i = 0; i <= n; i++) { const q = at(p, c, (L * i) / n); o.push(q.x, q.y); }
  return o;
}

/** Rayon de courbure du cercle passant par trois points. */
export function radius3(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const cr = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  if (cr < 1e-6) return 1e9;
  return (hyp(bx - ax, by - ay) * hyp(cx - bx, cy - by) * hyp(cx - ax, cy - ay)) / (2 * cr);
}
export const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/** Index spatial à cases, pour chercher des segments proches. */
export class SegGrid<T> {
  private m = new Map<number, T[]>();
  constructor(readonly cell: number) {}
  private k(i: number, j: number) { return (i + 5000) * 10007 + (j + 5000); }
  add(p: Flat, v: T) {
    const seen = new Set<number>();
    for (let i = 0; i + 3 < p.length; i += 2) {
      const l = hyp(p[i + 2] - p[i], p[i + 3] - p[i + 1]), n = Math.max(1, Math.ceil(l / (this.cell * 0.5)));
      for (let q = 0; q <= n; q++) {
        const k = this.k(Math.floor((p[i] + ((p[i + 2] - p[i]) * q) / n) / this.cell), Math.floor((p[i + 1] + ((p[i + 3] - p[i + 1]) * q) / n) / this.cell));
        if (!seen.has(k)) { seen.add(k); const a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); }
      }
    }
  }
  near(x: number, y: number, r: number): Set<T> {
    const o = new Set<T>(), a = Math.ceil(r / this.cell), i0 = Math.floor(x / this.cell), j0 = Math.floor(y / this.cell);
    for (let i = i0 - a; i <= i0 + a; i++) for (let j = j0 - a; j <= j0 + a; j++) for (const v of this.m.get(this.k(i, j)) ?? []) o.add(v);
    return o;
  }
}

/** Arrondit les angles (Chaikin) en gardant les extrémités. */
export function chaikin(p: Flat, it: number): Flat {
  for (let k = 0; k < it && p.length > 4; k++) {
    const o: Flat = [p[0], p[1]];
    for (let i = 0; i + 3 < p.length; i += 2) { const a = i ? 0.25 : 0, b = i + 4 < p.length ? 0.75 : 1; if (a) o.push(p[i] + (p[i + 2] - p[i]) * a, p[i + 1] + (p[i + 3] - p[i + 1]) * a); if (b < 1) o.push(p[i] + (p[i + 2] - p[i]) * b, p[i + 1] + (p[i + 3] - p[i + 1]) * b); }
    o.push(p[p.length - 2], p[p.length - 1]); p = o;
  }
  return p;
}
