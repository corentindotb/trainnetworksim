// Tracé des lignes qui existent dans la vraie vie : sert d'aimant quand on construit en tenant Ctrl.
import { angDiff, at, chaikin, cumul, hyp, nearestOn, reversed, SegGrid, slice, type Flat } from './geo';
import type { Mode, Region } from './region';

export interface RealPos { e: number; s: number }
interface G { a: number; b: number; pts: Flat; cum: number[]; len: number; mode: Mode }
export class Guide {
  readonly edges: G[]; private adj: number[][]; private grid = new SegGrid<number>(500);
  constructor(r: Region) {
    this.adj = r.real.nodes.map(() => []);
    this.edges = r.real.edges.map((e, i) => { const pts = chaikin(e.pts, r.grand ? 1 : 3), cum = cumul(pts); this.adj[e.a].push(i); if (e.b !== e.a) this.adj[e.b].push(i); this.grid.add(pts, i); return { a: e.a, b: e.b, pts, cum, len: cum[cum.length - 1], mode: e.mode }; });
  }
  /** Point le plus proche sur une ligne réelle, de préférence du même mode. */
  nearest(x: number, y: number, r: number, mode?: Mode): { x: number; y: number; real: RealPos } | null {
    let b: { x: number; y: number; real: RealPos } | null = null, bd = r;
    for (const i of this.grid.near(x, y, r)) { const e = this.edges[i], q = nearestOn(e.pts, x, y), d = q.d * (mode && e.mode !== mode ? 3 : 1); if (d < bd) { bd = d; b = { x: q.x, y: q.y, real: { e: i, s: q.s } }; } }
    return b;
  }
  private head(i: number, n: number) { const e = this.edges[i], d = Math.min(60, e.len / 2), p = at(e.pts, e.cum, e.a === n ? 0 : e.len), q = at(e.pts, e.cum, e.a === n ? d : e.len - d); return Math.atan2(q.y - p.y, q.x - p.x); }
  /** Suit la ligne réelle d'un point à l'autre ; null si le détour serait absurde. */
  between(p: RealPos, q: RealPos): Flat | null {
    const E = this.edges[p.e], F = this.edges[q.e]; if (!E || !F) return null;
    if (p.e === q.e) { if (Math.abs(p.s - q.s) < 1) return null; const s = slice(E.pts, E.cum, Math.min(p.s, q.s), Math.max(p.s, q.s)); return p.s <= q.s ? s : reversed(s); }
    const P = at(E.pts, E.cum, p.s), Q = at(F.pts, F.cum, q.s), max = 2.2 * hyp(P.x - Q.x, P.y - Q.y) + 3000;
    // état : arête parcourue et sens ; un virage trop sec entre deux branches coûte cher
    const best = new Map<number, number>(), prev = new Map<number, number>(), open: [number, number][] = [];
    const push = (k: number, c: number, from: number) => { if (c < max && c < (best.get(k) ?? Infinity)) { best.set(k, c); prev.set(k, from); open.push([c, k]); } };
    push(p.e * 2 + 1, E.len - p.s, -1); push(p.e * 2, p.s, -1); let goal = -1, gc = Infinity;
    while (open.length) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [c, k] = open.splice(m, 1)[0]; if (c >= gc) break; if (c > best.get(k)!) continue;
      const i = k >> 1, e = this.edges[i], n = k & 1 ? e.b : e.a;
      for (const j of this.adj[n]) {
        if (j === i) continue; const f = this.edges[j], turn = Math.abs(angDiff(this.head(j, n), this.head(i, n) + Math.PI)), pen = turn > 1.3 ? 6000 : turn * 40;
        if (j === q.e) { const g = c + pen + (f.a === n ? q.s : f.len - q.s); if (g < gc && g < max) { gc = g; goal = k * 2 + (f.a === n ? 1 : 0); } }
        push(j * 2 + (f.a === n ? 1 : 0), c + pen + f.len, k);
      }
    }
    if (goal < 0) return null; const seq: number[] = []; for (let k = goal >> 1; k !== -1; k = prev.get(k)!) seq.unshift(k);
    const o: Flat = [], add = (z: Flat) => { for (let i = o.length ? 2 : 0; i < z.length; i += 2) o.push(z[i], z[i + 1]); };
    seq.forEach((k, i) => { const e = this.edges[k >> 1], f = !!(k & 1); add(i ? (f ? e.pts : reversed(e.pts)) : f ? slice(e.pts, e.cum, p.s, e.len) : reversed(slice(e.pts, e.cum, 0, p.s))); });
    add(goal & 1 ? slice(F.pts, F.cum, 0, q.s) : reversed(slice(F.pts, F.cum, q.s, F.len))); return o;
  }
}
