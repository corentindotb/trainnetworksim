import { mot, nombre, tr } from '../core/langue';
import { DEPOT, KINDS, LINE_COLORS, slotsOf, STATION, TRAIN, type TrackKind, depotMax } from '../core/catalog';
import type { Carte } from '../core/analyse';
import { angDiff, at, Projection } from '../core/geo';
import type { Anchor, DepotPlan, Level, Plan, Reshape } from '../core/network';
import type { Mode, Region } from '../core/region';
import { buildPath } from '../core/routing';
import { DEFI } from '../core/defis';
import { GANTRY, Sim } from '../core/sim';
import type { Metal } from '../core/succes';
import { noter } from './defis';
import type { Tarif } from '../core/tarif';
import { Basemap } from './basemap';
import { compagnie, idCarriere, inscrire } from './compagnie';
import { consigner } from './palmares';
import { guideDe } from './tuto';
import { eur } from './parts';
import { Camera } from './camera';
import { Painter, type Sel, type Temps, type View } from './draw';
import { store, type SaveMeta } from './io';
import type { Cours, Grade } from '../core/services';
import { clore, type Demande } from './ecole';
import { setSetting, settings } from './settings';
import { Ecoute } from './ambiance';
import { jouer, morceau, musique, suivante } from './son';
import { acte, clef, ecrit, touche, type Acte } from './touches';
import { tenir, VEILLE, type Niveau } from '../core/conduite';
import { CAMERAS, Poste, type Camera3 } from './monde/poste';
import type { Geste } from './monde/instruments';

export type Tool = 'select' | 'track' | 'station' | 'depot' | 'line' | 'demolish' | 'reshape';
export type Panel = 'lines' | 'money' | 'help' | 'fleet' | 'events' | 'tarifs' | 'objectifs' | 'plan' | 'carriere' | 'musee' | null;
/** Bonne nouvelle affichée en grand, quelques secondes. */
export interface Gain { titre: string; text: string; detail?: string; metal?: Metal } // metal : un trophée ; sinon, une étoile
/** Secondes simulées par seconde réelle : 1 correspond au temps réel. */
export const SPEEDS = [0, 1, 10, 60, 400, 2000];
/** Allures du temps quand on conduit. */
export const ALLURES = [1, 2, 4, 8];
const PAN: Partial<Record<Acte, [number, number]>> = { haut: [0, 1], bas: [0, -1], gauche: [1, 0], droite: [-1, 0] };

export class Game {
  cam = new Camera(); speed = 0; lastSpeed = 2; tool: Tool = 'select'; sel: Sel = null; hover: Sel = null; follow = false;
  track: { kind: TrackKind; tracks: number; elec: boolean; level: Level } = { kind: 'rail', tracks: 2, elec: true, level: 'auto' };
  station: { platforms: number; len: number; mode: Mode; fret?: boolean } = { platforms: 2, len: 220, mode: 'rail' }; stationInfo: { cost: number; name: string; site?: number } | null = null; stationWhy = '';
  anchors: Anchor[] = []; cursor: Anchor | null = null; plan: Plan | null = null;
  line = { picks: [] as number[], omni: true, type: 'regio', edit: 0, own: false }; // own : modèle choisi à la main
  lineErr = ''; lineStops: number[] = []; linePath: { e: number }[] | null = null;
  layers = { ghost: true, density: false, lines: true, labels: true, fret: false }; panel: Panel = 'help'; menu: 'pause' | 'reglages' | 'partie' | null = null; graph = 0; gare = 0; evt = 0; carte: Carte | null = null; zones: Tarif | null = null; tip: { x: number; y: number; l: string[] } | null = null; tab: 'service' | 'arrets' | 'voies' | 'comptes' = 'service'; under = false; deep: boolean | null = null; liv: number | null = null; dock = true; pickFor = 0; // catalogue : 0 pour consulter, -1 pour l'outil Ligne, sinon la ligne à équiper
  depot = { mode: 'rail' as Mode, slots: 6, bays: 1 }; depotPlan: DepotPlan | null = null; shift = false; ctrl = false; private turn = 0;
  edit: { id: number; own: Map<number, [number, number]>; moves: Map<number, [number, number]>; r: Reshape | null; on: number } | null = null; private played = 0; private clock = 0;
  toasts: { id: number; text: string; bad: boolean }[] = []; saveId: string; saveName: string; savedAt = 0; unsaved = false; fps = 0;
  bord = 0; regard = 1; dedans = true; allure = 1; saute = false; conseil = true; poste: Poste | null = null; choix = 0; cours: Cours | null = null; fin: null | { ok: boolean; mieux: boolean; gagne: number; grade: Grade | null } = null; part = false; sortir: (q: Demande | null, nom?: string) => void = () => {}; private finit = 0; private tenue = new Map<string, 1 | -1>(); private bip = 0; private avant: { x: number; y: number; k: number; speed: number } | null = null; // train à bord duquel on est, zoom choisi, vue d'avant
  private subs = new Set<() => void>(); private base!: Basemap; private paint!: Painter; private raf = 0; private last = 0; private lastDay = 0; private box!: HTMLElement; private cv!: HTMLCanvasElement; private ro!: ResizeObserver; private moveDirty = false; mouse = { x: 0, y: 0, in: false }; private keys = new Map<string, [number, number]>(); private off: (() => void)[] = []; private acc = 0;

  constructor(readonly region: Region, readonly sim: Sim, save?: SaveMeta) {
    this.img = save?.img; this.saveId = save?.id ?? `p-${Date.now()}`; this.saveName = save?.name ?? mot(region.name); this.lastDay = sim.day; if (save) this.panel = null;
    this.layers.ghost = !!sim.car || ![...sim.net.edges.values()].some((e) => e.imported);
    if (save) this.guide = guideDe(save.id);
    if (sim.car) { if (!save) { this.saveId = idCarriere(region.id); this.saveName = compagnie()?.nom ?? mot(region.name); this.panel = 'carriere'; } this.track = { ...this.track, tracks: 1, elec: sim.car.lic.includes('ter') }; this.line.type = sim.autorise([this.line.type]); sim.onEtape = (e) => { this.gains.push(...e.map((q) => ({ titre: tr`Étape franchie`, text: q.text, detail: tr`Une étoile et ${eur(q.prime)} de prime` }))); this.emit(); }; }
    sim.onGameOver = () => { jouer('gong', { v: 0.9 }); this.setSpeed(0); this.emit(); }; sim.onDefi = () => { jouer('gong', { v: 0.9 }); this.setSpeed(0); this.emit(); }; if (sim.defi && !save) this.panel = 'objectifs';
  }
  on(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  emit() { for (const f of this.subs) f(); }
  toast(text: string, bad = false, son = bad ? 'refus' : 'valider') { if (son) jouer(son, { v: 0.8 }); const id = Date.now() + Math.random(); this.toasts = [...this.toasts.slice(-3), { id, text, bad }]; setTimeout(() => { this.toasts = this.toasts.filter((t) => t.id !== id); this.emit(); }, 4200); this.emit(); }

  private taille = () => {};
  mount(box: HTMLElement) {
    musique('jeu');
    this.box = box; const m = document.createElement('div'); m.className = 'fond'; this.cv = document.createElement('canvas'); this.cv.className = 'reseau'; this.cv.tabIndex = 0; this.cv.setAttribute('aria-label', tr`Carte du réseau`); box.append(m, this.cv);
    this.base = new Basemap(m, this.region, new Projection(this.region.lon, this.region.lat)); this.paint = new Painter(this.cv.getContext('2d')!, this.region);
    const size = (this.taille = () => { const w = box.clientWidth, h = box.clientHeight, d = Math.min(2, devicePixelRatio); this.cam.w = w; this.cam.h = h; this.cv.width = w * d; this.cv.height = h * d; this.paint.g.setTransform(d, 0, 0, d, 0, 0); this.base.resize(); });
    size(); this.cam.setup(this.region.half, this.region.grand ? 1.35 : 2.2); this.line.omni = !this.region.grand;
    const c = this.region.places.find((p) => this.region.name.startsWith(p[0]) && p[3] < 2), z = c ?? [...this.region.zones].sort((a, b) => b.pop / b.size - a.pop / a.size).map((q) => ['', q.x, q.y] as const)[0]; if (z) this.cam.follow(z[1], z[2]); this.ro = new ResizeObserver(size); this.ro.observe(box); this.input(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  /** Bornes de la carte d'analyse affichée. */
  get scale() { return this.paint?.extra.scale ?? null; }
  /** Vrai quand le fond de carte est dessiné. */
  get shown() { return !!this.base?.ready; }
  private tinte = -1e9; // dernier son de recette du jour
  unmount() { cancelAnimationFrame(this.raf); this.poste?.fermer(); this.poste = null; this.ecoute.couper(); this.ro.disconnect(); this.off.forEach((f) => f()); this.base.destroy(); this.box.replaceChildren(); }

  guide = -1; cibles: { x: number; y: number; t: string }[] = []; // partie guidée : étape en cours, et points à montrer sur la carte
  private ecoute = new Ecoute(this); private annonces = 0; gains: Gain[] = []; // étoiles et succès à annoncer, l'un après l'autre
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (dt > 0) this.fps = this.fps * 0.95 + (1 / dt) * 0.05;
    if (this.speed && !this.sim.over && !this.decorManque) {
      const C = this.sim.cond, tient = C && C.phase !== 'fin'; if (this.saute && (!tient || (C.phase !== 'attente' && C.phase !== 'echange'))) this.saute = false;
      if (tient) { C.rythme = this.allure; const d = [...this.tenue.values()].pop(); if (d) tenir(C, d, dt); if (C.niveau === 'expert' && C.veille > VEILLE && !C.urg && this.clock - this.bip > 0.7) { this.bip = this.clock; jouer('clic', { v: 1 }); } }
      let todo = dt * (tient ? (this.saute ? 60 : this.allure) : SPEEDS[this.speed]); const t0 = performance.now();
      // au-delà de 14 ms de calcul par image, on préfère ralentir le temps que saccader
      while (todo > 1e-4 && performance.now() - t0 < 14) { const s = Math.min(1, todo); this.sim.step(s); todo -= s; }
      if (this.cours) { if (this.cours.suivre(this.sim, dt * (this.saute ? 60 : this.allure))) { jouer('valider', { v: 0.8 }); this.emit(); } if (C && !this.fin && (this.cours.reussie || C.phase === 'fin') && (this.finit += dt) > (this.cours.reussie ? 2.2 : 0.8)) { clore(this); this.setSpeed(0); this.emit(); } }
      if (this.cours) this.lastDay = this.sim.day; this.played += dt; const every = settings.auto === 'jour' ? 0 : settings.auto === 'non' ? Infinity : +settings.auto * 60;
      if (every ? this.played > every : this.sim.day !== this.lastDay) { this.played = 0; void this.save(true); } if (this.sim.day !== this.lastDay) { const hier = this.sim.hist[this.sim.hist.length - 1], now = performance.now(); if (hier && Object.values(hier.led).reduce((a, x) => a + x, 0) > 0 && now - this.tinte > 20000) { this.tinte = now; jouer('piece', { v: 0.5 }); } noter(this.sim.defi, this.sim.day); this.gains.push(...inscrire(this.region.id, this.sim), ...consigner(this.saveId, this.saveName, this.sim)); } this.lastDay = this.sim.day;
    }
    if (settings.anim) this.clock += dt; this.ecoute.tic(dt); if (this.gains.length !== this.annonces) { if (this.gains.length > this.annonces) jouer(this.gains[this.gains.length - 1].metal !== undefined ? 'succes' : 'etoile', { v: 0.9 }); this.annonces = this.gains.length; }
    const v = 700 * dt; if (this.bord) this.accompagne(dt); else if (this.keys.size) { let x = 0, y = 0; for (const [a, b] of new Set(this.keys.values())) { x += a; y += b; } this.cam.pan(x * v, y * v); }
    if (this.follow && this.sel?.t === 'train') { const f = this.sim.trains.find((q) => q.id === this.sel!.id), t = f && this.sim.leader(f), p = t && t.st !== 'depot' && this.sim.pos(t, 0); if (p) this.cam.follow(p.x, p.y); }
    if (!this.bord) this.cam.tick(dt); if (this.moveDirty) { this.moveDirty = false; this.point(); }
    if (!this.photo && !this.bord && (this.vers += dt) > 90 && this.base.ready) { this.vers = 0; void this.vignette().then((i) => { if (i) this.img = i; }); }
    if (!this.decor(dt)) { this.base.sync(this.cam); this.paint.frame(this.sim, this.cam, this.view()); }
    this.acc += dt; if (this.acc > (this.bord ? 0.07 : 0.25)) { this.acc = 0; this.emit(); }
  };
  /** Le temps attend que le décor soit construit autour du train conduit. */
  get decorManque() { return !!this.bord && !!this.sim.cond && this.vue !== 'carte' && (!this.poste || this.poste.pret < 1); }
  private view(): View {
    const F = this.photo; if (F) return { heure: F.heure, temps: F.temps, pur: true, layers: { ghost: false, density: false, lines: true, labels: F.noms, fret: false }, sel: null, hover: null, plan: null, pts: [], cursor: null, stationGhost: null, linePick: [], linePath: null, tool: 'select', magnet: false, ray: null, reshape: null, depot: null, night: true, anim: settings.anim, filet: false, t: this.clock, carte: null, zones: null, ring: false, bord: 0, dedans: false, cibles: [] };
    const T = this.tool, l = this.sel?.t === 'line' ? this.sim.paths.get(this.sel.id)?.[0].legs : null;
    const c = this.cursor, seen = this.mouse.in, l0 = this.anchors[this.anchors.length - 1], E = this.edit && this.sim.net.edges.get(this.edit.id);
    const ring = T === 'station' && !!this.station.fret, freight = ring || (T === 'line' && !!TRAIN[this.line.type].fret && this.line.picks.length > 0);
    return { ring, layers: freight ? { ...this.layers, fret: true } : this.layers, sel: this.sel, hover: this.hover, plan: T === 'track' ? this.plan : null, pts: T === 'track' ? this.anchors : [], cursor: T === 'track' && c && seen ? { x: c.x, y: c.y, on: !!c.snap, real: !!c.real } : null, stationGhost: T === 'station' && c && seen ? { x: c.x, y: c.y, ok: !!this.stationInfo } : null, linePick: T === 'line' ? this.lineStops : [], linePath: T === 'line' ? this.linePath : l ?? null, tool: T,
      magnet: T === 'track' && this.ctrl, ray: T === 'track' && this.shift && !this.ctrl && l0 && c && seen ? { x0: l0.x, y0: l0.y, x1: c.x, y1: c.y, turn: this.turn } : null, depot: T === 'depot' && seen ? this.depotPlan : null, night: settings.night, anim: settings.anim, filet: settings.filet, cibles: this.cibles, bord: this.bord, dedans: this.bord > 0 && this.dedans, t: this.clock, carte: this.carte, zones: this.zones,
      reshape: T === 'reshape' && this.edit && E ? { r: this.edit.r, id: E.id, pts: this.grips(), on: this.edit.on } : null };
  }

  // ───────── À bord ─────────
  /** Point de vue en cours : gardé d'un trajet à l'autre, à part pour la conduite et pour le voyage. */
  get vue(): Camera3 { return !this.bord ? 'carte' : this.sim.cond ? settings.vue : settings.vueBord; }
  voir(v: Camera3) { setSetting(this.sim.cond ? 'vue' : 'vueBord', v); if (v !== 'carte' && !this.sim.cond && this.speed > 2) this.setSpeed(2); this.poste?.recentrer(); this.emit(); }
  /** Image en trois dimensions quand on est à bord ; faux s'il faut montrer la carte. */
  private decor(dt: number): boolean {
    const v = this.vue; if (!this.bord || (v === 'carte' && !this.sim.cond)) return false; const s = this.sim, q = s.trains.find((x) => x.id === this.bord), t = q && s.leader(q); if (!t || t.st === 'depot' || !s.path(t)) return false;
    if (this.poste?.perdu) { this.poste = null; setSetting(s.cond ? 'vue' : 'vueBord', 'carte'); this.toast(tr`La carte graphique ne répond plus : retour à la carte`, true); return false; }
    try { const P = (this.poste ??= new Poste(s)); P.cam = v; return P.image(this.paint.g, this.cam.w, this.cam.h, this.cv.width / this.cam.w, t, s.cond?.id === t.id && s.cond.phase !== 'fin' ? s.cond : null, dt, this.clock, this.speed ? (s.cond ? this.allure : SPEEDS[this.speed]) : 0); } catch (e) { console.error(e); this.poste = null; setSetting(s.cond ? 'vue' : 'vueBord', 'carte'); this.toast(tr`Le décor en 3D n’a pas pu s’afficher : retour à la carte`, true); return false; }
  }
  /** Geste sur le pupitre, à la souris ou au clavier. */
  geste(g: Geste) {
    const s = this.sim, C = s.cond; if (!C) return; if (g === 'portes') return this.portes(); if (g === 'klaxon') { jouer(s.typeOf(s.trains.find((t) => t.id === C.id)!).fret ? 'klaxon-lourd' : 'klaxon', { sur: 'trains', v: 0.9 }); s.klaxonner(); } else jouer('clic', { v: 0.7 });
    if (g === 'radio') { const e = s.radio(); this.toast(e ?? tr`Régulateur : je vérifie, attends mon autorisation`, false); } else if (g === 'urgence') s.urgence(); else if (g === 'veille') s.acquitter(); else if (g === 'essuie' && this.poste) this.poste.essuie = !this.poste.T?.essuie; this.emit();
  }
  /** La caméra reste un peu en avant du train, et recule quand il va vite. */
  private accompagne(dt: number) {
    const q = this.sim.trains.find((x) => x.id === this.bord), t = q && this.sim.leader(q), p = t && t.st !== 'depot' ? this.sim.pos(t, 0) : null; if (!t || !p) return; const c = this.cam, bas = c.h * 0.11, k1 = Math.max(0.35, Math.min(9, (Math.min(c.w * 0.6, c.h) * 0.5 * this.regard) / (62 + t.v * (this.sim.cond ? 5.5 : 4.5)))), f = settings.anim ? 1 - Math.exp(-dt * 2.2) : 1, k = c.k * Math.pow(k1 / c.k, f), ah = Math.min(t.v * 4 + 12, (Math.min(c.w, c.h) * 0.22) / k) - 30;
    const X = p.x + Math.cos(p.a) * ah, Y = p.y + Math.sin(p.a) * ah - bas / k, z = settings.anim ? 1 - Math.exp(-dt * 6) : 1; c.k = k; const far = Math.hypot(X - c.x, Y - c.y) * k > c.w * 1.5, vx = Math.cos(p.a) * t.v, vy = Math.sin(p.a) * t.v, m = this.speed && !this.sim.over ? dt * (this.sim.cond ? this.allure : SPEEDS[this.speed]) : 0; c.follow(far ? X : c.x + vx * m + (X - c.x - vx * m) * z, far ? Y : c.y + vy * m + (Y - c.y - vy * m) * z); c.goto(c.x, c.y, k);
  }
  monter(id: number) { if (!this.bord) this.avant = { x: this.cam.x, y: this.cam.y, k: this.cam.k, speed: this.speed }; this.bord = id; this.regard = 1; this.follow = false; this.setTool('select'); this.sel = null; this.panel = null; this.carte = null; if (this.speed === 0 || this.speed > 2) this.setSpeed(this.speed ? 2 : 1); this.emit(); }
  descendre() { if (this.cours) { if (this.fin) return this.sortir(null); this.part = true; this.setSpeed(0); this.emit(); return; } this.sim.lacher(); this.bord = 0; this.choix = 0; this.tenue.clear(); this.poste?.fermer(); this.poste = null; this.cv.style.cursor = ''; this.saute = false; this.keys.clear(); const a = this.avant; this.avant = null; if (a) this.cam.goto(this.cam.x, this.cam.y, Math.max(a.k, 0.02)); this.emit(); }
  /** Passe au train en service suivant, sur tout le réseau. */
  suivant(d: 1 | -1) { const T = this.sim.trains.filter((t) => t.st !== 'depot' && t.st !== 'um' && t.dir < 2), i = T.findIndex((t) => t.id === this.bord); if (!T.length) return this.toast(tr`Aucun train en service`, true); this.monter(T[(i + d + T.length) % T.length].id); }
  /** Demande le niveau, puis donne les commandes. */
  demander(id: number) { this.choix = id; this.emit(); }
  conduire(id: number, niveau: Niveau = settings.niveau, incidents = settings.incidents) { this.choix = 0; const e = this.sim.conduire(id, niveau, incidents); if (e) return this.toast(e, true); if (this.bord !== this.sim.cond!.id) this.monter(this.sim.cond!.id); this.allure = 1; if (!this.speed || this.speed > 1) this.setSpeed(1); this.emit(); }
  portes() { const e = this.sim.portes(); if (e) this.toast(e, true); this.emit(); }

  // ───────── Outils ─────────
  setTool(t: Tool) { this.tool = t; this.anchors = []; this.plan = null; this.edit = null; this.depotPlan = null; this.hover = null; this.line.picks = []; this.line.edit = 0; this.refreshLine(); if (t !== 'select') this.sel = null; this.moveDirty = true; this.emit(); }
  /** Poignées de la voie en cours de retouche, à leur position actuelle. */
  grips(): [number, number][] { const e = this.edit && this.sim.net.edges.get(this.edit.id); if (!e) return []; return this.sim.net.handles(e).map((s, i) => { const q = at(e.pts, e.cum, s), m = this.edit!.moves.get(i); return [q.x + (m?.[0] ?? 0), q.y + (m?.[1] ?? 0)]; }); }
  startEdit(id: number) { this.setTool('reshape'); this.edit = { id, own: new Map(), moves: new Map(), r: null, on: -1 }; const e = this.sim.net.edges.get(id)!; this.cam.fit(Math.min(e.pts[0], e.pts[e.pts.length - 2]), Math.min(e.pts[1], e.pts[e.pts.length - 1]), Math.max(e.pts[0], e.pts[e.pts.length - 2]), Math.max(e.pts[1], e.pts[e.pts.length - 1])); this.emit(); }
  endEdit(ok: boolean) { const E = this.edit; if (ok && E?.r) { const e = this.sim.reshape(E.r); if (e) return this.toast(e, true); this.toast(tr`Voie déplacée`); } this.setTool('select'); if (E && this.sim.net.edges.has(E.id)) this.select({ t: 'edge', id: E.id }); }
  setSpeed(i: number) { if (i) this.lastSpeed = i; this.speed = i; this.emit(); }
  select(s: Sel, center = false) {
    if (this.bord) { if (s?.t === 'train') { const q = this.sim.trains.find((t) => t.id === s.id); if (q && !this.sim.cond) this.monter(this.sim.leader(q).id); } return; } this.sel = s; this.follow = false; if (s && this.panel) this.panel = null;
    if (center && s) { if (s.t === 'station') { const q = this.sim.net.stations.get(s.id)!; this.cam.goto(q.x, q.y, Math.max(this.cam.k, 0.12)); } if (s.t === 'site') { const q = this.sim.sites[s.id]; this.cam.goto(q.x, q.y, this.cam.k); } if (s.t === 'line') { const l = this.sim.lines.get(s.id)!, S = l.stops.map((i) => this.sim.net.stations.get(i)!).filter(Boolean); if (S.length) this.cam.fit(Math.min(...S.map((q) => q.x)), Math.min(...S.map((q) => q.y)), Math.max(...S.map((q) => q.x)), Math.max(...S.map((q) => q.y))); } }
    this.emit();
  }
  setKind(k: TrackKind) { this.track.kind = k; const m = KINDS[k].mode; this.station = { mode: m, platforms: 2, len: STATION[m].len }; this.depot.mode = m; if (this.anchors.length) this.replan(); this.emit(); }
  replan() { const a = this.cursor && this.mouse.in ? [...this.anchors, this.cursor] : this.anchors; this.plan = a.length > 1 ? this.sim.net.plan(a, this.track) : null; }
  build() {
    if (this.anchors.length < 2) return; const p = this.sim.net.plan(this.anchors, this.track), e = this.sim.buildTrack(p);
    if (e) this.toast(e, true); else { this.moveDirty = true; jouer('gravier', { v: 0.6 }); this.toast(tr`Voie construite : ${nombre(p.len / 1000, 1, 1)} km`, false, 'metal'); this.anchors = []; this.plan = null; } this.emit();
  }
  undo() { if (this.tool === 'track' && this.anchors.length) { this.anchors.pop(); this.replan(); } else { const l = this.sim.undoLast(); this.toast(l ? tr`Annulé : ${l}` : tr`Rien à annuler`); if (this.sel && this.sel.t !== 'train' && this.sel.t !== 'line') this.sel = null; } this.emit(); }

  catalogue(pick = 0) { this.pickFor = pick; this.panel = 'fleet'; this.emit(); }
  show(p: Panel) { this.panel = this.panel === p ? null : p; this.emit(); }
  refreshLine() {
    const { picks, omni, type } = this.line, T = TRAIN[type]; this.lineErr = ''; this.lineStops = picks.slice(); this.linePath = null; if (picks.length < 2) return;
    const p = buildPath(this.sim.net, picks, T); if ('why' in p) { this.lineErr = p.why; return; } this.linePath = p.legs; if (!omni) return;
    const out: number[] = []; const last = p.stopEl[p.stopEl.length - 1];
    p.els.forEach((e, i) => { if (e.t !== 'p' || i > last) return; const s = this.sim.net.stations.get(e.key)!; if (p.stopEl.includes(i) || (T.modes.includes(s.mode) && s.len >= T.len - 5 && !!T.fret === (s.site !== undefined))) if (out[out.length - 1] !== s.id) out.push(s.id); }); this.lineStops = out;
  }
  finishLine() {
    if (this.lineStops.length < 2 || this.lineErr) return this.toast(this.lineErr || tr`Choisis au moins deux gares`, true);
    const ed = this.line.edit && this.sim.lines.get(this.line.edit), stops = this.lineStops.slice(); let id: number;
    if (ed) { this.sim.updateLine(ed, { stops }); id = ed.id; }
    else { const used = [...this.sim.lines.values()].map((l) => l.color), l = this.sim.addLine(stops, this.line.type, LINE_COLORS.find((c) => !used.includes(c)) ?? LINE_COLORS[this.sim.lines.size % LINE_COLORS.length]); id = l.id; }
    this.line.own = false; this.setTool('select'); this.select({ t: 'line', id }); this.dock = true; const l = this.sim.lines.get(id)!; if (l.error) this.toast(l.error, true);
  }
  editLine(id: number) { const l = this.sim.lines.get(id)!; this.setTool('line'); this.line = { picks: l.stops.slice(), omni: false, type: l.type, edit: id, own: true }; this.refreshLine(); this.emit(); }

  /** Dépôt placé tout seul près d'un terminus de la ligne, si l'endroit s'y prête. */
  autoDepot(id: number) {
    const l = this.sim.lines.get(id)!, n = Math.min(depotMax(this.region.grand), Math.max(4, Math.ceil(this.sim.needed(l) * slotsOf(TRAIN[l.type]) * 1.25))), p = this.sim.suggestDepot(l, n, this.sim.opt.usure ? 1 : 0); if (!p) return this.toast(tr`Aucun emplacement libre le long de la ligne : place le dépôt à la main`, true);
    const r = this.sim.buildDepot(p, n, this.sim.opt.usure ? 1 : 0); if (typeof r === 'string') return this.toast(r, true); this.sim.updateLine(l, { depot: r.id }); this.toast(tr`${r.name} construit : ${n} places`); this.cam.goto(r.x, r.y, 0.6); this.emit();
  }

  // ───────── Souris et clavier ─────────
  private hit(px: number, py: number): Sel {
    const c = this.cam; if (this.tool === 'select') for (const t of this.sim.trains) { if (t.st === 'depot' || t.st === 'um') continue; const q = this.paint.target(this.sim, t, c); if (q && Math.hypot(q.x - px, q.y - py) < q.r) return { t: 'train', id: t.id }; }
    let b: Sel = null, d = 1e9; for (const h of this.paint.hits) { const q = Math.hypot(h.x - px, h.y - py); if (q < h.r + 3 && q < d && !(h.site ? this.tool !== 'select' : this.tool === 'line' && this.sim.net.stations.get(h.id)?.depot)) { d = q; b = { t: h.site ? 'site' : 'station', id: h.id }; } } if (b) return b;
    const a = this.sim.net.snap(c.wx(px), c.wy(py), 9 / c.k); return a.snap?.t === 'edge' ? { t: 'edge', id: a.snap.id } : null;
  }
  point() {
    const { x, y } = this.mouse, c = this.cam, but = this.cibles.find((q) => Math.hypot(c.sx(q.x) - x, c.sy(q.y) - y) < 24), wx = but && this.tool !== 'select' ? but.x : c.wx(x), wy = but && this.tool !== 'select' ? but.y : c.wy(y), net = this.sim.net, tip = this.carte && this.tool === 'select' ? this.paint.extra.probe(this.sim, c, this.carte, x, y) : null; if (tip || this.tip) { this.tip = tip && { x, y, l: tip }; this.emit(); }
    if (this.tool === 'track') { this.cursor = this.aim(wx, wy); this.replan(); }
    else if (this.tool === 'depot') { const D = this.depot; this.cursor = { x: wx, y: wy, snap: null }; this.depotPlan = net.planDepot(wx, wy, D.mode, D.slots, D.bays); if (this.depotPlan.cost) this.depotPlan.cost = this.sim.net_(this.depotPlan.cost); }
    else if (this.tool === 'reshape') { this.cursor = null; const G = this.grips(), i = G.findIndex(([gx, gy]) => Math.hypot(c.sx(gx) - x, c.sy(gy) - y) < 15); if (this.edit) this.edit.on = i; this.cv.style.cursor = i >= 0 ? 'grab' : 'default'; return; }
    else if (this.tool === 'station') { const S = this.station; this.cursor = net.snap(wx, wy, 18 / c.k, S.mode); const a = this.cursor; this.deep = net.deepAt(a); const busy = a.snap?.t === 'node' && net.nodes.get(a.snap.id)!.st; const site = S.fret ? this.sim.siteAt(a.x, a.y) : null; this.stationWhy = busy ? tr`Emplacement déjà occupé.` : !a.snap && !(this.deep ?? this.under) && this.sim.terrain.isWater(a.x, a.y) ? tr`Impossible de construire sur l’eau.` : S.fret && !site ? tr`Vise dans l’un des cercles : le terminal doit être proche du site qu’il dessert.` : ''; this.stationInfo = this.stationWhy || Math.max(Math.abs(wx), Math.abs(wy)) > this.region.half ? null : { cost: this.sim.net_(net.stationCost(S.mode, S.platforms, S.len, a.x, a.y, !site && (this.deep ?? this.under)) + (site ? GANTRY : 0)), name: site ? site.name : net.stationName(a.x, a.y, S.mode), site: site?.id }; }
    else { this.cursor = null; const h = this.hit(x, y); this.hover = this.tool === 'line' && h?.t !== 'station' ? null : h; this.cv.style.cursor = this.hover ? 'pointer' : this.tool === 'select' ? 'grab' : 'crosshair'; return; }
    this.cv.style.cursor = 'crosshair';
  }
  /** Point visé par l'outil Voie : accroché au réseau, tout droit avec Maj, sur la ligne réelle avec Ctrl. */
  private aim(x: number, y: number): Anchor {
    const net = this.sim.net, k = this.cam.k, mode = KINDS[this.track.kind].mode, l = this.anchors[this.anchors.length - 1]; this.turn = 0;
    if (this.ctrl) { const m = net.guide.nearest(x, y, 70 / k, mode); if (m) { const s = net.snap(m.x, m.y, 14 / k, mode); if (l && !l.real) { const q = net.guide.nearest(l.x, l.y, 80, mode); if (q) l.real = q.real; } return s.snap ? { ...s, real: m.real } : { x: m.x, y: m.y, snap: null, real: m.real }; } }
    if (this.shift && l) { const q = net.straight(this.anchors, this.track, x, y), s = net.snap(q.x, q.y, 14 / k, mode); this.turn = q.turn; if (s.snap && Math.abs(angDiff(Math.atan2(s.y - l.y, s.x - l.x), Math.atan2(q.y - l.y, q.x - l.x))) < 0.012) return s; return { x: q.x, y: q.y, snap: null }; }
    return net.snap(x, y, 15 / k, mode);
  }
  private drag(px: number, py: number) { const E = this.edit!, e = this.sim.net.edges.get(E.id); if (!e || E.on < 0) return; const q = at(e.pts, e.cum, this.sim.net.handles(e)[E.on]); E.own.set(E.on, [this.cam.wx(px) - q.x, this.cam.wy(py) - q.y]);
    // les poignées voisines accompagnent le mouvement : la courbe reste douce
    E.moves = new Map(this.sim.net.handles(e).map((_, i): [number, [number, number]] => { const o = E.own.get(i); if (o) return [i, o]; let x = 0, y = 0, n = 0; E.own.forEach(([dx, dy], j) => { const w = [0, 0.62, 0.22, 0.05][Math.abs(i - j)] ?? 0; x += dx * w; y += dy * w; n += w; }); return [i, n > 1 ? [x / n, y / n] : [x, y]]; }).filter(([, m]) => m[0] || m[1])); E.r = this.sim.net.reshape(E.id, E.moves); }
  private click() {
    this.point(); const T = this.tool; if (T === 'reshape') return;
    if (T === 'depot') { const p = this.depotPlan, D = this.depot; if (!p) return; if (p.error) return this.toast(p.error, true); const r = this.sim.buildDepot(this.sim.net.planDepot(this.cursor!.x, this.cursor!.y, D.mode, D.slots, D.bays), D.slots, D.bays); if (typeof r === 'string') return this.toast(r, true); this.toast(tr`${r.name} construit : ${D.slots} places`); this.setTool('select'); this.select({ t: 'station', id: r.id }); return; }
    if (T === 'select') { if (this.hover) jouer('clic', { v: 0.7 }); this.select(this.hover); return; }
    if (T === 'track') { const a = this.cursor!, l = this.anchors[this.anchors.length - 1]; if (l && Math.hypot(l.x - a.x, l.y - a.y) * this.cam.k < 6) { this.build(); return; } this.anchors.push(a); jouer('clic', { v: 0.7, vite: 0.8 }); this.replan(); this.emit(); return; }
    if (T === 'station') { if (!this.stationInfo) return this.toast(this.stationWhy || tr`Hors de la région`, true); const r = this.sim.buildStation(this.cursor!, this.station.mode, this.station.platforms, this.station.len, this.under, this.stationInfo.site); typeof r === 'string' ? this.toast(r, true) : r.site !== undefined ? this.toast(tr`${r.name} construit`) : this.toast(tr`${STATION[r.mode].label} créé${r.mode === 'tram' ? '' : 'e'} : ${r.name}`); this.moveDirty = true; return; }
    if (!this.hover) return;
    if (T === 'line') return this.pickLine(this.hover.id);
    if (T === 'demolish' && (this.hover.t === 'edge' || this.hover.t === 'station')) { this.sim.demolish(this.hover.t as 'edge' | 'station', this.hover.id); this.toast(tr`Démoli. ${ecrit(touche('annuler'))} pour annuler`, false, 'gravier'); this.hover = null; }
  }
  /** Ajoute une gare à la ligne en cours, ou retire la dernière ; le modèle suit : tramway, métro, train ou fret. */
  pickLine(id: number) {
    const L = this.line, p = L.picks, S = this.sim.net.stations.get(id)!; if (p[p.length - 1] === id) p.pop(); else { const T = TRAIN[L.type]; if (!p.length && !L.edit && (!T.modes.includes(S.mode) || !!T.fret !== (S.site !== undefined))) { L.own = false; L.type = S.site !== undefined ? 'fcont' : S.mode === 'rail' ? this.sim.autorise(this.region.grand ? ['tgv', 'ic', 'regio'] : ['regio']) : S.mode === 'metro' ? 'metro52' : 'tram32'; } p.push(id); }
    if (TRAIN[L.type].fret && !L.own && !L.edit && p.length > 1) L.type = this.sim.bestFret(p); else if (this.region.grand && !L.own && !L.edit && p.length > 1 && S.mode === 'rail') L.type = this.sim.bestLong(p); this.refreshLine(); this.emit();
  }
  private input() {
    const cv = this.cv, on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, k: K | string, f: (e: any) => void, o?: any) => { el.addEventListener(k, f, o); this.off.push(() => el.removeEventListener(k, f, o)); };
    let down: { x: number; y: number; b: number; moved: boolean; grip: boolean } | null = null;
    const mods = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => { const c = e.ctrlKey || e.metaKey; if (e.shiftKey !== this.shift || c !== this.ctrl) { this.shift = e.shiftKey; this.ctrl = c; this.moveDirty = true; } };
    on(cv, 'pointerdown', (e: PointerEvent) => { cv.focus({ preventScroll: true }); cv.setPointerCapture(e.pointerId); mods(e); this.point(); if (this.vue !== 'carte' && this.poste) { const r = cv.getBoundingClientRect(), q = this.poste.appuyer(e.clientX - r.left, e.clientY - r.top, r.width, r.height, e.button === 2); if (q) this.geste(q); return; } down = { x: e.clientX, y: e.clientY, b: e.button, moved: false, grip: this.tool === 'reshape' && !!this.edit && this.edit.on >= 0 }; });
    on(cv, 'pointermove', (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(); mods(e); if (this.vue !== 'carte' && this.poste) { const P = this.poste, a = P.vise; cv.style.cursor = P.bouger(e.clientX - r.left, e.clientY - r.top, r.width, r.height); this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true }; if (a !== P.vise) this.emit(); return; } if (down?.grip) { this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true }; cv.style.cursor = 'grabbing'; this.drag(this.mouse.x, this.mouse.y); return; } if (down) { if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true; if (this.bord) return; if (down.moved) { this.cam.pan(e.clientX - r.left - this.mouse.x, e.clientY - r.top - this.mouse.y); this.follow = false; cv.style.cursor = 'grabbing'; } }
      this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true }; if (!down?.moved) this.moveDirty = true;
    });
    on(cv, 'pointerup', (e: PointerEvent) => { this.poste?.lacher(); const r = cv.getBoundingClientRect(); this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true }; const d = down; down = null; if (!d) return; mods(e); this.moveDirty = true; if (d.grip) { this.emit(); return; } if (d.moved) return; if (d.b === 0) this.click(); else if (d.b === 2) { if (this.tool === 'track') this.anchors.length > 1 ? this.build() : this.setTool('select'); else if (this.tool === 'line') this.finishLine(); else if (this.tool === 'reshape') this.endEdit(true); else this.setTool('select'); } });
    on(cv, 'pointerleave', () => { this.mouse.in = false; this.hover = null; this.tip = null; if (this.tool === 'track') this.replan(); });
    on(cv, 'contextmenu', (e: Event) => e.preventDefault());
    on(cv, 'wheel', (e: WheelEvent) => { e.preventDefault(); const r = cv.getBoundingClientRect(), dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY; if (this.vue !== 'carte' && this.poste) { this.poste.molette(dy); return; } if (this.bord) { this.regard = Math.max(0.15, Math.min(4, this.regard * Math.exp(-dy * 0.0015))); return; } this.cam.zoom(Math.exp(-dy * (e.ctrlKey && Math.abs(dy) < 50 ? 0.01 : 0.0022)), e.clientX - r.left, e.clientY - r.top); this.moveDirty = true; }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => {
      mods(e); if ((e.target as HTMLElement).closest?.('input,select,textarea')) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); return; } const k = e.key, c = clef(e);
      if (this.photo) { const a = acte(c, 'jeu'); if (k === 'Escape' || a === 'photo') this.finPhoto(); else if (a && a in PAN) { this.keys.set(e.code, PAN[a]!); e.preventDefault(); } else if (a === 'plus' || a === 'moins') this.cam.zoom(a === 'plus' ? 1.25 : 0.8, this.cam.w / 2, this.cam.h / 2); return; }
      const plein = this.panel === 'fleet' || this.panel === 'plan' || this.panel === 'musee'; if (this.menu || this.graph || this.gare || plein) { if (k === 'Escape') { if (plein) this.panel = null; else if (this.gare) this.gare = 0; else if (this.graph) this.graph = 0; else if (this.menu === 'pause') this.closeMenu(); else this.menu = 'pause'; this.emit(); } return; }
      const C = this.bord && this.sim.cond?.phase !== 'fin' ? this.sim.cond : null, a = e.altKey ? null : acte(c, C ? 'conduite' : this.bord ? 'bord' : 'jeu'); if (a) e.preventDefault(); const neuf = !e.repeat;
      if (this.choix) { if (k === 'Escape') { this.choix = 0; this.emit(); } return; } if (this.part || this.fin) { if (k === 'Escape') { if (this.part) { this.part = false; this.setSpeed(1); } else this.sortir(null); } return; } if (this.bord && k === 'Escape') { this.descendre(); return; }
      switch (a) {
        case 'muet': if (neuf) { setSetting('muet', !settings.muet); this.toast(settings.muet ? tr`Son coupé` : tr`Son remis`); } return;
        case 'morceau': if (neuf) { suivante(); const m = morceau(); if (m) this.toast(tr`Musique : ${m}`); } return;
        case 'photo': if (neuf) this.debutPhoto(); return;
        case 'pause': case 'halte': if (neuf) this.setSpeed(this.speed ? 0 : this.lastSpeed); return;
        case 'tirer': case 'freiner': if (neuf) this.tenue.set(e.code, a === 'tirer' ? 1 : -1); return;
        case 'neutre': this.sim.manier(0); this.emit(); return;
        case 'portes': case 'klaxon': case 'radio': case 'urgence': case 'veille': case 'essuie': if (neuf) this.geste(a); return;
        case 'camera': if (neuf) { const i = CAMERAS.findIndex((q) => q.id === this.vue); this.voir(CAMERAS[(i + 1) % CAMERAS.length].id); } return;
        case 'centrer': this.poste?.recentrer(); return;
        case 'avant': case 'apres': this.suivant(a === 'avant' ? -1 : 1); return;
        case 'annuler': this.undo(); return;
        case 'enregistrer': if (neuf) void this.save(); return;
        case 'plus': case 'moins': this.cam.zoom(a === 'plus' ? 1.5 : 1 / 1.5, this.cam.w / 2, this.cam.h / 2); return;
        case 'haut': case 'bas': case 'gauche': case 'droite': this.keys.set(e.code, PAN[a]!); return;
        case 'v1': case 'v2': case 'v3': case 'v4': case 'v5': { const n = +a[1]; if (C) { this.allure = ALLURES[n - 1]; this.emit(); } else if (!this.bord || n < 4) { if (this.vue !== 'carte' && n > 2) setSetting('vueBord', 'carte'); this.setSpeed(n); } return; }
        case 'select': case 'track': case 'station': case 'depot': case 'line': case 'demolish': if (neuf) this.setTool(a); return;
      }
      if (this.bord) return;
      if (k === 'Escape') { if (this.tool === 'track' && this.anchors.length) { this.anchors = []; this.plan = null; this.emit(); } else if (this.tool === 'reshape') this.endEdit(false); else if (this.tool !== 'select') this.setTool('select'); else if (this.panel || this.sel) { this.panel = null; this.select(null); } else this.openMenu(); }
      else if (k === 'Enter' && !(e.target as HTMLElement).closest?.('button')) this.tool === 'track' ? this.build() : this.tool === 'reshape' ? this.endEdit(true) : this.tool === 'line' && this.finishLine(); else if (k === 'Backspace' && this.tool === 'track') this.undo();
    });
    on(window, 'keyup', (e: KeyboardEvent) => { mods(e); this.keys.delete(e.code); this.tenue.delete(e.code); }); on(window, 'blur', () => { this.keys.clear(); this.tenue.clear(); this.shift = this.ctrl = false; this.moveDirty = true; });
  }

  // ───────── Mode photo ─────────
  photo: { heure: number; temps: Temps; noms: boolean } | null = null; private vitesse = 0;
  debutPhoto() { if (this.photo || this.sim.cond) return; this.vitesse = this.speed; this.speed = 0; this.menu = null; this.keys.clear(); this.tip = null; this.tool = 'select'; this.hover = null; this.carte = null; this.photo = { heure: this.sim.hour, temps: this.sim.events.some((e) => e.on && e.k === 'pluie') ? 'pluie' : this.sim.events.some((e) => e.on && e.k === 'neige') ? 'neige' : this.sim.events.some((e) => e.on && e.k === 'tempete') ? 'tempete' : 'clair', noms: false }; this.emit(); }
  /** Photo de la vue, sans l'interface, sur environ 3 840 points de large. */
  async cliche(): Promise<Blob | null> {
    const w = this.cam.w, h = this.cam.h, D = Math.min(4, 4096 / w, 4096 / h, Math.max(2, 3840 / w)), o = document.createElement('canvas'), x = o.getContext('2d')!; o.width = Math.round(w * D); o.height = Math.round(h * D); await this.base.image(x, o.width, o.height, D);
    this.cv.width = o.width; this.cv.height = o.height; this.paint.g.setTransform(D, 0, 0, D, 0, 0); this.paint.frame(this.sim, this.cam, this.view()); x.drawImage(this.cv, 0, 0); this.taille(); this.paint.frame(this.sim, this.cam, this.view()); return new Promise((f) => o.toBlob(f, 'image/png'));
  }
  /** Petite image de la partie, pour la liste des sauvegardes. */
  async vignette(): Promise<string | undefined> {
    try { const o = document.createElement('canvas'), x = o.getContext('2d')!, r = Math.max(320 / this.cam.w, 180 / this.cam.h), W = this.cam.w * r, H = this.cam.h * r; o.width = 320; o.height = 180; await this.base.image(x, W, H, 0, (320 - W) / 2, (180 - H) / 2); x.drawImage(this.cv, (320 - W) / 2, (180 - H) / 2, W, H); return o.toDataURL('image/jpeg', 0.72); } catch { return undefined; }
  }
  private img: string | undefined; private vers = 88; // dernière image de la partie, refaite de temps en temps : enregistrer en fermant ne doit rien attendre
  finPhoto() { this.photo = null; this.keys.clear(); this.speed = this.vitesse; this.emit(); }

  private resume = 0;
  openMenu() { if (!this.bord) void this.vignette().then((i) => { if (i) this.img = i; }); this.resume = this.speed; this.speed = 0; this.menu = 'pause'; this.emit(); }
  closeMenu() { this.menu = null; if (this.resume) this.speed = this.resume; this.resume = 0; this.emit(); }
  async save(auto = false): Promise<boolean> {
    if (this.cours) return true; // une leçon ou un service ne s'enregistre pas : seul son résultat compte
    const s = this.sim, km = [...s.net.edges.values()].reduce((q, e) => q + e.len, 0) / 1000;
    const m: SaveMeta = { id: this.saveId, name: this.saveName, region: this.region.id, regionName: this.region.name, diff: s.diff.id, day: s.day, money: s.money, when: Date.now(), km: Math.round(km), lines: s.lines.size, pax: s.paxPrev, img: this.img, defi: s.defi?.id, car: s.car ? true : undefined }; this.gains.push(...inscrire(this.region.id, s), ...consigner(this.saveId, this.saveName, s));
    try { await store.write(m.id, JSON.stringify(m), JSON.stringify(s.toJSON())); if (this.region.id.startsWith('osm-') && !this.savedAt) await store.write(this.region.id, null, JSON.stringify(this.region)); this.savedAt = Date.now(); this.unsaved = false; if (!auto) this.toast(tr`Partie enregistrée`); return true; } catch (e) { this.toast(tr`Enregistrement impossible : ${(e as Error).message}`, true); return false; }
  }
}
