// Conduite : le joueur tient le manipulateur d'un de ses trains, le reste du réseau continue de tourner tout seul.
import { nombre, tr } from './langue';
import type { TrainType } from './catalog';
import { vmaxAt, type Body, type Env, type Path } from './routing';

/** attente : au terminus avant l'heure ; quai : arrêté à quai, portes fermées ; echange : portes ouvertes ; pret : départ autorisé ; route ; fin : terminus atteint. */
export type Phase = 'attente' | 'route' | 'quai' | 'echange' | 'pret' | 'fin';
export interface Conduite {
  id: number; cran: number; phase: Phase; depuis: number; // rame de tête ; manipulateur de −6 (urgence) à 5 ; début de la phase
  urg: '' | 'vitesse' | 'signal' | 'quai' | 'joueur'; ferme: number | null; // cause du freinage d'urgence ; abscisse du signal fermé devant
  base: number; arrets: { st: number; ecart: number; retard: number }[]; urgs: number; vite: number; rude: number; km: number; t0: number; vmax: number; // retard au moment de prendre les commandes, arrêts marqués, secondes de survitesse et d'à-coups
}
export const CRANS = { min: -6, max: 5 };
/** On ouvre les portes si l'avant du train est à moins de cette distance du repère (m). */
export const AVANT = 12, APRES = 15;
export const prendre = (id: number, phase: Phase, t: number, retard: number): Conduite => ({ id, cran: phase === 'route' ? 0 : -3, phase, depuis: t, urg: '', ferme: null, base: Math.max(0, retard), arrets: [], urgs: 0, vite: 0, rude: 0, km: 0, t0: t, vmax: 0 });

/** Vitesse permise ici, tout compris (m/s). */
export const permise = (p: Path, s: number, env: Env) => Math.min(vmaxAt(p, s), env.vmax);
/**
 * Avance d'un pas de temps selon le manipulateur. Le contrôle de vitesse veille : il freine d'urgence au-delà de la vitesse
 * permise, ou s'il n'est plus possible de s'arrêter avant `mur` (signal fermé, ou bout du quai). `quai` : le mur est un arrêt.
 */
export function piloter(C: Conduite, T: TrainType, p: Path, m: Body, mur: number, quai: boolean, dt: number, env: Env): number {
  const rail = T.modes[0] === 'rail', b = T.b * env.grip, be = b * 1.5, v = m.v, va = permise(p, m.s, env), d = Math.max(0, mur - m.s), J = rail ? 0.9 : 1.3;
  const pose = (u: Conduite['urg']) => { if (!C.urg) { C.urg = u; C.urgs++; } };
  if (v > va + 2.8) pose('vitesse'); if (v > (quai ? 2.5 : 0.6) && v * (quai ? 0.35 : 0.9) + (v * v) / (2 * be) > d) pose(quai ? 'quai' : 'signal');
  if (C.urg === 'vitesse' && v < va - 0.5) C.urg = ''; if (v < 0.05 && C.urg) { C.urg = ''; C.cran = Math.min(C.cran, 0); }
  if (v > va + 1.1) C.vite += dt; const top = T.v / 3.6, top3 = T.p / (top * 1.06) - 0.015, res = 0.015 + (Math.max(0.01, top3) * v * v) / (top * 1.06) ** 2, pull = Math.min(T.a * env.grip, (T.p * env.power) / Math.max(v, 1));
  const urg = C.urg !== '' || C.cran <= -6, blocked = env.vmax <= 0 || d < 0.05; // en panne, ou déjà au pied du signal : pas de traction
  const want = urg ? -be : C.cran > 0 && !blocked ? (pull * C.cran) / 5 - res : C.cran < 0 ? (b * 1.1 * C.cran) / 5 - res : blocked ? -b : -res;
  const j = (urg ? 3 : 1) * J * dt, a = Math.max(m.a - j, Math.min(m.a + j, want)); let w = Math.max(0, v + a * dt); if (v < 0.02 && want <= 0) w = 0;
  w = Math.min(w, Math.sqrt(2 * be * 1.6 * d) + 0.02, d / dt); const ds = Math.min(d, ((v + w) / 2) * dt); if (Math.abs(a) > b * 1.02 && v > 1) C.rude += dt;
  m.a = w > 0 ? a : 0; m.v = w; m.s += ds; C.vmax = Math.max(C.vmax, w); C.km += ds / 1000; return ds;
}

export interface Note { nom: string; sur: number; pts: number; mot: string }
export interface BilanConduite { notes: Note[]; total: number; etoiles: number }
const moy = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), lim = (x: number) => Math.max(0, Math.min(1, x));
export const ETOILES_CONDUITE = [60, 78, 90];
/** Note d'un trajet, sur 100. */
export function bilan(C: Conduite): BilanConduite {
  const e = moy(C.arrets.map((q) => Math.abs(q.ecart))), r = C.arrets.map((q) => Math.max(0, q.retard - C.base)), pire = Math.max(0, ...r), f = (n: number) => nombre(n, 1);
  const notes: Note[] = [
    { nom: tr`Ponctualité`, sur: 40, pts: 40 * lim(moy(r.map((x) => lim(1 - (x - 30) / 210)))), mot: pire < 60 ? tr`à l’heure partout` : tr`jusqu’à ${Math.round(pire / 60)} min perdues` },
    { nom: tr`Arrêts à quai`, sur: 30, pts: 30 * lim(moy(C.arrets.map((q) => lim(1.1 - Math.abs(q.ecart) / 10)))), mot: tr`${f(e)} m du repère en moyenne` },
    { nom: tr`Sécurité`, sur: 20, pts: 20 * lim(1 - 0.35 * C.urgs - C.vite / 90), mot: C.urgs ? tr`${C.urgs} freinage${C.urgs > 1 ? 's' : ''} d’urgence` : C.vite > 5 ? tr`${Math.round(C.vite)} s au-dessus de la limite` : tr`aucun écart` },
    { nom: tr`Confort`, sur: 10, pts: 10 * lim(1 - C.rude / 20), mot: C.rude > 3 ? tr`${Math.round(C.rude)} s de freinage appuyé` : tr`conduite souple` },
  ]; for (const n of notes) n.pts = Math.round(C.arrets.length ? n.pts : 0);
  const total = notes.reduce((a, n) => a + n.pts, 0); return { notes, total, etoiles: ETOILES_CONDUITE.filter((x) => total >= x).length };
}

export interface Ruban { v: number[]; pas: number; gares: { d: number; st: number; stop: boolean }[]; signaux: { d: number; c: 'vert' | 'jaune' | 'rouge' }[] }
/** Ce que le conducteur a devant lui sur `D` mètres : vitesses permises, gares et signaux. */
export function ruban(C: Conduite, p: Path, s: number, D: number, va: (x: number) => number): Ruban {
  const n = 80, pas = D / n, v = Array.from({ length: n + 1 }, (_, i) => (s + i * pas > p.L ? 0 : va(s + i * pas))), o: Ruban = { v, pas, gares: [], signaux: [] }, B: number[] = [];
  p.els.forEach((e, i) => { if (e.t === 'p') { const k = p.stopEl.indexOf(i), d = (k > 0 && k < p.stops.length - 1 ? (e.s0 + e.s1) / 2 : k ? p.L : 0) - s; if (d > -150 && d < D) o.gares.push({ d, st: e.key, stop: k >= 0 }); } else if (e.t === 'b' && e.s0 > s && e.s0 < s + D) B.push(e.s0); });
  if (C.ferme !== null && !B.some((x) => Math.abs(x - C.ferme!) < 12)) B.push(C.ferme); B.sort((a, b) => a - b);
  for (let i = 0; i < B.length; i++) { const f = C.ferme ?? Infinity; if (B[i] > f + 12) break; o.signaux.push({ d: B[i] - s, c: B[i] > f - 12 ? 'rouge' : B[i + 1] !== undefined && B[i + 1] > f - 12 && B[i + 1] < f + 12 ? 'jaune' : 'vert' }); } return o;
}
/** Prochain ralentissement : vitesse du palier qui suit et distance à laquelle elle s'impose. */
export function prochaine(p: Path, s: number, D: number, va: (x: number) => number): { d: number; v: number } | null {
  const a = va(s); let low = a, at = 0; for (let x = 20; x < D && s + x < p.L; x += 20) { const v = va(s + x); if (v < low - 0.3) { low = v; at = x; } else if (v > low + 0.5 && low < a - 1.4) break; } return low < a - 1.4 ? { d: at, v: low } : null;
}
