// Conduite : le joueur tient les commandes d'un de ses trains, le reste du réseau continue de tourner tout seul.
import { nombre, tr } from './langue';
import type { TrainType } from './catalog';
import { frein as freinIncident, limite as limiteIncident, type Incident, type Prevu } from './incidents';
import { vmaxAt, type Body, type Env, type Path } from './routing';

/** facile : le jeu aide pour la vitesse et les arrêts ; normal : le joueur respecte seul signaux et limites ; expert : freins lents, veille, aucune aide. */
export type Niveau = 'facile' | 'normal' | 'expert';
export const NIVEAUX: { id: Niveau; nom: string; desc: string }[] = [
  { id: 'facile', nom: tr`Facile`, desc: tr`La vitesse conseillée est affichée, la voie se colore où freiner, et le train freine en douceur si tu oublies.` },
  { id: 'normal', nom: tr`Normal`, desc: tr`À toi de respecter les signaux et les limites. Le contrôle de vitesse t’arrête si tu vas trop vite.` },
  { id: 'expert', nom: tr`Expert`, desc: tr`Freins lents à agir, roues qui patinent, veille à tenir, et seulement la voie, les panneaux et l’horaire pour te guider.` },
];
/** Cabines : une par famille de matériel. lag : secondes avant que l'effort demandé agisse en niveau expert. */
export type Famille = 'tram' | 'metro' | 'regional' | 'tgv' | 'loco';
export const FAMILLES: Record<Famille, { nom: string; lag: number; oeil: number; recul: number; deux: boolean }> = {
  tram: { nom: tr`Tramway`, lag: 0.5, oeil: 2.15, recul: 1.25, deux: false }, metro: { nom: tr`Métro`, lag: 0.6, oeil: 2.3, recul: 1.2, deux: false }, regional: { nom: tr`Train régional`, lag: 1, oeil: 2.75, recul: 2, deux: false }, tgv: { nom: tr`Grande vitesse`, lag: 1.4, oeil: 2.75, recul: 3.6, deux: true }, loco: { nom: tr`Locomotive`, lag: 2, oeil: 3, recul: 1.9, deux: true },
};
export const famille = (T: TrainType): Famille => (T.modes[0] === 'tram' ? 'tram' : T.modes[0] === 'metro' ? 'metro' : T.v >= 250 ? 'tgv' : T.fret || T.look.cars[0].k === 'loco' || (T.old && !T.elec) ? 'loco' : 'regional');

/** attente : au terminus avant l'heure ; quai : arrêté à quai, portes fermées ; echange : portes ouvertes ; pret : départ autorisé ; route ; fin : terminus atteint. */
export type Phase = 'attente' | 'route' | 'quai' | 'echange' | 'pret' | 'fin';
export interface Conduite {
  id: number; niveau: Niveau; cmd: number; eff: number; secours: boolean; phase: Phase; depuis: number; // rame de tête ; manette de −1 (frein) à 1 (traction) ; effort qui agit vraiment ; poignée d'urgence ; début de la phase
  urg: '' | 'vitesse' | 'signal' | 'quai' | 'joueur' | 'veille' | 'obstacle'; ferme: number | null; repere: number | null; // cause du freinage d'urgence ; signal fermé devant ; point d'arrêt à quai
  base: number; perdu: number; arrets: { st: number; ecart: number; retard: number }[]; urgs: number; vite: number; rude: number; km: number; t0: number; vmax: number; // retard au moment de prendre les commandes, temps perdu sans faute du conducteur, arrêts marqués, secondes de survitesse et de freinage brutal
  auto: boolean; trop: boolean; patine: boolean; confort: number; veille: number; rythme: number; cran: number; // freinage automatique en cours ; alarme de vitesse ; roues qui patinent ; confort de 0 à 100 ; secondes sans geste ; vitesse du temps ; attente au neutre
  inc: Incident | null; faits: { k: Incident['k']; bien: boolean }[]; prevus: Prevu[]; prochain: number; barre: { s: number; t: number } | null; // incident en cours, incidents passés, incidents écrits d'avance, kilomètre du prochain au hasard, signal gardé fermé
}
/** On ouvre les portes si l'avant du train est à moins de cette distance du repère (m). */
export const AVANT = 12, APRES = 15, VEILLE = 50, REPIT = 6;
export const prendre = (id: number, phase: Phase, t: number, retard: number, niveau: Niveau = 'normal', hasard = false): Conduite => ({ id, niveau, cmd: phase === 'route' ? 0 : -0.5, eff: phase === 'route' ? 0 : -0.5, secours: false, phase, depuis: t, urg: '', ferme: null, repere: null, base: Math.max(0, retard), perdu: 0, arrets: [], urgs: 0, vite: 0, rude: 0, km: 0, t0: t, vmax: 0, auto: false, trop: false, patine: false, confort: 100, veille: 0, rythme: 1, cran: 0, inc: null, faits: [], barre: null, prevus: [], prochain: hasard ? 1.5 + Math.random() * 3.5 : Infinity });

/** Déplace la manette tant que la touche est tenue : une seconde et demie d'un bout à l'autre, avec un cran au neutre. */
export function tenir(C: Conduite, sens: 1 | -1, dt: number) {
  C.veille = 0; if (C.secours) { if (sens < 0) return; C.secours = false; } if (C.cran > 0) { C.cran -= dt; if (C.cmd === 0) return; } const a = C.cmd, b = Math.max(-1, Math.min(1, a + sens * dt * 1.25)); if (a * b < 0 || (a !== 0 && b === 0)) { C.cmd = 0; C.cran = 0.22; } else C.cmd = b;
}
/** Vitesse permise ici, tout compris (m/s). */
export const permise = (p: Path, s: number, env: Env, C?: Conduite) => Math.min(vmaxAt(p, s), env.vmax, C?.inc ? limiteIncident(C.inc, s) : 999);
const LAG: Record<Niveau, number> = { facile: 0.3, normal: 0.55, expert: 1.25 };
/**
 * Avance d'un pas de temps selon la manette. Le contrôle de vitesse veille : en facile il freine en douceur à la place du joueur,
 * sinon il freine d'urgence au-delà de la vitesse permise, ou s'il n'est plus possible de s'arrêter avant `mur` (signal fermé, bout du quai).
 */
export function piloter(C: Conduite, T: TrainType, p: Path, m: Body, mur: number, quai: boolean, dt: number, env: Env): number {
  const inc = C.inc ? freinIncident(C.inc) : null; if (inc !== null && inc < mur) { mur = inc; quai = false; }
  const rail = T.modes[0] === 'rail', g = env.grip, b = T.b * g, be = b * 1.5, v = m.v, va = permise(p, m.s, env, C), d = Math.max(0, mur - m.s), J = rail ? 0.9 : 1.3, aide = C.niveau === 'facile', lag = FAMILLES[famille(T)].lag * LAG[C.niveau];
  const pose = (u: Conduite['urg']) => { if (!C.urg) { C.urg = u; C.urgs++; } };
  if (v > va + 2.8 && !aide) pose('vitesse'); if (v > (quai ? 2.5 : 0.6) && v * (quai ? 0.35 : 0.9) + (v * v) / (2 * be) > d && (!aide || (v * v) / (2 * be * 0.95) > d)) pose(quai ? 'quai' : inc !== null && inc === mur && C.inc!.k === 'animal' ? 'obstacle' : 'signal');
  if (C.niveau === 'expert' && v > 2) { C.veille += dt / Math.max(1, C.rythme); if (C.veille > VEILLE + REPIT) { pose('veille'); C.veille = 0; } } else C.veille = 0;
  if (C.urg === 'vitesse' && v < va - 0.5) C.urg = ''; if (v < 0.05 && (C.urg || C.secours)) { C.urg = ''; C.secours = false; C.cmd = Math.min(C.cmd, 0); }
  if (v > va + 1.1) C.vite += dt; C.trop = v > va + 1.2; const top = T.v / 3.6, top3 = T.p / (top * 1.06) - 0.015, res = 0.015 + (Math.max(0.01, top3) * v * v) / (top * 1.06) ** 2, pull = Math.min(T.a * (g < 1 ? 1 : g), (T.p * env.power) / Math.max(v, 1));
  const urg = C.urg !== '' || C.secours, blocked = env.vmax <= 0 || d < 0.05; // en panne, ou déjà au pied du signal : pas de traction
  // effort demandé, corrigé par l'aide en facile
  let dem = C.cmd; C.auto = false; if (aide && !urg) { const but = quai && C.repere !== null ? Math.min(mur, C.repere + 4) : mur, x = Math.max(0, but - m.s), bc = b * 0.86, vc = Math.min(Math.sqrt(2 * bc * x) + 0.05, va + 0.15); if (v > vc) { const f = x < 1e5 && v * v > 2 * bc * x * 0.92 ? Math.min(1, (v * v) / (2 * Math.max(0.3, x)) / (b * 1.1)) : Math.min(0.55, (v - vc) * 0.35); if (-f < dem) { C.auto = dem > -f * 0.8 && f > 0.06; dem = -f; } } else if (dem > 0 && v > va - 0.6) dem = Math.min(dem, Math.max(0, (va - v) * 1.4)); }
  const vise = urg ? -1 : dem; C.eff += (vise - C.eff) * (1 - Math.exp(-dt / (urg ? lag * 0.4 : C.auto ? 0.25 : lag))); if (Math.abs(vise - C.eff) < 0.004) C.eff = vise;
  // adhérence : en facile l'anti-enrayage suffit, sinon les roues patinent quand on demande trop
  let f = C.eff > 0 ? pull * C.eff : T.b * 1.1 * C.eff; const max = (C.eff > 0 ? T.a : T.b) * g; if (g < 0.99 && v > 0.1) { if (!aide && !urg && Math.abs(f) > max * 1.03) C.patine = true; else if (Math.abs(f) < max * 0.86) C.patine = false; if (C.patine) f = Math.sign(f) * max * (C.eff > 0 ? 0.5 : 0.68); else f = Math.max(-max * 1.05, Math.min(max, f)); } else C.patine = false;
  const want = urg ? -be : blocked && C.eff > 0 ? -b : f - res;
  const j = (urg ? 3 : 1) * J * dt, a = Math.max(m.a - j, Math.min(m.a + j, want)); let w = Math.max(0, v + a * dt); if (v < 0.02 && want <= 0) w = 0;
  w = Math.min(w, Math.sqrt(2 * be * 1.6 * d) + 0.02, d / dt); const ds = Math.min(d, ((v + w) / 2) * dt), dur = Math.abs(a) / T.b; if (dur > 1.02 * g && v > 1) C.rude += dt;
  C.confort = Math.max(0, Math.min(100, C.confort + dt * (v > 1 && a < 0 && dur > 0.74 ? -(dur - 0.66) * 26 : C.patine ? -2 : 1.1)));
  m.a = w > 0 ? a : 0; m.v = w; m.s += ds; C.vmax = Math.max(C.vmax, w); C.km += ds / 1000; return ds;
}

// ───────── Conseils au conducteur ─────────
export interface But { d: number; v: number; cause: 'limite' | 'arret' | 'signal' | 'travaux' | 'obstacle' }
export interface Conseil { v: number; but: But | null; zone: { a: number; b: number; urgent: boolean } | null }
/** Vitesse à tenir pour respecter tout ce qui vient sans jamais freiner fort, et zone où freiner. `va` : vitesse permise à une abscisse. */
export function conseil(C: Conduite, T: TrainType, p: Path, m: { s: number; v: number }, va: (x: number) => number, grip: number, D0?: number): Conseil {
  const bc = T.b * grip * 0.6, s = m.s, v = m.v, ici = va(s), D = D0 ?? (v * v) / (2 * bc) + 260, B: But[] = []; let a = ici; for (let x = 10; x <= D && s + x <= p.L; x += 10) { const w = va(s + x); if (w < a - 0.3) B.push({ d: x - 5, v: w, cause: C.inc?.k === 'travaux' && s + x >= C.inc.s && s + x < C.inc.s + 30 ? 'travaux' : 'limite' }); a = w; }
  if (C.repere !== null && C.phase === 'route') B.push({ d: C.repere - s, v: 0, cause: 'arret' }); if (C.ferme !== null) B.push({ d: C.ferme - 12 - s, v: 0, cause: 'signal' }); const i = C.inc ? freinIncident(C.inc) : null; if (i !== null) B.push({ d: i - 6 - s, v: 0, cause: C.inc!.k === 'animal' ? 'obstacle' : 'signal' });
  let best = ici, but: But | null = null, z: Conseil['zone'] = null, za = Infinity, pris: But | null = null; for (const q of B) { const w = Math.sqrt(q.v * q.v + 2 * bc * Math.max(0, q.d - 0.25)); if (w < best) { best = w; but = q; } const f = (v * v - q.v * q.v) / (2 * bc), x = q.d - f; if (v > q.v + 0.5 && x < za) { za = x; pris = q; } }
  if (pris && pris.d > 2) z = { a: s + Math.max(0, za), b: s + pris.d, urgent: za < -0.16 * Math.max(40, pris.d - za) }; return { v: best, but: but ?? pris, zone: z };
}
/** Conducteur appliqué : la manette à tenir pour suivre la vitesse conseillée. Sert aux essais et au convoyeur de l'école. */
export function pilote(C: Conduite, c: Conseil, v: number): number { const e = c.v - 0.25 - v; return c.but && c.but.v === 0 && c.but.d < 0.6 ? -0.7 : e > 1.2 ? (C.niveau === 'facile' || !C.patine ? 0.8 : 0.5) : e > 0 ? e * 0.55 : Math.max(-0.82, e * 0.6 - (c.but && c.v < v + 0.3 && c.but.v < v ? 0.42 : 0)); }

export interface Note { nom: string; sur: number; pts: number; mot: string }
export interface BilanConduite { notes: Note[]; total: number; etoiles: number }
const moy = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), lim = (x: number) => Math.max(0, Math.min(1, x));
export const ETOILES_CONDUITE = [60, 78, 90];
/** Note d'un trajet, sur 100. */
export function bilan(C: Conduite): BilanConduite {
  const e = moy(C.arrets.map((q) => Math.abs(q.ecart))), r = C.arrets.map((q) => Math.max(0, q.retard - C.base)), pire = Math.max(0, ...r), f = (n: number) => nombre(n, 1), rate = C.faits.filter((q) => !q.bien).length;
  const notes: Note[] = [
    { nom: tr`Ponctualité`, sur: 35, pts: 35 * lim(moy(r.map((x) => lim(1 - (x - 30) / 210)))), mot: pire < 60 ? tr`à l’heure partout` : tr`jusqu’à ${Math.round(pire / 60)} min perdues` },
    { nom: tr`Arrêts à quai`, sur: 25, pts: 25 * lim(moy(C.arrets.map((q) => lim(1.1 - Math.abs(q.ecart) / 10)))), mot: tr`${f(e)} m du repère en moyenne` },
    { nom: tr`Sécurité`, sur: 25, pts: 25 * lim(1 - 0.35 * C.urgs - C.vite / 90 - 0.25 * rate), mot: C.urgs ? tr`${C.urgs} freinage${C.urgs > 1 ? 's' : ''} d’urgence` : C.vite > 5 ? tr`${Math.round(C.vite)} s au-dessus de la limite` : C.faits.length && !rate ? tr`${C.faits.length} incident${C.faits.length > 1 ? 's' : ''} bien géré${C.faits.length > 1 ? 's' : ''}` : tr`aucun écart` },
    { nom: tr`Confort`, sur: 15, pts: 15 * lim(1 - C.rude / 25), mot: C.rude > 3 ? tr`${Math.round(C.rude)} s de freinage appuyé` : tr`conduite souple` },
  ]; for (const n of notes) n.pts = Math.round(C.arrets.length ? n.pts : 0);
  const total = notes.reduce((a, n) => a + n.pts, 0); return { notes, total, etoiles: ETOILES_CONDUITE.filter((x) => total >= x).length };
}

export interface Ruban { v: number[]; pas: number; gares: { d: number; st: number; stop: boolean }[]; signaux: { d: number; c: 'vert' | 'jaune' | 'rouge' }[] }
/** Ce que le conducteur a devant lui sur `D` mètres : vitesses permises, gares et signaux. */
export function ruban(C: Conduite, p: Path, s: number, D: number, va: (x: number) => number): Ruban {
  const n = 80, pas = D / n, v = Array.from({ length: n + 1 }, (_, i) => (s + i * pas > p.L ? 0 : va(s + i * pas))), o: Ruban = { v, pas, gares: [], signaux: [] }, B: number[] = [], arret = C.inc?.k === 'signal' && C.inc.etat === 0 ? C.inc.s : null, F = arret !== null && (C.ferme === null || arret < C.ferme) ? arret : C.ferme;
  p.els.forEach((e, i) => { if (e.t === 'p') { const k = p.stopEl.indexOf(i), d = (k > 0 && k < p.stops.length - 1 ? (e.s0 + e.s1) / 2 : k ? p.L : 0) - s; if (d > -150 && d < D) o.gares.push({ d, st: e.key, stop: k >= 0 }); } else if (e.t === 'b' && e.s0 > s && e.s0 < s + D) B.push(e.s0); });
  if (F !== null && !B.some((x) => Math.abs(x - F) < 12)) B.push(F); B.sort((a, b) => a - b);
  for (let i = 0; i < B.length; i++) { const f = F ?? Infinity; if (B[i] > f + 12) break; o.signaux.push({ d: B[i] - s, c: B[i] > f - 12 ? 'rouge' : B[i + 1] !== undefined && B[i + 1] > f - 12 && B[i + 1] < f + 12 ? 'jaune' : 'vert' }); } return o;
}
/** Prochain ralentissement : vitesse du palier qui suit et distance à laquelle elle s'impose. */
export function prochaine(p: Path, s: number, D: number, va: (x: number) => number): { d: number; v: number } | null {
  const a = va(s); let low = a, at = 0; for (let x = 20; x < D && s + x < p.L; x += 20) { const v = va(s + x); if (v < low - 0.3) { low = v; at = x; } else if (v > low + 0.5 && low < a - 1.4) break; } return low < a - 1.4 ? { d: at, v: low } : null;
}
/** Panneaux de limite à venir : abscisse et nouvelle vitesse, en km/h ronds. */
export function panneaux(p: Path, s: number, D: number, va: (x: number) => number): { s: number; v: number }[] {
  const o: { s: number; v: number }[] = [], r = (x: number) => Math.max(5, Math.round((va(x) * 3.6) / 5) * 5); let a = r(s), x0 = Math.ceil(s / 20) * 20; for (let x = x0; x < s + D && x < p.L - 30; x += 20) { const v = r(x); if (Math.abs(v - a) >= 5 && Math.abs(v - r(Math.min(p.L - 30, x + 20))) < 5) { o.push({ s: x, v }); a = v; } } return o;
}
