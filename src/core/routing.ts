// Itinéraires des lignes : plus court chemin, profil de vitesse, éléments de signalisation.
import { tr } from './langue';
import type { TrainType } from './catalog';
import { KINDS } from './catalog';
import { limitOf, shut } from './chantier';
import { angDiff, at, clamp } from './geo';
import { blockCount, type Network, type TEdge } from './network';

export interface Leg { e: number; fwd: boolean; s0: number; s1: number }
export interface Stop { st: number; s: number; rev: boolean }
/** Élément réservable le long du parcours : canton, nœud (bifurcation) ou quai. `leg` : tronçon parcouru, ou celui qui suit le nœud ou la gare. */
export interface El { t: 'b' | 'n' | 'p'; key: number; s0: number; s1: number; arr: number; out: number; single: boolean; leg: number; chain?: Chain }
/** Section de voie unique à verrouiller d'un bloc, jusqu'au prochain point de croisement. */
export interface Chain { edges: { e: number; fwd: boolean; end: number }[]; plats: number[] /* index d'éléments quai */ }
export interface Path { legs: Leg[]; stops: Stop[]; L: number; v: Float32Array; els: El[]; stopEl: number[]; arr: number[]; dep: number[] }
export const DS = 20;

class Heap { a: [number, number][] = [];
  push(k: number, v: number) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, r = a[0], l = a.pop()!; if (a.length) { a[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return r; }
}
/** lgv : sur la carte nationale, les vraies lignes à grande vitesse sont réservées aux trains rapides. */
export const usable = (e: TEdge, t: TrainType, lgv = false) => t.modes.includes(KINDS[e.kind].mode) && (!t.elec || e.elec) && !(lgv && e.kind === 'hsl' && e.imported && t.v < 250);
const runTime = (e: TEdge, vmax: number) => { let s = 0; for (const [a, b, v] of e.speeds) s += (b - a) / (Math.min(v, vmax, limitOf(e)) / 3.6); return s; };

/** Relie deux gares. `inE` : arête d'arrivée du tronçon précédent (0 si départ). `soon` : compte aussi les voies en construction. */
function route(net: Network, from: number, to: number, inE: number, t: TrainType, soon: boolean): { e: number; fwd: boolean }[] | null {
  const best = new Map<number, number>(), prev = new Map<number, number>(), h = new Heap();
  const key = (e: number, fwd: boolean) => e * 2 + (fwd ? 1 : 0);
  const relax = (k: number, c: number, p: number) => { if (c < (best.get(k) ?? Infinity)) { best.set(k, c); prev.set(k, p); h.push(c, k); } };
  for (const id of net.adj.get(from) ?? []) {
    const e = net.edges.get(id)!; if (!usable(e, t, net.terrain.r.grand) || (!soon && shut(e))) continue;
    const pen = inE && (id === inE || !net.smooth(net.edges.get(inE)!, e, from)) ? 240 : 0;
    relax(key(id, e.a === from), runTime(e, t.v) + pen, -1);
  }
  while (h.a.length) {
    const [c, k] = h.pop(); if (c > best.get(k)!) continue;
    const e = net.edges.get(k >> 1)!, n = k & 1 ? e.b : e.a;
    if (n === to) { const o: { e: number; fwd: boolean }[] = []; for (let q = k; q !== -1; q = prev.get(q)!) o.push({ e: q >> 1, fwd: !!(q & 1) }); return o.reverse(); }
    for (const id of net.adj.get(n)!) { const f = net.edges.get(id)!; if (id === e.id || !usable(f, t, net.terrain.r.grand) || (!soon && shut(f)) || !net.smooth(e, f, n)) continue; relax(key(id, f.a === n), c + runTime(f, t.v) + 2, k); }
  }
  return null;
}

export type PathError = { from: number; to: number; why: string };
export function buildPath(net: Network, stops: number[], t: TrainType, soon = false): Path | PathError {
  const legs: Leg[] = [], out: Stop[] = []; let s = 0, inE = 0;
  for (let i = 0; i < stops.length; i++) {
    const st = net.stations.get(stops[i]); if (!st) return { from: stops[i], to: stops[i], why: tr`Gare supprimée` };
    out.push({ st: st.id, s, rev: false });
    if (i === stops.length - 1) break;
    const nx = net.stations.get(stops[i + 1]); if (!nx) return { from: st.id, to: stops[i + 1], why: tr`Gare supprimée` };
    const r = route(net, st.node, nx.node, inE, t, soon);
    if (!r) return { from: st.id, to: nx.id, why: tr`Pas de voie utilisable entre ${st.name} et ${nx.name}. Si le train doit rebrousser, ajoute la gare intermédiaire ; vérifie aussi la caténaire${net.terrain.r.grand && t.v < 250 ? tr`, et que le trajet n’emprunte pas une ligne à grande vitesse, réservée aux trains à 250 km/h et plus` : ''}` };
    if (inE && (r[0].e === inE || !net.smooth(net.edges.get(inE)!, net.edges.get(r[0].e)!, st.node))) out[i].rev = true;
    for (const q of r) { const L = net.edges.get(q.e)!.len; legs.push({ ...q, s0: s, s1: s + L }); s += L; }
    inE = r[r.length - 1].e;
  }
  return finish(net, legs, out, t);
}
/** Trajet à vide entre un dépôt et un terminus ; au besoin, rebrousse dans une gare de la ligne. */
export function depotPath(net: Network, depot: number, end: number, stops: number[], t: TrainType, soon = false): Path | null {
  const p = buildPath(net, [depot, end], t, soon); if (!('why' in p)) return p; const D = net.stations.get(depot); if (!D) return null;
  const via = [...new Set(stops)].filter((s) => s !== end && net.stations.get(s)).sort((a, b) => { const A = net.stations.get(a)!, B = net.stations.get(b)!; return Math.hypot(A.x - D.x, A.y - D.y) - Math.hypot(B.x - D.x, B.y - D.y); }).slice(0, 6);
  for (const v of via) { const q = buildPath(net, [depot, v, end], t, soon); if (!('why' in q)) return q; } return null;
}
export function reversePath(net: Network, p: Path, t: TrainType): Path {
  const legs = [...p.legs].reverse().map((l): Leg => ({ e: l.e, fwd: !l.fwd, s0: p.L - l.s1, s1: p.L - l.s0 }));
  return finish(net, legs, [...p.stops].reverse().map((q) => ({ st: q.st, s: p.L - q.s, rev: q.rev })), t);
}

/** Même tracé, autres arrêts ou autre longueur de train : services express et rames accouplées. */
export const retime = (net: Network, p: Path, stops: Stop[], t: TrainType): Path => finish(net, p.legs, stops, t);

/** Point d'arrêt de l'avant du train pour l'arrêt i. */
export function stopFront(p: { stops: Stop[]; L: number }, i: number, len: number) {
  return i === 0 ? len : i === p.stops.length - 1 ? p.L : p.stops[i].s + len / 2;
}
/** Temps avant l'arrêt i : celui de l'horaire, ou davantage si le train a pris du retard depuis son dernier arrêt. */
export const reste = (t: { sched: number; delay: number }, p: Pick<Path, 'arr' | 'dep' | 'stops' | 'L'>, i: number, D: number, len: number, now: number) => { const o = i ? stopFront(p, i - 1, len) : 0, l = stopFront(p, i, len) - o; return Math.max(0, t.sched + p.arr[i] + Math.max(0, t.delay) - now, i && l > 0 ? (p.arr[i] - p.dep[i - 1]) * Math.min(1, D / l) : 0); };

function finish(net: Network, legs: Leg[], stops: Stop[], t: TrainType): Path {
  const p = shape(net, legs, stops, t, true);
  // une panne imprévue ralentit les trains sans changer l'horaire affiché
  if (legs.some((l) => net.edges.get(l.e)!.fault)) { const q = shape(net, legs, stops, t, false); p.arr = q.arr; p.dep = q.dep; }
  return p;
}
function shape(net: Network, legs: Leg[], stops: Stop[], t: TrainType, faults: boolean): Path {
  const L = legs[legs.length - 1].s1, n = Math.ceil(L / DS) + 1, v = new Float32Array(n).fill(t.v / 3.6);
  const cap = (x: number, y: number, k: number) => { for (let i = Math.max(0, Math.floor(x / DS)); i <= Math.min(n - 1, Math.floor(y / DS)); i++) v[i] = Math.min(v[i], k / 3.6); };
  for (const l of legs) { const E = net.edges.get(l.e)!, len = l.s1 - l.s0; for (const [a, b, k] of E.speeds) cap(l.s0 + (l.fwd ? a : len - b), l.s0 + (l.fwd ? b : len - a), Math.min(k, faults || !E.fault ? limitOf(E) : 999)); }
  // Environnement : rue dense pour les tramways, aiguilles prises en voie déviée, arrivée sur butoir.
  for (const l of legs) { const E = net.edges.get(l.e)!; if (E.kind !== 'tram' || E.struct[0]?.[2] === 'tunnel') continue; for (let s = l.s0; s < l.s1; s += 60) { const q = at(E.pts, E.cum, l.fwd ? s - l.s0 : l.s1 - s), d = net.terrain.dens(q.x, q.y); cap(s, s + 59, d > 14000 ? 30 : d > 7000 ? 40 : d > 2500 ? 50 : 70); } }
  for (let i = 1; i < legs.length; i++) {
    const e = net.edges.get(legs[i - 1].e)!, f = net.edges.get(legs[i].e)!, nd = legs[i].fwd ? f.a : f.b, adj = net.adj.get(nd)!; if (adj.length < 3 || net.nodes.get(nd)!.st) continue;
    const dev = (z: TEdge) => Math.abs(angDiff(net.heading(z, nd), net.heading(e, nd) + Math.PI)), d = dev(f), rail = KINDS[f.kind].mode === 'rail', straight = adj.every((z) => z === e.id || z === f.id || dev(net.edges.get(z)!) > d - 0.03);
    if (f.kind === 'tram') cap(legs[i].s0 - 15, legs[i].s0 + 15, 25); else if (!straight) cap(legs[i].s0 - 30, legs[i].s0 + 60, rail ? (d < 0.12 ? 130 : d < 0.35 ? 90 : 60) : 40);
  }
  const mode = net.stations.get(stops[stops.length - 1].st)!; cap(L - (mode.mode === 'tram' ? 25 : 60), L, mode.depot ? 15 : 30);
  // le train ne reprend sa vitesse qu'une fois sorti en entier de la zone limitée
  const tail = Math.ceil(t.len / DS), raw = v.slice(); for (let i = 0; i < n; i++) for (let k = 1; k <= tail && i - k >= 0; k++) if (raw[i - k] < v[i]) v[i] = raw[i - k];
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * t.b * 0.92 * DS));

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
    if (N.st) { const q = stopAt.get(Math.round(s * 10)); if (q !== undefined) stopEl[q] = els.length; els.push({ t: 'p', key: N.st, s0: s - m0, s1: s + m1, arr: prev ? prev.e : -1, out: legs[i] ? legs[i].e : prev.e, single: net.edges.get(legs[i] ? legs[i].e : prev.e)!.tracks === 1, leg: i }); }
    else if (m0 + m1 > 0) els.push({ t: 'n', key: N.id, s0: s - m0, s1: s + m1, arr: prev ? prev.e : -1, out: legs[i] ? legs[i].e : -1, single: false, leg: i });
    if (i === legs.length) break;
    const lg = legs[i], e = net.edges.get(lg.e)!, a = lg.s0 + m1, b = lg.s1 - margin(i + 1, 0), k = blockCount(e);
    for (let q = 0; q < k; q++) {
      const g = lg.fwd ? q : k - 1 - q, x = Math.max(a, lg.s0 + (q * e.len) / k), y = Math.min(b, lg.s0 + ((q + 1) * e.len) / k);
      if (y - x < 1) continue;
      els.push({ t: 'b', key: e.id * 1024 + g, s0: x, s1: y, arr: e.id, out: 0, single: e.tracks === 1, leg: i });
    }
  }
  // Sections de voie unique
  const isPass = (x: El) => { const S = x.t === 'p' && net.stations.get(x.key)!; return !!S && S.platforms >= 2 && (!!S.depot || S.len + 40 >= t.len); }; // un train plus long que l'évitement ne peut pas s'y croiser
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
  timetable(net, p, t); return p;
}

/** Vitesse autorisée à l'abscisse s, courbes de freinage comprises. */
export function vmaxAt(p: Path, s: number): number {
  const x = clamp(s / DS, 0, p.v.length - 1), i = Math.floor(x), a = p.v[i], b = p.v[Math.min(p.v.length - 1, i + 1)]; return b < a ? Math.sqrt(a * a + (b * b - a * a) * (x - i)) : a;
}
export interface Body { s: number; v: number; a: number }
export interface Env { grip: number; power: number; vmax: number } // adhérence, puissance disponible, plafond (m/s)
export const CLEAR: Env = { grip: 1, power: 1, vmax: 999 };
/**
 * Avance d'un pas de temps. Démarrage limité par l'adhérence puis par la puissance, résistance de l'air,
 * freinage de service progressif, à-coups bornés. `end` : point à ne jamais dépasser (arrêt ou signal fermé).
 */
export function drive(t: TrainType, p: Path, m: Body, end: number, dt: number, env: Env = CLEAR): number {
  const top = t.v / 3.6, b = t.b * env.grip, J = t.modes[0] === 'rail' ? 0.65 : 1.0, v = m.v, d = Math.max(0, end - m.s);
  const x = m.s + v * (dt * 0.5 + (0.45 * b) / J), dx = Math.max(0, end - x); // anticipe le temps de serrage des freins
  let vt = Math.min(vmaxAt(p, x), vmaxAt(p, m.s) + 0.3, Math.sqrt(2 * b * 0.86 * dx), env.vmax); if (d > 0.12 && env.vmax > 0) vt = Math.max(vt, 0.35);
  const top3 = t.p / (top * 1.06) - 0.015, res = 0.015 + (Math.max(0.01, top3) * v * v) / (top * 1.06) ** 2, pull = Math.min(t.a * env.grip, (t.p * env.power) / Math.max(v, 1)) - res;
  const want = clamp((vt - v) / Math.max(0.7, dt), -b * 1.25, Math.max(-res, pull)), hard = v > vt + 1.5 ? 2.2 : 1;
  const a = clamp(want, m.a - J * dt * hard, m.a + J * dt); let w = Math.max(0, v + a * dt);
  w = Math.min(w, Math.sqrt(2 * b * 1.45 * d) + 0.05, d / dt); const ds = Math.min(d, ((v + w) / 2) * dt); m.a = w > 0 ? clamp((w - v) / dt, -b * 1.5, t.a) : 0; m.v = w; m.s += ds; return ds;
}

/** Marche-type sans gêne, avec une marge de régularité : sert de grille horaire. */
function timetable(net: Network, p: Path, t: TrainType) {
  let time = 0; const m: Body = { s: t.len, v: 0, a: 0 }, k0 = t.modes[0] === 'rail' ? 1.07 : 1.09; p.arr[0] = 0; p.dep[0] = 0;
  for (let i = 1; i < p.stops.length; i++) {
    const end = stopFront(p, i, t.len); let k = 0, run = 0; m.v = m.a = 0;
    while (end - m.s > 0.15 && k++ < 60000) { drive(t, p, m, end, 1); run++; }
    m.s = end; time += run * k0; p.arr[i] = Math.round(time); time += (t.fret && net.stations.get(p.stops[i].st)?.site === undefined ? 60 : t.dwell) + (p.stops[i].rev ? 240 : 0); // un train de fret ne charge que dans un terminal
    p.dep[i] = Math.round(time);
  }
}
