// Où se trouve chaque chose au mètre près : voies d'une section, quais, places de dépôt et rames. Partagé par la carte et par le décor en trois dimensions.
import { DEPOT, slotsOf, TRAIN } from '../core/catalog';
import { at, clamp, slice, type Flat } from '../core/geo';
import { laneAt, lanesOf, type Layout, type Network, type Station, type TEdge } from '../core/network';
import type { Path } from '../core/routing';
import type { Sim, Train } from '../core/sim';

export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export interface Axe { p: Flat; off: number[]; s0: number; s1: number }
const strips = new WeakMap<TEdge, { key: (Layout | null)[]; g: Axe[] }>();
/** Voies d'une section vue de près. Aux gares où les quais écartent certaines voies, celles-ci s'arrêtent à l'aiguillage et le plan de la gare prend le relais. */
export function axes(net: Network, e: TEdge): Axe[] {
  const key = [e.a, e.b].map((n) => { const s = net.nodes.get(n)!.st, S = s ? net.stations.get(s) : undefined; return S && !S.depot ? net.layout(S) : null; }), old = strips.get(e); if (old && old.key[0] === key[0] && old.key[1] === key[1]) return old.g;
  const n = e.tracks, all = Array.from({ length: n }, (_, i) => laneAt(i, n)), cut = (Y: Layout | null, end: boolean): [number, Set<number>] => {
    const out = new Set<number>(), sd = Y ? Y.ids.indexOf(e.id) : -1; if (!Y || sd < 0) return [0, out]; const sg = (sd === 0) !== end ? 1 : -1; // repère de la section par rapport à l'axe de la gare
    all.forEach((v, i) => { const k = Y.ends[sd].findIndex((q) => Math.abs(q - v * sg) < 0.1); if (k < 0 || Math.abs(Y.tracks[k] - v * sg) > 0.1) out.add(i); }); return [out.size ? (sd ? -Y.u0 : Y.u1) + Y.throat : 0, out];
  };
  const [a, A] = cut(key[0], false), [b, B] = cut(key[1], true), g: Axe[] = [], part = (off: number[], s0: number, s1: number) => { if (off.length && s1 > s0 + 1) g.push({ p: s0 < 0.5 && s1 > e.len - 0.5 ? e.pts : slice(e.pts, e.cum, s0, s1), off, s0, s1 }); };
  if (!A.size && !B.size) part(all, 0, e.len); else { const s1 = Math.max(a, e.len - b); part(all.filter((_, i) => !A.has(i)), 0, a); part(all.filter((_, i) => !B.has(i)), s1, e.len); part(all, a, s1); }
  strips.set(e, { key, g }); return g;
}
/** Point de la gare à u mètres le long des quais et v mètres à droite de l'axe : x, y et cap. */
export function surGare(net: Network, s: Station, Y: Layout, u: number, v: number): [number, number, number] {
  const e = net.edges.get(u >= 0 ? Y.ids[0] : Y.ids[1]); let x = s.x + Math.cos(Y.a) * u, y = s.y + Math.sin(Y.a) * u, a = Y.a;
  if (e) { const f = e.a === s.node, d = Math.min(Math.abs(u), e.len), q = at(e.pts, e.cum, f ? d : e.len - d); x = q.x; y = q.y; a = f === u >= 0 ? q.a : q.a + Math.PI; }
  return [x + Math.sin(a) * v, y - Math.cos(a) * v, a];
}
/** Écart à l'axe de la voie k d'une gare, à l'abscisse u : elle rejoint la section dans l'aiguillage. */
export function voieGare(Y: Layout, k: number, u: number) { const v = Y.tracks[k], d = u > Y.u1 ? u - Y.u1 : u < Y.u0 ? Y.u0 - u : 0; return v + ((u > 0 ? Y.ends[0][k] : Y.ends[1][k]) - v) * smooth(0, 1, d / Y.throat); }
/** Voies propres à la gare : celles qui s'écartent des voies de la section. */
export const voiesGare = (Y: Layout) => Y.tracks.map((_, k) => k).filter((k) => { const v = Y.tracks[k]; return !(Math.abs(v - Y.ends[0][k]) < 0.1 && (Y.dead || Math.abs(v - Y.ends[1][k]) < 0.1)); });

// ───────── Dépôts ─────────
export const travee = (s: Station, i: number) => (i - ((s.depot ?? 1) - 1) / 2) * (s.mode === 'tram' ? 4.4 : 5.4);
/** Longueur droite des voies de garage, puis longueur de l'aiguillage qui les rassemble. */
export const garage = (s: Station, off: number): [number, number] => { const L = DEPOT[s.mode].len * 0.85; return [L, Math.max(30, Math.abs(off) * 1.7)]; };
/** Décalage de chaque rame au dépôt : chacune garde sa place attitrée. */
export function attitrees(sim: Sim, o: Map<number, number> = new Map()) { o.clear(); const next = new Map<number, number>(); for (const t of sim.trains) { const l = sim.lines.get(t.line); if (!l?.dep) continue; const s = sim.net.stations.get(l.dep)!, i = next.get(s.id) ?? 0, k = slotsOf(TRAIN[l.type]); o.set(t.id, travee(s, Math.min(i, s.depot! - 1))); next.set(s.id, i + k); } return o; }

// ───────── Rames ─────────
/** Parcours d'une rame, y compris celui qu'elle prendra en sortant du dépôt. */
export const parcours = (sim: Sim, t: Train): Path | null | undefined => { if (t.st !== 'depot') return sim.path(t); const P = sim.paths.get(t.line); return P?.[2] ?? P?.[3]; };
/** Écart à l'axe d'un point de la rame : voie suivie, quai et place au dépôt. `large` : voie courante d'une section double, que la carte écarte un peu plus. */
export function decalage(sim: Sim, t: Train, p: Path, x: number, i: number, pres: boolean, place: number): { d: number; large: boolean } {
  const dep = t.st === 'depot', L = p.legs, lat = (i: number) => { const g = L[i], E = sim.net.edges.get(g.e)!, k = t.ln.find((z) => z.g === i)?.k ?? lanesOf(E.tracks, g.fwd, sim.right(E))[0]; return laneAt(k, E.tracks) * (g.fwd ? 1 : -1); }, z0 = x - L[i].s0, z1 = L[i].s1 - x;
  let d = lat(i); for (const [z, j] of [[z0, i - 1], [z1, i + 1]]) { const R = Math.min(45, (L[i].s1 - L[i].s0) / 2); if (z < R && L[j]) d += ((lat(j) - d) / 2) * (1 - smooth(0, 1, Math.max(0, z) / R)); } // passage en douceur d'une section à la suivante
  let large = sim.net.edges.get(L[i].e)!.tracks > 1 && Math.abs(d) > 0; if (!pres) return { d, large };
  for (const z of t.vq) { const s = sim.net.stations.get(z.st); if (!s) continue; const Y = sim.net.layout(s), u = z.g * (x - z.s), o = u > Y.u1 ? u - Y.u1 : u < Y.u0 && !Y.dead ? Y.u0 - u : 0; if (o >= Y.throat) continue; const f = 1 - smooth(0, 1, o / Y.throat), n = z.g * Y.tracks[Math.min(z.k, Y.tracks.length - 1)]; d += (n - d) * f; if (f > 0.05) large = Math.abs(d) > 0 && Math.abs(d) < 2.2 && Y.main === 2; }
  const D = dep || t.dir > 1 ? sim.net.stations.get(sim.lines.get(t.line)!.dep) : undefined; if (D) { const [L, th] = garage(D, place), u = dep || t.dir < 4 ? x : p.L - x, f = 1 - smooth(0, 1, (u - L) / th); if (f > 0) { d += ((dep || t.dir < 4 ? place : -place) - d) * f; large = false; } }
  return { d, large };
}
/** Position au sol d'un point de la rame, dans le repère de la carte ; u : abscisse sur la section. */
export function pointRame(sim: Sim, t: Train, p: Path, x: number, place: number) {
  const q = sim.posOn(p, x), over = x < 0 ? x : x > p.L ? x - p.L : 0, { d } = decalage(sim, t, p, x, q.g, true, place), g = p.legs[q.g], s = Math.max(0, Math.min(p.L, x));
  return { x: q.x + Math.cos(q.a) * over + Math.sin(q.a) * d, y: q.y + Math.sin(q.a) * over - Math.cos(q.a) * d, a: q.a, tun: q.tun, e: g.e, u: g.fwd ? s - g.s0 : g.s1 - s, d };
}
