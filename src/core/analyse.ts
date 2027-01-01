// Cartes d'analyse : flux de voyageurs, saturation, desserte des quartiers, trajets en voiture.
import { KINDS, TRAIN } from './catalog';
import { shut } from './chantier';
import { hyp } from './geo';
import { nameAt } from './importer';
import { blockLen, type TEdge } from './network';
import type { Sim } from './sim';

export type Carte = 'flux' | 'charge' | 'desserte' | 'voiture';
/** Voyageurs par section et par jour, deux sens confondus : hier, ou aujourd'hui tant que la première journée n'est pas finie. */
export function flux(s: Sim): Map<number, number> { const o = new Map<number, number>(), y = [...s.flow.values()].some((f) => f[1] > 0); for (const [e, f] of s.flow) { const n = y ? f[1] : f[0]; if (n > 0 && s.net.edges.has(e)) o.set(e, n); } return o; }

export interface Charge { r: number; n: number; cap: number }
/** Trains par heure de pointe et par sens, comparés à ce que la voie peut écouler. */
export function charge(s: Sim): Map<number, Charge> {
  const n = new Map<number, number>(), o = new Map<number, Charge>(), stop = new Set<string>();
  for (const l of s.lines.values()) { const P = s.paths.get(l.id); if (!P || !l.active || !l.fleet || l.shut) continue; for (const e of new Set(P[0].legs.map((q) => q.e))) n.set(e, (n.get(e) ?? 0) + 60 / l.peak); for (const q of P[0].stops) stop.add(`${s.net.stations.get(q.st)?.node}`); }
  for (const [id, k] of n) { const e = s.net.edges.get(id); if (e) { const cap = capacity(s, e, stop); o.set(id, { n: k, cap, r: k / cap }); } } return o;
}
function capacity(s: Sim, e: TEdge, stop: Set<string>): number {
  const T = [...s.lines.values()].filter((l) => s.paths.get(l.id)?.[0].legs.some((q) => q.e === e.id)).map((l) => TRAIN[l.type]), len = T.reduce((a, t) => Math.max(a, t.len), 40), dwell = [e.a, e.b].some((q) => stop.has(`${q}`)) ? T.reduce((a, t) => Math.max(a, t.dwell), 20) : 0;
  let L = 0, t = 0; for (const [a, b, v] of e.speeds) { L += b - a; t += (b - a) / (Math.min(v, ...T.map((q) => q.v), 160) / 3.6); } const v = Math.max(5, (L / Math.max(1, t)) * 0.85), margin = KINDS[e.kind].mode === 'rail' ? 35 : 20;
  if (e.tracks > 1) return (3600 / ((2 * blockLen(e) + len) / v + dwell + margin)) * 0.85 * (e.tracks / 2);
  // voie unique : les deux sens se partagent la section, d'un point de croisement à l'autre
  const S = s.net.section(e.id).map((i) => s.net.edges.get(i)!).filter((q) => q.tracks === 1), D = S.reduce((a, q) => a + q.len, 0); return (3600 / (D / v + dwell + 90)) * 0.85 / 2;
}

export interface Trafic { x0: number; y0: number; x1: number; y1: number; n: number; from: string; to: string }
/** Principaux trajets faits en voiture, regroupés par mailles de 3 km, ou de 45 km à l'échelle d'un pays. */
export function voitures(s: Sim, max = 40): Trafic[] {
  const C = s.region.grand ? 45000 : 3000, Z = s.demand.z, H = s.region.half, cell = Z.map((z) => Math.floor((z.x + H) / C) * 1000 + Math.floor((z.y + H) / C)), M = new Map<string, { n: number; a: number[]; b: number[] }>();
  const add = (i: number, j: number, n: number) => { let a = i, b = j; if (cell[a] === cell[b]) return; if (cell[a] > cell[b]) [a, b] = [b, a]; const k = `${cell[a]}/${cell[b]}`; let q = M.get(k); if (!q) M.set(k, (q = { n: 0, a: [0, 0, 0], b: [0, 0, 0] })); q.n += n; const w = Math.abs(n); q.a[0] += Z[a].x * w; q.a[1] += Z[a].y * w; q.a[2] += w; q.b[0] += Z[b].x * w; q.b[1] += Z[b].y * w; q.b[2] += w; };
  s.demand.pairs(add); s.trial(s.tarif, (i, j, n) => add(i, j, -n)); const P = s.region.places;
  return [...M.values()].map((q): Trafic => { const [x0, y0, x1, y1] = [q.a[0] / q.a[2], q.a[1] / q.a[2], q.b[0] / q.b[2], q.b[1] / q.b[2]]; return { x0, y0, x1, y1, n: q.n, from: '', to: '' }; }).filter((q) => hyp(q.x0 - q.x1, q.y0 - q.y1) > C * 0.83).sort((a, b) => b.n - a.n).slice(0, max).map((q) => ({ ...q, from: nameAt(P, q.x0, q.y0), to: nameAt(P, q.x1, q.y1) }));
}
/** Habitants et emplois gagnés autour de chaque gare depuis le début de la partie. */
export function gains(s: Sim): Map<number, number> {
  const o = new Map<number, number>(), S = [...s.net.stations.values()].filter((q) => !q.depot && !shut(q)); s.region.zones.forEach((z, i) => { const g = (s.grow[i] - 1) * (z.pop + z.jobs); if (g < 20) return; let b = 0, bd = 2500 + z.size / 2; for (const q of S) { const d = hyp(q.x - z.x, q.y - z.y); if (d < bd) { bd = d; b = q.id; } } if (b) o.set(b, (o.get(b) ?? 0) + g); }); return o;
}
/** Quartier d'une gare : habitants et emplois à moins de 1,2 km, et leur évolution. */
export function around(s: Sim, x: number, y: number) { let n = 0, was = 0; s.region.zones.forEach((z, i) => { const d = hyp(z.x - x, z.y - y); if (d > 1200 + z.size / 2) return; const w = (z.pop + z.jobs) * Math.min(1, (Math.PI * 1200 * 1200) / (z.size * z.size * 2)); was += w; n += w * s.grow[i]; }); return { n, up: was ? n / was - 1 : 0 }; }
