// Gares à aménager : bâtiment, commerces, parc relais, escalators et propreté. Une gare soignée attire plus de monde et rapporte des loyers, mais coûte à entretenir.
import { tr } from './langue';
import type { Layout, Station } from './network';
import type { Mode } from './region';

/** bat, park, esc : niveaux ; com : boutiques ; ent : effort d'entretien ; etat : propreté de 0 à 1, qui suit l'effort avec retard. */
export interface Amenage { bat: number; com: number; park: number; esc: number; ent: 0 | 1 | 2; etat: number }
export const NU = (): Amenage => ({ bat: 0, com: 0, park: 0, esc: 0, ent: 1, etat: 0.7 });
export const amenage = (s: Station): Amenage => s.am ?? NU();
/** c : coût (€), m : entretien par jour (€), g : minutes gagnées aux yeux des voyageurs, com : boutiques possibles, pl : places de parc relais. */
export interface Niveau { nom: string; c: number; m: number; g?: number; com?: number; pl?: number }
export const BAT: Record<Mode, Niveau[]> = {
  rail: [{ nom: tr`Simples abris`, c: 0, m: 0, com: 0, g: 0 }, { nom: tr`Bâtiment voyageurs`, c: 3e6, m: 8e3, com: 3, g: 1.5 }, { nom: tr`Grande gare`, c: 20e6, m: 45e3, com: 12, g: 3 }, { nom: tr`Gare monumentale`, c: 75e6, m: 160e3, com: 40, g: 5 }],
  metro: [{ nom: tr`Accès simples`, c: 0, m: 0, com: 0, g: 0 }, { nom: tr`Salle des billets`, c: 4e6, m: 9e3, com: 3, g: 1.2 }, { nom: tr`Grande salle d’échange`, c: 22e6, m: 40e3, com: 12, g: 2.5 }],
  tram: [{ nom: tr`Abri simple`, c: 0, m: 0, com: 0, g: 0 }, { nom: tr`Station soignée`, c: 0.5e6, m: 1.2e3, com: 1, g: 0.8 }],
};
export const PARK: Niveau[] = [{ nom: tr`Aucun parking`, c: 0, m: 0, pl: 0 }, { nom: tr`Parc de 100 places`, c: 0.6e6, m: 1e3, pl: 100 }, { nom: tr`Parc de 350 places`, c: 2.4e6, m: 3.5e3, pl: 350 }, { nom: tr`Silo de 900 places`, c: 13e6, m: 14e3, pl: 900 }];
export const ESC: Niveau[] = [{ nom: tr`Escaliers`, c: 0, m: 0, g: 0 }, { nom: tr`Escalators`, c: 1.6e6, m: 3.5e3, g: 0.5 }, { nom: tr`Escalators et ascenseurs`, c: 4.2e6, m: 9e3, g: 1 }];
export const BOUTIQUE = { c: 2.5e5, m: 1500 }, EFFORT = [0.5, 1, 1.9], VISE = [0.3, 0.7, 1], EFFORTS = [tr`Réduit`, tr`Normal`, tr`Soigné`];
export type Poste = 'bat' | 'com' | 'park' | 'esc';
const lourd = (s: Station) => Math.max(1, s.platforms / 2); // escalators : par paire de voies à quai
/** Niveaux possibles d'un aménagement dans cette gare. */
export const plafond = (s: Station, k: Poste) => (k === 'bat' ? BAT[s.mode].length - 1 : k === 'com' ? BAT[s.mode][amenage(s).bat].com! : k === 'park' ? PARK.length - 1 : s.mode === 'tram' ? 0 : ESC.length - 1);
/** Coût pour passer au niveau n ; descendre est gratuit. */
export function prix(s: Station, k: Poste, n: number): number { const a = amenage(s), d = n - a[k]; if (d <= 0) return 0; return k === 'com' ? d * BOUTIQUE.c : k === 'bat' ? BAT[s.mode][n].c - BAT[s.mode][a.bat].c : k === 'park' ? PARK[n].c - PARK[a.park].c : (ESC[n].c - ESC[a.esc].c) * lourd(s); }
/** Entretien des aménagements par jour (€). */
export function entretien(s: Station, a = amenage(s)) { return (BAT[s.mode][a.bat].m + a.com * BOUTIQUE.m + PARK[a.park].m + ESC[a.esc].m * lourd(s)) * EFFORT[a.ent]; }
/** Loyers des boutiques et recettes du parking par jour de jeu, pour n voyageurs montés ou descendus par jour (€). */
export function loyers(a: Amenage, n: number) { const m = n * 30; return { com: m && a.com ? m * 0.35 * (1 - Math.exp((-a.com * 45000) / m)) * (0.55 + 0.45 * a.etat) : 0, park: Math.min(PARK[a.park].pl!, n * 0.12) * 30 }; }
/** Minutes de moins ressenties par les voyageurs de cette gare. */
export const attrait = (s: Station, a = amenage(s)) => BAT[s.mode][a.bat].g! * (0.35 + 0.65 * a.etat) + Math.min(1.5, a.com * 0.2) * a.etat + ESC[a.esc].g! + (a.etat - 0.7) * 1.5;
/** Part de portée gagnée en voiture grâce au parc relais, et minutes gagnées pour se garer. */
export const PORTEE = [0, 0.25, 0.45, 0.7];
/** Voyageurs qui tiennent à l'aise sur les quais. */
export const jauge = (s: Station, Y: Layout, a = amenage(s)) => Math.max(40, Y.plats.reduce((t, [u, v]) => t + (v - u), 0) * (Y.u1 - Y.u0) * 0.75) * (1 + 0.25 * a.esc);
/** Ralentissement des échanges quand le quai déborde : 1 à l'aise, jusqu'à 2,5 quand il est bondé. */
export const gene = (r: number) => 1 + Math.max(0, Math.min(1.5, (r - 0.6) * 1.25));
export const FOULE: [number, string][] = [[0.25, tr`quais dégagés`], [0.6, tr`quais animés`], [1, tr`quais chargés`], [Infinity, tr`quais bondés`]];
export const foule = (r: number) => FOULE.find(([m]) => r <= m)![1];
