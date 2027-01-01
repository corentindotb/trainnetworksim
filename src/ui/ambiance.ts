// Ce qu'on entend d'une partie : l'endroit regardé, l'heure, le temps qu'il fait, les trains proches et les annonces.
import { TRAIN } from '../core/catalog';
import { stopFront } from '../core/routing';
import type { Train } from '../core/sim';
import { nightAt } from './draw';
import type { Game } from './game';
import { settings } from './settings';
import { annoncer, Boucle, jouer, libre, Traction } from './son';

const lim = (x: number) => Math.max(0, Math.min(1, x)), smooth = (a: number, b: number, x: number) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LIEU = ['campagne', 'nuit', 'ville', 'ville-nuit', 'mer', 'pluie', 'vent', 'gare'] as const, PASSE = ['train', 'grande-vitesse', 'tram', 'diesel'] as const, DEDANS = ['bord-train', 'bord-vitesse', 'bord-metro', 'bord-tram'] as const;
type Lieu = (typeof LIEU)[number]; type Passe = (typeof PASSE)[number]; type Dedans = (typeof DEDANS)[number];
/** Part de ville, de 0 (campagne) à 1 (grand centre), selon les habitants au km². */
export const urbain = (d: number) => lim(Math.log10(1 + d / 150) / 1.8);
/** Son d'un train vu de l'extérieur. */
export const voixTrain = (id: string, v: number): Passe => { const T = TRAIN[id]; return T.modes[0] === 'tram' ? 'tram' : T.v >= 250 && v > 45 ? 'grande-vitesse' : T.elec || T.modes[0] === 'metro' ? 'train' : 'diesel'; };

export class Ecoute {
  private L = Object.fromEntries([...LIEU.map((n) => [n, new Boucle(n, 'ambiance', 0.9)]), ...PASSE.map((n) => [n, new Boucle(n, 'trains', 0.25)]), ...DEDANS.map((n) => [n, new Boucle(n, 'trains', 0.35)])]) as Record<Lieu | Passe | Dedans, Boucle>;
  private moteur = new Traction(); private acc = 0; private n = -1; private vus = new Map<number, { st: Train['st']; frein: boolean; dit: number }>(); private dit = 0; private orage = 8; private phase = ''; private urg = ''; private inc = 0; private patine = false; private alerte = -1; private attente = 0;
  constructor(private g: Game) {}
  couper() { for (const b of Object.values(this.L)) b.couper(); this.moteur.couper(); }
  private vu(t: Train) { let q = this.vus.get(t.id); if (!q) this.vus.set(t.id, (q = { st: t.st, frein: false, dit: -1 })); return q; }

  tic(dt: number) {
    this.acc += dt; this.dit -= dt; this.attente -= dt; if (this.acc < 0.12) return; const pas = this.acc; this.acc = 0;
    const g = this.g, s = g.sim, c = g.cam, k = Math.log10(c.k), voile = g.menu || g.graph || g.gare || g.panel === 'fleet' || g.panel === 'plan' || g.panel === 'musee' ? 0.35 : 1, lent = g.speed > 0 && g.speed < 3 && !s.over, file = g.speed > 3 ? 0.3 : g.speed === 3 ? 0.7 : 1;
    const bas = smooth(-1.6, -0.1, k), sol = smooth(-0.75, 0.15, k), plein = !!g.bord && (g.vue === 'dehors' || g.vue === 'voie'), dehors = (g.bord && !plein ? 0.22 : 1) * voile;
    // en temps très accéléré, les jours défilent : on garde un fond égal au lieu de faire clignoter la nuit
    const cible = g.speed > 3 ? 0.3 : nightAt(s.hour); this.n = this.n < 0 ? cible : this.n + (cible - this.n) * lim(pas * 1.5);
    const n = this.n, R = Math.min(c.w, c.h) / 2 / c.k; let d = 0, eau = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x = c.x + i * R * 0.6, y = c.y + j * R * 0.6; if (s.terrain.isWater(x, y)) eau++; else d += s.terrain.dens(x, y); }
    const ville = urbain(d / Math.max(1, 9 - eau)) * (1 - (eau / 9) * 0.7), mer = smooth(0.2, 0.75, eau / 9), temps = s.temps ? s.temps.k : s.events.find((e) => e.on && (e.k === 'pluie' || e.k === 'neige' || e.k === 'tempete'))?.k, pluie = temps === 'pluie' ? 0.8 : temps === 'tempete' ? 1 : 0, calme = (1 - ville) * (1 - mer * 0.7) * (temps ? 0.3 : 1);
    const V: Record<Lieu, number> = { campagne: calme * (1 - n) * bas * 0.75, nuit: calme * n * bas * 0.7, ville: ville * (1 - n) * bas * 0.7 * (temps === 'neige' ? 0.5 : 1), 'ville-nuit': ville * n * bas * 0.6, mer: mer * bas * 0.8, pluie: pluie * (0.25 + 0.6 * bas), vent: Math.max((1 - bas) * 0.16, temps === 'tempete' ? 0.8 : temps === 'neige' ? 0.45 : 0), gare: 0 };
    // gare la plus proche du centre de l'écran
    let G: (typeof s.net.stations extends Map<number, infer S> ? S : never) | null = null, pg = 0; if (sol > 0.02) for (const S of s.net.stations.values()) { if (S.depot || S.site !== undefined) continue; const a = 1 - Math.hypot(S.x - c.x, S.y - c.y) / (R * 0.95 + S.len / 2); if (a > pg) { pg = a; G = S; } }
    const gens = G ? s.stats.get(G.id)?.n ?? 0 : 0; if (G && G.mode !== 'tram') V.gare = sol * Math.min(1, pg * 1.6) * (0.1 + 0.75 * lim(Math.sqrt(gens / 500)));
    for (const q of LIEU) this.L[q].regler(V[q] * (q === 'pluie' && g.bord ? Math.max(dehors, 0.55 * voile) : dehors));
    if (temps === 'tempete' && (this.orage -= pas) < 0) { this.orage = 9 + Math.random() * 22; jouer(Math.random() < 0.5 ? 'orage1' : 'orage2', { sur: 'ambiance', v: 0.7 * dehors + 0.1, x: Math.random() * 1.4 - 0.7 }); }

    // trains qui passent
    const P: Record<Passe, { v: number; x: number; f: number }> = { train: { v: 0, x: 0, f: 1 }, 'grande-vitesse': { v: 0, x: 0, f: 1 }, tram: { v: 0, x: 0, f: 1 }, diesel: { v: 0, x: 0, f: 1 } };
    if (sol > 0.02 && !g.bord) for (const t of s.trains) {
      if (t.st === 'depot' || t.st === 'um') { this.vus.delete(t.id); continue; } const p = s.pos(t, 60); if (!p) continue; const a = 1 - Math.hypot(p.x - c.x, p.y - c.y) / (R * 1.5 + 80); if (a <= 0) { this.vus.delete(t.id); continue; }
      const id = s.lines.get(t.line)!.type, T = TRAIN[id], x = (c.sx(p.x) / c.w - 0.5) * 1.5, f = a * a * sol * (p.tun ? 0.15 : 1), n1 = voixTrain(id, t.v), q = P[n1], v = g.speed ? f * (t.v < 0.3 ? (n1 === 'diesel' ? 0.3 : 0) : 0.15 + 0.85 * lim(t.v / (n1 === 'tram' ? 11 : n1 === 'grande-vitesse' ? 70 : 28))) : 0;
      if (v > q.v) { q.v = v; q.x = x; q.f = 0.82 + 0.32 * lim(t.v / (T.v / 3.6)); } const e = this.vu(t); if (lent && voile === 1 && f > 0.14) this.geste(t, e, f, x, T.modes[0] === 'rail', !!T.fret); e.st = t.st; if (t.v > 12) e.frein = false;
    }
    for (const q of PASSE) this.L[q].regler(P[q].v * voile * file * 1.1, P[q].f, P[q].x);
    if (g.bord) this.bord(lent, voile, file); else { for (const q of DEDANS) this.L[q].regler(0); this.moteur.regler(0, 0); this.phase = ''; if (G && lent && voile === 1 && sol * pg > 0.3 && G.mode === 'rail') this.quai(G.id, 0.45 + 0.5 * pg); }

    // alertes du réseau : un seul tintement, même si plusieurs tombent ensemble
    const A = s.alerts[0]; if (this.alerte < 0) this.alerte = A?.t ?? 0; else if (A && A.t > this.alerte) { this.alerte = A.t; if (this.attente < 0 && g.speed < 4) { this.attente = 20; jouer('alerte', { v: 0.7 }); } }
  }
  /** Freinage, portes et coup d'avertisseur d'un train que l'on regarde de près. */
  private geste(t: Train, e: { st: Train['st']; frein: boolean }, f: number, x: number, rail: boolean, fret: boolean) {
    const v = Math.min(0.9, f * 1.3), sur = 'trains' as const; if (rail && !e.frein && t.st === 'run' && t.a < -0.3 && t.v < 9 && t.v > 2.5) { e.frein = true; jouer('freinage', { v: v * 0.55, x, sur }); }
    if (e.st === 'run' && t.st !== 'run' && !fret) jouer('portes', { v: v * 0.7, x, sur }); if (e.st !== 'run' && t.st === 'run' && rail && Math.random() < 0.3) jouer(fret ? 'klaxon-lourd' : 'klaxon', { v: v * 0.5, x, sur });
  }
  /** Annonces de la gare regardée. */
  private quai(id: number, v: number) {
    if (this.dit > 0 || !libre() || !settings.vol.annonces) return; const s = this.g.sim, av = this.g.speed > 1 ? 75 : 24, r = this.g.region.id;
    for (const t of s.trains) {
      if ((t.st !== 'run' && t.st !== 'dwell' && t.st !== 'term') || t.dir > 1) continue; const e = this.vus.get(t.id), T = s.typeOf(t), p = s.path(t); if (!e || !p || T.fret) continue; const but = p.stops[p.stops.length - 1].st, nom = s.net.stations.get(but)?.name ?? '', dit = (L: Parameters<typeof annoncer>[1]) => { e.dit = id * 4 + (t.st === 'run' ? 0 : 1); this.dit = 13 + Math.random() * 9; void annoncer(r, L, 'quai', v).then((ok) => { if (!ok) this.dit = Math.min(this.dit, 3); }); };
      if (t.st === 'term') { // au terminus, le train attend l'heure de la ligne, puis part aussitôt
        const l = s.lines.get(t.line), d = t.dir as 0 | 1, dep = l ? l.next[d] - s.time : -1; if (e.dit !== id * 4 + 1 && but !== id && l?.active && p.stops[0].st === id && t.t <= l.next[d] && dep > 0 && dep < (this.g.speed > 1 ? 80 : 13) && !s.trains.some((o) => o.id < t.id && o.st === 'term' && o.line === t.line && o.dir === d)) return dit(['destination', { gare: nom }, 'part']); continue;
      }
      if (t.st === 'run') {
        if (e.dit === id * 4) continue; const i = p.stops[t.stop]?.st === id ? t.stop : -1; if (i > 0) { const d = stopFront(p, i, T.len) - t.s; if (d > 60 && d < t.v * av + 120 && but !== id) return dit(['destination', { gare: nom }, 'entre']); continue; }
        const k = p.els.findIndex((q, j) => q.t === 'p' && q.key === id && !p.stopEl.includes(j) && q.s0 > t.s && q.s0 - t.s < t.v * av); if (k >= 0 && t.v > 15) return dit(['passe']);
      } else if (e.dit !== id * 4 + 1 && but !== id && p.stops[t.stop - 1]?.st === id) { const dep = t.sched + p.dep[t.stop - 1] - s.time; if (t.st === 'dwell' && dep < (this.g.speed > 1 ? 40 : 12)) return dit(t.delay > 420 && Math.random() < 0.5 ? ['retard'] : ['destination', { gare: nom }, 'part']); }
    }
  }
  /** Intérieur du train : roulement, moteur, portes et voix de bord. */
  private bord(lent: boolean, voile: number, file: number) {
    const g = this.g, s = g.sim, q = s.trains.find((x) => x.id === g.bord), t = q && s.leader(q), p = t && s.path(t); if (!t || !p || t.st === 'depot') { for (const b of DEDANS) this.L[b].regler(0); this.moteur.regler(0, 0); return; }
    const T = s.typeOf(t), m = T.modes[0], C = s.cond?.id === t.id && s.cond.phase !== 'fin' ? s.cond : null, v = g.speed ? t.v : 0, r = lim(v / (T.v / 3.6)), W: Record<Dedans, number> = { 'bord-train': 0, 'bord-vitesse': 0, 'bord-metro': 0, 'bord-tram': 0 }, gv = m === 'rail' ? smooth(38, 62, v) : 0, f = v < 0.3 ? 0.06 : 0.16 + 0.7 * Math.sqrt(r);
    if (m === 'tram') W['bord-tram'] = f; else if (m === 'metro') W['bord-metro'] = f; else { W['bord-train'] = f * (1 - gv); W['bord-vitesse'] = f * gv; } const plein = g.vue === 'dehors' || g.vue === 'voie', k0 = plein ? 0.15 : 1; for (const b of DEDANS) this.L[b].regler(W[b] * k0 * voile * file, 0.84 + 0.3 * r);
    if (plein) { const id = s.lines.get(t.line)!.type, n1 = voixTrain(id, v); for (const b of PASSE) this.L[b].regler(b === n1 && v > 0.3 ? (0.15 + 0.7 * lim(v / (n1 === 'tram' ? 11 : n1 === 'grande-vitesse' ? 70 : 28))) * voile * file : 0, 0.82 + 0.32 * r); }
    if (!T.elec && !T.bi && !(plein && v > 0.3)) this.L.diesel.regler((C ? 0.35 : 0.18) * voile, 0.8 + 0.4 * r); const a = g.speed ? Math.max(0, C ? C.eff : t.a * 1.1) : 0; this.moteur.regler(v, v < 0.2 && !a ? 0 : (0.18 + a) * (C ? 1 : 0.55) * voile * (1 - 0.6 * r));
    const e = this.vu(t), ph = C ? C.phase : t.st, sur = 'trains' as const; if (ph !== this.phase) { if (this.phase && !T.fret) { if (C ? ph === 'echange' || (this.phase === 'pret' && ph === 'route') : (ph === 'dwell' || ph === 'term') && this.phase === 'run') jouer('portes', { v: 0.85, sur }); if (!C && ph === 'run' && lent && this.phase !== 'run') jouer('portes', { v: 0.7, sur }); } if (ph === 'run' || ph === 'route') e.dit = -1; this.phase = ph; }
    const inc = C?.inc && !C.inc.etat ? C.inc.t : 0; if (inc && inc !== this.inc) jouer('alerte', { v: 0.75 }); this.inc = inc;
    if (C && C.patine && !this.patine) jouer('metal', { v: 0.35, sur }); this.patine = !!C?.patine; if (C && C.urg !== this.urg) { if (C.urg) { jouer('alerte', { v: 0.9 }); jouer('freinage', { v: 0.8, sur }); } this.urg = C.urg; } if (!T.fret && m === 'rail' && lent && !e.frein && t.st === 'run' && t.a < -0.3 && t.v < 8 && t.v > 2.5) { e.frein = true; jouer('freinage', { v: 0.4, sur }); } if (t.v > 12) e.frein = false;
    if (T.fret || !lent || t.dir > 1 || voile < 1 || !libre()) return; const L = p.stops.length - 1, nom = s.net.stations.get(p.stops[t.stop]?.st)?.name ?? '', ici = (L0: Parameters<typeof annoncer>[1]) => { e.dit = t.stop; void annoncer(g.region.id, L0, 'bord', 1.3); };
    if (t.st === 'run' && e.dit !== t.stop) { const d = stopFront(p, t.stop, T.len) - t.s, tard = d < t.v * (g.speed > 1 && !C ? 90 : 38) + 60; if (tard && t.v > 4) ici(t.stop === L ? ['prochain', { gare: nom }, 'terminus'] : ['prochain', { gare: nom }]); else if (t.stop === 1 && t.s < 260 && t.v > 3 && m === 'rail' && this.dit < 0) { this.dit = 60; void annoncer(g.region.id, ['bienvenue'], 'bord', 1); } }
  }
}
