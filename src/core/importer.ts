// Transforme une région brute en région jouable :
//  - les innombrables voies parallèles d'OpenStreetMap sont fusionnées en un graphe
//    simple (une arête = une ligne à 1 ou 2 voies) par rastérisation puis squelettisation ;
//  - la grille de population est agrégée en zones de demande.
import { tr } from './langue';
import { at, cumul, flatLen, hyp, nearestOn, radius3, resample, SegGrid, simplify, slice, type Flat } from './geo';
import type { Mode, RawRegion, RealEdge, RealNetwork, RealStation, Region, Zone } from './region';

export interface SkCfg { cell: number; dil: number; hole: number; spur: number; reach: number; vmax: number; vmin: number; z?: number } // z : échelle du relevé, 1 pour une région, davantage pour un pays
const CFG: Record<Mode, SkCfg> = {
  rail: { cell: 25, dil: 1, hole: 260, spur: 700, reach: 260, vmax: 140, vmin: 60 },
  metro: { cell: 15, dil: 1, hole: 120, spur: 250, reach: 160, vmax: 80, vmin: 40 },
  tram: { cell: 12, dil: 1, hole: 60, spur: 150, reach: 90, vmax: 60, vmin: 25 },
};

/** Amincissement de Zhang-Suen sur la liste des pixels actifs. */
function thin(g: Uint8Array, w: number, active: number[]) {
  const nb = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  for (let changed = true; changed; ) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const del: number[] = [];
      for (const i of active) {
        if (!g[i]) continue;
        let b = 0, a = 0; const v: number[] = [];
        for (let k = 0; k < 8; k++) { v[k] = g[i + nb[k]]; b += v[k]; }
        if (b < 2 || b > 6) continue;
        for (let k = 0; k < 8; k++) if (!v[k] && v[(k + 1) & 7]) a++;
        if (a !== 1) continue;
        if (pass === 0 ? v[0] * v[2] * v[4] || v[2] * v[4] * v[6] : v[0] * v[2] * v[6] || v[0] * v[4] * v[6]) continue;
        del.push(i);
      }
      for (const i of del) g[i] = 0;
      if (del.length) changed = true;
    }
    active = active.filter((i) => g[i]);
  }
  return active;
}

interface GEdge { a: number; b: number; pts: Flat; dead?: boolean }

function skeleton(lines: Flat[], cfg: SkCfg): { nodes: [number, number][]; edges: GEdge[] } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of lines) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  const c = cfg.cell, pad = 6; x0 -= pad * c; y0 -= pad * c;
  const w = Math.ceil((x1 - x0) / c) + pad, h = Math.ceil((y1 - y0) / c) + pad;
  const g = new Uint8Array(w * h);
  for (const p of lines) for (let i = 0; i + 3 < p.length; i += 2) {
    const n = Math.max(1, Math.ceil(hyp(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / (c * 0.4)));
    for (let q = 0; q <= n; q++) {
      const X = Math.floor((p[i] + ((p[i + 2] - p[i]) * q) / n - x0) / c), Y = Math.floor((p[i + 1] + ((p[i + 3] - p[i + 1]) * q) / n - y0) / c);
      for (let dy = -cfg.dil; dy <= cfg.dil; dy++) for (let dx = -cfg.dil; dx <= cfg.dil; dx++) g[(Y + dy) * w + X + dx] = 1;
    }
  }
  // Bouche les petits trous (faisceaux de gares, voies écartées) près des voies.
  const seen = new Uint8Array(w * h);
  for (let s = w + 1; s < g.length - w - 1; s++) {
    if (g[s] || seen[s] || !g[s - 1]) continue;
    const st = [s], comp: number[] = []; seen[s] = 1; let big = false;
    while (st.length) {
      const i = st.pop()!; comp.push(i);
      if (comp.length > cfg.hole) { big = true; break; }
      for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < g.length && !g[j] && !seen[j]) { seen[j] = 1; st.push(j); }
    }
    if (big) { for (const i of st) seen[i] = 0; } else for (const i of comp) g[i] = 1;
  }
  let active: number[] = [];
  for (let i = w + 1; i < g.length - w - 1; i++) if (g[i]) active.push(i);
  active = thin(g, w, active);

  // Pixels → graphe. Les amas de pixels de degré ≠ 2 deviennent des nœuds.
  const nb8 = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1];
  const neigh = (i: number) => nb8.filter((d) => {
    if (!g[i + d]) return false;
    // une diagonale déjà couverte par un voisin orthogonal ne compte pas
    if (d === w + 1) return !g[i + 1] && !g[i + w]; if (d === w - 1) return !g[i - 1] && !g[i + w];
    if (d === -w + 1) return !g[i + 1] && !g[i - w]; if (d === -w - 1) return !g[i - 1] && !g[i - w];
    return true;
  }).map((d) => i + d);
  const nodeOf = new Map<number, number>(), nodes: [number, number][] = [];
  const xy = (i: number): [number, number] => [x0 + ((i % w) + 0.5) * c, y0 + (Math.floor(i / w) + 0.5) * c];
  const isN = new Set(active.filter((i) => neigh(i).length !== 2));
  for (const s of isN) {
    if (nodeOf.has(s)) continue;
    const st = [s], id = nodes.length; let sx = 0, sy = 0, n = 0; nodeOf.set(s, id);
    while (st.length) { const i = st.pop()!, [a, b] = xy(i); sx += a; sy += b; n++; for (const j of neigh(i)) if (isN.has(j) && !nodeOf.has(j)) { nodeOf.set(j, id); st.push(j); } }
    nodes.push([sx / n, sy / n]);
  }
  const edges: GEdge[] = [], used = new Set<number>();
  const walk = (from: number, first: number) => {
    const pix = [first]; let prev = from, cur = first;
    while (!nodeOf.has(cur)) {
      used.add(cur);
      const nx = neigh(cur).filter((j) => j !== prev && (!used.has(j) || nodeOf.has(j)));
      if (!nx.length) return null;
      prev = cur; cur = nx[0]; pix.push(cur);
    }
    return pix;
  };
  for (const [i, id] of nodeOf) for (const j of neigh(i)) {
    if (nodeOf.has(j) || used.has(j)) continue;
    const pix = walk(i, j); if (!pix) continue;
    const b = nodeOf.get(pix[pix.length - 1])!, pts: Flat = [...nodes[id]];
    for (const q of pix.slice(0, -1)) pts.push(...xy(q));
    pts.push(...nodes[b]);
    edges.push({ a: id, b, pts });
  }
  for (const i of active) { // boucles isolées
    if (nodeOf.has(i) || used.has(i)) continue;
    const id = nodes.length; nodes.push(xy(i)); nodeOf.set(i, id);
    const pix = walk(i, neigh(i)[0]); if (!pix) continue;
    const pts: Flat = [...nodes[id]]; for (const q of pix) pts.push(...xy(q));
    edges.push({ a: id, b: id, pts });
  }
  return { nodes, edges };
}

class Graph {
  adj = new Map<number, Set<GEdge>>();
  constructor(public nodes: [number, number][], public edges: GEdge[]) { for (const e of edges) this.link(e); }
  link(e: GEdge) { for (const n of [e.a, e.b]) { let s = this.adj.get(n); if (!s) this.adj.set(n, (s = new Set())); s.add(e); } }
  add(e: GEdge) { this.edges.push(e); this.link(e); }
  kill(e: GEdge) { e.dead = true; this.adj.get(e.a)?.delete(e); this.adj.get(e.b)?.delete(e); }
  deg(n: number) { let d = 0; for (const e of this.adj.get(n) ?? []) d += e.a === e.b ? 2 : 1; return d; }
  /** Contracte une arête courte : ses deux extrémités deviennent un seul nœud. */
  contract(e: GEdge) {
    const { a, b } = e; this.kill(e); if (a === b) return;
    const m: [number, number] = [(this.nodes[a][0] + this.nodes[b][0]) / 2, (this.nodes[a][1] + this.nodes[b][1]) / 2];
    for (const f of [...(this.adj.get(b) ?? [])]) {
      this.adj.get(b)!.delete(f); if (f.a === b) f.a = a; if (f.b === b) f.b = a; this.adj.get(a)!.add(f);
    }
    this.nodes[a] = m;
    for (const f of this.adj.get(a)!) { if (f.a === a) { f.pts[0] = m[0]; f.pts[1] = m[1]; } if (f.b === a) { f.pts[f.pts.length - 2] = m[0]; f.pts[f.pts.length - 1] = m[1]; } }
  }
  /** Fond les nœuds de degré 2 qui ne sont pas à conserver. */
  dissolve(keep: Set<number>) {
    for (const [n, s] of this.adj) {
      if (keep.has(n) || s.size !== 2) continue;
      const [e, f] = [...s]; if (e.a === e.b || f.a === f.b) continue;
      const p = e.b === n ? e.pts : rev(e.pts), q = f.a === n ? f.pts : rev(f.pts);
      const a = e.b === n ? e.a : e.b, b = f.a === n ? f.b : f.a;
      this.kill(e); this.kill(f); this.add({ a, b, pts: [...p, ...q.slice(2)] });
    }
  }
  live() { return this.edges.filter((e) => !e.dead); }
}
const rev = (p: Flat) => { const o: Flat = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };

function smooth(p: Flat, it: number): Flat {
  let q = p.slice();
  for (let k = 0; k < it; k++) { const r = q.slice(); for (let i = 2; i < q.length - 2; i++) r[i] = q[i] * 0.5 + (q[i - 2] + q[i + 2]) * 0.25; q = r; }
  return q;
}

function importMode(mode: Mode, raw: RawRegion, out: RealNetwork, cfg = CFG[mode]) {
  const src = raw.rails.filter((r) => r[0] === mode);
  if (!src.length) return;
  const z = cfg.z ?? 1, lines = src.map((r) => r[2]);
  const sk = skeleton(lines, cfg), g = new Graph(sk.nodes, sk.edges);
  const grid = new SegGrid<number>(60 * z); lines.forEach((p, i) => grid.add(p, i));

  // Gares : regroupe les points de même nom puis les accroche au graphe.
  const byName = new Map<string, { n: string; x: number; y: number; k: number }[]>();
  const merge = mode === 'rail' ? 700 : 350;
  for (const [n, x, y, m] of raw.stations) {
    if (m !== mode) continue;
    const l = byName.get(n) ?? []; byName.set(n, l);
    const o = l.find((q) => hyp(q.x - x, q.y - y) < merge);
    if (o) { o.x = (o.x * o.k + x) / (o.k + 1); o.y = (o.y * o.k + y) / (o.k + 1); o.k++; } else l.push({ n, x, y, k: 1 });
  }
  const keep = new Set<number>(), names = new Map<number, string>();
  for (let it = 0; it < 3; it++) for (const e of g.live()) if (flatLen(e.pts) < cfg.cell * 4 && e.a !== e.b && g.deg(e.a) > 1 && g.deg(e.b) > 1) g.contract(e);
  g.dissolve(keep);
  const minGap = (mode === 'rail' ? 260 : 130) * z;
  for (const l of byName.values()) for (const s of l) {
    let be: GEdge | null = null, bs = { d: Infinity, s: 0, x: 0, y: 0 };
    for (const e of g.edges) { if (e.dead) continue; const q = nearestOn(e.pts, s.x, s.y); if (q.d < bs.d) { bs = q; be = e; } }
    if (!be || bs.d > cfg.reach) continue;
    const L = flatLen(be.pts); let node = -1;
    if (bs.s < minGap && (bs.s <= L - bs.s)) node = be.a; else if (L - bs.s < minGap) node = be.b;
    if (node >= 0 && names.has(node)) { if (L < minGap * 2.2 || bs.s < 60 || L - bs.s < 60) continue; node = -1; }
    if (node < 0) {
      node = g.nodes.length; g.nodes.push([bs.x, bs.y]);
      const c = cumul(be.pts); g.kill(be);
      g.add({ a: be.a, b: node, pts: slice(be.pts, c, 0, bs.s) }); g.add({ a: node, b: be.b, pts: slice(be.pts, c, bs.s, L) });
    }
    keep.add(node); names.set(node, s.n);
  }
  // Élague les antennes sans gare (embranchements industriels, faisceaux), sauf en bord de carte.
  const border = (n: number) => Math.max(Math.abs(g.nodes[n][0]), Math.abs(g.nodes[n][1])) > raw.half - 400;
  for (let ch = true; ch; ) {
    ch = false;
    for (const e of g.live()) {
      const loose = [e.a, e.b].some((n) => g.deg(n) === 1 && !keep.has(n) && !(border(n) && flatLen(e.pts) > cfg.spur));
      if (loose || (e.a === e.b && flatLen(e.pts) < 1500 * z)) { g.kill(e); ch = true; }
    }
    g.dissolve(keep);
  }
  // Ne garde que les composantes desservant au moins deux gares.
  const comp = new Map<number, number>(); let nc = 0; const cnt: number[] = [];
  for (const e of g.live()) for (const s of [e.a]) {
    if (comp.has(s)) continue; const st = [s]; comp.set(s, nc); cnt[nc] = 0;
    while (st.length) { const n = st.pop()!; if (keep.has(n)) cnt[nc]++; for (const f of g.adj.get(n) ?? []) for (const m of [f.a, f.b]) if (!comp.has(m)) { comp.set(m, nc); st.push(m); } }
    nc++;
  }
  // Doublons : deux arêtes entre les mêmes nœuds et de longueur voisine n'en font qu'une.
  const pair = new Map<string, GEdge>();
  for (const e of g.live()) {
    if (cnt[comp.get(e.a)!] < 2) { g.kill(e); continue; }
    const k = e.a < e.b ? `${e.a}_${e.b}` : `${e.b}_${e.a}`, f = pair.get(k);
    if (f && flatLen(e.pts) < 2500 * z && flatLen(f.pts) < 2500 * z) g.kill(flatLen(e.pts) > flatLen(f.pts) ? e : f); else pair.set(k, e);
  }
  g.dissolve(keep);

  const idx = new Map<number, number>();
  const nid = (n: number) => { let i = idx.get(n); if (i === undefined) { i = out.nodes.length; out.nodes.push([Math.round(g.nodes[n][0]), Math.round(g.nodes[n][1])]); idx.set(n, i); } return i; };
  const across = (x: number, y: number, a: number, half: number) => {
    // nombre de voies coupées par une perpendiculaire
    const nx = -Math.sin(a), ny = Math.cos(a), hits: number[] = []; let lgv = 0;
    for (const i of grid.near(x, y, half)) {
      const p = lines[i];
      for (let k = 0; k + 3 < p.length; k += 2) {
        const u0 = (p[k] - x) * nx + (p[k + 1] - y) * ny, v0 = (p[k] - x) * ny - (p[k + 1] - y) * nx;
        const u1 = (p[k + 2] - x) * nx + (p[k + 3] - y) * ny, v1 = (p[k + 2] - x) * ny - (p[k + 3] - y) * nx;
        if (v0 > 0 === v1 > 0) continue;
        const u = u0 + ((u1 - u0) * v0) / (v0 - v1);
        if (Math.abs(u) <= half && !hits.some((h) => Math.abs(h - u) < 1.5)) { hits.push(u); lgv += src[i][1]; }
      }
    }
    return { n: hits.length, lgv: lgv > hits.length / 2, mean: hits.length ? hits.reduce((s, v) => s + v, 0) / hits.length : 0 };
  };
  for (const e of g.live()) {
    // Recale le squelette sur la moyenne des voies réelles, puis lisse.
    let p = resample(smooth(e.pts, 4), cfg.cell * 2); const q = p.slice(), nPts = p.length / 2;
    const counts: number[] = []; let lg = 0;
    for (let i = 1; i < nPts - 1; i++) {
      const a = Math.atan2(p[i * 2 + 3] - p[i * 2 - 1], p[i * 2 + 2] - p[i * 2 - 2]);
      const r = across(p[i * 2], p[i * 2 + 1], a, cfg.cell * 2.2);
      if (!r.n) continue; counts.push(r.n); if (r.lgv) lg++;
      q[i * 2] -= Math.sin(a) * r.mean; q[i * 2 + 1] += Math.cos(a) * r.mean;
    }
    p = smooth(q, mode === 'rail' ? 5 : 2);
    counts.sort((a, b) => a - b);
    const med = counts.length ? counts[Math.floor(counts.length * 0.4)] : 1, isL = lg > counts.length / 2 && counts.length > 4;
    // Vitesse : rayon typique le plus serré, mesuré sur une base longue pour ignorer le bruit.
    const c = cumul(p), L = c[c.length - 1], base = mode === 'rail' ? 260 : 70; const rs: number[] = [];
    for (let s = base; s < L - base; s += base / 2) { const A = at(p, c, s - base), B = at(p, c, s), C = at(p, c, s + base); rs.push(radius3(A.x, A.y, B.x, B.y, C.x, C.y)); }
    rs.sort((a, b) => a - b);
    const rq = rs.length ? rs[Math.floor(rs.length * 0.15)] : 400;
    const v = isL ? 300 : Math.min(cfg.vmax, Math.max(cfg.vmin, Math.round((4.6 * Math.sqrt(rq)) / 10) * 10));
    const s = simplify(p, (mode === 'rail' ? 3 : 2) * z).map((k) => Math.round(k));
    // Trois voies et plus : on exige que presque tout le parcours les montre, sinon c'est un faisceau de garage ou une bifurcation.
    const wide = counts.length > 5 ? counts[Math.floor(counts.length * 0.25)] : 2, tracks = med < 2 ? 1 : mode === 'rail' && L > 600 ? Math.min(4, Math.max(2, wide)) : 2;
    const ed: RealEdge = { a: nid(e.a), b: nid(e.b), pts: s, mode, tracks, v };
    [s[0], s[1]] = out.nodes[ed.a]; [s[s.length - 2], s[s.length - 1]] = out.nodes[ed.b];
    out.edges.push(ed);
  }
  for (const [n, name] of names) {
    if (!idx.has(n)) continue;
    const e = [...g.adj.get(n)!][0], c = cumul(e.pts), s = e.a === n ? Math.min(60, c[c.length - 1] / 2) : Math.max(0, c[c.length - 1] - 60), q = at(e.pts, c, s);
    const k = across(g.nodes[n][0], g.nodes[n][1], q.a, mode === 'rail' ? 90 : 25).n;
    const st: RealStation = { node: idx.get(n)!, name, platforms: mode === 'rail' ? Math.min(12, Math.max(1, k > 4 ? Math.round(k * 0.7) : k)) : 2, mode };
    out.stations.push(st);
  }
}

export function importNetwork(raw: RawRegion, cfg?: SkCfg): RealNetwork {
  const out: RealNetwork = { nodes: [], edges: [], stations: [] };
  if (cfg) importMode('rail', raw, out, cfg); else for (const m of ['rail', 'metro', 'tram'] as Mode[]) importMode(m, raw, out);
  return out;
}

/** Regroupe la grille de population en zones : fines en ville, larges à la campagne. */
export function buildZones(raw: RawRegion): Zone[] {
  const N = raw.gridN, cell = (2 * raw.half) / N, z: Zone[] = [];
  const rec = (i: number, j: number, n: number) => {
    let p = 0, w = 0, sx = 0, sy = 0, jb = 0;
    for (let a = i; a < Math.min(N, i + n); a++) for (let b = j; b < Math.min(N, j + n); b++) {
      const q = raw.pop[a * N + b], e = raw.jobs[a * N + b], t = q + e; if (!t) continue;
      p += q; jb += e; w += t; sx += t * (-raw.half + (b + 0.5) * cell); sy += t * (raw.half - (a + 0.5) * cell);
    }
    if (p + jb < 150) return;
    if ((n > 16 && p + jb > 800) || (n > 4 && p + jb > 7000)) { const h = n / 2; rec(i, j, h); rec(i, j + h, h); rec(i + h, j, h); rec(i + h, j + h, h); return; }
    z.push({ name: '', x: Math.round(sx / w), y: Math.round(sy / w), pop: p, jobs: jb, size: n * cell });
  };
  for (let i = 0; i < N; i += 32) for (let j = 0; j < N; j += 32) rec(i, j, 32);
  for (const q of z) q.name = nameAt(raw.places, q.x, q.y);
  return z;
}

export function nameAt(places: RawRegion['places'], x: number, y: number): string {
  let b = Infinity, n = tr`Lieu-dit`;
  // portée relative : un hameau ne l'emporte que tout près
  for (const [nm, px, py, r] of places) { const d = hyp(px - x, py - y) * [0.8, 0.8, 1, 0.75, 2.6][r]; if (d < b) { b = d; n = nm; } }
  return n;
}

export function buildRegion(raw: RawRegion): Region {
  const real = importNetwork(raw), zones = buildZones(raw);
  const f = 2, M = raw.gridN / f, dens = new Array(M * M).fill(0);
  for (let i = 0; i < raw.gridN; i++) for (let j = 0; j < raw.gridN; j++) dens[Math.floor(i / f) * M + Math.floor(j / f)] += raw.pop[i * raw.gridN + j];
  const { id, name, area, lon, lat, half, places, water, rivers, forest, urban, roads, airports, fret } = raw;
  return { id, name, area, lon, lat, half, places: places.filter((p) => p[3] < 4), zones, real, densN: M, dens, water, rivers, forest, urban, roads, airports, fret };
}
