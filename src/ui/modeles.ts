// Modèles de trains : section, nez, et élévations peintes d'après les vrais matériels.
// Flanc : x compté depuis la pointe du nez. Face : v depuis l'axe. Hauteurs au-dessus du rail, en mètres.
import type { CarSpec, TrainType } from '../core/catalog';
import { FEU, SOMBRE, VITRE, shade, type Geo, type Pen } from './train3d';

/** Teintes d'un matériel. Une livrée personnalisée remplace body, door, band et roof. */
export interface Pal { body: string; band: string; door: string; roof: string; low: string; acc: string }
export interface Part {
  pal: Pal; sec: [number, number][];                      // demi-section : [part de la demi-largeur, hauteur], du bas vers le faîte
  nose?: [number, number, number, number][];              // [recul depuis la pointe, dessus, dessous, part de la demi-largeur]
  hard?: boolean; w?: number; gang?: number; nogang?: boolean; eq?: number; wire?: number; nobody?: boolean;
  side: (p: Pen, c: CarSpec, C: Pal, T: TrainType) => void; front?: (p: Pen, C: Pal, T: TrainType) => void; end?: (p: Pen, C: Pal, T: TrainType) => void; top?: (p: Pen, c: CarSpec, C: Pal, T: TrainType) => void;
  build?: (G: Geo, c: CarSpec, C: Pal, W: number) => void; // volumes propres au modèle : caisses de wagon, citernes, capots
}
type Pt = [number, number];
const VER = '#1d2931', VERC = '#26343d';

// ───────── Éléments communs ─────────
/** Bogie vu de côté : châssis, roues, suspension. */
export function bogie(p: Pen, x: number, wb = 2.4, r = 0.43, col = '#3a4044') {
  p.r(x - wb / 2 - 0.55, x + wb / 2 + 0.55, 0.42, 0.72, col, 1, 0.1); p.r(x - 0.45, x + 0.45, 0.34, 0.92, shade(col, 0.8), 1, 0.08);
  for (const s of [-1, 1]) { const u = x + (s * wb) / 2; p.o(u, r, r, r, '#23272a'); p.o(u, r, r * 0.8, r * 0.8, '#5b6166'); p.o(u, r, r * 0.62, r * 0.62, '#34393d'); p.r(u - 0.2, u + 0.2, r - 0.12, r + 0.22, shade(col, 1.25), 1, 0.05); p.o(u, r, 0.1, 0.1, '#a7adb1'); }
}
/** Porte à vantaux vitrés. */
export function porte(p: Pen, x: number, w: number, z0: number, z1: number, col: string, o: { n?: number; g?: Pt | null; cadre?: string; gr?: number; m?: number } = {}) {
  const n = o.n ?? 2, l = w / n, gr = o.gr ?? 0.13; p.r(x - w / 2 - 0.05, x + w / 2 + 0.05, z0 - 0.03, z1 + 0.05, o.cadre ?? shade(col, 0.55), 1, 0.06);
  for (let i = 0; i < n; i++) { const a = x - w / 2 + i * l; p.r(a + 0.02, a + l - 0.02, z0, z1, col, 1, 0.03); if (o.g !== null) { const [a0, a1] = o.g ?? [z0 + (z1 - z0) * 0.42, z1 - 0.16]; p.r(a + gr, a + l - gr, a0, a1, VER, o.m ?? VITRE, 0.07); p.r(a + gr, a + l - gr, a0 + (a1 - a0) * 0.72, a1 - 0.02, VERC, VITRE, 0.06); } }
  p.r(x - w / 2, x + w / 2, z0 - 0.06, z0, '#4a5156');
}
/** Vitres réparties entre a et b. */
export function vitres(p: Pen, a: number, b: number, z0: number, z1: number, pane: number, gap: number, rad = 0.08, o: { cadre?: string; ouvr?: boolean; col?: string } = {}) {
  const l = b - a; if (l < 0.4) return; const n = Math.max(1, Math.round((l + gap) / (pane + gap))), w = (l - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) { const x = a + i * (w + gap); if (o.cadre) p.r(x - 0.06, x + w + 0.06, z0 - 0.06, z1 + 0.06, o.cadre, 1, rad + 0.05); p.r(x, x + w, z0, z1, o.col ?? VER, VITRE, rad); p.r(x + 0.04, x + w - 0.04, z0 + 0.05, z0 + (z1 - z0) * 0.3, shade(o.col ?? VER, 1.22), VITRE, rad * 0.6); if (o.ouvr) p.r(x, x + w, z1 - (z1 - z0) * 0.27, z1 - (z1 - z0) * 0.27 + 0.05, '#525b61'); }
}
interface Flanc {
  low?: [number, string]; toit: number; coul?: string; bandes?: [number, number, string][]; // haut du bas de caisse, début du pavillon, filets
  bandeau?: [number, number, string, number?]; bcab?: number; // bandeau vitré : bas, haut, teinte, début depuis le nez
  vit?: Pt[]; pane?: number; gap?: number; rad?: number; ouvr?: boolean; cadre?: string; nez?: number; fin?: number;
  porte?: { w: number; z: Pt; n?: number; g?: Pt | null; cadre?: string; gr?: number; col?: string };
  bog?: number[]; wb?: number; roue?: number; jupe?: number; // positions des bogies, comptées depuis l'avant (≥ 0) ou l'arrière (< 0)
}
/** Flanc complet : fond, filets, vitres entre les portes, portes, bogies. */
export function flanc(p: Pen, c: CarSpec, C: Pal, z0: number, o: Flanc) {
  const l = c.l, cab = c.k === 'cab' || c.k === 'pow' || c.k === 'loco'; p.r(-0.3, l + 0.3, z0 - 0.02, 5.2, C.body); if (o.low) p.r(-0.3, l + 0.3, z0 - 0.02, o.low[0], o.low[1]); p.r(-0.3, l + 0.3, o.toit, 5.2, o.coul ?? C.roof); for (const [a, b, q] of o.bandes ?? []) p.r(-0.3, l + 0.3, a, b, q);
  const nz = cab ? o.nez ?? 3 : 0.3, D = c.d.map((x) => x * l), w = o.porte?.w ?? 0; if (o.bandeau) p.r(cab ? o.bcab ?? nz : -0.3, l + 0.3, o.bandeau[0], o.bandeau[1], o.bandeau[2], o.bandeau[3] ?? 1);
  const cut = [nz, ...D.flatMap((d) => [d - w / 2 - 0.22, d + w / 2 + 0.22]), l - (o.fin ?? 0.35)]; for (let i = 0; i < cut.length; i += 2) for (const [a, b] of o.vit ?? []) vitres(p, cut[i], cut[i + 1], a, b, o.pane ?? 1.5, o.gap ?? 0.2, o.rad ?? 0.1, { ouvr: o.ouvr, cadre: o.cadre });
  p.r(-0.3, l + 0.3, z0 - 0.02, z0 + 0.05, 'rgba(15,20,24,.45)'); if (o.porte) for (const d of D) porte(p, d, w, o.porte.z[0], o.porte.z[1], o.porte.col ?? C.door, o.porte);
  for (const q of o.bog ?? []) { const x = q < 0 || Object.is(q, -0) ? l + q : q; if (o.jupe) p.r(x - (o.wb ?? 2.4) / 2 - 0.62, x + (o.wb ?? 2.4) / 2 + 0.62, 0, o.jupe, '#2a2f33', 1, 0.12); bogie(p, x, o.wb, o.roue); }
}
/** Coffres sous caisse entre a et b. */
const coffres = (p: Pen, a: number, b: number, z1: number, col = '#4b5257') => { for (let x = a; x < b - 0.5; x += 1.75) p.r(x, Math.min(b, x + 1.55), 0.34, z1, shade(col, (Math.round(x * 3) % 3) * 0.12 + 0.82), 1, 0.05); };
/** Attelage automatique dans sa niche. */
const attel = (p: Pen, z = 1, w = 0.55, h = 0.3) => { p.r(-w, w, z - h, z + h, '#14181b', 1, 0.09); p.r(-0.2, 0.2, z - 0.17, z + 0.17, '#5b6268', 1, 0.05); p.o(0, z, 0.1, 0.1, '#8c9499'); };
const tampons = (p: Pen, z = 1.02) => { p.r(-1.45, 1.45, z - 0.16, z + 0.16, '#3a3f43'); p.oo(0.87, z, 0.27, '#22272a'); p.oo(0.87, z, 0.2, '#565d62'); p.r(-0.12, 0.12, z - 0.24, z + 0.14, '#1c2023'); p.l([[0.35, z - 0.05], [0.42, z - 0.5]], '#191d20', 0.05); p.l([[-0.35, z - 0.05], [-0.42, z - 0.5]], '#191d20', 0.05); };
/** Phare rond avec réflecteur, et feu rouge. */
const phare = (p: Pen, v: number, z: number, r: number, cadre = '#20262a') => { p.oo(v, z, r * 1.25, cadre); p.oo(v, z, r, '#dfe6ea'); p.oo(v, z, r * 0.72, '#fffdf2', FEU); };
const rouge = (p: Pen, v: number, z: number, r = 0.08) => p.oo(v, z, r, '#c8281e');
/** Girouette à diodes. */
const girouette = (p: Pen, z: number, w: number, h = 0.2) => { p.r(-w, w, z - h / 2, z + h / 2, '#11161a', 1, 0.04); for (let i = 0; i < 9; i++) p.r(-w * 0.82 + (i * w * 1.64) / 9, -w * 0.82 + ((i + 0.62) * w * 1.64) / 9, z - h * 0.25, z + h * 0.25, '#ff9d2e', FEU); };
const essuie = (p: Pen, v0: number, z0: number, v1: number, z1: number) => p.l([[v0, z0], [v1, z1]], '#0c1013', 0.035);

// Sections courantes
const S_TRAM: Pt[] = [[0.96, 0.26], [1, 0.6], [1, 1.9], [0.955, 2.65], [0.84, 3.05], [0.55, 3.24], [0, 3.28]];
const S_TER: Pt[] = [[0.93, 0.42], [1, 0.95], [1, 1.95], [0.965, 2.8], [0.86, 3.42], [0.62, 3.78], [0.3, 3.9], [0, 3.92]];
const S_DUP: Pt[] = [[0.93, 0.4], [0.995, 0.85], [1, 2.1], [0.97, 3], [0.86, 3.72], [0.64, 4.1], [0.32, 4.26], [0, 4.3]];

// ───────── Tramways ─────────
const EUROTRAM: Part = {
  pal: { body: '#8d857d', band: '#f2f1ec', door: '#4f6b66', roof: '#c9c4bc', low: '#f2f1ec', acc: '#1d4f4a' }, sec: [[0.97, 0.24], [1, 0.55], [1, 1.75], [0.95, 2.45], [0.8, 2.88], [0.5, 3.07], [0, 3.1]], gang: 0.96,
  nose: [[0, 0.98, 0.24, 0.7], [0.1, 1.14, 0.24, 0.8], [0.35, 1.42, 0.24, 0.905], [0.9, 2.05, 0.24, 0.98], [1.6, 2.68, 0.24, 1], [2.2, 3.0, 0.24, 1], [2.58, 3.1, 0.24, 1]],
  side(p, c, C) {
    flanc(p, c, C, 0.24, { toit: 2.8 }); p.r(-1, c.l + 1, 0.42, 0.86, C.band); p.r(-1, c.l + 1, 0.2, 0.42, '#2a2f32'); p.r(-1, c.l + 1, 0.86, 0.9, '#5c5650');
    if (c.k === 'cab') { p.p([[0.72, 0.98], [2.42, 0.98], [2.42, 2.66], [2.12, 2.62], [1.6, 2.24], [1.08, 1.62]], '#15221f', SOMBRE, 0.18); p.p([[0, 0.86], [0.62, 0.86], [0.9, 1.42], [0, 1.42]], C.acc); return; }
    if (c.k === 'nac') { p.r(0.12, c.l - 0.12, 0.98, 2.62, '#15221f', VITRE, 0.1); bogie(p, c.l / 2, 1.5, 0.3); p.r(-0.1, c.l + 0.1, 0.42, 0.86, C.band, 1); return; }
    const D = c.d.map((x) => x * c.l); vitres(p, 0.14, c.l - 0.14, 0.98, 2.62, 1.06, 0.1, 0.06, { col: '#1a2a28' }); for (const d of D) { p.r(d - 0.78, d + 0.78, 0.42, 2.66, '#3b3632', 1, 0.05); p.r(d - 0.72, d + 0.72, 0.46, 2.6, C.door, 1, 0.05); for (const s of [-1, 1]) p.r(d + s * 0.36 - 0.29, d + s * 0.36 + 0.29, 0.62, 2.5, '#1a2a28', VITRE, 0.09); }
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.body); p.r(-2, 2, 2.95, 5.2, C.roof); p.s([[0.97, 0.98], [1.14, 1.35], [1.1, 1.95], [0.93, 2.6], [0.66, 2.93], [0, 3.0]], '#12201f', SOMBRE, 0.25); p.s([[1.0, 0.86], [1.1, 1.25], [1.08, 1.38], [0, 1.3], [0, 0.86]], C.acc); p.r(-2, 2, 0.42, 0.9, C.band); p.r(-2, 2, 0, 0.42, '#25292c'); girouette(p, 2.68, 0.5); for (const s of [-1, 1]) { p.o(s * 0.78, 1.0, 0.17, 0.085, '#20262a'); p.o(s * 0.78, 1.0, 0.13, 0.06, '#fff6d8', FEU); } essuie(p, 0.1, 1.36, -0.55, 1.75); },
};
const BORDEAUX: Part = {
  pal: { body: '#c3cacf', band: '#2c5f8c', door: '#33424c', roof: '#2c5f8c', low: '#9aa4aa', acc: '#1c3f60' }, sec: S_TRAM,
  nose: [[0, 0.95, 0.24, 0.62], [0.08, 1.14, 0.24, 0.72], [0.35, 1.48, 0.24, 0.86], [0.9, 2.15, 0.24, 0.96], [1.6, 2.82, 0.24, 1], [2.3, 3.18, 0.25, 1], [2.9, 3.28, 0.26, 1]],
  side(p, c, C) {
    flanc(p, c, C, 0.24, { toit: 2.82, nez: 3.1, low: [0.72, C.low], bandeau: [1.0, 2.66, '#1c2830'], bcab: 2.9, vit: [[1.08, 2.58]], pane: 1.3, gap: 0.08, rad: 0.05, porte: { w: 1.3, z: [0.36, 2.66], g: [0.6, 2.54], gr: 0.07, col: '#26333b' } });
    if (c.k === 'nac') { p.r(-0.1, c.l + 0.1, 0.24, 1.0, C.low); bogie(p, c.l / 2, 1.8, 0.3); p.r(0.1, c.l - 0.1, 0.4, 0.98, C.body, 1, 0.14); }
    if (c.k === 'cab') { p.p([[-0.2, 0.2], [2.95, 0.2], [2.62, 1.0], [2.55, 2.0], [2.95, 3.4], [-0.2, 3.4]], C.band); p.p([[0.78, 1.18], [2.28, 1.18], [2.2, 1.9], [2.36, 2.62], [2.02, 2.6], [1.46, 2.2], [1.02, 1.68]], '#131c22', SOMBRE, 0.2); }
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.s([[0.86, 1.2], [1.02, 1.7], [0.99, 2.3], [0.8, 2.92], [0, 3.06]], '#111a20', SOMBRE, 0.24); p.r(-2, 2, 0.1, 0.36, '#20262a'); girouette(p, 2.76, 0.5); phare(p, 0.62, 0.86, 0.095, C.acc); rouge(p, 0.84, 0.92, 0.055); p.r(-0.5, 0.5, 0.42, 0.62, shade(C.band, 0.75), 1, 0.08); essuie(p, 0.05, 1.26, -0.5, 1.85); },
};
const STRASBOURG: Part = {
  pal: { body: '#a9a49b', band: '#f4f4f0', door: '#3d4a4a', roof: '#cfcbc4', low: '#f4f4f0', acc: '#1d4a45' }, sec: S_TRAM,
  nose: [[0, 0.98, 0.24, 0.6], [0.09, 1.18, 0.24, 0.72], [0.4, 1.55, 0.24, 0.87], [1.0, 2.24, 0.24, 0.97], [1.7, 2.88, 0.24, 1], [2.4, 3.2, 0.25, 1], [3, 3.28, 0.26, 1]],
  side(p, c, C) {
    flanc(p, c, C, 0.24, { toit: 2.84, nez: 3.2, bandeau: [1.0, 2.7, '#1b2729'], bcab: 3.0, vit: [[1.08, 2.62]], pane: 1.3, gap: 0.08, rad: 0.05, porte: { w: 1.3, z: [0.36, 2.68], g: [0.58, 2.56], gr: 0.07, col: '#263433' } });
    p.r(-0.3, c.l + 0.3, 0.24, 0.4, '#2a2f32'); for (const [a, b] of [[-0.3, c.l + 0.3]]) { p.r(a, b, 0.4, 0.92, C.band); p.r(a, b, 0.92, 0.95, '#6f6a62'); } if (c.k !== 'nac') for (const d of c.d) porte(p, d * c.l, 1.3, 0.36, 2.68, '#263433', { g: [0.58, 2.56], gr: 0.07 }); else { bogie(p, c.l / 2, 1.8, 0.3); p.r(0.1, c.l - 0.1, 0.42, 0.92, C.band, 1, 0.14); }
    if (c.k === 'cab') { p.p([[0.68, 1.1], [2.72, 1.1], [2.72, 2.66], [2.3, 2.64], [1.62, 2.22], [1.08, 1.68]], '#131d1d', SOMBRE, 0.2); p.p([[-0.2, 0.92], [0.5, 0.92], [0.92, 1.5], [-0.2, 1.5]], C.acc); }
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.roof); p.s([[0.82, 0.92], [1.06, 1.42], [1.06, 2.1], [0.88, 2.76], [0.6, 3.05], [0, 3.12]], '#111b1c', SOMBRE, 0.24); p.s([[0.86, 0.86], [1.02, 1.28], [0, 1.2], [0, 0.86]], C.acc); p.r(-2, 2, 0.4, 0.9, C.band); p.r(-2, 2, 0, 0.4, '#25292c'); girouette(p, 2.78, 0.52); for (const s of [-1, 1]) { p.o(s * 0.66, 1.0, 0.15, 0.08, '#dfe6ea'); p.o(s * 0.66, 1.0, 0.11, 0.055, '#fff6d8', FEU); } rouge(p, 0.86, 1.06, 0.045); essuie(p, 0.05, 1.24, -0.55, 1.9); },
};

// ───────── Trains régionaux ─────────
const X73500: Part = {
  pal: { body: '#b3b7b9', band: '#2c50a6', door: '#c9cccd', roof: '#8c9194', low: '#73787c', acc: '#2c50a6' }, sec: [[0.92, 0.5], [1, 1.05], [1, 2], [0.965, 2.75], [0.85, 3.32], [0.6, 3.62], [0.3, 3.73], [0, 3.76]], eq: 0.2,
  nose: [[0, 1.42, 0.45, 0.66], [0.06, 1.66, 0.42, 0.76], [0.3, 1.94, 0.4, 0.88], [0.9, 2.62, 0.4, 0.965], [1.7, 3.32, 0.42, 1], [2.5, 3.66, 0.46, 1], [3.2, 3.76, 0.5, 1]],
  side(p, c, C) {
    flanc(p, c, C, 0.5, { toit: 3.42, low: [1.12, C.low], nez: 4.3, fin: 4.3, bandeau: [1.92, 2.92, '#2a3339'], bcab: 4.1, vit: [[2, 2.84]], pane: 1.9, gap: 0.12, rad: 0.08, porte: { w: 1.25, z: [0.72, 3.02], g: [1.75, 2.86] }, bog: [4.2, -4.2], wb: 2.6 }); coffres(p, 6.5, c.l - 6.5, 0.62);
    for (const [m, X] of [[1, 0], [-1, c.l]] as const) { const f = (q: Pt[]): Pt[] => q.map(([x, z]) => [X + m * x, z]); p.p(f([[-0.3, 1.36], [0.5, 1.36], [2.3, 2.5], [3.5, 3.9], [-0.3, 3.9]]), C.band); p.p(f([[-0.3, 0.3], [2.2, 0.3], [1.5, 1.2], [0.4, 1.36], [-0.3, 1.36]]), C.low); p.p(f([[2.55, 1.98], [3.5, 1.98], [3.5, 2.86], [3.1, 2.86]]), '#151d23', SOMBRE, 0.1); }
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.r(-2, 2, 0, 1.34, C.low); p.s([[1.02, 1.72], [1.1, 2.1], [0.97, 3.0], [0.8, 3.44], [0, 3.5]], '#10181e', SOMBRE, 0.16); p.r(-0.95, 0.95, 0.72, 1.28, '#1b2024', 1, 0.12); attel(p, 0.98, 0.42, 0.2); phare(p, 0.88, 1.5, 0.12); rouge(p, 0.64, 1.5, 0.06); p.r(-0.35, 0.35, 3.52, 3.64, '#fff6d8', FEU, 0.05); essuie(p, 0, 1.76, 0.5, 2.6); },
};
const AGC: Part = {
  pal: { body: '#b7bbbd', band: '#2a4da4', door: '#d9dbdc', roof: '#878d91', low: '#7b8085', acc: '#f0f2f3' }, sec: S_TER,
  nose: [[0, 1.3, 0.42, 0.56], [0.08, 1.62, 0.38, 0.7], [0.4, 1.95, 0.36, 0.86], [1.1, 2.68, 0.36, 0.965], [2, 3.4, 0.38, 1], [3, 3.82, 0.41, 1], [3.8, 3.92, 0.42, 1]],
  side(p, c, C) {
    flanc(p, c, C, 0.42, { toit: 3.5, low: [1.05, C.low], nez: 5.0, bandeau: [1.85, 2.95, '#242c32'], bcab: 4.8, vit: [[1.94, 2.86]], pane: 1.55, gap: 0.14, rad: 0.08, porte: { w: 1.4, z: [0.66, 2.98], g: [1.7, 2.82], cadre: '#40474c' }, bog: c.k === 'cab' ? [4.1, -0.0] : [0, -0.0], wb: 2.7, jupe: 0.98 });
    if (c.k === 'cab') { p.p([[-0.3, 1.5], [0.9, 1.5], [2.6, 1.72], [3.7, 2.7], [5.4, 3.5], [5.4, 4.2], [-0.3, 4.2]], C.band, 1); p.p([[-0.3, 0.3], [1.9, 0.3], [1.9, 1.05], [0.9, 1.5], [-0.3, 1.5]], C.low); p.r(3.55, 4.15, 0.98, 2.86, shade(C.body, 0.92), 1, 0.05); p.r(3.66, 4.04, 2.0, 2.76, '#151d23', SOMBRE, 0.06); p.p([[0.05, 1.42], [0.95, 1.5], [1.15, 1.72], [0.3, 1.86]], C.acc, 1, 0.1); }
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.r(-2, 2, 0, 1.36, C.low); p.s([[0.86, 1.84], [1.12, 2.3], [1.02, 3.05], [0.8, 3.52], [0, 3.6]], '#0f171d', SOMBRE, 0.2); p.s([[0.62, 1.36], [0.72, 1.86], [0, 1.86], [0, 1.36]], shade(C.band, 0.92)); p.d([[0.68, 1.42], [1.24, 1.52], [1.26, 1.86], [0.78, 1.84]], C.acc, 1, 0.08); phare(p, 0.9, 1.64, 0.105); rouge(p, 1.12, 1.68, 0.06); p.r(-0.8, 0.8, 0.62, 1.3, '#171c20', 1, 0.12); attel(p, 0.96, 0.5, 0.26); p.s([[1.2, 0.36], [1.1, 0.6], [0, 0.56], [0, 0.36]], '#8b9195'); p.r(-0.14, 0.14, 3.63, 3.73, '#fff6d8', FEU, 0.04); essuie(p, 0.02, 1.96, 0.55, 2.85); },
};
const REGIOLIS: Part = {
  pal: { body: '#f1f2f2', band: '#2b52a5', door: '#2b52a5', roof: '#9aa1a5', low: '#cfd3d5', acc: '#2b52a5' }, sec: S_TER,
  nose: [[0, 1.3, 0.4, 0.55], [0.1, 1.66, 0.36, 0.7], [0.45, 2.02, 0.34, 0.86], [1.2, 2.72, 0.35, 0.97], [2.1, 3.42, 0.37, 1], [3.1, 3.82, 0.4, 1], [3.9, 3.92, 0.42, 1]],
  side(p, c, C) {
    const cab = c.k === 'cab'; flanc(p, c, C, 0.42, { toit: 3.62, low: [0.86, C.low], nez: 5.4, vit: [[1.88, 2.84]], pane: 1.75, gap: 0.24, rad: 0.12, cadre: '#30383e', porte: { w: 1.45, z: [0.62, 2.98], g: [1.6, 2.84], cadre: '#cdd1d3' }, bog: cab ? [4.3, -0.0] : [0, -0.0], wb: 2.6, jupe: 0.9 });
    p.r(cab ? 3.4 : -0.3, c.l + 0.3, 3.2, 3.64, C.band); if (!cab) return; p.p([[0.95, 2.36], [1.7, 2.72], [2.7, 3.2], [3.6, 3.2], [3.6, 4.1], [-0.3, 4.1], [-0.3, 2.3]], C.band); p.r(3.55, 4.2, 0.95, 2.98, shade(C.body, 0.94), 1, 0.06); p.r(3.68, 4.07, 2.0, 2.82, '#151d23', SOMBRE, 0.07); p.p([[0.02, 1.66], [0.72, 1.7], [1.25, 1.98], [0.5, 2.0]], '#2c343a', 1, 0.06); p.p([[0.3, 1.74], [0.72, 1.78], [0.98, 1.92], [0.45, 1.9]], '#f4f7f8', 1, 0.04);
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.body); p.r(-2, 2, 2.3, 5.2, C.band); p.d([[1.0, 1.9], [1.5, 1.9], [1.5, 2.32], [1.12, 2.32]], C.body); p.s([[0.42, 1.98], [0.88, 2.32], [1.03, 2.8], [0.9, 3.38], [0.62, 3.74], [0, 3.82]], '#0f171d', SOMBRE, 0.22); p.s([[0.4, 1.98], [0.7, 2.18], [0, 2.3], [0, 1.98]], '#2d353b', 1, 0.05); p.o(0, 2.12, 0.085, 0.085, '#c9d0d4'); p.d([[0.56, 1.62], [1.16, 1.78], [1.2, 2.02], [0.74, 1.94]], '#2c343a', 1, 0.07); phare(p, 0.8, 1.8, 0.09, '#2c343a'); rouge(p, 1.04, 1.88, 0.06); p.r(-0.58, 0.58, 0.72, 1.42, '#15191c', 1, 0.14); attel(p, 1.02, 0.4, 0.2); p.s([[1.25, 0.34], [1.15, 0.52], [0, 0.52], [0, 0.34]], C.low); p.r(-0.2, 0.2, 3.62, 3.72, '#fff6d8', FEU, 0.04); essuie(p, 0, 2.34, 0.42, 3.1); },
};
const FLIRT: Part = {
  pal: { body: '#f3f4f4', band: '#d0202d', door: '#d0202d', roof: '#5a6167', low: '#1f3f49', acc: '#2f7fc1' }, sec: [[0.93, 0.4], [1, 0.9], [1, 2], [0.97, 2.85], [0.86, 3.5], [0.62, 3.88], [0.3, 4.0], [0, 4.02]],
  nose: [[0, 1.2, 0.42, 0.62], [0.06, 1.55, 0.38, 0.74], [0.3, 1.95, 0.36, 0.86], [0.75, 2.6, 0.36, 0.95], [1.4, 3.3, 0.37, 0.995], [2.2, 3.8, 0.39, 1], [3, 4.02, 0.4, 1]],
  side(p, c, C) {
    const cab = c.k === 'cab'; flanc(p, c, C, 0.4, { toit: 3.58, low: [0.82, C.low], nez: 4.6, bandeau: [1.72, 2.9, '#20282d'], bcab: 4.4, vit: [[1.8, 2.82]], pane: 1.7, gap: 0.12, rad: 0.05, porte: { w: 1.4, z: [0.6, 2.96], g: [1.1, 2.8], gr: 0.11, cadre: '#b01b26' }, bog: cab ? [3.9, -0.0] : [0, -0.0], wb: 2.6, jupe: 0.95 });
    p.r(-0.3, c.l + 0.3, 3.34, 3.6, C.band); if (cab) { for (const [a, w, q] of [[2.9, 0.85, C.acc], [4.0, 0.36, '#1c3d78']] as const) p.p([[a + 0.7, 0.82], [a + 0.7 + w, 0.82], [a - 0.5 + w, 2.1], [a - 0.2 + w, 3.34], [a - 0.2, 3.34], [a - 0.5, 2.1]], q); p.p([[-0.3, 1.45], [0.42, 1.45], [0.62, 2.2], [1.28, 2.95], [2.3, 3.5], [3.2, 3.6], [3.2, 4.2], [-0.3, 4.2]], C.band); p.p([[1.0, 1.9], [2.95, 1.9], [2.95, 2.86], [2.4, 2.92], [1.7, 2.62]], '#141b20', SOMBRE, 0.25); }
    else { const m = c.l * 0.5; p.p([[m - 0.6, 0.82], [m + 0.2, 0.82], [m - 0.6, 1.7], [m - 1.4, 1.7]], C.acc); p.p([[m + 0.5, 0.82], [m + 0.85, 0.82], [m + 0.05, 1.7], [m - 0.3, 1.7]], '#1c3d78'); }
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.d([[1.12, 0], [2, 0], [2, 3], [1.3, 2.2], [1.12, 1.5]], C.body); p.s([[0.78, 1.96], [1.0, 2.3], [1.02, 2.95], [0.86, 3.6], [0.6, 3.86], [0, 3.92]], '#10161a', SOMBRE, 0.2); girouette(p, 3.62, 0.5); p.r(-2, 2, 0, 1.2, C.low); p.r(-1.25, 1.25, 0.5, 1.18, '#262c30', 1, 0.16); for (let i = 0; i < 3; i++) p.d([[0.66, 0.62 + i * 0.18], [1.2, 0.62 + i * 0.18], [1.2, 0.72 + i * 0.18], [0.66, 0.72 + i * 0.18]], '#4b5358'); attel(p, 0.9, 0.42, 0.24); p.d([[0.7, 1.42], [1.3, 1.56], [1.32, 1.78], [0.8, 1.68]], '#14191c', 1, 0.05); p.oo(0.92, 1.58, 0.1, '#fffbe4', FEU, 0.08); rouge(p, 1.14, 1.64, 0.05); p.r(-0.3, 0.3, 1.5, 1.72, '#f6f7f7', 1, 0.05); essuie(p, 0, 2.04, 0.5, 2.95); },
};
const FRANCILIEN: Part = {
  pal: { body: '#f2f3f3', band: '#d11f47', door: '#c3174f', roof: '#a0a6aa', low: '#7e868b', acc: '#3f9b46' }, sec: [[0.93, 0.42], [1, 0.95], [1, 2], [0.97, 2.85], [0.87, 3.5], [0.64, 3.9], [0.3, 4.04], [0, 4.06]],
  nose: [[0, 1.45, 0.44, 0.6], [0.08, 1.75, 0.4, 0.74], [0.4, 2.1, 0.38, 0.88], [1.0, 2.75, 0.38, 0.97], [1.9, 3.5, 0.4, 1], [2.8, 3.95, 0.42, 1], [3.5, 4.06, 0.42, 1]],
  side(p, c, C) {
    const cab = c.k === 'cab'; flanc(p, c, C, 0.42, { toit: 3.66, low: [0.8, C.low], nez: 4.9, bandeau: [1.72, 3.04, '#20272c'], bcab: 5.0, vit: [[1.82, 2.94]], pane: 1.5, gap: 0.1, rad: 0.05, porte: { w: 1.95, z: [0.62, 3.1], g: [1.55, 2.92], gr: 0.16, cadre: '#8e1239' }, bog: cab ? [3.9, -0.0] : [0, -0.0], wb: 2.5, jupe: 0.95 });
    p.r(cab ? 4.6 : -0.3, c.l + 0.3, 3.04, 3.16, C.band); p.r(-0.3, c.l + 0.3, 1.22, 1.3, C.low); if (!cab) return; p.p([[-0.3, 0.3], [1.2, 0.3], [1.0, 1.4], [1.35, 2.3], [2.2, 3.2], [3.0, 3.9], [3.0, 4.3], [-0.3, 4.3]], C.band); p.p([[1.2, 0.3], [1.55, 0.3], [1.35, 1.4], [1.66, 2.3], [2.5, 3.2], [3.4, 3.9], [3.0, 3.9], [2.2, 3.2], [1.35, 2.3], [1.0, 1.4]], '#8d9499'); p.r(3.05, 3.75, 0.95, 3.0, shade(C.body, 0.93), 1, 0.06); p.r(3.2, 3.6, 2.15, 2.86, '#151d23', SOMBRE, 0.07); p.p([[5.05, 2.95], [5.1, 1.95], [4.55, 1.42], [4.2, 1.9], [4.25, 2.55]], C.acc, 1, 0.3);
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.s([[0.8, 0], [0.86, 1.3], [0.86, 2.1], [0.95, 2.6], [0.9, 3.4], [0.62, 3.95], [0, 4.0]], '#4a5157', 1, 0.1); p.s([[0.7, 2.24], [0.9, 2.5], [0.84, 3.2], [0.66, 3.66], [0, 3.74]], '#0f161b', SOMBRE, 0.14); phare(p, 0.7, 1.86, 0.15, '#dfe3e5'); phare(p, 1.06, 1.92, 0.11, '#f1d9e0'); p.r(-0.66, 0.66, 0.6, 1.5, '#15191c', 1, 0.14); attel(p, 1.02, 0.48, 0.3); p.s([[1.35, 0.3], [1.22, 0.56], [0, 0.56], [0, 0.3]], '#6d757a'); p.o(0, 3.86, 0.12, 0.06, '#fff6d8', FEU); p.r(-0.26, 0.26, 1.72, 1.96, '#7a1c5e', 1, 0.05); essuie(p, 0.02, 2.3, 0.5, 3.05); },
};
const REGIO2N: Part = {
  pal: { body: '#a4a8ab', band: '#2647b3', door: '#2647b3', roof: '#7d8386', low: '#83888c', acc: '#1d2226' }, sec: S_DUP,
  nose: [[0, 1.3, 0.42, 0.62], [0.08, 1.7, 0.38, 0.76], [0.4, 2.15, 0.36, 0.89], [1.0, 2.85, 0.36, 0.97], [1.9, 3.65, 0.38, 1], [2.8, 4.16, 0.4, 1], [3.6, 4.3, 0.4, 1]],
  side(p, c, C) {
    const cab = c.k === 'cab', dn: Pt = [1.02, 1.84], up: Pt = [2.62, 3.5]; flanc(p, c, C, 0.4, { toit: 3.82, low: [0.78, C.low], nez: 5.0, vit: c.lv ? [dn, up] : [[1.85, 2.85]], pane: 1.7, gap: 0.22, rad: 0.1, cadre: '#2a3136', porte: { w: 1.7, z: [0.62, 2.95], g: [1.5, 2.8], cadre: '#1b3690' }, bog: cab ? [4.0, -0.0] : [0, -0.0], wb: 2.6, jupe: 0.92 });
    if (!cab) return; p.p([[0.85, 2.1], [1.6, 2.35], [2.3, 3.0], [3.4, 3.4], [4.2, 3.82], [4.2, 4.5], [-0.3, 4.5], [-0.3, 2.1]], C.band); p.r(3.3, 4.0, 0.95, 3.0, shade(C.body, 1.12), 1, 0.06); p.r(3.44, 3.86, 2.1, 2.84, '#151d23', SOMBRE, 0.07); p.p([[0.1, 1.72], [0.85, 1.82], [1.7, 2.28], [0.7, 2.16]], '#f3f6f7', 1, 0.05);
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.r(-2, 2, 0, 2.06, C.body); p.s([[0.98, 2.16], [1.14, 2.55], [1.02, 3.35], [0.78, 3.86], [0, 3.96]], '#0f161b', SOMBRE, 0.16); p.d([[0.62, 1.86], [1.28, 1.98], [1.34, 2.26], [0.8, 2.14]], '#eef3f5', 1, 0.05); p.oo(0.88, 2.02, 0.09, '#fffdf0', FEU); rouge(p, 1.16, 2.1, 0.055); p.s([[0.86, 1.0], [0.6, 1.84], [0, 1.92], [0, 0.72], [0.74, 0.72]], C.acc, 1, 0.08); attel(p, 1.08, 0.46, 0.26); p.s([[1.3, 0.34], [1.2, 0.6], [0, 0.6], [0, 0.34]], C.low); p.o(0, 4.06, 0.13, 0.055, '#fff6d8', FEU); essuie(p, 0, 2.24, 0.5, 3.1); },
};

// ───────── Métros et trams-trains ─────────
const S_METRO: Pt[] = [[0.96, 0.62], [1, 0.95], [1, 2.2], [0.97, 2.95], [0.88, 3.28], [0.62, 3.44], [0, 3.48]];
/** Essieu à pneus et roue de guidage des métros sur pneumatiques. */
const pneu = (p: Pen, x: number) => { p.o(x, 0.48, 0.48, 0.48, '#17191b'); p.o(x, 0.48, 0.3, 0.3, '#7d858a'); p.o(x, 0.48, 0.12, 0.12, '#3b4145'); };
const MP14: Part = {
  pal: { body: '#eceeee', band: '#1f86cc', door: '#e3e6e7', roof: '#6b7276', low: '#656c71', acc: '#13181c' }, sec: S_METRO, eq: 0.16,
  nose: [[0, 3.1, 0.6, 0.86], [0.05, 3.26, 0.56, 0.915], [0.2, 3.38, 0.55, 0.965], [0.55, 3.47, 0.58, 1], [0.9, 3.48, 0.62, 1]],
  side(p, c, C) { flanc(p, c, C, 0.62, { toit: 3.16, low: [1.02, C.low], nez: 2.2, vit: [[1.62, 2.72]], pane: 1.35, gap: 0.25, rad: 0.16, cadre: '#2b3338', porte: { w: 1.5, z: [0.98, 2.9], g: [1.66, 2.72], gr: 0.14, cadre: '#7f878c' } }); p.r(-0.3, c.l + 0.3, 2.94, 3.18, C.band); for (const x of [2.4, 3.9, c.l - 3.9, c.l - 2.4]) pneu(p, x); coffres(p, 4.8, c.l - 4.8, 0.6); if (c.k === 'cab') { p.r(-0.2, 0.42, 0.5, 3.6, C.acc); p.p([[0.42, 0.5], [0.62, 0.5], [0.62, 3.2], [0.42, 3.4]], C.band); p.r(1.0, 1.72, 1.0, 2.92, shade(C.body, 0.94), 1, 0.06); p.r(1.12, 1.6, 1.75, 2.72, '#151d23', SOMBRE, 0.1); } },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.acc); p.s([[1.02, 1.72], [1.06, 2.2], [1.0, 3.02], [0.88, 3.12], [0, 3.14]], '#17212a', SOMBRE, 0.12); girouette(p, 2.92, 0.42, 0.18); p.s([[1.02, 1.36], [1.0, 1.6], [0, 1.54], [0, 1.36]], '#d9dddf'); for (const s of [-1, 1]) p.r(s * 0.8 - 0.16, s * 0.8 + 0.16, 1.42, 1.52, '#fffbe6', FEU, 0.04); rouge(p, 0.5, 1.47, 0.05); p.r(-0.8, 0.8, 0.72, 1.18, '#262c30', 1, 0.1); attel(p, 0.92, 0.34, 0.2); p.l([[0, 1.72], [0, 2.8]], '#0b0f12', 0.03); essuie(p, 0.1, 1.76, 0.62, 2.4); },
};
const VAL208: Part = {
  pal: { body: '#eef0f0', band: '#c8232c', door: '#e4e7e8', roof: '#cfd3d5', low: '#3b4246', acc: '#2b3237' }, sec: [[0.95, 0.55], [1, 0.85], [1, 2], [0.97, 2.75], [0.86, 3.12], [0.6, 3.25], [0, 3.28]], eq: 0.14,
  nose: [[0, 1.6, 0.55, 0.8], [0.06, 1.95, 0.5, 0.87], [0.3, 2.6, 0.5, 0.95], [0.62, 3.1, 0.52, 0.99], [1, 3.28, 0.55, 1]],
  side(p, c, C) { flanc(p, c, C, 0.55, { toit: 2.96, low: [0.95, C.low], nez: 1.5, vit: [[1.45, 2.62]], pane: 1.2, gap: 0.16, rad: 0.12, bandeau: [1.36, 2.7, '#2a3136'], bcab: 1.3, porte: { w: 1.45, z: [0.82, 2.78], g: [1.3, 2.62], gr: 0.12, cadre: '#6d757a' } }); p.r(-0.3, c.l + 0.3, 0.98, 1.05, C.band); pneu(p, 2.1); pneu(p, c.l - 2.1); if (c.k === 'cab') p.p([[-0.2, 0.4], [0.5, 0.4], [0.28, 1.2], [-0.2, 1.2]], C.low); },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.body); p.s([[0.78, 1.52], [0.84, 1.9], [0.76, 2.94], [0.62, 3.04], [0, 3.06]], '#141c22', SOMBRE, 0.1); p.r(-2, 2, 0, 1.12, C.low); p.r(-2, 2, 1.12, 1.18, C.band); phare(p, 0.62, 0.98, 0.075); rouge(p, 0.42, 0.98, 0.05); attel(p, 0.8, 0.32, 0.18); girouette(p, 2.84, 0.34, 0.16); essuie(p, 0.02, 1.58, 0.4, 2.4); },
};
const CITYVAL: Part = {
  pal: { body: '#f0f2f2', band: '#17a08a', door: '#dfe4e5', roof: '#a7aeb2', low: '#4a5257', acc: '#141a1e' }, sec: S_METRO, eq: 0.16,
  nose: [[0, 1.7, 0.6, 0.72], [0.08, 2.1, 0.55, 0.83], [0.35, 2.75, 0.54, 0.94], [0.8, 3.28, 0.56, 0.99], [1.3, 3.48, 0.62, 1]],
  side(p, c, C) { flanc(p, c, C, 0.62, { toit: 3.2, low: [0.98, C.low], nez: 1.6, bandeau: [1.34, 2.84, '#1c242a'], bcab: 1.2, vit: [[1.44, 2.74]], pane: 1.5, gap: 0.1, rad: 0.08, porte: { w: 1.6, z: [0.92, 2.9], g: [1.2, 2.74], gr: 0.11, cadre: '#5b646a' } }); p.p([[-0.2, 0.5], [0.7, 0.5], [0.9, 1.3], [1.5, 2.86], [1.9, 3.6], [-0.2, 3.6]], C.acc); p.p([[0.7, 0.5], [0.95, 0.5], [1.12, 1.3], [1.72, 2.86], [2.15, 3.6], [1.9, 3.6], [1.5, 2.86], [0.9, 1.3]], C.band); pneu(p, 2.3); pneu(p, c.l - 2); },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.acc); p.s([[1.02, 1.42], [1.1, 1.9], [0.98, 2.95], [0.8, 3.18], [0, 3.22]], '#1a262d', SOMBRE, 0.18); girouette(p, 2.96, 0.42, 0.18); p.d([[0.56, 1.12], [1.12, 1.2], [1.1, 1.34], [0.6, 1.26]], '#dfe6e8', 1, 0.04); p.oo(0.84, 1.23, 0.1, '#fffbe6', FEU, 0.055); rouge(p, 0.4, 1.2, 0.05); p.r(-0.7, 0.7, 0.62, 0.98, '#30373b', 1, 0.08); p.s([[0.3, 1.1], [0.3, 1.16], [0, 1.16], [0, 1.1]], C.band); essuie(p, 0.02, 1.5, 0.55, 2.4); },
};
const AVANTO: Part = {
  pal: { body: '#f1f2f1', band: '#21489c', door: '#f0b51b', roof: '#c7ccce', low: '#21489c', acc: '#f0b51b' }, sec: [[0.95, 0.3], [1, 0.7], [1, 2], [0.965, 2.8], [0.85, 3.3], [0.55, 3.5], [0, 3.54]], eq: 0.3,
  nose: [[0, 1.2, 0.3, 0.68], [0.08, 1.45, 0.28, 0.8], [0.35, 1.85, 0.27, 0.91], [0.85, 2.6, 0.27, 0.98], [1.4, 3.2, 0.28, 1], [2, 3.5, 0.3, 1], [2.4, 3.54, 0.3, 1]],
  side(p, c, C) { flanc(p, c, C, 0.3, { toit: 3.14, nez: 3.3, low: [1.12, C.band], bandeau: [1.42, 2.74, '#232c33'], bcab: 3.1, vit: [[1.5, 2.66]], pane: 1.5, gap: 0.1, rad: 0.06, porte: { w: 1.3, z: [0.46, 2.82], g: [1.0, 2.64], gr: 0.12, cadre: '#9b7410' } }); if (c.k === 'nac') { p.r(0.1, c.l - 0.1, 0.4, 0.95, shade(C.band, 0.8), 1, 0.12); bogie(p, c.l / 2, 1.8, 0.33); } if (c.k === 'cab') { p.p([[1.0, 1.45], [2.7, 1.45], [2.7, 2.78], [2.1, 2.78], [1.55, 2.4]], '#141c22', SOMBRE, 0.2); bogie(p, 3.1, 1.8, 0.33); } },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.body); p.s([[0.96, 1.62], [1.1, 2.05], [1.0, 2.8], [0.74, 3.22], [0, 3.32]], '#111a20', SOMBRE, 0.2); girouette(p, 3.0, 0.5, 0.2); p.r(-2, 2, 0, 0.98, C.band); p.d([[0.42, 1.12], [1.16, 1.2], [1.18, 1.44], [0.5, 1.36]], '#262d32', 1, 0.06); p.oo(0.92, 1.29, 0.1, '#fffbe6', FEU); rouge(p, 0.66, 1.25, 0.06); p.r(-0.45, 0.45, 0.44, 0.76, shade(C.band, 0.7), 1, 0.08); essuie(p, 0.02, 1.7, 0.6, 2.5); },
};
const DUALIS: Part = {
  pal: { body: '#e8eaeb', band: '#c02a3a', door: '#c9ced1', roof: '#b9bfc3', low: '#7f878c', acc: '#2a3238' }, sec: [[0.95, 0.3], [1, 0.7], [1, 2], [0.965, 2.8], [0.85, 3.3], [0.55, 3.5], [0, 3.54]], eq: 0.3,
  nose: [[0, 1.1, 0.3, 0.64], [0.08, 1.4, 0.28, 0.77], [0.4, 1.85, 0.27, 0.9], [1.0, 2.62, 0.27, 0.98], [1.7, 3.25, 0.28, 1], [2.4, 3.5, 0.3, 1], [2.9, 3.54, 0.3, 1]],
  side(p, c, C) { const cab = c.k === 'cab'; flanc(p, c, C, 0.3, { toit: 3.14, nez: 3.4, low: [0.86, C.low], bandeau: [1.32, 2.78, '#1f282e'], bcab: 3.2, vit: [[1.4, 2.7]], pane: 1.5, gap: 0.09, rad: 0.05, porte: { w: 1.3, z: [0.46, 2.82], g: [0.86, 2.66], gr: 0.1, cadre: '#59626a' }, bog: cab ? [3.0, -0.0] : [0, -0.0], wb: 1.9, roue: 0.33, jupe: 0.7 }); p.r(-0.3, c.l + 0.3, 1.2, 1.28, C.band); if (!cab) return; p.p([[-0.2, 1.05], [0.35, 1.05], [1.2, 1.5], [2.1, 2.6], [3.3, 3.2], [3.3, 3.8], [-0.2, 3.8]], C.acc); p.p([[1.35, 1.4], [3.0, 1.4], [3.0, 2.8], [2.3, 2.74], [1.75, 2.2]], '#10171c', SOMBRE, 0.2); },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.acc); p.s([[0.9, 1.5], [1.08, 1.95], [0.98, 2.78], [0.72, 3.2], [0, 3.3]], '#0f171c', SOMBRE, 0.2); girouette(p, 2.98, 0.5, 0.2); p.r(-2, 2, 0, 1.06, C.body); p.r(-2, 2, 0, 0.5, C.low); p.d([[0.46, 1.08], [1.1, 1.16], [1.16, 1.4], [0.6, 1.3]], '#dfe5e8', 1, 0.05); p.oo(0.84, 1.23, 0.09, '#fffbe6', FEU); rouge(p, 1.04, 1.28, 0.05); p.s([[0.42, 1.12], [0.52, 1.3], [0, 1.34], [0, 1.12]], C.band, 1, 0.03); essuie(p, 0.02, 1.58, 0.55, 2.45); },
};

// ───────── Grande vitesse ─────────
const DUPLEX: Part = {
  pal: { body: '#eef0f0', band: '#b81d46', door: '#b81d46', roof: '#9da4a8', low: '#8a9196', acc: '#2b3136' }, sec: S_DUP, eq: 0.22,
  nose: [[0, 1.12, 0.62, 0.26], [0.08, 1.42, 0.46, 0.44], [0.45, 1.76, 0.36, 0.66], [1.4, 2.12, 0.3, 0.86], [2.9, 2.58, 0.3, 0.965], [4.3, 3.42, 0.32, 1], [5.7, 4.0, 0.36, 1], [7.4, 4.28, 0.4, 1]],
  side(p, c, C) {
    if (c.k === 'pow') { flanc(p, c, C, 0.4, { toit: 3.75, low: [0.72, C.low], bog: [5.4, -3.2], wb: 3, roue: 0.46, jupe: 0.95 }); p.r(9, c.l - 0.7, 1.55, 3.2, C.acc); for (let x = 9.3; x < c.l - 2.2; x += 1.9) grille(p, x, x + 1.7, 1.75, 3.05, '#40474c'); p.r(8.6, c.l + 0.3, 3.2, 3.32, C.band); p.p([[-0.3, 1.55], [0.4, 1.6], [2.4, 2.2], [3.9, 3.3], [5.6, 3.95], [5.6, 4.4], [-0.3, 4.4]], C.acc); p.p([[0.5, 1.42], [1.4, 1.62], [2.9, 2.2], [4.4, 3.2], [6.6, 3.95], [5.6, 4.02], [4.0, 3.42], [2.5, 2.36], [1.2, 1.84]], C.band); p.p([[5.0, 2.3], [5.9, 2.3], [6.0, 3.0], [5.55, 3.05]], '#141c22', SOMBRE, 0.1); p.r(6.9, 7.6, 0.98, 2.95, shade(C.body, 0.93), 1, 0.05); return; }
    flanc(p, c, C, 0.4, { toit: 3.82, low: [0.72, C.low], vit: [], porte: { w: 1.1, z: [0.62, 2.5], n: 1, g: [1.35, 2.3], gr: 0.26, cadre: '#7e1431' }, bog: [0, -0.0], wb: 3, roue: 0.46, jupe: 0.95 }); const d = c.d[0] * c.l, a = d < c.l / 2 ? d + 1.0 : 0.6, b = d < c.l / 2 ? c.l - 0.6 : d - 1.0;
    p.r(-0.3, c.l + 0.3, 2.66, 3.62, C.acc); p.r(a, b, 1.06, 1.92, C.acc, 1, 0.08); vitres(p, 0.5, c.l - 0.5, 2.8, 3.46, 1.5, 0.42, 0.12); vitres(p, a + 0.2, b - 0.2, 1.16, 1.82, 1.5, 0.42, 0.12); p.r(-0.3, c.l + 0.3, 2.56, 2.66, C.band);
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.body); p.s([[0.95, 1.55], [1.3, 1.95], [1.42, 2.6], [1.3, 3.5], [0.95, 4.2], [0, 4.4], [0, 1.5]], C.band, 1, 0.15); p.s([[0.86, 1.6], [1.14, 2.0], [1.22, 2.6], [1.1, 3.5], [0.8, 4.05], [0, 4.4], [0, 1.52]], C.acc, 1, 0.12); p.s([[1.0, 2.55], [1.08, 2.75], [0.84, 3.46], [0, 3.56], [0, 2.5]], '#111a20', SOMBRE, 0.12); p.d([[0.52, 1.84], [1.02, 1.98], [1.04, 2.2], [0.56, 2.1]], '#e6ecee', 1, 0.04); p.oo(0.78, 2.03, 0.1, '#fff6d8', FEU, 0.07); for (let i = 0; i < 5; i++) p.r(-0.42, 0.42, 1.86 + i * 0.07, 1.89 + i * 0.07, '#5a6268'); p.l([[0, 0.3], [0, 1.5]], '#9aa1a5', 0.02); p.r(-0.16, 0.16, 3.68, 3.8, '#fff6d8', FEU, 0.03); essuie(p, 0.05, 2.62, 0.5, 3.2); p.r(-2, 2, 0, 0.62, C.low); },
};
const TGVM: Part = {
  pal: { body: '#f3f4f4', band: '#a81e45', door: '#dfe2e4', roof: '#d2d6d8', low: '#a3aaae', acc: '#161d22' }, sec: S_DUP, eq: 0.2,
  nose: [[0, 1.3, 0.62, 0.34], [0.1, 1.66, 0.46, 0.52], [0.5, 2.02, 0.35, 0.72], [1.4, 2.45, 0.3, 0.89], [2.7, 3.0, 0.3, 0.975], [4.1, 3.78, 0.32, 1], [5.6, 4.2, 0.36, 1], [7.6, 4.3, 0.4, 1]],
  side(p, c, C) {
    if (c.k === 'pow') { flanc(p, c, C, 0.4, { toit: 4.0, bog: [5.2, -3], wb: 3, roue: 0.46, jupe: 0.9 }); p.p([[-0.3, 0.3], [c.l + 0.3, 0.3], [c.l + 0.3, 0.62], [4.5, 0.66], [2.5, 0.95], [0.9, 1.3], [0.2, 1.1]], C.low); p.r(9.2, c.l - 1.4, 1.2, 3.3, shade(C.body, 0.95)); for (let x = 9.4; x < c.l - 3; x += 1.9) grille(p, x, x + 1.7, 3.3, 3.7, '#aeb5b9'); p.p([[4.0, 2.5], [5.3, 2.42], [5.6, 2.9], [5.2, 3.26], [4.75, 3.3]], '#141c22', SOMBRE, 0.2); p.p([[0.8, 1.9], [1.9, 2.0], [2.6, 2.36], [1.4, 2.26]], C.acc, 1, 0.08); p.p([[-0.3, 2.85], [2.5, 2.85], [4.0, 3.55], [4.9, 4.4], [-0.3, 4.4]], C.acc); p.r(6.6, 7.4, 0.95, 3.0, shade(C.body, 0.95), 1, 0.05); p.r(7.6, c.l + 0.3, 3.86, 3.94, C.band); return; }
    flanc(p, c, C, 0.4, { toit: 4.0, low: [0.62, C.low], porte: { w: 1.1, z: [0.62, 2.5], n: 1, g: [1.35, 2.3], gr: 0.26, cadre: C.band }, bog: [0, -0.0], wb: 3, roue: 0.46, jupe: 0.9 }); const d = c.d[0] * c.l; p.r(0.4, c.l - 0.4, 2.7, 3.56, C.acc, 1, 0.1); vitres(p, 0.6, c.l - 0.6, 2.8, 3.46, 1.5, 0.22, 0.12); p.r(d + 0.9, c.l - 0.4, 1.04, 1.96, C.acc, 1, 0.1); vitres(p, d + 1.1, c.l - 0.6, 1.14, 1.86, 1.5, 0.22, 0.12); p.r(-0.3, c.l + 0.3, 3.86, 3.94, C.band);
  },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.body); p.s([[1.06, 2.86], [1.22, 3.1], [1.02, 3.95], [0.7, 4.4], [0, 4.5], [0, 2.7]], C.acc, 1, 0.14); p.s([[0.98, 2.9], [1.1, 3.1], [0.86, 3.78], [0, 3.92], [0, 2.78]], '#0f171c', SOMBRE, 0.14); p.d([[0.56, 2.02], [1.12, 2.16], [1.22, 2.46], [0.7, 2.36]], C.acc, 1, 0.06); p.oo(0.88, 2.24, 0.1, '#fffbe6', FEU, 0.07); p.l([[0, 0.3], [0, 1.9]], '#b8bec2', 0.02); p.l([[-0.9, 1.4], [0.9, 1.4]], '#c5cacd', 0.02); p.r(-2, 2, 0, 0.72, C.low); essuie(p, 0.05, 2.86, 0.5, 3.5); p.r(-0.16, 0.16, 4.04, 4.14, '#fff6d8', FEU, 0.03); },
};

// ───────── Trains tractés ─────────
const LOCO_SEC: Pt[] = [[0.98, 0.95], [1, 1.2], [1, 2.95], [0.9, 3.5], [0.66, 3.82], [0, 3.86]];
/** Grilles d'aération de locomotive. */
const grille = (p: Pen, a: number, b: number, z0: number, z1: number, col: string) => { p.r(a, b, z0, z1, col); for (let x = a + 0.05; x < b - 0.02; x += 0.13) p.r(x, x + 0.05, z0 + 0.04, z1 - 0.04, shade(col, 0.6)); };
/** Traverse et tampons aux deux bouts d'un véhicule classique. */
const tamponner = (G: Geo, l: number, bouts = [-1, 1], col = '#33383b') => { for (const s of bouts) { const x = (s * l) / 2, a = (u: number, v: number): [number, number] => [Math.min(u, v), Math.max(u, v)]; G.box(...a(x - s * 0.5, x - s * 0.02), -1.32, 1.32, 0.8, 1.2, col); for (const v of [-0.87, 0.87]) { G.tank(...a(x - s * 0.1, x + s * 0.34), v, 1.03, 0.13, '#4a5055', 10, 0.02); G.tank(...a(x + s * 0.32, x + s * 0.4), v, 1.03, 0.25, '#3a4044', 12, 0.02); } G.bar([x, 0, 0.98], [x + s * 0.4, 0, 0.92], 0.12, '#24282b'); } };
const SYBIC: Part = {
  build: (G, c) => tamponner(G, c.l - 0.3),
  pal: { body: '#aba79e', band: '#e2762c', door: '#97938a', roof: '#4b4e50', low: '#5b5d5e', acc: '#4b4e50' }, hard: true, w: 2.88, nogang: true, eq: 0.34, sec: LOCO_SEC,
  nose: [[0, 2.12, 1.0, 0.78], [0.1, 2.26, 0.96, 0.82], [0.62, 3.02, 0.95, 0.97], [1.15, 3.7, 0.95, 1], [1.7, 3.86, 0.95, 1]],
  side(p, c, C) { flanc(p, c, C, 0.95, { toit: 3.5, bog: [4.1, -4.1], wb: 2.8, roue: 0.62 }); coffres(p, 6.4, c.l - 6.4, 0.9); p.r(2.5, c.l - 2.5, 1.95, 3.32, '#57595a'); for (let x = 3.9; x < c.l - 4.6; x += 1.72) grille(p, x, x + 1.55, 2.1, 3.2, '#64676a'); p.r(-0.3, c.l + 0.3, 0.95, 1.1, C.low); for (const X of [0, c.l]) { const m = X ? -1 : 1, f = (q: Pt[]): Pt[] => q.map(([x, z]) => [X + m * x, z]); p.p(f([[-0.3, 0.9], [0.55, 0.9], [1.55, 2.0], [1.2, 3.5], [1.2, 4], [-0.3, 4]]), C.band); p.p(f([[1.5, 2.1], [2.35, 2.1], [2.35, 2.95], [1.32, 2.95]]), '#141b20', SOMBRE, 0.05); } porte(p, c.l * 0.33, 0.75, 1.15, 3.1, C.door, { n: 1, g: null }); porte(p, c.l * 0.67, 0.75, 1.15, 3.1, C.door, { n: 1, g: null }); },
  front(p, C) { p.r(-2, 2, 0, 5.2, C.band); p.r(-2, 2, 3.5, 5.2, C.roof); p.s([[1.1, 2.26], [1.14, 2.4], [0.98, 3.3], [0, 3.36], [0, 2.26]], '#2b2f31'); p.d([[0.06, 2.36], [1.02, 2.36], [0.88, 3.22], [0.06, 3.26]], '#101820', SOMBRE, 0.06); p.r(-0.98, 0.98, 1.5, 1.84, '#33383b', 1, 0.05); for (const v of [0.62, 0.84]) p.oo(v, 1.67, 0.09, '#fffbe6', FEU); rouge(p, 0.42, 1.67, 0.07); tampons(p, 1.08); p.r(-1.3, 1.3, 0.35, 0.62, '#34393c'); },
};
const CORAIL: Part = {
  build: (G, c) => tamponner(G, c.l),
  pal: { body: '#d2d3cf', band: '#565b5f', door: '#dd6a2a', roof: '#b9bbb8', low: '#8a8c8a', acc: '#f2f2ee' }, sec: [[0.95, 0.88], [1, 1.2], [1, 2.6], [0.95, 3.2], [0.78, 3.72], [0.45, 4.0], [0, 4.05]], w: 2.83, gang: 0.42,
  side(p, c, C) { flanc(p, c, C, 0.88, { toit: 3.4, bog: [3.7, -3.7], wb: 2.56, roue: 0.46, bandeau: [1.95, 2.98, C.band], vit: [[2.06, 2.86]], pane: 1.42, gap: 0.5, rad: 0.14, cadre: '#3a3f42', porte: { w: 0.85, z: [1.0, 3.06], n: 1, g: [2.1, 2.86], gr: 0.2 } }); p.r(-0.3, c.l + 0.3, 2.98, 3.03, C.acc); p.r(-0.3, c.l + 0.3, 1.9, 1.95, C.acc); coffres(p, 6.6, c.l - 6.6, 0.8); },
};

const MODELES: Record<string, Part | Partial<Record<CarSpec['k'], Part>>> = {
  tram32: BORDEAUX, tram43e: EUROTRAM, tram45: STRASBOURG, diesel: X73500, agc: AGC, regio: REGIOLIS, flirt: FLIRT, z50000: FRANCILIEN, duplex: REGIO2N, ic: { loco: SYBIC, car: CORAIL },
  metro90: MP14, metro52: VAL208, cityval: CITYVAL, avanto: AVANTO, tramtrain: DUALIS, tgv: DUPLEX, tgvm: TGVM,
};
/** Matériel d'une caisse : la locomotive et les voitures d'un train tracté sont deux modèles différents. */
export function part(id: string, c: CarSpec): Part { const m = MODELES[id] ?? REGIOLIS; return 'pal' in m ? (m as Part) : (m[c.k] ?? (Object.values(m)[0] as Part)); }
