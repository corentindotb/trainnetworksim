// Matériel de fret : locomotives Prima BB 27000 et BB 75000, wagons à conteneurs, citernes, trémies, porte-autos et bobines.
import type { CarSpec } from '../core/catalog';
import { bogie, coffres, essuie, flanc, grille, rouge, tampons, tamponner, type Pal, type Part, type Pt } from './peinture';
import { FEU, shade, SOMBRE, type Geo, type Pen } from './train3d';

const bouts = (l: number, f: (m: (q: Pt[]) => Pt[]) => void) => { f((q) => q); f((q) => q.map(([x, z]) => [l - x, z])); };
const S_PRIMA: Pt[] = [[0.98, 0.95], [1, 1.25], [1, 2.9], [0.93, 3.42], [0.74, 3.78], [0, 3.86]];
/** Face Prima : grand pare-brise incliné, bas de caisse vertical, optiques basses. */
const prima = (num: string): Part['front'] => (p, C) => {
  p.r(-2, 2, 0, 5.2, C.band); p.r(-2, 2, 3.56, 5.2, C.roof); p.s([[1.18, 2.1], [1.1, 3.3], [0.98, 3.5], [0, 3.54], [0, 2.06]], '#101820', SOMBRE, 0.1); p.r(-1.24, 1.24, 1.98, 2.08, shade(C.band, 0.7)); p.r(-2, 2, 1.0, 1.16, C.low); p.s([[1.34, 1.24], [1.3, 1.62], [0.72, 1.66], [0.62, 1.24]], '#20272b', 1, 0.06);
  p.oo(0.84, 1.45, 0.13, '#fffbe6', FEU); rouge(p, 1.12, 1.45, 0.08); p.t(num, 0, 1.78, 0.2, '#eef2f0'); p.o(0, 3.66, 0.11, 0.1, '#fff6d8', FEU); tampons(p, 1.06); p.r(-1.34, 1.34, 0.34, 0.7, '#34393c'); essuie(p, 0.12, 2.12, 0.66, 3.1); essuie(p, -0.12, 2.12, -0.66, 3.1);
};
const NEZ: Part['nose'] = [[0, 1.7, 1.0, 0.93], [0.06, 2.06, 0.96, 0.955], [0.62, 3.34, 0.95, 0.985], [0.95, 3.7, 0.95, 1], [1.4, 3.86, 0.95, 1]];
const cabine = (p: Pen, c: CarSpec, C: Pal) => bouts(c.l, (m) => { p.p(m([[1.0, 2.2], [1.86, 2.2], [1.86, 3.06], [1.32, 3.06]]), '#141b20', SOMBRE, 0.08); p.p(m([[2.16, 1.14], [2.86, 1.14], [2.86, 3.24], [2.16, 3.24]]), shade(C.body, 0.94), 1, 0.05); p.p(m([[2.3, 2.3], [2.72, 2.3], [2.72, 3.02], [2.3, 3.02]]), '#141b20', SOMBRE, 0.05); });
const BB27000: Part = {
  pal: { body: '#d9dcdb', band: '#1d9a6c', door: '#c9cecd', roof: '#8e9698', low: '#4a5155', acc: '#f4f6f5' }, hard: true, w: 2.95, nogang: true, eq: 0.3, sec: S_PRIMA, nose: NEZ, build: (G, c) => tamponner(G, c.l - 0.3),
  side(p, c, C) {
    flanc(p, c, C, 0.95, { toit: 3.5, bog: [4.4, -4.4], wb: 2.6, roue: 0.6 }); coffres(p, 6.6, c.l - 6.6, 0.92); p.p([[-0.3, 0.95], [6.9, 0.95], [5.4, 3.5], [-0.3, 3.5]], C.band); p.p([[7.1, 0.95], [7.5, 0.95], [6.0, 3.5], [5.6, 3.5]], C.band); p.r(c.l - 1.5, c.l + 0.3, 0.95, 3.5, C.band);
    for (let z = 1.3; z < 3.3; z += 0.17) p.r(8.3, c.l - 3.3, z, z + 0.05, shade(C.body, 0.86)); for (let x = 8.6; x < c.l - 4.6; x += 2.3) grille(p, x, x + 1.7, 2.5, 3.24, shade(C.body, 0.72)); p.r(-0.3, c.l + 0.3, 0.95, 1.1, C.low); cabine(p, c, C); p.r(3.2, 4.1, 1.4, 1.62, C.acc, 1, 0.03);
  }, front: prima('427 000'),
};
const BB75000: Part = {
  pal: { body: '#a9b0b3', band: '#1d9a6c', door: '#9ea6a9', roof: '#7e878a', low: '#474e52', acc: '#f4f6f5' }, hard: true, w: 2.95, nogang: true, eq: 0.36, sec: S_PRIMA, nose: NEZ,
  build(G, c, C) { tamponner(G, c.l - 0.3); for (const x of [-4.2, -2.4]) { G.box(x - 0.85, x + 0.85, -0.9, 0.9, 3.8, 4.06, shade(C.roof, 0.84), 0.07); G.disc(x, 0, 4.07, 0.66, '#24292c'); G.disc(x, 0, 4.08, 0.2, '#6b7276'); } G.box(3.1, 4.1, -0.34, 0.34, 3.82, 4.16, '#3b4043', 0.05); },
  side(p, c, C) {
    flanc(p, c, C, 0.95, { toit: 3.5, bog: [4.4, -4.4], wb: 2.6, roue: 0.6 }); p.r(7, c.l - 7, 0.36, 0.95, '#3d4448', 1, 0.12); p.p([[-0.3, 0.95], [8.2, 0.95], [6.7, 3.5], [-0.3, 3.5]], C.band); p.p([[8.2, 0.95], [10.4, 0.95], [8.9, 3.5], [6.7, 3.5]], C.acc); p.r(c.l - 1.5, c.l + 0.3, 0.95, 3.5, C.band);
    for (const x of [3.5, c.l - 6.4]) grille(p, x, x + 2.5, 1.5, 3.1, x < 5 ? shade(C.band, 0.75) : shade(C.body, 0.74)); for (let z = 1.3; z < 3.3; z += 0.17) p.r(11, c.l - 6.7, z, z + 0.05, shade(C.body, 0.85)); p.r(-0.3, c.l + 0.3, 0.95, 1.1, C.low); cabine(p, c, C);
  }, front: prima('475 000'),
};

// ───────── Wagons ─────────
const essieux = (p: Pen, c: CarSpec, z = 1.12, b = 2.4) => { bogie(p, b, 1.8, 0.46, '#2f3438'); bogie(p, c.l - b, 1.8, 0.46, '#2f3438'); void z; };
/** Un wagon n'a pas de caisse peinte : ses volumes sont construits, seuls les bogies sont dessinés sur le flanc. */
const wagon = (pal: Pal, build: (G: Geo, c: CarSpec, C: Pal, W: number) => void, b = 2.4): Part => ({
  pal, sec: [[1, 0.9], [1, 1.1], [0, 1.1]], w: 2.9, nogang: true,
  nobody: true, side(p, c) { p.g.clearRect(p.X(-0.3), p.Y(5.2), (c.l + 0.6) * p.k, 5.2 * p.k); essieux(p, c, 1.1, b); },
  build(G, c, C, W) { roues(G, c.l, b); tamponner(G, c.l); build(G, c, C, W); },
});
/** Bogies en volume, visibles sous un châssis ajouré. */
function roues(G: Geo, l: number, b: number) { for (const s of [-1, 1]) { const x = s * (l / 2 - b); G.box(x - 1.5, x + 1.5, -1.0, 1.0, 0.42, 0.78, '#2c3135', 0.06); for (const u of [-0.9, 0.9]) for (const v of [-0.78, 0.78]) { const n = 12, c = [0.36, 0.38, 0.4, 1], y = v + Math.sign(v) * 0.09; for (let i = 0; i < n; i++) { const a = (i * 6.2832) / n, e = ((i + 1) * 6.2832) / n, N: [number, number, number] = [0, Math.sign(v), 0]; G.tri([[x + u, y, 0.46], [x + u + 0.46 * Math.cos(a), y, 0.46 + 0.46 * Math.sin(a)], [x + u + 0.46 * Math.cos(e), y, 0.46 + 0.46 * Math.sin(e)]], [N, N, N], c); G.tri([[x + u, y + Math.sign(v) * 0.01, 0.46], [x + u + 0.2 * Math.cos(a), y + Math.sign(v) * 0.01, 0.46 + 0.2 * Math.sin(a)], [x + u + 0.2 * Math.cos(e), y + Math.sign(v) * 0.01, 0.46 + 0.2 * Math.sin(e)]], [N, N, N], [0.5, 0.52, 0.53, 1]); } } } }
const CAISSES = ['#c4572a', '#2b5f94', '#8c2f2b', '#e3e1d8', '#2f7a5c', '#d99a2b', '#5d6a72', '#a63f63', '#3f8fa8'];
/** Conteneur : tôles nervurées, coins et portes. */
function boite(G: Geo, a: number, b: number, z: number, h: number, col: string) {
  const w = 1.22; G.box(a, b, -w, w, z, z + h, col); const d = shade(col, 0.82), e = shade(col, 0.7); for (let x = a + 0.35; x < b - 0.3; x += 0.42) for (const s of [-1, 1]) G.box(x, x + 0.2, Math.min(s * w, s * (w + 0.035)), Math.max(s * w, s * (w + 0.035)), z + 0.16, z + h - 0.14, d);
  for (const x of [a, b - 0.14]) for (const s of [-1, 1]) G.box(x, x + 0.14, Math.min(s * w, s * (w + 0.045)), Math.max(s * w, s * (w + 0.045)), z, z + h, e); for (let x = a + 0.5; x < b - 0.4; x += 0.9) G.box(x, x + 0.3, -w + 0.12, w - 0.12, z + h, z + h + 0.02, shade(col, 0.9)); for (const v of [-0.6, -0.2, 0.2, 0.6]) { G.box(b, b + 0.04, v - 0.03, v + 0.03, z + 0.12, z + h - 0.12, '#c8ccce'); }
}
const CONTENEUR = wagon({ body: '#5b3a30', band: '#5b3a30', door: '#5b3a30', roof: '#5b3a30', low: '#3a2b26', acc: '#8a8f92' }, (G, c, C) => {
  const L = c.l / 2, n = c.n ?? 0, z = 1.16; for (const s of [-1, 1]) G.box(-L + 0.4, L - 0.4, s * 1.12 - 0.13, s * 1.12 + 0.13, 0.82, 1.14, C.body); for (let x = -L + 0.6; x < L - 0.4; x += 3) G.box(x, x + 0.24, -1.12, 1.12, 0.9, 1.1, C.low); G.box(-L + 0.3, L - 0.3, -0.24, 0.24, 0.84, 1.08, C.low); for (const s of [-1, 1]) G.box(s * (L - 0.5) - 0.2, s * (L - 0.5) + 0.2, -1.3, 1.3, 0.9, 1.16, C.body);
  const q = (k: number) => CAISSES[(n * 4 + k * 3) % CAISSES.length], six = 6.06, h = 2.59; // un 40 pieds et un 20 pieds, trois 20 pieds, ou un 45 pieds
  if (n % 3 === 0) { boite(G, -9.2, -9.2 + 12.19, z, 2.9, q(0)); boite(G, 3.2, 3.2 + six, z, h, q(1)); } else if (n % 3 === 1) for (let i = 0; i < 3; i++) boite(G, -9.4 + i * 6.35, -9.4 + i * 6.35 + six, z, h, q(i)); else { boite(G, -6.85, 6.85, z, 2.9, q(2)); }
});
const CITERNE = wagon({ body: '#c3c8ca', band: '#3b444a', door: '#c3c8ca', roof: '#c3c8ca', low: '#2f3539', acc: '#e07b1f' }, (G, c, C) => {
  const L = c.l / 2, col = [C.body, shade(C.band, 1), '#e4e2d8'][(c.n ?? 0) % 3], w = 1.45; for (const s of [-1, 1]) G.box(-L + 0.4, L - 0.4, s * 1.1 - 0.12, s * 1.1 + 0.12, 0.86, 1.14, C.low); for (const s of [-1, 1]) G.box(s * (L - 1.2) - 0.7, s * (L - 1.2) + 0.7, -1.3, 1.3, 1.0, 1.18, C.low);
  G.tank(-L + 1, L - 1, 0, 2.66, w, col, 26, 0.55); for (const x of [-L * 0.55, 0, L * 0.55]) G.tank(x - 0.06, x + 0.06, 0, 2.66, w + 0.03, shade(col, 0.8), 26, 0.005); for (const s of [-1, 1]) G.box(s * L * 0.55 - 0.5, s * L * 0.55 + 0.5, -1.05, 1.05, 1.1, 1.6, C.low, 0.05); if ((c.n ?? 0) % 3 === 2) for (const s of [-1, 1]) G.box(-L + 1.6, L - 1.6, Math.min(s * (w - 0.06), s * (w + 0.025)), Math.max(s * (w - 0.06), s * (w + 0.025)), 2.54, 2.8, C.acc);
  // trou d'homme, passerelle et échelle
  G.box(-0.42, 0.42, -0.42, 0.42, 4.06, 4.3, shade(col, 0.7), 0.05); G.box(-2.4, 2.4, 0.5, 0.92, 4.04, 4.1, '#6b7276'); for (const x of [-2.3, -0.8, 0.8, 2.3]) G.bar([x, 0.92, 4.08], [x, 0.92, 4.6], 0.04, '#d8b021'); G.bar([-2.3, 0.92, 4.6], [2.3, 0.92, 4.6], 0.04, '#d8b021'); for (const x of [2.5, 2.9]) G.bar([x, 1.5, 1.1], [x, 0.92, 4.08], 0.05, '#51595e'); for (let z = 1.4; z < 4; z += 0.35) G.bar([2.5, 1.5 - (z - 1.1) * 0.195, z], [2.9, 1.5 - (z - 1.1) * 0.195, z], 0.035, '#51595e');
  for (const s of [-1, 1]) G.box(-1.5, -0.7, Math.min(s * 1.34, s * 1.36), Math.max(s * 1.34, s * 1.36), 1.24, 1.64, '#e8871e');
});
const TREMIE = wagon({ body: '#8f3b2c', band: '#7a3024', door: '#8f3b2c', roof: '#a8926a', low: '#33302c', acc: '#c79a4a' }, (G, c, C) => {
  const L = c.l / 2, w = 1.45, z0 = 1.15, z1 = 2.05, z2 = 3.8, a = L - 0.55, b = L - 2.1, q = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]; }, B = q(C.body), D = q(shade(C.body, 0.72));
  for (const s of [-1, 1]) G.box(-L + 0.4, L - 0.4, s * 1.1 - 0.12, s * 1.1 + 0.12, 0.86, 1.14, C.low);
  for (const s of [-1, 1]) { G.quad([-a, s * w, z1 + 0.5], [a, s * w, z1 + 0.5], [a, s * w, z2], [-a, s * w, z2], B, Array(4).fill([0, s, 0])); G.quad([-b, s * 0.75, z0], [b, s * 0.75, z0], [a, s * w, z1 + 0.5], [-a, s * w, z1 + 0.5], D, Array(4).fill([0, s * 0.8, -0.6])); G.quad([s * b, -0.75, z0], [s * b, 0.75, z0], [s * a, w, z2], [s * a, -w, z2], B, Array(4).fill([s * 0.9, 0, -0.4])); for (let x = -a + 0.7; x < a - 0.3; x += 1.5) G.box(x, x + 0.13, Math.min(s * w, s * (w + 0.09)), Math.max(s * w, s * (w + 0.09)), z1 + 0.45, z2, C.band); G.box(-a, a, Math.min(s * (w - 0.1), s * (w + 0.1)), Math.max(s * (w - 0.1), s * (w + 0.1)), z2 - 0.06, z2 + 0.08, C.band); G.box(s * a - 0.06, s * a + 0.06, -w, w, z2 - 0.06, z2 + 0.08, C.band); for (const v of [-1.2, 1.2]) G.bar([s * (a - 0.1), v, z2 - 0.2], [s * (a - 0.1), v, 1.1], 0.09, C.band); }
  for (let i = 0; i < 3; i++) { const u = (i - 1) * a * 0.62; G.box(u - a * 0.31, u + a * 0.31, -w + 0.12, w - 0.12, z2 - 0.5, z2 + 0.1, [C.roof, shade(C.roof, 0.95), shade(C.roof, 1.06)][i], a * 0.16); } for (const x of [-2.2, 0, 2.2]) G.box(x - 0.5, x + 0.5, -0.9, 0.9, 0.62, 1.16, C.low, 0.1);
}, 2.1);
const AUTOS = ['#b9c0c4', '#1f2428', '#e9ebec', '#8f2229', '#29548a', '#5c6468'];
/** Voiture particulière, simplifiée. */
function auto(G: Geo, x: number, z: number, col: string) { G.box(x - 2.05, x + 2.05, -0.86, 0.86, z + 0.22, z + 0.78, col, 0.06); G.box(x - 1.25, x + 0.95, -0.76, 0.76, z + 0.76, z + 1.38, '#1c252b', 0.2); G.box(x - 1.0, x + 0.7, -0.6, 0.6, z + 1.36, z + 1.41, col, 0.04); for (const u of [-1.3, 1.3]) G.box(x + u - 0.3, x + u + 0.3, -0.88, 0.88, z, z + 0.56, '#17191b', 0.08); }
const PORTEAUTO = wagon({ body: '#7f2f35', band: '#6a262c', door: '#7f2f35', roof: '#9aa1a4', low: '#3a2426', acc: '#c9ced0' }, (G, c, C) => {
  const L = c.l / 2, n = c.n ?? 0; for (const z of [0.95, 2.72]) { G.box(-L + 0.3, L - 0.3, -1.4, 1.4, z, z + 0.14, C.body); for (const s of [-1, 1]) G.box(-L + 0.3, L - 0.3, s * 1.42 - 0.05, s * 1.42 + 0.05, z - 0.08, z + 0.32, C.band); }
  for (let i = 0; i <= 8; i++) { const x = -L + 0.6 + (i * (c.l - 1.2)) / 8; for (const s of [-1, 1]) { G.box(x - 0.09, x + 0.09, s * 1.42 - 0.07, s * 1.42 + 0.07, 1.0, 2.8, C.band); G.box(x - 0.05, x + 0.05, s * 1.42 - 0.04, s * 1.42 + 0.04, 2.8, 3.5, C.band); } } for (const s of [-1, 1]) G.bar([-L + 0.4, s * 1.42, 3.5], [L - 0.4, s * 1.42, 3.5], 0.06, C.acc);
  for (let i = 0; i < 5; i++) { const x = -L + 3 + i * 5.3; auto(G, x, 1.1, AUTOS[(i + n * 2) % 6]); auto(G, x, 2.87, AUTOS[(i * 2 + n + 1) % 6]); }
});
const BOBINES = wagon({ body: '#2b5f8f', band: '#24507a', door: '#2b5f8f', roof: '#2b5f8f', low: '#33383b', acc: '#c9ced0' }, (G, c, C) => {
  const L = c.l / 2, w = 1.42, col = (c.n ?? 0) % 2 ? shade(C.body, 0.82) : C.body, P: Pt[] = [[-w, 1.3], [-w, 2.7], [-1.24, 3.4], [-0.7, 3.82], [0, 3.95], [0.7, 3.82], [1.24, 3.4], [w, 2.7], [w, 1.3]], hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]; }, Q = hex(col), a = L - 0.5; G.box(-L + 0.35, L - 0.35, -1.35, 1.35, 0.92, 1.3, C.low);
  for (let i = 0; i < P.length - 1; i++) G.quad([-a, P[i][0], P[i][1]], [a, P[i][0], P[i][1]], [a, P[i + 1][0], P[i + 1][1]], [-a, P[i + 1][0], P[i + 1][1]], Q, Array(4).fill([0, P[i][1] - P[i + 1][1] ? Math.sign(P[i][0] + P[i + 1][0]) * Math.abs(P[i][1] - P[i + 1][1]) : 0, Math.abs(P[i][0] - P[i + 1][0]) + 0.05]));
  // bâche tendue sur ses arceaux : plis réguliers
  for (let x = -a; x <= a + 0.01; x += (2 * a) / 9) for (let i = 0; i < P.length - 1; i++) G.bar([x, P[i][0] * 1.01, P[i][1]], [x, P[i + 1][0] * 1.01, P[i + 1][1]], 0.07, shade(col, 0.8)); for (const s of [-1, 1]) { const N: [number, number, number][] = Array(3).fill([s, 0, 0]); for (let i = 1; i < P.length - 1; i++) G.tri([[s * a, P[0][0], P[0][1]], [s * a, P[i][0], P[i][1]], [s * a, P[i + 1][0], P[i + 1][1]]], N, hex(shade(col, 0.7))); G.box(-a, a, Math.min(s * w, s * (w + 0.03)), Math.max(s * w, s * (w + 0.03)), 1.3, 1.42, C.acc); }
}, 2.1);
const W: Record<string, Part> = { cont: CONTENEUR, citerne: CITERNE, vrac: TREMIE, auto: PORTEAUTO, acier: BOBINES };
export const FRET: Record<string, Partial<Record<CarSpec['k'], Part>>> = Object.fromEntries(Object.entries(W).flatMap(([g, wag]) => [[`f${g}`, { loco: BB27000, wag }], [`f${g}d`, { loco: BB75000, wag }]]));
