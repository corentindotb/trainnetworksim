// Chantiers (option) : durée des travaux et ce qu'ils changent en attendant.
import { KINDS } from './catalog';
import type { Mode } from './region';
import type { Seg, Struct, TEdge } from './network';

/** Chantier en cours sur une voie, une gare ou un dépôt. « neuf » : fermé aux trains ; sinon l'exploitation continue, au ralenti sur la voie. */
export interface Work { k: 'neuf' | 'voie' | 'elec' | 'sig' | 'trace' | 'quais'; t0: number; t1: number; p?: number; len?: number; bays?: number } // p, len, bays : quais ou places à la livraison
export const DAY = 86400;
const km = (s: Seg<Struct>[], k: Struct) => s.reduce((a, q) => a + (q[2] === k ? q[1] - q[0] : 0), 0) / 1000;
/** Kilomètres équivalents : un tunnel avance six fois moins vite qu'une voie au sol, un pont trois fois. */
const effort = (E: { len: number; struct: Seg<Struct>[] }[]) => E.reduce((a, e) => a + e.len / 1000 + 5 * km(e.struct, 'tunnel') + 2 * km(e.struct, 'pont'), 0);
/** Durées en jours de jeu. Les grands chantiers avancent sur plusieurs fronts : la durée croît comme la racine de la longueur. */
export const trackDays = (E: { len: number; struct: Seg<Struct>[] }[]) => 1 + 0.95 * Math.sqrt(effort(E));
export const upgradeDays = (E: TEdge[], k: Work['k']) => (k === 'voie' ? 1 + 0.65 * Math.sqrt(effort(E)) : 0.8 + (k === 'trace' ? 0.6 : 0.3) * Math.sqrt(E.reduce((a, e) => a + e.len / 1000, 0)));
export const stationDays = (mode: Mode, platforms: number, under: boolean) => (under ? 3 + 0.35 * platforms : mode === 'tram' ? 1 : 1.2 + 0.18 * platforms);
export const depotDays = (slots: number) => 1.2 + 0.06 * slots;
/** Fin d'un chantier : les mises en service se font à 4 h du matin, réseau à l'arrêt. */
export const handover = (now: number, days: number) => { const d = now + days * DAY, z = Math.floor(d / DAY) * DAY + 4 * 3600; return z < d ? z + DAY : z; };
export const progress = (w: Work, now: number) => Math.max(0, Math.min(1, (now - w.t0) / Math.max(1, w.t1 - w.t0)));
/** Vitesse limite due aux limitations temporaires et aux travaux sur voie en service. */
/** Un ralentissement ne porte que sur 8 km : sur une très longue section, il pèse d'autant moins. */
export const partiel = (e: TEdge, v: number) => { const m = KINDS[e.kind].v; return e.len > 8000 && v < m ? e.len / (8000 / v + (e.len - 8000) / m) : v; };
export const limitOf = (e: TEdge) => Math.min(e.slow ?? 999, e.wip && e.wip.k !== 'neuf' ? (KINDS[e.kind].mode === 'rail' ? partiel(e, 60) : 25) : 999);
export const shut = (o: { wip?: Work }) => o.wip?.k === 'neuf';
