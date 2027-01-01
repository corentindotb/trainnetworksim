import { nombre, tr } from './langue';
import type { Mode } from './region';

export type TrackKind = 'tram' | 'metro' | 'rail' | 'fast' | 'hsl';
export interface KindSpec {
  label: string; mode: Mode; v: number; rmin: number; rcap: number; k: number; // v(km/h) = k·√R(m)
  cost1: number; cost2: number; elec: number; bridge: number; tunnel: number; urban: number; // M€/km
  block: number; maint: number; // canton (m), entretien k€/km/an par voie
}
export const KINDS: Record<TrackKind, KindSpec> = {
  tram: { label: tr`Tramway`, mode: 'tram', v: 60, rmin: 12, rcap: 300, k: 3.4, cost1: 7, cost2: 12, elec: 1, bridge: 18, tunnel: 60, urban: 0.0004, block: 160, maint: 70 },
  metro: { label: tr`Métro`, mode: 'metro', v: 80, rmin: 40, rcap: 600, k: 4.2, cost1: 16, cost2: 26, elec: 1.5, bridge: 28, tunnel: 65, urban: 0.0022, block: 350, maint: 130 },
  rail: { label: tr`Ligne classique`, mode: 'rail', v: 160, rmin: 60, rcap: 2500, k: 4.9, cost1: 5, cost2: 8, elec: 1.2, bridge: 25, tunnel: 45, urban: 0.0022, block: 1500, maint: 55 },
  fast: { label: tr`Ligne rapide`, mode: 'rail', v: 220, rmin: 60, rcap: 4000, k: 4.9, cost1: 8, cost2: 13, elec: 1.3, bridge: 30, tunnel: 52, urban: 0.0025, block: 1500, maint: 75 },
  hsl: { label: tr`Ligne à grande vitesse`, mode: 'rail', v: 320, rmin: 80, rcap: 7000, k: 4.6, cost1: 13, cost2: 20, elec: 1.6, bridge: 38, tunnel: 62, urban: 0.003, block: 1500, maint: 95 },
};

/** Une caisse du modèle : l longueur (m), k forme, d portes (position 0 à 1), lv niveaux, r équipements de toit. */
export interface CarSpec { l: number; k: 'cab' | 'mid' | 'nac' | 'loco' | 'pow' | 'car' | 'wag'; n?: number; d: number[]; lv?: 2; r?: ('clim' | 'pan' | 'box' | 'long')[] }
/** Livrée choisie par le joueur : caisse, portes, bandeau et toit. */
export interface Livery { body: string; door: string; band: string; roof: string }
/** Gabarit : caisses de l'avant vers l'arrière, intervalle et hauteur. Formes et couleurs sont dans l'interface (`modeles.ts`). */
export interface Look { cars: CarSpec[]; gap: number; h: number }
export interface TrainType {
  id: string; name: string; maker: string; desc: string; modes: Mode[]; elec: boolean; bi?: boolean; old?: boolean; // bi : bimode, roule partout ; old : matériel ancien
  v: number; a: number; b: number; p: number;  // km/h, démarrage m/s², freinage de service m/s², puissance W/kg
  len: number; cars: number; w: number; seats: number; cap: number; doors: number; // doors : voyageurs/s
  price: number; km: number; fixed: number;    // M€, €/km, k€/jour de jeu
  dwell: number; turn: number; rev: number;    // s, s, km entre deux révisions
  look: Look; nuit?: true; fret?: Good; // marchandise transportée ; cap et doors sont alors en tonnes et tonnes/s
}
export type Good = 'cont' | 'citerne' | 'vrac' | 'auto' | 'acier';
/** px : valeur d'une tonne par rapport aux conteneurs ; mass : poids expédié à surface égale. */
export const GOODS: Record<Good, { label: string; px: number; mass: number; col: string }> = {
  cont: { label: tr`Conteneurs`, px: 1.1, mass: 1, col: '#c9562b' }, citerne: { label: tr`Hydrocarbures et chimie`, px: 1, mass: 1.1, col: '#4b5563' }, vrac: { label: tr`Céréales et granulats`, px: 0.75, mass: 1.3, col: '#a8843a' }, auto: { label: tr`Voitures neuves`, px: 6, mass: 0.17, col: '#2f6fb0' }, acier: { label: tr`Acier`, px: 0.95, mass: 1, col: '#7c5a8a' },
};
const R = (n: number, f: (i: number) => CarSpec): CarSpec[] => Array.from({ length: n }, (_, i) => f(i));
// Rames articulées de tramway : caisses suspendues et petits modules porteurs en alternance.
const tram = (cab: number, nac: number, mid: number, n: number): CarSpec[] => R(n, (i) => (i === 0 || i === n - 1 ? { l: cab, k: 'cab', d: [0.4, 0.78], r: ['clim'] } : i % 2 ? { l: nac, k: 'nac', d: [], r: i === (n >> 1 | 1) ? ['pan'] : ['box'] } : { l: mid, k: 'mid', d: [0.27, 0.73], r: ['clim'] }));
export const TRAINS: TrainType[] = [
  { id: 'tram32', name: 'Citadis 302', maker: tr`Alstom, depuis 2000, Lyon, Bordeaux, Nice`, desc: tr`Plancher bas, 5 modules : le tramway français le plus répandu`, modes: ['tram'], elec: true, v: 70, a: 1.15, b: 1.1, p: 11, len: 33, cars: 5, w: 2.4, seats: 56, cap: 200, doors: 9, price: 2.8, km: 4.5, fixed: 14, dwell: 20, turn: 180, rev: 1500,
    look: { cars: tram(9.4, 3.2, 7.2, 5), gap: 0.35, h: 3.3 } },
  { id: 'tram43e', name: 'Eurotram', maker: tr`ABB puis Bombardier, 1994, Strasbourg`, desc: tr`Le tramway panoramique de Strasbourg, à très grandes vitres`, modes: ['tram'], elec: true, v: 70, a: 1.0, b: 1.1, p: 10, len: 43, cars: 9, w: 2.4, seats: 92, cap: 270, doors: 12, price: 3.4, km: 5.8, fixed: 18, dwell: 22, turn: 200, rev: 1300,
    look: { cars: R(9, (i): CarSpec => (i === 0 || i === 8 ? { l: 2.6, k: 'cab', d: [] } : i % 2 ? { l: 7.6, k: 'mid', d: [0.24, 0.76], r: i === 3 ? ['clim', 'pan'] : ['clim'] } : { l: 1.7, k: 'nac', d: [] })), gap: 0.12, h: 3.1 } },
  { id: 'tram45', name: 'Citadis 403', maker: tr`Alstom, depuis 2005, Strasbourg`, desc: tr`7 modules et 45 m, pour les axes chargés`, modes: ['tram'], elec: true, v: 70, a: 1.1, b: 1.1, p: 11, len: 45, cars: 7, w: 2.4, seats: 72, cap: 288, doors: 13, price: 3.8, km: 5.6, fixed: 17, dwell: 22, turn: 200, rev: 1500,
    look: { cars: tram(9.6, 3.4, 7.2, 7), gap: 0.35, h: 3.3 } },
  { id: 'avanto', name: 'Avanto U 25500', maker: 'Siemens, 2010, Mulhouse vallée de la Thur', desc: tr`Tram-train de Mulhouse à Thann : tramway en ville, train ensuite`, modes: ['tram', 'rail'], elec: true, v: 100, a: 1.0, b: 1.0, p: 13, len: 36.7, cars: 5, w: 2.65, seats: 80, cap: 230, doors: 8, price: 4.4, km: 6, fixed: 18, dwell: 25, turn: 240, rev: 2000,
    look: { cars: tram(9.7, 3.6, 9, 5), gap: 0.35, h: 3.5 } },
  { id: 'tramtrain', name: 'Citadis Dualis', maker: 'Alstom, 2011, Nantes, Ouest lyonnais', desc: tr`Tram-train de 42 m, circule en ville comme sur voie ferrée`, modes: ['tram', 'rail'], elec: true, v: 100, a: 1.0, b: 1.0, p: 12, len: 42, cars: 4, w: 2.65, seats: 95, cap: 220, doors: 9, price: 4.6, km: 6.2, fixed: 18, dwell: 25, turn: 240, rev: 2000,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 8.9, k: 'mid', d: [0.3, 0.7], r: i === 1 ? ['pan', 'clim'] : ['clim'] } : { l: 11.6, k: 'cab', d: [0.42, 0.8], r: ['clim'] })), gap: 0.35, h: 3.5 } },
  { id: 'tfs', name: tr`Tramway français standard`, maker: 'Alsthom, 1984, Nantes, Grenoble, Rouen', desc: tr`Le tramway du renouveau des années 1980, solide et peu coûteux`, modes: ['tram'], elec: true, old: true, v: 70, a: 1.0, b: 1.1, p: 10, len: 29.4, cars: 3, w: 2.3, seats: 54, cap: 174, doors: 7, price: 1.6, km: 4.8, fixed: 16, dwell: 24, turn: 180, rev: 1000,
    look: { cars: [{ l: 12.4, k: 'cab', d: [0.44, 0.78], r: ['box'] }, { l: 3.8, k: 'nac', d: [], r: ['pan'] }, { l: 12.4, k: 'cab', d: [0.44, 0.78], r: ['box'] }], gap: 0.4, h: 3.3 } },
  { id: 'urbos', name: 'Urbos 3', maker: 'CAF, 2014, Besançon, Nantes', desc: tr`Tramway court de 23 m : l’achat malin des villes moyennes`, modes: ['tram'], elec: true, v: 70, a: 1.15, b: 1.1, p: 11, len: 23.2, cars: 3, w: 2.4, seats: 44, cap: 132, doors: 7, price: 1.9, km: 3.7, fixed: 11, dwell: 20, turn: 170, rev: 1500,
    look: { cars: [{ l: 9.2, k: 'cab', d: [0.44, 0.8], r: ['clim'] }, { l: 4.0, k: 'nac', d: [], r: ['pan'] }, { l: 9.2, k: 'cab', d: [0.44, 0.8], r: ['clim'] }], gap: 0.4, h: 3.3 } },
  { id: 'cityval', name: 'CityVal', maker: tr`Siemens, 2022, Rennes ligne b`, desc: tr`Métro automatique court, à très haute fréquence`, modes: ['metro'], elec: true, v: 80, a: 1.3, b: 1.25, p: 17, len: 22.4, cars: 2, w: 2.65, seats: 50, cap: 190, doors: 14, price: 3.6, km: 3.2, fixed: 9, dwell: 18, turn: 80, rev: 1500,
    look: { cars: R(2, () => ({ l: 11, k: 'cab', d: [0.22, 0.5, 0.78], r: ['clim'] })), gap: 0.4, h: 3.5 } },
  { id: 'metro52', name: tr`VAL 208 double`, maker: tr`Siemens, 2000, Toulouse, Lille, Rennes ligne a`, desc: tr`Deux éléments de 26 m accouplés, petit gabarit sur pneus`, modes: ['metro'], elec: true, v: 80, a: 1.25, b: 1.2, p: 16, len: 52, cars: 4, w: 2.08, seats: 90, cap: 340, doors: 22, price: 5.5, km: 5, fixed: 14, dwell: 20, turn: 90, rev: 1500,
    look: { cars: R(4, () => ({ l: 12.8, k: 'cab', d: [0.2, 0.5, 0.8] })), gap: 0.5, h: 3.3 } },
  { id: 'metro90', name: 'MP 14', maker: tr`Alstom, 2020, Paris, 6 voitures`, desc: tr`Métro sur pneus de 90 m, pour les très gros débits`, modes: ['metro'], elec: true, v: 80, a: 1.2, b: 1.2, p: 15, len: 90, cars: 6, w: 2.45, seats: 160, cap: 700, doors: 34, price: 9, km: 8, fixed: 24, dwell: 25, turn: 150, rev: 1800,
    look: { cars: R(6, (i) => ({ l: 14.6, k: i % 5 ? 'mid' : 'cab', d: [0.2, 0.5, 0.8], r: ['clim'] })), gap: 0.45, h: 3.5 } },
  { id: 'mpl85', name: 'MPL 85', maker: tr`Alsthom, 1991, Lyon ligne D`, desc: tr`Le premier métro automatique à grand gabarit, sur pneus`, modes: ['metro'], elec: true, old: true, v: 75, a: 1.2, b: 1.2, p: 15, len: 36.1, cars: 2, w: 2.89, seats: 88, cap: 264, doors: 14, price: 3.4, km: 4.2, fixed: 15, dwell: 22, turn: 100, rev: 1200,
    look: { cars: R(2, () => ({ l: 17.8, k: 'cab', d: [0.2, 0.5, 0.8], r: ['box'] })), gap: 0.5, h: 3.5 } },
  { id: 'mf01', name: 'MF 01', maker: tr`Alstom, 2007, Paris lignes 2, 5 et 9`, desc: tr`Métro à roues fer de 75 m, sobre en énergie`, modes: ['metro'], elec: true, v: 70, a: 1.0, b: 1.1, p: 14, len: 75, cars: 5, w: 2.4, seats: 128, cap: 557, doors: 28, price: 6.6, km: 6.4, fixed: 19, dwell: 24, turn: 140, rev: 1900,
    look: { cars: R(5, (i) => ({ l: 14.6, k: i % 4 ? 'mid' : 'cab', d: [0.2, 0.5, 0.8], r: ['clim'] })), gap: 0.5, h: 3.45 } },
  { id: 'mp89', name: 'MP 89', maker: tr`GEC Alsthom, 1997, Paris lignes 1, 4 et 14`, desc: tr`Métro sur pneus de 90 m, le premier à intercirculation parisien`, modes: ['metro'], elec: true, old: true, v: 80, a: 1.15, b: 1.2, p: 15, len: 90, cars: 6, w: 2.45, seats: 144, cap: 696, doors: 33, price: 7.2, km: 8.8, fixed: 28, dwell: 26, turn: 160, rev: 1300,
    look: { cars: R(6, (i) => ({ l: 14.6, k: i % 5 ? 'mid' : 'cab', d: [0.2, 0.5, 0.8], r: ['box'] })), gap: 0.48, h: 3.45 } },
  { id: 'picasso', name: 'X 3800 Picasso', maker: 'Anf, Renault, De Dietrich, 1950', desc: tr`L’autorail à kiosque des petites lignes d’autrefois`, modes: ['rail'], elec: false, old: true, v: 120, a: 0.4, b: 0.7, p: 7, len: 21.9, cars: 1, w: 2.95, seats: 62, cap: 90, doors: 2, price: 0.7, km: 5.8, fixed: 17, dwell: 50, turn: 420, rev: 1500,
    look: { cars: [{ l: 21.8, k: 'cab', d: [0.36, 0.64] }], gap: 0, h: 3.6 } },
  { id: 'diesel', name: 'X 73500', maker: tr`Alstom DDF, 1999, TER de toute la France`, desc: tr`Autorail diesel d’une seule caisse, pour les petites lignes`, modes: ['rail'], elec: false, v: 140, a: 0.6, b: 0.8, p: 10, len: 29, cars: 1, w: 2.9, seats: 61, cap: 110, doors: 3, price: 2.4, km: 6.5, fixed: 14, dwell: 40, turn: 360, rev: 3000,
    look: { cars: [{ l: 28.9, k: 'cab', d: [0.32, 0.68], r: ['clim', 'box'] }], gap: 0, h: 3.9 } },
  { id: 'agc', name: 'AGC B 81500', maker: 'Bombardier, 2004, Nouvelle-Aquitaine, Rhône-Alpes', desc: tr`Bimode : électrique sous caténaire, diesel ailleurs`, modes: ['rail'], elec: false, bi: true, v: 160, a: 0.6, b: 0.85, p: 10, len: 57, cars: 3, w: 2.95, seats: 160, cap: 280, doors: 6, price: 5.2, km: 8.6, fixed: 21, dwell: 45, turn: 420, rev: 3000,
    look: { cars: [{ l: 21, k: 'cab', d: [0.62], r: ['clim', 'box'] }, { l: 15.4, k: 'mid', d: [0.5], r: ['pan', 'box'] }, { l: 21, k: 'cab', d: [0.62], r: ['clim', 'box'] }], gap: 0.3, h: 3.95 } },
  { id: 'regio', name: 'Régiolis', maker: 'Alstom Coradia, 2014, Grand Est, Hauts-de-France', desc: tr`4 caisses et 72 m, le TER électrique polyvalent`, modes: ['rail'], elec: true, v: 160, a: 0.9, b: 0.9, p: 14, len: 72, cars: 4, w: 2.85, seats: 220, cap: 390, doors: 9, price: 6.5, km: 9.5, fixed: 24, dwell: 50, turn: 420, rev: 3500,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 15.4, k: 'mid', d: [0.24, 0.76], r: i === 1 ? ['pan', 'clim'] : ['box', 'clim'] } : { l: 20.2, k: 'cab', d: [0.5, 0.82], r: ['clim'] })), gap: 0.3, h: 4 } },
  { id: 'flirt', name: 'FLIRT RABe 522', maker: tr`Stadler, 2018, Léman Express, CFF`, desc: tr`Automotrice suisse nerveuse, taillée pour les arrêts rapprochés`, modes: ['rail'], elec: true, v: 160, a: 1.15, b: 1.0, p: 17, len: 74, cars: 4, w: 2.88, seats: 160, cap: 390, doors: 13, price: 7.6, km: 9.8, fixed: 25, dwell: 42, turn: 360, rev: 3800,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 16.4, k: 'mid', d: [0.26, 0.74], r: i === 1 ? ['pan', 'clim'] : ['clim', 'box'] } : { l: 20.2, k: 'cab', d: [0.46, 0.8], r: ['clim'] })), gap: 0.3, h: 4.1 } },
  { id: 'zter', name: 'Z-TER Z 21500', maker: 'Alstom, 2002, Bretagne, Pays de la Loire, Centre', desc: tr`Automotrice régionale rapide : 200 km/h entre les grandes villes`, modes: ['rail'], elec: true, v: 200, a: 0.65, b: 0.85, p: 13, len: 79.2, cars: 3, w: 2.9, seats: 213, cap: 330, doors: 6, price: 6.2, km: 9.4, fixed: 25, dwell: 60, turn: 480, rev: 3000,
    look: { cars: R(3, (i): CarSpec => ({ l: 26.1, k: i === 1 ? 'mid' : 'cab', d: i === 1 ? [0.3, 0.7] : [0.42, 0.78], r: i === 1 ? ['pan', 'clim'] : ['clim'] })), gap: 0.4, h: 3.95 } },
  { id: 'z50000', name: 'Francilien Z 50000', maker: 'Bombardier, 2009, Île-de-France', desc: tr`Large caisse et portes géantes, pour la banlieue dense`, modes: ['rail'], elec: true, v: 140, a: 1.05, b: 0.95, p: 14, len: 112.5, cars: 8, w: 3.06, seats: 390, cap: 920, doors: 26, price: 10.5, km: 12.5, fixed: 31, dwell: 45, turn: 420, rev: 3200,
    look: { cars: R(8, (i): CarSpec => (i % 7 ? { l: 13.3, k: 'mid', d: [0.5], r: i === 2 || i === 5 ? ['pan', 'clim'] : ['clim'] } : { l: 15.3, k: 'cab', d: [0.6], r: ['clim'] })), gap: 0.3, h: 4.1 } },
  { id: 'z20500', name: 'Z 20500', maker: tr`Alsthom, ANF, 1988, RER C et D`, desc: tr`Banlieue à deux niveaux, robuste et bon marché d’occasion`, modes: ['rail'], elec: true, old: true, v: 140, a: 0.85, b: 0.9, p: 12, len: 129.4, cars: 5, w: 2.84, seats: 510, cap: 1200, doors: 24, price: 6.5, km: 15, fixed: 42, dwell: 55, turn: 480, rev: 2200,
    look: { cars: R(5, (i): CarSpec => ({ l: 25.5, k: i % 4 ? 'mid' : 'cab', d: i % 4 ? [0.16, 0.84] : [0.3, 0.86], lv: 2, r: i === 0 || i === 4 ? ['pan'] : [] })), gap: 0.5, h: 4.3 } },
  { id: 'mi09', name: 'MI 09', maker: 'Alstom, 2011, RER A', desc: tr`Deux niveaux et trois larges portes par face, pour un flot continu`, modes: ['rail'], elec: true, v: 120, a: 1.05, b: 1.0, p: 15, len: 112, cars: 5, w: 2.9, seats: 474, cap: 1305, doors: 38, price: 13.5, km: 15, fixed: 37, dwell: 42, turn: 420, rev: 3000,
    look: { cars: R(5, (i): CarSpec => ({ l: i % 4 ? 21.7 : 22.5, k: i % 4 ? 'mid' : 'cab', d: i % 4 ? [0.17, 0.5, 0.83] : [0.27, 0.56, 0.86], lv: 2, r: i === 1 || i === 3 ? ['pan', 'clim'] : ['clim'] })), gap: 0.45, h: 4.32 } },
  { id: 'rerng', name: 'RER NG Z 58000', maker: tr`Alstom et Bombardier, 2023, RER D et E`, desc: tr`Le RER du Grand Paris : grandes portes et voitures à deux niveaux`, modes: ['rail'], elec: true, v: 140, a: 1.1, b: 1.0, p: 16, len: 112, cars: 6, w: 3.0, seats: 440, cap: 1390, doors: 36, price: 14.5, km: 13.5, fixed: 34, dwell: 42, turn: 400, rev: 3800,
    look: { cars: R(6, (i): CarSpec => (i % 5 ? { l: 18.2, k: 'mid', d: [0.5], lv: 2, r: i === 2 ? ['pan'] : [] } : { l: 18.6, k: 'cab', d: [0.4, 0.78], r: ['clim'] })), gap: 0.4, h: 4.3 } },
  { id: 'ter2n', name: 'TER 2N NG', maker: 'Alstom, 2004, PACA, Centre, Hauts-de-France, Alsace', desc: tr`Automotrice à deux niveaux de 107 m, au nez profilé`, modes: ['rail'], elec: true, v: 160, a: 0.9, b: 0.9, p: 14, len: 107.5, cars: 4, w: 2.81, seats: 430, cap: 720, doors: 14, price: 9.2, km: 12.6, fixed: 33, dwell: 60, turn: 480, rev: 2800,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 26.0, k: 'mid', d: [0.13, 0.87], lv: 2, r: i === 1 ? ['pan'] : [] } : { l: 27.1, k: 'cab', d: [0.44, 0.88], lv: 2, r: ['box'] })), gap: 0.4, h: 4.32 } },
  { id: 'kiss', name: 'KISS RABe 511', maker: 'Stadler, 2012, CFF, Suisse', desc: tr`Deux niveaux et 150 m, vif comme un métro`, modes: ['rail'], elec: true, v: 160, a: 1.1, b: 1.0, p: 17, len: 150, cars: 6, w: 2.8, seats: 535, cap: 1100, doors: 24, price: 16.5, km: 17, fixed: 41, dwell: 50, turn: 420, rev: 4000,
    look: { cars: R(6, (i): CarSpec => (i % 5 ? { l: 24.4, k: 'mid', d: [0.2, 0.8], lv: 2, r: i === 1 || i === 4 ? ['pan'] : [] } : { l: 25.4, k: 'cab', d: [0.42, 0.84], lv: 2, r: ['box'] })), gap: 0.45, h: 4.45 } },
  { id: 'duplex', name: 'Regio 2N', maker: 'Bombardier, 2014, Bretagne, Rhône-Alpes, Centre', desc: tr`Deux niveaux et 110 m, pour les grands axes régionaux`, modes: ['rail'], elec: true, v: 160, a: 0.95, b: 0.9, p: 13, len: 110, cars: 10, w: 3.05, seats: 490, cap: 850, doors: 18, price: 11.5, km: 13, fixed: 32, dwell: 55, turn: 480, rev: 3500,
    look: { cars: R(10, (i): CarSpec => (i % 9 === 0 ? { l: 14.4, k: 'cab', d: [0.8], r: ['clim'] } : i % 2 ? { l: 10.6, k: 'mid', d: [], lv: 2 } : { l: 9.2, k: 'mid', d: [0.5], r: i === 2 || i === 6 ? ['pan'] : ['box'] })), gap: 0.25, h: 4.3 } },
  { id: 'terdiesel', name: tr`BB 67400 et 5 Corail`, maker: tr`Brissonneau et Lotz, 1969`, desc: tr`Traction diesel pour les longues lignes sans caténaire`, modes: ['rail'], elec: false, old: true, v: 140, a: 0.3, b: 0.65, p: 6.5, len: 151.8, cars: 6, w: 2.85, seats: 380, cap: 430, doors: 6, price: 6, km: 17, fixed: 48, dwell: 90, turn: 900, rev: 2200,
    look: { cars: [{ l: 17.1, k: 'loco', d: [] }, ...R(5, (): CarSpec => ({ l: 26.4, k: 'car', d: [0.05, 0.95] }))], gap: 0.5, h: 4.05 } },
  { id: 'tercorail', name: tr`BB 22200 et 7 Corail TER`, maker: 'Alsthom, 1976, PACA, Bourgogne, Hauts-de-France', desc: tr`La « nez cassé » bicourant et ses sept voitures`, modes: ['rail'], elec: true, old: true, v: 160, a: 0.4, b: 0.7, p: 9.5, len: 206, cars: 8, w: 2.85, seats: 540, cap: 640, doors: 9, price: 9, km: 17.5, fixed: 55, dwell: 90, turn: 900, rev: 2600,
    look: { cars: [{ l: 17.5, k: 'loco', d: [], r: ['pan', 'box'] }, ...R(7, (): CarSpec => ({ l: 26.4, k: 'car', d: [0.05, 0.95] }))], gap: 0.5, h: 4.05 } },
  { id: 'ic', name: tr`BB 26000 et 8 Corail`, maker: tr`Alstom, 1988 et 1975, Intercités`, desc: tr`Locomotive Sybic et huit voitures, 200 km/h`, modes: ['rail'], elec: true, v: 200, a: 0.42, b: 0.7, p: 11, len: 230, cars: 9, w: 2.85, seats: 600, cap: 680, doors: 9, price: 18, km: 16, fixed: 45, dwell: 120, turn: 900, rev: 4000,
    look: { cars: [{ l: 17.7, k: 'loco', d: [], r: ['pan', 'box'] }, ...R(8, (): CarSpec => ({ l: 26.1, k: 'car', d: [0.05, 0.95] }))], gap: 0.45, h: 4.05 } },
  { id: 'tgvse', name: 'TGV Sud-Est', maker: 'Alsthom, 1978, SNCF', desc: tr`Le premier TGV, dans sa livrée orange, à 270 km/h`, modes: ['rail'], elec: true, old: true, v: 270, a: 0.45, b: 0.62, p: 16.5, len: 200, cars: 10, w: 2.81, seats: 368, cap: 368, doors: 9, price: 15, km: 22, fixed: 82, dwell: 170, turn: 1200, rev: 3500,
    look: { cars: R(10, (i): CarSpec => (i % 9 ? { l: 19.2, k: 'mid', d: [0.88], r: ['clim'] } : { l: 22.2, k: 'pow', d: [], r: ['box', 'pan'] })), gap: 0.2, h: 3.9 } },
  { id: 'tgv', name: 'TGV Duplex', maker: 'Alstom, 1996, SNCF', desc: tr`Deux motrices et 8 voitures à deux niveaux, 320 km/h`, modes: ['rail'], elec: true, v: 320, a: 0.5, b: 0.65, p: 22, len: 200, cars: 10, w: 2.9, seats: 510, cap: 510, doors: 9, price: 30, km: 21, fixed: 70, dwell: 180, turn: 1200, rev: 6000,
    look: { cars: R(10, (i): CarSpec => (i % 9 ? { l: 19.3, k: 'mid', d: [i === 1 ? 0.12 : 0.88], lv: 2 } : { l: 22.4, k: 'pow', d: [], r: ['pan', 'box'] })), gap: 0.2, h: 4.3 } },
  { id: 'tgvm', name: 'TGV M', maker: tr`Alstom Avelia Horizon, novembre 2026, SNCF`, desc: tr`Motrices courtes et 9 voitures : 740 places dans 200 m`, modes: ['rail'], elec: true, v: 320, a: 0.55, b: 0.68, p: 21, len: 200, cars: 11, w: 2.9, seats: 740, cap: 740, doors: 11, price: 36, km: 18.5, fixed: 74, dwell: 180, turn: 1100, rev: 7500,
    look: { cars: R(11, (i): CarSpec => (i % 10 ? { l: 17.9, k: 'mid', d: [0.12], lv: 2 } : { l: 18.4, k: 'pow', d: [], r: ['pan', 'box'] })), gap: 0.2, h: 4.35 } },
  { id: 'ice3', name: 'ICE 3 Velaro', maker: 'Siemens, 2013, Deutsche Bahn', desc: tr`Motorisation répartie sur 8 voitures, vers l’Allemagne`, modes: ['rail'], elec: true, v: 320, a: 0.6, b: 0.68, p: 20, len: 200, cars: 8, w: 2.95, seats: 444, cap: 460, doors: 16, price: 33, km: 20, fixed: 68, dwell: 150, turn: 1000, rev: 6500,
    look: { cars: R(8, (i): CarSpec => (i % 7 ? { l: 24.4, k: 'mid', d: [0.08, 0.92], r: i === 1 || i === 6 ? ['pan', 'clim'] : ['clim'] } : { l: 25.3, k: 'cab', d: [0.38], r: ['clim'] })), gap: 0.35, h: 3.9 } },
  { id: 'eurostar', name: 'Eurostar e320', maker: 'Siemens, 2015, Paris, Londres, Bruxelles', desc: tr`400 m et 16 voitures : il faut des quais très longs`, modes: ['rail'], elec: true, v: 320, a: 0.55, b: 0.66, p: 18, len: 400, cars: 16, w: 2.95, seats: 894, cap: 894, doors: 30, price: 58, km: 36, fixed: 120, dwell: 240, turn: 1800, rev: 6500,
    look: { cars: R(16, (i): CarSpec => (i % 15 ? { l: 24.6, k: 'mid', d: [0.08, 0.92], r: i === 1 || i === 14 ? ['pan', 'clim'] : ['clim'] } : { l: 25.4, k: 'cab', d: [0.38], r: ['clim'] })), gap: 0.35, h: 3.9 } },
  { id: 'nuit', name: 'Intercités de nuit', maker: tr`BB 26000 et 9 voitures Corail rénovées, 2023`, desc: tr`Couchettes et sièges inclinables, pour traverser la France en dormant`, modes: ['rail'], elec: true, nuit: true, v: 160, a: 0.35, b: 0.65, p: 9.5, len: 257, cars: 10, w: 2.85, seats: 430, cap: 430, doors: 7, price: 21, km: 17, fixed: 68, dwell: 240, turn: 2400, rev: 4000,
    look: { cars: [{ l: 17.7, k: 'loco', d: [], r: ['pan', 'box'] }, ...R(9, (i): CarSpec => ({ l: 26.1, k: 'car', d: [0.05, 0.95], n: i }))], gap: 0.45, h: 4.05 } },
  { id: 'nightjet', name: 'Nightjet', maker: tr`Siemens, 2023, ÖBB, Paris, Vienne et Berlin`, desc: tr`Sept voitures neuves : cabines individuelles, couchettes et lits, 200 km/h`, modes: ['rail'], elec: true, nuit: true, v: 200, a: 0.42, b: 0.7, p: 12, len: 205, cars: 8, w: 2.85, seats: 254, cap: 254, doors: 9, price: 32, km: 15, fixed: 62, dwell: 180, turn: 1800, rev: 6000,
    look: { cars: [{ l: 19.1, k: 'loco', d: [], r: ['pan', 'box'] }, ...R(7, (i): CarSpec => ({ l: 26.2, k: 'car', d: [0.06, 0.94], n: i }))], gap: 0.4, h: 4.05 } },
];
/** Trains de fret : longs et électriques pour les quais de 400 m, courts et diesel pour les autres. l, n : longueur et nombre de wagons, u : tonnes utiles par wagon. */
const WAG: [Good, string, string, number, number, number, number, string][] = [
  ['cont', tr`porte-conteneurs`, 'Sgss', 19.7, 18, 9, 46, tr`caisses maritimes et mobiles`], ['citerne', tr`wagons-citernes`, 'Zas', 16.4, 22, 11, 58, tr`essence, gazole et produits chimiques`], ['vrac', tr`trémies`, 'Tagnpps', 14.2, 25, 13, 55, tr`blé, maïs, sable ou gravier`], ['auto', tr`porte-autos`, 'Laaers', 27.2, 13, 7, 14, tr`voitures neuves sur deux étages`], ['acier', tr`wagons à bobines`, 'Shimmns', 12.4, 28, 15, 62, tr`bobines d’acier sous bâche`],
];
for (const [g, n, uic, l, long, short, u, what] of WAG) for (const elec of [true, false]) {
  const N = elec ? long : short, lo = elec ? 19.7 : 20.3, gap = 0.5, len = +(lo + N * (l + gap)).toFixed(1), cap = N * u;
  TRAINS.push({ id: `f${g}${elec ? '' : 'd'}`, name: tr`${elec ? 'BB 27000' : 'BB 75000'} et ${n}##train`, maker: tr`Alstom Prima, ${elec ? '2001' : '2006'}, ${N} wagons ${uic}`, desc: elec ? tr`Train long pour quais de 400 m : ${what}` : tr`Train court et diesel, passe partout : ${what}`, modes: ['rail'], elec, v: g === 'cont' || g === 'auto' ? 120 : 100, a: elec ? 0.16 : 0.14, b: 0.42, p: elec ? 2.7 : 2.5, len, cars: N + 1, w: 2.95, seats: 0, cap, doors: Math.max(0.15, cap / 1500), price: +((elec ? 4 : 3.2) + N * 0.08).toFixed(1), km: elec ? 13 : 11, fixed: elec ? 38 : 32, dwell: 1500, turn: 2400, rev: 4500, fret: g,
    look: { cars: [{ l: lo, k: 'loco', d: [], r: elec ? ['pan', 'box'] : ['long'] }, ...R(N, (i): CarSpec => ({ l, k: 'wag', d: [], n: g === 'cont' ? (i * 5 + 1) % 6 : g === 'citerne' || g === 'auto' ? i % 3 : g === 'acier' ? i % 2 : 0 }))], gap, h: 4.3 } });
}
/** Les trains de nuit n'ont de sens qu'à l'échelle d'un pays. */
export const offered = (t: TrainType, grand?: boolean) => grand || !t.nuit;
export const canRun = (t: TrainType, elec: boolean) => elec || !t.elec;
export const TRAIN = Object.fromEntries(TRAINS.map((t) => [t.id, t])) as Record<string, TrainType>;

/** under : base et prix par voie d'une gare souterraine. */
export const STATION: Record<Mode, { base: number; plat: number; under: [number, number]; len: number; lens: number[]; label: string; maint: number }> = {
  rail: { base: 4, plat: 2.5, under: [70, 16], len: 220, lens: [110, 220, 400], label: tr`Gare`, maint: 130 },
  metro: { base: 12, plat: 6, under: [38, 12], len: 100, lens: [60, 100], label: tr`Station de métro`, maint: 160 },
  tram: { base: 0.5, plat: 0.4, under: [22, 9], len: 50, lens: [50], label: tr`Arrêt de tram`, maint: 12 },
};
/** Dépôts : M€ de base et par place, longueur de voie de garage, rayon des raccordements (m), entretien k€/an par place. */
export const DEPOT: Record<Mode, { base: number; slot: number; bay: number; len: number; r: number; v: number; maint: number; label: string }> = {
  rail: { base: 14, slot: 2.2, bay: 5, len: 260, r: 110, v: 30, maint: 45, label: tr`Dépôt ferroviaire` },
  metro: { base: 18, slot: 2.6, bay: 5, len: 110, r: 70, v: 25, maint: 55, label: tr`Dépôt de métro` },
  tram: { base: 6, slot: 1, bay: 2.5, len: 60, r: 28, v: 15, maint: 22, label: tr`Dépôt de tramway` },
};
export const depotMax = (grand?: boolean) => (grand ? 48 : 24);
/** Rames identiques accouplées : intervalle entre deux rames, modèles qui le permettent, et train obtenu. */
export const UM_GAP = 0.6, canCouple = (t: TrainType) => t.look.cars[0].k !== 'loco' && t.len <= 205;
const sets = new Map<string, TrainType>();
export function coupled(t: TrainType, n: number): TrainType {
  if (n < 2) return t; const k = t.id + n; let q = sets.get(k); if (!q) sets.set(k, (q = { ...t, len: +(t.len * n + UM_GAP * (n - 1)).toFixed(1), cars: t.cars * n, seats: t.seats * n, cap: t.cap * n, doors: t.doors * n, km: t.km * n })); return q;
}
/** Places occupées au dépôt : une rame longue en prend deux, une très longue quatre. */
export const slotsOf = (t: TrainType) => (t.len > 270 ? 4 : t.len > 130 ? 2 : 1);
export const LINE_COLORS = ['#d1382e', '#1c6fb0', '#2a9d6f', '#e08b1a', '#7a4fb0', '#0f8f9c', '#b8336a', '#7d8b1f', '#8a5a34', '#44546a', '#d95f87', '#3f51b5'];

export interface Difficulty { id: string; label: string; desc: string; money: number; grant: number; subsidy: number; loan: number; fail: boolean; infinite: boolean }
/** Budget à l'échelle de la carte : un pays demande bien plus, surtout quand tout reste à construire. */
export const budget = (d: Difficulty, grand?: boolean, real?: boolean): Difficulty => (grand ? { ...d, money: d.money * (real ? 2 : 7), loan: d.loan * 5, subsidy: d.subsidy * 0.12, desc: d.infinite ? d.desc : tr`${nombre((d.money * (real ? 2 : 7)) / 1e9, 2)} Md€ au départ, ${d.grant * 100} % des travaux subventionnés, ${d.fail ? tr`faillite possible` : tr`dette sans faillite`}.` } : d);
export const DIFFS: Difficulty[] = [
  { id: 'libre', label: tr`Argent illimité`, desc: tr`Tout est permis. Les comptes sont tenus à titre indicatif.`, money: 0, grant: 0.5, subsidy: 0.14, loan: 0, fail: false, infinite: true },
  { id: 'confort', label: tr`Budget confortable`, desc: tr`3 Md€ au départ, 60 % des travaux subventionnés, dette sans faillite.`, money: 3e9, grant: 0.6, subsidy: 0.14, loan: 3e9, fail: false, infinite: false },
  { id: 'realiste', label: tr`Budget réaliste`, desc: tr`900 M€ au départ, 50 % des travaux subventionnés, faillite possible.`, money: 9e8, grant: 0.5, subsidy: 0.1, loan: 1.5e9, fail: true, infinite: false },
];
/** Budget de départ d'une région en carrière : peu d'argent, mais des primes à chaque étape. */
export const DEBUT: Difficulty = { id: 'carriere', label: tr`Carrière`, desc: tr`Petit budget, primes à chaque étape, faillite possible.`, money: 6e7, grant: 0.5, subsidy: 0.14, loan: 2e8, fail: true, infinite: false };
