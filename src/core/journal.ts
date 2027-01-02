// Journal d'exploitation : chaque seconde perdue par un train, avec sa vraie cause et l'endroit. Le diagnostic du réseau s'en sert.
import { vmaxAt, type Path } from './routing';
import type { Sim, Train } from './sim';

/** suivi : train précédent trop proche ; croisement : voie unique ; quai : gare pleine ; noeud : bifurcation ; double : laisse passer un rapide ; foule : montées et descentes trop longues ; chaine : la rame est rentrée trop tard pour repartir à l'heure ; allure : météo, aiguilles, marche dégradée. */
export type Cause = 'suivi' | 'croisement' | 'quai' | 'noeud' | 'double' | 'panne' | 'foule' | 'chaine' | 'allure';
/** e : section, s : gare, n : bifurcation, l : ligne. */
export type Lieu = `${'e' | 's' | 'n' | 'l'}${number}`;
/** Mesures d'une ligne : voyageurs-km, places-km, arrivées, arrivées en retard, retard cumulé (s), temps de marche (s), voyageurs montés, départs supprimés. */
export interface Suivi { pk: number; ck: number; arr: number; tard: number; ret: number; h: number; on: number; sup: number }
/** Six heures de mesures. r : secondes perdues et nombre de fois, par cause, lieu et ligne ; p : voyageurs laissés à quai et trains complets, par gare et ligne ; q : voyageurs partis sans train, par gare. */
export interface Tranche { t: number; r: Record<string, [number, number]>; l: Record<number, Suivi>; p: Record<string, [number, number]>; q: Record<number, number> }
export const PAS = 6 * 3600, GARDE = 5; // la tranche en cours et les quatre d'avant : toujours au moins une journée entière
const SUIVI = (): Suivi => ({ pk: 0, ck: 0, arr: 0, tard: 0, ret: 0, h: 0, on: 0, sup: 0 });
/** Motifs d'arrêt reconnus dans `Train.why`. */
export interface Motifs { canton: string; croisement: string; noeud: string; plein: string }

export class Journal {
  T: Tranche[] = [];
  /** Trajet en cours : heure de départ, et secondes perdues jusqu'ici par cause et lieu. */
  private vus = new Map<number, { t0: number; w: Map<string, number> }>();
  constructor(private s: Sim, private m: Motifs, private bloque: (t: number) => Train | undefined) {}
  private get ici(): Tranche { const t = Math.floor(this.s.time / PAS) * PAS; if (this.T[0]?.t !== t) { this.T.unshift({ t, r: {}, l: {}, p: {}, q: {} }); this.T = this.T.filter((q) => q.t > t - GARDE * PAS); } return this.T[0]; }
  ligne(id: number): Suivi { return (this.ici.l[id] ??= SUIVI()); }
  perte(c: Cause, k: Lieu, l: number, sec: number) { const q = (this.ici.r[`${c}|${k}|${l}`] ??= [0, 0]); q[0] += sec; q[1]++; }
  laisses(st: number, l: number, n: number) { const q = (this.ici.p[`s${st}|${l}`] ??= [0, 0]); q[0] += n; q[1]++; }
  partis(st: number, n: number) { const q = this.ici.q; q[st] = (q[st] ?? 0) + n; }

  /** Remonte la file des trains qui s'attendent jusqu'à celui qui bloque vraiment. */
  cause(t: Train): [Cause, Lieu] {
    const vu = new Set<number>(), M = this.m; let c = t, un: [Cause, Lieu] | null = null;
    for (let k = 0; k < 16; k++) {
      vu.add(c.id); const p = this.s.path(c), i = Math.min(c.ri, (p?.els.length ?? 1) - 1), E = p?.els.slice(i, i + 5) ?? [], ou: Lieu = `e${p?.legs[Math.min(p.els[i].leg, p.legs.length - 1)]?.e ?? 0}`; if (c.brk) return ['panne', `l${c.line}`];
      const o = this.bloque(c.id), suite = o && !vu.has(o.id) && (o.brk > 0 || (o.why !== '' && o.v < 1 && o.wait > 0)) ? o : undefined; let r: [Cause, Lieu];
      const g = p?.legs[p.els[i].leg], face = o && g && this.s.path(o)?.legs.find((x) => x.e === g.e); // sur voie unique, le train qui occupe la section vient-il en face ?
      if (c.why === M.croisement || (c.why === M.canton && face && face.fwd !== g.fwd)) r = ['croisement', `e${E.find((e) => e.chain)?.chain!.edges[0].e ?? g?.e ?? 0}`];
      else if (c.why.startsWith(M.plein)) { const q = E.find((e) => e.t === 'p') ?? E.find((e) => e.chain?.plats.length); r = ['quai', `s${q?.t === 'p' ? q.key : q?.chain ? p!.els[q.chain.plats[0]].key : 0}`]; }
      else if (c.why === M.noeud) r = ['noeud', `n${E.find((e) => e.t === 'n')?.key ?? 0}`]; else r = ['suivi', ou];
      un = k ? un ?? r : r; if (!suite) return o && vu.has(o.id) && k ? un : r; c = suite; // trains qui s'attendent en rond : le premier motif suffit
    }
    return un!;
  }
  /** Seconde perdue, entière à l'arrêt ou en partie quand le train roule moins vite que la voie ne le permet. */
  note(t: Train, c: [Cause, Lieu], sec: number) { if (sec <= 0) return; let q = this.vus.get(t.id); if (!q) this.vus.set(t.id, (q = { t0: this.s.time, w: new Map() })); const k = `${c[0]}|${c[1]}`; q.w.set(k, (q.w.get(k) ?? 0) + sec); }
  /** Part de la vitesse permise par la voie que le train n'atteint pas. */
  freine(t: Train, p: Path, vmax: number, v = t.v) { const r = Math.min(vmax / 3.6, vmaxAt(p, t.s)); return r > 0.5 ? Math.max(0, 1 - v / r) : 0; }
  /** Répartit un retard constaté entre les gênes rencontrées, selon le temps que chacune a pris. */
  private partage(t: Train, sec: number, w: Map<string, number>, sinon: Cause) {
    if (sec < 8) return; const W = [...w.values()].reduce((a, x) => a + x, 0); if (W < 2) return this.perte(sinon, `l${t.line}`, t.line, sec);
    for (const [k, x] of w) if (x / W > 0.03) { const [c, ou] = k.split('|') as [Cause, Lieu]; this.perte(c, ou, t.line, (sec * x) / W); }
  }
  /** Le train quitte une gare : temps perdu à quai depuis l'heure où il aurait pu partir. */
  part(t: Train, prevu: number, pret: number, foule: number, st: number) {
    const q = this.vus.get(t.id), now = this.s.time; if (q && t.dir < 2) { const dû = Math.max(prevu, pret); if (pret > prevu + 1 && foule > 4) this.perte('foule', `s${st}`, t.line, Math.min(foule, pret - prevu)); if (q.w.size) this.partage(t, now - dû, q.w, 'allure'); }
    this.vus.set(t.id, { t0: now, w: new Map() });
  }
  /** Le train atteint un arrêt : temps perdu en route par rapport à l'horaire. */
  arrive(t: Train, prevu: number, fin: boolean, retard: number, tard: boolean) {
    const q = this.vus.get(t.id), now = this.s.time; if (q) this.partage(t, now - q.t0 - prevu, q.w, 'allure'); this.vus.set(t.id, { t0: now, w: new Map() });
    if (fin) { const l = this.ligne(t.line); l.arr++; l.ret += Math.max(0, retard); if (tard) l.tard++; }
  }
  oublie(id: number) { this.vus.delete(id); }
  toJSON() { const r = (n: number) => Math.round(n), R = <T extends Record<string, [number, number]>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, [a, b]]) => [k, [r(a), b]])); return this.T.map((q) => ({ t: q.t, r: R(q.r), p: R(q.p), q: q.q, l: Object.fromEntries(Object.entries(q.l).map(([k, l]) => [k, { ...l, pk: r(l.pk), ck: r(l.ck), ret: r(l.ret), h: r(l.h) }])) })); }
}
