// Le poste de conduite : il tient le décor, la cabine et les caméras, et traduit la souris en gestes sur le pupitre.
import { conseil, famille, FAMILLES, panneaux, ruban, type Conduite, type Conseil } from '../../core/conduite';
import { angDiff } from '../../core/geo';
import { tr } from '../../core/langue';
import { stopFront } from '../../core/routing';
import type { Sim, Train } from '../../core/sim';
import { consigne, loin, type Consigne } from '../consigne';
import { hm } from '../parts';
import { settings } from '../settings';
import { Cabine, type Commande } from './cabine';
import type { Geste, Tableau } from './instruments';
import { BEAU, type Ciel } from './lumiere';
import { add, cross, dot, fois, hasard, lim, mix, norm, sub, type V3 } from './maille';
import { Monde, type Feu, type Oeil, type Reperes } from './monde';

/** Points de vue : dans la cabine, dehors autour du train, au bord de la voie, ou la carte vue de dessus. */
export type Camera3 = 'cabine' | 'dehors' | 'voie' | 'carte';
export const CAMERAS: { id: Camera3; nom: string }[] = [{ id: 'cabine', nom: tr`Cabine` }, { id: 'dehors', nom: tr`Extérieur` }, { id: 'voie', nom: tr`Bord de voie` }, { id: 'carte', nom: tr`Carte` }];
/** Nom de chaque commande, montré au survol. */
export const GESTES: Record<Geste, string> = { manette: tr`Manette : en avant pour tirer, en arrière pour freiner`, traction: tr`Traction`, frein: tr`Frein`, portes: tr`Portes`, klaxon: tr`Avertisseur`, radio: tr`Radio du régulateur`, urgence: tr`Arrêt d’urgence`, veille: tr`Veille`, essuie: tr`Essuie-glaces` };
const SITE: Record<string, number> = { tram: -0.17, metro: -0.15, regional: -0.155, tgv: -0.145, loco: -0.15 };

export class Poste {
  private m: Monde | null = null; cab: Cabine | null = null; cam: Camera3 = 'cabine'; pret = 0; T: Tableau | null = null; conseil: Conseil | null = null; dit: Consigne | null = null; vise: Commande | null = null; essuie: boolean | null = null; panne = '';
  private lac = 0; private site = 0; private champ = 0.94; private orbite = { a: 2.75, h: 0.24, d: 62 }; private cap = NaN; private tete: V3 = [0, 0, 0]; private fixe: { p: V3; id: number } | null = null; private id = 0; private calc = 0; private rep: Reperes | null = null; private bandes: { s: number; v: number }[] = []; private ciel: Ciel = { ...BEAU }; private neuf = true; private finesse = 1; private ombres = true; private lent = 0; private vif = 0; private tient: { g: Geste | 'tete' | 'orbite'; x: number; y: number; c: number } | null = null; private cf = 0; private cg = 5; private t = 0;
  constructor(readonly sim: Sim) {}
  /** Le décor n'est construit que si on le regarde. */
  get monde(): Monde { return (this.m ??= new Monde(this.sim)); }
  get perdu() { return !!this.m?.perdu; }
  fermer() { this.cab?.fermer(); if (this.m && !this.m.perdu) this.m.fermer(); this.m = null; }
  /** Remet la tête droite et la caméra extérieure derrière le train. */
  recentrer() { this.lac = this.site = 0; this.champ = 0.94; this.orbite = { a: 2.75, h: 0.24, d: 62 }; }

  // ───────── Ce que montre le pupitre ─────────
  /** Recalcule conseils, repères et consigne, une dizaine de fois par seconde. */
  private calculer(t: Train, C: Conduite | null) {
    const s = this.sim, p = s.path(t)!, T = s.typeOf(t), va = (x: number) => s.permis(t, x), end = stopFront(p, t.stop, T.len), faux = C ?? ({ niveau: 'normal', phase: t.st === 'run' ? 'route' : 'echange', ferme: t.st === 'run' && t.ma < end - 2 ? t.ma : null, repere: end, inc: null } as unknown as Conduite), q = (C ?? faux).inc;
    const k = this.conseil = conseil(faux, T, p, t, va, s.adherence); this.dit = C ? consigne(s, t, C, k) : null;
    const F = q?.k === 'signal' && q.etat === 0 && (faux.ferme === null || q.s < faux.ferme) ? q.s : faux.ferme, L = p.els.filter((e) => e.t === 'b' && e.s0 > t.s - 8 && e.s0 < t.s + 2600).map((e) => e.s0); if (F !== null && !L.some((x) => Math.abs(x - F) < 12)) L.push(F); L.sort((a, b) => a - b); const feux: Feu[] = [], i = F === null ? -1 : L.findIndex((x) => Math.abs(x - F) < 12);
    L.forEach((x, j) => { if (i >= 0 && j > i + 1) return; feux.push({ s: x, c: q?.k === 'signal' && Math.abs(x - q.s) < 12 ? 'eteint' : j === i ? 'rouge' : j === i - 1 ? 'jaune' : i >= 0 && j > i ? 'rouge' : 'vert' }); });
    if (this.calc % 6 === 0) this.bandes = panneaux(p, t.s - 40, 2400, va); const aide = C?.niveau === 'facile', route = faux.phase === 'route';
    this.rep = { feux, limites: this.bandes, frein: aide && k.zone && route ? k.zone : null, arret: C && C.niveau !== 'expert' && route ? end : null, bete: q?.k === 'animal' ? { s: q.s, d: q.etat ? (s.time - q.appel) * 1.8 : 0 } : null, chantier: q?.k === 'travaux' ? { a: q.s, b: q.fin } : null };
  }
  private tableau(t: Train, C: Conduite | null, dt: number): Tableau {
    const s = this.sim, p = s.path(t)!, T = s.typeOf(t), F = famille(T), end = stopFront(p, t.stop, T.len), eff = C ? C.eff : lim(t.a / T.a, -1, 1), urg = !!C && (C.urg !== '' || C.secours), D = Math.max(F === 'tram' || F === 'metro' ? 500 : 1500, Math.min(9000, t.v * 95 + (F === 'tram' || F === 'metro' ? 300 : 1200))), ph = C?.phase ?? (t.st === 'run' ? 'route' : 'echange'), prevu = ph === 'attente' || t.st === 'term' ? s.lines.get(t.line)!.next[(t.dir & 1) as 0 | 1] : t.sched, dep = prevu + p.dep[Math.max(0, t.stop - 1)];
    const cf = urg ? 3.8 : Math.max(0, -eff) * 3.6, cg = urg ? 0.4 : 5 - Math.max(0, -eff) * 1.5; this.cf += (cf - this.cf) * (1 - Math.exp(-dt * 2)); this.cg += (cg - this.cg) * (1 - Math.exp(-dt * 1.6)); const k = this.conseil, va = s.permis(t) * 3.6, quai = ph === 'echange' || ph === 'attente' || ph === 'pret' || ph === 'fin', but = C?.ferme != null ? C.ferme - 12 - t.s : end - t.s;
    return { F, niveau: C?.niveau ?? 'normal', v: t.v * 3.6, va, vc: C?.niveau === 'facile' && k ? Math.min(va, k.v * 3.6) : null, max: T.v, cmd: C ? (C.secours ? -1 : C.cmd) : eff, eff, R: ruban(C ?? ({ ferme: null, inc: null } as unknown as Conduite), p, t.s, D, (x) => s.permis(t, x)), D, top: T.v / 3.6, but, frein: T.b * s.adherence * 0.6, adh: s.adherence, heure: hm(s.time), suite: p.stops.slice(Math.max(0, t.stop - 1), t.stop + 4).map((q, i) => { const j = Math.max(0, t.stop - 1) + i; return { nom: s.net.stations.get(q.st)?.name ?? '', h: hm(prevu + (j ? p.arr[j] : p.dep[0])), ici: j === (quai ? t.stop - 1 : t.stop) }; }), retard: quai ? Math.max(0, s.time - dep) : Math.max(0, t.delay, s.time - t.sched - p.arr[t.stop]), arret: s.net.stations.get(p.stops[t.stop]?.st)?.name ?? '', dist: loin(end - t.s), portes: quai && !(C?.inc?.k === 'porte'), cf: this.cf, cg: this.cg, urg, auto: !!C?.auto, patine: !!C?.patine, trop: !!C?.trop, ferme: !!C && C.ferme !== null, veille: C && C.niveau === 'expert' ? Math.max(0, C.veille - 50) : 0, pret: ph === 'pret' || ph === 'quai', essuie: this.essuie ?? (this.ciel.pluie > 0.05 || this.ciel.neige > 0.05), appel: C?.inc?.k === 'signal' && C.inc.etat === 0, confort: C?.confort ?? 100, nuit: s.hour < 5.5 || s.hour > 20.8 ? 1 : 0, clig: this.t % 0.9 < 0.5 };
  }
  /** Temps qu'il fait : suit les événements du réseau, avec un fondu, et du brouillard certains matins. */
  private meteo(dt: number) {
    const s = this.sim, k = s.temps?.k ?? s.events.find((e) => e.on && (e.k === 'pluie' || e.k === 'neige' || e.k === 'tempete' || e.k === 'canicule'))?.k ?? '', z = hasard(s.day, 91), brume = k === 'brouillard' ? 0.75 : !s.temps && z < 0.14 && s.hour < 10 ? 0.55 * lim(10 - s.hour) : 0, C: Ciel = { pluie: k === 'pluie' ? 0.7 : k === 'tempete' ? 1 : 0, neige: k === 'neige' ? 0.85 : 0, brouillard: brume, nuages: k === 'pluie' || k === 'neige' || k === 'tempete' ? 1 : k === 'canicule' ? 0.05 : 0.15 + 0.6 * hasard(s.day, Math.floor(s.hour / 6), 17), vent: k === 'tempete' ? 1 : 0.2 }, f = this.neuf ? 1 : 1 - Math.exp(-dt * 0.25); for (const q of Object.keys(C) as (keyof Ciel)[]) this.ciel[q] = mix(this.ciel[q], C[q], f); this.neuf = false;
  }

  // ───────── Images ─────────
  /** Dessine l'image. Renvoie faux quand il faut montrer la carte à la place. */
  image(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number, t: Train, C: Conduite | null, dt: number, horloge: number, avance: number): boolean {
    this.t = horloge; const s = this.sim, p = s.path(t); if (!p || this.perdu) return false; const Ty = s.typeOf(t), F = famille(Ty); if (t.id !== this.id) { this.id = t.id; this.cap = NaN; this.fixe = null; this.calc = 0; }
    if (this.calc++ % 4 === 0 || !this.conseil) this.calculer(t, C); this.meteo(dt); const T = (this.T = this.tableau(t, C, dt)); if (this.cam === 'carte') return false; const M = this.monde, dedans = this.cam === 'cabine' && t.dir < 4; let oeil: Oeil, A: Float32Array | null = null; const an = settings.anim;
    if (this.cam === 'cabine') {
      if (!this.cab || this.cab.F !== F) { this.cab?.fermer(); this.cab = new Cabine(M.contexte, F); } const f = FAMILLES[F], q = M.point(t, f.recul); if (!q) return false; this.cap = Number.isNaN(this.cap) ? q.a : this.cap + angDiff(q.a, this.cap) * (1 - Math.exp(-dt * (4 + t.v * 0.3))); const pe = Math.atan(q.pente), av: V3 = [Math.cos(this.cap) * Math.cos(pe), Math.sin(this.cap) * Math.cos(pe), Math.sin(pe)], dr: V3 = [Math.sin(this.cap), -Math.cos(this.cap), 0], ha = cross(dr, av); A = new Float32Array([...dr, ...av, ...ha]);
      // la tête suit les à-coups et les vibrations de la voie
      const v = t.v, b = an ? Math.min(1, v / 40) : 0, h = this.t, tr2: V3 = [Math.sin(h * 7.3) * 0.0022 * b, an ? lim(-t.a * 0.02, -0.03, 0.03) : 0, Math.sin(h * 11.7 + 1) * 0.0026 * b + Math.sin(h * 23.1) * 0.0012 * b]; this.tete = this.tete.map((x, i) => x + (tr2[i] - x) * (1 - Math.exp(-dt * 8))) as V3;
      const si = SITE[F] + this.site, d: V3 = [Math.sin(this.lac) * Math.cos(si), Math.cos(this.lac) * Math.cos(si), Math.sin(si)], W3 = (u: V3): V3 => add(add(fois(dr, u[0]), fois(av, u[1])), fois(ha, u[2])); oeil = { p: add(add(q.p, [0, 0, f.oeil]), W3(this.tete)), a: W3(d), champ: this.champ };
    } else if (this.cam === 'dehors') {
      const q = M.point(t, Math.min(Ty.len * 0.5, 26)); if (!q) return false; this.cap = Number.isNaN(this.cap) ? q.a : this.cap + angDiff(q.a, this.cap) * (1 - Math.exp(-dt * 1.8)); const O = this.orbite, a = this.cap + O.a, d: V3 = [Math.cos(a) * Math.cos(O.h), Math.sin(a) * Math.cos(O.h), Math.sin(O.h)], c = add(q.p, [0, 0, 1.8]), r = add(c, fois(d, O.d)); if (q.tun) { r[2] = Math.max(r[2], c[2] + O.d * 0.5); } r[2] = Math.max(1, r[2]); const ax = norm(sub(c, r)); oeil = { p: r, a: C ? norm([ax[0], ax[1], ax[2] - 0.13]) : ax, champ: 0.8 };
    } else {
      const q = M.point(t, Math.min(Ty.len * 0.5, 30)); if (!q) return false; const f = this.fixe, loinD = f ? Math.hypot(f.p[0] - q.p[0], f.p[1] - q.p[1]) : 1e9; if (!f || f.id !== t.id || (loinD > 150 + t.v * 3 && dot(sub(f.p, q.p), [Math.cos(q.a), Math.sin(q.a), 0]) < 0) || loinD > 900) { let z = q; const r0 = Math.max(30, t.v * 6), pas = Ty.modes[0] === 'tram' ? 36 : 54; for (let r = r0, m = 1e9; r < r0 + pas; r += 3) { const w = M.point(t, -r); if (!w) break; const k = Math.abs((w.u % pas) - pas / 2); if (k < m) { m = k; z = w; } } const c = hasard(Math.round(t.s), t.id) > 0.5 ? 1 : -1, e = Ty.modes[0] === 'rail' ? 7.5 : 5.5; this.fixe = { id: t.id, p: [z.p[0] + Math.sin(z.a) * e * c, z.p[1] - Math.cos(z.a) * e * c, z.p[2] + 1.9 + 2.5 * hasard(Math.round(t.s), 3)] }; } const P = this.fixe!.p, v = sub(add(q.p, [0, 0, 1.7]), P), l = Math.hypot(...v); oeil = { p: P, a: norm(v), champ: lim(28 / l, 0.16, 1.05) };
    }
    const pret = M.batir(oeil.p[0], oeil.p[1], oeil.a[0], oeil.a[1], this.pret < 1 ? 45 : avance > 4 ? 9 : 4); if (this.pret < 1) { this.pret = M.reste ? Math.max(this.pret, Math.min(0.99, pret)) : 1; if (this.pret < 0.97) return true; this.pret = 1; }
    this.regler(dt); const cab = dedans ? this.cab : null, haut = settings.rendu === 'leger' ? 0.6 : 1;
    M.image(ctx, W, H, dpr, { oeil, heure: s.hour, ciel: this.ciel, t: horloge, conduit: t.id, dedans, reperes: this.rep, bouge: avance > 0, finesse: Math.min(haut, this.finesse), maxi: settings.rendu === 'leger' || !this.ombres ? 0 : 1, percee: this.cam === 'dehors' ? this.orbite.d : this.cam === 'voie' ? 60 : 0, coupe: this.cam === 'dehors' && !!M.point(t, Math.min(Ty.len * 0.5, 26))?.tun }, cab && A ? (q) => cab.dessiner(q.g, q.P, q.regler, q.J, { A: A!, V: q.V, champ: q.champ, asp: q.asp, regard: [this.lac, SITE[F] + this.site], tete: this.tete, T, t: horloge, dt, pluie: this.ciel.pluie, neige: this.ciel.neige }) : undefined);
    if (cab) this.anneaux(ctx, W, H); return true;
  }
  /** Ralentit la finesse de l'image quand l'ordinateur ne suit pas, et la rend quand il a de la marge. */
  private regler(dt: number) { if (settings.rendu !== 'auto') { this.finesse = 1; this.ombres = true; return; } if (dt > 0.026) { this.lent += dt; this.vif = 0; } else if (dt < 0.0185) { this.vif += dt; this.lent = Math.max(0, this.lent - dt * 2); } if (this.lent > 1.6) { this.lent = 0; if (this.finesse > 0.75) this.finesse = 0.75; else if (this.ombres) this.ombres = false; else this.finesse = Math.max(0.5, this.finesse - 0.1); } if (this.vif > 25) { this.vif = 0; if (this.finesse < 0.75) this.finesse += 0.1; } }
  /** Cerne la commande à utiliser, et celle sous la souris. */
  private anneaux(c: CanvasRenderingContext2D, W: number, H: number) {
    const cab = this.cab!, g = this.dit?.g, T = this.T!; if (!this.tient) for (const q of cab.commandes) { const oui = this.sim.cond && (g === 'tirer' ? q.g === 'manette' || q.g === 'traction' : g === 'freiner' ? q.g === 'manette' || q.g === 'frein' : q.g === g), vu = this.vise === q; if (!oui && !vu) continue; const z = cab.place(q); if (!z) continue; const x = z.x * W, y = z.y * H, r = z.r * H * (q.m !== undefined ? 0.62 : 1) * (oui && settings.anim ? 1 + 0.08 * Math.sin(this.t * 6) : 1); c.beginPath(); c.arc(x, y, r, 0, 7); c.lineWidth = 3; c.strokeStyle = oui ? '#ffc233' : '#ffffffb0'; c.stroke(); if (oui && (g === 'tirer' || g === 'freiner')) { const s = g === 'tirer' ? -1 : 1, Y = y + s * (r + 12); c.fillStyle = '#ffc233'; c.beginPath(); c.moveTo(x, Y + s * 12); c.lineTo(x - 11, Y); c.lineTo(x + 11, Y); c.fill(); } } void T;
  }

  // ───────── Souris ─────────
  private sous(x: number, y: number, W: number, H: number): Commande | null { if (this.cam !== 'cabine' || !this.cab) return null; let b: Commande | null = null, bd = 1e9; for (const q of this.cab.commandes) { const z = this.cab.place(q); if (!z) continue; const d = Math.hypot(z.x * W - x, z.y * H - y), r = Math.max(20, z.r * H); if (d < r && d / r < bd) { bd = d / r; b = q; } } return b; }
  /** Appui : renvoie le bouton pressé, s'il y en a un. Les manettes se tirent, le reste de l'image fait tourner la tête. */
  appuyer(x: number, y: number, W: number, H: number, droit: boolean): Geste | null {
    const C = this.sim.cond, q = droit || !C ? null : this.sous(x, y, W, H); if (q && (q.g === 'manette' || q.g === 'traction' || q.g === 'frein')) { this.tient = { g: q.g, x, y, c: C!.cmd }; return null; } if (q) return q.g; this.tient = { g: this.cam === 'cabine' ? 'tete' : 'orbite', x, y, c: 0 }; return null;
  }
  bouger(x: number, y: number, W: number, H: number): string {
    const q = this.tient; if (!q) { this.vise = this.sim.cond ? this.sous(x, y, W, H) : null; return this.vise ? 'pointer' : 'grab'; }
    if (q.g === 'tete') { this.lac = lim(this.lac - ((x - q.x) / H) * 1.1, -1.9, 1.9); this.site = lim(this.site + ((y - q.y) / H) * 0.9, -0.65, 0.5); q.x = x; q.y = y; } else if (q.g === 'orbite') { this.orbite.a -= ((x - q.x) / H) * 2.6; this.orbite.h = lim(this.orbite.h + ((y - q.y) / H) * 1.8, 0.02, 1.35); q.x = x; q.y = y; }
    else { const d = (q.y - y) / (H * 0.17); let c = q.c + d; if (q.g === 'traction') c = Math.max(0, c); else if (q.g === 'frein') c = Math.min(0, q.c - Math.abs(d) * Math.sign(-d || 1) * 1); if (q.g !== 'manette' && Math.sign(q.c) * (q.g === 'traction' ? 1 : -1) < 0) q.c = 0; this.sim.manier(Math.abs(c) < 0.06 ? 0 : c); } return 'grabbing';
  }
  lacher() { this.tient = null; }
  molette(dy: number) { if (this.cam === 'cabine') this.champ = lim(this.champ * Math.exp(dy * 0.0008), 0.42, 1.25); else this.orbite.d = lim(this.orbite.d * Math.exp(dy * 0.0013), 12, 420); }
}
