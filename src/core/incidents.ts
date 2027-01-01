// Incidents pendant la conduite : ils ne touchent que le train du joueur, et une consigne dit toujours quoi faire.
import type { TrainType } from './catalog';
import type { Conduite } from './conduite';
import type { Path } from './routing';

/** signal : un feu éteint à franchir sur autorisation ; animal : obstacle à chasser au klaxon ; porte : une porte à rouvrir ; travaux : ralentissement. */
export type GenreIncident = 'signal' | 'animal' | 'porte' | 'travaux';
/** etat : 0 annoncé, 1 traité, en train de se finir. s : où il est sur le parcours ; fin : où il se termine ; v : vitesse imposée (m/s). */
export interface Incident { k: GenreIncident; s: number; fin: number; v: number; etat: 0 | 1; t: number; coups: number; urgs: number; appel: number }
/** Incident écrit d'avance : kilomètre parcouru où il survient. « ferme » : un vrai signal gardé rouge, le temps qu'un train passe devant. */
export interface Prevu { k: GenreIncident | 'ferme'; km: number }

/** Point que le train ne peut pas franchir tant que l'incident dure. */
export const frein = (q: Incident): number | null => (q.etat === 0 && q.k === 'signal' ? q.s - 2 : q.etat === 0 && q.k === 'animal' ? q.s - 9 : null);
/** Vitesse imposée par l'incident à l'abscisse x (m/s). */
export const limite = (q: Incident, x: number): number => ((q.k === 'travaux' || (q.k === 'signal' && q.etat === 1)) && x >= q.s && x <= q.fin ? q.v : 999);

/** Prépare un incident devant le train ; null s'il n'y a pas la place. */
export function creer(k: GenreIncident, C: Conduite, T: TrainType, p: Path, s: number, v: number, arret: number, now: number): Incident | null {
  const rail = T.modes[0] === 'rail', d = (v * v) / (2 * T.b * 0.55), o = { t: now, coups: 0, urgs: C.urgs, appel: 0, etat: 0 as const };
  if (k === 'porte') return { k, s, fin: s, v: 999, ...o };
  if (k === 'travaux' && v > 50) { const w = 160 / 3.6, a = s + (v * v - w * w) / (2 * T.b * 0.5) + 900, L = 1500; return a + L < arret - 2500 ? { k, s: a, fin: a + L, v: w, ...o } : null; }
  if (k === 'travaux') { const a = s + d + (rail ? 420 : 150), L = rail ? 420 : 130; return a + L < arret - (rail ? 300 : 90) ? { k, s: a, fin: a + L, v: (rail ? 40 : 15) / 3.6, ...o } : null; }
  if (k === 'animal') { const a = s + d * 0.72 + (rail ? 190 : 75); return v > 5 && a < arret - 140 && T.modes[0] !== 'metro' ? { k, s: a, fin: a, v: 999, ...o } : null; }
  const q = p.els.find((e) => e.t === 'b' && e.s0 > s + d + (rail ? 260 : 90) && e.s0 < arret - 160); return q && q.s0 < s + 6000 ? { k, s: q.s0, fin: Math.min(arret - 60, q.s0 + (rail ? 700 : 200)), v: 30 / 3.6, ...o } : null;
}
/** Fait avancer l'incident en cours ; renvoie vrai quand il vient de se terminer. */
export function suivre(C: Conduite, s: number, v: number, len: number, now: number): boolean {
  const q = C.inc; if (!q) return false; if (q.k === 'animal' && q.etat === 0 && q.coups >= 2 && now - q.t > 1) { q.etat = 1; q.appel = now; } if (q.k === 'signal' && q.etat === 0 && q.appel && now - q.appel > 7) q.etat = 1;
  const fini = q.k === 'travaux' ? s - len > q.fin : q.k === 'signal' ? q.etat === 1 && s > q.fin : q.k === 'animal' ? q.etat === 1 && (now - q.appel > 7 || s > q.s) : q.etat === 1; void v;
  if (fini) { if (q.k !== 'porte') C.perdu += C.vmax * 0.7; C.faits.push({ k: q.k, bien: C.urgs === q.urgs }); C.inc = null; C.prochain = C.prochain === Infinity ? Infinity : C.km + 3 + Math.random() * 6; } return fini;
}
/** L'heure d'un nouvel incident est-elle venue ? */
export function appeler(C: Conduite, T: TrainType, p: Path, s: number, v: number, arret: number, now: number) {
  if (C.inc || C.phase !== 'route' || C.ferme !== null) return; const i = C.prevus.findIndex((q) => q.k !== 'porte' && q.k !== 'ferme' && C.km >= q.km); if (i >= 0) { const q = creer(C.prevus[i].k as GenreIncident, C, T, p, s, v, arret, now); if (q) { C.inc = q; C.prevus.splice(i, 1); } return; }
  if (C.km < C.prochain) return; const L: GenreIncident[] = ['signal', 'animal', 'travaux', 'travaux'], q = creer(L[Math.floor(Math.random() * L.length)], C, T, p, s, v, arret, now); if (q) C.inc = q; else C.prochain = C.km + 0.4;
}
/** Signal gardé fermé par le régulateur : où il est, ou null. Il s'ouvre quelques secondes après l'arrêt du train. */
export function retenu(C: Conduite, p: Path, s: number, v: number, freinage: number, arret: number, now: number): number | null {
  const b = C.barre; if (b) { if (v < 0.2 && b.s - s < 260 && !b.t) b.t = now; if (b.t && now - b.t > 9) { C.barre = null; return null; } return b.s; }
  const i = C.prevus.findIndex((q) => q.k === 'ferme' && C.km >= q.km); if (i < 0) return null; const q = p.els.find((e) => e.t === 'b' && e.s0 > s + freinage * 1.9 + 250 && e.s0 < arret - 300); if (!q) return null; C.prevus.splice(i, 1); C.barre = { s: q.s0, t: 0 }; return q.s0;
}
/** Une porte se bloque-t-elle à la fermeture ? */
export function coince(C: Conduite, T: TrainType, now: number): boolean {
  if (T.fret || C.inc) return false; const i = C.prevus.findIndex((q) => q.k === 'porte' && C.km >= q.km), oui = i >= 0 || (C.prochain < Infinity && C.arrets.length > 0 && Math.random() < 0.07); if (!oui) return false; if (i >= 0) C.prevus.splice(i, 1); C.inc = { k: 'porte', s: 0, fin: 0, v: 999, etat: 0, t: now, coups: 0, urgs: C.urgs, appel: 0 }; return true;
}
