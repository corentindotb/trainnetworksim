// Le réseau construit : nœuds, arêtes (voies), gares ; tracé assisté, coûts, découpe.
import { de, tr } from './langue';
import { DEPOT, KINDS, STATION, type TrackKind } from './catalog';
import type { Work } from './chantier';
import { angDiff, at, chaikin, clamp, cumul, hyp, nearestOn, radius3, reversed, SegGrid, slice, type Flat } from './geo';
import type { Mode, Region } from './region';
import { Guide, type RealPos } from './guide';
import { nameAt } from './importer';

export interface TNode { id: number; x: number; y: number; st: number }
export type Seg<T> = [number, number, T];
export type Struct = 'pont' | 'tunnel';
export interface TEdge {
  id: number; a: number; b: number; pts: Flat; cum: number[]; len: number;
  kind: TrackKind; tracks: number; elec: boolean; sig: number; // sig 2 : cantons raccourcis
  speeds: Seg<number>[]; struct: Seg<Struct>[]; imported: boolean;
  wip?: Work; spur?: boolean; slow?: number; fault?: boolean; // raccordement de dépôt ; limitation temporaire (km/h), imprévue ou non
}
export interface Station { id: number; name: string; node: number; platforms: number; len: number; mode: Mode; x: number; y: number; depot?: number; bays?: number; under?: boolean; wip?: Work; site?: number; am?: import('./gares').Amenage } // am : aménagements ; site : terminal de fret, rang du site desservi ; under : gare souterraine ; depot : places de garage, bays : postes d'entretien
/** Plan des voies d'une gare, dans le repère de son axe (u le long de l'axe, y à droite). `ends` : position de chaque voie au bout de l'aiguillage, côté ids[0] puis ids[1]. Les voies de rang ≥ platforms n'ont pas de quai. */
export interface Layout { a: number; dead: boolean; main: number; tracks: number[]; ends: [number[], number[]]; plats: [number, number][]; u0: number; u1: number; throat: number; ids: number[]; under: boolean; nom: string[] } // nom : numéro affiché de chaque voie, dans l'ordre du plan
/** Entraxe entre deux voies, et nombre maximal de voies d'une section. */
export const LANE = 4.2, MAX_TRACKS = 6;
/** Passage à pied entre deux gares, et distance maximale qu'il peut couvrir (m). */
export interface Link { a: number; b: number }
export const LINK_MAX = 900;
/** Position de la voie i d'une section de n voies, à droite du sens de tracé de la section. */
export const laneAt = (i: number, n: number) => (i - (n - 1) / 2) * LANE;
/** Voies ouvertes à un sens, de l'extérieur vers l'intérieur. Quand leur nombre est impair, celle du milieu sert aux deux sens. */
export function lanesOf(n: number, fwd: boolean, right: boolean): number[] { const o: number[] = [], h = n >> 1; for (let i = 0; i < h; i++) o.push(fwd === right ? n - 1 - i : i); if (n & 1) o.push(h); return o; }
export type Snap = { t: 'node'; id: number } | { t: 'edge'; id: number; s: number };
export interface Anchor { x: number; y: number; snap: Snap | null; real?: RealPos }
export type Level = 'auto' | 'tunnel' | 'viaduc';
export interface DepotPlan { x: number; y: number; gx: number; gy: number; a: number; edge: number; js: [number, number][]; curves: Flat[]; yard: Flat; mode: Mode; cost: number; error: string | null }
export interface Reshape { id: number; pts: Flat; cum: number[]; len: number; speeds: Seg<number>[]; struct: Seg<Struct>[]; cost: number; vmin: number; error: string | null }
export interface TrackOpts { kind: TrackKind; tracks: number; elec: boolean; level: Level }
export interface Plan {
  runs: { pts: Flat; cum: number[]; len: number; speeds: Seg<number>[]; struct: Seg<Struct>[]; from: Anchor; to: Anchor }[];
  opts: TrackOpts; len: number; cost: number; land: number; vmin: number; vavg: number; rmin: number; bridge: number; tunnel: number; error: string | null; rachat?: boolean; // tout ou partie du tracé reprend une ligne existante
}

export const blockLen = (e: TEdge) => KINDS[e.kind].block / (e.sig === 2 ? 2.5 : 1);
export const blockCount = (e: TEdge) => Math.max(1, Math.round(e.len / blockLen(e)));

function cut<T>(segs: Seg<T>[], a: number, b: number): Seg<T>[] {
  const o: Seg<T>[] = [];
  for (const [s, t, v] of segs) { const x = Math.max(s, a), y = Math.min(t, b); if (y > x + 0.01) o.push([x - a, y - a, v]); }
  return o;
}

/** Part du prix du neuf à payer pour reprendre une voie ou une gare qui existe. */
export const RACHAT = 0.2;
export class Terrain {
  readonly cell: number; readonly n: number; readonly water: Uint8Array; rachat = false; // carrière : reprendre une ligne ou une gare existante coûte moins cher
  constructor(readonly r: Region) {
    this.cell = r.grand ? 250 : 25; this.n = Math.ceil((2 * r.half) / this.cell); this.water = new Uint8Array(this.n * this.n);
    for (const p of r.water) this.fill(p);
    for (const l of r.rivers) for (let i = 0; i + 3 < l.length; i += 2) {
      const k = Math.ceil(hyp(l[i + 2] - l[i], l[i + 3] - l[i + 1]) / (this.cell * 0.6));
      for (let q = 0; q <= k; q++) this.set(l[i] + ((l[i + 2] - l[i]) * q) / (k || 1), l[i + 1] + ((l[i + 3] - l[i + 1]) * q) / (k || 1));
    }
  }
  private set(x: number, y: number) { const i = Math.floor((x + this.r.half) / this.cell), j = Math.floor((y + this.r.half) / this.cell); if (i >= 0 && j >= 0 && i < this.n && j < this.n) this.water[j * this.n + i] = 1; }
  private fill(rings: Flat[]) {
    const H = this.r.half, C = this.cell; let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < rings[0].length; i += 2) { y0 = Math.min(y0, rings[0][i]); y1 = Math.max(y1, rings[0][i]); }
    for (let j = Math.max(0, Math.floor((y0 + H) / C)); j <= Math.min(this.n - 1, Math.floor((y1 + H) / C)); j++) {
      const y = (j + 0.5) * C - H, xs: number[] = [];
      for (const r of rings) for (let i = 0; i + 3 < r.length; i += 2) if (r[i + 1] > y !== r[i + 3] > y) xs.push(r[i] + ((y - r[i + 1]) / (r[i + 3] - r[i + 1])) * (r[i + 2] - r[i]));
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.round((xs[k] + H) / C)); i < Math.min(this.n, Math.round((xs[k + 1] + H) / C)); i++) this.water[j * this.n + i] = 1;
    }
  }
  isWater(x: number, y: number) { const i = Math.floor((x + this.r.half) / this.cell), j = Math.floor((y + this.r.half) / this.cell); return i >= 0 && j >= 0 && i < this.n && j < this.n && this.water[j * this.n + i] === 1; }
  /** Densité en habitants/km². */
  dens(x: number, y: number) {
    const M = this.r.densN, c = (2 * this.r.half) / M, j = Math.floor((x + this.r.half) / c), i = Math.floor((this.r.half - y) / c);
    return i < 0 || j < 0 || i >= M || j >= M ? 0 : (this.r.dens[i * M + j] / (c * c)) * 1e6;
  }
}

export class Network {
  nodes = new Map<number, TNode>(); edges = new Map<number, TEdge>(); stations = new Map<number, Station>(); links: Link[] = [];
  adj = new Map<number, number[]>(); private next = 1; rev = 0; private lay = new Map<number, Layout>(); private guide_?: Guide;
  private grid = new SegGrid<number>(400);
  constructor(readonly terrain: Terrain) {}

  get guide() { return (this.guide_ ??= new Guide(this.terrain.r)); }
  touch() {
    this.rev++; this.lay.clear(); this.adj.clear(); this.grid = new SegGrid(400);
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
    // Un court raccord à voie unique entre deux doubles voies est un défaut du relevé : il ferait passer tout un centre-ville un train à la fois.
    const two = new Set(r.real.edges.filter((e) => e.tracks >= 2).flatMap((e) => [`${e.mode}${e.a}`, `${e.mode}${e.b}`]));
    const stub = (e: Region['real']['edges'][number]) => e.tracks === 1 && two.has(`${e.mode}${e.a}`) && two.has(`${e.mode}${e.b}`) && (cumul(e.pts).at(-1) ?? 0) < (e.mode === 'rail' ? 200 : 400);
    for (const e of r.real.edges) {
      const kind: TrackKind = e.mode === 'rail' ? (e.v >= 250 ? 'hsl' : 'rail') : e.mode;
      const n = this.edge(ids[e.a], ids[e.b], chaikin(e.pts, r.grand ? 1 : 3), { kind, tracks: stub(e) ? 2 : e.tracks, elec: !e.diesel, sig: 1, speeds: [], struct: [], imported: true });
      n.speeds = [[0, n.len, e.v]]; if (e.vs) { const f = n.len / e.vs[e.vs.length - 1][0]; n.speeds = e.vs.map(([z, v], i): Seg<number> => [i ? e.vs![i - 1][0] * f : 0, z * f, v]); }
      if (e.mode !== 'tram') n.struct = this.bridges(n.pts, n.cum);
      if (e.mode === 'metro') n.struct = [[0, n.len, 'tunnel']];
    }
    const dbl = new Set(r.real.edges.filter((e) => e.tracks >= 2).flatMap((e) => [e.a, e.b]));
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
    const d = Math.min(e.len * 0.5, this.terrain.r.grand && e.imported ? 700 : e.kind === 'tram' ? 25 : e.kind === 'metro' ? 60 : 130), N = this.nodes.get(n)!;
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

  /** Section et ses prolongements directs, jusqu'aux gares qui l'encadrent. */
  section(id: number): number[] {
    const out = [id]; for (const side of [0, 1]) {
      let e = this.edges.get(id)!, n = side ? e.b : e.a; for (let k = 0; k < 60 && !this.nodes.get(n)!.st; k++) {
        const dev = (f: TEdge) => Math.abs(angDiff(this.heading(f, n), this.heading(e, n) + Math.PI)), f = this.adj.get(n)!.map((i) => this.edges.get(i)!).filter((q) => q !== e && q.kind === e.kind && !q.spur && this.smooth(e, q, n)).sort((a, b) => dev(a) - dev(b))[0];
        if (!f || out.includes(f.id)) break; out.push(f.id); n = f.a === n ? f.b : f.a; e = f;
      }
    } return out;
  }

  private tangents(a: Anchor): number[] {
    if (!a.snap) return [];
    if (a.snap.t === 'edge') { const e = this.edges.get(a.snap.id)!, h = at(e.pts, e.cum, a.snap.s).a; return [h, h + Math.PI]; }
    const n = a.snap.id, out: number[] = [];
    for (const id of this.adj.get(n) ?? []) { const h = this.heading(this.edges.get(id)!, n); out.push(h + Math.PI); if (this.nodes.get(n)!.st && this.adj.get(n)!.length === 1) out.push(h); }
    return out;
  }

  /** Aligne le point visé sur la direction de la voie (pas de 15°), depuis le dernier point posé. */
  straight(anchors: Anchor[], opts: TrackOpts, x: number, y: number): { x: number; y: number; turn: number } {
    const l = anchors[anchors.length - 1], to = Math.atan2(y - l.y, x - l.x), d = hyp(x - l.x, y - l.y); let refs = anchors.length > 1 ? [] : this.tangents(l);
    if (anchors.length > 1) { const q = this.plan(anchors, opts).runs.pop()?.pts, n = q?.length ?? 0; if (q && n >= 4) refs = [Math.atan2(q[n - 1] - q[n - 3], q[n - 2] - q[n - 4])]; }
    const ref = refs.length ? refs.reduce((b, c) => (Math.abs(angDiff(c, to)) < Math.abs(angDiff(b, to)) ? c : b)) : 0, k = Math.round(angDiff(to, ref) / (Math.PI / 12)), a = ref + (k * Math.PI) / 12, u = d * Math.max(0.05, Math.cos(angDiff(to, a)));
    return { x: l.x + Math.cos(a) * u, y: l.y + Math.sin(a) * u, turn: k * 15 };
  }
  plan(anchors: Anchor[], opts: TrackOpts): Plan {
    const K = KINDS[opts.kind], plan: Plan = { runs: [], opts, len: 0, cost: 0, land: 0, vmin: K.v, vavg: 0, rmin: Infinity, bridge: 0, tunnel: 0, error: null };
    const A = anchors.filter((a, i) => !i || hyp(a.x - anchors[i - 1].x, a.y - anchors[i - 1].y) > 5);
    if (A.length < 2) return plan;
    // un tronçon entre deux points aimantés suit la ligne réelle ; il forme sa propre section
    const G = A.slice(1).map((b, i) => (A[i].real && b.real ? this.guide.between(A[i].real!, b.real) : null));
    const runs: Anchor[][] = [[A[0]]], guides: (Flat | null)[] = [G[0]];
    for (let i = 1; i < A.length; i++) {
      runs[runs.length - 1].push(A[i]); const g = guides[guides.length - 1]; if (g && i > 1 && runs[runs.length - 1].length > 2) guides[guides.length - 1] = [...g, ...G[i - 1]!.slice(2)];
      if (i < A.length - 1 && (A[i].snap || !!G[i] !== !!G[i - 1])) { runs.push([A[i]]); guides.push(G[i]); }
    }
    let time = 0; const heads = (g: Flat, end: boolean) => { const c = cumul(g), L = c[c.length - 1], d = Math.min(40, L / 2), p = at(g, c, end ? L : 0), q = at(g, c, end ? L - d : d); return end ? Math.atan2(p.y - q.y, p.x - q.x) : Math.atan2(q.y - p.y, q.x - p.x); };
    runs.forEach((run, ri) => {
      if (guides[ri]) {
        const pts = guides[ri]!.slice(), n = pts.length, F = run[0], T = run[run.length - 1]; pts[0] = F.x; pts[1] = F.y; pts[n - 2] = T.x; pts[n - 1] = T.y;
        const cum = cumul(pts), len = cum[cum.length - 1], speeds = this.softSpeeds(pts, cum, opts.kind), c0 = plan.cost, l0 = plan.land; this.close(plan, pts, cum, len, speeds, F, T); if (this.terrain.rachat) { plan.cost = c0 + (plan.cost - c0) * RACHAT; plan.land = l0 + (plan.land - l0) * RACHAT; plan.rachat = true; } for (const q of speeds) time += (q[1] - q[0]) / q[2]; return;
      }
      const V: [number, number][] = run.map((a) => [a.x, a.y]);
      const lead = (end: 0 | 1) => {
        const P = end ? V[V.length - 1] : V[0], Q = end ? V[V.length - 2] : V[1], to = Math.atan2(Q[1] - P[1], Q[0] - P[0]), d = hyp(Q[0] - P[0], Q[1] - P[1]);
        const gn = end ? guides[ri + 1] : guides[ri - 1]; let c = gn ? [end ? heads(gn, false) + Math.PI : heads(gn, true)] : this.tangents(end ? run[run.length - 1] : run[0]);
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
      const cum = cumul(pts), len = cum[cum.length - 1], speeds = this.speedSegs(pts, cum, opts.kind); this.close(plan, pts, cum, len, speeds, run[0], run[run.length - 1]);
      for (const q of speeds) time += (q[1] - q[0]) / q[2];
    });
    plan.vavg = time ? plan.len / time : 0;
    const H = this.terrain.r.half;
    if (plan.rmin < K.rmin) plan.error = tr`Courbe trop serrée : ${Math.round(plan.rmin)} m de rayon, minimum ${K.rmin} m`;
    else if (plan.len < 30) plan.error = tr`Tracé trop court`;
    else if (A.some((a) => Math.abs(a.x) > H || Math.abs(a.y) > H)) plan.error = tr`Tracé hors de la région`;
    return plan;
  }

  private close(plan: Plan, pts: Flat, cum: number[], len: number, speeds: Seg<number>[], from: Anchor, to: Anchor) {
    const o = plan.opts, struct: Seg<Struct>[] = o.level === 'tunnel' ? [[0, len, 'tunnel']] : o.level === 'viaduc' ? [[0, len, 'pont']] : this.bridges(pts, cum, o.kind), c = this.cost(pts, cum, struct, o);
    plan.cost += c.cost; plan.land += c.land; plan.len += len; for (const s of struct) if (s[2] === 'pont') plan.bridge += s[1] - s[0]; else plan.tunnel += s[1] - s[0];
    for (const s of speeds) plan.vmin = Math.min(plan.vmin, s[2]); plan.runs.push({ pts, cum, len, speeds, struct, from, to });
  }
  /** Vitesses d'un tracé irrégulier : courbure mesurée sur une fenêtre glissante, sans relever le bruit des points. */
  private softSpeeds(p: Flat, c: number[], kind: TrackKind): Seg<number>[] {
    const K = KINDS[kind], L = c[c.length - 1], W = kind === 'tram' ? 24 : kind === 'metro' ? 60 : 120, d = W / 4, n = Math.max(1, Math.round(L / d)), P: { x: number; y: number }[] = [], o: Seg<number>[] = [];
    for (let i = 0; i <= n; i++) P.push(at(p, c, (L * i) / n));
    const v = (i: number) => { const a = P[Math.max(0, i - 2)], b = P[i], e = P[Math.min(n, i + 2)]; return i < 1 || i >= n ? K.v : clamp(Math.floor((K.k * Math.sqrt(radius3(a.x, a.y, b.x, b.y, e.x, e.y))) / 5) * 5, 10, K.v); };
    for (let i = 0; i < n; i++) { const q = Math.min(v(i), v(i + 1)), l = o[o.length - 1]; if (l && l[2] === q) l[1] = (L * (i + 1)) / n; else o.push([(L * i) / n, (L * (i + 1)) / n, q]); }
    return o;
  }
  /** Déforme une voie existante : chaque poignée tire les points voisins en douceur, sans toucher au reste. */
  handles(e: TEdge): number[] { const st = Math.max(e.kind === 'tram' ? 60 : 250, e.len / 12), n = Math.max(2, Math.round(e.len / st)); return Array.from({ length: n - 1 }, (_, i) => (e.len * (i + 1)) / n); }
  reshape(id: number, moves: Map<number, [number, number]>): Reshape {
    const e = this.edges.get(id)!, H = this.handles(e), st = H[0], K = KINDS[e.kind], n = Math.max(2, Math.round(e.len / Math.min(20, st / 8))), S = new Set<number>(e.cum);
    for (let i = 0; i <= n; i++) S.add((e.len * i) / n); const pts: Flat = []; let far = 0, last = -9;
    for (const s of [...S].sort((a, b) => a - b)) {
      if (s - last < 0.5 && s < e.len) continue; last = s; const q = at(e.pts, e.cum, s); let dx = 0, dy = 0;
      moves.forEach(([mx, my], i) => { const u = (s - H[i]) / st; if (Math.abs(u) < 1) { const w = 0.5 + 0.5 * Math.cos(Math.PI * u); dx += mx * w; dy += my * w; } });
      if (hyp(dx, dy) > 4) far++; pts.push(q.x + dx, q.y + dy);
    }
    const cum = cumul(pts), len = cum[cum.length - 1], all = e.struct.length === 1 && e.struct[0][1] - e.struct[0][0] > e.len * 0.95 ? e.struct[0][2] : null, struct: Seg<Struct>[] = all ? [[0, len, all]] : this.bridges(pts, cum, e.kind, id);
    const speeds = this.softSpeeds(pts, cum, e.kind), vmin = Math.min(...speeds.map((q) => q[2])), out = pts.some((v) => Math.abs(v) > this.terrain.r.half);
    return { id, pts, cum, len, speeds, struct, vmin, cost: this.cost(pts, cum, struct, e).cost * (far / (pts.length / 2)), error: out ? tr`Tracé hors de la région` : (vmin / K.k) ** 2 < K.rmin * 0.7 ? tr`Courbe trop serrée` : null };
  }
  applyReshape(r: Reshape) { const e = this.edges.get(r.id)!; Object.assign(e, { pts: r.pts, cum: r.cum, len: r.len, speeds: r.speeds, struct: r.struct }); this.edges.set(e.id, { ...e }); this.touch(); }

  /** Voies et quais d'une gare : les voies principales au centre, les voies d'évitement de part et d'autre. */
  layout(s: Station): Layout {
    const old = this.lay.get(s.id); if (old) return old; const adj = this.adj.get(s.node) ?? [], E = adj.map((i) => this.edges.get(i)!); let e: TEdge | undefined = E[0], f: TEdge | undefined, bd = 1.3;
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const d = Math.abs(angDiff(this.heading(E[j], s.node), this.heading(E[i], s.node) + Math.PI)) - (E[i].tracks + E[j].tracks) * 0.05; if (d < bd) { bd = d; e = E[i]; f = E[j]; } }
    const dead = !f, main = Math.max(1, e?.tracks ?? 1, f?.tracks ?? 1), w = s.mode === 'rail' ? 5.5 : s.mode === 'metro' ? 4 : 2.8, core = main & 1 ? 1 : 2, plats: [number, number][] = [], n = Math.max(s.platforms, main);
    let tracks = core === 2 ? [2.1, -2.1] : [0];
    // chaque côté alterne quai et voie : « Q » quai puis voie, « V » voie accolée
    const side = (g: 1 | -1, x: number, next: 'Q' | 'V') => ({ grow: () => { if (next === 'Q') { plats.push([g * (x + 1.7), g * (x + 1.7 + w)]); x += 3.4 + w; next = 'V'; } else { x += 4.2; next = 'Q'; } tracks.push(g * x); }, end: (min = false) => { if (next === 'Q' && (min || x > 2.2)) plats.push([g * (x + 1.7), g * (x + 1.7 + w)]); } });
    if (main > 2 && s.platforms <= 2) { // quais à l'extérieur, voies centrales de passage
      const x = laneAt(main - 1, main), P = (g: 1 | -1): [number, number] => [g * (x + 1.7), g * (x + 1.7 + w)]; tracks = [x, -x]; for (let i = main - 2; i > 0; i--) tracks.push(laneAt(i, main)); plats.push(P(1)); if (s.platforms > 1) plats.push(P(-1));
    } else {
      const R = side(1, core === 2 ? 2.1 : 0, 'Q'), L = side(-1, core === 2 ? 2.1 : 0, core === 2 ? 'Q' : 'V');
      for (let i = tracks.length; i < n; i++) (i % 2 === (core === 2 ? 0 : 1) ? R : L).grow(); R.end(n <= core); L.end(core === 2 && n >= 2 && n <= 3);
    }
    // raccord de chaque voie à quai avec les voies de la section qui arrive de ce côté
    const mains = tracks.slice(0, main).sort((a, b) => a - b), ends = [e, f].map((q) => { const m = q?.tracks ?? main, d = (main - m) >> 1; return tracks.map((v, k) => laneAt(k < main ? clamp(mains.indexOf(v) - d, 0, m - 1) : v > 0 ? m - 1 : 0, m)); }) as [number[], number[]];
    const far = Math.max(...tracks.map(Math.abs)), room = Math.min(e?.len ?? 200, f?.len ?? Infinity), hl = Math.min(s.len / (dead ? 1 : 2), room * (dead ? 0.8 : 0.42));
    const order = tracks.map((_, k) => k).sort((a, b) => tracks[a] - tracks[b]), nom: string[] = []; let q = 0, x = 0; for (const k of order) nom[k] = k < s.platforms ? String(++q) : `D${++x}`;
    const deep = (g: TEdge) => g.struct.some((z) => z[2] === 'tunnel' && (g.a === s.node ? z[0] < 5 : z[1] > g.len - 5)), under = s.under ?? (E.length > 0 && E.every(deep));
    const o: Layout = { under, nom, a: e ? this.heading(e, s.node) : 0, dead, main, tracks, ends, plats: plats.map(([a, b]) => (a < b ? [a, b] : [b, a])), u0: dead ? 0 : -hl, u1: hl, throat: Math.min(clamp(far * 7, 25, 160), Math.max(8, (room - hl) * 0.6)), ids: [e?.id ?? 0, f?.id ?? 0] };
    this.lay.set(s.id, o); return o;
  }

  // ───────── Dépôts ─────────
  /** Prépare un dépôt près du point visé, relié à la voie la plus proche par un triangle de raccordement. */
  planDepot(x: number, y: number, mode: Mode, slots: number, bays: number, only?: Set<number>): DepotPlan {
    const D = DEPOT[mode], bad = (error: string): DepotPlan => ({ x, y, gx: x, gy: y, a: 0, edge: 0, js: [], curves: [], yard: [], mode, cost: 0, error });
    let e: TEdge | null = null, q = { d: 2500, s: 0, x: 0, y: 0 }; for (const f of this.edges.values()) { if (f.spur || KINDS[f.kind].mode !== mode || f.len < 60 || (only && !only.has(f.id))) continue; const z = nearestOn(f.pts, x, y); if (z.d < q.d) { q = z; e = f; } }
    if (!e) return bad(mode === 'rail' ? tr`Rapproche-toi d’une voie de train` : mode === 'metro' ? tr`Rapproche-toi d’une voie de métro` : tr`Rapproche-toi d’une voie de tram`);
    const r0 = D.r, clear = (n: number) => { const st = this.nodes.get(n)!.st; return st ? this.stations.get(st)!.len / 2 + 15 : 20; }, a0 = clear(e.a), b0 = e.len - clear(e.b); if (b0 - a0 < r0 * 0.6) return bad(tr`Voie trop courte ici : éloigne-toi des gares et des bifurcations`);
    const s = clamp(q.s, a0 + Math.min(r0, (b0 - a0) / 2), b0 - Math.min(r0, (b0 - a0) / 2)), Q = at(e.pts, e.cum, s), sg = Math.sign(Math.cos(Q.a) * (y - Q.y) - Math.sin(Q.a) * (x - Q.x)) || 1, nx = -Math.sin(Q.a) * sg, ny = Math.cos(Q.a) * sg;
    const h = Math.max(r0 + D.len, Math.min(1500, Math.abs((x - Q.x) * nx + (y - Q.y) * ny))), gx = Q.x + nx * r0, gy = Q.y + ny * r0, X = Q.x + nx * h, Y = Q.y + ny * h, js: [number, number][] = [], curves: Flat[] = [];
    for (const g of [-1, 1]) {
      const sj = s + g * r0; if (sj < a0 - 1 || sj > b0 + 1) continue; const J = at(e.pts, e.cum, sj), c = 0.55 * r0, tx = -g * Math.cos(J.a), ty = -g * Math.sin(J.a), P = [[J.x, J.y], [J.x + tx * c, J.y + ty * c], [gx - nx * c, gy - ny * c], [gx, gy]], z: Flat = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; z.push(k.reduce((v, w, j) => v + w * P[j][0], 0), k.reduce((v, w, j) => v + w * P[j][1], 0)); } js.push([J.x, J.y]); curves.push(z);
    }
    if (!js.length) return bad(tr`Voie trop courte ici : éloigne-toi des gares et des bifurcations`);
    const yard = [gx, gy, X, Y], H = this.terrain.r.half, wet = [0, 0.35, 0.7, 1].some((t) => this.terrain.isWater(gx + (X - gx) * t, gy + (Y - gy) * t)), hit = [...this.edges.values()].some((f) => f !== e && !(f.struct[0]?.[2] === 'tunnel') && [0.4, 0.7, 1].some((t) => nearestOn(f.pts, gx + (X - gx) * t, gy + (Y - gy) * t).d < 12));
    const km = (hyp(X - gx, Y - gy) + 1.6 * r0 * js.length) / 1000, cost = (D.base + slots * D.slot + bays * D.bay + km * KINDS[mode === 'rail' ? 'rail' : mode].cost1 + this.terrain.dens(X, Y) * slots * 0.00012) * 1e6;
    return { x: X, y: Y, gx, gy, a: Math.atan2(ny, nx), edge: e.id, js, curves, yard, mode, cost, error: Math.max(Math.abs(X), Math.abs(Y)) > H ? tr`Hors de la région` : wet ? tr`Impossible sur l’eau` : hit ? tr`Une autre voie passe ici` : null };
  }
  addDepot(p: DepotPlan, slots: number, bays: number): Station {
    const e = this.edges.get(p.edge)!, D = DEPOT[p.mode], kind: TrackKind = p.mode === 'rail' ? 'rail' : p.mode, o = { kind, tracks: 1, elec: e.elec, sig: 1, struct: [], imported: false, spur: true }, L = (q: Flat): Seg<number>[] => { const c = cumul(q); return [[0, c[c.length - 1], D.v]]; };
    const g = this.node(p.gx, p.gy), d = this.node(p.x, p.y), hint = p.edge; for (const [i, [x, y]] of p.js.entries()) { const j = this.splitAt(x, y, hint), N = this.nodes.get(j)!, c = p.curves[i].slice(); c[0] = N.x; c[1] = N.y; this.edge(j, g.id, c, { ...o, speeds: L(c) }); }
    this.edge(g.id, d.id, p.yard.slice(), { ...o, speeds: L(p.yard) });
    const s = this.mkStation(d.id, '', p.mode, Math.max(2, slots), D.len); s.depot = slots; s.bays = bays; s.name = this.depotName(p.x, p.y); this.touch(); return s;
  }
  private depotName(x: number, y: number) { const b = nameAt(this.terrain.r.places, x, y), n = tr`Dépôt ${de(b)}`, used = new Set([...this.stations.values()].map((s) => s.name)); let i = 2, q = n; while (used.has(q)) q = `${n} ${i++}`; return q; }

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
  private bridges(p: Flat, c: number[], kind?: TrackKind, self = 0): Seg<Struct>[] {
    const L = c[c.length - 1], raw: [number, number][] = []; let on = -1;
    for (let s = 0; s <= L; s += 12) { const q = at(p, c, s), w = this.terrain.isWater(q.x, q.y); if (w && on < 0) on = s; if (!w && on >= 0) { raw.push([on - 15, s + 15]); on = -1; } }
    if (on >= 0) raw.push([on - 15, L]);
    if (kind) for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], seen = new Set<number>(), n = Math.ceil(hyp(bx - ax, by - ay) / 400);
      for (let q = 0; q <= n; q++) for (const id of this.grid.near(ax + ((bx - ax) * q) / n, ay + ((by - ay) * q) / n, 1)) {
        if (seen.has(id)) continue; seen.add(id);
        const e = this.edges.get(id)!; if (id === self || (kind === 'tram' && e.kind === 'tram')) continue;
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
    const x = Math.max(0, o.tracks - 2), t2 = o.tracks > 1 ? 1.6 + 0.55 * x : 1; // au-delà de deux voies, chacune coûte un peu moins
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) * L) / n, q = at(p, c, s), st = struct.find((k) => s >= k[0] && s <= k[1])?.[2];
      const u = this.terrain.dens(q.x, q.y) * K.urban * (st === 'tunnel' ? 0.05 : st === 'pont' ? 0.5 : 1) * (1 + 0.35 * x); land += u * ds;
      cost += ds * ((o.tracks > 1 ? K.cost2 + x * (K.cost2 - K.cost1) * 0.9 : K.cost1) + (o.elec ? K.elec * o.tracks : 0) + (st === 'tunnel' ? K.tunnel * t2 : st === 'pont' ? K.bridge * t2 : 0) + u);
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
    const { kind, tracks, elec, sig, imported, spur, slow, wip } = f, o = { kind, tracks, elec, sig, imported, spur, slow, wip: wip && { ...wip } };
    this.edge(f.a, n.id, slice(f.pts, f.cum, 0, s), { ...o, speeds: cut(f.speeds, 0, s), struct: cut(f.struct, 0, s) });
    this.edge(n.id, f.b, slice(f.pts, f.cum, s, f.len), { ...o, speeds: cut(f.speeds, s, f.len), struct: cut(f.struct, s, f.len) });
    return n.id;
  }

  /** Nom proposé : celui de la vraie gare s'il y en a une à cet endroit, sinon celui du quartier. */
  stationName(x: number, y: number, mode?: Mode) {
    const r = this.terrain.r; let real = '', bd = r.grand ? 1500 : mode === 'tram' ? 80 : 250; if (mode) for (const s of r.real.stations) { const q = r.real.nodes[s.node], d = hyp(q[0] - x, q[1] - y); if (s.mode === mode && d < bd) { bd = d; real = s.name; } }
    const base = real || nameAt(r.places, x, y), used = new Set([...this.stations.values()].map((s) => s.name));
    if (!used.has(base)) return base;
    const [C, N, S, E, O] = r.id?.startsWith('osm-') ? [tr`Centre##lieu`, tr`Nord##lieu`, tr`Sud##lieu`, tr`Est##lieu`, tr`Ouest##lieu`] : ['Centre', 'Nord', 'Sud', 'Est', 'Ouest']; // en France, les gares gardent un nom français
    for (const s of [C, N, S, E, O]) if (!used.has(`${base} ${s}`) ) {
      const o = [...this.stations.values()].find((q) => q.name === base)!, dx = x - o.x, dy = y - o.y;
      const dir = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? N : S) : dx > 0 ? E : O;
      return used.has(`${base} ${dir}`) ? `${base} ${s}` : `${base} ${dir}`;
    }
    let i = 2; while (used.has(`${base} ${i}`)) i++; return `${base} ${i}`;
  }
  /** En carrière : y a-t-il une vraie gare à cet endroit ? */
  repris(mode: Mode, x: number, y: number) { const r = this.terrain.r, R = r.grand ? 2500 : 300; return this.terrain.rachat && r.real.stations.some((s) => s.mode === mode && hyp(r.real.nodes[s.node][0] - x, r.real.nodes[s.node][1] - y) < R); }
  stationCost(mode: Mode, platforms: number, len: number, x: number, y: number, under = false) {
    const S = STATION[mode], [base, plat] = under ? S.under : [S.base, S.plat], f = this.repris(mode, x, y) ? RACHAT : 1; return f * (base + plat * platforms * (len / S.len) + this.terrain.dens(x, y) * (mode === 'tram' || under ? 0.00003 : 0.0009)) * 1e6;
  }
  /** La voie est-elle en tunnel au point visé ? null hors de toute voie. */
  deepAt(a: Anchor): boolean | null {
    const f = (e: TEdge, s: number) => e.struct.some((z) => z[2] === 'tunnel' && s >= z[0] - 1 && s <= z[1] + 1); if (a.snap?.t === 'edge') return f(this.edges.get(a.snap.id)!, a.snap.s);
    if (a.snap) { const E = (this.adj.get(a.snap.id) ?? []).map((i) => this.edges.get(i)!); return E.length ? E.every((e) => f(e, e.a === (a.snap as { id: number }).id ? 0 : e.len)) : null; } return null;
  }
  /** Aucune voie au sol à moins de d mètres ? */
  clear(x: number, y: number, d: number) { for (const id of this.grid.near(x, y, d)) { const e = this.edges.get(id)!; if (nearestOn(e.pts, x, y).d < d + e.tracks * 2.1 && !e.struct.some((z) => z[2] === 'tunnel' && z[1] - z[0] > e.len * 0.9)) return false; } return true; }
  // ───────── Correspondances à pied ─────────
  gap(a: number, b: number) { const A = this.stations.get(a)!, B = this.stations.get(b)!; return hyp(A.x - B.x, A.y - B.y); }
  linked(a: number, b: number) { return this.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)); }
  /** Gares assez proches pour y aller à pied, la plus proche d'abord. */
  around(id: number) { return [...this.stations.values()].filter((s) => s.id !== id && !s.depot && this.gap(id, s.id) <= LINK_MAX).sort((a, b) => this.gap(id, a.id) - this.gap(id, b.id)); }
  linkCost(a: number, b: number) { const d = this.gap(a, b), deep = [a, b].some((i) => this.layout(this.stations.get(i)!).under), rail = [a, b].some((i) => this.stations.get(i)!.mode === 'rail'); return ((deep ? 5 : rail ? 2.5 : 0.6) + d * (deep ? 0.045 : rail ? 0.02 : 0.006)) * 1e6; }
  addStation(a: Anchor, mode: Mode, platforms: number, len: number, under = false): Station {
    const n = a.snap?.t === 'node' ? a.snap.id : a.snap ? this.splitAt(a.x, a.y, a.snap.id) : this.node(a.x, a.y).id;
    const N = this.nodes.get(n)!, s = this.mkStation(n, this.stationName(N.x, N.y, mode), mode, platforms, len); if (under) s.under = true; this.touch(); return s;
  }
  removeEdge(id: number) {
    const e = this.edges.get(id); if (!e) return; this.edges.delete(id); this.touch();
    for (const n of [e.a, e.b]) this.tidy(n); this.touch();
  }
  removeStation(id: number) {
    const s = this.stations.get(id); if (!s) return; this.stations.delete(id); this.links = this.links.filter((l) => l.a !== id && l.b !== id);
    if (s.depot) { // le raccordement disparaît avec le dépôt
      const seen = new Set([s.node]), todo = [s.node]; while (todo.length) { const n = todo.pop()!; for (const i of this.adj.get(n) ?? []) { const e = this.edges.get(i); if (!e?.spur) continue; this.edges.delete(i); const m = e.a === n ? e.b : e.a; if (!seen.has(m)) { seen.add(m); todo.push(m); } } }
      this.nodes.get(s.node)!.st = 0; this.touch(); for (const n of seen) { this.tidy(n); this.touch(); } return;
    }
    this.nodes.get(s.node)!.st = 0; this.touch(); this.tidy(s.node); this.touch();
  }
  /** Supprime un nœud devenu inutile, ou recolle les deux voies identiques qu'il séparait. */
  private tidy(n: number) {
    const N = this.nodes.get(n); if (!N || N.st) return; const a = this.adj.get(n)!;
    if (!a.length) { this.nodes.delete(n); return; }
    if (a.length !== 2) return;
    const [e, f] = a.map((i) => this.edges.get(i)!);
    if (e.kind !== f.kind || e.tracks !== f.tracks || e.elec !== f.elec || e.sig !== f.sig || e.spur !== f.spur || e.slow !== f.slow || e.wip?.t1 !== f.wip?.t1 || e.wip?.k !== f.wip?.k || e.a === e.b || f.a === f.b || !this.smooth(e, f, n)) return;
    const flip = <T,>(s: Seg<T>[], L: number): Seg<T>[] => s.map(([x, y, v]): Seg<T> => [L - y, L - x, v]).reverse(), sh = <T,>(s: Seg<T>[], d: number): Seg<T>[] => s.map(([x, y, v]): Seg<T> => [x + d, y + d, v]);
    const ef = e.b === n, ff = f.a === n;
    const p = ef ? e.pts : reversed(e.pts), q = ff ? f.pts : reversed(f.pts);
    this.edges.delete(e.id); this.edges.delete(f.id); this.nodes.delete(n);
    this.edge(ef ? e.a : e.b, ff ? f.b : f.a, [...p, ...q.slice(2)], { kind: e.kind, tracks: e.tracks, elec: e.elec, sig: e.sig, imported: e.imported && f.imported, spur: e.spur, slow: e.slow, wip: e.wip,
      speeds: [...(ef ? e.speeds : flip(e.speeds, e.len)), ...sh(ff ? f.speeds : flip(f.speeds, f.len), e.len)], struct: [...(ef ? e.struct : flip(e.struct, e.len)), ...sh(ff ? f.struct : flip(f.struct, f.len), e.len)] });
    this.touch();
  }

  toJSON() {
    const r1 = (v: number) => Math.round(v * 10) / 10;
    return { next: this.next, links: this.links.map((l) => ({ ...l })), nodes: [...this.nodes.values()].map((q) => ({ ...q })), stations: [...this.stations.values()].map((q) => ({ ...q })), edges: [...this.edges.values()].map(({ cum, len, ...e }) => ({ ...e, pts: e.pts.map(r1) })) };
  }
  static from(t: Terrain, j: any): Network {
    const n = new Network(t); n.next = j.next; n.links = (j.links ?? []).map((l: Link) => ({ ...l }));
    for (const x of j.nodes) n.nodes.set(x.id, { ...x }); for (const x of j.stations) n.stations.set(x.id, { ...x });
    for (const x of j.edges) { const cum = cumul(x.pts); n.edges.set(x.id, { ...x, cum, len: cum[cum.length - 1] }); }
    n.touch(); return n;
  }
}
