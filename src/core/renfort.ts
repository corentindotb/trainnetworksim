// Renfort d'une gare un jour de match ou de concert : des trains plus fréquents et plus tardifs, avec les seules rames de la compagnie.
import { charge } from './analyse';
import { TRAIN } from './catalog';
import type { GameEvent } from './events';
import { MONTH, type Line, type Sim } from './sim';

/** Ligne renforcée : un départ toutes les h minutes, avec um rames par train. */
export interface Plus { id: number; h: number; um: number }
/** avant : intervalle habituel au moment des retours (0 : la ligne est fermée) ; rames : rames de plus en service ; manque : rames à acheter pour emmener tout le monde. */
export interface Ligne extends Plus { avant: number; rames: number; manque: number }
/** sans, avec : voyageurs que les trains peuvent emmener à l'aller comme au retour, sans puis avec le renfort. cout : circulation en plus, en euros. */
export interface Renfort { lignes: Ligne[]; sans: number; avec: number; cout: number }

const AVANT = 7800, APRES = 4500, H = [2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 30, 40, 60, 90, 120];
/** Du premier voyageur de l'aller au dernier du retour. */
export const periode = (e: GameEvent): [number, number] => [e.t0 - AVANT, e.t1 + APRES];
/** Deux vagues : on arrive dans les deux heures d'avant, on repart en une heure et demie ; personne n'attend beaucoup plus de quarante minutes. */
const vagues = (e: GameEvent): [number, number][] => [[e.t0 - 7200, e.t0 + 2700], [e.t0 + 7200, e.t0 + 15600]];

/** Meilleur renfort possible pour un événement, ou null si la gare n'est pas desservie. */
export function prevoir(s: Sim, e: GameEvent): Renfort | null {
  const A = s.asg, b = e.st === undefined ? undefined : A?.idx.get(e.st), P = b === undefined ? [] : A!.pairs.filter((p) => p.b === b), W = P.reduce((a, p) => a + p.am + p.day, 0); if (!A || b === undefined || !W || !e.n) return null;
  const L = [...s.lines.values()].filter((l) => s.paths.has(l.id) && l.active && l.fleet && l.dep && !l.shut && !TRAIN[l.type].fret && !TRAIN[l.type].nuit), V = vagues(e), [t0, t1] = periode(e);
  // qui prend quel train : la charge de chaque ligne, par vague et par sens, sur sa section la plus remplie
  const rang = L.map((l) => ([0, 1] as const).map((d) => new Map(s.paths.get(l.id)![d].stops.map((q, i) => [q.st, i])))), par = (u: number, v: number) => L.flatMap((_, i) => ([0, 1] as const).filter((d) => { const x = rang[i][d].get(u), y = rang[i][d].get(v); return x !== undefined && y !== undefined && x < y; }).map((d): [number, 0 | 1] => [i, d]));
  const secs = L.map((l) => [0, 1].map(() => ([0, 1] as const).map((d) => new Float64Array(s.paths.get(l.id)![d].stops.length)))), trajets: { w: number; v: 0 | 1; par: [number, 0 | 1][][] }[] = [];
  for (const p of P) for (const v of [0, 1] as const) {
    let u = v ? b : p.a; const fin = v ? p.a : b, w = (e.n * (p.am + p.day)) / W, T: [number, 0 | 1][][] = [];
    for (let k = 0; k < 8 && u !== fin; k++) { const h = A.hop[u * A.n + fin]; if (h === -1) break; if (h < 0) { u = -2 - h; continue; } const Q = par(A.ids[u], A.ids[h]); for (const [i, d] of Q) for (let x = rang[i][d].get(A.ids[u])!; x < rang[i][d].get(A.ids[h])!; x++) secs[i][v][d][x] += w / Q.length; if (Q.length) T.push(Q); u = h; }
    trajets.push({ w, v, par: T });
  }
  const besoin = (i: number, v: number) => Math.max(...secs[i][v].map((q) => Math.max(...q))), places = (l: Line, um: number, t: number) => TRAIN[l.type].cap * um * Math.max(0.4, 1 - l.load * (s.rush(t) ? 1 : 0.4)), umax = (l: Line) => s.umMax(l);
  // rames utilisables, et rythme que la ligne tient vraiment avec elles
  const dispo = (l: Line) => l.fleet - s.trains.filter((t) => t.line === l.id && t.rep > t0).length, tenu = (l: Line, t: number) => Math.max(s.rythme(l, t), (s.cycle(l) + 60) / Math.max(1, Math.floor(dispo(l) / s.compo(l, t))));
  // places offertes pendant une vague, au rythme habituel puis renforcé
  const habituel = (l: Line, v: number) => { let n = 0; for (let t = V[v][0]; t < V[v][1]; t += 600) n += s.ouverte(l, t) ? (600 / tenu(l, t)) * places(l, s.compo(l, t), t) : 0; return n; }, renforce = (l: Line, v: number, r: Plus) => ((V[v][1] - V[v][0]) / (r.h * 60)) * places(l, r.um, (V[v][0] + V[v][1]) / 2);
  const rames = (l: Line, h: number, um: number) => Math.ceil((s.cycle(l) + 60) / (h * 60)) * um, serre = (l: Line) => { let h = 1e9, um = 1; for (let t = t0; t < t1; t += 900) if (s.ouverte(l, t)) { h = Math.min(h, s.rythme(l, t) / 60); um = Math.max(um, s.compo(l, t)); } return { h: h === 1e9 ? l.off : h, um }; };
  // ce que les voies et les quais des terminus laissent passer, autres lignes comprises
  const C = charge(s), plus = new Map<number, number>(), bouts = (l: Line) => { const p = s.paths.get(l.id)![0].stops; return [p[0].st, p[p.length - 1].st]; }, occ = (l: Line) => (TRAIN[l.type].turn + 150) / 3600, quai = new Map<number, number>(); for (const l of s.lines.values()) if (s.paths.has(l.id) && l.active && l.fleet) for (const q of bouts(l)) quai.set(q, (quai.get(q) ?? 0) + (60 / l.peak) * occ(l));
  const voies = (l: Line) => [...new Set(s.paths.get(l.id)![0].legs.map((g) => g.e))], maxi = (l: Line) => { const k = 60 / l.peak; let m = 60; for (const q of voies(l)) { const c = C.get(q); if (c) m = Math.min(m, c.cap - (c.n - k) - (plus.get(q) ?? 0)); } for (const q of bouts(l)) m = Math.min(m, (s.net.stations.get(q)!.platforms * 0.85 - (quai.get(q)! - k * occ(l))) / occ(l)); return Math.max(k, m); };
  const lignes: Ligne[] = [], choix = new Map<number, Plus>(); let cout = 0;
  for (const i of L.map((_, i) => i).sort((x, y) => Math.max(besoin(y, 0), besoin(y, 1)) - Math.max(besoin(x, 0), besoin(x, 1)))) {
    const l = L[i], N = [besoin(i, 0), besoin(i, 1)]; if (Math.max(...N) < e.n * 0.03) continue; const ferme = !s.ouverte(l, V[1][0]) || !s.ouverte(l, V[1][1]), assez = (r: Plus) => N.every((n, v) => renforce(l, v, r) >= n); if (!ferme && N.every((n, v) => habituel(l, v) >= n)) continue;
    const base = serre(l), M = maxi(l), U = dispo(l), O: (Plus & { u: number; q: number })[] = []; for (const h of new Set([base.h, ...H.filter((h) => h < base.h)])) for (let um = base.um; um <= umax(l); um++) if (h === base.h || 60 / h <= M) O.push({ id: l.id, h, um, u: rames(l, h, um), q: um / h });
    const mieux = (X: typeof O) => { const S = X.filter(assez); return S.length ? S.sort((x, y) => x.u - y.u || x.h - y.h)[0] : X.sort((x, y) => y.q - x.q || x.u - y.u || x.h - y.h)[0]; }, ideal = mieux(O.slice()), lent = ferme ? H.filter((h) => h > base.h && rames(l, h, 1) <= U).map((h) => ({ id: l.id, h, um: 1, u: rames(l, h, 1), q: 1 / h })) : [], r = mieux(O.filter((q) => q.u <= U)) ?? lent[0], manque = Math.max(0, (ideal?.u ?? 0) - U);
    const soir = V[1][0] + 1800, ouverte = s.ouverte(l, soir), avant = ouverte ? s.rythme(l, soir) / 60 : 0, deja = ouverte ? Math.min(U, rames(l, avant, s.compo(l, soir))) : 0; if (!r) { if (manque) lignes.push({ id: l.id, h: avant || base.h, um: base.um, avant: avant || base.h, rames: 0, manque }); continue; }
    choix.set(i, { id: l.id, h: r.h, um: r.um }); lignes.push({ id: l.id, h: r.h, um: r.um, avant, rames: Math.max(0, r.u - deja), manque }); const k = Math.max(0, 60 / r.h - 60 / l.peak); for (const q of voies(l)) plus.set(q, (plus.get(q) ?? 0) + k); for (const q of bouts(l)) quai.set(q, (quai.get(q) ?? 0) + k * occ(l));
    let normal = 0; for (let t = t0; t < t1; t += 600) normal += s.ouverte(l, t) ? (600 / tenu(l, t)) * s.compo(l, t) : 0; cout += Math.max(0, ((t1 - t0) / (r.h * 60)) * r.um - normal) * 2 * (s.paths.get(l.id)![0].L / 1000) * TRAIN[l.type].km;
  }
  // part des voyageurs qui trouvent une place sur tout leur trajet
  const emmenes = (avec: boolean) => { const f = L.map((l, i) => [0, 1].map((v) => { const r = avec ? choix.get(i) : undefined, q = r ? renforce(l, v, r) : habituel(l, v); return [0, 1].map((d) => Math.min(1, q / Math.max(1, Math.max(...secs[i][v][d])))); })); return Math.min(e.n!, trajets.reduce((a, t) => a + t.w * Math.min(1, ...t.par.map((Q) => Q.reduce((x, [i, d]) => x + f[i][t.v][d], 0) / Q.length)), 0) / 2); };
  return { lignes, sans: emmenes(false), avec: emmenes(true), cout: cout * MONTH };
}
