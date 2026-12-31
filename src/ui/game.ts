import { KINDS, LINE_COLORS, STATION, TRAIN, type TrackKind } from '../core/catalog';
import { Projection } from '../core/geo';
import type { Anchor, Level, Plan } from '../core/network';
import type { Mode, Region } from '../core/region';
import { buildPath } from '../core/routing';
import { Sim } from '../core/sim';
import { Basemap } from './basemap';
import { Camera } from './camera';
import { Painter, type Sel, type View } from './draw';
import { store, type SaveMeta } from './io';

export type Tool = 'select' | 'track' | 'station' | 'line' | 'demolish';
export const SPEEDS = [0, 20, 90, 400, 2000];

export class Game {
  cam = new Camera(); speed = 0; lastSpeed = 1; tool: Tool = 'select'; sel: Sel = null; hover: Sel = null; follow = false;
  track: { kind: TrackKind; tracks: number; elec: boolean; level: Level } = { kind: 'rail', tracks: 2, elec: true, level: 'auto' };
  station = { platforms: 2, len: 220, mode: 'rail' as Mode }; stationInfo: { cost: number; name: string } | null = null;
  anchors: Anchor[] = []; cursor: Anchor | null = null; plan: Plan | null = null;
  line = { picks: [] as number[], omni: true, type: 'regio', edit: 0 }; lineErr = ''; lineStops: number[] = []; linePath: { e: number }[] | null = null;
  layers = { ghost: true, density: false, lines: true, labels: true }; panel: 'lines' | 'money' | 'help' | null = 'help';
  toasts: { id: number; text: string; bad: boolean }[] = []; saveId: string; saveName: string; savedAt = 0; fps = 0;
  private subs = new Set<() => void>(); private base!: Basemap; private paint!: Painter; private raf = 0; private last = 0; private lastDay = 0; private box!: HTMLElement; private cv!: HTMLCanvasElement; private ro!: ResizeObserver; private moveDirty = false; private mouse = { x: 0, y: 0, in: false }; private keys = new Set<string>(); private off: (() => void)[] = []; private acc = 0;

  constructor(readonly region: Region, readonly sim: Sim, save?: SaveMeta) {
    this.saveId = save?.id ?? `p-${Date.now()}`; this.saveName = save?.name ?? region.name; this.lastDay = sim.day; if (save) this.panel = null;
    this.layers.ghost = ![...sim.net.edges.values()].some((e) => e.imported);
    sim.onGameOver = () => { this.setSpeed(0); this.emit(); };
  }
  on(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  emit() { for (const f of this.subs) f(); }
  toast(text: string, bad = false) { const id = Date.now() + Math.random(); this.toasts = [...this.toasts.slice(-3), { id, text, bad }]; setTimeout(() => { this.toasts = this.toasts.filter((t) => t.id !== id); this.emit(); }, 4200); this.emit(); }

  mount(box: HTMLElement) {
    this.box = box; const m = document.createElement('div'); m.className = 'fond'; this.cv = document.createElement('canvas'); this.cv.className = 'reseau'; this.cv.tabIndex = 0; this.cv.setAttribute('aria-label', 'Carte du réseau'); box.append(m, this.cv);
    this.base = new Basemap(m, this.region, new Projection(this.region.lon, this.region.lat)); this.paint = new Painter(this.cv.getContext('2d')!, this.region);
    const size = () => { const w = box.clientWidth, h = box.clientHeight, d = Math.min(2, devicePixelRatio); this.cam.w = w; this.cam.h = h; this.cv.width = w * d; this.cv.height = h * d; this.paint.g.setTransform(d, 0, 0, d, 0, 0); this.base.resize(); };
    size(); this.cam.setup(this.region.half);
    const c = this.region.places.find((p) => this.region.name.startsWith(p[0]) && p[3] < 2), z = c ?? [...this.region.zones].sort((a, b) => b.pop / b.size - a.pop / a.size).map((q) => ['', q.x, q.y] as const)[0]; if (z) this.cam.follow(z[1], z[2]); this.ro = new ResizeObserver(size); this.ro.observe(box); this.input(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  unmount() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.off.forEach((f) => f()); this.base.destroy(); this.box.replaceChildren(); }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (dt > 0) this.fps = this.fps * 0.95 + (1 / dt) * 0.05;
    if (this.speed && !this.sim.over) {
      let todo = dt * SPEEDS[this.speed]; const t0 = performance.now();
      // au-delà de 14 ms de calcul par image, on préfère ralentir le temps que saccader
      while (todo > 1e-4 && performance.now() - t0 < 14) { const s = Math.min(1, todo); this.sim.step(s); todo -= s; }
      if (this.sim.day !== this.lastDay) { this.lastDay = this.sim.day; void this.save(true); }
    }
    const v = 700 * dt; if (this.keys.size) this.cam.pan((this.keys.has('ArrowLeft') ? v : 0) - (this.keys.has('ArrowRight') ? v : 0), (this.keys.has('ArrowUp') ? v : 0) - (this.keys.has('ArrowDown') ? v : 0));
    if (this.follow && this.sel?.t === 'train') { const t = this.sim.trains.find((q) => q.id === this.sel!.id), p = t && t.st !== 'depot' && this.sim.pos(t, 0); if (p) this.cam.follow(p.x, p.y); }
    this.cam.tick(dt); if (this.moveDirty) { this.moveDirty = false; this.point(); }
    this.base.sync(this.cam); this.paint.frame(this.sim, this.cam, this.view());
    this.acc += dt; if (this.acc > 0.2) { this.acc = 0; this.emit(); }
  };
  private view(): View {
    const T = this.tool, l = this.sel?.t === 'line' ? this.sim.paths.get(this.sel.id)?.[0].legs : null;
    return { layers: this.layers, sel: this.sel, hover: this.hover, plan: T === 'track' ? this.plan : null, pts: T === 'track' ? this.anchors : [], cursor: T === 'track' && this.cursor && this.mouse.in ? { x: this.cursor.x, y: this.cursor.y, on: !!this.cursor.snap } : null, stationGhost: T === 'station' && this.cursor && this.mouse.in ? { x: this.cursor.x, y: this.cursor.y, ok: !!this.stationInfo } : null, linePick: T === 'line' ? this.lineStops : [], linePath: T === 'line' ? this.linePath : l ?? null, tool: T };
  }

  // ───────── Outils ─────────
  setTool(t: Tool) { this.tool = t; this.anchors = []; this.plan = null; this.hover = null; this.line.picks = []; this.line.edit = 0; this.refreshLine(); if (t !== 'select') this.sel = null; this.moveDirty = true; this.emit(); }
  setSpeed(i: number) { if (i) this.lastSpeed = i; this.speed = i; this.emit(); }
  select(s: Sel, center = false) {
    this.sel = s; this.follow = false; if (s && this.panel) this.panel = null;
    if (center && s) { if (s.t === 'station') { const q = this.sim.net.stations.get(s.id)!; this.cam.goto(q.x, q.y, Math.max(this.cam.k, 0.12)); } if (s.t === 'line') { const l = this.sim.lines.get(s.id)!, S = l.stops.map((i) => this.sim.net.stations.get(i)!).filter(Boolean); if (S.length) this.cam.fit(Math.min(...S.map((q) => q.x)), Math.min(...S.map((q) => q.y)), Math.max(...S.map((q) => q.x)), Math.max(...S.map((q) => q.y))); } }
    this.emit();
  }
  setKind(k: TrackKind) { this.track.kind = k; const m = KINDS[k].mode; this.station = { mode: m, platforms: 2, len: STATION[m].len }; if (this.anchors.length) this.replan(); this.emit(); }
  replan() { const a = this.cursor && this.mouse.in ? [...this.anchors, this.cursor] : this.anchors; this.plan = a.length > 1 ? this.sim.net.plan(a, this.track) : null; }
  build() {
    if (this.anchors.length < 2) return; const p = this.sim.net.plan(this.anchors, this.track), e = this.sim.buildTrack(p);
    if (e) this.toast(e, true); else { this.toast(`Voie construite : ${(p.len / 1000).toFixed(1).replace('.', ',')} km`); this.anchors = []; this.plan = null; } this.emit();
  }
  undo() { if (this.tool === 'track' && this.anchors.length) { this.anchors.pop(); this.replan(); } else { const l = this.sim.undoLast(); this.toast(l ? `Annulé : ${l}` : 'Rien à annuler'); if (this.sel && this.sel.t !== 'train' && this.sel.t !== 'line') this.sel = null; } this.emit(); }

  refreshLine() {
    const { picks, omni, type } = this.line, T = TRAIN[type]; this.lineErr = ''; this.lineStops = picks.slice(); this.linePath = null; if (picks.length < 2) return;
    const p = buildPath(this.sim.net, picks, T); if ('why' in p) { this.lineErr = p.why; return; } this.linePath = p.legs; if (!omni) return;
    const out: number[] = []; const last = p.stopEl[p.stopEl.length - 1];
    p.els.forEach((e, i) => { if (e.t !== 'p' || i > last) return; const s = this.sim.net.stations.get(e.key)!; if (p.stopEl.includes(i) || (T.modes.includes(s.mode) && s.len >= T.len - 5)) if (out[out.length - 1] !== s.id) out.push(s.id); }); this.lineStops = out;
  }
  finishLine() {
    if (this.lineStops.length < 2 || this.lineErr) return this.toast(this.lineErr || 'Choisis au moins deux gares', true);
    const ed = this.line.edit && this.sim.lines.get(this.line.edit), stops = this.lineStops.slice(); let id: number;
    if (ed) { this.sim.updateLine(ed, { stops }); id = ed.id; }
    else { const used = [...this.sim.lines.values()].map((l) => l.color), l = this.sim.addLine(stops, this.line.type, LINE_COLORS.find((c) => !used.includes(c)) ?? LINE_COLORS[this.sim.lines.size % LINE_COLORS.length]); id = l.id; }
    this.setTool('select'); this.select({ t: 'line', id }); const l = this.sim.lines.get(id)!; if (l.error) this.toast(l.error, true);
  }
  editLine(id: number) { const l = this.sim.lines.get(id)!; this.setTool('line'); this.line = { picks: l.stops.slice(), omni: false, type: l.type, edit: id }; this.refreshLine(); this.emit(); }

  // ───────── Souris et clavier ─────────
  private hit(px: number, py: number): Sel {
    const c = this.cam; if (this.tool === 'select') for (const t of this.sim.trains) { if (t.st === 'depot') continue; const { len, n, w } = this.paint.trainPose(this.sim, t, c), q = this.sim.pos(t, Math.min(t.s, (len * n) / 2 / c.k)); if (q && Math.hypot(c.sx(q.x) - px, c.sy(q.y) - w * 0.5 - py) < Math.max(12, len * n * 0.45)) return { t: 'train', id: t.id }; }
    let b: Sel = null, d = 1e9; for (const h of this.paint.hits) { const q = Math.hypot(h.x - px, h.y - py); if (q < h.r + 3 && q < d) { d = q; b = { t: 'station', id: h.id }; } } if (b) return b;
    const a = this.sim.net.snap(c.wx(px), c.wy(py), 9 / c.k); return a.snap?.t === 'edge' ? { t: 'edge', id: a.snap.id } : null;
  }
  private point() {
    const { x, y } = this.mouse, c = this.cam, wx = c.wx(x), wy = c.wy(y), net = this.sim.net;
    if (this.tool === 'track') { this.cursor = net.snap(wx, wy, 15 / c.k, KINDS[this.track.kind].mode); this.replan(); }
    else if (this.tool === 'station') { const S = this.station; this.cursor = net.snap(wx, wy, 18 / c.k, S.mode); const a = this.cursor, busy = a.snap?.t === 'node' && net.nodes.get(a.snap.id)!.st; this.stationInfo = busy || Math.max(Math.abs(wx), Math.abs(wy)) > this.region.half ? null : { cost: this.sim.net_(net.stationCost(S.mode, S.platforms, S.len, a.x, a.y)), name: net.stationName(a.x, a.y) }; }
    else { this.cursor = null; const h = this.hit(x, y); this.hover = this.tool === 'line' && h?.t !== 'station' ? null : h; this.cv.style.cursor = this.hover ? 'pointer' : this.tool === 'select' ? 'grab' : 'crosshair'; return; }
    this.cv.style.cursor = 'crosshair';
  }
  private click() {
    this.point(); const T = this.tool;
    if (T === 'select') { this.select(this.hover); return; }
    if (T === 'track') { const a = this.cursor!, l = this.anchors[this.anchors.length - 1]; if (l && Math.hypot(l.x - a.x, l.y - a.y) * this.cam.k < 6) { this.build(); return; } this.anchors.push(a); this.replan(); this.emit(); return; }
    if (T === 'station') { if (!this.stationInfo) return this.toast('Il y a déjà une gare ici', true); const r = this.sim.buildStation(this.cursor!, this.station.mode, this.station.platforms, this.station.len); typeof r === 'string' ? this.toast(r, true) : this.toast(`${STATION[r.mode].label} créé${r.mode === 'tram' ? '' : 'e'} : ${r.name}`); this.moveDirty = true; return; }
    if (!this.hover) return;
    if (T === 'line') { const p = this.line.picks, id = this.hover.id; if (p[p.length - 1] === id) p.pop(); else { if (!p.length && !this.line.edit) { const m = this.sim.net.stations.get(id)!.mode; if (!TRAIN[this.line.type].modes.includes(m)) this.line.type = m === 'rail' ? 'regio' : m === 'metro' ? 'metro52' : 'tram32'; } p.push(id); } this.refreshLine(); this.emit(); return; }
    if (T === 'demolish' && this.hover.t !== 'train') { this.sim.demolish(this.hover.t as 'edge' | 'station', this.hover.id); this.toast('Démoli. Ctrl+Z pour annuler'); this.hover = null; }
  }
  private input() {
    const cv = this.cv, on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, k: K | string, f: (e: any) => void, o?: any) => { el.addEventListener(k, f, o); this.off.push(() => el.removeEventListener(k, f, o)); };
    let down: { x: number; y: number; b: number; moved: boolean } | null = null;
    on(cv, 'pointerdown', (e: PointerEvent) => { cv.focus({ preventScroll: true }); cv.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY, b: e.button, moved: false }; });
    on(cv, 'pointermove', (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(); if (down) { if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true; if (down.moved) { this.cam.pan(e.clientX - r.left - this.mouse.x, e.clientY - r.top - this.mouse.y); this.follow = false; cv.style.cursor = 'grabbing'; } }
      this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true }; if (!down?.moved) this.moveDirty = true;
    });
    on(cv, 'pointerup', (e: PointerEvent) => { const r = cv.getBoundingClientRect(); this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: true }; const d = down; down = null; if (!d) return; this.moveDirty = true; if (d.moved) return; if (d.b === 0) this.click(); else if (d.b === 2) { if (this.tool === 'track') this.anchors.length > 1 ? this.build() : this.setTool('select'); else if (this.tool === 'line') this.finishLine(); else this.setTool('select'); } });
    on(cv, 'pointerleave', () => { this.mouse.in = false; this.hover = null; if (this.tool === 'track') this.replan(); });
    on(cv, 'contextmenu', (e: Event) => e.preventDefault());
    on(cv, 'wheel', (e: WheelEvent) => { e.preventDefault(); const r = cv.getBoundingClientRect(), dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY; this.cam.zoom(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX - r.left, e.clientY - r.top); this.moveDirty = true; }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,select,textarea')) return; const k = e.key;
      if (k.startsWith('Arrow')) { this.keys.add(k); e.preventDefault(); return; }
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); this.undo(); return; } if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { e.preventDefault(); void this.save(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === ' ') { e.preventDefault(); this.setSpeed(this.speed ? 0 : this.lastSpeed); } else if (/^[1-4]$/.test(k)) this.setSpeed(+k);
      else if (k === 'Escape') { if (this.tool === 'track' && this.anchors.length) { this.anchors = []; this.plan = null; this.emit(); } else if (this.tool !== 'select') this.setTool('select'); else { this.panel = null; this.select(null); } }
      else if (k === 'Enter' && !(e.target as HTMLElement).closest?.('button')) this.tool === 'track' ? this.build() : this.tool === 'line' && this.finishLine(); else if (k === 'Backspace' && this.tool === 'track') this.undo();
      else { const t = ({ v: 'track', g: 'station', l: 'line', x: 'demolish', s: 'select' } as Record<string, Tool>)[k.toLowerCase()]; if (t) this.setTool(t); else if (k === '+' || k === '=') this.cam.zoom(1.5, this.cam.w / 2, this.cam.h / 2); else if (k === '-') this.cam.zoom(1 / 1.5, this.cam.w / 2, this.cam.h / 2); }
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key)); on(window, 'blur', () => this.keys.clear());
  }

  async save(auto = false) {
    const s = this.sim, km = [...s.net.edges.values()].reduce((q, e) => q + e.len, 0) / 1000;
    const m: SaveMeta = { id: this.saveId, name: this.saveName, region: this.region.id, regionName: this.region.name, diff: s.diff.id, day: s.day, money: s.money, when: Date.now(), km: Math.round(km), lines: s.lines.size };
    try { await store.write(m.id, JSON.stringify(m), JSON.stringify(s.toJSON())); if (this.region.id.startsWith('osm-') && !this.savedAt) await store.write(this.region.id, null, JSON.stringify(this.region)); this.savedAt = Date.now(); if (!auto) this.toast('Partie enregistrée'); } catch (e) { this.toast(`Enregistrement impossible : ${(e as Error).message}`, true); }
  }
}
