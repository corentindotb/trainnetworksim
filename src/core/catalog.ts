import type { Mode } from './region';

export type TrackKind = 'tram' | 'metro' | 'rail' | 'fast' | 'hsl';
export interface KindSpec {
  label: string; mode: Mode; v: number; rmin: number; rcap: number; k: number; // v(km/h) = k·√R(m)
  cost1: number; cost2: number; elec: number; bridge: number; tunnel: number; urban: number; // M€/km
  block: number; maint: number; // canton (m), entretien k€/km/an par voie
}
export const KINDS: Record<TrackKind, KindSpec> = {
  tram: { label: 'Tramway', mode: 'tram', v: 60, rmin: 20, rcap: 300, k: 3.4, cost1: 7, cost2: 12, elec: 1, bridge: 18, tunnel: 60, urban: 0.0004, block: 160, maint: 70 },
  metro: { label: 'Métro', mode: 'metro', v: 80, rmin: 80, rcap: 600, k: 4.2, cost1: 16, cost2: 26, elec: 1.5, bridge: 28, tunnel: 65, urban: 0.0022, block: 350, maint: 130 },
  rail: { label: 'Ligne classique', mode: 'rail', v: 160, rmin: 150, rcap: 2500, k: 4.9, cost1: 5, cost2: 8, elec: 1.2, bridge: 25, tunnel: 45, urban: 0.0022, block: 1500, maint: 55 },
  fast: { label: 'Ligne rapide', mode: 'rail', v: 220, rmin: 500, rcap: 4000, k: 4.9, cost1: 8, cost2: 13, elec: 1.3, bridge: 30, tunnel: 52, urban: 0.0025, block: 1500, maint: 75 },
  hsl: { label: 'Ligne à grande vitesse', mode: 'rail', v: 320, rmin: 1500, rcap: 7000, k: 4.6, cost1: 13, cost2: 20, elec: 1.6, bridge: 38, tunnel: 62, urban: 0.003, block: 1500, maint: 95 },
};

export interface TrainType {
  id: string; name: string; desc: string; modes: Mode[]; elec: boolean;
  v: number; a: number; b: number; p: number;  // km/h, m/s², freinage m/s², puissance W/kg
  len: number; cars: number; w: number; seats: number; cap: number; doors: number; // doors : voyageurs/s
  price: number; km: number; fixed: number;    // M€, €/km, k€/mois
  dwell: number; turn: number;                  // s
  colors: [string, string, string]; nose: number; // caisse, bande, toit, effilement
}
export const TRAINS: TrainType[] = [
  { id: 'tram32', name: 'Tramway court', desc: '5 modules, idéal pour une première ligne', modes: ['tram'], elec: true, v: 70, a: 1.15, b: 1.1, p: 11, len: 33, cars: 5, w: 2.4, seats: 56, cap: 200, doors: 9, price: 2.8, km: 4.5, fixed: 14, dwell: 20, turn: 180, colors: ['#f2f4f3', '#2a9d6f', '#c9d1cf'], nose: 0.5 },
  { id: 'tram45', name: 'Tramway long', desc: '7 modules pour les axes chargés', modes: ['tram'], elec: true, v: 70, a: 1.1, b: 1.1, p: 11, len: 45, cars: 7, w: 2.4, seats: 80, cap: 300, doors: 13, price: 3.8, km: 5.6, fixed: 17, dwell: 22, turn: 200, colors: ['#eef1f2', '#1c6fb0', '#c3ccd1'], nose: 0.5 },
  { id: 'tramtrain', name: 'Tram-train', desc: 'Circule en ville comme sur voie ferrée', modes: ['tram', 'rail'], elec: true, v: 100, a: 1.0, b: 1.0, p: 12, len: 42, cars: 5, w: 2.65, seats: 90, cap: 230, doors: 9, price: 4.6, km: 6.2, fixed: 18, dwell: 25, turn: 240, colors: ['#f4f1ea', '#e08b1a', '#cfcabd'], nose: 0.6 },
  { id: 'metro52', name: 'Métro automatique léger', desc: 'Petit gabarit, fréquence très élevée', modes: ['metro'], elec: true, v: 80, a: 1.25, b: 1.2, p: 16, len: 52, cars: 4, w: 2.1, seats: 90, cap: 320, doors: 22, price: 5.5, km: 5, fixed: 14, dwell: 20, turn: 90, colors: ['#e9edf0', '#c8372d', '#b9c2c8'], nose: 0.2 },
  { id: 'metro90', name: 'Métro grand gabarit', desc: '6 voitures, gros débit', modes: ['metro'], elec: true, v: 80, a: 1.1, b: 1.1, p: 14, len: 90, cars: 6, w: 2.5, seats: 160, cap: 720, doors: 34, price: 9, km: 8, fixed: 24, dwell: 25, turn: 150, colors: ['#dfe6e3', '#147a6c', '#aebbb6'], nose: 0.15 },
  { id: 'diesel', name: 'Autorail diesel', desc: 'Sans caténaire, pour les petites lignes', modes: ['rail'], elec: false, v: 140, a: 0.6, b: 0.8, p: 9, len: 29, cars: 1, w: 2.9, seats: 80, cap: 130, doors: 3, price: 2.4, km: 6.5, fixed: 14, dwell: 40, turn: 360, colors: ['#e8ecef', '#2b6cb0', '#b8c1c8'], nose: 0.6 },
  { id: 'regio', name: 'Automotrice régionale', desc: '4 caisses, polyvalente (type Régiolis)', modes: ['rail'], elec: true, v: 160, a: 0.9, b: 0.9, p: 14, len: 72, cars: 4, w: 2.9, seats: 220, cap: 390, doors: 9, price: 6.5, km: 9.5, fixed: 24, dwell: 50, turn: 420, colors: ['#eef0f2', '#d1382e', '#b4bcc3'], nose: 0.8 },
  { id: 'duplex', name: 'Automotrice à 2 niveaux', desc: '8 caisses, banlieue et grands axes (type Regio 2N)', modes: ['rail'], elec: true, v: 160, a: 0.95, b: 0.9, p: 13, len: 110, cars: 8, w: 3.0, seats: 420, cap: 850, doors: 18, price: 11.5, km: 13, fixed: 32, dwell: 55, turn: 480, colors: ['#f1f3f4', '#0f7f8c', '#aab4ba'], nose: 0.7 },
  { id: 'ic', name: 'Rame Intercités', desc: 'Locomotive et 8 voitures, 200 km/h', modes: ['rail'], elec: true, v: 200, a: 0.45, b: 0.75, p: 10, len: 230, cars: 9, w: 2.85, seats: 600, cap: 680, doors: 9, price: 18, km: 16, fixed: 45, dwell: 120, turn: 900, colors: ['#e3e6ea', '#5b3f8c', '#8d97a3'], nose: 0.3 },
  { id: 'tgv', name: 'Rame à grande vitesse', desc: '320 km/h sur ligne dédiée, 2 niveaux', modes: ['rail'], elec: true, v: 320, a: 0.5, b: 0.7, p: 22, len: 200, cars: 10, w: 2.9, seats: 510, cap: 510, doors: 9, price: 30, km: 21, fixed: 70, dwell: 180, turn: 1200, colors: ['#dfe3e8', '#274690', '#8792a0'], nose: 1.6 },
];
export const TRAIN = Object.fromEntries(TRAINS.map((t) => [t.id, t])) as Record<string, TrainType>;

export const STATION: Record<Mode, { base: number; plat: number; len: number; lens: number[]; label: string; maint: number }> = {
  rail: { base: 4, plat: 2.5, len: 220, lens: [110, 220, 400], label: 'Gare', maint: 130 },
  metro: { base: 12, plat: 6, len: 100, lens: [60, 100], label: 'Station de métro', maint: 160 },
  tram: { base: 0.5, plat: 0.4, len: 50, lens: [50], label: 'Arrêt de tram', maint: 12 },
};
export const LINE_COLORS = ['#d1382e', '#1c6fb0', '#2a9d6f', '#e08b1a', '#7a4fb0', '#0f8f9c', '#b8336a', '#7d8b1f', '#8a5a34', '#44546a', '#d95f87', '#3f51b5'];

export interface Difficulty { id: string; label: string; desc: string; money: number; grant: number; subsidy: number; loan: number; fail: boolean; infinite: boolean }
export const DIFFS: Difficulty[] = [
  { id: 'libre', label: 'Argent illimité', desc: 'Tout est permis. Les comptes sont tenus à titre indicatif.', money: 0, grant: 0.5, subsidy: 0.14, loan: 0, fail: false, infinite: true },
  { id: 'confort', label: 'Budget confortable', desc: '3 Md€ au départ, 60 % des travaux subventionnés, dette sans faillite.', money: 3e9, grant: 0.6, subsidy: 0.14, loan: 3e9, fail: false, infinite: false },
  { id: 'realiste', label: 'Budget réaliste', desc: '900 M€ au départ, 50 % des travaux subventionnés, faillite possible.', money: 9e8, grant: 0.5, subsidy: 0.1, loan: 1.5e9, fail: true, infinite: false },
];
