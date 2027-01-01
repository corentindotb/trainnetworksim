// Sol du décor : images peintes d'après la carte (champs, forêts, villes, eau), et routes posées dessus.
import { SegGrid, type Flat } from '../../core/geo';
import type { Terrain } from '../../core/network';
import type { Region } from '../../core/region';
import { hasard, MAT, Maille, type V3 } from './maille';

/** Largeur des routes en mètres, et couleur. */
export const ROUTES: Record<string, { w: number; c: number; pont: boolean }> = { motorway: { w: 23, c: 0x6a6c70, pont: true }, trunk: { w: 15, c: 0x6a6c70, pont: true }, primary: { w: 8.5, c: 0x6e7073, pont: true }, secondary: { w: 7, c: 0x74767a, pont: false }, tertiary: { w: 6, c: 0x7b7d80, pont: false }, local: { w: 5, c: 0x85868a, pont: false } };
export interface Route { p: Flat; k: string; i: number }
const TUILE = 220, ANG = 0.34, CA = Math.cos(ANG), SA = Math.sin(ANG);
const CHAMPS = ['#93a063', '#9ea76a', '#85965a', '#bcad78', '#c6b883', '#aca871', '#7b8f55', '#9f8c6a', '#8f9d60', '#cbb962', '#889b60', '#b3a976'];
/** Coin (i, j) du parcellaire : toujours au même endroit, quelle que soit la tuile peinte. */
export const coin = (i: number, j: number): [number, number] => { const u = (i + 0.72 * (hasard(i, j, 1) - 0.5)) * TUILE, v = (j + 0.72 * (hasard(i, j, 2) - 0.5)) * TUILE; return [u * CA - v * SA, u * SA + v * CA]; };
/** Parcelles qui touchent un carré : indices extrêmes. */
export const parcelles = (x: number, y: number, T: number): [number, number, number, number] => { const P = [[x, y], [x + T, y], [x, y + T], [x + T, y + T]].map(([a, b]) => [(a * CA + b * SA) / TUILE, (-a * SA + b * CA) / TUILE]); return [Math.floor(Math.min(...P.map((q) => q[0]))) - 1, Math.ceil(Math.max(...P.map((q) => q[0]))) + 1, Math.floor(Math.min(...P.map((q) => q[1]))) - 1, Math.ceil(Math.max(...P.map((q) => q[1]))) + 1]; };
interface Poly { r: Flat[]; b: [number, number, number, number] }
const borne = (a: Flat[][]): Poly[] => a.map((r) => { const b: Poly['b'] = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < r[0].length; i += 2) { b[0] = Math.min(b[0], r[0][i]); b[1] = Math.min(b[1], r[0][i + 1]); b[2] = Math.max(b[2], r[0][i]); b[3] = Math.max(b[3], r[0][i + 1]); } return { r, b }; });

export class Sol {
  private foret: Poly[]; private ville: Poly[]; private eau: Poly[]; private fleuves: Poly[]; readonly routes = new SegGrid<Route>(250); private m = document.createElement('canvas');
  constructor(readonly r: Region, readonly T: Terrain) {
    this.foret = borne(r.forest); this.ville = borne(r.urban); this.eau = borne(r.water); this.fleuves = borne(r.rivers.map((l) => [l])); let n = 0;
    for (const [k, L] of Object.entries(r.roads)) if (ROUTES[k]) for (const p of L) this.routes.add(p, { p, k, i: n++ });
    this.m.width = this.m.height = 64;
  }
  private trace(g: CanvasRenderingContext2D, L: Poly[], x: number, y: number, T: number, k: number, N: number, f: () => void, ferme = true) { for (const q of L) { if (q.b[2] < x || q.b[0] > x + T || q.b[3] < y || q.b[1] > y + T) continue; g.beginPath(); for (const r of q.r) { for (let i = 0; i < r.length; i += 2) { const X = (r[i] - x) * k, Y = N - (r[i + 1] - y) * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } if (ferme) g.closePath(); } f(); } }
  /** Peint le carré de côté T dont le coin sud-ouest est (x, y) ; `voies` : tracés à border de gravier. */
  peindre(c: HTMLCanvasElement, x: number, y: number, T: number, voies: { p: Flat; w: number }[]) {
    const N = c.width, k = N / T, g = c.getContext('2d')!, X = (a: number) => (a - x) * k, Y = (b: number) => N - (b - y) * k; g.fillStyle = '#93a063'; g.fillRect(0, 0, N, N); g.lineJoin = g.lineCap = 'round';
    const [i0, i1, j0, j1] = parcelles(x, y, T); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const h = hasard(i, j, 3), P = [coin(i, j), coin(i + 1, j), coin(i + 1, j + 1), coin(i, j + 1)], n = h < 0.35 ? 2 : 1, L = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      for (let z = 0; z < n; z++) { const A = L(P[0], P[1], z / n), B = L(P[0], P[1], (z + 1) / n), D = L(P[3], P[2], z / n), C = L(P[3], P[2], (z + 1) / n); g.fillStyle = CHAMPS[Math.floor(hasard(i, j, 4 + z) * CHAMPS.length)]; g.beginPath(); for (const q of [A, B, C, D]) g.lineTo(X(q[0]), Y(q[1])); g.closePath(); g.fill(); g.lineWidth = 2.4 * k; g.strokeStyle = '#8a9a55'; g.stroke(); if (N >= 512 && hasard(i, j, 9 + z) > 0.3) { g.save(); g.clip(); g.strokeStyle = 'rgba(70,66,30,.13)'; g.lineWidth = 2.2 * k; for (let t = 0; t < 1; t += 0.045) { const a = L(A, B, t), b = L(D, C, t); g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(b[0]), Y(b[1])); g.stroke(); } g.restore(); } } }
    this.trace(g, this.ville, x, y, T, k, N, () => { g.fillStyle = '#93a368'; g.fill('evenodd'); g.save(); g.clip('evenodd'); const p = 32; for (let a = Math.floor(x / p) * p; a < x + T; a += p) for (let b = Math.floor(y / p) * p; b < y + T; b += p) { const d = this.T.dens(a, b), q = Math.min(0.97, 0.16 + Math.sqrt(d) / 90), h = hasard(a / p, b / p, 5); if (h > (d > 4200 ? 0.9 + d / 90000 : 1.35 - q * 1.1)) continue; g.globalAlpha = q; g.fillStyle = ['#a9a69b', '#b3afa3', '#9f9d95'][Math.floor(h * 77) % 3]; g.fillRect(X(a), Y(b + p), p * k + 1, p * k + 1); } g.globalAlpha = 1; g.restore(); });
    this.trace(g, this.foret, x, y, T, k, N, () => { g.fillStyle = '#57703f'; g.fill('evenodd'); g.lineWidth = 7 * k; g.strokeStyle = 'rgba(96,120,66,.8)'; g.stroke(); });
    this.trace(g, this.eau, x, y, T, k, N, () => { g.lineWidth = 9 * k; g.strokeStyle = '#a7a582'; g.stroke(); g.fillStyle = '#4f86a3'; g.fill('evenodd'); });
    this.trace(g, this.fleuves, x, y, T, k, N, () => { g.lineWidth = 20 * k; g.strokeStyle = '#8f9c68'; g.stroke(); g.lineWidth = 13 * k; g.strokeStyle = '#4f86a3'; g.stroke(); }, false);
    for (const v of voies) { g.beginPath(); for (let i = 0; i < v.p.length; i += 2) g.lineTo(X(v.p[i]), Y(v.p[i + 1])); g.lineCap = 'butt'; g.lineWidth = (v.w + 5) * k; g.strokeStyle = '#8f9d62'; g.stroke(); g.lineWidth = v.w * k; g.strokeStyle = '#a39b8b'; g.stroke(); }
  }
  /** Nature du sol sur un carré, à huit mètres près : forêt, ville et eau, de 0 à 1. */
  masque(x: number, y: number, T: number): (a: number, b: number) => { f: number; u: number; w: number } {
    const N = 64, k = N / T, g = this.m.getContext('2d', { willReadFrequently: true })!; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter';
    this.trace(g, this.ville, x, y, T, k, N, () => { g.fillStyle = '#00ff00'; g.fill('evenodd'); }); this.trace(g, this.foret, x, y, T, k, N, () => { g.fillStyle = '#ff0000'; g.fill('evenodd'); }); this.trace(g, this.eau, x, y, T, k, N, () => { g.fillStyle = '#0000ff'; g.fill('evenodd'); g.lineWidth = 2; g.strokeStyle = '#0000ff'; g.stroke(); }); this.trace(g, this.fleuves, x, y, T, k, N, () => { g.lineWidth = 24 * k; g.strokeStyle = '#0000ff'; g.stroke(); }, false);
    const d = g.getImageData(0, 0, N, N).data; return (a, b) => { const i = Math.max(0, Math.min(N - 1, Math.floor((a - x) * k))), j = Math.max(0, Math.min(N - 1, Math.floor(N - (b - y) * k))), o = (j * N + i) * 4; return { f: d[o] / 255, u: d[o + 1] / 255, w: d[o + 2] / 255 }; };
  }
  /** Morceaux de route dans un carré élargi de m mètres, coupés à ses bords. */
  morceaux(x: number, y: number, T: number, m: number): { a: [number, number]; b: [number, number]; r: Route; s: number }[] {
    const o: { a: [number, number]; b: [number, number]; r: Route; s: number }[] = [], X0 = x - m, X1 = x + T + m, Y0 = y - m, Y1 = y + T + m;
    for (const r of this.routes.near(x + T / 2, y + T / 2, T / 2 + m)) { let s = 0; for (let i = 0; i + 3 < r.p.length; i += 2) { const ax = r.p[i], ay = r.p[i + 1], dx = r.p[i + 2] - ax, dy = r.p[i + 3] - ay, l = Math.hypot(dx, dy); let t0 = 0, t1 = 1; for (const [p, q] of [[-dx, ax - X0], [dx, X1 - ax], [-dy, ay - Y0], [dy, Y1 - ay]]) { if (p === 0) { if (q < 0) t1 = -1; } else { const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } } if (t1 > t0 && l > 0.1) o.push({ a: [ax + dx * t0, ay + dy * t0], b: [ax + dx * t1, ay + dy * t1], r, s: s + l * t0 }); s += l; } } return o;
  }
}
/** Ruban de chaussée le long d'une suite de points à hauteur h(i). */
export function ruban(M: Maille, P: V3[], w: number, m: number, col: number, lum: number, s0 = 0, v0 = -w / 2, v1 = w / 2) {
  const N = P.map((p, i): [number, number] => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }); M.lum = lum; let s = s0;
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), Q = (p: V3, n: [number, number], v: number): V3 => [p[0] + n[0] * v, p[1] + n[1] * v, p[2]]; M.quad(Q(a, N[i], v1), Q(b, N[i + 1], v1), Q(b, N[i + 1], v0), Q(a, N[i], v0), m, col, [s, v1, s + l, v0], [0, 0, 1]); s += l; }
}
export const largeur = (k: string) => ROUTES[k].w / 25.5;
export { MAT };
