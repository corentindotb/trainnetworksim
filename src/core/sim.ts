// Simulation : trains, dépôts, réservations, horaires, voyageurs, finances.
import { tr } from './langue';
import { avancer, manque, PREMIER, refus, type Carriere, type Etape } from './carriere';
import { clore, type Contrat } from './contrats';
import { APRES, AVANT, bilan, piloter, prendre, type Conduite, type Niveau } from './conduite';
import { appeler, coince, limite, retenu, suivre } from './incidents';
import { juger, type Defi, type Partie } from './defis';
import { budget, canCouple, coupled, DEBUT, DEPOT, DIFFS, GOODS, KINDS, slotsOf, STATION, TRAIN, UM_GAP, type Difficulty, type Good, type Livery, type TrainType } from './catalog';
import { evolve, flowsOf, haul, reach, sitesOf, type Flow, type Site } from './fret';
import { depotDays, handover, shut, stationDays, trackDays, upgradeDays, type Work, partiel } from './chantier';
import { amenage, attrait, ESC, entretien, gene, jauge, loyers, NU, PARK, plafond, PORTEE, prix, VISE, type Amenage, type Poste } from './gares';
import { CARNET, ligne, type Carnet } from './records';
import { Demand, profile, type Assignment, type Service, type StationInfo } from './demand';
import { draw, WEATHER, type GameEvent } from './events';
import { periode, prevoir, type Plus, type Renfort } from './renfort';
import { at as atEdge, hyp } from './geo';
import { blockCount, laneAt, lanesOf, LINK_MAX, MAX_TRACKS, Network, Terrain, type DepotPlan, type Layout, type Plan, type Reshape, type Station, type TEdge } from './network';
import type { Mode, Region } from './region';
import { price, TARIF, type Tarif } from './tarif';
import { growth } from './ville';
import { buildPath, depotPath, drive, retime, reversePath, stopFront, vmaxAt, type El, type Env, type Path } from './routing';

export const MONTH = 30; // dans les comptes, un jour de jeu en vaut trente ; à l'écran, tout se compte en jours
/** Service d'une ligne : le premier dessert tout, les suivants sautent des arrêts. n : départs par cycle. */
export interface Svc { name: string; skip: number[]; n: number }
export const OMNIBUS = (): Svc => ({ name: tr`Omnibus`, skip: [], n: 1 });
/** Ordre des départs : les services sont mêlés aussi régulièrement que possible. */
export function pattern(sv: Svc[]): number[] { const N = sv.reduce((a, q) => a + q.n, 0), c = sv.map(() => 0), o: number[] = []; for (let i = 0; i < N; i++) { let b = 0; sv.forEach((q, k) => { c[k] += q.n; if (c[k] > c[b]) b = k; }); c[b] -= N; o.push(b); } return o.length ? o : [0]; }
/** Voies suivies quand il y en a plusieurs par sens : au choix du régulateur, au milieu, ou à l'extérieur. */
export type Voie = 'auto' | 'int' | 'ext';
export interface Line {
  id: number; name: string; color: string; stops: number[]; type: string; fleet: number;
  peak: number; off: number; eve: number; start: number; end: number; // min, min, min, h, h
  min: [number, number]; // minute de départ à chaque terminus (option « horaires précis »)
  depot: number; dep: number; // dépôt choisi (0 : automatique), dépôt utilisé
  sv: Svc[]; k: [number, number]; um: [number, number]; voie: Voie; quais: Record<number, [number[] | null, number[] | null]>; // services, rang du prochain départ, rames par train en pointe et hors pointe, voies à quai réservées par gare et par sens
  eff: number[]; soon: number; shut: boolean; tar: number; // arrêts ouverts, date d'ouverture du parcours complet (0 : tout est ouvert), ligne en attente de travaux, coefficient de prix
  active: boolean; next: [number, number]; error: string | null; liv?: Livery | null; // liv : livrée propre à la ligne
  delay: number; trips: number; late: number; cancelled: number; pax: number; paxY: number; load: number; rev: number; revY: number; cost: number; costY: number; tripsY: number; lateY: number;
}
interface Hold { t: 'b' | 'n' | 'p' | 'l'; key: number; end: number; idx: number; dir?: number }
/** Passage à un nœud, de la section a à la section b ; xa et xb : positions latérales dans le sens de la marche. */
interface Move { t: number; a: number; xa: number; b: number; xb: number }
interface Load { to: number; fin: number; n: number; pr: number; ev?: number } // pr : reste à payer par voyageur (€)
/** Voie à quai attribuée : k voie, s abscisse de la gare, g sens par rapport à l'axe de la gare, dv voie déviée. */
export interface Quai { st: number; k: number; s: number; g: 1 | -1; end: number; dv: boolean }
/** Voie suivie sur un tronçon : g rang du tronçon, e section, k voie, n nombre de voies de la section. */
export interface Lane { g: number; e: number; k: number; n: number }
/** dir : 0 et 1 en ligne, 2 et 3 du dépôt vers chaque terminus, 4 et 5 pour y rentrer. */
export interface Train {
  id: number; line: number; dir: number; st: 'depot' | 'term' | 'run' | 'dwell' | 'um'; s: number; v: number; a: number; stop: number; // prochain arrêt
  t: number; sched: number; delay: number; wait: number; why: string; load: Load[]; pax: number; holds: Hold[]; ri: number; ma: number; cars: number;
  vq: Quai[]; ln: Lane[]; wear: number; km: number; brk: number; limp: boolean; rep: number; um: number[]; sv: number; let: number; ta?: number; mv?: number; on?: number; // ta, mv, on : dernière arrivée à quai, descentes et montées ; um : rames accouplées derrière celle-ci ; sv : service assuré ; let : début d'une attente pour se laisser doubler ; usure, km, fin de panne, marche dégradée, fin de révision
}
export type LinePaths = [Path, Path, Path | null, Path | null, Path | null, Path | null];
interface Queue { to: number; fin: number; n: number; t: number; pr: number; nx?: number; ev?: number } // nx : ligne de nuit attendue ; ev : événement qui le fait voyager
/** Voyageurs d'un train de nuit entre deux gares : n par soir, td heure de départ (s). */
export interface Nuit { line: number; dir: 0 | 1; a: number; b: number; n: number; td: number; pr: number }
export interface StStat { waiting: Queue[]; n: number; day: number; prev: number; lost: number }
export interface Alert { t: number; text: string; x?: number; y?: number; key: string }
export interface Options { horaires: boolean; usure: boolean; evenements: boolean; chantiers: boolean; villes: boolean; contrats: boolean }
export const NO_OPT: Options = { horaires: false, usure: false, evenements: false, chantiers: false, villes: true, contrats: true };
export interface Departure { t: number; line: Line; dest: string; delay: number; state: 'quai' | 'approche' | 'prevu'; voie: string | null; train: number; sv: string }
/** Ligne passant par une gare, dans un sens donné ; une seule entrée au terminus. pref : position latérale de sa voie directe. */
export interface Usager { l: Line; d: 0 | 1; term: boolean; stop: boolean; pref: number; dest: string }
export type Cat = 'billets' | 'fret' | 'subventions' | 'contrats' | 'loyers' | 'trains' | 'infra' | 'gares' | 'interets' | 'travaux' | 'materiel';
export type Ledger = Record<Cat, number>;
const emptyLedger = (): Ledger => ({ billets: 0, fret: 0, subventions: 0, contrats: 0, loyers: 0, trains: 0, infra: 0, gares: 0, interets: 0, travaux: 0, materiel: 0 });
export type Upgrade = 'voie' | 'elec' | 'sig';
export interface DayStat { day: number; pax: number; money: number; led: Ledger; punct: number }

/** Portique, grues et voies de cour d'un terminal de fret (€). */
export const GANTRY = 5e6;
const CROSS = tr`croisement sur voie unique`, PLEIN = '\u2060', quai = (n: string) => PLEIN + tr`quai occupé à ${n}`; // PLEIN : marque invisible, le même motif dans toutes les langues
/** Sens de circulation : l'Alsace roule à droite, le reste du réseau ferré à gauche ; tramways et métros à droite. */
export const runsRight = (region: string, mode: Mode) => mode !== 'rail' || region === 'strasbourg' || region === 'mulhouse';
const poisson = (l: number) => { if (l > 30) { const u = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random()); return Math.max(0, Math.round(l + Math.sqrt(l) * u)); } let k = 0, p = Math.random(); const e = Math.exp(-l); while (p > e) { k++; p *= Math.random(); } return k; };
const last = <T,>(a: T[]) => a[a.length - 1];

export class Sim {
  readonly terrain: Terrain; net: Network; demand: Demand; diff: Difficulty; opt: Options;
  lines = new Map<number, Line>(); trains: Train[] = []; paths = new Map<number, LinePaths>();
  time = 5.5 * 3600; money: number; debt = 0; tarif: Tarif; flow = new Map<number, [number, number]>(); grow: number[]; day = 0; paxDay = 0; paxPrev = 0; over = false; red = 0; liv: Livery | null = null;
  led = emptyLedger(); hist: DayStat[] = []; alerts: Alert[] = []; stats = new Map<number, StStat>(); events: GameEvent[] = [];
  readonly sites: Site[]; cargo: Flow[]; fretDay = 0; fretPrev = 0; defi: Partie | null = null; contrats: Contrat[] = []; // sites industriels, flux de marchandises, tonnes livrées
  cond: Conduite | null = null; carnet: Carnet = CARNET(); car: Carriere | null = null; // train conduit par le joueur ; ce que chaque modèle a fait
  nuits: Nuit[] = []; asg: Assignment | null = null; dirty = true; undo: { net: any; cost: number; rev: number; label: string }[] = [];
  private occ = new Map<number, number>(); private nocc = new Map<number, Move[]>(); private pocc = new Map<number, { t: number; out: number; k: number }[]>(); private lock = new Map<number, { dir: number; n: number }>();
  private claims = new Map<number, { t: number; dir: number; since: number; seen: number }>();
  private id = 1; private spawnAt = 0; private asgAt = 0; private manageAt = 0; private nextEv = 0; private byId = new Map<number, Train>();
  onGameOver?: () => void; onDefi?: () => void; onEtape?: (e: Etape[]) => void; // onDefi : le défi vient de se terminer
  /** Répond à une offre : signer engage à tenir le délai, refuser la fait disparaître. */
  repondre(id: number, oui: boolean) { const c = this.contrats.find((q) => q.id === id && q.etat === 'offre'); if (!c) return; if (oui) { c.etat = 'signe'; c.fin = this.day + c.mois; } else this.contrats = this.contrats.filter((q) => q !== c); }

  constructor(readonly region: Region, diff: string, real: boolean, saved?: any, opt: Options = NO_OPT, defi?: Defi) {
    this.terrain = new Terrain(region); this.demand = new Demand(region); this.diff = budget([...DIFFS, DEBUT].find((d) => d.id === diff)!, region.grand, real); this.money = this.diff.money; this.opt = { ...opt };
    this.grow = region.zones.map(() => 1); const c = region.places.find((p) => region.name.startsWith(p[0]) && p[3] < 2); this.tarif = TARIF(c?.[1], c?.[2]); if (region.grand) Object.assign(this.tarif, { base: 6, km: 0.115, abo: 0.75, r: [90000, 220000, 380000] });
    this.sites = sitesOf(region); this.cargo = flowsOf(this.sites);
    this.net = new Network(this.terrain); this.nextEv = this.time + 20 * 3600;
    if (saved) this.load(saved); else { if (real) this.net.importReal(region); this.net.touch(); if (defi) { this.defi = { id: defi.id, got: [null, null, null], fin: null, vu: false }; this.money = defi.money; } }
  }
  get hour() { return (this.time / 3600) % 24; }
  newId() { return this.id++; }

  // ───────── Argent ─────────
  afford(c: number) { return this.diff.infinite || this.money >= c; }
  /** Part à la charge de la compagnie après subvention d'investissement. */
  net_(c: number) { return c * (1 - this.diff.grant); }
  private book(cat: Cat, v: number) { this.led[cat] += v; if (!this.diff.infinite) this.money += v; }
  borrow(v: number) { if (v > 0) v = Math.min(v, this.diff.loan - this.debt); else v = -Math.min(-v, this.debt, Math.max(0, this.money)); this.debt += v; this.money += v; }

  /** Mode carrière : licences de la compagnie, et voies existantes rachetées à bas prix. */
  engager(c: Carriere) { this.car = c; this.terrain.rachat = true; }

  // ───────── Construction ─────────
  private snapshot(label: string) { this.undo.push({ net: this.net.toJSON(), cost: 0, rev: 0, label }); if (this.undo.length > 12) this.undo.shift(); }
  private commit(cost: number, cat: Cat = 'travaux') { this.book(cat, -cost); const u = this.undo[this.undo.length - 1]; if (u) u.cost = cost; this.changed(); }
  undoLast(): string | null {
    const u = this.undo.pop(); if (!u) return null; this.net = Network.from(this.terrain, u.net); this.book('travaux', u.cost);
    for (const l of this.lines.values()) l.stops = l.stops.filter((s) => this.net.stations.has(s)); this.changed(); return u.label;
  }
  buildTrack(p: Plan): string | null {
    if (p.error || !p.runs.length) return p.error ?? tr`Tracé vide`; const non = refus(manque(this.car, { voie: p.opts.kind })); if (non) return non; const c = this.net_(p.cost); if (!this.afford(c)) return tr`Fonds insuffisants`;
    this.snapshot(tr`voie##annulé`); const E = this.net.build(p); if (this.opt.chantiers) { const w = this.site('neuf', trackDays(E)); for (const e of E) e.wip = { ...w }; } this.commit(c); return null;
  }
  reshape(r: Reshape): string | null {
    if (r.error) return r.error; const c = this.net_(r.cost); if (!this.afford(c)) return tr`Fonds insuffisants`; this.snapshot(tr`retouche de voie`); this.net.applyReshape(r); const e = this.net.edges.get(r.id)!; if (this.opt.chantiers && !e.wip) e.wip = this.site('trace', upgradeDays([e], 'trace')); this.commit(c); return null;
  }
  buildStation(a: import('./network').Anchor, mode: Station['mode'], platforms: number, len: number, deep = false, site?: number): Station | string {
    if (a.snap?.t === 'node' && this.net.nodes.get(a.snap.id)!.st) return tr`Il y a déjà une gare ici`; const non = refus(manque(this.car, { mode, fret: site !== undefined })); if (non) return non;
    const S = site === undefined ? null : this.sites[site]; if (!a.snap && !deep && this.terrain.isWater(a.x, a.y)) return tr`Impossible de construire sur l’eau`; if (S && hyp(S.x - a.x, S.y - a.y) > reach(S)) return tr`Trop loin de ${S.name}`; const under = !S && (this.net.deepAt(a) ?? deep), c = this.net_(this.net.stationCost(mode, platforms, len, a.x, a.y, under) + (S ? GANTRY : 0)); if (!this.afford(c)) return tr`Fonds insuffisants`;
    this.snapshot(tr`gare##annulé`); const s = this.net.addStation(a, mode, platforms, len, under); if (S) { s.site = S.id; const N = new Set([...this.net.stations.values()].map((q) => q.name)), n0 = tr`Terminal ${S.name}`.slice(0, 40); let n = n0; for (let i = 2; N.has(n); i++) n = `${n0.slice(0, 37)} ${i}`; s.name = n; } if (this.opt.chantiers) s.wip = this.site('neuf', stationDays(mode, platforms, under)); this.commit(c); return s;
  }
  /** Aménage un passage à pied entre deux gares voisines, ou le retire. */
  link(a: number, b: number): string | null {
    if (this.net.linked(a, b)) { this.snapshot(tr`passage##annulé`); this.net.links = this.net.links.filter((l) => !((l.a === a && l.b === b) || (l.a === b && l.b === a))); this.commit(0); return null; }
    if (this.net.gap(a, b) > LINK_MAX) return tr`Ces gares sont trop loin l’une de l’autre`; const c = this.net_(this.net.linkCost(a, b)); if (!this.afford(c)) return tr`Fonds insuffisants`; this.snapshot(tr`passage##annulé`); this.net.links.push({ a, b }); this.commit(c); return null;
  }
  buildDepot(p: DepotPlan, slots: number, bays: number, free = false): Station | string {
    if (p.error) return p.error; const non = refus(manque(this.car, { mode: p.mode })); if (non) return non; const c = free ? 0 : this.net_(p.cost); if (!this.afford(c)) return tr`Fonds insuffisants`;
    this.snapshot(tr`dépôt`); const s = this.net.addDepot(p, slots, bays); if (this.opt.chantiers && !free) { s.wip = this.site('neuf', depotDays(slots)); for (const i of this.net.adj.get(s.node)!) for (const j of [i, ...(this.net.adj.get(this.net.edges.get(i)!.a) ?? [])]) { const e = this.net.edges.get(j)!; if (e.spur) e.wip = { ...s.wip }; } } this.commit(c); return s;
  }
  upgradeStation(id: number, platforms: number, len: number): string | null {
    const s = this.net.stations.get(id)!, S = STATION[s.mode], d = this.platCost(id) * (platforms * len - s.platforms * s.len) / S.len, c = this.net_(Math.max(0, d) * 1e6);
    if (s.wip) return tr`Un chantier est déjà en cours ici`; if (!this.afford(c)) return tr`Fonds insuffisants`; this.snapshot(tr`gare##annulé`);
    if (this.opt.chantiers && d > 0) s.wip = { ...this.site('quais', stationDays(s.mode, Math.max(1, platforms - s.platforms), this.net.layout(s).under) * 0.8), p: platforms, len }; else { s.platforms = platforms; s.len = len; } this.net.touch(); this.commit(c); return null;
  }
  /** Prix d'une voie à quai de plus, en M€ pour la longueur de base. */
  platCost(id: number) { const s = this.net.stations.get(id)!, S = STATION[s.mode]; return this.net.layout(s).under ? S.under[1] : S.plat; }
  upgradeDepot(id: number, slots: number, bays: number): string | null {
    const s = this.net.stations.get(id)!, D = DEPOT[s.mode], used = this.depotUse(id).used; if (slots < used) return tr`${used} places sont occupées`;
    const c = this.net_(Math.max(0, (slots - s.depot!) * D.slot + (bays - (s.bays ?? 0)) * D.bay) * 1e6); if (s.wip) return tr`Un chantier est déjà en cours ici`; if (!this.afford(c)) return tr`Fonds insuffisants`; this.snapshot(tr`dépôt`); if (this.opt.chantiers && c > 0) s.wip = { ...this.site('quais', depotDays(Math.max(0, slots - s.depot!)) * 0.8), p: slots, bays }; else { s.depot = slots; s.platforms = Math.max(2, slots); s.bays = bays; } this.net.touch(); this.commit(c); return null;
  }
  upgradeCost(id: number, what: Upgrade) { const e = this.net.edges.get(id)!, km = e.len / 1000; return this.net_(what === 'voie' ? (this.net.edgeCost(e, e.tracks + 1) - this.net.edgeCost(e)) * 1.25 : what === 'elec' ? km * KINDS[e.kind].elec * e.tracks * 1.3e6 : km * e.tracks * 0.9e6); }
  /** Améliore une ou plusieurs sections d'un coup : une voie de plus, caténaire ou signalisation. */
  upgradeEdge(ids: number | number[], what: Upgrade): string | null {
    const E = [ids].flat().map((i) => this.net.edges.get(i)!).filter((e) => !e.wip && (what === 'voie' ? e.tracks < MAX_TRACKS : what === 'elec' ? !e.elec : e.sig < 2)); if (!E.length) return [ids].flat().some((i) => this.net.edges.get(i)!.wip) ? tr`Un chantier est déjà en cours ici` : tr`Rien à améliorer`;
    const c = E.reduce((a, e) => a + this.upgradeCost(e.id, what), 0); if (!this.afford(c)) return tr`Fonds insuffisants`; this.snapshot(tr`voie##annulé`);
    if (this.opt.chantiers) { const w = this.site(what, upgradeDays(E, what)); for (const e of E) e.wip = { ...w }; } else for (const e of E) this.improve(e, what); this.net.touch(); this.commit(c); return null;
  }
  private improve(e: TEdge, what: Work['k']) { if (what === 'voie') e.tracks++; else if (what === 'elec') e.elec = true; else if (what === 'sig') e.sig = 2; }
  private site(k: Work['k'], days: number): Work { return { k, t0: this.time, t1: handover(this.time, days) }; }
  /** Chantiers en cours, regroupés par date et par nature. */
  works(): { w: Work; name: string; x: number; y: number; edges: number[]; st: number }[] {
    const o = new Map<string, { w: Work; name: string; x: number; y: number; edges: number[]; st: number }>();
    for (const s of this.net.stations.values()) if (s.wip) o.set(`s${s.id}`, { w: s.wip, name: s.name, x: s.x, y: s.y, edges: [], st: s.id });
    for (const e of this.net.edges.values()) { if (!e.wip || e.spur) continue; const k = `${e.wip.k}${e.wip.t0}${e.wip.t1}`, q = o.get(k); if (q) { q.edges.push(e.id); continue; } const m = atEdge(e.pts, e.cum, e.len / 2); o.set(k, { w: e.wip, name: '', x: m.x, y: m.y, edges: [e.id], st: 0 }); }
    for (const q of o.values()) if (!q.name) { const S = [...new Set(q.edges.flatMap((i) => { const e = this.net.edges.get(i)!; return [e.a, e.b].map((n) => this.net.nodes.get(n)!.st); }))].filter((i) => i && !this.net.stations.get(i)!.depot).map((i) => this.net.stations.get(i)!.name); q.name = S.length > 1 ? `${S[0]} – ${last(S)}` : S.length ? tr`Voie vers ${S[0]}` : tr`Voie nouvelle`; }
    return [...o.values()].sort((a, b) => a.w.t1 - b.w.t1);
  }
  /** Livre les chantiers terminés. `all` : tous, quand l'option est coupée. */
  private deliver(all = false) {
    if (![...this.net.edges.values(), ...this.net.stations.values()].some((o) => o.wip && (all || this.time >= o.wip.t1))) return;
    const W = this.works().filter((q) => all || this.time >= q.w.t1); if (!W.length) return;
    for (const e of this.net.edges.values()) if (e.wip && (all || this.time >= e.wip.t1)) { this.improve(e, e.wip.k); delete e.wip; }
    for (const s of this.net.stations.values()) if (s.wip && (all || this.time >= s.wip.t1)) { const w = s.wip; delete s.wip; if (w.k === 'quais') { if (s.depot) { s.depot = w.p!; s.bays = w.bays; s.platforms = Math.max(2, w.p!); } else { s.platforms = w.p!; s.len = w.len!; } } }
    this.net.touch(); this.changed(); if (!all) for (const q of W) this.alert(`${q.w.k === 'neuf' ? tr`Mise en service` : tr`Travaux terminés`} : ${q.name}`, `site${q.w.t0}${q.name}`, undefined, q.x, q.y);
  }
  demolish(t: 'edge' | 'station', id: number) { this.snapshot(t === 'edge' ? tr`démolition de voie` : tr`démolition de gare`); if (t === 'edge') this.net.removeEdge(id); else { this.net.removeStation(id); for (const l of this.lines.values()) l.stops = l.stops.filter((s) => s !== id); } this.commit(0); }
  rename(id: number, name: string) { const s = this.net.stations.get(id); if (s && name.trim()) s.name = name.trim(); }

  // ───────── Lignes ─────────
  addLine(stops: number[], type: string, color: string, name?: string): Line {
    const used = new Set([...this.lines.values()].map((q) => q.name)); const F = !!TRAIN[type].fret, w = F ? tr`Fret` : tr`Ligne##nom`; let n = F ? 1 : this.lines.size + 1; while (used.has(`${w} ${n}`)) n++;
    const l: Line = { id: this.id++, name: name ?? `${w} ${n}`, color, stops, type, fleet: 0, peak: 15, off: 30, eve: 60, start: 5, end: 23, min: [0, 0], depot: 0, dep: 0, sv: [OMNIBUS()], k: [0, 0], um: [1, 1], voie: 'auto', quais: {}, eff: stops, soon: 0, shut: false, tar: 1, active: true, next: [0, 0], error: null, delay: 0, trips: 0, late: 0, cancelled: 0, pax: 0, paxY: 0, load: 0, rev: 0, revY: 0, cost: 0, costY: 0, tripsY: 0, lateY: 0 };
    if (this.region.grand) { l.peak = l.off = 60; l.eve = 120; l.start = 6; l.end = 21; } if (TRAIN[type].modes[0] !== 'rail') { l.peak = 6; l.off = 10; l.eve = 20; } if (F) { l.peak = l.off = l.eve = this.beat(stops, type); l.start = 0; l.end = 24; }
    this.lines.set(l.id, l); this.changed(); if (TRAIN[type].nuit) this.nocturne(l); l.min[1] = this.bestMin(l); this.schedule(l); return l;
  }
  /** Horaires par défaut d'un train de nuit : un départ chaque soir dans chaque sens. */
  private nocturne(l: Line) { l.peak = l.off = l.eve = 240; l.sv = [OMNIBUS()]; l.um = [1, 1]; const p = this.paths.get(l.id), h = p ? last(p[0].arr) / 3600 : 9; l.start = Math.max(19, Math.min(23, Math.round(7.4 - h + 24))); l.end = l.start + 1; }
  updateLine(l: Line, patch: Partial<Pick<Line, 'name' | 'color' | 'stops' | 'peak' | 'off' | 'eve' | 'start' | 'end' | 'active' | 'min' | 'depot' | 'sv' | 'um' | 'voie' | 'tar'>>) {
    Object.assign(l, patch); if (patch.stops) for (const q of l.sv) q.skip = q.skip.filter((s) => l.stops.includes(s)); if (patch.sv) l.k = [0, 0]; if (patch.stops) this.changed([l.id]); else if (patch.depot !== undefined || patch.sv) this.changed(); else if (Object.keys(patch).some((k) => k !== 'name' && k !== 'color')) this.dirty = true;
    if (patch.peak || patch.off || patch.eve || patch.start !== undefined || patch.end !== undefined || patch.active || patch.stops || patch.min) this.schedule(l);
  }
  /** Site industriel qu'un terminal posé ici desservirait. */
  siteAt(x: number, y: number): Site | null { let b: Site | null = null, bd = Infinity; for (const s of this.sites) { const d = hyp(s.x - x, s.y - y); if (d < reach(s) && d < bd) { bd = d; b = s; } } return b; }
  /** Terminaux d'un site. */
  terminals(site: number) { return [...this.net.stations.values()].filter((s) => s.site === site); }
  /** Marchandises qu'une ligne peut emporter d'un terminal, dans un sens donné. */
  private lots(stops: number[], g: Good, i: number): Flow[] { const at = (k: number) => this.net.stations.get(stops[k])?.site, a = at(i); if (a === undefined) return []; const ahead = new Set(stops.slice(i + 1).map((_, k) => at(i + 1 + k))); return this.cargo.filter((f) => f.a === a && f.g === g && ahead.has(f.b)); }
  /** Flux desservis par une suite d'arrêts, dans les deux sens. */
  flowsOn(stops: number[], g?: Good): Flow[] { const S = new Set(stops.map((q) => this.net.stations.get(q)?.site)); return this.cargo.filter((f) => S.has(f.a) && S.has(f.b) && (!g || f.g === g)).sort((a, b) => b.t * b.k - a.t * a.k); }
  /** Train de fret le mieux adapté à ces terminaux. */
  bestFret(stops: number[]): string { const T = new Map<Good, number>(); for (const f of this.flowsOn(stops)) T.set(f.g, (T.get(f.g) ?? 0) + f.t * f.k * GOODS[f.g].px); const g = [...T].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'cont', long = TRAIN[`f${g}`]; return stops.every((q) => (this.net.stations.get(q)?.len ?? 0) >= long.len - 5) && !(stops.length > 1 && 'why' in buildPath(this.net, stops, long, true)) ? `f${g}` : `f${g}d`; }
  private stow(t: Train, st: number, i: number, p: Path, g: Good): number {
    let room = this.typeOf(t).cap - t.pax, on = 0; const l = this.lines.get(t.line)!, S = p.stops.map((q) => q.st); for (const f of this.lots(S, g, i).sort((a, b) => b.stock - a.stock)) {
      const n = Math.min(room, Math.floor(f.stock)); if (n < 1) continue; const to = S.find((q, k) => k > i && this.net.stations.get(q)!.site === f.b)!, A = this.sites[f.a], B = this.sites[f.b]; f.stock -= n; room -= n; on += n; t.load.push({ to, fin: this.cargo.indexOf(f), n, pr: haul(g, hyp(A.x - B.x, A.y - B.y)) }); }
    void st; t.pax += on; l.load = l.load * 0.9 + (t.pax / this.typeOf(t).cap) * 0.1; return on;
  }
  private unload(t: Train, st: number): number {
    const l = this.lines.get(t.line)!; let n = 0; t.load = t.load.filter((q) => { if (q.to !== st) return true; n += q.n; const f = this.cargo[q.fin], v = q.pr * q.n * MONTH; if (f) f.got += q.n; this.book('fret', v); l.rev += v; l.pax += q.n; this.fretDay += q.n; return false; }); t.pax -= n; return n;
  }
  /** Production des sites reliés : elle s'accumule au terminal, quatre jours au plus. */
  private produce(min: number) { const S = new Set([...this.net.stations.values()].filter((q) => q.site !== undefined && !shut(q)).map((q) => q.site!)); if (S.size) for (const f of this.cargo) if (S.has(f.a)) f.stock = Math.min(4 * f.t * f.k, f.stock + (f.t * f.k * min) / 1440); }
  /** Intervalle, en minutes, qui remplit des trains de fret sans laisser traîner la marchandise. */
  private beat(stops: number[], type: string) { const T = TRAIN[type], F = this.flowsOn(stops, T.fret), at = (q: Flow, k: 'a' | 'b') => stops.findIndex((s) => this.net.stations.get(s)?.site === q[k]), way = [0, 0]; for (const f of F) way[at(f, 'a') < at(f, 'b') ? 0 : 1] += f.t * f.k; const m = (1300 * T.cap) / Math.max(1, ...way); return [60, 90, 120, 180, 240, 360, 480, 720].find((v) => v >= m * 0.8) ?? 1440; }
  /** Grandes lignes : TGV si le trajet emprunte une ligne à grande vitesse, sinon Corail, ou bimode là où le courant manque. */
  bestLong(stops: number[]): string {
    for (const t of ['tgv', 'ic', 'regio', PREMIER]) { if (manque(this.car, { train: t })) continue; const p = buildPath(this.net, stops, TRAIN[t]); if (!('why' in p) && (t !== 'tgv' || p.legs.some((q) => this.net.edges.get(q.e)!.kind === 'hsl'))) return t; } return this.autorise(['regio']);
  }
  /** Premier modèle de la liste que la compagnie a le droit d'acheter. */
  autorise(types: string[]) { return types.find((t) => !manque(this.car, { train: t })) ?? PREMIER; }
  /** Changer de matériel revend les rames actuelles. */
  setType(l: Line, type: string) { this.setFleet(l, 0); if (TRAIN[type].fret && type !== l.type) l.peak = l.off = l.eve = this.beat(l.stops, type); l.type = type; this.changed([l.id]); this.schedule(l); }
  /** Pourquoi ce matériel ne peut pas assurer la ligne, ou null s'il convient. */
  unfit(l: Line, T: TrainType): string | null { const non = refus(manque(this.car, { train: T.id })); if (non) return non; const r = this.resolve(l, T); return 'why' in r ? r.why : null; }
  /** Parcours d'une ligne. Tant que des travaux sont en cours, elle dessert la partie déjà ouverte ; si rien n'est ouvert, elle attend (`shut`). */
  private resolve(l: Line, T: TrainType): { p: Path; eff: number[]; soon: number; shut: boolean } | { why: string } {
    const short = this.short(l, T); if (short) return { why: short }; const N = this.net, at = (s: number) => N.stations.get(s)!, full = buildPath(N, l.stops, T); if (!('why' in full) && !l.stops.some((s) => shut(at(s)))) return { p: full, eff: l.stops, soon: 0, shut: false };
    const all = buildPath(N, l.stops, T, true); if ('why' in all) return { why: all.why }; const soon = Math.max(0, ...all.legs.map((g) => N.edges.get(g.e)!).filter(shut).map((e) => e.wip!.t1), ...l.stops.map(at).filter(shut).map((s) => s.wip!.t1));
    // plus longue suite de gares ouvertes et reliées
    const S = l.stops.filter((s) => !shut(at(s))); let b: number[] = [], c: number[] = []; for (const s of S) { if (c.length && 'why' in buildPath(N, [last(c), s], T)) c = []; c.push(s); if (c.length > b.length) b = c.slice(); }
    const p = b.length > 1 ? buildPath(N, b, T) : null; return p && !('why' in p) ? { p, eff: b, soon, shut: false } : { p: all, eff: l.stops, soon, shut: true };
  }
  private short(l: Line, T: TrainType): string | null {
    const S = l.stops.map((s) => this.net.stations.get(s)).filter((s) => s?.site !== undefined); if (T.fret && new Set(S.map((s) => s!.site)).size < 2) return tr`Un train de marchandises relie au moins deux terminaux de fret`; if (!T.fret && S.length) return tr`${S[0]!.name} est un terminal de fret : les voyageurs n’y ont pas accès`;
    const q = l.stops.map((s) => this.net.stations.get(s)).find((s) => s && s.len < T.len - 5); return q ? tr`Quais trop courts à ${q.name} : ${q.len} m pour un train de ${T.len} m` : null; }
  /** Coût d'un échange de toutes les rames : les anciennes sont reprises aux trois quarts de leur prix. */
  swapCost(l: Line, T: TrainType) { return l.fleet * (T.price - TRAIN[l.type].price * 0.75) * 1e6; }
  /** Échange toutes les rames d'une ligne. En cas de refus, rien ne change. */
  replace(l: Line, type: string): string | null {
    const T = TRAIN[type], n = l.fleet, why = this.unfit(l, T), c = this.swapCost(l, T); if (type === l.type) return null; if (why && (!l.error || manque(this.car, { train: type }))) return why;
    if (n && c > 0 && !this.afford(c)) return tr`Fonds insuffisants`; if (n && l.dep) { const free = this.depotUse(l.dep).free + n * slotsOf(TRAIN[l.type]), need = n * slotsOf(T); if (need > free) return tr`${this.net.stations.get(l.dep)!.name} : il faudrait ${need} places, il y en a ${free}. Agrandis-le`; }
    this.setType(l, type); return n && !l.error ? this.setFleet(l, n) : null;
  }
  removeLine(id: number) { const l = this.lines.get(id); if (!l) return; this.setFleet(l, 0); this.lines.delete(id); this.paths.delete(id); this.changed(); }
  /** Places de garage : occupées par toutes les lignes qui dépendent du dépôt. */
  depotUse(id: number) { let used = 0; const lines: Line[] = []; for (const l of this.lines.values()) if (l.dep === id) { used += l.fleet * slotsOf(TRAIN[l.type]); lines.push(l); } const s = this.net.stations.get(id); return { used, slots: s?.depot ?? 0, free: (s?.depot ?? 0) - used, lines }; }
  setFleet(l: Line, n: number): string | null {
    const T = TRAIN[l.type], d = n - l.fleet; if (d > 0) {
      const non = refus(manque(this.car, { train: l.type })); if (non) return non;
      if (!l.dep) return this.net.stations.size && [...this.net.stations.values()].some((s) => s.depot) ? tr`Aucun dépôt relié à cette ligne` : tr`Il faut d’abord construire un dépôt relié à la ligne`;
      const free = Math.floor(this.depotUse(l.dep).free / slotsOf(T)); if (d > free) return tr`${this.net.stations.get(l.dep)!.name} : ${free > 0 ? tr`${free} place${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} seulement` : 'complet'}. Agrandis-le`;
      if (!this.afford(d * T.price * 1e6)) return tr`Fonds insuffisants`; this.book('materiel', -d * T.price * 1e6);
    } else if (d < 0) this.book('materiel', -d * T.price * 1e6 * 0.75);
    for (let i = 0; i < d; i++) { const nt: Train = { id: this.id++, line: l.id, dir: 0, st: 'depot', s: 0, v: 0, a: 0, stop: 1, t: 0, sched: 0, delay: 0, wait: 0, why: '', load: [], pax: 0, holds: [], ri: 0, ma: 0, cars: T.cars, vq: [], ln: [], wear: 0, km: 0, brk: 0, limp: false, rep: 0, um: [], sv: 0, let: 0 }; this.trains.push(nt); this.byId.set(nt.id, nt); }
    if (d < 0) { const mine = this.trains.filter((t) => t.line === l.id).sort((a, b) => (a.st === 'depot' ? 0 : 1) - (b.st === 'depot' ? 0 : 1) || b.wear - a.wear).slice(0, -d); for (const t of mine) { this.toDepot(t.st === 'um' ? this.trains.find((q) => q.um.includes(t.id))! : t); this.byId.delete(t.id); } const kill = new Set(mine); this.trains = this.trains.filter((t) => !kill.has(t)); }
    const first = l.fleet === 0; l.fleet = n; if (n) { const R = ligne(this.carnet, l.type, this.day); R.n = Math.max(R.n, [...this.lines.values()].reduce((a, q) => a + (q.type === l.type ? q.fleet : 0), 0)); } this.dirty = true; this.manageAt = 0; if (first && n) this.schedule(l); return null;
  }
  cycle(l: Line): number { const p = this.paths.get(l.id); return p ? last(p[0].arr) + last(p[1].arr) + 2 * TRAIN[l.type].turn : 0; }
  /** Rames nécessaires pour tenir les fréquences, compositions comprises. */
  needed(l: Line) { const c = this.cycle(l), n = (m: number) => Math.ceil((c + 60) / (m * 60)), M = this.umMax(l); if (c && TRAIN[l.type].nuit) return 2 * Math.max(1, Math.ceil(((l.start < l.end ? l.end - l.start : 24 - l.start + l.end) * 60) / l.eve)) * Math.ceil((c / 2 + 3600) / 86400); return c ? Math.max(1, n(l.peak) * Math.min(l.um[0], M), n(Math.min(l.off, l.eve)) * Math.min(l.um[1], M)) : 0; }
  /** Heure de pointe ? */
  rush(t: number) { const h = (t / 3600) % 24; return (h >= 6.5 && h < 9.5) || (h >= 16 && h < 19.5); }
  /** Renfort prévu sur une ligne à l'instant t, pour un match ou un concert. */
  private plus(l: Line, t: number): Plus | undefined { for (const e of this.events) if (e.plus) { const [a, b] = periode(e), r = t >= a && t < b && e.plus.find((q) => q.id === l.id); if (r) return r; } return undefined; }
  /** Rythme, composition et ouverture habituels, sans renfort. */
  rythme(l: Line, t: number) { const h = (t / 3600) % 24; return 60 * (this.rush(t) ? l.peak : h >= 20.5 || h < 6.5 ? l.eve : l.off); }
  compo(l: Line, t: number) { return Math.min(l.um[this.rush(t) ? 0 : 1], this.umMax(l)); }
  ouverte(l: Line, t: number) { const h = (t / 3600) % 24; return l.start < l.end ? h >= l.start && h < l.end : h >= l.start || h < l.end; }
  headway(l: Line, t: number) { const r = this.plus(l, t); return r ? r.h * 60 : this.rythme(l, t); }
  /** Nombre de rames accouplées que permettent le matériel et les quais. */
  umMax(l: Line) { const T = TRAIN[l.type], q = Math.min(...l.stops.map((s) => this.net.stations.get(s)?.len ?? 0)); return canCouple(T) ? Math.max(1, Math.min(3, Math.floor((q + 5 + UM_GAP) / (T.len + UM_GAP)))) : 1; }
  /** Composition voulue pour un départ à l'heure t. */
  private want(l: Line, t: number) { const r = this.plus(l, t); return r ? Math.min(r.um, this.umMax(l)) : this.compo(l, t); }
  /** Service du j-ième départ à venir au terminus d. */
  svAt(l: Line, d: 0 | 1, j = 0) { if (l.sv.length < 2) return 0; const p = pattern(l.sv), n = p.length; return p[(((l.k[d] + j) % n) + n) % n]; }
  private inService(l: Line, t: number) { return this.ouverte(l, t) || !!this.plus(l, t); }
  private nextStart(l: Line, t: number, dir: 0 | 1) { const d = Math.floor(t / 86400) * 86400 + l.start * 3600, x = d > t ? d : d + 86400; return x + (dir ? this.phase(l, x) : 0); }
  /** Décalage entre les deux terminus pour que chaque rame reparte sans attendre. */
  private phase(l: Line, t: number) { const p = this.paths.get(l.id); return p && !TRAIN[l.type].nuit ? (last(p[0].arr) + TRAIN[l.type].turn + 30) % this.headway(l, t) : 0; }
  /** Minute de départ conseillée au second terminus (option « horaires précis »). */
  bestMin(l: Line) { const p = this.paths.get(l.id), T = TRAIN[l.type]; return p ? Math.ceil((l.min[0] * 60 + last(p[0].arr) + T.turn + 30) / 60) % Math.min(l.peak, l.off, l.eve) : 0; }
  /** Temps qu'il faut à une rame pour sortir du dépôt et se mettre à quai au terminus d. */
  lead(l: Line, d: 0 | 1) { const p = this.paths.get(l.id)?.[2 + d]; return p ? last(p.arr) + Math.max(150, TRAIN[l.type].dwell + 100) : 0; }
  /** Départ suivant ; avec les horaires précis, calé sur la minute choisie. */
  private after(l: Line, d: 0 | 1, t: number, first = false) {
    if (!this.opt.horaires) return first ? t : t + this.headway(l, t);
    const h = this.headway(l, t), z = Math.floor(t / 86400) * 86400 + l.min[d] * 60, x = first ? t : t + 30; return z + Math.ceil((x - z) / h) * h;
  }
  /** Mise en route d'une ligne : le temps d'un aller-retour, un départ manqué n'est pas un défaut. */
  private launch = new Map<number, number>();
  private schedule(l: Line) { this.launch.set(l.id, this.time + this.cycle(l));
    for (const d of [0, 1] as const) {
      let t = this.time + 60 + this.lead(l, d); if (!this.inService(l, t)) t = this.nextStart(l, t, d);
      else if (d && !this.opt.horaires) { const h = this.headway(l, t), z = l.next[0] + this.phase(l, t); t = z + Math.ceil((t - z) / h) * h; }
      l.next[d] = this.after(l, d, t, true);
    }
  }

  // ───────── Parcours ─────────
  /** Après tout changement de réseau : recalcule les parcours et replace les trains. */
  changed(only?: number[]) {
    this.dirty = true; this.usedCache = null; const old = new Map(this.trains.filter((t) => t.st !== 'depot' && t.st !== 'um').map((t) => [t.id, this.path(t)])); this.variants.clear(); this.mixed = [...this.lines.values()].some((l) => l.sv.length > 1 || TRAIN[l.type].v >= 200 || TRAIN[l.type].fret); const depots = [...this.net.stations.values()].filter((s) => s.depot), room = new Map(depots.map((d) => [d.id, d.depot!]));
    for (const l of this.lines.values()) {
      const T = TRAIN[l.type], reset = (e: string) => { l.error = e; l.dep = 0; this.paths.delete(l.id); };
      if (l.stops.length < 2) { reset(tr`Il faut au moins deux gares`); continue; }
      const R = this.resolve(l, T); if ('why' in R) { reset(R.why); continue; } const p = R.p, was0 = l.shut, ends = [l.eff[0], last(l.eff)]; l.eff = R.eff; l.soon = R.soon; l.shut = R.shut;
      l.error = null; const back = reversePath(this.net, p, T), P: LinePaths = [p, back, null, null, null, null], A = l.eff[0], B = last(l.eff), sa = this.net.stations.get(A)!, sb = this.net.stations.get(B)!, need = l.fleet * slotsOf(T);
      const dist = (s: Station) => Math.min(hyp(s.x - sa.x, s.y - sa.y), hyp(s.x - sb.x, s.y - sb.y)), was = l.dep;
      const order = depots.filter((s) => T.modes.includes(s.mode)).sort((a, b) => +(b.id === l.depot) - +(a.id === l.depot) || +shut(a) - +shut(b) || +(room.get(b.id)! >= need) - +(room.get(a.id)! >= need) || +(b.id === was) - +(a.id === was) || dist(a) - dist(b)); l.dep = 0;
      for (const s of order.slice(0, 6)) {
        const w = shut(s), a = depotPath(this.net, s.id, A, l.eff, T, w || l.shut), b = depotPath(this.net, s.id, B, l.eff, T, w || l.shut); if (!a && !b) continue; if (w) { l.shut = true; l.soon = Math.max(l.soon, s.wip!.t1); }
        P[2] = a; P[3] = b; P[4] = a && reversePath(this.net, a, T); P[5] = b && reversePath(this.net, b, T); l.dep = s.id; room.set(s.id, room.get(s.id)! - need); break;
      }
      this.paths.set(l.id, P); if ((was0 && !l.shut) || ends[0] !== A || ends[1] !== B) this.schedule(l);
    }
    for (const id of this.stats.keys()) if (!this.net.stations.has(id)) this.stats.delete(id);
    this.occ.clear(); this.nocc.clear(); this.pocc.clear(); this.lock.clear(); this.claims.clear(); this.manageAt = 0;
    for (const t of this.trains) {
      t.holds = []; if (t.st === 'depot' || t.st === 'um') continue; const a = old.get(t.id), b = this.path(t), same = !!a && !!b && a.stops.length === b.stops.length && a.stops.every((q, i) => q.st === b.stops[i].st);
      if (!a || !b || a.stops[0].st !== b.stops[0].st || last(a.stops).st !== last(b.stops).st || only?.includes(t.line) || (!same && Math.abs(a.L - b.L) >= 1)) { this.toDepot(t); continue; }
      if (!same) this.rejoin(t, a, b);
      else if (Math.abs(a.L - b.L) >= 1) { // tracé retouché : le train garde sa place entre les deux mêmes gares
        const T = this.typeOf(t), i = Math.max(1, t.stop), a0 = stopFront(a, i - 1, T.len), a1 = stopFront(a, i, T.len), b0 = stopFront(b, i - 1, T.len), b1 = stopFront(b, i, T.len); t.s = b0 + ((t.s - a0) / Math.max(1, a1 - a0)) * (b1 - b0);
      }
      this.regrab(t);
    }
  }
  /** Le service a changé en route : le train vise le premier arrêt qu'il peut encore marquer. */
  private rejoin(t: Train, a: Path, b: Path) {
    const T = this.typeOf(t), far = t.s + (t.st === 'run' ? (t.v * t.v) / (1.6 * T.b) + 10 : 1); let i = 1; while (i < b.stops.length - 1 && stopFront(b, i, T.len) < far) i++;
    t.sched += a.dep[Math.max(0, t.stop - 1)] - b.dep[i - 1]; t.stop = i; if (t.st === 'dwell' && Math.abs(stopFront(b, i - 1, T.len) - t.s) > 1) t.st = 'run';
  }
  private regrab(t: Train) {
    const p = this.path(t)!, T = this.typeOf(t), tail = t.s - T.len, was = t.vq, ln = t.ln; t.ri = 0; t.vq = []; t.ln = []; this.tent.clear();
    // chaque train garde sa voie, même si la section en a gagné une
    p.legs.forEach((g, i) => { const q = ln.find((x) => x.e === g.e), n = this.net.edges.get(g.e)!.tracks; if (q && g.s1 >= tail && g.s0 <= t.s) { const k = q.n === n ? q.k : q.k < q.n / 2 ? q.k : n - (q.n - q.k); if (lanesOf(n, g.fwd, this.right(this.net.edges.get(g.e)!)).includes(k)) this.tent.set(i, k); } });
    for (let i = 0; i < p.els.length; i++) { const e = p.els[i]; if (e.s0 >= t.s && i > 0) break; t.ri = i + 1; if (e.s1 >= tail) { this.take(t, i, was.find((q) => q.st === e.key)?.k); if (e.t === 'b' && e.single) this.grabLock(t, e.arr * 8, p.legs[e.leg].fwd, e.s1); } }
    t.ma = Math.max(t.s, p.els[t.ri - 1].s1);
  }
  /** Réserve une voie à un seul sens ; clé : section × 8 + voie. */
  private grabLock(t: Train, e: number, fwd: boolean, end: number) {
    const h = t.holds.find((q) => q.t === 'l' && q.key === e); if (h) { h.end = Math.max(h.end, end); return; }
    const L = this.lock.get(e); if (L && L.n > 0) L.n++; else this.lock.set(e, { dir: fwd ? 1 : 0, n: 1 }); t.holds.push({ t: 'l', key: e, end, idx: -1 });
  }

  /** Livrée d'une ligne : la sienne, sinon celle de la compagnie, sinon les couleurs d'origine. */
  livery(l?: Line): Livery | null { return l?.liv ?? this.liv; }
  /** Rame de tête du train dont celle-ci fait partie. */
  leader(t: Train): Train { return t.st === 'um' ? this.trains.find((q) => q.um.includes(t.id)) ?? t : t; }
  /** Matériel d'une rame. */
  typeOf(t: Train): TrainType { return coupled(TRAIN[this.lines.get(t.line)!.type], 1 + t.um.length); }

  // ───────── Réservations ─────────
  path(t: Train): Path | null | undefined { return this.pathFor(t.line, t.dir, t.dir < 2 ? t.sv : 0, 1 + t.um.length); }
  private variants = new Map<number, Path | null>(); private mixed = false;
  /** Parcours d'un service donné, pour un train de n rames. Même tracé que l'omnibus : seuls les arrêts et la longueur changent. */
  pathFor(line: number, dir: number, sv: number, n: number): Path | null | undefined {
    const P = this.paths.get(line)?.[dir]; if (!P || (!sv && n < 2)) return P; const key = line * 1000 + n * 100 + sv * 10 + dir, had = this.variants.get(key); if (had !== undefined) return had;
    const l = this.lines.get(line)!, S = l.sv[sv], p = S || !sv ? retime(this.net, P, sv ? P.stops.filter((q, i) => !i || i === P.stops.length - 1 || q.rev || !S.skip.includes(q.st)) : P.stops, coupled(TRAIN[l.type], n)) : null; this.variants.set(key, p); return p;
  }
  private take(t: Train, i: number, want?: number) {
    const p = this.path(t)!, e = p.els[i]; if (t.holds.some((h) => h.idx === i)) return; let key = e.key;
    if (e.t === 'b') {
      const g = p.legs[e.leg], E = this.net.edges.get(g.e)!, k = Math.max(0, this.pick(t, p, e.leg)); key = e.key * 8 + k; this.occ.set(key, t.id);
      if (!t.ln.some((q) => q.g === e.leg)) { t.ln.push({ g: e.leg, e: g.e, k, n: E.tracks }); if (E.tracks > 1 && k * 2 === E.tracks - 1) this.grabLock(t, g.e * 8 + k, g.fwd, g.s1); }
    } else if (e.t === 'n') { const a = this.nocc.get(e.key) ?? []; a.push(this.move(t, p, e)); this.nocc.set(e.key, a); }
    else {
      const a = this.pocc.get(e.key) ?? [], S = this.net.stations.get(e.key)!; let k = 0;
      if (!S.depot) { // voie à quai : la plus directe parmi les voies libres
        const Y = this.net.layout(S), g: 1 | -1 = (e.arr === -1 ? e.out === Y.ids[0] : e.arr !== Y.ids[0]) ? 1 : -1, k0 = this.inline(t, p, S, Y, e), busy = new Set(a.filter((q) => q.t !== t.id).map((q) => q.k)); let b = Infinity;
        for (const q of this.allowed(t, S, Y, p, i)) { const c = Math.abs(Y.tracks[q] - Y.tracks[k0]) + (busy.has(q) ? 1000 : 0) - (q === want ? 500 : 0); if (c < b) { b = c; k = q; } }
        const s = i === 0 ? 0 : i === p.els.length - 1 ? p.L : (e.s0 + e.s1) / 2; t.vq = t.vq.filter((q) => q.st !== S.id); t.vq.push({ st: S.id, k, s, g, end: s + Y.u1 + Y.throat + 5, dv: k !== k0 });
      }
      a.push({ t: t.id, out: e.out, k }); this.pocc.set(e.key, a);
    }
    t.holds.push({ t: e.t, key, end: e.s1, idx: i });
  }
  /** Sens de circulation sur une section. */
  right(e: TEdge) { return runsRight(this.region.id, KINDS[e.kind].mode); }
  private tent = new Map<number, number>(); // voies envisagées pour les tronçons à venir
  /** Voie du tronçon `leg` : celle déjà suivie, sinon la plus dégagée. Au-delà de deux voies, les rapides passent à l'intérieur et l'on double. -1 si tout est pris. */
  private pick(t: Train, p: Path, leg: number): number {
    const had = t.ln.find((q) => q.g === leg)?.k ?? this.tent.get(leg); if (had !== undefined) return had;
    const g = p.legs[leg], e = this.net.edges.get(g.e)!, C = lanesOf(e.tracks, g.fwd, this.right(e)); let b = C[0];
    if (C.length > 1) {
      const n = blockCount(e), own = e.tracks >> 1, pref = this.quick(t) ? own - 1 : 0; let bc = Infinity; b = -1;
      for (let i = 0; i < C.length; i++) {
        const mid = i === own; if (mid) { const L = this.lock.get(e.id * 8 + C[i]); if (L && L.n > 0 && L.dir !== (g.fwd ? 1 : 0)) continue; }
        let c = mid ? 2.5 : Math.abs(i - pref); for (let q = 0; q < n; q++) { const o = this.occ.get((e.id * 1024 + (g.fwd ? q : n - 1 - q)) * 8 + C[i]); if (o !== undefined && o !== t.id) c += q ? 4 - (2 * q) / n : 1000; }
        if (c < bc) { bc = c; b = C[i]; }
      }
    }
    if (b >= 0) this.tent.set(leg, b); return b;
  }
  /** Trains qui prennent les voies intérieures : ceux qui roulent vite ou sautent des arrêts. */
  private quick(t: Train) { const l = this.lines.get(t.line)!; return l.voie === 'auto' ? TRAIN[l.type].v >= 200 || (t.dir < 2 && !!l.sv[t.sv]?.skip.length) : l.voie === 'int'; }
  /** Un train plus rapide arrive-t-il derrière ? Une voie de la gare doit rester libre pour qu'il passe devant. */
  private yields(t: Train, p: Path): boolean {
    if (!this.mixed || t.dir > 1 || t.stop < 2 || (t.let && this.time - t.let > 270)) return false; const i = p.stopEl[t.stop - 1], S = this.net.stations.get(p.els[i].key)!, g = p.legs[p.els[i].leg], nx = p.stops[t.stop].st;
    if (this.net.layout(S).tracks.length < 3 || !g || lanesOf(this.net.edges.get(g.e)!.tracks, g.fwd, this.right(this.net.edges.get(g.e)!)).length > 1) return false; const me = this.typeOf(t);
    for (const o of this.trains) {
      if (o === t || o.st !== 'run' || o.dir > 1 || o.v < 8 || o.brk) continue; const q = this.path(o)!, j = q.els.findIndex((e) => e.t === 'p' && e.key === S.id && e.s0 > o.s); if (j < 0 || q.els[j].s0 - o.s > o.v * 170) continue;
      const h = q.legs[q.els[j].leg]; if (!h || h.e !== g.e || h.fwd !== g.fwd) continue; const k = q.els.findIndex((e, z) => z > j && e.t === 'p' && e.key === nx); if (k < 0) continue;
      if ((!q.stopEl.includes(k) || this.typeOf(o).v > me.v + 35) && this.platformFree(o, j)) { t.let ||= this.time; t.why = tr`laisse passer un train plus rapide`; return true; }
    }
    return false;
  }
  /** Position latérale de la voie k d'un tronçon, dans le sens de la marche. */
  private side(p: Path, leg: number, k: number) { const g = p.legs[leg], n = this.net.edges.get(g.e)!.tracks; return laneAt(k, n) * (g.fwd ? 1 : -1); }
  private move(t: Train, p: Path, e: El): Move { return { t: t.id, a: e.arr, b: e.out, xa: this.side(p, e.leg - 1, Math.max(0, this.pick(t, p, e.leg - 1))), xb: this.side(p, e.leg, Math.max(0, this.pick(t, p, e.leg))) }; }
  /** Voie à quai dans le prolongement de la voie d'arrivée (ou de départ, au terminus). */
  private inline(t: Train | null, p: Path, S: Station, Y: Layout, e: El) {
    const arr = e.arr !== -1, leg = arr ? e.leg - 1 : e.leg, id = arr ? e.arr : e.out, E = this.net.edges.get(id)!, k = arr && t ? (t.ln.find((q) => q.g === leg)?.k ?? this.tent.get(leg)) : undefined, v = laneAt(k ?? lanesOf(E.tracks, p.legs[leg].fwd, this.right(E))[0], E.tracks), s0 = id === Y.ids[0];
    return this.facing(Y, s0 ? 0 : 1, (E.a === S.node) === s0 ? v : -v);
  }
  private facing(Y: Layout, side: 0 | 1, v: number) { let b = 0; Y.ends[side].forEach((q, k) => { if (Math.abs(q - v) < Math.abs(Y.ends[side][b] - v) - 0.1) b = k; }); return b; }
  /** Voies de la gare où ce train peut passer : à quai s'il s'arrête, n'importe laquelle sinon ; celles réservées à sa ligne d'abord. Après trois minutes d'attente, le régulateur prend ce qui est libre. */
  private allowed(t: Train, S: Station, Y: Layout, p: Path, i: number): number[] {
    const n = p.stopEl.includes(i) ? S.platforms : S.platforms ? Y.tracks.length : 0, q = this.lines.get(t.line)!.quais[S.id]?.[(t.dir & 1) as 0 | 1]; if (q && t.wait < 180) { const w = q.filter((k) => k < n); if (w.length) return w; }
    return Array.from({ length: n }, (_, k) => k);
  }
  trackName(st: number, k: number) { const S = this.net.stations.get(st)!; return S.depot ? '' : this.net.layout(S).nom[k] ?? ''; }
  /** Lignes qui passent par une gare, de gauche à droite sur le plan. */
  usersOf(st: number): Usager[] {
    const S = this.net.stations.get(st)!, Y = this.net.layout(S), o: Usager[] = [];
    for (const l of this.lines.values()) {
      const P = this.paths.get(l.id); let term = false; if (P) for (const d of [0, 1] as const) {
        const p = P[d], i = p.els.findIndex((e) => e.t === 'p' && e.key === st), end = i === 0 || i === p.els.length - 1; if (i < 0 || (end && term)) continue; term ||= end;
        o.push({ l, d, term: end, stop: p.stopEl.includes(i), pref: Y.tracks[this.inline(null, p, S, Y, p.els[i])], dest: this.net.stations.get(last(p.stops).st)!.name });
      }
    }
    return o.sort((a, b) => a.pref - b.pref || a.l.id - b.l.id || a.d - b.d);
  }
  /** Réserve des voies à une ligne dans une gare ; null pour lui laisser toutes les voies. */
  setQuais(u: Usager, st: number, set: number[] | null) { const q = u.l.quais[st] ?? [null, null], v = set?.length ? [...set].sort((a, b) => a - b) : null; u.l.quais[st] = u.term ? [v, v] : u.d ? [q[0], v] : [v, q[1]]; if (!u.l.quais[st][0] && !u.l.quais[st][1]) delete u.l.quais[st]; }
  /** Partage les voies à quai entre les lignes et les sens, selon leur nombre de trains, sans croiser leurs itinéraires. */
  spread(st: number) {
    const S = this.net.stations.get(st)!, Y = this.net.layout(S), n = S.platforms, U = this.usersOf(st).filter((u) => u.stop), order = Array.from({ length: n }, (_, k) => k).sort((a, b) => Y.tracks[a] - Y.tracks[b]); if (U.length < 2) { for (const u of U) this.setQuais(u, st, null); return; }
    const w = U.map((u) => (60 / u.l.peak) * (u.term ? 2.5 : 1)), W = w.reduce((a, b) => a + b, 0);
    if (U.length >= n) { let c = 0; U.forEach((u, i) => { this.setQuais(u, st, [order[Math.min(n - 1, Math.floor(((c + w[i] / 2) / W) * n))]]); c += w[i]; }); return; }
    const k = U.map(() => 1); for (let i = U.length; i < n; i++) { let b = 0; U.forEach((_, j) => { if (w[j] / k[j] > w[b] / k[b]) b = j; }); k[b]++; } let c = 0; U.forEach((u, i) => { this.setQuais(u, st, order.slice(c, c + k[i])); c += k[i]; });
  }
  private free(t: Train, h: Hold) {
    if (h.t === 'b') { if (this.occ.get(h.key) === t.id) this.occ.delete(h.key); }
    else if (h.t === 'l') { const L = this.lock.get(h.key); if (L && --L.n <= 0) this.lock.delete(h.key); }
    else { const m = h.t === 'n' ? this.nocc : this.pocc, a = m.get(h.key) as { t: number }[] | undefined; if (a) { const i = a.findIndex((q) => q.t === t.id); if (i >= 0) a.splice(i, 1); } }
  }
  private platformFree(t: Train, i: number) {
    const e = this.path(t)!.els[i], a = this.pocc.get(e.key) ?? [], N = this.net.stations.get(e.key)!; if (N.depot || a.some((q) => q.t === t.id)) return true;
    const p = this.path(t)!, Y = this.net.layout(N), busy = new Set(a.map((q) => q.k)); if (!this.allowed(t, N, Y, p, i).some((k) => !busy.has(k))) return false;
    // au bord d'une voie unique, toujours garder un quai pour le train d'en face
    return !(N.platforms >= 2 && e.single && e.arr !== e.out && a.filter((q) => q.out === e.out).length >= N.platforms - 1);
  }
  private blk = new Map<number, number>(); private pass = new Set<number>(); // qui bloque qui ; trains autorisés par le régulateur
  private holder(t: Train, k: Hold['t'], key: number) { let b = 0; for (const o of this.trains) if (o !== t && o.holds.length && o.holds.some((h) => h.t === k && h.key === key)) { b = o.id; if (o.wait > 60) break; } this.blk.set(t.id, b); }
  /** Des trains s'attendent-ils en rond ? */
  private ring(t: Train) { let c: Train | undefined = t; for (let k = 0; k < 14; k++) { c = this.byId.get(this.blk.get(c.id) ?? 0); if (!c || (c !== t && c.wait < 90)) return false; if (c === t) return true; } return false; }
  private canTake(t: Train, i: number): string | null {
    const p = this.path(t)!, e = p.els[i];
    if (t.holds.some((h) => h.idx === i)) return null;
    if (e.t === 'b') {
      const k = this.pick(t, p, e.leg), o = this.occ.get(e.key * 8 + Math.max(0, k)); if (o !== undefined && o !== t.id) { this.blk.set(t.id, o); return tr`canton occupé`; }
      if (e.chain) {
        for (const x of e.chain.edges) { const L = this.lock.get(x.e * 8); if (L && L.n > 0 && L.dir !== (x.fwd ? 1 : 0) && !(L.n === 1 && t.holds.some((h) => h.t === 'l' && h.key === x.e * 8))) { this.holder(t, 'l', x.e * 8); return CROSS; } }
        // priorité au train d'en face s'il attend depuis plus longtemps
        for (const x of e.chain.edges) { const c = this.claims.get(x.e); if (c && c.t !== t.id && c.dir !== (x.fwd ? 1 : 0) && this.time - c.seen < 5 && c.since < this.time - t.wait) { this.blk.set(t.id, c.t); return CROSS; } }
        for (const q of e.chain.plats) if (!this.platformFree(t, q)) { this.holder(t, 'p', p.els[q].key); return quai(this.net.stations.get(p.els[q].key)!.name); }
      }
      return null;
    }
    if (e.t === 'n') {
      const a = this.nocc.get(e.key); if (!a?.length) return null; const m = this.move(t, p, e); // deux trains passent de front si leurs voies ne se croisent pas
      const clear = (q: Move) => (q.a === m.a && q.b === m.b ? (q.xa - m.xa) * (q.xb - m.xb) > 1 : q.a === m.b && q.b === m.a ? (-q.xb - m.xa) * (-q.xa - m.xb) > 1 : false), o = a.find((q) => q.t !== t.id && !clear(q)); if (!o) return null; this.blk.set(t.id, o.t); return tr`bifurcation occupée`;
    }
    if (this.platformFree(t, i)) return null; this.holder(t, 'p', e.key); return quai(this.net.stations.get(e.key)!.name);
  }
  /** Prolonge l'autorisation de mouvement jusqu'à couvrir la distance de freinage. */
  private extend(t: Train, p: Path, T: TrainType, want: number, force = false) {
    t.why = '';
    while (t.ma < want && t.ri < p.els.length) {
      this.tent.clear();
      // une bifurcation ne se prend que si le train peut entièrement la dégager
      let last = t.ri; if (p.els[last].t === 'n') while (last + 1 < p.els.length && p.els[last].t !== 'p' && (last === t.ri || p.els[last].s1 < p.els[t.ri].s1 + T.len)) last++;
      let no: string | null = null; for (let j = t.ri; j <= last && !no; j++) no = this.canTake(t, j);
      if (no && !force) { t.why = no; return false; }
      if (no) last = t.ri; force = false;
      for (; t.ri <= last; t.ri++) {
        const e = p.els[t.ri];
        if (e.chain) { for (const x of e.chain.edges) this.grabLock(t, x.e * 8, x.fwd, x.end); for (const q of e.chain.plats) this.take(t, q); }
        this.take(t, t.ri); t.ma = e.s1;
      }
    }
    return true;
  }
  private release(t: Train, tail: number) { for (let i = t.holds.length - 1; i >= 0; i--) if (t.holds[i].end < tail) { this.free(t, t.holds[i]); t.holds.splice(i, 1); } if (t.vq.length && t.vq[0].end < tail) t.vq = t.vq.filter((q) => q.end >= tail); if (t.ln.length > 1) { const L = this.path(t)!.legs; if (L[t.ln[0].g].s1 < tail - 120) t.ln.shift(); } }
  /** Rangement immédiat, quand le parcours n'existe plus. En service normal, les rames rentrent par la voie. */
  private toDepot(t: Train) { for (const i of t.um) { const u = this.byId.get(i); if (u) Object.assign(u, { st: 'depot', t: this.time + 120, limp: false }); } t.um = []; t.sv = 0; t.let = 0; for (const h of t.holds) this.free(t, h); t.holds = []; t.vq = []; t.ln = []; t.st = 'depot'; t.dir = 0; t.s = t.v = t.a = 0; t.load = []; t.pax = 0; t.why = ''; t.brk = 0; t.t = this.time + 120; }

  // ───────── Boucle ─────────
  step(dt: number) {
    this.dt = dt;
    const d0 = Math.floor(this.time / 86400); this.time += dt; if (Math.floor(this.time / 86400) !== d0) this.newDay();
    if (this.dirty || this.time > this.asgAt) this.reassign();
    if (this.time >= this.spawnAt) { const m = Math.min(5, (this.time - this.spawnAt) / 60 + 1); this.spawn(m); this.produce(m); this.happen(m); this.workshop(); if (this.opt.chantiers) this.deliver(); this.spawnAt = this.time + 60; }
    if (this.time >= this.manageAt) { this.manageAt = this.time + 20; for (const l of this.lines.values()) if (this.paths.has(l.id) && l.fleet && !l.shut) this.manage(l); }
    for (const l of this.lines.values()) if (l.active && this.paths.has(l.id) && l.fleet && !l.shut) this.dispatch(l);
    const w = this.weather; this.env.grip = w?.grip ?? 1; this.sky = w?.v ?? 1;
    for (const t of this.trains) if (t.st === 'run') this.run(t, dt); else if (t.st === 'dwell' && this.time >= t.t) { if (this.mine(t)) this.attends(t); else this.leave(t); }
    if (this.cond) this.veille();
  }
  private env: Env = { grip: 1, power: 1, vmax: 999 }; private sky = 1;
  /** Temps imposé par une leçon ou un service de conduite. */
  temps: { grip: number; v: number; k: 'clair' | 'pluie' | 'neige' | 'brouillard' | 'tempete' } | null = null;
  /** Adhérence du rail en ce moment, de 0,7 (neige, feuilles) à 1 (rail sec). */
  get adherence() { return this.env.grip; }
  get weather(): { grip: number; v: number } | null { if (this.temps) return this.temps; for (const e of this.events) if (e.on && WEATHER[e.k]) return WEATHER[e.k]!; return null; }

  /** Fait sortir les rames à temps pour chaque départ prévu, et rentrer celles qui n'ont plus rien à faire. */
  private manage(l: Line) {
    const P = this.paths.get(l.id)!, T = TRAIN[l.type], now = this.time, mine = this.trains.filter((t) => t.line === l.id && t.st !== 'um'), len = [last(P[0].arr), last(P[1].arr)]; interface Disp { at: number; n: number; id: number } const av: [Disp[], Disp[]] = [[], []];
    for (const t of mine) {
      if (t.st === 'depot' || t.dir > 3) continue; const q = { n: 1 + t.um.length, id: t.id, at: 0 };
      if (t.st === 'term') av[t.dir as 0 | 1].push({ ...q, at: Math.max(now, t.t) }); else if (t.dir < 2) { if (!t.limp) av[1 - t.dir].push({ ...q, at: t.sched + last(this.path(t)!.arr) + Math.max(0, t.delay) + T.turn }); } else av[t.dir - 2].push({ ...q, at: Math.max(now, t.sched + last(this.path(t)!.arr) + Math.max(0, t.delay)) + T.dwell });
    }
    const own = av.map((A, d) => { A.sort((a, b) => a.at - b.at); const w = this.want(l, l.next[d]); return A.slice().sort((a, b) => +(a.n !== w) - +(b.n !== w) || a.at - b.at); }); // les compositions voulues servent d'abord
    if (l.active && l.dep) {
      const lead = [this.lead(l, 0), this.lead(l, 1)], far = now + Math.max(...lead) + 900, nx: [number, number] = [l.next[0], l.next[1]], cnt = [0, 0], ready = mine.filter((q) => q.st === 'depot' && q.t <= now && q.rep <= now).sort((a, b) => a.wear - b.wear);
      for (let k = 0; k < 80; k++) {
        const d = nx[0] <= nx[1] ? 0 : 1, due = nx[d]; if (due > far) break;
        if (!this.inService(l, due)) { nx[d] = this.after(l, d, this.nextStart(l, due, d), true); continue; }
        const h = this.headway(l, due), w = this.want(l, due), A = av[d], fits = (n?: number) => A.findIndex((q) => q.at - due <= 45 && (!n || q.n === n)); let i = fits(w), n = 0;
        if (i < 0) {
          const any = fits(); if (P[2 + d] && due - lead[d] <= now && ready.length && (any < 0 || ready.length >= w) && this.roomAt(P[d].stops[0].st, now + lead[d], l.quais[P[d].stops[0].st]?.[d])) { n = Math.min(w, ready.length); this.sortie(ready.splice(0, n), d); }
          else i = any >= 0 ? any : A.length && A[0].at - due < h * 0.9 ? 0 : -1; // faute de mieux, le train en retard assurera le départ
        }
        if (i >= 0) n = A.splice(i, 1)[0].n;
        if (n) { const a = av[1 - d], sv = this.svAt(l, d, cnt[d]), x = due + (sv ? last(this.pathFor(l.id, d, sv, 1)!.arr) : len[d]) + T.turn; let j = a.length; while (j && a[j - 1].at > x) j--; a.splice(j, 0, { at: x, n, id: 0 }); }
        cnt[d]++; nx[d] = this.after(l, d, due);
      }
    }
    for (const t of mine) if (t.st === 'term' && t.t <= now && !this.mine(t)) { const d = t.dir as 0 | 1, rank = own[d].findIndex((q) => q.id === t.id); if (!this.useful(l, d, Math.max(0, rank), 2400) && !(this.region.grand && this.garee(t, l, d, Math.max(0, rank)))) this.rentree(t); }
  }
  /** Sur une grande ligne, le dépôt est loin : une rame attend la suite à quai tant qu'elle ne gêne pas et que sa révision n'approche pas. */
  private garee(t: Train, l: Line, d: 0 | 1, rank: number) { const st = l.stops[d ? l.stops.length - 1 : 0]; let n = 0; for (const q of this.trains) if (q.st === 'term' && q.id !== t.id && this.path(q)?.stops[0].st === st) n++; return t.wear < 0.75 && n < this.net.stations.get(st)!.platforms * 0.55 && l.active && this.plan(l, d, this.time, this.time + 50400).length > rank; }
  /** Un quai restera-t-il au terminus pour une rame de plus, qui y serait à l'heure `at` ? On compte celles déjà en route, vides ou non, sauf celles du dépôt qui seront arrivées et reparties bien avant. */
  private roomAt(st: number, at: number, only?: number[] | null) {
    let n = 0; for (const t of this.trains) {
      if (t.st === 'depot' || t.st === 'um' || t.dir > 3) continue; const p = this.path(t); if (!p) continue; if (only) { const k = t.vq.find((q) => q.st === st)?.k, mine = this.lines.get(t.line)!.quais[st]?.[(t.dir & 1) as 0 | 1]; if (k !== undefined ? !only.includes(k) : mine && !mine.some((q) => only.includes(q))) continue; }
      if (t.st === 'term') { if (p.stops[0].st === st) n++; } else if (last(p.stops).st === st && (t.dir > 1 ? Math.max(this.time, t.sched + last(p.arr) + Math.max(0, t.delay)) > at - 480 : t.stop >= p.stops.length - 1)) n++;
    }
    return n < Math.max(1, (only?.length ?? this.net.stations.get(st)!.platforms) - (n ? 1 : 0));
  }
  /** Le n-ième train disponible au terminus d partira-t-il bientôt ? */
  private useful(l: Line, d: 0 | 1, n: number, within: number) { let due = l.next[d]; if (!l.active) return false; for (let k = 0; k <= n; k++) { if (!this.inService(l, due) || due - this.time > within) return false; if (k < n) due = this.after(l, d, due); } return true; }
  /** Sort du dépôt une ou plusieurs rames accouplées. */
  private sortie(U: Train[], d: 0 | 1) { const t = U[0]; for (const u of U.slice(1)) { u.st = 'um'; u.holds = []; } t.um = U.slice(1).map((u) => u.id); const T = this.typeOf(t); Object.assign(t, { sv: 0, let: 0, dir: 2 + d, st: 'dwell', s: T.len, v: 0, a: 0, stop: 1, t: this.time, sched: this.time, delay: 0, wait: 0, ri: 1, holds: [], vq: [], ln: [] }); this.tent.clear(); this.take(t, 0); t.ma = this.path(t)!.els[0].s1; }
  /** Envoie au dépôt une rame à quai à un terminus. */
  private rentree(t: Train): boolean {
    const d = t.dir as 0 | 1; if (d > 1 || !this.paths.get(t.line)?.[4 + d]) return false; const T = this.typeOf(t), p = this.pathFor(t.line, 4 + d, 0, 1 + t.um.length)!, keep = t.holds.filter((h) => h.t === 'p').slice(0, 1); for (const h of t.holds) if (!keep.includes(h)) this.free(t, h);
    t.dir = 4 + d; t.st = 'dwell'; t.stop = 1; t.s = T.len; t.ln = []; this.tent.clear(); t.v = t.a = 0; t.sched = Math.max(this.time, t.t); t.t = t.sched; t.delay = 0; t.wait = 0; t.ri = 1; t.holds = keep.map((h) => ({ ...h, idx: 0, end: p.els[0].s1 })); if (!keep.length) this.take(t, 0); t.ma = p.els[0].s1; return true;
  }

  private dispatch(l: Line) {
    const P = this.paths.get(l.id)!;
    for (const d of [0, 1] as const) {
      const due = l.next[d]; if (this.time < due) continue;
      if (!this.inService(l, due)) { l.next[d] = this.after(l, d, this.nextStart(l, due, d), true); continue; }
      const here = this.trains.filter((t) => t.line === l.id && t.dir === d && t.st === 'term' && t.t <= this.time), w = this.want(l, due), q = here.find((t) => t.id === this.cond?.id) ?? here.find((t) => 1 + t.um.length === w) ?? here[0]; // le joueur au pupitre part le premier
      if (q) { q.sv = this.svAt(l, d); l.k[d]++; q.let = 0; q.sched = due; q.delay = 0; this.board(q, 0); q.st = 'dwell'; q.t = this.time; q.stop = 1; l.next[d] = this.after(l, d, due); l.trips++; }
      else if (this.time > due + this.headway(l, due) * 0.9) { l.next[d] = this.after(l, d, due); l.k[d]++; if (this.time < (this.launch.get(l.id) ?? 0)) continue; l.cancelled++; if (l.cancelled % 5 === 1) this.alert(l.dep ? tr`Départs supprimés sur ${l.name} : rames manquantes ou bloquées` : tr`${l.name} n’a plus de dépôt relié : les rames ne peuvent pas sortir`, `cancel${l.id}`, P[d].stops[0].st); }
    }
  }

  // ───────── Conduite par le joueur ─────────
  /** Prend les commandes d'un train en ligne, ou prêt à partir d'un terminus. */
  conduire(id: number, niveau: Niveau = 'normal', hasard = false): string | null {
    const q = this.trains.find((x) => x.id === id), t = q && this.leader(q); if (!t || t.st === 'depot' || t.dir > 1) return tr`Ce train n’est pas en service sur sa ligne`;
    this.cond = prendre(t.id, t.st === 'run' ? 'route' : t.st === 'term' ? 'attente' : 'echange', this.time, t.st === 'term' ? 0 : t.delay, niveau, hasard); return null;
  }
  /** Rend les commandes : le train continue tout seul. */
  lacher() { const C = this.cond, t = C && this.byId.get(C.id); this.cond = null; if (C && t && C.phase === 'quai') { const p = this.path(t)!; this.arrive(t, this.lines.get(t.line)!, p, this.typeOf(t), t.s); } }
  /** Place la manette : −1 frein à fond, 0 neutre, 1 pleine traction. */
  manier(x: number) { const C = this.cond; if (C) { C.cmd = Math.max(-1, Math.min(1, x)); C.veille = 0; if (C.cmd >= 0) C.secours = false; } }
  urgence() { const C = this.cond; if (C) { C.secours = true; C.cmd = -1; C.veille = 0; } }
  /** Confirme la veille : le conducteur est bien là. */
  acquitter() { if (this.cond) this.cond.veille = 0; }
  /** Coup d'avertisseur : chasse ce qui traîne sur la voie. */
  klaxonner() { const q = this.cond?.inc; if (this.cond) this.cond.veille = 0; if (q?.k === 'animal') q.coups++; }
  /** Appelle le régulateur : devant un signal en panne, il donne l'autorisation d'avancer. */
  radio(): string | null { const C = this.cond, t = C && this.byId.get(C.id), q = C?.inc; if (!C || !t) return null; C.veille = 0; if (q?.k !== 'signal' || q.etat) return tr`Régulateur : rien à signaler, continue`; if (t.v > 0.2 || q.s - t.s > 90) return tr`Régulateur : arrête-toi d’abord devant le signal`; if (!q.appel) q.appel = this.time; return null; }
  /** Ouvre les portes, ou les ferme quand le départ est autorisé. */
  portes(): string | null {
    const C = this.cond, t = C && this.byId.get(C.id); if (!C || !t) return null; C.veille = 0;
    if (C.phase === 'quai') { const p = this.path(t)!, i = t.stop, ecart = t.s - stopFront(p, i, this.typeOf(t).len); C.arrets.push({ st: p.stops[i].st, ecart, retard: this.time - t.sched - p.arr[i] - C.perdu }); C.phase = 'echange'; C.depuis = this.time; C.cmd = Math.min(C.cmd, -0.5); this.arrive(t, this.lines.get(t.line)!, p, this.typeOf(t), t.s); if (i === p.stops.length - 1) { C.phase = 'fin'; this.carnet.conduites++; this.carnet.kmConduits += C.km; if (bilan(C).etoiles === 3) this.carnet.parfaites++; } return null; }
    if (C.phase === 'pret') {
      if (C.inc?.k === 'porte') { if (++C.inc.coups < 2) return null; C.inc.etat = 1; suivre(C, t.s, t.v, 0, this.time); } else if (coince(C, this.typeOf(t), this.time)) return null; // une porte bloquée : on rouvre, puis on referme
      this.leave(t); if (t.st as Train['st'] === 'run') { C.phase = 'route'; C.depuis = this.time; } return null;
    }
    return C.phase === 'route' ? tr`Arrête-toi d’abord au repère` : C.phase === 'attente' ? tr`Ce n’est pas encore l’heure` : tr`Le départ n’est pas encore autorisé`;
  }
  private mine(t: Train) { const C = this.cond; return C && C.id === t.id && C.phase !== 'fin' ? C : null; }
  private attends(t: Train) { const C = this.cond!, ok = this.libre(t); if (C.phase === 'attente') { C.phase = 'echange'; C.depuis = this.time; } if (ok && C.phase === 'echange') { C.phase = 'pret'; C.depuis = this.time; } else if (!ok && C.phase === 'pret') C.phase = 'echange'; if (!ok && this.time > t.sched + this.path(t)!.dep[t.stop - 1] + 1) C.perdu += this.dt; }
  /** Portes ouvertes d'office après un moment à quai, et abandon si le train n'existe plus. */
  private veille() {
    const C = this.cond!, t = this.byId.get(C.id); if (!t || t.st === 'depot' || t.st === 'um') { if (C.phase !== 'fin') this.cond = null; return; } if (C.phase === 'fin') return; if (t.dir > 1) { this.cond = null; return; }
    if (t.st === 'run' && C.phase !== 'quai') { C.phase = 'route'; const p = this.path(t)!, e = t.s - stopFront(p, t.stop, this.typeOf(t).len); if (t.v < 0.05 && e > -AVANT && e <= APRES + 1) { C.phase = 'quai'; C.depuis = this.time; C.urg = ''; } } else if (C.phase === 'quai' && this.time - C.depuis > 20) this.portes();
  }
  /** Départ possible : l'heure est passée, la voie est libre au-delà du quai. */
  private libre(t: Train): boolean {
    const p = this.path(t)!, T = this.typeOf(t), st = p.stopEl[t.stop - 1]; if ((this.time < t.sched + p.dep[t.stop - 1] && t.dir < 2) || this.yields(t, p)) return false;
    if (t.ma <= Math.max(t.s, p.els[st].s1) + 1 && !this.extend(t, p, T, Math.max(t.s, p.els[st].s1) + 2, t.wait > 1500 || this.pass.delete(t.id))) { this.stuck(t); return false; } return true;
  }

  private leave(t: Train) {
    const p = this.path(t)!, T = this.typeOf(t); if (!this.libre(t)) return; const st = p.stopEl[t.stop - 1];
    if (t.dir < 2 && (t.stop > 1 || t.wait > 60)) this.board(t, t.stop - 1);
    t.st = 'run'; t.wait = 0; t.a = 0; t.let = 0;
    if (t.dir < 2 && t.pax && !T.fret) for (let i = p.els[st].leg; i < p.els[p.stopEl[t.stop]].leg; i++) { const e = p.legs[i].e, f = this.flow.get(e); if (f) f[0] += t.pax; else this.flow.set(e, [t.pax, 0]); }
  }
  private dt = 1;
  private stuck(t: Train) {
    const w0 = t.wait; t.wait += this.dt;
    const ch = this.path(t)!.els.slice(t.ri, t.ri + 4).find((e) => e.chain)?.chain;
    if (ch && t.why === CROSS && t.wait > 240) for (const x of ch.edges) { const c = this.claims.get(x.e), since = this.time - t.wait; if (!c || c.t === t.id || this.time - c.seen > 5 || c.since > since) this.claims.set(x.e, { t: t.id, dir: x.fwd ? 1 : 0, since, seen: this.time }); }
    if (t.wait > 150 && Math.floor(w0 / 60) !== Math.floor(t.wait / 60) && this.ring(t)) this.pass.add(t.id); // blocage en rond : le régulateur fait passer celui-ci
    if (w0 <= 600 && t.wait > 600) {
      let c: Train | undefined = t; for (let k = 0; k < 14 && c && !c.why.startsWith(PLEIN); k++) c = this.byId.get(this.blk.get(c.id) ?? 0); // remonte la file jusqu'à la gare pleine
      const l = this.lines.get(t.line)!, q = this.pos(t, 0), full = c && this.path(c)?.els.slice(c.ri, c.ri + 4).find((e) => e.t === 'p'), S = full && this.net.stations.get(full.key);
      if (S && !S.depot) this.alert(tr`Quais saturés à ${S.name} : des trains attendent depuis 10 min. Ajoute des quais ou espace les départs`, `sat${S.id}`, S.id, S.x, S.y);
      else this.alert(tr`${l.name} : train arrêté depuis 10 min (${t.why})`, `stuck${t.id}`, undefined, q?.x, q?.y);
    }
  }

  private run(t: Train, dt: number) {
    const l = this.lines.get(t.line)!, p = this.path(t)!, T = this.typeOf(t), E = this.env, end = stopFront(p, t.stop, T.len), b = T.b * E.grip, brake = (t.v * t.v) / (2 * b * 0.86), C = this.mine(t);
    const ok = t.ma >= end || this.extend(t, p, T, Math.min(end, t.s + brake * 1.15 + (C ? t.v * 14 + 700 : t.v * 4 + 60)), t.wait > 1500 || (t.v < 0.2 && this.pass.delete(t.id)));
    const stopEnd = p.els[p.stopEl[t.stop]].s1, mur = C ? retenu(C, p, t.s, t.v, brake, end, this.time) : null, lim = Math.min(end, t.ri >= p.els.length || t.ma >= stopEnd ? end : Math.max(t.s, t.ma - 3), mur !== null ? Math.max(t.s, mur - 3) : Infinity);
    E.power = t.limp ? 0.5 : 1; E.vmax = ((t.limp ? Math.min(80, T.v) : T.v) * this.sky) / 3.6;
    E.vmax = Math.min(E.vmax, this.aiguilles(t, T, b, t.s));
    if (t.brk) { if (this.time < t.brk) { E.vmax = 0; t.why = tr`panne`; } else { t.brk = 0; t.limp = true; t.why = ''; } }
    const gare = lim >= end; if (C) { C.ferme = mur !== null && (ok || mur < t.ma) ? mur : ok || gare ? null : t.ma; C.repere = end; suivre(C, t.s, t.v, T.len, this.time); appeler(C, T, p, t.s, t.v, end, this.time); } const ds = C ? piloter(C, T, p, t, gare ? Math.min(p.L, end + APRES) : lim, gare, dt, E) : drive(T, p, t, lim, dt, E); if (C) this.excuse(C, t, p, T, dt);
    if (!ok && t.v < 0.2) this.stuck(t); else if (t.v > 1) t.wait = 0;
    if (ds) {
      const c = (ds / 1000) * T.km; l.cost += c * MONTH; this.book('trains', -c * MONTH); t.km += ds / 1000; const R = ligne(this.carnet, l.type, this.day); R.km += (ds / 1000) * (1 + t.um.length); if (t.v * 3.6 > R.v) R.v = t.v * 3.6;
      if (this.opt.usure) { const w = ds / 1000 / (T.rev * (this.region.grand ? 6 : 1)); t.wear += w; for (const i of t.um) this.byId.get(i)!.wear += w; const x = (this.worn(t) - 0.55) / 0.45; if (x > 0 && !t.brk && !t.limp && Math.random() < (dt * Math.min(4, x * x)) / 36000) this.fail(t, l); }
    }
    this.release(t, t.s - T.len);
    if (!C && (end - t.s < 0.15 || (end - t.s < 0.8 && dt > 0.5))) this.arrive(t, l, p, T, end);
  }
  /** Temps perdu sans que le conducteur y soit pour rien : signaux fermés, incidents, mauvais temps. */
  private excuse(C: Conduite, t: Train, p: Path, T: TrainType, dt: number) { const v = Math.min(vmaxAt(p, t.s), T.v / 3.6); if (C.ferme !== null || C.inc) C.perdu += dt * (1 - Math.min(1, t.v / Math.max(3, v))); if (t.v > 1) C.perdu += dt * (1 - this.sky + (1 - this.env.grip) * 0.2); }
  /** Vitesse permise par les aiguilles de gare prises en voie déviée, à l'abscisse x (m/s). */
  private aiguilles(t: Train, T: TrainType, b: number, x: number) { let v = 999; for (const q of t.vq) if (q.dv) { const Y = this.net.layout(this.net.stations.get(q.st)!), z0 = q.s - Y.u1 - Y.throat, vt = (T.modes[0] === 'rail' ? 40 : 25) / 3.6; if (x - T.len < q.end) v = Math.min(v, x >= z0 ? vt : Math.sqrt(vt * vt + 2 * b * 0.86 * (z0 - x))); } return v; }
  /** Vitesse permise à un train à l'abscisse x, météo et aiguilles comprises (m/s). */
  permis(t: Train, x = t.s) { const T = this.typeOf(t); return Math.min(vmaxAt(this.path(t)!, x), (T.v * this.sky) / 3.6, this.aiguilles(t, T, T.b * this.env.grip, x), this.cond?.inc && this.cond.id === t.id ? limite(this.cond.inc, x) : 999); }
  /** Usure de la rame la plus fatiguée du train. */
  private worn(t: Train) { return t.um.reduce((a, i) => Math.max(a, this.byId.get(i)?.wear ?? 0), t.wear); }
  private fail(t: Train, l: Line) { t.brk = this.time + 300 + Math.random() * 900; const q = this.pos(t, 0); this.alert(tr`${l.name} : rame en panne, faute de révision. Dépannage en ${Math.round((t.brk - this.time) / 60)} min`, `fail${t.id}`, undefined, q?.x, q?.y); }

  private arrive(t: Train, l: Line, p: Path, T: TrainType, end: number) {
    t.s = end; t.v = t.a = 0; const i = t.stop, st = p.stops[i].st, fin = i === p.stops.length - 1;
    t.delay = this.time - (t.sched + p.arr[i]);
    if (t.dir > 1) { // circulation à vide
      if (!fin) { t.st = 'dwell'; t.stop = i + 1; t.t = this.time + (p.stops[i].rev ? 180 : 10); return; }
      if (t.dir > 3) { const w = t.wear; this.toDepot(t); t.wear = t.limp ? Math.max(w, 0.9) : w; t.limp = false; return; }
      return this.settle(t, st, (t.dir - 2) as 0 | 1, this.time + T.dwell);
    }
    l.delay = l.delay * 0.97 + Math.max(0, t.delay) * 0.03; const slow = T.fret ? 1 : gene(this.affluence(st)), moved = this.alightAll(t, st);
    if (fin) {
      if (t.delay > (T.fret ? 900 : T.modes[0] === 'rail' ? 300 : 180)) l.late++;
      const d = (1 - t.dir) as 0 | 1, ready = this.time + Math.max(T.turn, T.dwell + (moved / T.doors) * slow); t.load = []; t.pax = 0; this.settle(t, st, d, ready); t.ta = this.time; t.mv = moved; t.on = 0;
      const S = this.net.stations.get(st)!, full = (this.pocc.get(st)?.length ?? 0) >= S.platforms - 1, others = this.trains.filter((o) => o !== t && o.line === l.id && o.dir === d && o.st === 'term').length;
      const spare = this.opt.usure && this.worn(t) > 0.8 && this.trains.some((o) => o.line === l.id && o.st === 'depot' && o.wear < 0.5 && o.rep <= this.time);
      if (t.limp || ((spare || !this.useful(l, d, others, full ? 900 + T.turn : 1800 + T.turn)) && !(this.region.grand && this.garee(t, l, d, others)))) this.rentree(t);
      return;
    }
    t.st = 'dwell'; t.stop = i + 1; const on = this.board(t, i); t.ta = this.time; t.mv = moved; t.on = on; t.t = this.time + Math.max((T.fret && this.net.stations.get(st)?.site === undefined ? 60 : T.dwell) * (0.92 + Math.random() * 0.16), 8 + ((moved + on) / T.doors) * slow) + (p.stops[i].rev ? 240 : 0);
  }
  /** Met la rame à quai au départ du parcours d, prête à partir à l'heure t. */
  private settle(t: Train, st: number, d: 0 | 1, ready: number) {
    const T = this.typeOf(t), keep = t.holds.filter((h) => h.t === 'p' && h.key === st).slice(0, 1), S = this.net.stations.get(st)!, q = t.vq.find((x) => x.st === st), g = q && (-q.g as 1 | -1), Y = this.net.layout(S); for (const h of t.holds) if (!keep.includes(h)) this.free(t, h);
    t.dir = d; t.ln = []; this.tent.clear(); const P = this.path(t)!; t.st = 'term'; t.s = T.len; t.stop = 1; t.t = ready; t.wait = 0; t.why = ''; t.holds = keep.map((h) => ({ ...h, idx: 0, end: P.els[0].s1 })); t.vq = q ? [{ st, k: q.k, s: 0, g: g!, end: Y.u1 + Y.throat + 5, dv: q.k !== this.inline(t, P, S, Y, P.els[0]) }] : []; if (!keep.length) this.take(t, 0); t.ri = 1; t.ma = P.els[0].s1;
  }

  // ───────── Dépôts et ateliers ─────────
  private workshop() {
    if (!this.opt.usure) return;
    for (const t of this.trains) if (t.rep && t.rep <= this.time) { t.rep = 0; t.wear = 0; }
    for (const s of this.net.stations.values()) {
      if (!s.depot || !s.bays) continue; const here = this.trains.filter((t) => t.st === 'depot' && this.lines.get(t.line)?.dep === s.id); let free = s.bays - here.filter((t) => t.rep > this.time).length;
      for (const t of here.filter((q) => !q.rep && q.wear > 0.3).sort((a, b) => b.wear - a.wear)) { if (free-- <= 0) break; const l = this.lines.get(t.line)!, c = TRAIN[l.type].price * 4000 * Math.min(1.5, t.wear); t.rep = this.time + (2 + 2.5 * Math.min(1.5, t.wear)) * 3600; l.cost += c; this.book('trains', -c); }
    }
  }
  /** Emplacement proposé pour un dépôt le long d'une ligne. */
  suggestDepot(l: Line, slots: number, bays: number): DepotPlan | null {
    const P = this.paths.get(l.id)?.[0]; if (!P) return null; const T = TRAIN[l.type], L = P.legs, order = L.map((_, i) => i).sort((a, b) => Math.min(a, L.length - 1 - a) - Math.min(b, L.length - 1 - b));
    for (const i of order) { const e = this.net.edges.get(L[i].e)!, m = KINDS[e.kind].mode, D = DEPOT[m]; if (!T.modes.includes(m) || e.struct[0]?.[2] === 'tunnel' && m !== 'metro') continue; for (const f of e.len > 16000 ? [3000 / e.len, 1 - 3000 / e.len, 6500 / e.len, 1 - 6500 / e.len].sort((a, b) => ((a - b) * (i < L.length / 2 ? 1 : -1) * (L[i].fwd ? 1 : -1))) : [0.5, 0.25, 0.75]) for (const g of [1, -1]) { const q = atEdge(e.pts, e.cum, e.len * f), h = D.r + D.len + 5, p = this.net.planDepot(q.x - Math.sin(q.a) * h * g, q.y + Math.cos(q.a) * h * g, m, slots, bays, new Set([e.id])); if (!p.error) return p; } }
    return null;
  }

  // ───────── Aménagement des gares ─────────
  /** Occupation des quais : 1 quand ils sont pleins. */
  affluence(id: number) { const s = this.net.stations.get(id); return !s || s.depot || s.site !== undefined ? 0 : (this.stats.get(id)?.n ?? 0) / jauge(s, this.net.layout(s)); }
  /** Change un aménagement de gare ; renvoie ce qui l'empêche. */
  amenager(id: number, k: Poste, n: number): string | null {
    const s = this.net.stations.get(id); if (!s || s.depot || s.site !== undefined) return null; if (n < 0 || n > plafond(s, k)) return k === 'com' ? tr`Agrandis d’abord le bâtiment pour loger plus de boutiques` : tr`Niveau maximal atteint`; const c = this.net_(prix(s, k, n)); if (!this.afford(c)) return tr`Fonds insuffisants`;
    this.snapshot(tr`aménagement de gare`); const a: Amenage = { ...amenage(s) }; a[k] = n; s.am = a; a.com = Math.min(a.com, plafond(s, 'com')); this.commitLight(c); return null;
  }
  /** Effort d'entretien d'une gare. */
  soigner(id: number, e: Amenage['ent']) { const s = this.net.stations.get(id); if (s) { s.am = { ...amenage(s), ent: e }; this.dirty = true; } }
  private commitLight(cost: number) { this.book('travaux', -cost); const u = this.undo[this.undo.length - 1]; if (u) u.cost = cost; this.dirty = true; }
  /** Loyers, entretien et propreté, une fois par jour. */
  private gerer(): number {
    let cost = 0; for (const s of this.net.stations.values()) { if (!s.am) continue; const a = s.am, q = loyers(a, this.stats.get(s.id)?.day ?? 0); this.book('loyers', q.com + q.park); cost += entretien(s, a); a.etat += (VISE[a.ent] - a.etat) * 0.14; } return cost;
  }

  // ───────── Voyageurs ─────────
  stat(id: number): StStat { let s = this.stats.get(id); if (!s) this.stats.set(id, (s = { waiting: [], n: 0, day: 0, prev: 0, lost: 0 })); return s; }
  /** Amène des voyageurs sur les quais d'une ligne, pour un service écrit d'avance : part = remplissage visé au départ. */
  garnir(l: Line, part: number) { const n = l.stops.length, cap = TRAIN[l.type].cap; for (let i = 0; i < n - 1; i++) { const st = this.stat(l.stops[i]), ici = cap * part * (i ? 0.3 : 1), W = Array.from({ length: n - 1 - i }, (_, j) => (j === n - 2 - i ? 2 : 1)), tot = W.reduce((a, x) => a + x, 0); W.forEach((w, j) => { const q = Math.round((ici * w) / tot), to = l.stops[i + 1 + j]; if (q) { st.waiting.push({ to, fin: to, n: q, t: this.time, pr: 0, nx: TRAIN[l.type].nuit ? l.id : undefined }); st.n += q; } }); } }
  private enqueue(st: number, fin: number, n: number, pr = 0, ev?: number) {
    const A = this.asg; if (!A) return; let a = A.idx.get(st), b = A.idx.get(fin); if (a === undefined || b === undefined) return;
    let h = A.hop[a * A.n + b]; for (let k = 0; h <= -2 && k < 4; k++) { a = -2 - h; if (a === b) return; h = A.hop[a * A.n + b]; }
    if (h < 0) return; const to = A.ids[h], s = this.stat(A.ids[a]), q = s.waiting.find((x) => x.to === to && x.fin === fin && x.ev === ev);
    if (q) { q.t = (q.t * q.n + this.time * n) / (q.n + n); q.pr = (q.pr * q.n + pr * n) / (q.n + n); q.n += n; } else s.waiting.push({ to, fin, n, t: this.time, pr, ...(ev && { ev }) }); s.n += n; s.day += n;
  }
  private spawn(min: number) {
    const A = this.asg; if (A && this.lines.size) {
      const f = profile(this.hour);
      for (const p of A.pairs) { const w = p.am * f.am + p.pm * f.pm, r = ((w + p.day * f.day) / 60) * min; const n = r < 1e-7 ? 0 : poisson(r); if (n) this.enqueue(A.ids[p.a], A.ids[p.b], n, (A.fare[p.a * A.n + p.b] * (w * this.tarif.abo + p.day * f.day)) / (w + p.day * f.day)); }
    }
    for (const e of this.nuits) { const r = (((e.td - this.time) % 86400) + 86400) % 86400, n = r > 120 && r < 3000 ? poisson((e.n / 48) * min) : 0; if (n) { const s = this.stat(e.a), q = s.waiting.find((x) => x.nx === e.line && x.to === e.b); if (q) { q.t = (q.t * q.n + this.time * n) / (q.n + n); q.n += n; } else s.waiting.push({ to: e.b, fin: e.b, n, t: this.time, pr: e.pr, nx: e.line }); s.n += n; s.day += n; } }
    for (const s of this.stats.values()) for (let i = s.waiting.length - 1; i >= 0; i--) { const q = s.waiting[i], w = this.time - q.t; if (w > 2700) { const g = w > 7200 ? q.n : Math.ceil(q.n * 0.08); q.n -= g; s.n -= g; s.lost += g; if (q.n <= 0) s.waiting.splice(i, 1); } }
  }
  private board(t: Train, i: number): number { const n = this.embark(t, i); if (n) ligne(this.carnet, this.lines.get(t.line)!.type, this.day).pax += n; return n; }
  private embark(t: Train, i: number): number {
    const l = this.lines.get(t.line)!, T = this.typeOf(t), p = this.path(t)!, st = p.stops[i].st, s = this.stat(st); let room = T.cap - t.pax, on = 0;
    if (T.fret) return this.stow(t, st, i, p, T.fret); if (!s.waiting.length) return 0; const ahead = new Set(p.stops.slice(i + 1).map((q) => q.st));
    const list = s.waiting.filter((q) => ahead.has(q.to) && (q.nx ? q.nx === l.id : !T.nuit)).sort((a, b) => a.t - b.t);
    for (const q of list) {
      if (room <= 0) break; const n = Math.min(q.n, room); room -= n; on += n; q.n -= n; s.n -= n;
      // chaque ligne empruntée touche sa part du prix du trajet, selon la distance parcourue
      const z = this.net.stations.get(q.fin), y = this.net.stations.get(q.to)!, own = q.fin === q.to || !z ? 1 : this.net.gap(st, q.to) / Math.max(1, this.net.gap(st, q.to) + hyp(y.x - z.x, y.y - z.y)), pay = q.pr * own, pr = q.pr - pay;
      const g = t.load.find((x) => x.to === q.to && x.fin === q.fin && x.ev === q.ev); if (g) { g.pr = (g.pr * g.n + pr * n) / (g.n + n); g.n += n; } else t.load.push({ to: q.to, fin: q.fin, n, pr, ...(q.ev && { ev: q.ev }) });
      const km = this.net.gap(st, q.to) / 1000;
      const fare = pay * l.tar * n * MONTH, sub = (0.25 + this.diff.subsidy * km) * n * MONTH; this.book('billets', fare); this.book('subventions', sub); l.rev += fare + sub; l.pax += n;
    }
    s.waiting = s.waiting.filter((q) => q.n > 0); t.pax += on; l.load = l.load * 0.98 + (t.pax / T.cap) * 0.02; return on;
  }
  private alightAll(t: Train, st: number): number {
    if (TRAIN[this.lines.get(t.line)!.type].fret) return this.unload(t, st);
    let n = 0; t.load = t.load.filter((g) => { if (g.to !== st) return true; n += g.n; if (g.fin !== st) this.enqueue(st, g.fin, g.n, g.pr, g.ev); else { this.paxDay += g.n; const e = g.ev && this.events.find((q) => q.id === g.ev); if (e && e.emmenes) e.emmenes[st === e.st ? 0 : 1] += g.n; } return false; }); t.pax -= n; return n;
  }

  private reassign() {
    this.dirty = false; this.asgAt = this.time + 6 * 3600; const ids = new Map<number, number>(), sv: Service[] = [];
    const ix = (s: number) => { let i = ids.get(s); if (i === undefined) ids.set(s, (i = ids.size)); return i; };
    for (const l of this.lines.values()) {
      const P = this.paths.get(l.id); if (!P || !l.active || !l.fleet || !l.dep || l.shut || TRAIN[l.type].fret || TRAIN[l.type].nuit) continue;
      // l'intervalle réel dépend aussi du nombre de rames disponibles
      const real = (this.cycle(l) / 60 / l.fleet) * Math.min((l.um[0] + l.um[1]) / 2, this.umMax(l)), plan = (l.peak + l.off) / 2, h = Math.max(plan, real), wait = (h: number) => (h < 12 ? h / 2 : 6 + (h - 12) * 0.16), extra = Math.min(25, l.delay / 60) + Math.max(0, l.load - 0.75) * 25 + (l.tar - 1) * 9;
      const all = l.sv.reduce((a, q) => a + q.n, 0), one = l.sv.length < 2; for (const d of [0, 1] as const) {
        const Q = l.sv.map((_, i) => this.pathFor(l.id, d, i, 1)!), add = (stops: number[], arr: number[], dep: number[], h: number) => sv.push({ line: l.id, dir: d, stops: stops.map(ix), arr: arr.map((x) => x / 60), dep: dep.map((x) => x / 60), wait: wait(h), extra, min: one && this.opt.horaires && real <= plan * 1.05 ? l.min[d] : undefined, every: l.off });
        Q.forEach((p, i) => l.sv[i].n && add(p.stops.map((q) => q.st), p.arr, p.dep, (h * all) / l.sv[i].n)); if (one) continue;
        // entre deux gares desservies par tous les services, on prend le premier train qui passe
        const both = Q[0].stops.map((q) => q.st).filter((s) => Q.every((p, i) => !l.sv[i].n || p.stops.some((q) => q.st === s))), mean = (k: 'arr' | 'dep') => both.map((s) => Q.reduce((a, p, i) => a + (l.sv[i].n / all) * p[k][p.stops.findIndex((q) => q.st === s)], 0)); if (both.length > 1) add(both, mean('arr'), mean('dep'), h);
      }
    }
    const st = [...ids.keys()].map((id) => { const s = this.net.stations.get(id)!; const a = s.am ?? NU(); return { id, x: s.x, y: s.y, mode: s.mode, plus: attrait(s, a), loin: PORTEE[a.park], parc: a.park, corr: ESC[a.esc].g! * 2 }; });
    const links = this.net.links.flatMap(({ a, b }): [number, number][] => (ids.has(a) && ids.has(b) ? [[ids.get(a)!, ids.get(b)!]] : [])); this.asg = sv.length ? this.demand.assign(st, sv, this.tarif, links) : null; this.last = { st, sv, links };
    // réaiguille les voyageurs déjà en gare
    for (const [id, s] of this.stats) { const w = s.waiting; s.waiting = []; s.n = 0; const d = s.day; for (const q of w) if (!q.nx) this.enqueue(id, q.fin, q.n, q.pr, q.ev); else if (this.lines.has(q.nx)) { s.waiting.push(q); s.n += q.n; } s.day = d; }
    this.veillee();
  }
  /** Voyageurs des trains de nuit : seuls comptent un départ le soir et une arrivée le matin. */
  private veillee() {
    this.nuits = []; for (const l of this.lines.values()) {
      const T = TRAIN[l.type]; if (!T.nuit || !l.active || !l.fleet || !l.dep || l.shut || !this.paths.has(l.id)) continue;
      for (const d of [0, 1] as const) {
        const p = this.pathFor(l.id, d, 0, 1)!, out = [...new Set(this.plan(l, d, this.time, this.time + 86400).map((q) => q.t % 86400))], info = (k: number): StationInfo => { const s = this.net.stations.get(p.stops[k].st)!, a = s.am ?? NU(); return { id: s.id, x: s.x, y: s.y, mode: s.mode, plus: attrait(s, a), loin: PORTEE[a.park], parc: a.park }; };
        for (const t0 of out) {
          const h = (s: number) => ((t0 + s) / 3600) % 24, A = p.stops.map((_, k) => k).filter((k) => k < p.stops.length - 1 && (h(p.dep[k]) >= 19 || h(p.dep[k]) < 1)), B = p.stops.map((_, k) => k).filter((k) => k && h(p.arr[k]) >= 5 && h(p.arr[k]) < 11.5); if (!A.length || !B.length) continue;
          const S = A.map(info), D = B.map(info), pr = (a: number, b: number) => price(this.tarif, S[a], D[b]) + 12; // le prix de la couchette
          for (const q of this.demand.night(S, D, pr)) if (p.arr[B[q.b]] - p.dep[A[q.a]] > 4.5 * 3600) { const ha = h(p.arr[B[q.b]]), hd = h(p.dep[A[q.a]]); this.nuits.push({ line: l.id, dir: d, a: S[q.a].id, b: D[q.b].id, n: (q.n / out.length) * (ha >= 6 && ha <= 9.5 ? 1 : 0.55) * (hd >= 20 && hd <= 23.6 ? 1 : 0.7), td: (t0 + p.dep[A[q.a]]) % 86400, pr: pr(q.a, q.b) }); }
        }
      }
    }
    // deux trains de nuit sur le même trajet se partagent les voyageurs
    const c = new Map<string, Set<number>>(), key = (e: Nuit) => `${e.a}_${e.b}`; for (const e of this.nuits) { const k = key(e); c.set(k, (c.get(k) ?? new Set()).add(e.line)); } for (const e of this.nuits) e.n /= c.get(key(e))!.size;
  }
  private last: { st: StationInfo[]; sv: Service[]; links: [number, number][] } | null = null;
  /** Répartition des voyageurs avec d'autres tarifs, sans rien changer à la partie ; `won` reçoit les trajets faits en train entre zones. */
  trial(t: Tarif, won?: (i: number, j: number, n: number) => void): Assignment | null { return this.last?.sv.length ? this.demand.assign(this.last.st, this.last.sv, t, this.last.links, won) : null; }
  setTarif(p: Partial<Tarif>) { Object.assign(this.tarif, p); this.dirty = true; }
  /** Prix d'un billet entre deux gares. */
  fareOf(a: number, b: number) { return price(this.tarif, this.net.stations.get(a)!, this.net.stations.get(b)!); }
  /** Départs prévus au terminus d entre deux instants, avec leur service. */
  plan(l: Line, d: 0 | 1, t0: number, t1: number): { t: number; sv: number }[] {
    const o: { t: number; sv: number }[] = []; let t = l.next[d], j = 0; for (let k = 0; k < 400 && t > t0; k++) { t -= this.headway(l, t - 1); if (this.inService(l, t)) { j--; if (t < t1 && t >= t0) o.unshift({ t, sv: this.svAt(l, d, j) }); } }
    t = l.next[d]; j = 0; for (let k = 0; k < 800 && t < t1; k++) { if (this.inService(l, t)) { if (t >= t0) o.push({ t, sv: this.svAt(l, d, j) }); j++; t = this.after(l, d, t); } else t = this.after(l, d, this.nextStart(l, t, d), true); } return o;
  }
  /** Prochains départs d'une gare, comme sur un tableau d'affichage. */
  departures(id: number, max = 10): Departure[] {
    const o: Departure[] = [], now = this.time;
    for (const l of this.lines.values()) {
      const P = this.paths.get(l.id); if (!P || !l.fleet || l.shut) continue;
      for (const d of [0, 1] as const) {
        const end = last(P[d].stops).st, at = (p: Path | null | undefined) => (p && end !== id ? p.stops.findIndex((q) => q.st === id) : -1), dest = this.net.stations.get(end)?.name ?? '', nom = (i: number) => (l.sv.length > 1 ? l.sv[i]?.name ?? '' : ''); if (at(P[d]) < 0) continue;
        for (const t of this.trains) {
          if (t.line !== l.id || t.dir !== d || t.st === 'depot' || t.st === 'term' || t.st === 'um') continue; const p = this.path(t), i = at(p); if (i < 0) continue; const here = t.st === 'dwell' && t.stop === i + 1; if (!here && t.stop > i) continue;
          const q = t.vq.find((x) => x.st === id), h = t.sched + p!.dep[i]; o.push({ t: h, line: l, dest, delay: Math.max(0, here ? now - h : t.delay), state: here ? 'quai' : 'approche', voie: q ? this.trackName(id, q.k) : null, train: t.id, sv: nom(t.sv) });
        }
        if (!l.active) continue; let due = l.next[d]; const w = this.trains.filter((t) => t.line === l.id && t.dir === d && t.st === 'term').sort((a, b) => a.t - b.t);
        for (let k = 0, j = 0, n = 0; n < max && k < 200 && due < now + 5 * 3600; k++) {
          if (!this.inService(l, due)) { due = this.after(l, d, this.nextStart(l, due, d), true); continue; }
          const sv = this.svAt(l, d, j), p = this.pathFor(l.id, d, sv, 1), i = at(p), t = i === 0 ? w[j] : undefined, v = t?.vq.find((x) => x.st === id); j++; if (i >= 0) { n++; o.push({ t: due + p!.dep[i], line: l, dest, delay: Math.max(0, now - due), state: t ? 'quai' : 'prevu', voie: v ? this.trackName(id, v.k) : null, train: t?.id ?? 0, sv: nom(sv) }); } due = this.after(l, d, due);
        }
      }
    }
    return o.sort((a, b) => a.t + a.delay - b.t - b.delay).slice(0, max);
  }

  // ───────── Événements ─────────
  setOptions(o: Partial<Options>) {
    Object.assign(this.opt, o); if (o.chantiers === false) this.deliver(true); if (o.evenements === false) { for (const e of this.events) this.endEvent(e); this.events = []; } if (o.evenements) this.nextEv = this.time + 4 * 3600;
    if (o.usure === false) for (const t of this.trains) { t.wear = t.rep = t.brk = 0; t.limp = false; } if (o.horaires !== undefined) { for (const l of this.lines.values()) this.schedule(l); this.dirty = true; }
  }
  private endEvent(e: GameEvent) { if (e.on && e.edges) { for (const i of e.edges) { const q = this.net.edges.get(i); if (q) { delete q.slow; delete q.fault; } } this.changed(); } e.on = false; }
  addEvent(e: GameEvent) { this.events.push(e); }
  private happen(min: number) {
    if (!this.opt.evenements) return;
    if (this.time > this.nextEv) { this.nextEv = this.time + (9 + Math.random() * 18) * 3600; const E = this.events.filter((q) => !q.fini); if (E.length < 3) { const e = draw(this); if (e && !E.some((q) => q.k === e.k || (WEATHER[q.k] && WEATHER[e.k]))) { this.events.push(e); if (e.k !== 'signal') this.alert(tr`Annoncé : ${e.title}`, `ev${e.id}`, e.st, e.x, e.y); } } }
    for (const e of this.events) {
      if (e.renf && !e.fini) this.tenir(e); if (!e.on && this.time >= e.t0 && this.time < e.t1) { e.on = true; if (e.edges) { for (const i of e.edges) { const q = this.net.edges.get(i); if (q) { q.slow = partiel(q, e.n!); q.fault = e.k === 'signal'; } } this.changed(); } this.alert(e.title, `on${e.id}`, e.st, e.x, e.y); }
      if (e.k === 'affluence' && e.st && this.asg) { // arrivées dans les 2 h avant, retours dans l'heure et demie qui suit 2 h de spectacle
        const go = this.time > e.t0 - 7200 && this.time < e.t0, home = this.time > e.t0 + 7200 && this.time < e.t0 + 12600, A = this.asg, b = A.idx.get(e.st); if ((go || home) && b !== undefined) { const P = A.pairs.filter((p) => p.b === b), W = P.reduce((a, p) => a + p.am + p.day, 0); if (W) for (const p of P) { const n = poisson(((e.n! * (p.am + p.day)) / W) * (min / (go ? 120 : 90))); if (n) { (e.venus ??= [0, 0])[go ? 0 : 1] += n; e.emmenes ??= [0, 0]; go ? this.enqueue(A.ids[p.a], e.st, n, A.fare[p.a * A.n + b], e.id) : this.enqueue(e.st, A.ids[p.a], n, A.fare[p.a * A.n + b], e.id); } } }
      }
      if (this.time >= e.t1) this.endEvent(e); if (e.venus && !e.fini && this.time >= periode(e)[1]) { e.fini = true; delete e.plus; }
    }
    this.events = this.events.filter((e) => this.time < (e.venus ? periode(e)[1] + 43200 : e.t1)); // après l'événement, son bilan reste affiché une demi-journée
  }
  /** Renfort possible, recalculé quand l'heure, les lignes ou les rames changent. */
  private prevu = new Map<number, { clef: string; r: Renfort | null }>();
  renfort(e: GameEvent): Renfort | null {
    const clef = `${Math.floor(this.time / 3600)}/${this.net.rev}/${this.asg?.total ?? 0}/${[...this.lines.values()].map((l) => `${l.id}.${l.fleet}.${l.peak}.${l.off}.${l.eve}.${l.um}.${l.active}.${l.type}.${l.start}.${l.end}`)}`, p = this.prevu.get(e.id); if (p?.clef === clef) return p.r;
    const r = prevoir(this, e); this.prevu.set(e.id, { clef, r }); return r;
  }
  /** Renforce les lignes d'un événement avec les rames disponibles, ou y renonce. */
  renforcer(e: GameEvent, oui = true) { e.renf = oui; e.go = false; delete e.plus; if (oui) this.tenir(e); this.manageAt = 0; }
  /** Tient le renfort à jour jusqu'à l'événement ; à son début, une ligne déjà fermée rouvre. */
  private tenir(e: GameEvent) {
    const [a, b] = periode(e); if (e.go || this.time >= b) return; const r = this.renfort(e); e.plus = r?.lignes.filter((q) => q.rames || !q.avant || q.h < q.avant).map(({ id, h, um }) => ({ id, h, um })); if (this.time < a) return;
    e.go = true; for (const q of e.plus ?? []) { const l = this.lines.get(q.id); if (l && Math.min(...l.next) > this.time + this.lead(l, 0) + q.h * 60) this.schedule(l); }
  }

  // ───────── Fin de journée ─────────
  private newDay() {
    let infra = 0, gares = 0, fixed = 0;
    for (const e of this.net.edges.values()) if (!e.imported || this.used().has(e.id)) infra += (e.len / 1000) * e.tracks * KINDS[e.kind].maint * 1000 * (e.sig === 2 ? 1.2 : 1) * (e.imported && this.region.grand ? 0.3 : 1) / 12; // les voies nationales sont partagées avec d'autres trains : on n'en paie qu'une part
    const served = new Set([...this.lines.values()].flatMap((l) => l.stops)); for (const s of this.net.stations.values()) if (s.depot) gares += (DEPOT[s.mode].maint * 1000 * (s.depot + 4 * (s.bays ?? 0))) / 12; else if (served.has(s.id)) gares += (STATION[s.mode].maint * 1000 * s.platforms) / 12; gares += this.gerer();
    for (const l of this.lines.values()) { const f = l.fleet * TRAIN[l.type].fixed * 1000; fixed += f; l.cost += f; }
    this.book('infra', -infra); this.book('gares', -gares); this.book('trains', -fixed); this.book('interets', (-this.debt * 0.035) / 12);
    let nt = 0, lt = 0; for (const l of this.lines.values()) { nt += l.trips; lt += l.late + l.cancelled; l.paxY = l.pax; l.revY = l.rev; l.costY = l.cost; l.tripsY = l.trips; l.lateY = l.late + l.cancelled; l.pax = l.rev = l.cost = l.trips = l.late = l.cancelled = 0; }
    this.hist.push({ day: this.day, pax: this.paxDay, money: this.money, led: this.led, punct: nt ? Math.max(0, 1 - lt / nt) : 1 }); if (this.hist.length > 400) this.hist.shift();
    this.led = emptyLedger(); this.paxPrev = this.paxDay; this.paxDay = 0; this.day++; this.usedCache = null; this.fretPrev = this.fretDay; this.fretDay = 0; for (const f of this.cargo) { f.prev = f.got; f.got = 0; if (this.terminals(f.a).length && this.terminals(f.b).length) evolve(f); } for (const [e, f] of this.flow) { f[1] = f[0]; f[0] = 0; if (!this.net.edges.has(e)) this.flow.delete(e); } this.live();
    for (const s of this.stats.values()) { s.prev = s.day; s.day = 0; s.lost = 0; }
    if (!this.diff.infinite) { if (this.money < 0) { this.red++; this.alert(this.diff.fail ? tr`Trésorerie négative : faillite dans ${Math.max(0, 7 - this.red)} jour${7 - this.red > 1 ? 's' : ''}` : tr`Trésorerie négative`, 'red'); } else this.red = 0; if (this.diff.fail && this.red >= 7 && !this.over) { this.over = true; this.onGameOver?.(); } }
    const pas = avancer(this); if (pas.length) { for (const e of pas) this.book('contrats', e.prime); this.onEtape?.(pas); }
    if (this.opt.contrats) for (const m of clore(this, (v) => this.book('contrats', v), () => this.id++)) this.alert(m.t, `ct${this.day}${m.t}`, undefined, m.x, m.y);
    if (this.defi) { const w = this.defi.fin; for (const t of juger(this, this.defi)) this.alert(t, t); if (w === null && this.defi.fin !== null) this.onDefi?.(); }
  }
  /** Les quartiers bien desservis se développent ; la demande suit tous les cinq jours. */
  private live() { const A = this.asg; if (!this.opt.villes || !A) return; const B = this.region.zones; for (let i = 0; i < B.length; i++) this.grow[i] += this.grow[i] * growth(B[i], A.zoneShare[i], this.grow[i]); if (this.day % 5 === 0) { this.demand.grow(this.grow); this.dirty = true; } }
  private usedCache: Set<number> | null = null;
  used() { if (!this.usedCache) this.usedCache = new Set([...this.paths.values()].flatMap((p) => p[0].legs.map((l) => l.e))); return this.usedCache; }
  alert(text: string, key: string, st?: number, x?: number, y?: number) {
    if (this.alerts.some((a) => a.key === key && this.time - a.t < 14400)) return; const s = st !== undefined ? this.net.stations.get(st) : null;
    this.alerts.unshift({ t: this.time, text, key, x: s?.x ?? x, y: s?.y ?? y }); if (this.alerts.length > 40) this.alerts.pop();
  }

  /** Position d'un point du train situé `back` mètres derrière l'avant. */
  pos(t: Train, back: number): { x: number; y: number; a: number; tun: boolean; e: number; g: number } | null {
    const p = this.path(t); return p ? this.posOn(p, t.s - back) : null;
  }
  /** Position à l'abscisse x d'un parcours. */
  posOn(p: Path, x: number) {
    const s = Math.max(0, Math.min(p.L, x)); let lo = 0, hi = p.legs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p.legs[m].s0 <= s) lo = m; else hi = m - 1; }
    const g = p.legs[lo], e = this.net.edges.get(g.e)!, u = g.fwd ? s - g.s0 : g.s1 - s, q = atEdge(e.pts, e.cum, u);
    return { ...q, a: g.fwd ? q.a : q.a + Math.PI, tun: e.struct.some((k) => k[2] === 'tunnel' && u >= k[0] && u <= k[1]), e: g.fwd ? e.id : -e.id, g: lo };
  }

  // ───────── Sauvegarde ─────────
  toJSON() {
    return { v: 2, region: this.region.id, regionName: this.region.name, diff: this.diff.id, opt: this.opt, net: this.net.toJSON(), lines: [...this.lines.values()], trains: this.trains.map(({ holds, ri, ma, ...t }) => t), time: this.time, money: this.money, debt: this.debt, tarif: this.tarif, flow: [...this.flow], cargo: this.cargo.filter((f) => f.stock || f.k !== 1 || f.got || f.prev).map((f) => [f.a, f.b, f.g, +f.k.toFixed(4), Math.round(f.stock), f.got, f.prev]), fretDay: this.fretDay, fretPrev: this.fretPrev, grow: this.opt.villes ? this.grow.map((v) => +v.toFixed(4)) : null, defi: this.defi, contrats: this.contrats, carnet: this.carnet, car: this.car, day: this.day, paxDay: this.paxDay, paxPrev: this.paxPrev, red: this.red, over: this.over, liv: this.liv, led: this.led, hist: this.hist, stats: [...this.stats], events: this.events, nextEv: this.nextEv, id: this.id };
  }
  private load(j: any) {
    this.net = Network.from(this.terrain, j.net); for (const l of j.lines) this.lines.set(l.id, { min: [0, 0], depot: 0, dep: 0, sv: [OMNIBUS()], k: [0, 0], um: [1, 1], voie: 'auto', quais: {}, eff: l.stops, soon: 0, shut: false, tar: 1, ...l });
    this.flow = new Map(j.flow ?? []); if (j.tarif) this.tarif = j.tarif; else { const f = j.fare ?? 1; this.tarif.base *= f; this.tarif.km *= f; } if (j.grow?.length === this.grow.length) { this.grow = j.grow; this.demand.grow(this.grow); }
    for (const k of ['time', 'money', 'debt', 'day', 'paxDay', 'paxPrev', 'red', 'over', 'led', 'hist', 'id'] as const) (this as any)[k] = j[k]; this.liv = j.liv ?? null;
    this.defi = j.defi ?? null; if (j.car) this.engager(j.car); this.contrats = j.contrats ?? []; this.fretDay = j.fretDay ?? 0; this.fretPrev = j.fretPrev ?? 0; for (const [a, b, g, k, stock, got, prev] of j.cargo ?? []) { const f = this.cargo.find((q) => q.a === a && q.b === b && q.g === g); if (f) Object.assign(f, { k, stock, got, prev }); }
    this.carnet = { ...CARNET(), ...j.carnet }; this.led = { ...emptyLedger(), ...this.led }; for (const h of this.hist) h.led = { ...emptyLedger(), ...h.led };
    this.opt = { ...NO_OPT, ...j.opt }; this.events = j.events ?? []; this.nextEv = j.nextEv ?? this.time + 20 * 3600;
    this.stats = new Map(j.stats); for (const s of this.stats.values()) for (const q of s.waiting) q.pr ??= 2; this.trains = j.trains.map((t: any) => ({ a: 0, vq: [], ln: [], wear: 0, km: 0, brk: 0, limp: false, rep: 0, um: [], sv: 0, let: 0, ...t, load: t.load.map((g: Load) => ({ ...g, pr: g.pr ?? 0 })), holds: [], ri: 0, ma: 0 })); for (const t of this.trains) this.byId.set(t.id, t);
    // parcours d'abord, trains ensuite : on les considère inchangés
    const paths = () => { for (const l of this.lines.values()) { const T = TRAIN[l.type], R = this.resolve(l, T); if ('why' in R) continue; const p = R.p, P: LinePaths = [p, reversePath(this.net, p, T), null, null, null, null]; if (l.dep) for (const d of [0, 1] as const) { const q = depotPath(this.net, l.dep, d ? last(R.eff) : R.eff[0], R.eff, T, R.shut || shut(this.net.stations.get(l.dep) ?? {})); P[2 + d] = q; P[4 + d] = q && reversePath(this.net, q, T); } this.paths.set(l.id, P); } };
    paths(); this.changed(); if ((j.v ?? 1) >= 2) return;
    // parties d'avant les dépôts : on en offre un à chaque ligne qui n'en atteint aucun
    let n = 0; for (const l of this.lines.values()) if (l.fleet && !l.dep && !l.error) { const need = Math.max(6, Math.ceil((l.fleet * slotsOf(TRAIN[l.type]) * 1.4) / 2) * 2), p = this.suggestDepot(l, need, 1); if (p && typeof this.buildDepot(p, need, 1, true) !== 'string') n++; }
    for (const d of this.net.stations.values()) if (d.depot) { const u = this.depotUse(d.id).used; if (u * 1.25 > d.depot) d.platforms = d.depot = Math.ceil((u * 1.25) / 2) * 2; }
    this.undo = []; if (n) this.alert(n > 1 ? tr`Nouveauté : ${n} dépôts t’ont été offerts pour tes rames` : tr`Nouveauté : un dépôt t’a été offert pour tes rames`, 'depots');
  }
}
