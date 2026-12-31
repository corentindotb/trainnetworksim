import type { Mode } from './region';

export type TrackKind = 'tram' | 'metro' | 'rail' | 'fast' | 'hsl';
export interface KindSpec {
  label: string; mode: Mode; v: number; rmin: number; rcap: number; k: number; // v(km/h) = k·√R(m)
  cost1: number; cost2: number; elec: number; bridge: number; tunnel: number; urban: number; // M€/km
  block: number; maint: number; // canton (m), entretien k€/km/an par voie
}
export const KINDS: Record<TrackKind, KindSpec> = {
  tram: { label: 'Tramway', mode: 'tram', v: 60, rmin: 12, rcap: 300, k: 3.4, cost1: 7, cost2: 12, elec: 1, bridge: 18, tunnel: 60, urban: 0.0004, block: 160, maint: 70 },
  metro: { label: 'Métro', mode: 'metro', v: 80, rmin: 40, rcap: 600, k: 4.2, cost1: 16, cost2: 26, elec: 1.5, bridge: 28, tunnel: 65, urban: 0.0022, block: 350, maint: 130 },
  rail: { label: 'Ligne classique', mode: 'rail', v: 160, rmin: 60, rcap: 2500, k: 4.9, cost1: 5, cost2: 8, elec: 1.2, bridge: 25, tunnel: 45, urban: 0.0022, block: 1500, maint: 55 },
  fast: { label: 'Ligne rapide', mode: 'rail', v: 220, rmin: 60, rcap: 4000, k: 4.9, cost1: 8, cost2: 13, elec: 1.3, bridge: 30, tunnel: 52, urban: 0.0025, block: 1500, maint: 75 },
  hsl: { label: 'Ligne à grande vitesse', mode: 'rail', v: 320, rmin: 80, rcap: 7000, k: 4.6, cost1: 13, cost2: 20, elec: 1.6, bridge: 38, tunnel: 62, urban: 0.003, block: 1500, maint: 95 },
};

/** Une caisse du modèle : l longueur (m), k forme, d portes (position 0 à 1), lv niveaux, r équipements de toit. */
export interface CarSpec { l: number; k: 'cab' | 'mid' | 'nac' | 'loco' | 'pow' | 'car'; d: number[]; lv?: 2; r?: ('clim' | 'pan' | 'box')[] }
/** Aspect : teintes de caisse, de bas de caisse, de bandeau de vitres, de cabine, de portes et de toit ; profil du nez. */
export interface Look { cars: CarSpec[]; gap: number; h: number; body: string; low: string; glass: string; cab: string; door: string; roof: string; band?: string; nose: { l: number; t: 'plat' | 'rond' | 'incline' | 'fusee' } }
export interface TrainType {
  id: string; name: string; maker: string; desc: string; modes: Mode[]; elec: boolean; bi?: boolean; // bi : bimode, roule partout
  v: number; a: number; b: number; p: number;  // km/h, démarrage m/s², freinage de service m/s², puissance W/kg
  len: number; cars: number; w: number; seats: number; cap: number; doors: number; // doors : voyageurs/s
  price: number; km: number; fixed: number;    // M€, €/km, k€/mois
  dwell: number; turn: number; rev: number;    // s, s, km entre deux révisions
  look: Look;
}
const R = (n: number, f: (i: number) => CarSpec): CarSpec[] => Array.from({ length: n }, (_, i) => f(i));
// Rames articulées de tramway : caisses suspendues et petits modules porteurs en alternance.
const tram = (cab: number, nac: number, mid: number, n: number): CarSpec[] => R(n, (i) => (i === 0 || i === n - 1 ? { l: cab, k: 'cab', d: [0.4, 0.78], r: ['clim'] } : i % 2 ? { l: nac, k: 'nac', d: [], r: i === (n >> 1 | 1) ? ['pan'] : ['box'] } : { l: mid, k: 'mid', d: [0.27, 0.73], r: ['clim'] }));
export const TRAINS: TrainType[] = [
  { id: 'tram32', name: 'Citadis 302', maker: 'Alstom, depuis 2000 · Lyon, Bordeaux, Nice', desc: 'Plancher bas, 5 modules : le tramway français le plus répandu', modes: ['tram'], elec: true, v: 70, a: 1.15, b: 1.1, p: 11, len: 33, cars: 5, w: 2.4, seats: 56, cap: 200, doors: 9, price: 2.8, km: 4.5, fixed: 14, dwell: 20, turn: 180, rev: 1500,
    look: { cars: tram(9.4, 3.2, 7.2, 5), gap: 0.35, h: 3.3, body: '#eef0f0', low: '#b9c0c4', glass: '#22303a', cab: '#1d2830', door: '#c9ced1', roof: '#d3d8da', nose: { l: 2.4, t: 'rond' } } },
  { id: 'tram43e', name: 'Eurotram', maker: 'ABB puis Bombardier, 1994 · Strasbourg', desc: 'Le tramway panoramique de Strasbourg, à très grandes vitres', modes: ['tram'], elec: true, v: 70, a: 1.0, b: 1.1, p: 10, len: 43, cars: 9, w: 2.4, seats: 92, cap: 270, doors: 12, price: 3.4, km: 5.8, fixed: 18, dwell: 22, turn: 200, rev: 1300,
    look: { cars: R(9, (i): CarSpec => (i === 0 || i === 8 ? { l: 2.6, k: 'cab', d: [] } : i % 2 ? { l: 7.6, k: 'mid', d: [0.24, 0.76], r: i === 3 ? ['clim', 'pan'] : ['clim'] } : { l: 1.7, k: 'nac', d: [] })), gap: 0.12, h: 3.1, body: '#b9d0c4', low: '#8fada0', glass: '#1e2c33', cab: '#1e2c33', door: '#a5c0b3', roof: '#c4d6cc', nose: { l: 2.5, t: 'rond' } } },
  { id: 'tram45', name: 'Citadis 403', maker: 'Alstom, depuis 2005 · Strasbourg', desc: '7 modules et 45 m, pour les axes chargés', modes: ['tram'], elec: true, v: 70, a: 1.1, b: 1.1, p: 11, len: 45, cars: 7, w: 2.4, seats: 72, cap: 288, doors: 13, price: 3.8, km: 5.6, fixed: 17, dwell: 22, turn: 200, rev: 1500,
    look: { cars: tram(9.6, 3.4, 7.2, 7), gap: 0.35, h: 3.3, body: '#dfe5e2', low: '#93a79f', glass: '#1f2c33', cab: '#1f2c33', door: '#a9bab3', roof: '#c9d2ce', nose: { l: 2.9, t: 'incline' } } },
  { id: 'avanto', name: 'Avanto U 25500', maker: 'Siemens, 2010 · Mulhouse vallée de la Thur', desc: 'Tram-train de Mulhouse à Thann : tramway en ville, train ensuite', modes: ['tram', 'rail'], elec: true, v: 100, a: 1.0, b: 1.0, p: 13, len: 36.7, cars: 5, w: 2.65, seats: 80, cap: 230, doors: 8, price: 4.4, km: 6, fixed: 18, dwell: 25, turn: 240, rev: 2000,
    look: { cars: tram(9.7, 3.6, 9, 5), gap: 0.35, h: 3.5, body: '#f0c419', low: '#c9cdd0', glass: '#22303a', cab: '#22303a', door: '#e7e9ea', roof: '#c6cbce', nose: { l: 2.2, t: 'rond' } } },
  { id: 'tramtrain', name: 'Citadis Dualis', maker: 'Alstom, 2011 · Nantes, Ouest lyonnais', desc: 'Tram-train de 42 m, circule en ville comme sur voie ferrée', modes: ['tram', 'rail'], elec: true, v: 100, a: 1.0, b: 1.0, p: 12, len: 42, cars: 4, w: 2.65, seats: 95, cap: 220, doors: 9, price: 4.6, km: 6.2, fixed: 18, dwell: 25, turn: 240, rev: 2000,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 8.9, k: 'mid', d: [0.3, 0.7], r: i === 1 ? ['pan', 'clim'] : ['clim'] } : { l: 11.6, k: 'cab', d: [0.42, 0.8], r: ['clim'] })), gap: 0.35, h: 3.5, body: '#eceff0', low: '#aeb6bb', glass: '#22303a', cab: '#22303a', door: '#d7dbdd', roof: '#c9ced1', nose: { l: 2.8, t: 'incline' } } },
  { id: 'cityval', name: 'CityVal', maker: 'Siemens, 2022 · Rennes ligne b', desc: 'Métro automatique court, à très haute fréquence', modes: ['metro'], elec: true, v: 80, a: 1.3, b: 1.25, p: 17, len: 22.4, cars: 2, w: 2.65, seats: 50, cap: 190, doors: 14, price: 3.6, km: 3.2, fixed: 9, dwell: 18, turn: 80, rev: 1500,
    look: { cars: R(2, () => ({ l: 11, k: 'cab', d: [0.22, 0.5, 0.78], r: ['clim'] })), gap: 0.4, h: 3.5, body: '#e9ecee', low: '#9aa3a9', glass: '#1f2b33', cab: '#1f2b33', door: '#cfd5d8', roof: '#c3cace', nose: { l: 0.9, t: 'plat' } } },
  { id: 'metro52', name: 'VAL 208 double', maker: 'Siemens, 2000 · Toulouse, Lille, Rennes ligne a', desc: 'Deux éléments de 26 m accouplés, petit gabarit sur pneus', modes: ['metro'], elec: true, v: 80, a: 1.25, b: 1.2, p: 16, len: 52, cars: 4, w: 2.08, seats: 90, cap: 340, doors: 22, price: 5.5, km: 5, fixed: 14, dwell: 20, turn: 90, rev: 1500,
    look: { cars: R(4, () => ({ l: 12.8, k: 'cab', d: [0.2, 0.5, 0.8] })), gap: 0.5, h: 3.3, body: '#eceeef', low: '#8d979e', glass: '#1f2b33', cab: '#27343d', door: '#dfe3e5', roof: '#b9c1c6', nose: { l: 0.7, t: 'plat' } } },
  { id: 'metro90', name: 'MP 14', maker: 'Alstom, 2020 · Paris, 6 voitures', desc: 'Métro sur pneus de 90 m, pour les très gros débits', modes: ['metro'], elec: true, v: 80, a: 1.2, b: 1.2, p: 15, len: 90, cars: 6, w: 2.45, seats: 160, cap: 700, doors: 34, price: 9, km: 8, fixed: 24, dwell: 25, turn: 150, rev: 1800,
    look: { cars: R(6, (i) => ({ l: 14.6, k: i % 5 ? 'mid' : 'cab', d: [0.2, 0.5, 0.8], r: ['clim'] })), gap: 0.45, h: 3.5, body: '#edf0ef', low: '#58b09c', glass: '#1f2b33', cab: '#1f2b33', door: '#e2e7e5', roof: '#bfc7c5', nose: { l: 1, t: 'plat' } } },
  { id: 'diesel', name: 'X 73500', maker: 'Alstom DDF, 1999 · TER de toute la France', desc: 'Autorail diesel d’une seule caisse, pour les petites lignes', modes: ['rail'], elec: false, v: 140, a: 0.6, b: 0.8, p: 10, len: 29, cars: 1, w: 2.9, seats: 61, cap: 110, doors: 3, price: 2.4, km: 6.5, fixed: 14, dwell: 40, turn: 360, rev: 3000,
    look: { cars: [{ l: 28.9, k: 'cab', d: [0.32, 0.68], r: ['clim', 'box'] }], gap: 0, h: 3.9, body: '#dfe4e8', low: '#2b62a5', glass: '#24323d', cab: '#2b62a5', door: '#c23b30', roof: '#aeb7bd', nose: { l: 1.9, t: 'rond' } } },
  { id: 'agc', name: 'AGC B 81500', maker: 'Bombardier, 2004 · Nouvelle-Aquitaine, Rhône-Alpes', desc: 'Bimode : électrique sous caténaire, diesel ailleurs', modes: ['rail'], elec: false, bi: true, v: 160, a: 0.6, b: 0.85, p: 10, len: 57, cars: 3, w: 2.95, seats: 160, cap: 280, doors: 6, price: 5.2, km: 8.6, fixed: 21, dwell: 45, turn: 420, rev: 3000,
    look: { cars: [{ l: 21, k: 'cab', d: [0.62], r: ['clim', 'box'] }, { l: 15.4, k: 'mid', d: [0.5], r: ['pan', 'box'] }, { l: 21, k: 'cab', d: [0.62], r: ['clim', 'box'] }], gap: 0.3, h: 3.95, body: '#e6eaed', low: '#3a6fb7', glass: '#24323d', cab: '#d5dade', door: '#3a6fb7', roof: '#aab3b9', nose: { l: 3, t: 'incline' } } },
  { id: 'regio', name: 'Régiolis', maker: 'Alstom Coradia, 2014 · Grand Est, Hauts-de-France', desc: '4 caisses et 72 m, le TER électrique polyvalent', modes: ['rail'], elec: true, v: 160, a: 0.9, b: 0.9, p: 14, len: 72, cars: 4, w: 2.85, seats: 220, cap: 390, doors: 9, price: 6.5, km: 9.5, fixed: 24, dwell: 50, turn: 420, rev: 3500,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 15.4, k: 'mid', d: [0.24, 0.76], r: i === 1 ? ['pan', 'clim'] : ['box', 'clim'] } : { l: 20.2, k: 'cab', d: [0.5, 0.82], r: ['clim'] })), gap: 0.3, h: 4, body: '#f0f2f3', low: '#cfd5d9', glass: '#1f2b35', cab: '#1f2b35', door: '#e0b21f', roof: '#b0b9bf', nose: { l: 3.4, t: 'incline' } } },
  { id: 'flirt', name: 'FLIRT RABe 522', maker: 'Stadler, 2018 · Léman Express, CFF', desc: 'Automotrice suisse nerveuse, taillée pour les arrêts rapprochés', modes: ['rail'], elec: true, v: 160, a: 1.15, b: 1.0, p: 17, len: 74, cars: 4, w: 2.88, seats: 160, cap: 390, doors: 13, price: 7.6, km: 9.8, fixed: 25, dwell: 42, turn: 360, rev: 3800,
    look: { cars: R(4, (i): CarSpec => (i % 3 ? { l: 16.4, k: 'mid', d: [0.26, 0.74], r: i === 1 ? ['pan', 'clim'] : ['clim', 'box'] } : { l: 20.2, k: 'cab', d: [0.46, 0.8], r: ['clim'] })), gap: 0.3, h: 4.1, body: '#f2f3f3', low: '#c92a2a', glass: '#20292f', cab: '#c92a2a', door: '#c92a2a', roof: '#a9b1b6', nose: { l: 2.6, t: 'rond' } } },
  { id: 'z50000', name: 'Francilien Z 50000', maker: 'Bombardier, 2009 · Île-de-France', desc: 'Large caisse et portes géantes, pour la banlieue dense', modes: ['rail'], elec: true, v: 140, a: 1.05, b: 0.95, p: 14, len: 112.5, cars: 8, w: 3.06, seats: 390, cap: 920, doors: 26, price: 10.5, km: 12.5, fixed: 31, dwell: 45, turn: 420, rev: 3200,
    look: { cars: R(8, (i): CarSpec => (i % 7 ? { l: 13.3, k: 'mid', d: [0.5], r: i === 2 || i === 5 ? ['pan', 'clim'] : ['clim'] } : { l: 15.3, k: 'cab', d: [0.6], r: ['clim'] })), gap: 0.3, h: 4.1, body: '#eceef0', low: '#3b4650', glass: '#1d262d', cab: '#1d262d', door: '#d8436b', roof: '#a7afb5', nose: { l: 2.6, t: 'incline' } } },
  { id: 'duplex', name: 'Regio 2N', maker: 'Bombardier, 2014 · Bretagne, Rhône-Alpes, Centre', desc: 'Deux niveaux et 110 m, pour les grands axes régionaux', modes: ['rail'], elec: true, v: 160, a: 0.95, b: 0.9, p: 13, len: 110, cars: 10, w: 3.05, seats: 490, cap: 850, doors: 18, price: 11.5, km: 13, fixed: 32, dwell: 55, turn: 480, rev: 3500,
    look: { cars: R(10, (i): CarSpec => (i % 9 === 0 ? { l: 14.4, k: 'cab', d: [0.8], r: ['clim'] } : i % 2 ? { l: 10.6, k: 'mid', d: [], lv: 2 } : { l: 9.2, k: 'mid', d: [0.5], r: i === 2 || i === 6 ? ['pan'] : ['box'] })), gap: 0.25, h: 4.3, body: '#eef1f3', low: '#1f6fb2', glass: '#1f2b35', cab: '#26333d', door: '#1f6fb2', roof: '#a5afb6', nose: { l: 3, t: 'incline' } } },
  { id: 'ic', name: 'BB 26000 et 8 Corail', maker: 'Alstom, 1988 et 1975 · Intercités', desc: 'Locomotive Sybic et huit voitures, 200 km/h', modes: ['rail'], elec: true, v: 200, a: 0.42, b: 0.7, p: 11, len: 230, cars: 9, w: 2.85, seats: 600, cap: 680, doors: 9, price: 18, km: 16, fixed: 45, dwell: 120, turn: 900, rev: 4000,
    look: { cars: [{ l: 17.7, k: 'loco', d: [], r: ['pan', 'box'] }, ...R(8, (): CarSpec => ({ l: 26.1, k: 'car', d: [0.05, 0.95] }))], gap: 0.45, h: 4.05, body: '#cfd4d8', low: '#6b757d', glass: '#25313a', cab: '#5f3f8f', door: '#c5542b', roof: '#8d969c', band: '#eceeef', nose: { l: 1.8, t: 'plat' } } },
  { id: 'tgv', name: 'TGV Duplex', maker: 'Alstom, 1996 · SNCF', desc: 'Deux motrices et 8 voitures à deux niveaux, 320 km/h', modes: ['rail'], elec: true, v: 320, a: 0.5, b: 0.65, p: 22, len: 200, cars: 10, w: 2.9, seats: 510, cap: 510, doors: 9, price: 30, km: 21, fixed: 70, dwell: 180, turn: 1200, rev: 6000,
    look: { cars: R(10, (i): CarSpec => (i % 9 ? { l: 19.3, k: 'mid', d: [i === 1 ? 0.12 : 0.88], lv: 2 } : { l: 22.4, k: 'pow', d: [], r: ['pan', 'box'] })), gap: 0.2, h: 4.3, body: '#d9dde1', low: '#8b949c', glass: '#1f2932', cab: '#3a4550', door: '#a3214f', roof: '#9aa3aa', band: '#a3214f', nose: { l: 7, t: 'fusee' } } },
  { id: 'tgvm', name: 'TGV M', maker: 'Alstom Avelia Horizon, novembre 2026 · SNCF', desc: 'Motrices courtes et 9 voitures : 740 places dans 200 m', modes: ['rail'], elec: true, v: 320, a: 0.55, b: 0.68, p: 21, len: 200, cars: 11, w: 2.9, seats: 740, cap: 740, doors: 11, price: 36, km: 18.5, fixed: 74, dwell: 180, turn: 1100, rev: 7500,
    look: { cars: R(11, (i): CarSpec => (i % 10 ? { l: 17.9, k: 'mid', d: [0.12], lv: 2 } : { l: 18.4, k: 'pow', d: [], r: ['pan', 'box'] })), gap: 0.2, h: 4.35, body: '#eceef0', low: '#7d868e', glass: '#161f27', cab: '#161f27', door: '#7d2248', roof: '#b1b8bd', band: '#7d2248', nose: { l: 8, t: 'fusee' } } },
];
export const canRun = (t: TrainType, elec: boolean) => elec || !t.elec;
export const TRAIN = Object.fromEntries(TRAINS.map((t) => [t.id, t])) as Record<string, TrainType>;

export const STATION: Record<Mode, { base: number; plat: number; len: number; lens: number[]; label: string; maint: number }> = {
  rail: { base: 4, plat: 2.5, len: 220, lens: [110, 220, 400], label: 'Gare', maint: 130 },
  metro: { base: 12, plat: 6, len: 100, lens: [60, 100], label: 'Station de métro', maint: 160 },
  tram: { base: 0.5, plat: 0.4, len: 50, lens: [50], label: 'Arrêt de tram', maint: 12 },
};
/** Dépôts : M€ de base et par place, longueur de voie de garage, rayon des raccordements (m), entretien k€/an par place. */
export const DEPOT: Record<Mode, { base: number; slot: number; bay: number; len: number; r: number; v: number; maint: number; label: string }> = {
  rail: { base: 14, slot: 2.2, bay: 5, len: 260, r: 110, v: 30, maint: 45, label: 'Dépôt ferroviaire' },
  metro: { base: 18, slot: 2.6, bay: 5, len: 110, r: 70, v: 25, maint: 55, label: 'Dépôt de métro' },
  tram: { base: 6, slot: 1, bay: 2.5, len: 60, r: 28, v: 15, maint: 22, label: 'Dépôt de tramway' },
};
/** Places occupées au dépôt : une rame longue en prend deux. */
export const slotsOf = (t: TrainType) => (t.len > 130 ? 2 : 1);
export const LINE_COLORS = ['#d1382e', '#1c6fb0', '#2a9d6f', '#e08b1a', '#7a4fb0', '#0f8f9c', '#b8336a', '#7d8b1f', '#8a5a34', '#44546a', '#d95f87', '#3f51b5'];

export interface Difficulty { id: string; label: string; desc: string; money: number; grant: number; subsidy: number; loan: number; fail: boolean; infinite: boolean }
export const DIFFS: Difficulty[] = [
  { id: 'libre', label: 'Argent illimité', desc: 'Tout est permis. Les comptes sont tenus à titre indicatif.', money: 0, grant: 0.5, subsidy: 0.14, loan: 0, fail: false, infinite: true },
  { id: 'confort', label: 'Budget confortable', desc: '3 Md€ au départ, 60 % des travaux subventionnés, dette sans faillite.', money: 3e9, grant: 0.6, subsidy: 0.14, loan: 3e9, fail: false, infinite: false },
  { id: 'realiste', label: 'Budget réaliste', desc: '900 M€ au départ, 50 % des travaux subventionnés, faillite possible.', money: 9e8, grant: 0.5, subsidy: 0.1, loan: 1.5e9, fail: true, infinite: false },
];
