// Itinéraires des lignes : plus court chemin, profil de vitesse, éléments de signalisation.
import type { TrainType } from './catalog';
import { KINDS } from './catalog';
import { blockCount, type Network, type TEdge } from './network';

export interface Leg { e: number; fwd: boolean; s0: number; s1: number }
export interface Stop { st: number; s: number; rev: boolean }
/** Élément réservable le long du parcours : canton, nœud (bifurcation) ou quai. */
export interface El { t: 'b' | 'n' | 'p'; key: number; s0: number; s1: number; arr: number; out: number; single: boolean; pair?: string; chain?: Chain }
/** Section de voie unique à verrouiller d'un bloc, jusqu'au prochain point de croisement. */
export interface Chain { edges: { e: number; fwd: boolean; end: number }[]; plats: number[] /* index d'éléments quai */ }
export interface Path { legs: Leg[]; stops: Stop[]; L: number; v: Float32Array; els: El[]; stopEl: number[]; arr: number[]; dep: number[] }
export const DS = 20;

class Heap { a: [number, number][] = [];
  push(k: number, v: number) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, r = a[0], l = a.pop()!; if (a.length) { a[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return r; }
}
export const usable = (e: TEdge, t: TrainType) => t.modes.includes(KINDS[e.kind].mode) && (!t.elec || e.elec);
const runTime = (e: TEdge, vmax: number) => { let s = 0; for (const [a, b, v] of e.speeds) s += (b - a) / (Math.min(v, vmax) / 3.6); return s; };

/** Relie deux gares. `inE` : arête d'arrivée du tronçon précédent (0 si départ). */
function route(net: Network, from: number, to: number, inE: number, t: TrainType): { e: number; fwd: boolean }[] | null {
  const best = new Map<number, number>(), prev = new Map<number, number>(), h = new Heap();
  const key = (e: number, fwd: boolean) => e * 2 + (fwd ? 1 : 0);
  const relax = (k: number, c: number, p: number) => { if (c < (best.get(k) ?? Infinity)) { best.set(k, c); prev.set(k, p); h.push(c, k); } };
  for (const id of net.adj.get(from) ?? []) {
    const e = net.edges.get(id)!; if (!usable(e, t)) continue;
    const pen = inE && (id === inE || !net.smooth(net.edges.get(inE)!, e, from)) ? 240 : 0;
    relax(key(id, e.a === from), runTime(e, t.v) + pen, -1);
  }
  while (h.a.length) {
    const [c, k] = h.pop(); if (c > best.get(k)!) continue;
    const e = net.edges.get(k >> 1)!, n = k & 1 ? e.b : e.a;
    if (n === to) { const o: { e: number; fwd: boolean }[] = []; for (let q = k; q !== -1; q = prev.get(q)!) o.push({ e: q >> 1, fwd: !!(q & 1) }); return o.reverse(); }
    for (const id of net.adj.get(n)!) { const f = net.edges.get(id)!; if (id === e.id || !usable(f, t) || !net.smooth(e, f, n)) continue; relax(key(id, f.a === n), c + runTime(f, t.v) + 2, k); }
  }
  return null;
}

export type PathError = { from: number; to: number; why: string };
export function buildPath(net: Network, stops: number[], t: TrainType): Path | PathError {
  const legs: Leg[] = [], out: Stop[] = []; let s = 0, inE = 0;
  for (let i = 0; i < stops.length; i++) {
    const st = net.stations.get(stops[i]); if (!st) return { from: stops[i], to: stops[i], why: 'Gare supprimée' };
    out.push({ st: st.id, s, rev: false });
    if (i === stops.length - 1) break;
    const nx = net.stations.get(stops[i + 1]); if (!nx) return { from: st.id, to: stops[i + 1], why: 'Gare supprimée' };
    const r = route(net, st.node, nx.node, inE, t);
    if (!r) return { from: st.id, to: nx.id, why: `Pas de voie utilisable entre ${st.name} et ${nx.name}. Si le train doit rebrousser, ajoute la gare intermédiaire ; vérifie aussi la caténaire` };
    if (inE && (r[0].e === inE || !net.smooth(net.edges.get(inE)!, net.edges.get(r[0].e)!, st.node))) out[i].rev = true;
    for (const q of r) { const L = net.edges.get(q.e)!.len; legs.push({ ...q, s0: s, s1: s + L }); s += L; }
    inE = r[r.length - 1].e;
  }
  return finish(net, legs, out, t);
}
export function reversePath(net: Network, p: Path, t: TrainType): Path {
  const legs = [...p.legs].reverse().map((l): Leg => ({ e: l.e, fwd: !l.fwd, s0: p.L - l.s1, s1: p.L - l.s0 }));
  return finish(net, legs, [...p.stops].reverse().map((q) => ({ st: q.st, s: p.L - q.s, rev: q.rev })), t);
}

/** Point d'arrêt de l'avant du train pour l'arrêt i. */
export function stopFront(p: { stops: Stop[]; L: number }, i: number, len: number) {
  return i === 0 ? len : i === p.stops.length - 1 ? p.L : p.stops[i].s + len / 2;
}

function finish(net: Network, legs: Leg[], stops: Stop[], t: TrainType): Path {
  const L = legs[legs.length - 1].s1, n = Math.ceil(L / DS) + 1, v = new Float32Array(n).fill(t.v / 3.6);
  for (const l of legs) for (const [a, b, k] of net.edges.get(l.e)!.speeds) {
    const E = l.s1 - l.s0, x = l.s0 + (l.fwd ? a : E - b), y = l.s0 + (l.fwd ? b : E - a);
    for (let i = Math.floor(x / DS); i <= Math.min(n - 1, Math.floor(y / DS)); i++) v[i] = Math.min(v[i], k / 3.6);
  }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * t.b * DS));

  // Éléments de signalisation
  const els: El[] = [], stopEl: number[] = [], stopAt = new Map(stops.map((q, i) => [Math.round(q.s * 10), i]));
  const nodeAt = (i: number) => (i < legs.length ? (legs[i].fwd ? net.edges.get(legs[i].e)!.a : net.edges.get(legs[i].e)!.b) : legs[i - 1].fwd ? net.edges.get(legs[i - 1].e)!.b : net.edges.get(legs[i - 1].e)!.a);
  const margin = (i: number, side: 0 | 1) => { // demi-emprise du nœud i côté arête précédente (0) ou suivante (1)
    const lg = side ? legs[i] : legs[i - 1]; if (!lg) return 0;
    const N = net.nodes.get(nodeAt(i))!, len = lg.s1 - lg.s0;
    if (N.st) { const pl = net.stations.get(N.st)!.len, term = i === 0 || i === legs.length; return Math.min(term ? pl + 20 : pl / 2 + 10, len * 0.45); }
    return net.adj.get(N.id)!.length > 2 ? Math.min(KINDS[net.edges.get(lg.e)!.kind].mode === 'rail' ? 40 : 14, len * 0.2) : 0;
  };
  for (let i = 0; i <= legs.length; i++) {
    const s = i < legs.length ? legs[i].s0 : L, N = net.nodes.get(nodeAt(i))!, m0 = margin(i, 0), m1 = margin(i, 1), prev = legs[i - 1];
    if (N.st) { const q = stopAt.get(Math.round(s * 10)); if (q !== undefined) stopEl[q] = els.length; els.push({ t: 'p', key: N.st, s0: s - m0, s1: s + m1, arr: prev ? prev.e : -1, out: legs[i] ? legs[i].e : prev.e, single: net.edges.get(legs[i] ? legs[i].e : prev.e)!.tracks === 1 }); }
    else if (m0 + m1 > 0) {
      const dbl = prev && legs[i] && net.edges.get(prev.e)!.tracks === 2 && net.edges.get(legs[i].e)!.tracks === 2;
      els.push({ t: 'n', key: N.id, s0: s - m0, s1: s + m1, arr: prev ? prev.e : -1, out: 0, single: false, pair: dbl ? `${prev!.e}>${legs[i].e}` : undefined });
    }
    if (i === legs.length) break;
    const lg = legs[i], e = net.edges.get(lg.e)!, a = lg.s0 + m1, b = lg.s1 - margin(i + 1, 0), k = blockCount(e);
    for (let q = 0; q < k; q++) {
      const g = lg.fwd ? q : k - 1 - q, x = Math.max(a, lg.s0 + (q * e.len) / k), y = Math.min(b, lg.s0 + ((q + 1) * e.len) / k);
      if (y - x < 1) continue;
      els.push({ t: 'b', key: (e.id * 1024 + g) * 2 + (e.tracks === 2 && lg.fwd ? 1 : 0), s0: x, s1: y, arr: e.id, out: 0, single: e.tracks === 1 });
    }
  }
  // Sections de voie unique
  const isPass = (x: El) => x.t === 'p' && net.stations.get(x.key)!.platforms >= 2;
  let open = false;
  for (let i = 0; i < els.length; i++) {
    const x = els[i];
    if (isPass(x) || (x.t === 'b' && !x.single)) { open = false; continue; }
    if (open || x.t !== 'b' || !x.single) continue;
    open = true; const ch: Chain = { edges: [], plats: [] };
    for (let j = i; j < els.length; j++) {
      const y = els[j]; if (y.t === 'b') { if (!y.single) break; const l = ch.edges[ch.edges.length - 1]; if (l && l.e === y.arr) l.end = y.s1; else ch.edges.push({ e: y.arr, fwd: legs.find((g) => g.e === y.arr && y.s0 >= g.s0 - 1 && y.s1 <= g.s1 + 1)!.fwd, end: y.s1 }); }
      if (y.t === 'p') { ch.plats.push(j); if (isPass(y)) break; }
    }
    x.chain = ch;
  }
  const p: Path = { legs, stops, L, v, els, stopEl, arr: [], dep: [] };
  timetable(p, t); return p;
}

/** Avance d'un pas : vitesse suivante en visant `end` (arrêt ou limite d'autorisation). */
export function drive(t: TrainType, p: Path, s: number, v: number, end: number, dt: number): number {
  const i = Math.min(p.v.length - 1, Math.max(0, Math.floor(s / DS))), d = Math.max(0, end - s);
  const lim = Math.min(p.v[i], p.v[Math.min(p.v.length - 1, i + 1)] + 0.5, Math.sqrt(2 * t.b * 0.85 * d) + 0.05, d / dt);
  if (v > lim) return Math.max(lim, v - t.b * 1.3 * dt);
  const a = Math.min(t.a, t.p / Math.max(v, 1)) * (1 - 0.35 * (v / (t.v / 3.6)) ** 2);
  return Math.min(lim, v + a * dt);
}

/** Marche-type sans gêne, majorée de 6 % : sert de grille horaire. */
function timetable(p: Path, t: TrainType) {
  let s = t.len, time = 0; p.arr[0] = 0; p.dep[0] = 0;
  for (let i = 1; i < p.stops.length; i++) {
    const end = stopFront(p, i, t.len); let v = 0, k = 0;
    while (end - s > 0.5 && k++ < 60000) { v = drive(t, p, s, v, end, 1); s += Math.max(v, 0.3); time += 1; }
    s = end; p.arr[i] = Math.round(time * 1.06); const dw = t.dwell + (p.stops[i].rev ? 240 : 0); time += dw; p.dep[i] = p.arr[i] + dw;
  }
}
