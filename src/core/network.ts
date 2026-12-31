// Le réseau construit : nœuds, arêtes (voies), gares ; tracé assisté, coûts, découpe.
import { KINDS, STATION, type TrackKind } from './catalog';
import { angDiff, at, chaikin, clamp, cumul, hyp, nearestOn, radius3, reversed, SegGrid, slice, type Flat } from './geo';
import type { Mode, Region } from './region';
import { nameAt } from './importer';

export interface TNode { id: number; x: number; y: number; st: number }
export type Seg<T> = [number, number, T];
export type Struct = 'pont' | 'tunnel';
export interface TEdge {
  id: number; a: number; b: number; pts: Flat; cum: number[]; len: number;
  kind: TrackKind; tracks: number; elec: boolean; sig: number; // sig 2 : cantons raccourcis
  speeds: Seg<number>[]; struct: Seg<Struct>[]; imported: boolean;
}
export interface Station { id: number; name: string; node: number; platforms: number; len: number; mode: Mode; x: number; y: number }
export type Snap = { t: 'node'; id: number } | { t: 'edge'; id: number; s: number };
export interface Anchor { x: number; y: number; snap: Snap | null }
export type Level = 'auto' | 'tunnel' | 'viaduc';
export interface TrackOpts { kind: TrackKind; tracks: number; elec: boolean; level: Level }
export interface Plan {
  runs: { pts: Flat; cum: number[]; len: number; speeds: Seg<number>[]; struct: Seg<Struct>[]; from: Anchor; to: Anchor }[];
  opts: TrackOpts; len: number; cost: number; land: number; vmin: number; vavg: number; rmin: number; bridge: number; tunnel: number; error: string | null;
}

export const blockLen = (e: TEdge) => KINDS[e.kind].block / (e.sig === 2 ? 2.5 : 1);
export const blockCount = (e: TEdge) => Math.max(1, Math.round(e.len / blockLen(e)));

function cut<T>(segs: Seg<T>[], a: number, b: number): Seg<T>[] {
  const o: Seg<T>[] = [];
  for (const [s, t, v] of segs) { const x = Math.max(s, a), y = Math.min(t, b); if (y > x + 0.01) o.push([x - a, y - a, v]); }
  return o;
}

export class Terrain {
  static readonly CELL = 25;
  readonly n: number; readonly water: Uint8Array;
  constructor(readonly r: Region) {
    this.n = Math.ceil((2 * r.half) / Terrain.CELL); this.water = new Uint8Array(this.n * this.n);
    for (const p of r.water) this.fill(p);
    for (const l of r.rivers) for (let i = 0; i + 3 < l.length; i += 2) {
      const k = Math.ceil(hyp(l[i + 2] - l[i], l[i + 3] - l[i + 1]) / 15);
      for (let q = 0; q <= k; q++) this.set(l[i] + ((l[i + 2] - l[i]) * q) / (k || 1), l[i + 1] + ((l[i + 3] - l[i + 1]) * q) / (k || 1));
    }
  }
  private set(x: number, y: number) { const i = Math.floor((x + this.r.half) / 25), j = Math.floor((y + this.r.half) / 25); if (i >= 0 && j >= 0 && i < this.n && j < this.n) this.water[j * this.n + i] = 1; }
  private fill(rings: Flat[]) {
    const H = this.r.half, C = Terrain.CELL; let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < rings[0].length; i += 2) { y0 = Math.min(y0, rings[0][i]); y1 = Math.max(y1, rings[0][i]); }
    for (let j = Math.max(0, Math.floor((y0 + H) / C)); j <= Math.min(this.n - 1, Math.floor((y1 + H) / C)); j++) {
      const y = (j + 0.5) * C - H, xs: number[] = [];
      for (const r of rings) for (let i = 0; i + 3 < r.length; i += 2) if (r[i + 1] > y !== r[i + 3] > y) xs.push(r[i] + ((y - r[i + 1]) / (r[i + 3] - r[i + 1])) * (r[i + 2] - r[i]));
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.round((xs[k] + H) / C)); i < Math.min(this.n, Math.round((xs[k + 1] + H) / C)); i++) this.water[j * this.n + i] = 1;
    }
  }
  isWater(x: number, y: number) { const i = Math.floor((x + this.r.half) / 25), j = Math.floor((y + this.r.half) / 25); return i >= 0 && j >= 0 && i < this.n && j < this.n && this.water[j * this.n + i] === 1; }
  /** Densité en habitants/km². */
  dens(x: number, y: number) {
    const M = this.r.densN, c = (2 * this.r.half) / M, j = Math.floor((x + this.r.half) / c), i = Math.floor((this.r.half - y) / c);
    return i < 0 || j < 0 || i >= M || j >= M ? 0 : (this.r.dens[i * M + j] / (c * c)) * 1e6;
  }
}

export class Network {
  nodes = new Map<number, TNode>(); edges = new Map<number, TEdge>(); stations = new Map<number, Station>();
  adj = new Map<number, number[]>(); private next = 1; rev = 0;
  private grid = new SegGrid<number>(400);
  constructor(readonly terrain: Terrain) {}

  touch() {
    this.rev++; this.adj.clear(); this.grid = new SegGrid(400);
    for (const n of this.nodes.keys()) this.adj.set(n, []);
    for (const e of this.edges.values()) { this.adj.get(e.a)!.push(e.id); if (e.b !== e.a) this.adj.get(e.b)!.push(e.id); this.grid.add(e.pts, e.id); }
  }
  private node(x: number, y: number): TNode { const n = { id: this.next++, x, y, st: 0 }; this.nodes.set(n.id, n); return n; }
  private edge(a: number, b: number, pts: Flat, o: Omit<TEdge, 'id' | 'a' | 'b' | 'pts' | 'cum' | 'len'>): TEdge {
    const cum = cumul(pts), e: TEdge = { ...o, id: this.next++, a, b, pts, cum, len: cum[cum.length - 1] };
    this.edges.set(e.id, e); return e;
  }

  importReal(r: Region) {
    const ids = r.real.nodes.map(([x, y]) => this.node(x, y).id);
    for (const e of r.real.edges) {
      const kind: TrackKind = e.mode === 'rail' ? (e.v >= 250 ? 'hsl' : 'rail') : e.mode;
      const n = this.edge(ids[e.a], ids[e.b], chaikin(e.pts, 3), { kind, tracks: e.tracks, elec: true, sig: 1, speeds: [], struct: [], imported: true });
      n.speeds = [[0, n.len, e.v]];
      if (e.mode !== 'tram') n.struct = this.bridges(n.pts, n.cum);
      if (e.mode === 'metro') n.struct = [[0, n.len, 'tunnel']];
    }
    const dbl = new Set(r.real.edges.filter((e) => e.tracks === 2).flatMap((e) => [e.a, e.b]));
    for (const s of r.real.stations) this.mkStation(ids[s.node], s.name, s.mode, Math.max(s.platforms, dbl.has(s.node) ? 2 : 1), s.mode === 'rail' ? (s.platforms > 3 ? 400 : 220) : STATION[s.mode].len);
    this.touch();
  }
  private mkStation(node: number, name: string, mode: Mode, platforms: number, len: number): Station {
    const n = this.nodes.get(node)!, s: Station = { id: this.next++, name, node, platforms, len, mode, x: n.x, y: n.y };
    this.stations.set(s.id, s); n.st = s.id; return s;
  }

  /** Accroche le curseur à un nœud, une gare ou une voie. */
  snap(x: number, y: number, r: number, mode?: Mode): Anchor {
    let best: Anchor = { x, y, snap: null }, bd = r;
    for (const n of this.nodes.values()) {
      const d = hyp(n.x - x, n.y - y) * (n.st ? 0.6 : 0.9); if (d >= bd) continue;
      if (mode && !this.nodeMode(n.id, mode)) continue;
      bd = d; best = { x: n.x, y: n.y, snap: { t: 'node', id: n.id } };
    }
    if (best.snap) return best;
    for (const id of this.grid.near(x, y, r)) {
      const e = this.edges.get(id)!; if (mode && KINDS[e.kind].mode !== mode) continue;
      const q = nearestOn(e.pts, x, y); if (q.d < bd) { bd = q.d; best = { x: q.x, y: q.y, snap: { t: 'edge', id, s: q.s } }; }
    }
    return best;
  }
  private nodeMode(n: number, mode: Mode) {
    const st = this.nodes.get(n)!.st, a = this.adj.get(n) ?? [];
    // tram et train peuvent se raccorder (tram-train), le métro reste à part
    const c = (m: Mode) => m === mode || (m !== 'metro' && mode !== 'metro');
    return st ? c(this.stations.get(st)!.mode) : a.every((e) => c(KINDS[this.edges.get(e)!.kind].mode));
  }

  /** Cap de départ (radians) d'une arête depuis un nœud. */
  heading(e: TEdge, n: number): number {
    const d = Math.min(e.len * 0.5, e.kind === 'tram' ? 25 : e.kind === 'metro' ? 60 : 130), N = this.nodes.get(n)!;
    const q = at(e.pts, e.cum, e.a === n ? d : e.len - d); return Math.atan2(q.y - N.y, q.x - N.x);
  }
  /** Le passage direct (sans rebroussement) est-il possible de e vers f au nœud n ? */
  smooth(e: TEdge, f: TEdge, n: number) {
    if (e === f) return false; const dev = (x: TEdge, y: TEdge) => Math.abs(angDiff(this.heading(y, n), this.heading(x, n) + Math.PI));
    const d = dev(e, f), lim = e.kind === 'tram' || f.kind === 'tram' ? 2.5 : e.imported && f.imported ? 1.57 : 1.15; if (d < lim) return true;
    // Bifurcations importées : la squelettisation fausse les angles, mais une branche mène toujours quelque part.
    if (!e.imported || !f.imported || d > 2) return false;
    const best = (x: TEdge, y: TEdge) => this.adj.get(n)!.every((i) => { const z = this.edges.get(i)!; return z === x || z === y || dev(x, z) >= dev(x, y); });
    return best(e, f) || best(f, e);
  }

  private tangents(a: Anchor): number[] {
    if (!a.snap) return [];
    if (a.snap.t === 'edge') { const e = this.edges.get(a.snap.id)!, h = at(e.pts, e.cum, a.snap.s).a; return [h, h + Math.PI]; }
    const n = a.snap.id, out: number[] = [];
    for (const id of this.adj.get(n) ?? []) { const h = this.heading(this.edges.get(id)!, n); out.push(h + Math.PI); if (this.nodes.get(n)!.st && this.adj.get(n)!.length === 1) out.push(h); }
    return out;
  }

  plan(anchors: Anchor[], opts: TrackOpts): Plan {
    const K = KINDS[opts.kind], plan: Plan = { runs: [], opts, len: 0, cost: 0, land: 0, vmin: K.v, vavg: 0, rmin: Infinity, bridge: 0, tunnel: 0, error: null };
    const A = anchors.filter((a, i) => !i || hyp(a.x - anchors[i - 1].x, a.y - anchors[i - 1].y) > 5);
    if (A.length < 2) return plan;
    const runs: Anchor[][] = [[A[0]]];
    for (let i = 1; i < A.length; i++) { runs[runs.length - 1].push(A[i]); if (A[i].snap && i < A.length - 1) runs.push([A[i]]); }
    let time = 0;
    runs.forEach((run, ri) => {
      const V: [number, number][] = run.map((a) => [a.x, a.y]);
      const lead = (end: 0 | 1) => {
        const P = end ? V[V.length - 1] : V[0], Q = end ? V[V.length - 2] : V[1], to = Math.atan2(Q[1] - P[1], Q[0] - P[0]), d = hyp(Q[0] - P[0], Q[1] - P[1]);
        let c = this.tangents(end ? run[run.length - 1] : run[0]);
        const nb = end ? runs[ri + 1]?.[1] : runs[ri - 1]?.[runs[ri - 1].length - 2];
        if (nb && !c.length) c = [Math.atan2(end ? Q[1] - nb.y : Q[1] - nb.y, end ? Q[0] - nb.x : Q[0] - nb.x)];
        if (!c.length) return;
        const h = c.reduce((b, x) => (Math.abs(angDiff(x, to)) < Math.abs(angDiff(b, to)) ? x : b));
        if (Math.abs(angDiff(h, to)) < 0.03) return;
        const L = Math.min(d * 0.45, opts.kind === 'tram' ? 120 : opts.kind === 'metro' ? 300 : 1200), W: [number, number] = [P[0] + Math.cos(h) * L, P[1] + Math.sin(h) * L];
        end ? V.splice(V.length - 1, 0, W) : V.splice(1, 0, W);
      };
      lead(0); lead(1);
      const pts: Flat = [V[0][0], V[0][1]];
      for (let i = 1; i < V.length - 1; i++) {
        const [ax, ay] = V[i - 1], [bx, by] = V[i], [cx, cy] = V[i + 1];
        const u = Math.atan2(by - ay, bx - ax), w = Math.atan2(cy - by, cx - bx), th = angDiff(w, u), l1 = hyp(bx - ax, by - ay), l2 = hyp(cx - bx, cy - by);
        if (Math.abs(th) < 0.004) { pts.push(bx, by); continue; }
        const tl = Math.min(l1 * (i === 1 ? 0.96 : 0.5), l2 * (i === V.length - 2 ? 0.96 : 0.5)), tn = Math.tan(Math.min(Math.abs(th), 3.1) / 2), R = Math.min(tl / tn, K.rcap), T = R * tn;
        plan.rmin = Math.min(plan.rmin, R);
        const sx = bx - Math.cos(u) * T, sy = by - Math.sin(u) * T, sg = Math.sign(th), ox = sx - Math.sin(u) * R * sg, oy = sy + Math.cos(u) * R * sg;
        const n = clamp(Math.ceil(Math.abs(th) / 0.05), 3, 64);
        for (let k = 0; k <= n; k++) { const f = u - (sg * Math.PI) / 2 + (th * k) / n; pts.push(ox + Math.cos(f) * R, oy + Math.sin(f) * R); }
      }
      pts.push(V[V.length - 1][0], V[V.length - 1][1]);
      const cum = cumul(pts), len = cum[cum.length - 1];
      const speeds = this.speedSegs(pts, cum, opts.kind);
      const struct: Seg<Struct>[] = opts.level === 'tunnel' ? [[0, len, 'tunnel']] : opts.level === 'viaduc' ? [[0, len, 'pont']] : this.bridges(pts, cum, opts.kind);
      const c = this.cost(pts, cum, struct, opts);
      plan.cost += c.cost; plan.land += c.land; plan.len += len;
      for (const s of struct) if (s[2] === 'pont') plan.bridge += s[1] - s[0]; else plan.tunnel += s[1] - s[0];
      for (const s of speeds) { plan.vmin = Math.min(plan.vmin, s[2]); time += (s[1] - s[0]) / s[2]; }
      plan.runs.push({ pts, cum, len, speeds, struct, from: run[0], to: run[run.length - 1] });
    });
    plan.vavg = time ? plan.len / time : 0;
    const H = this.terrain.r.half;
    if (plan.rmin < K.rmin) plan.error = `Courbe trop serrée : ${Math.round(plan.rmin)} m de rayon, minimum ${K.rmin} m`;
    else if (plan.len < 30) plan.error = 'Tracé trop court';
    else if (A.some((a) => Math.abs(a.x) > H || Math.abs(a.y) > H)) plan.error = 'Tracé hors de la région';
    return plan;
  }

  private speedSegs(p: Flat, c: number[], kind: TrackKind): Seg<number>[] {
    const K = KINDS[kind], o: Seg<number>[] = [], n = c.length;
    const lim = (i: number) => (i <= 0 || i >= n - 1 ? K.v : Math.max(10, Math.min(K.v, Math.floor((K.k * Math.sqrt(radius3(p[i * 2 - 2], p[i * 2 - 1], p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3]))) / 5) * 5)));
    for (let i = 0; i < n - 1; i++) {
      // la limite s'applique si les deux extrémités du segment sont dans la courbe
      const v = c[i + 1] - c[i] > 200 ? Math.max(lim(i), lim(i + 1)) : Math.min(lim(i), lim(i + 1));
      const l = o[o.length - 1]; if (l && l[2] === v) l[1] = c[i + 1]; else o.push([c[i], c[i + 1], v]);
    }
    return o;
  }

  /** Ponts nécessaires : franchissement de l'eau et des voies existantes. */
  private bridges(p: Flat, c: number[], kind?: TrackKind): Seg<Struct>[] {
    const L = c[c.length - 1], raw: [number, number][] = []; let on = -1;
    for (let s = 0; s <= L; s += 12) { const q = at(p, c, s), w = this.terrain.isWater(q.x, q.y); if (w && on < 0) on = s; if (!w && on >= 0) { raw.push([on - 15, s + 15]); on = -1; } }
    if (on >= 0) raw.push([on - 15, L]);
    if (kind) for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], seen = new Set<number>(), n = Math.ceil(hyp(bx - ax, by - ay) / 400);
      for (let q = 0; q <= n; q++) for (const id of this.grid.near(ax + ((bx - ax) * q) / n, ay + ((by - ay) * q) / n, 1)) {
        if (seen.has(id)) continue; seen.add(id);
        const e = this.edges.get(id)!; if (kind === 'tram' && e.kind === 'tram') continue;
        for (let k = 0; k + 3 < e.pts.length; k += 2) {
          const cx = e.pts[k], cy = e.pts[k + 1], dx = e.pts[k + 2], dy = e.pts[k + 3], den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!den) continue;
          const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
          if (t <= 0 || t >= 1 || u < 0 || u > 1) continue;
          const s = c[i / 2] + t * (c[i / 2 + 1] - c[i / 2]); if (s > 60 && s < L - 60) raw.push([s - 60, s + 60]);
        }
      }
    }
    raw.sort((a, b) => a[0] - b[0]); const o: Seg<Struct>[] = [];
    for (const [a, b] of raw) { const l = o[o.length - 1], x = Math.max(0, a), y = Math.min(L, b); if (l && x < l[1] + 60) l[1] = Math.max(l[1], y); else o.push([x, y, 'pont']); }
    return o;
  }

  cost(p: Flat, c: number[], struct: Seg<Struct>[], o: { kind: TrackKind; tracks: number; elec: boolean }) {
    const K = KINDS[o.kind], L = c[c.length - 1], n = Math.max(1, Math.round(L / 50)), ds = L / n / 1000; let cost = 0, land = 0;
    const t2 = o.tracks === 2 ? 1.6 : 1;
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) * L) / n, q = at(p, c, s), st = struct.find((k) => s >= k[0] && s <= k[1])?.[2];
      const u = this.terrain.dens(q.x, q.y) * K.urban * (st === 'tunnel' ? 0.05 : st === 'pont' ? 0.5 : 1); land += u * ds;
      cost += ds * ((o.tracks === 2 ? K.cost2 : K.cost1) + (o.elec ? K.elec * o.tracks : 0) + (st === 'tunnel' ? K.tunnel * t2 : st === 'pont' ? K.bridge * t2 : 0) + u);
    }
    return { cost: cost * 1e6, land: land * 1e6 };
  }
  edgeCost(e: TEdge, tracks = e.tracks) { return this.cost(e.pts, e.cum, e.struct, { ...e, tracks }).cost; }

  build(plan: Plan): TEdge[] {
    const anchorNode = new Map<Anchor, number>();
    const resolve = (a: Anchor): number => {
      const k = anchorNode.get(a); if (k) return k;
      let id: number;
      if (a.snap?.t === 'node') id = a.snap.id;
      else if (a.snap) id = this.splitAt(a.x, a.y, a.snap.id);
      else { const near = [...anchorNode.entries()].find(([b]) => hyp(b.x - a.x, b.y - a.y) < 3); id = near ? near[1] : this.node(a.x, a.y).id; }
      anchorNode.set(a, id); return id;
    };
    const out: TEdge[] = [];
    for (const r of plan.runs) {
      const a = resolve(r.from), b = resolve(r.to); if (a === b) continue;
      const A = this.nodes.get(a)!, B = this.nodes.get(b)!, p = r.pts.slice(); p[0] = A.x; p[1] = A.y; p[p.length - 2] = B.x; p[p.length - 1] = B.y;
      out.push(this.edge(a, b, p, { kind: plan.opts.kind, tracks: plan.opts.tracks, elec: plan.opts.elec, sig: 1, speeds: r.speeds, struct: r.struct, imported: false }));
    }
    this.touch(); return out;
  }

  /** Découpe la voie la plus proche du point et renvoie le nœud créé (ou l'extrémité voisine). */
  splitAt(x: number, y: number, hint: number): number {
    let e = this.edges.get(hint), q = e ? nearestOn(e.pts, x, y) : null;
    if (!e || q!.d > 2) { let bd = Infinity; for (const f of this.edges.values()) { const z = nearestOn(f.pts, x, y); if (z.d < bd) { bd = z.d; e = f; q = z; } } }
    const s = q!.s, f = e!; if (s < 12) return f.a; if (f.len - s < 12) return f.b;
    const n = this.node(q!.x, q!.y); this.edges.delete(f.id);
    const { kind, tracks, elec, sig, imported } = f, o = { kind, tracks, elec, sig, imported };
    this.edge(f.a, n.id, slice(f.pts, f.cum, 0, s), { ...o, speeds: cut(f.speeds, 0, s), struct: cut(f.struct, 0, s) });
    this.edge(n.id, f.b, slice(f.pts, f.cum, s, f.len), { ...o, speeds: cut(f.speeds, s, f.len), struct: cut(f.struct, s, f.len) });
    return n.id;
  }

  stationName(x: number, y: number) {
    const base = nameAt(this.terrain.r.places, x, y), used = new Set([...this.stations.values()].map((s) => s.name));
    if (!used.has(base)) return base;
    for (const s of ['Centre', 'Nord', 'Sud', 'Est', 'Ouest']) if (!used.has(`${base} ${s}`) ) {
      const o = [...this.stations.values()].find((q) => q.name === base)!, dx = x - o.x, dy = y - o.y;
      const dir = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 'Nord' : 'Sud') : dx > 0 ? 'Est' : 'Ouest';
      return used.has(`${base} ${dir}`) ? `${base} ${s}` : `${base} ${dir}`;
    }
    let i = 2; while (used.has(`${base} ${i}`)) i++; return `${base} ${i}`;
  }
  stationCost(mode: Mode, platforms: number, len: number, x: number, y: number) {
    const S = STATION[mode]; return (S.base + S.plat * platforms * (len / S.len) + this.terrain.dens(x, y) * (mode === 'tram' ? 0.00003 : 0.0009)) * 1e6;
  }
  addStation(a: Anchor, mode: Mode, platforms: number, len: number): Station {
    const n = a.snap?.t === 'node' ? a.snap.id : a.snap ? this.splitAt(a.x, a.y, a.snap.id) : this.node(a.x, a.y).id;
    const N = this.nodes.get(n)!, s = this.mkStation(n, this.stationName(N.x, N.y), mode, platforms, len); this.touch(); return s;
  }
  removeEdge(id: number) {
    const e = this.edges.get(id); if (!e) return; this.edges.delete(id); this.touch();
    for (const n of [e.a, e.b]) this.tidy(n); this.touch();
  }
  removeStation(id: number) { const s = this.stations.get(id); if (!s) return; this.stations.delete(id); this.nodes.get(s.node)!.st = 0; this.touch(); this.tidy(s.node); this.touch(); }
  /** Supprime un nœud devenu inutile, ou recolle les deux voies identiques qu'il séparait. */
  private tidy(n: number) {
    const N = this.nodes.get(n); if (!N || N.st) return; const a = this.adj.get(n)!;
    if (!a.length) { this.nodes.delete(n); return; }
    if (a.length !== 2) return;
    const [e, f] = a.map((i) => this.edges.get(i)!);
    if (e.kind !== f.kind || e.tracks !== f.tracks || e.elec !== f.elec || e.sig !== f.sig || e.a === e.b || f.a === f.b || !this.smooth(e, f, n)) return;
    const flip = <T,>(s: Seg<T>[], L: number): Seg<T>[] => s.map(([x, y, v]): Seg<T> => [L - y, L - x, v]).reverse(), sh = <T,>(s: Seg<T>[], d: number): Seg<T>[] => s.map(([x, y, v]): Seg<T> => [x + d, y + d, v]);
    const ef = e.b === n, ff = f.a === n;
    const p = ef ? e.pts : reversed(e.pts), q = ff ? f.pts : reversed(f.pts);
    this.edges.delete(e.id); this.edges.delete(f.id); this.nodes.delete(n);
    this.edge(ef ? e.a : e.b, ff ? f.b : f.a, [...p, ...q.slice(2)], { kind: e.kind, tracks: e.tracks, elec: e.elec, sig: e.sig, imported: e.imported && f.imported,
      speeds: [...(ef ? e.speeds : flip(e.speeds, e.len)), ...sh(ff ? f.speeds : flip(f.speeds, f.len), e.len)], struct: [...(ef ? e.struct : flip(e.struct, e.len)), ...sh(ff ? f.struct : flip(f.struct, f.len), e.len)] });
    this.touch();
  }

  toJSON() {
    const r1 = (v: number) => Math.round(v * 10) / 10;
    return { next: this.next, nodes: [...this.nodes.values()], stations: [...this.stations.values()], edges: [...this.edges.values()].map(({ cum, len, ...e }) => ({ ...e, pts: e.pts.map(r1) })) };
  }
  static from(t: Terrain, j: any): Network {
    const n = new Network(t); n.next = j.next;
    for (const x of j.nodes) n.nodes.set(x.id, { ...x }); for (const x of j.stations) n.stations.set(x.id, { ...x });
    for (const x of j.edges) { const cum = cumul(x.pts); n.edges.set(x.id, { ...x, cum, len: cum[cum.length - 1] }); }
    n.touch(); return n;
  }
}
