// Outils pour peindre les trains : sections, vitres, portes, bogies, feux.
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
export type Pt = [number, number];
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
export const coffres = (p: Pen, a: number, b: number, z1: number, col = '#4b5257') => { for (let x = a; x < b - 0.5; x += 1.75) p.r(x, Math.min(b, x + 1.55), 0.34, z1, shade(col, (Math.round(x * 3) % 3) * 0.12 + 0.82), 1, 0.05); };
/** Attelage automatique dans sa niche. */
export const attel = (p: Pen, z = 1, w = 0.55, h = 0.3) => { p.r(-w, w, z - h, z + h, '#14181b', 1, 0.09); p.r(-0.2, 0.2, z - 0.17, z + 0.17, '#5b6268', 1, 0.05); p.o(0, z, 0.1, 0.1, '#8c9499'); };
export const tampons = (p: Pen, z = 1.02) => { p.r(-1.45, 1.45, z - 0.16, z + 0.16, '#3a3f43'); p.oo(0.87, z, 0.27, '#22272a'); p.oo(0.87, z, 0.2, '#565d62'); p.r(-0.12, 0.12, z - 0.24, z + 0.14, '#1c2023'); p.l([[0.35, z - 0.05], [0.42, z - 0.5]], '#191d20', 0.05); p.l([[-0.35, z - 0.05], [-0.42, z - 0.5]], '#191d20', 0.05); };
/** Phare rond avec réflecteur, et feu rouge. */
export const phare = (p: Pen, v: number, z: number, r: number, cadre = '#20262a') => { p.oo(v, z, r * 1.25, cadre); p.oo(v, z, r, '#dfe6ea'); p.oo(v, z, r * 0.72, '#fffdf2', FEU); };
export const rouge = (p: Pen, v: number, z: number, r = 0.08) => p.oo(v, z, r, '#c8281e');
/** Girouette à diodes. */
export const girouette = (p: Pen, z: number, w: number, h = 0.2) => { p.r(-w, w, z - h / 2, z + h / 2, '#11161a', 1, 0.04); for (let i = 0; i < 9; i++) p.r(-w * 0.82 + (i * w * 1.64) / 9, -w * 0.82 + ((i + 0.62) * w * 1.64) / 9, z - h * 0.25, z + h * 0.25, '#ff9d2e', FEU); };
export const essuie = (p: Pen, v0: number, z0: number, v1: number, z1: number) => p.l([[v0, z0], [v1, z1]], '#0c1013', 0.035);

// Sections courantes
export const S_TRAM: Pt[] = [[0.96, 0.26], [1, 0.6], [1, 1.9], [0.955, 2.65], [0.84, 3.05], [0.55, 3.24], [0, 3.28]];
export const S_TER: Pt[] = [[0.93, 0.42], [1, 0.95], [1, 1.95], [0.965, 2.8], [0.86, 3.42], [0.62, 3.78], [0.3, 3.9], [0, 3.92]];
export const S_DUP: Pt[] = [[0.93, 0.4], [0.995, 0.85], [1, 2.1], [0.97, 3], [0.86, 3.72], [0.64, 4.1], [0.32, 4.26], [0, 4.3]];

export const S_METRO: Pt[] = [[0.96, 0.62], [1, 0.95], [1, 2.2], [0.97, 2.95], [0.88, 3.28], [0.62, 3.44], [0, 3.48]];
/** Essieu à pneus et roue de guidage des métros sur pneumatiques. */
export const pneu = (p: Pen, x: number) => { p.o(x, 0.48, 0.48, 0.48, '#17191b'); p.o(x, 0.48, 0.3, 0.3, '#7d858a'); p.o(x, 0.48, 0.12, 0.12, '#3b4145'); };

// Trains tractés
export const LOCO_SEC: Pt[] = [[0.98, 0.95], [1, 1.2], [1, 2.95], [0.9, 3.5], [0.66, 3.82], [0, 3.86]];
/** Grilles d'aération de locomotive. */
export const grille = (p: Pen, a: number, b: number, z0: number, z1: number, col: string) => { p.r(a, b, z0, z1, col); for (let x = a + 0.05; x < b - 0.02; x += 0.13) p.r(x, x + 0.05, z0 + 0.04, z1 - 0.04, shade(col, 0.6)); };
/** Traverse et tampons aux deux bouts d'un véhicule classique. */
export const tamponner = (G: Geo, l: number, bouts = [-1, 1], col = '#33383b') => { for (const s of bouts) { const x = (s * l) / 2, a = (u: number, v: number): [number, number] => [Math.min(u, v), Math.max(u, v)]; G.box(...a(x - s * 0.5, x - s * 0.02), -1.32, 1.32, 0.8, 1.2, col); for (const v of [-0.87, 0.87]) { G.tank(...a(x - s * 0.1, x + s * 0.34), v, 1.03, 0.13, '#4a5055', 10, 0.02); G.tank(...a(x + s * 0.32, x + s * 0.4), v, 1.03, 0.25, '#3a4044', 12, 0.02); } G.bar([x, 0, 0.98], [x + s * 0.4, 0, 0.92], 0.12, '#24282b'); } };
