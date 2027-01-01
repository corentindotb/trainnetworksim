// Voyageurs en trois dimensions : où ils se tiennent, comment ils montent et descendent.
import { TRAIN, UM_GAP, type TrainType } from '../../core/catalog';
import type { Layout, Station } from '../../core/network';
import type { Sim, Train } from '../../core/sim';
import { MAT, Maille } from './maille';

const h1 = (i: number) => (i * 0.61803398875) % 1, h2 = (i: number) => (i * 0.75487766625 + 0.37) % 1, h3 = (i: number) => (i * 0.5698402909 + 0.71) % 1, lim = (x: number) => Math.max(0, Math.min(1, x));
/** Silhouette d'un mètre quatre-vingts. Rouge : haut ; vert : pantalon ; jaune : cheveux ; bleu : peau. Coordonnée x : jambe ou bras qui se balance. */
export function silhouette(): Maille {
  const M = new Maille(), B = (x: number, y: number, l: number, w: number, z0: number, z1: number, c: number, s: number) => { const n = M.n; M.boite(x, y, l, w, 0, z0, z1, MAT.habit, c); for (let i = n; i < M.n; i++) M.balance(i, s); };
  for (const g of [-1, 1]) { B(0, 0.1 * g, 0.075, 0.07, 0.06, 0.92, 0x00ff00, g); B(0.05, 0.1 * g, 0.13, 0.06, 0, 0.09, 0xffff00, g); B(0, 0.27 * g, 0.055, 0.05, 0.86, 1.42, 0xff0000, -g); B(0, 0.27 * g, 0.05, 0.045, 0.78, 0.87, 0x0000ff, -g); }
  B(0, 0, 0.12, 0.2, 0.88, 1.46, 0xff0000, 0); const n = M.n; M.boule([0, 0, 1.63], [0.115, 0.1, 0.14], MAT.habit, 0x0000ff); M.boule([-0.03, 0, 1.69], [0.125, 0.112, 0.115], MAT.habit, 0xffff00); for (let i = n; i < M.n; i++) M.balance(i, 0); return M;
}
/** Portes d'une rame : distance au nez de chacune. */
const PORTES = new Map<string, number[]>();
export function portes(T: TrainType): number[] { let o = PORTES.get(T.id); if (!o) { o = []; let u = 0; for (const c of T.look.cars) { for (const d of c.d) o.push(u + c.l * d); u += c.l + T.look.gap; } if (!o.length) o = [T.len * 0.3, T.len * 0.7]; PORTES.set(T.id, o); } return o; }
/** Un voyageur : position sur le quai (u, v), cap compté de l'axe u vers v, pas, amplitude de marche, graine. */
export type Qui = [number, number, number, number, number, number];
export interface AQuai { tr: Train; nez: number; sens: number; p: number; cote: 0 | 1; e: number; T: TrainType; n: number }
/** Rames à quai dans une gare, avec la place de leur nez. */
export function aQuai(sim: Sim, s: Station, Y: Layout): AQuai[] {
  const o: AQuai[] = []; for (const tr of sim.trains) {
    if ((tr.st !== 'dwell' && tr.st !== 'term') || tr.ta === undefined) continue; const q = tr.vq.find((z) => z.st === s.id); if (!q || (tr.st === 'dwell' && sim.path(tr)?.stops[tr.stop - 1]?.st !== s.id)) continue; const w = Y.tracks[q.k], T = TRAIN[sim.lines.get(tr.line)!.type], nez = q.g * (tr.s - q.s);
    Y.plats.forEach(([a, b], p) => { const c = Math.abs(a - 1.7 - w) < 0.5 ? 0 : Math.abs(b + 1.7 - w) < 0.5 ? 1 : -1; if (c >= 0) o.push({ tr, nez, sens: q.g, p, cote: c as 0 | 1, e: sim.time - tr.ta!, T, n: 1 + tr.um.length }); });
  } return o;
}
/** Foule d'une gare. `max` : voyageurs par quai, au plus. */
export function foule(sim: Sim, s: Station, Y: Layout, t: number, max: number): Qui[] {
  const n = sim.stats.get(s.id)?.n ?? 0, L = Y.u1 - Y.u0, N = Y.plats.length, O: Qui[] = [], R = aQuai(sim, s, Y); if (!N) return O;
  Y.plats.forEach(([a, b], p) => {
    const W = b - a, m = Math.min(max, Math.round(n / N)), full = n / N / (W * L * 0.75), wide = Math.min(0.46, 0.2 + full * 0.3), bord = Y.tracks.some((z) => Math.abs(z - (a - 1.7)) < 0.4) ? -1 : 1;
    for (let j = 0; j < m; j++) { const i = j + p * 977, e = h2(i), u = Y.u0 + L * (0.5 + (h1(i) - 0.5) * 2 * wide), v = a + W * (0.16 + 0.68 * (e < 0.5 ? 2 * e * e : 1 - 2 * (1 - e) * (1 - e))), q = h3(i), pas = q > 0.86 ? 1 : 0, d = pas ? Math.sin(t * 0.11 + i) * 9 : 0, face = pas ? (Math.cos(t * 0.11 + i) > 0 ? 0 : Math.PI) : bord * (Math.PI / 2) + (q - 0.45) * 3; O.push([u + d, v, face, t * 6 + i, pas * 0.9 * Math.min(1, Math.abs(Math.cos(t * 0.11 + i)) * 3), h1(i * 7 + 3)]); }
    for (const z of R) {
      if (z.p !== p || z.e > 120) continue; const D = portes(z.T), edge = z.cote ? b : a, out = Y.u0 + L * 0.5, off = Math.min(80, z.tr.mv ?? 0), on = Math.min(80, z.tr.on ?? 0), ou = (j: number) => z.nez - z.sens * (D[j % D.length] + (j % z.n) * (z.T.len + UM_GAP)), dans = (u: number) => u > Y.u0 - 2 && u < Y.u1 + 2, vers = z.cote ? 1 : -1;
      for (let j = 0; j < off; j++) { const w = z.e - (1.5 + Math.floor(j / Math.max(2, D.length * z.n)) * 0.9 + h3(j) * 0.7); if (w < 0) continue; const k = (j * 7 + z.tr.id) % (D.length * z.n * 2), u0 = ou(k); if (!dans(u0)) continue; const du = out - u0, d = Math.abs(du), x = w * 1.35, v1 = a + W * (0.25 + 0.5 * h2(j)), tr = Math.min(1, x / 2.6), v = edge + (v1 - edge) * tr, mar = Math.max(0, x - 2.2); if (mar > d + 1) continue; O.push([u0 + Math.sign(du) * mar + (h1(j) - 0.5) * 0.7, v, tr < 1 ? -vers * (Math.PI / 2) : du > 0 ? 0 : Math.PI, w * 7 + j, 1, h1(j + z.tr.id * 13)]); }
      for (let j = 0; j < on; j++) { const w = z.e - (4 + Math.floor(j / Math.max(2, D.length * z.n)) * 1.1 + h3(j + 5) * 1.5), i = j + z.tr.id * 31; if (w > 3.2) continue; const k = (j * 5 + z.tr.id) % (D.length * z.n * 2), u0 = ou(k); if (!dans(u0)) continue; const f = lim(w / 3.2), du = (h2(i) - 0.5) * 5, v0 = a + W * (0.25 + 0.5 * h3(i)), dv = edge - v0; O.push([u0 + du * (1 - f), v0 + dv * f, Math.atan2(dv, -du), w * 7 + j, f > 0 ? 1 : 0, h1(i)]); }
    }
  }); return O;
}
