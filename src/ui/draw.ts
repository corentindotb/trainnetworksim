// Dessin du réseau, des gares, des dépôts, des étiquettes et des trains sur le canevas superposé.
import { tr } from '../core/langue';
import { DEPOT, GOODS, KINDS, slotsOf, TRAIN, UM_GAP } from '../core/catalog';
import { reach } from '../core/fret';
import { at, clamp, cumul, simplify, slice, type Flat } from '../core/geo';
import { LANE, laneAt, lanesOf, type DepotPlan, type Layout, type Network, type Plan, type Reshape, type Station, type TEdge } from '../core/network';
import type { Region } from '../core/region';
import type { Sim, Train } from '../core/sim';
import type { Carte } from '../core/analyse';
import { shut } from '../core/chantier';
import type { Tarif } from '../core/tarif';
import type { Camera } from './camera';
import { Couches } from './couches';
import { drawCars, drawFar, pose, type Car } from './train3d';

export type Sel = { t: 'station' | 'edge' | 'train' | 'line' | 'site'; id: number } | null;
/** Temps qu'il fait, tel qu'on peut le choisir pour une photo. */
export type Temps = 'clair' | 'pluie' | 'neige' | 'tempete';
export interface View {
  heure?: number; temps?: Temps; pur?: boolean; // mode photo : heure et temps choisis, sans repères ni panneaux
  layers: { ghost: boolean; density: boolean; lines: boolean; labels: boolean; fret: boolean };
  sel: Sel; hover: Sel; plan: Plan | null; pts: { x: number; y: number; real?: any }[]; cursor: { x: number; y: number; on: boolean; real: boolean } | null; stationGhost: { x: number; y: number; ok: boolean } | null;
  linePick: number[]; linePath: { e: number }[] | null; tool: string; magnet: boolean; ray: { x0: number; y0: number; x1: number; y1: number; turn: number } | null;
  reshape: { r: Reshape | null; id: number; pts: [number, number][]; on: number } | null; depot: DepotPlan | null; night: boolean; anim: boolean; filet: boolean; t: number; carte: Carte | null; zones: Tarif | null; ring: boolean; bord: number; dedans: boolean; cibles: { x: number; y: number; t: string }[]; // bord : train suivi de près ; dedans : toits ôtés ; ring : portée des sites de fret, quand on place un terminal
}
import { Vie } from './vie';
import { tx } from './couleurs';
import { settings } from './settings';
const FONT = '"Overpass Variable", sans-serif';
const INK = '#17233b';
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Obscurité de 0 à 1 selon l'heure. */
export const nightAt = (h: number) => Math.max(smooth(19.6, 21.6, h), 1 - smooth(4.2, 5.8, h));
interface Geo { plats: Flat[]; edges: Flat[]; roofs: Flat[]; tracks: Flat[]; stops: [number, number, number][]; mouths: [number, number, number][] }

export class Painter {
  private lod = new Map<number, { rev: TEdge; l: Flat[]; b: [number, number, number, number] }>(); private dens: HTMLCanvasElement | null = null; private glow: HTMLCanvasElement | null = null; private ghost: { p: Flat[]; b: number[]; m: string }[]; private wcache = new Map<string, number>(); private geo = new WeakMap<Layout, Geo>();
  private n = 0; private yards = new Map<number, number>(); // obscurité, position latérale de chaque rame au dépôt
  hits: { x: number; y: number; r: number; id: number; site?: boolean }[] = []; private kept: number[][] = []; // noms des sites déjà écrits
  readonly extra: Couches; readonly vie: Vie;
  constructor(readonly g: CanvasRenderingContext2D, readonly r: Region) { this.vie = new Vie({ g, along: (...a) => this.along(...a), block: (...a) => this.block(...a), poly: (...a) => this.poly(...a) }); this.extra = new Couches({ g, trace: (p, c, o) => this.trace(p, c, o), block: (...a) => this.block(...a), tag: (...a) => this.tag(...a), rails: (...a) => this.rails(...a), lodOf: (e, k) => this.edgeLod(e, k), seen: (e, c) => { this.edgeLod(e, c.k); return this.seen(this.lod.get(e.id)!.b, c); } }); this.ghost = r.real.edges.map((e) => ({ p: [e.pts, simplify(e.pts, 60)], b: box(e.pts), m: e.mode })); }
  /** Échelle qui décide de ce qui s'affiche : un pays est douze fois plus large qu'une région. */
  private z(c: Camera) { return this.r.grand ? c.k * 12 : c.k; }
  private edgeLod(e: TEdge, k: number) {
    let c = this.lod.get(e.id); if (!c || c.rev !== e) { c = { rev: e, l: [e.pts, simplify(e.pts, 6), simplify(e.pts, 45), this.r.grand ? simplify(e.pts, 350) : e.pts], b: box(e.pts) }; this.lod.set(e.id, c); }
    return k > 0.12 ? c.l[0] : k > 0.03 ? c.l[1] : k > 0.004 || !this.r.grand ? c.l[2] : c.l[3];
  }
  private trace(p: Flat, c: Camera, off = 0) {
    const g = this.g, n = p.length; g.beginPath();
    for (let i = 0; i < n; i += 2) {
      let x = c.sx(p[i]), y = c.sy(p[i + 1]);
      if (off) { const a = Math.max(0, i - 2), b = Math.min(n - 2, i + 2); let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1]; const l = Math.hypot(dx, dy) || 1; x += (dy / l) * off; y += (dx / l) * off; }
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
  }
  private poly(p: Flat, c: Camera, dy = 0) { const g = this.g; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(c.sx(p[i]), c.sy(p[i + 1]) - dy); g.closePath(); }
  private seen(b: number[], c: Camera, m = 40) { return c.sx(b[2]) > -m && c.sx(b[0]) < c.w + m && c.sy(b[1]) > -m && c.sy(b[3]) < c.h + m; }

  private lit = 0; private then = 0;
  frame(sim: Sim, c: Camera, v: View) {
    const g = this.g, now = performance.now(), want = v.tool === 'select' ? 0 : 1; this.lit = v.anim ? this.lit + Math.sign(want - this.lit) * Math.min(Math.abs(want - this.lit), (now - this.then) / 350) : want; this.then = now; // on construit toujours en plein jour
    const hr = v.heure ?? sim.hour, n = (this.n = v.night || v.pur ? nightAt(hr) * (1 - this.lit) : 0), near = c.k > 0.9; g.clearRect(0, 0, c.w, c.h); g.lineJoin = 'round'; g.lineCap = 'round';
    if (n > 0.01) { g.fillStyle = `rgba(13,20,44,${0.66 * n})`; g.fillRect(0, 0, c.w, c.h); this.lights(c, n); }
    const dusk = v.night || v.pur ? (1 - this.lit) * Math.max(0, 1 - Math.abs(hr - 20) / 0.9, 1 - Math.abs(hr - 5.4) / 0.8) : 0; if (dusk > 0) { g.fillStyle = `rgba(236,120,60,${0.13 * dusk})`; g.fillRect(0, 0, c.w, c.h); }
    if (v.layers.density) this.density(c);
    if (v.layers.ghost || v.magnet) { g.setLineDash(v.magnet ? [] : [5, 5]); g.lineWidth = v.magnet ? 3.4 : 1.6; const a = v.magnet ? 0.75 : 0.55; for (const e of this.ghost) if (this.seen(e.b, c)) { g.strokeStyle = v.magnet ? `rgba(224,139,26,${a})` : n > 0.5 ? 'rgba(190,200,225,.5)' : e.m === 'rail' ? `rgba(70,60,80,${a})` : e.m === 'metro' ? `rgba(130,60,120,${a})` : `rgba(30,110,130,${a})`; this.trace(c.k > 0.05 ? e.p[0] : e.p[1], c); g.stroke(); } g.setLineDash([]); }
    if (v.linePath) { g.lineWidth = near ? 12 * c.k + 8 : 13; g.strokeStyle = 'rgba(255,194,51,.85)'; for (const l of v.linePath) { const e = sim.net.edges.get(l.e); if (e) { this.trace(this.edgeLod(e, c.k), c); g.stroke(); } } }
    if (v.carte) this.extra.under(sim, c, v.carte); if (v.zones) this.extra.zones(v.zones, c); if (!v.carte) { this.extra.houses(sim, c); this.extra.plants(sim, c); }
    this.tracks(sim, c, v); if (v.carte) this.extra.over(sim, c, v.carte); if (near) this.places(sim, c, v); if (near && n > 0.01) { g.fillStyle = `rgba(13,20,44,${0.42 * n})`; g.fillRect(0, 0, c.w, c.h); this.lamps(sim, c, n); }
    if (v.plan) this.plan(v, c); if (v.depot) this.depotGhost(v.depot, c); if (v.reshape) this.reshape(v, c);
    this.links(sim, c); this.stations(sim, c, v); this.trains(sim, c, v); if (near && !v.carte) for (const s of sim.net.stations.values()) if (s.site !== undefined && !shut(s)) { const m = (s.len / 2 + 60) * c.k, x = c.sx(s.x), y = c.sy(s.y); if (x > -m && y > -m && x < c.w + m && y < c.h + m) this.extra.gantry(sim, s.id, c, v.t); } if (v.layers.fret || v.sel?.t === 'site') this.sites(sim, c, v); if (!v.pur) this.marks(sim, c, v); if (v.anim || v.pur) this.weather(sim, c, v.t, v.temps);
    if (v.layers.labels) this.labels(sim, c, v); this.kept = [];
    for (const q of v.cibles) { const x = c.sx(q.x), y = c.sy(q.y), w = v.anim ? (performance.now() / 1400) % 1 : 0.4; g.lineWidth = 3; g.strokeStyle = `rgba(232,150,0,${1 - w})`; g.beginPath(); g.arc(x, y, 13 + 22 * w, 0, 7); g.stroke(); g.strokeStyle = '#e08b1a'; g.fillStyle = 'rgba(255,194,51,.35)'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.stroke(); this.tag(q.t, x + 22, y - 8, '#a35f00'); }
    if (v.stationGhost) { const q = v.stationGhost; g.beginPath(); g.arc(c.sx(q.x), c.sy(q.y), 9, 0, 7); g.fillStyle = q.ok ? 'rgba(255,255,255,.95)' : 'rgba(209,56,46,.4)'; g.fill(); g.lineWidth = 3; g.strokeStyle = q.ok ? '#1c6fb0' : '#d1382e'; g.stroke(); }
    if (v.ray) { const r = v.ray, x0 = c.sx(r.x0), y0 = c.sy(r.y0), x1 = c.sx(r.x1), y1 = c.sy(r.y1), l = Math.hypot(x1 - x0, y1 - y0) || 1, f = 4000 / l; g.setLineDash([9, 7]); g.lineWidth = 1.4; g.strokeStyle = 'rgba(28,111,176,.8)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f); g.stroke(); g.setLineDash([]); this.tag(r.turn ? `${r.turn > 0 ? tr`à gauche` : tr`à droite`} ${Math.abs(r.turn)}°` : tr`tout droit`, x1 + 14, y1 - 14, '#1c6fb0'); }
    if (v.cursor) { g.beginPath(); g.arc(c.sx(v.cursor.x), c.sy(v.cursor.y), v.cursor.on || v.cursor.real ? 8 : 4, 0, 7); g.lineWidth = 2.5; g.strokeStyle = v.cursor.on || v.cursor.real ? '#e08b1a' : n > 0.5 ? '#fff' : INK; g.stroke(); if (v.cursor.real) this.tag(tr`sur la ligne réelle`, c.sx(v.cursor.x) + 14, c.sy(v.cursor.y) - 14, '#b56c0c'); }
  }
  private tag(s: string, x: number, y: number, col: string) { const g = this.g, f = `650 ${tx(12.5)}px ${FONT}`, w = this.width(s, f); g.fillStyle = col; g.beginPath(); g.roundRect(x - 7, y - 13, w + 14, 19, 5); g.fill(); g.font = f; g.fillStyle = '#fff'; g.fillText(s, x, y + 1); }

  private raster(f: (d: number) => [number, number, number, number]) {
    const N = this.r.densN, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d')!, im = x.createImageData(N, N), a = ((2 * this.r.half) / N / 1000) ** 2;
    for (let i = 0; i < N * N; i++) im.data.set(f(this.r.dens[i] / a), i * 4); x.putImageData(im, 0, 0); return cv;
  }
  private density(c: Camera) {
    // teinte unique, du clair au foncé
    this.dens ??= this.raster((d) => { const t = Math.min(1, Math.log10(1 + d / 40) / 2.4); return [190 - 135 * t, 120 - 100 * t, 150 - 50 * t, d < 15 ? 0 : 40 + 175 * t]; });
    const H = this.r.half; this.g.imageSmoothingEnabled = true; this.g.drawImage(this.dens, c.sx(-H), c.sy(H), 2 * H * c.k, 2 * H * c.k);
  }
  /** Lueur des villes, la nuit. */
  private lights(c: Camera, n: number) {
    this.glow ??= this.raster((d) => { const t = Math.min(1, Math.log10(1 + d / 150) / 2); return [255, 196 + 30 * t, 110 + 50 * t, 150 * t * t]; });
    const g = this.g, H = this.r.half; g.imageSmoothingEnabled = true; g.globalAlpha = n * (c.k > 1 ? 0.35 : 0.8); g.globalCompositeOperation = 'lighter'; g.drawImage(this.glow, c.sx(-H), c.sy(H), 2 * H * c.k, 2 * H * c.k); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /** Voie vue de près : ballast, traverses et rails ; `at` : décalages des axes, en mètres. */
  private rails(p: Flat, c: Camera, axes: number[], kind: string, tun = false) {
    const g = this.g, city = kind === 'tram', lo = Math.min(...axes), hi = Math.max(...axes); this.trace(p, c, ((lo + hi) / 2) * c.k); g.lineWidth = (hi - lo + 4.4) * c.k; g.strokeStyle = tun ? 'rgba(120,115,125,.35)' : city ? '#c9cbb9' : '#b3a898'; g.lineCap = 'butt'; g.stroke();
    for (const o of axes) {
      if (c.k > 1.8 && !city && !tun) { this.trace(p, c, o * c.k); g.lineWidth = 2.5 * c.k; g.setLineDash([0.28 * c.k, 0.45 * c.k]); g.strokeStyle = '#8b7d6c'; g.stroke(); g.setLineDash([]); }
      for (const r of [-0.72, 0.72]) { this.trace(p, c, (o + r) * c.k); g.lineWidth = Math.max(0.7, 0.13 * c.k); g.strokeStyle = tun ? 'rgba(90,95,105,.5)' : '#59626b'; g.stroke(); }
    }
    g.lineCap = 'round';
  }
  private strips = new WeakMap<TEdge, { key: Layout[]; g: { p: Flat; off: number[] }[] }>();
  /** Voies d'une section vue de près. Aux gares où les quais écartent certaines voies, celles-ci s'arrêtent à l'aiguillage et le plan de la gare prend le relais. */
  private axes(net: Network, e: TEdge) {
    const key = [e.a, e.b].map((n) => { const s = net.nodes.get(n)!.st, S = s ? net.stations.get(s) : undefined; return S && !S.depot ? net.layout(S) : null; }), old = this.strips.get(e); if (old && old.key.length === 2 && old.key[0] === key[0] && old.key[1] === key[1]) return old.g;
    const n = e.tracks, all = Array.from({ length: n }, (_, i) => laneAt(i, n)), cut = (Y: Layout | null, end: boolean): [number, Set<number>] => {
      const out = new Set<number>(), sd = Y ? Y.ids.indexOf(e.id) : -1; if (!Y || sd < 0) return [0, out]; const sg = (sd === 0) !== end ? 1 : -1; // repère de la section par rapport à l'axe de la gare
      all.forEach((v, i) => { const k = Y.ends[sd].findIndex((q) => Math.abs(q - v * sg) < 0.1); if (k < 0 || Math.abs(Y.tracks[k] - v * sg) > 0.1) out.add(i); }); return [out.size ? (sd ? -Y.u0 : Y.u1) + Y.throat : 0, out];
    };
    const [a, A] = cut(key[0], false), [b, B] = cut(key[1], true), g: { p: Flat; off: number[] }[] = [], part = (off: number[], s0: number, s1: number) => { if (off.length && s1 > s0 + 1) g.push({ p: s0 < 0.5 && s1 > e.len - 0.5 ? e.pts : slice(e.pts, e.cum, s0, s1), off }); };
    if (!A.size && !B.size) part(all, 0, e.len); else { const s1 = Math.max(a, e.len - b); part(all.filter((_, i) => !A.has(i)), 0, a); part(all.filter((_, i) => !B.has(i)), s1, e.len); part(all, a, s1); }
    this.strips.set(e, { key: key as Layout[], g }); return g;
  }
  private tracks(sim: Sim, c: Camera, v: View) {
    const g = this.g, used = new Map<number, string[]>(), halo = this.n > 0.5 ? 'rgba(18,26,48,.8)' : 'rgba(255,255,255,.75)';
    if (v.layers.lines && !v.carte) for (const l of sim.lines.values()) { const p = sim.paths.get(l.id); if (p) for (const e of new Set(p[0].legs.map((q) => q.e))) { const a = used.get(e); a ? a.push(l.color) : used.set(e, [l.color]); } }
    const vis = [...sim.net.edges.values()].filter((e) => { this.edgeLod(e, c.k); return this.seen(this.lod.get(e.id)!.b, c); });
    const sorted = vis.sort((a, b) => +(b.struct[0]?.[2] === 'tunnel') - +(a.struct[0]?.[2] === 'tunnel')), near = c.k > 0.9;
    for (const e of sorted) {
      const p = this.edgeLod(e, c.k), tun = e.struct.length === 1 && e.struct[0][2] === 'tunnel' && e.struct[0][1] - e.struct[0][0] > e.len * 0.9, city = KINDS[e.kind].mode !== 'rail';
      const sel = v.sel?.t === 'edge' && v.sel.id === e.id, hov = v.hover?.t === 'edge' && v.hover.id === e.id;
      if (sel || hov) { this.trace(p, c); g.lineWidth = near ? 12 * c.k + 6 : 10; g.strokeStyle = sel ? 'rgba(255,194,51,.95)' : 'rgba(255,194,51,.55)'; g.stroke(); }
      if (shut(e)) { this.extra.work(e, c, sim.time, v.t); continue; }
      if (near) for (const q of this.axes(sim.net, e)) this.rails(q.p, c, q.off, e.kind, tun);
      else {
        const w = (e.kind === 'hsl' ? 3.4 : city ? 2.2 : 2.8) * (e.spur ? 0.5 : e.tracks > 1 ? 1 + 0.38 * (e.tracks - 2) : 0.65) * Math.min(1.5, 0.75 + c.k * 3) * (this.r.grand ? Math.min(1, 0.5 + c.k * 25) : 1); if (e.spur && c.k < 0.03) continue;
        if (!tun) { this.trace(p, c); g.lineWidth = w + 2; g.strokeStyle = halo; g.stroke(); }
        else g.setLineDash([6, 5]);
        this.trace(p, c); g.lineWidth = w; g.strokeStyle = this.n > 0.5 ? '#aeb9d2' : e.kind === 'hsl' ? '#27406f' : e.kind === 'fast' ? '#33507a' : e.kind === 'metro' ? '#6c4a7d' : e.kind === 'tram' ? '#3f7f86' : '#4a525c'; g.stroke(); g.setLineDash([]);
        if (e.tracks > 2 && c.k > 0.02) for (let i = 1; i < e.tracks - 1; i++) { this.trace(p, c, (w * (i - (e.tracks - 1) / 2)) / (e.tracks - 1.2)); g.lineWidth = Math.max(0.5, w * 0.1); g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); }
      }
      if (c.k > 0.04) for (const s of e.struct) if (s[2] === 'pont' && s[1] - s[0] > 40) this.bridge(e, s[0], s[1], c, near);
      const cols = used.get(e.id);
      if (cols) { const w = near ? 3 : Math.min(4.5, 2.6 + c.k * 8), base = near ? (e.tracks * LANE * 0.5 + 0.2) * c.k + 4 : cols.length === 1 ? 0 : (-(cols.length - 1) / 2) * w; const dir = e.pts[e.pts.length - 2] - e.pts[0] + 0.3 * (e.pts[e.pts.length - 1] - e.pts[1]) >= 0 ? 1 : -1; cols.slice(0, 7).forEach((col, i) => { this.trace(p, c, dir * (base + i * w)); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }); }
      if (e.wip) this.extra.work(e, c, sim.time, v.t);
      if (e.slow) { this.trace(p, c); g.lineWidth = near ? 5 * c.k : 6; g.setLineDash([10, 9]); g.lineCap = 'butt'; g.strokeStyle = e.fault ? 'rgba(209,56,46,.85)' : 'rgba(224,139,26,.95)'; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
    }
  }
  private bridge(e: TEdge, a: number, b: number, c: Camera, near: boolean) {
    const g = this.g, o: Flat = []; for (let i = 0; i < e.cum.length; i++) if (e.cum[i] >= a && e.cum[i] <= b) o.push(e.pts[i * 2], e.pts[i * 2 + 1]);
    if (o.length < 4) return; const w = near ? (e.tracks * LANE * 0.5 + 1.2) * c.k : 3 + e.tracks / 2; g.lineWidth = near ? 2 : 1.3; g.strokeStyle = this.n > 0.5 ? '#8d9ab6' : '#58606a'; g.lineCap = 'butt'; for (const s of [-w, w]) { this.trace(o, c, s); g.stroke(); } g.lineCap = 'round';
  }

  private draft(r: { pts: Flat; cum: number[]; speeds: any[]; struct: any[] }, top: number, error: boolean, c: Camera) {
    const g = this.g, part = (a: number, b: number) => { const o: Flat = []; for (let i = 0; i < r.cum.length; i++) if (r.cum[i] >= a - 0.1 && r.cum[i] <= b + 0.1) o.push(r.pts[i * 2], r.pts[i * 2 + 1]); if (o.length < 4) { const p = at(r.pts, r.cum, a), q = at(r.pts, r.cum, b); return [p.x, p.y, q.x, q.y]; } return o; };
    this.trace(r.pts, c); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
    for (const [a, b, sp] of r.speeds) { this.trace(part(a, b), c); g.lineWidth = 5; const f = sp / top; g.strokeStyle = error ? '#d1382e' : f > 0.85 ? '#1c6fb0' : f > 0.55 ? '#e0a21a' : '#d9622b'; g.stroke(); }
    for (const s of r.struct) { const o = part(s[0], s[1]); g.lineWidth = 2; g.strokeStyle = s[2] === 'pont' ? '#17233b' : '#7a4fb0'; if (s[2] === 'tunnel') g.setLineDash([5, 4]); for (const w of [-7, 7]) { this.trace(o, c, w); g.stroke(); } g.setLineDash([]); }
  }
  private dot(x: number, y: number, r: number, fill: string, on = INK) { const g = this.g; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 2.5; g.strokeStyle = on; g.stroke(); }
  private plan(v: View, c: Camera) { const P = v.plan!; for (const r of P.runs) this.draft(r, KINDS[P.opts.kind].v, !!P.error, c); for (const q of v.pts) this.dot(c.sx(q.x), c.sy(q.y), 5, q.real ? '#ffc233' : '#fff'); }
  private reshape(v: View, c: Camera) { const R = v.reshape!; if (R.r) this.draft(R.r, 160, !!R.r.error, c); R.pts.forEach(([x, y], i) => this.dot(c.sx(x), c.sy(y), i === R.on ? 9 : 7, i === R.on ? '#ffc233' : '#fff', '#1c6fb0')); }
  private depotGhost(d: DepotPlan, c: Camera) {
    const g = this.g, col = d.error ? '#d1382e' : '#1c6fb0'; g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,.85)'; for (const p of [...d.curves, d.yard]) if (p.length) { this.trace(p, c); g.stroke(); } g.lineWidth = 3.5; g.strokeStyle = col; for (const p of [...d.curves, d.yard]) if (p.length) { this.trace(p, c); g.stroke(); }
    if (d.yard.length) { const D = DEPOT[d.mode].len, ux = Math.cos(d.a), uy = Math.sin(d.a), w = d.mode === 'rail' ? 34 : 20, q = (u: number, s: number): [number, number] => [d.x - ux * u - uy * s, d.y - uy * u + ux * s], f = [...q(0, -w), ...q(0, w), ...q(D * 0.85, w), ...q(D * 0.85, -w)]; this.poly(f, c); g.fillStyle = d.error ? 'rgba(209,56,46,.2)' : 'rgba(28,111,176,.22)'; g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke(); }
    this.dot(c.sx(d.x), c.sy(d.y), 6, '#fff', col);
  }

  // ───────── Gares et dépôts vus de près ─────────
  /** Point situé à u mètres le long de l'axe de la gare et v mètres à droite, en suivant la voie réelle. */
  private along(sim: Sim, s: Station, Y: Layout, u: number, v: number): [number, number, number] {
    const e = sim.net.edges.get(u >= 0 ? Y.ids[0] : Y.ids[1]); let x = s.x + Math.cos(Y.a) * u, y = s.y + Math.sin(Y.a) * u, a = Y.a;
    if (e) { const f = e.a === s.node, d = Math.min(Math.abs(u), e.len), q = at(e.pts, e.cum, f ? d : e.len - d); x = q.x; y = q.y; a = f === u >= 0 ? q.a : q.a + Math.PI; }
    return [x + Math.sin(a) * v, y - Math.cos(a) * v, a];
  }
  private build(sim: Sim, s: Station): Geo {
    const Y = sim.net.layout(s), old = this.geo.get(Y); if (old) return old; const G: Geo = { plats: [], edges: [], roofs: [], tracks: [], stops: [], mouths: [] }, P = (u: number, v: number) => this.along(sim, s, Y, u, v);
    const strip = (u0: number, u1: number, v0: number, v1: number): Flat => { const o: Flat = [], n = Math.max(1, Math.ceil((u1 - u0) / 14)); for (let i = 0; i <= n; i++) { const q = P(u0 + ((u1 - u0) * i) / n, v0); o.push(q[0], q[1]); } for (let i = n; i >= 0; i--) { const q = P(u0 + ((u1 - u0) * i) / n, v1); o.push(q[0], q[1]); } return o; }, line = (u0: number, u1: number, f: (u: number) => number): Flat => { const o: Flat = [], n = Math.max(2, Math.ceil((u1 - u0) / 8)); for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n, q = P(u, f(u)); o.push(q[0], q[1]); } return o; };
    Y.tracks.forEach((v, k) => { const m = Y.ends[0][k], l = Y.ends[1][k]; if (Math.abs(v - m) < 0.1 && (Y.dead || Math.abs(v - l) < 0.1)) return; G.tracks.push(line(Y.dead ? 0 : Y.u0 - Y.throat, Y.u1 + Y.throat, (u) => { const d = u > Y.u1 ? u - Y.u1 : u < Y.u0 ? Y.u0 - u : 0; return v + ((u > 0 ? m : l) - v) * smooth(0, 1, d / Y.throat); })); });
    if (Y.dead) for (const v of Y.tracks) G.stops.push(P(0.5, v)); const m = Math.min((Y.u1 - Y.u0) * 0.24, 55), mid = (Y.u0 + Y.u1) / 2;
    for (const [a, b] of Y.plats) {
      G.plats.push(strip(Y.u0, Y.u1, a, b)); G.roofs.push(strip(mid - m, mid + m, a + (b - a) * 0.18, b - (b - a) * 0.18)); for (const [v, w] of [[a, a - 1.7], [b, b + 1.7]]) if (Y.tracks.some((t) => Math.abs(t - w) < 0.4)) G.edges.push(line(Y.u0, Y.u1, () => v));
    }
    if (Y.under) { const r = Math.max(...Y.plats.map((q) => q[1])) + 6, l = Math.min(...Y.plats.map((q) => q[0])) - 6; for (const f of [0.18, 0.82]) for (const v of [r, l]) G.mouths.push(P(Y.u0 + (Y.u1 - Y.u0) * f, v)); }
    this.geo.set(Y, G); return G;
  }
  private places(sim: Sim, c: Camera, v: View) {
    const g = this.g; for (const s of sim.net.stations.values()) {
      const m = (s.len + 260) * c.k, x = c.sx(s.x), y = c.sy(s.y); if (x < -m || y < -m || x > c.w + m || y > c.h + m) continue; if (s.depot) { this.yard(sim, s, c); if (s.wip) this.extra.crane(c, s.x, s.y, v.t); continue; }
      const G = this.build(sim, s), h = 1.1 * c.k, kind = s.mode === 'tram' ? 'tram' : 'rail';
      if (sim.net.layout(s).under) { // en sous-sol : on devine les quais, seules les bouches d'accès dépassent
        for (const t of G.tracks) this.rails(t, c, [0], kind, true); g.setLineDash([5, 4]); for (const p of G.plats) { this.poly(p, c); g.fillStyle = 'rgba(150,140,165,.34)'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(90,75,115,.6)'; g.stroke(); } g.setLineDash([]); this.vie.foule(sim, s, sim.net.layout(s), c, v.t, v.anim);
        for (const [x0, y0, a] of G.mouths) { const X = c.sx(x0), Z = c.sy(y0), w = 3.2 * c.k, l = 6 * c.k, r = (u: number, z: number): [number, number] => [X + Math.cos(a) * u + Math.sin(a) * z, Z - Math.sin(a) * u + Math.cos(a) * z]; for (const [k, col] of [[1, '#d9d4c7'], [0.72, '#3a4152']] as const) { g.beginPath(); for (const [u, z] of [[-l, -w], [l, -w], [l, w], [-l, w]]) g.lineTo(...r((u * k) / 1.4, (z * k) / 1.4)); g.closePath(); g.fillStyle = col; g.fill(); } if (c.k > 1.6) { g.beginPath(); g.arc(X, Z - 5 * c.k, 2.1 * c.k, 0, 7); g.fillStyle = s.mode === 'rail' ? '#1c5f9e' : '#6c4a7d'; g.fill(); g.lineWidth = Math.max(1, 0.3 * c.k); g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.moveTo(X, Z - 3 * c.k); g.lineTo(X, Z); g.stroke(); } }
        continue;
      }
      for (const t of G.tracks) this.rails(t, c, [0], kind);
      for (const p of G.plats) { this.poly(p, c); g.fillStyle = '#8d8a84'; g.fill(); this.poly(p, c, h); g.fillStyle = '#dcd8ce'; g.fill(); }
      for (const e of G.edges) { g.beginPath(); for (let i = 0; i < e.length; i += 2) g.lineTo(c.sx(e[i]), c.sy(e[i + 1]) - h); g.lineWidth = Math.max(1, 0.3 * c.k); g.strokeStyle = '#f4d35e'; g.stroke(); }
      if (s.site !== undefined) { if (!shut(s)) this.extra.yard(sim, s.id, c, v.t); else this.extra.crane(c, s.x + Math.sin(sim.net.layout(s).a) * 22, s.y - Math.cos(sim.net.layout(s).a) * 22, v.t); continue; }
      this.vie.foule(sim, s, sim.net.layout(s), c, v.t, v.anim); if (!shut(s)) for (const r of G.roofs) { this.poly(r, c, h + 3.4 * c.k * 0.72); g.fillStyle = `rgba(70,92,112,${c.k > 2.4 ? 0.26 : 0.8})`; g.fill(); g.lineWidth = 1; g.strokeStyle = c.k > 2.4 ? 'rgba(52,72,92,.55)' : 'rgba(230,238,245,.5)'; g.stroke(); }
      for (const [bx, by, a] of G.stops) { const X = c.sx(bx), Y = c.sy(by), r = 1.5 * c.k; g.lineWidth = Math.max(2, 0.7 * c.k); g.strokeStyle = '#b93226'; g.beginPath(); g.moveTo(X + Math.sin(a) * r, Y + Math.cos(a) * r - h * 0.8); g.lineTo(X - Math.sin(a) * r, Y - Math.cos(a) * r - h * 0.8); g.stroke(); }
      if (!shut(s)) this.vie.abords(sim, s, sim.net.layout(s), c); if (s.wip) this.extra.crane(c, s.x + Math.sin(sim.net.layout(s).a) * 22, s.y - Math.cos(sim.net.layout(s).a) * 22, v.t);
    }
  }
  /** Bâtiment en volume : façades visibles puis toit. */
  private block(p: Flat, c: Camera, height: number, wall: string, roof: string, windows: boolean) {
    const g = this.g, h = height * c.k * 0.72, n = p.length / 2, S = Array.from({ length: n }, (_, i): [number, number] => [c.sx(p[i * 2]), c.sy(p[i * 2 + 1])]); let ar = 0; for (let i = 0; i < n; i++) { const a = S[i], b = S[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; } const o = ar > 0 ? 1 : -1;
    g.fillStyle = 'rgba(20,28,36,.2)'; g.beginPath(); for (const [x, y] of S) g.lineTo(x + h * 0.5, y + h * 0.15); g.closePath(); g.fill();
    for (let i = 0; i < n; i++) { const a = S[i], b = S[(i + 1) % n], dx = b[0] - a[0]; if (dx * o >= 0) continue; const l = Math.hypot(dx, b[1] - a[1]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0], b[1] - h); g.lineTo(a[0], a[1] - h); g.closePath(); g.fillStyle = wall; g.fill(); g.fillStyle = `rgba(20,28,40,${0.1 + 0.16 * Math.abs((b[1] - a[1]) / l)})`; g.fill(); if (windows && l > 6 * c.k) { const k = Math.floor(l / (3.2 * c.k)); g.fillStyle = this.n > 0.3 ? '#ffd98a' : '#4a5a68'; for (let j = 0; j < k; j++) for (const z of [0.12, 0.58]) { const u = (j + 0.3) / k, w = 0.42 / k, q = (t: number, e: number): [number, number] => [a[0] + dx * t, a[1] + (b[1] - a[1]) * t - h * e]; g.beginPath(); g.moveTo(...q(u, z)); g.lineTo(...q(u + w, z)); g.lineTo(...q(u + w, z + 0.27)); g.lineTo(...q(u, z + 0.27)); g.closePath(); g.fill(); } } }
    g.beginPath(); for (const [x, y] of S) g.lineTo(x, y - h); g.closePath(); g.fillStyle = roof; g.fill(); g.lineWidth = Math.max(1, 0.25 * c.k); g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke();
  }
  /** Position latérale de chaque voie d'un dépôt. */
  private slot(s: Station, i: number) { return (i - ((s.depot ?? 1) - 1) / 2) * (s.mode === 'tram' ? 4.4 : 5.4); }
  private yardU(s: Station, off: number) { const L = DEPOT[s.mode].len * 0.85; return [L, Math.max(30, Math.abs(off) * 1.7)]; }
  private yard(sim: Sim, s: Station, c: Camera) {
    const g = this.g, Y = sim.net.layout(s), e = sim.net.edges.get(Y.ids[0]); if (!e) return; const n = s.depot!, L = DEPOT[s.mode].len * 0.85, W = Math.abs(this.slot(s, 0)) + 4, P = (u: number, v: number) => this.along(sim, s, Y, u, v);
    const quad = (u0: number, u1: number, v0: number, v1: number): Flat => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => P(u, v).slice(0, 2)); this.poly(quad(-6, L + 6, -W - 3, W + 3), c); g.fillStyle = '#c4bcab'; g.fill(); g.lineWidth = Math.max(1, 0.25 * c.k); g.strokeStyle = '#8f897b'; g.stroke();
    for (let i = 0; i < n; i++) { const v = this.slot(s, i), [u1, th] = this.yardU(s, v), end = Math.min(e.len, u1 + th), o: Flat = []; for (let k = 0; k <= 16; k++) { const u = k < 2 ? k * u1 : u1 + ((end - u1) * (k - 1)) / 15, q = P(u, v * (1 - smooth(0, 1, (u - u1) / Math.max(1, end - u1)))); o.push(q[0], q[1]); } this.rails(o, c, [0], s.mode === 'tram' ? 'tram' : 'rail'); }
  }
  /** Halles d'un dépôt, dessinées après les rames garées pour qu'elles y disparaissent en partie. */
  private sheds(sim: Sim, c: Camera) {
    if (c.k <= 0.9) return; for (const s of sim.net.stations.values()) {
      if (!s.depot) continue; const m = 600 * c.k, x = c.sx(s.x), y = c.sy(s.y); if (x < -m || y < -m || x > c.w + m || y > c.h + m) continue; const Y = sim.net.layout(s), D = DEPOT[s.mode].len * 0.85, w = s.mode === 'tram' ? 2.2 : 2.7, a = this.slot(s, 0) - w, b = this.slot(s, Math.min(s.depot, Math.max(2, (s.bays ?? 0) * 2)) - 1) + w, q = (u: number, v: number) => this.along(sim, s, Y, u, v).slice(0, 2); this.block([...q(0, a), ...q(D * 0.34, a), ...q(D * 0.34, b), ...q(0, b)], c, 7.5, '#b9c0c4', '#6d7f8c', true);
    }
  }
  private lamps(sim: Sim, c: Camera, n: number) {
    const g = this.g; g.globalCompositeOperation = 'lighter'; for (const s of sim.net.stations.values()) { const x = c.sx(s.x), y = c.sy(s.y), m = s.len * c.k; if (x < -m || y < -m || x > c.w + m || y > c.h + m) continue; const Y = sim.net.layout(s); if (Y.under) continue; const L = s.depot ? DEPOT[s.mode].len * 0.85 : Y.u1, k = Math.max(2, Math.round((L - Y.u0) / 45)); for (let i = 0; i < k; i++) { const q = this.along(sim, s, Y, Y.u0 + ((L - Y.u0) * (i + 0.5)) / k, 0), X = c.sx(q[0]), Z = c.sy(q[1]), r = 26 * c.k, z = g.createRadialGradient(X, Z, 0, X, Z, r); z.addColorStop(0, `rgba(255,214,140,${0.34 * n})`); z.addColorStop(1, 'rgba(255,214,140,0)'); g.fillStyle = z; g.fillRect(X - r, Z - r, 2 * r, 2 * r); } } g.globalCompositeOperation = 'source-over';
  }

  /** Passages à pied entre gares voisines. */
  private links(sim: Sim, c: Camera) {
    if (c.k < 0.03) return; const g = this.g; for (const l of sim.net.links) {
      const a = sim.net.stations.get(l.a), b = sim.net.stations.get(l.b); if (!a || !b) continue; const x0 = c.sx(a.x), y0 = c.sy(a.y), x1 = c.sx(b.x), y1 = c.sy(b.y); if (Math.max(x0, x1) < 0 || Math.max(y0, y1) < 0 || Math.min(x0, x1) > c.w || Math.min(y0, y1) > c.h) continue; const w = Math.min(9, Math.max(4, 3.4 * c.k));
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = w + 3; g.strokeStyle = 'rgba(23,35,59,.75)'; g.stroke(); g.lineWidth = w; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([2, w + 2]); g.lineWidth = w * 0.45; g.strokeStyle = '#1c5f9e'; g.stroke(); g.setLineDash([]);
      if (c.k > 0.12 && Math.hypot(x1 - x0, y1 - y0) > 60) this.tag(tr`${Math.round(sim.net.gap(l.a, l.b) / 80 + 1)} min à pied`, (x0 + x1) / 2 - 34, (y0 + y1) / 2 + 3, '#1c5f9e');
    }
  }
  private stations(sim: Sim, c: Camera, v: View) {
    const g = this.g; this.hits = []; const served = new Set([...sim.lines.values()].flatMap((l) => l.stops)); const near = c.k > 0.9, D = this.n > 0.5;
    for (const s of sim.net.stations.values()) {
      const x = c.sx(s.x), y = c.sy(s.y); if (x < -40 || y < -40 || x > c.w + 40 || y > c.h + 40) continue;
      const pick = v.linePick.indexOf(s.id), sel = v.sel?.t === 'station' && v.sel.id === s.id, hov = v.hover?.t === 'station' && v.hover.id === s.id;
      if (s.depot) { if (this.z(c) < (this.r.grand ? 0.05 : 0.02) && !sel) continue; const r = Math.min(9, 5 + c.k * 20) * (hov || sel ? 1.25 : 1); this.hits.push({ x, y, r: near ? 24 : r + 4, id: s.id }); if (near && !sel && !hov) continue; g.beginPath(); g.moveTo(x - r, y + r); g.lineTo(x - r, y - r * 0.35); g.lineTo(x, y - r * 1.1); g.lineTo(x + r, y - r * 0.35); g.lineTo(x + r, y + r); g.closePath(); g.fillStyle = sel || hov ? '#ffc233' : '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = D ? '#4b5f8c' : INK; g.stroke(); continue; }
      const big = s.mode === 'rail' ? 4.4 + Math.min(4, s.platforms * 0.5) : 3.4, on = served.has(s.id), z = Math.min(1.5, this.r.grand ? (on ? 0.6 : 0.36) + c.k * 50 : 0.55 + c.k * 9);
      if (!on && s.mode !== 'rail' && c.k < 0.035 && !sel && pick < 0) continue;
      const r = big * z * (hov || sel ? 1.35 : 1);
      if (near && !sel && !hov && pick < 0) { this.hits.push({ x, y, r: 14, id: s.id }); continue; }
      g.beginPath(); if (s.site !== undefined) { g.moveTo(x, y - r * 1.3); g.lineTo(x + r * 1.3, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r * 1.3, y); g.closePath(); } else if (s.mode === 'rail') g.arc(x, y, r, 0, 7); else g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.45);
      g.fillStyle = pick >= 0 ? '#ffc233' : '#fff'; g.fill(); g.lineWidth = Math.max(1.3, r * 0.36); g.strokeStyle = sel || hov ? '#e08b1a' : s.site !== undefined ? '#7a5230' : on ? INK : '#7c8591'; g.stroke();
      if (pick >= 0) { g.fillStyle = INK; g.font = `700 11px ${FONT}`; g.textAlign = 'center'; g.fillText(String(pick + 1), x, y + 4); g.textAlign = 'left'; }
      this.hits.push({ x, y, r: Math.max(9, r + 4), id: s.id });
      const w = sim.stats.get(s.id)?.n ?? 0; if (w > (this.r.grand ? 150 : 25) && c.k > (this.r.grand ? 0 : 0.012)) { const q = Math.min(26, 3 + Math.sqrt(w) * 0.55); g.beginPath(); g.arc(x, y, r + q, 0, 7); g.fillStyle = w > 800 ? 'rgba(209,56,46,.28)' : w > 300 ? 'rgba(224,139,26,.26)' : D ? 'rgba(120,180,240,.24)' : 'rgba(28,111,176,.2)'; g.fill(); }
    }
  }

  /** Sites industriels, et flux du site choisi. */
  private sites(sim: Sim, c: Camera, v: View) {
    const B = this.kept;
    const g = this.g, on = v.sel?.t === 'site' ? v.sel.id : v.hover?.t === 'site' ? v.hover.id : -1;
    if (on >= 0) { const L = sim.cargo.filter((f) => f.a === on || f.b === on), M = Math.max(1, ...L.map((f) => f.t * f.k)); for (const f of L) { const A = sim.sites[f.a], B = sim.sites[f.b], x0 = c.sx(A.x), y0 = c.sy(A.y), x1 = c.sx(B.x), y1 = c.sy(B.y), bow = f.a === on ? 0.14 : 0.2, mx = (x0 + x1) / 2 + (y1 - y0) * bow, my = (y0 + y1) / 2 - (x1 - x0) * bow, w = 2 + 6 * ((f.t * f.k) / M), an = Math.atan2(y1 - my, x1 - mx); for (const [lw, col] of [[w + 3, 'rgba(255,255,255,.85)'], [w, GOODS[f.g].col]] as const) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1 - Math.cos(an) * 20, y1 - Math.sin(an) * 20); g.lineWidth = lw; g.strokeStyle = col; g.stroke(); } g.beginPath(); g.moveTo(x1 - Math.cos(an) * 9, y1 - Math.sin(an) * 9); g.lineTo(x1 - Math.cos(an - 0.4) * 24, y1 - Math.sin(an - 0.4) * 24); g.lineTo(x1 - Math.cos(an + 0.4) * 24, y1 - Math.sin(an + 0.4) * 24); g.closePath(); g.fillStyle = GOODS[f.g].col; g.fill(); } }
    for (const q of sim.sites) {
      const x = c.sx(q.x), y = c.sy(q.y); if (x < -200 || y < -60 || x > c.w + 60 || y > c.h + 60) continue; const hot = on === q.id, r = hot ? 13 : 11, ok = sim.terminals(q.id).length > 0;
      if (v.ring) { g.beginPath(); g.arc(x, y, reach(q) * c.k, 0, 7); g.fillStyle = 'rgba(122,82,48,.1)'; g.fill(); g.setLineDash([6, 5]); g.lineWidth = 1.6; g.strokeStyle = 'rgba(122,82,48,.75)'; g.stroke(); g.setLineDash([]); }
      g.beginPath(); g.roundRect(x - r, y - r, 2 * r, 2 * r, 4); g.fillStyle = hot ? '#ffc233' : ok ? '#7a5230' : '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = hot || ok ? '#fff' : '#7a5230'; g.stroke(); const z = r / 11; g.fillStyle = hot || !ok ? '#4d3218' : '#fff'; g.beginPath(); for (const [a, b] of [[-7, 6], [-7, -2], [-3, -5], [-3, -2], [1, -5], [1, -2], [3, -3.4], [3, -8], [6, -8], [6, 6]]) g.lineTo(x + a * z, y + b * z); g.closePath(); g.fill();
      this.hits.push({ x, y, r: r + 4, id: q.id, site: true }); if (this.z(c) > 0.018 || hot) { const f = `600 ${tx(12)}px ${FONT}`, w = this.width(q.name, f), b = [x + r + 4, y - 9, x + r + 10 + w, y + 8]; if (!hot && B.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue; B.push(b, [x - r, y - r, x + r, y + r]); this.text(q.name, x + r + 6, y + 4, f, this.n > 0.5 ? '#ecd9c2' : '#5c3b1c', this.n > 0.5 ? 'rgba(14,21,42,.9)' : undefined); }
    }
  }

  // ───────── Trains ─────────
  /** Décalage d'une rame au dépôt : chacune garde sa place attitrée. */
  private berths(sim: Sim) {
    this.yards.clear(); const next = new Map<number, number>(); for (const t of sim.trains) { const l = sim.lines.get(t.line); if (!l?.dep) continue; const s = sim.net.stations.get(l.dep)!, i = next.get(s.id) ?? 0, k = slotsOf(TRAIN[l.type]); this.yards.set(t.id, this.slot(s, Math.min(i, s.depot! - 1))); next.set(s.id, i + k); }
  }
  /** Position à l'écran d'un point de la rame, voie à quai et place au dépôt comprises. */
  private spot(sim: Sim, t: Train, x: number, c: Camera, w: number) {
    const dep = t.st === 'depot', P = sim.paths.get(t.line), p = dep ? P?.[2] ?? P?.[3] : sim.path(t); if (!p) return null; const q = sim.posOn(p, x), over = x < 0 ? x : x > p.L ? x - p.L : 0, e = sim.net.edges.get(Math.abs(q.e))!;
    // voie suivie, avec un passage en douceur d'une section à la suivante
    const L = p.legs, lat = (i: number) => { const g = L[i], E = sim.net.edges.get(g.e)!, k = t.ln.find((z) => z.g === i)?.k ?? lanesOf(E.tracks, g.fwd, sim.right(E))[0]; return laneAt(k, E.tracks) * (g.fwd ? 1 : -1); }, i = q.g, z0 = x - L[i].s0, z1 = L[i].s1 - x;
    let d = lat(i); for (const [z, j] of [[z0, i - 1], [z1, i + 1]]) { const R = Math.min(45, (L[i].s1 - L[i].s0) / 2); if (z < R && L[j]) d += ((lat(j) - d) / 2) * (1 - smooth(0, 1, Math.max(0, z) / R)); }
    let wide = e.tracks > 1 && Math.abs(d) > 0;
    if (c.k > 0.5) {
      for (const z of t.vq) { const s = sim.net.stations.get(z.st); if (!s) continue; const Y = sim.net.layout(s), u = z.g * (x - z.s), o = u > Y.u1 ? u - Y.u1 : u < Y.u0 && !Y.dead ? Y.u0 - u : 0; if (o >= Y.throat) continue; const f = 1 - smooth(0, 1, o / Y.throat), n = z.g * Y.tracks[Math.min(z.k, Y.tracks.length - 1)]; d += (n - d) * f; if (f > 0.05) wide = Math.abs(d) > 0 && Math.abs(d) < 2.2 && Y.main === 2; }
      const D = dep || t.dir > 1 ? sim.net.stations.get(sim.lines.get(t.line)!.dep) : undefined; if (D) { const v = this.yards.get(t.id) ?? 0, [L, th] = this.yardU(D, v), u = dep || t.dir < 4 ? x : p.L - x, f = 1 - smooth(0, 1, (u - L) / th); if (f > 0) { d += ((dep || t.dir < 4 ? v : -v) - d) * f; wide = false; } }
    }
    const o = wide ? Math.sign(d) * Math.max(Math.abs(d) * c.k, w * 0.55) : d * c.k, X = c.sx(q.x) + Math.cos(q.a) * over * c.k, Y = c.sy(q.y) - Math.sin(q.a) * over * c.k; return { x: X + Math.sin(q.a) * o, y: Y + Math.cos(q.a) * o, tun: q.tun };
  }
  private trains(sim: Sim, c: Camera, v: View) {
    const g = this.g, cars: { c: Car; col: string; id: number }[] = [], n = this.n, beams: { x: number; y: number; a: number; w: number }[] = []; this.berths(sim);
    for (const t of sim.trains) {
      if ((t.st === 'depot' && c.k < 0.9) || t.st === 'um') continue; const l = sim.lines.get(t.line)!; if (t.st === 'depot' && shut(sim.net.stations.get(l.dep) ?? {})) continue; const T = TRAIN[l.type], s0 = t.st === 'depot' ? T.len + 4 : t.s, z = pose(T, c.k), h = this.spot(sim, t, s0, c, z.w); if (!h) continue; const m = sim.typeOf(t).len * c.k + 200; if (h.x < -m || h.y < -m || h.x > c.w + m || h.y > c.h + m) continue;
      const sel = (v.sel?.t === 'train' && v.sel.id === t.id) || (v.hover?.t === 'train' && v.hover.id === t.id); let u = 0;
      for (let r = 0; r <= t.um.length; r++, u += UM_GAP * c.k) for (const q of z.cars) {
        const a = this.spot(sim, t, s0 - u / c.k, c, z.w)!, b = this.spot(sim, t, s0 - (u + q.len) / c.k, c, z.w)!, dx = a.x - b.x, dy = a.y - b.y, first = u === 0; u += q.len + z.gap; if (dx * dx + dy * dy < 0.01) continue; const an = Math.atan2(dy, dx);
        if (first && n > 0.3 && t.st !== 'depot' && !a.tun && z.w > 3) beams.push({ x: a.x, y: a.y - z.w * 0.25, a: an, w: z.w });
        if (Math.max(a.x, b.x) < -30 || Math.min(a.x, b.x) > c.w + 30 || Math.max(a.y, b.y) < -30 || Math.min(a.y, b.y) > c.h + 60) continue;
        cars.push({ c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: an, len: Math.hypot(dx, dy), w: z.w, tun: a.tun && b.tun, i: q.i, T, liv: sim.livery(l), sel, col: v.filet ? l.color : undefined }, col: l.color, id: t.id });
      }
    }
    if (beams.length) { g.globalCompositeOperation = 'lighter'; for (const b of beams) { const L = Math.max(26, Math.min(420, b.w * 7)), z = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, L); z.addColorStop(0, `rgba(255,240,195,${0.5 * n})`); z.addColorStop(1, 'rgba(255,240,195,0)'); g.fillStyle = z; g.beginPath(); g.moveTo(b.x, b.y); g.arc(b.x, b.y, L, b.a - 0.24, b.a + 0.24); g.closePath(); g.fill(); } g.globalCompositeOperation = 'source-over'; }
    if (c.k < 0.3 || !drawCars(g, cars.map((k) => k.c), c.w, c.h, g.canvas.width / c.w, n)) for (const k of cars.sort((a, b) => a.c.y - b.c.y)) drawFar(g, k.c, k.col); if (v.dedans) for (const t of sim.trains) if (t.id === v.bord || (v.sel?.t === 'train' && v.sel.id === t.id)) this.vie.dedans(sim, t, cars.filter((k) => k.id === t.id).map((k) => k.c), c); this.sheds(sim, c); this.vie.signaux(sim, c);
  }
  /** Milieu et demi-longueur d'une rame à l'écran, pour la souris. */
  target(sim: Sim, t: Train, c: Camera) { const z = pose(TRAIN[sim.lines.get(t.line)!.type], c.k), L = z.total * (1 + t.um.length), q = this.spot(sim, t, t.s - L / 2 / c.k, c, z.w); return q && { x: q.x, y: q.y - z.w * 0.5, r: Math.max(12, L * 0.45) }; }

  // ───────── Événements et météo ─────────
  private marks(sim: Sim, c: Camera, v: View) {
    if (this.z(c) > 0.012) for (const q of sim.works()) { const x = c.sx(q.x), y = c.sy(q.y); if (x > -20 && y > -20 && x < c.w + 20 && y < c.h + 20) this.extra.badge(x, y - (q.st ? 24 : 18), q.w, sim.time); }
    const g = this.g; for (const t of sim.trains) if (t.brk) { const q = this.target(sim, t, c); if (q) this.sign(q.x, q.y - 16, '#d1382e', '!'); }
    for (const e of sim.events) { if (e.x === undefined) continue; const x = c.sx(e.x), y = c.sy(e.y!), b = v.anim && e.on ? 1 + 0.12 * Math.sin(v.t * 4) : 1; if (x < -20 || y < -20 || x > c.w + 20 || y > c.h + 20) continue; g.globalAlpha = e.on ? 1 : 0.6; this.sign(x, y - 18, e.k === 'affluence' ? '#7a4fb0' : e.k === 'travaux' ? '#e08b1a' : '#d1382e', e.k === 'affluence' ? '★' : '!', b); g.globalAlpha = 1; }
  }
  private sign(x: number, y: number, col: string, s: string, z = 1) { const g = this.g, r = 11 * z; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = col; g.fill(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke(); g.fillStyle = '#fff'; g.font = `800 ${12 * z}px ${FONT}`; g.textAlign = 'center'; g.fillText(s, x, y + r * 0.55); g.textAlign = 'left'; }
  private weather(sim: Sim, c: Camera, t: number, choix?: Temps) {
    const e = choix ? { k: choix } : sim.events.find((q) => q.on && ['pluie', 'neige', 'tempete', 'canicule'].includes(q.k)); if (!e || e.k === 'clair') return; const g = this.g, W = c.w, H = c.h;
    if (e.k === 'canicule') { g.fillStyle = 'rgba(255,150,40,.07)'; g.fillRect(0, 0, W, H); return; }
    g.fillStyle = e.k === 'neige' ? `rgba(235,242,250,${(0.16 - 0.1 * this.n).toFixed(3)})` : `rgba(40,56,80,${e.k === 'tempete' ? 0.2 : 0.12})`; g.fillRect(0, 0, W, H); const n = Math.round((W * H) / (e.k === 'neige' ? 9000 : 11000));
    if (e.k === 'neige') { g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < n; i++) { const z = 0.5 + ((i * 0.754) % 1), x = (((i * 137.5 + Math.sin(t * 0.8 + i) * 14 + t * 12 * z) % W) + W) % W, y = (i * 91.7 + t * 42 * z) % H; g.beginPath(); g.arc(x, y, 1.1 * z + 0.4, 0, 7); g.fill(); } return; }
    const sl = e.k === 'tempete' ? 0.55 : 0.18, sp = e.k === 'tempete' ? 1100 : 760; g.lineWidth = 1; g.strokeStyle = this.n > 0.5 ? 'rgba(190,210,240,.32)' : 'rgba(60,85,120,.34)'; g.beginPath(); for (let i = 0; i < n; i++) { const z = 0.7 + ((i * 0.618) % 1) * 0.6, y = (i * 91.7 + t * sp * z) % (H + 40) - 20, x = (((i * 137.5 - t * sp * z * sl) % (W + 40)) + W + 40) % (W + 40) - 20; g.moveTo(x, y); g.lineTo(x + 15 * z * sl, y - 15 * z); } g.stroke();
  }

  private text(s: string, x: number, y: number, font: string, col: string, halo = 'rgba(247,247,240,.9)') { const g = this.g; g.font = font; g.lineWidth = settings.contraste ? 6 : 3.5; g.strokeStyle = halo; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  private width(s: string, font: string) { const k = font + s; let w = this.wcache.get(k); if (w === undefined) { this.g.font = font; w = this.g.measureText(s).width; this.wcache.set(k, w); } return w; }
  private labels(sim: Sim, c: Camera, v: View) {
    const boxes = this.kept.slice(), D = this.n > 0.5, put = (x: number, y: number, w: number, h: number) => { if (x > c.w || y > c.h || x + w < 0 || y + h < 0) return false; for (const b of boxes) if (x < b[2] && x + w > b[0] && y < b[3] && y + h > b[1]) return false; boxes.push([x, y, x + w, y + h]); return true; };
    const served = new Set([...sim.lines.values()].flatMap((l) => l.stops)), pick = new Set(v.linePick), S = [...sim.net.stations.values()].filter((s) => { const x = c.sx(s.x), y = c.sy(s.y); return x > -100 && y > -20 && x < c.w && y < c.h + 20; });
    const pr = (s: (typeof S)[0]) => ((v.sel?.t === 'station' && v.sel.id === s.id) || (v.hover?.t === 'station' && v.hover.id === s.id) ? 100 : 0) + (pick.has(s.id) ? 50 : 0) + (served.has(s.id) ? 20 : 0) + (s.depot ? 3 : s.mode === 'rail' ? s.platforms : 0);
    const P = this.r.places.filter((p) => { const x = c.sx(p[1]), y = c.sy(p[2]); return x > -80 && y > -20 && x < c.w + 80 && y < c.h + 20 && (p[3] === 0 || p[3] === 1 || (p[3] === 2 && this.z(c) > 0.035) || (p[3] === 3 && this.z(c) > 0.09)); }).sort((a, b) => a[3] - b[3] || b[4] - a[4]), halo = D ? 'rgba(14,21,42,.9)' : undefined;
    const towns = (r0: number, r1: number) => { for (const p of P) { if (p[3] < r0 || p[3] > r1) continue; const z = tx([17, 13.5, 11.5, 11][p[3]]), f = `${p[3] < 2 ? 700 : 500} ${z}px ${FONT}`, w = this.width(p[0], f), x = c.sx(p[1]) - w / 2, y = c.sy(p[2]); if (put(x - 4, y - z, w + 8, z + 6)) this.text(p[0], x, y, f, (settings.contraste ? (D ? ['#fff', '#fff', '#fff', '#fff'] : ['#070d1a', '#141d2c', '#1f2937', '#2b2417']) : D ? ['#f0f3fb', '#d6deef', '#b4c0da', '#c9bda2'] : ['#3c4654', '#4d5866', '#6a7480', '#8a7f6f'])[p[3]], halo); } };
    towns(0, 0);
    for (const s of S.sort((a, b) => pr(b) - pr(a))) { const q = pr(s); if (this.z(c) < 0.05 && q < 5) continue; if (this.z(c) < 0.03 && q < 20) continue; if (s.mode !== 'rail' && c.k < 0.06 && q < 50) continue; const f = `600 ${tx(q >= 50 ? 13 : 12)}px ${FONT}`, w = this.width(s.name, f), x = c.sx(s.x) + 11, y = c.sy(s.y) + 4; if (put(x - 2, y - tx(12), w + 6, tx(16))) this.text(s.name, x, y, f, D ? '#fff' : INK, halo ?? 'rgba(255,255,255,.95)'); }
    towns(1, 3);
  }
}
const box = (p: Flat): [number, number, number, number] => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
