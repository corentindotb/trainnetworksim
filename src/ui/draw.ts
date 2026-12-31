// Dessin du réseau, des gares, des étiquettes et des trains sur le canevas superposé.
import { KINDS, TRAIN } from '../core/catalog';
import { simplify, type Flat } from '../core/geo';
import type { Plan, TEdge } from '../core/network';
import type { Region } from '../core/region';
import type { Sim, Train } from '../core/sim';
import type { Camera } from './camera';
import { drawCar, type Car } from './trains2d';

export type Sel = { t: 'station' | 'edge' | 'train' | 'line'; id: number } | null;
export interface View {
  layers: { ghost: boolean; density: boolean; lines: boolean; labels: boolean };
  sel: Sel; hover: Sel; plan: Plan | null; pts: { x: number; y: number }[]; cursor: { x: number; y: number; on: boolean } | null; stationGhost: { x: number; y: number; ok: boolean } | null;
  linePick: number[]; linePath: { e: number }[] | null; tool: string; hideTrain?: number;
}
const FONT = '"Overpass Variable", sans-serif';
const INK = '#17233b';

export class Painter {
  private lod = new Map<number, { rev: TEdge; l: Flat[]; b: [number, number, number, number] }>(); private dens: HTMLCanvasElement | null = null; private ghost: { p: Flat[]; b: number[]; m: string }[]; private wcache = new Map<string, number>(); private right: boolean;
  hits: { x: number; y: number; r: number; id: number }[] = [];
  constructor(readonly g: CanvasRenderingContext2D, readonly r: Region) {
    this.ghost = r.real.edges.map((e) => ({ p: [e.pts, simplify(e.pts, 60)], b: box(e.pts), m: e.mode }));
    this.right = ['strasbourg', 'mulhouse'].includes(r.id); // l'Alsace roule à droite
  }
  private edgeLod(e: TEdge, k: number) {
    let c = this.lod.get(e.id); if (!c || c.rev !== e) { c = { rev: e, l: [e.pts, simplify(e.pts, 6), simplify(e.pts, 45)], b: box(e.pts) }; this.lod.set(e.id, c); }
    return k > 0.12 ? c.l[0] : k > 0.03 ? c.l[1] : c.l[2];
  }
  private trace(p: Flat, c: Camera, off = 0) {
    const g = this.g, n = p.length; g.beginPath();
    for (let i = 0; i < n; i += 2) {
      let x = c.sx(p[i]), y = c.sy(p[i + 1]);
      if (off) { const a = Math.max(0, i - 2), b = Math.min(n - 2, i + 2); let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1]; const l = Math.hypot(dx, dy) || 1; x += (dy / l) * off; y += (dx / l) * off; }
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
  }
  private seen(b: number[], c: Camera, m = 40) { return c.sx(b[2]) > -m && c.sx(b[0]) < c.w + m && c.sy(b[1]) > -m && c.sy(b[3]) < c.h + m; }

  frame(sim: Sim, c: Camera, v: View) {
    const g = this.g; g.clearRect(0, 0, c.w, c.h); g.lineJoin = 'round'; g.lineCap = 'round';
    if (v.layers.density) this.density(c);
    if (v.layers.ghost) { g.setLineDash([5, 5]); g.lineWidth = 1.6; for (const e of this.ghost) if (this.seen(e.b, c)) { g.strokeStyle = e.m === 'rail' ? 'rgba(70,60,80,.55)' : e.m === 'metro' ? 'rgba(130,60,120,.55)' : 'rgba(30,110,130,.55)'; this.trace(c.k > 0.05 ? e.p[0] : e.p[1], c); g.stroke(); } g.setLineDash([]); }
    if (v.linePath) { g.lineWidth = c.k > 0.9 ? 12 * c.k + 8 : 13; g.strokeStyle = 'rgba(255,194,51,.85)'; for (const l of v.linePath) { const e = sim.net.edges.get(l.e); if (e) { this.trace(this.edgeLod(e, c.k), c); g.stroke(); } } }
    this.tracks(sim, c, v);
    if (v.plan) this.plan(v, c);
    this.stations(sim, c, v);
    this.trains(sim, c, v);
    if (v.layers.labels) this.labels(sim, c, v);
    if (v.stationGhost) { const q = v.stationGhost; g.beginPath(); g.arc(c.sx(q.x), c.sy(q.y), 9, 0, 7); g.fillStyle = q.ok ? 'rgba(255,255,255,.95)' : 'rgba(209,56,46,.4)'; g.fill(); g.lineWidth = 3; g.strokeStyle = q.ok ? '#1c6fb0' : '#d1382e'; g.stroke(); }
    if (v.cursor) { g.beginPath(); g.arc(c.sx(v.cursor.x), c.sy(v.cursor.y), v.cursor.on ? 8 : 4, 0, 7); g.lineWidth = 2.5; g.strokeStyle = v.cursor.on ? '#e08b1a' : INK; g.stroke(); }
  }

  private density(c: Camera) {
    if (!this.dens) {
      const N = this.r.densN, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d')!, im = x.createImageData(N, N), a = ((2 * this.r.half) / N / 1000) ** 2;
      // teinte unique, du clair au foncé
      for (let i = 0; i < N * N; i++) { const d = this.r.dens[i] / a, t = Math.min(1, Math.log10(1 + d / 40) / 2.4); im.data.set([190 - 135 * t, 120 - 100 * t, 150 - 50 * t, d < 15 ? 0 : 40 + 175 * t], i * 4); }
      x.putImageData(im, 0, 0); this.dens = cv;
    }
    const H = this.r.half; this.g.imageSmoothingEnabled = true; this.g.drawImage(this.dens, c.sx(-H), c.sy(H), 2 * H * c.k, 2 * H * c.k);
  }

  private tracks(sim: Sim, c: Camera, v: View) {
    const g = this.g, used = new Map<number, string[]>();
    if (v.layers.lines) for (const l of sim.lines.values()) { const p = sim.paths.get(l.id); if (p) for (const e of new Set(p[0].legs.map((q) => q.e))) { const a = used.get(e); a ? a.push(l.color) : used.set(e, [l.color]); } }
    const vis = [...sim.net.edges.values()].filter((e) => { this.edgeLod(e, c.k); return this.seen(this.lod.get(e.id)!.b, c); });
    const sorted = vis.sort((a, b) => +(b.struct[0]?.[2] === 'tunnel') - +(a.struct[0]?.[2] === 'tunnel')), near = c.k > 0.9;
    for (const e of sorted) {
      const p = this.edgeLod(e, c.k), tun = e.struct.length === 1 && e.struct[0][2] === 'tunnel' && e.struct[0][1] - e.struct[0][0] > e.len * 0.9, city = KINDS[e.kind].mode !== 'rail';
      const sel = v.sel?.t === 'edge' && v.sel.id === e.id, hov = v.hover?.t === 'edge' && v.hover.id === e.id;
      if (sel || hov) { this.trace(p, c); g.lineWidth = near ? 12 * c.k + 6 : 10; g.strokeStyle = sel ? 'rgba(255,194,51,.95)' : 'rgba(255,194,51,.55)'; g.stroke(); }
      if (near) {
        const sp = e.tracks === 2 ? 2.1 : 0; this.trace(p, c);
        g.lineWidth = (e.tracks === 2 ? 8.6 : 4.6) * c.k; g.strokeStyle = tun ? 'rgba(120,115,125,.35)' : city && e.kind === 'tram' ? '#c9cbb9' : '#b3a898'; g.lineCap = 'butt'; g.stroke();
        for (const o of sp ? [-sp, sp] : [0]) {
          if (c.k > 1.8 && e.kind !== 'tram' && !tun) { this.trace(p, c, o * c.k); g.lineWidth = 2.5 * c.k; g.setLineDash([0.28 * c.k, 0.45 * c.k]); g.strokeStyle = '#8b7d6c'; g.stroke(); g.setLineDash([]); }
          for (const r of [-0.72, 0.72]) { this.trace(p, c, (o + r) * c.k); g.lineWidth = Math.max(0.7, 0.13 * c.k); g.strokeStyle = tun ? 'rgba(90,95,105,.5)' : '#59626b'; g.stroke(); }
        }
        g.lineCap = 'round';
      } else {
        const w = (e.kind === 'hsl' ? 3.4 : city ? 2.2 : 2.8) * (e.tracks === 2 ? 1 : 0.65) * Math.min(1.5, 0.75 + c.k * 3);
        if (!tun) { this.trace(p, c); g.lineWidth = w + 2; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); }
        else g.setLineDash([6, 5]);
        this.trace(p, c); g.lineWidth = w; g.strokeStyle = e.kind === 'hsl' ? '#27406f' : e.kind === 'fast' ? '#33507a' : e.kind === 'metro' ? '#6c4a7d' : e.kind === 'tram' ? '#3f7f86' : '#4a525c'; g.stroke(); g.setLineDash([]);
      }
      if (c.k > 0.04) for (const s of e.struct) if (s[2] === 'pont' && s[1] - s[0] > 40) this.bridge(e, s[0], s[1], c, near);
      const cols = used.get(e.id);
      if (cols) { const w = near ? 3 : Math.min(4.5, 2.6 + c.k * 8), base = near ? (e.tracks === 2 ? 4.3 : 2.3) * c.k + 4 : cols.length === 1 ? 0 : (-(cols.length - 1) / 2) * w; const dir = e.pts[e.pts.length - 2] - e.pts[0] + 0.3 * (e.pts[e.pts.length - 1] - e.pts[1]) >= 0 ? 1 : -1; cols.slice(0, 7).forEach((col, i) => { this.trace(p, c, dir * (base + i * w)); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }); }
    }
  }
  private bridge(e: TEdge, a: number, b: number, c: Camera, near: boolean) {
    const g = this.g, o: Flat = []; for (let i = 0; i < e.cum.length; i++) if (e.cum[i] >= a && e.cum[i] <= b) o.push(e.pts[i * 2], e.pts[i * 2 + 1]);
    if (o.length < 4) return; const w = near ? (e.tracks === 2 ? 5.4 : 3.3) * c.k : 4; g.lineWidth = near ? 2 : 1.3; g.strokeStyle = '#58606a'; g.lineCap = 'butt'; for (const s of [-w, w]) { this.trace(o, c, s); g.stroke(); } g.lineCap = 'round';
  }

  private plan(v: View, c: Camera) {
    const g = this.g, P = v.plan!, K = KINDS[P.opts.kind].v;
    for (const r of P.runs) {
      this.trace(r.pts, c); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
      for (const [a, b, sp] of r.speeds) { const o: Flat = []; for (let i = 0; i < r.cum.length; i++) if (r.cum[i] >= a - 0.1 && r.cum[i] <= b + 0.1) o.push(r.pts[i * 2], r.pts[i * 2 + 1]); this.trace(o, c); g.lineWidth = 5; const f = sp / K; g.strokeStyle = P.error ? '#d1382e' : f > 0.85 ? '#1c6fb0' : f > 0.55 ? '#e0a21a' : '#d9622b'; g.stroke(); }
      for (const s of r.struct) { const o: Flat = []; for (let i = 0; i < r.cum.length; i++) if (r.cum[i] >= s[0] && r.cum[i] <= s[1]) o.push(r.pts[i * 2], r.pts[i * 2 + 1]); if (o.length < 4) continue; g.lineWidth = 2; g.strokeStyle = s[2] === 'pont' ? '#17233b' : '#7a4fb0'; if (s[2] === 'tunnel') g.setLineDash([5, 4]); for (const w of [-7, 7]) { this.trace(o, c, w); g.stroke(); } g.setLineDash([]); }
    }
    for (const q of v.pts) { g.beginPath(); g.arc(c.sx(q.x), c.sy(q.y), 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); }
  }

  private stations(sim: Sim, c: Camera, v: View) {
    const g = this.g; this.hits = []; const served = new Set([...sim.lines.values()].flatMap((l) => l.stops)); const near = c.k > 0.9;
    for (const s of sim.net.stations.values()) {
      const x = c.sx(s.x), y = c.sy(s.y); if (x < -400 || y < -400 || x > c.w + 400 || y > c.h + 400) continue;
      const pick = v.linePick.indexOf(s.id), sel = v.sel?.t === 'station' && v.sel.id === s.id, hov = v.hover?.t === 'station' && v.hover.id === s.id;
      const big = s.mode === 'rail' ? 4.4 + Math.min(4, s.platforms * 0.5) : 3.4, z = Math.min(1.5, 0.55 + c.k * 9), on = served.has(s.id);
      if (!on && s.mode !== 'rail' && c.k < 0.035 && !sel && pick < 0) continue;
      if (near) this.platforms(sim, s, c);
      const r = big * z * (hov || sel ? 1.35 : 1);
      if (near && !sel && !hov && pick < 0) { this.hits.push({ x, y, r: 14, id: s.id }); continue; }
      g.beginPath(); if (s.mode === 'rail') g.arc(x, y, r, 0, 7); else g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.45);
      g.fillStyle = pick >= 0 ? '#ffc233' : '#fff'; g.fill(); g.lineWidth = Math.max(1.3, r * 0.36); g.strokeStyle = sel || hov ? '#e08b1a' : on ? INK : '#7c8591'; g.stroke();
      if (pick >= 0) { g.fillStyle = INK; g.font = `700 11px ${FONT}`; g.textAlign = 'center'; g.fillText(String(pick + 1), x, y + 4); g.textAlign = 'left'; }
      this.hits.push({ x, y, r: Math.max(9, r + 4), id: s.id });
      const w = sim.stats.get(s.id)?.n ?? 0; if (w > 25 && c.k > 0.012) { const q = Math.min(26, 3 + Math.sqrt(w) * 0.55); g.beginPath(); g.arc(x, y, r + q, 0, 7); g.fillStyle = w > 800 ? 'rgba(209,56,46,.28)' : w > 300 ? 'rgba(224,139,26,.26)' : 'rgba(28,111,176,.2)'; g.fill(); }
    }
  }
  /** Quais en léger volume de part et d'autre des voies. */
  private platforms(sim: Sim, s: { node: number; len: number; platforms: number; mode: string; x: number; y: number }, c: Camera) {
    const g = this.g, id = sim.net.adj.get(s.node)?.[0]; if (id === undefined) return; const e = sim.net.edges.get(id)!, a = -sim.net.heading(e, s.node), dbl = e.tracks === 2, L = (s.len / 2) * c.k, W = (s.mode === 'tram' ? 2.6 : 4.5) * c.k, o = ((dbl ? 4 : 1.9)) * c.k, h = 1.1 * c.k;
    for (const q of dbl || s.platforms > 1 ? [-1, 1] : [1]) {
      const y0 = q > 0 ? o : -o - W, ca = Math.cos(a), sa = Math.sin(a), P = (u: number, w: number): [number, number] => [c.sx(s.x) + u * ca - w * sa, c.sy(s.y) + u * sa + w * ca];
      const k = [P(-L, y0), P(L, y0), P(L, y0 + W), P(-L, y0 + W)]; const poly = (d: number) => { g.beginPath(); for (const [x, y] of k) g.lineTo(x, y - d); g.closePath(); };
      g.fillStyle = '#8d8a84'; poly(0); g.fill(); g.fillStyle = '#dcd8ce'; poly(h); g.fill(); g.lineWidth = Math.max(1, 0.25 * c.k); g.strokeStyle = '#f4d35e'; const i = q > 0 ? 0 : 3, j = q > 0 ? 1 : 2; g.beginPath(); g.moveTo(k[i][0], k[i][1] - h); g.lineTo(k[j][0], k[j][1] - h); g.stroke();
      const m = Math.min(L * 0.45, 40 * c.k), sh = [P(-m, y0 + W * 0.2), P(m, y0 + W * 0.2), P(m, y0 + W * 0.8), P(-m, y0 + W * 0.8)]; g.beginPath(); for (const [x, y] of sh) g.lineTo(x, y - h * 2.4); g.closePath(); g.fillStyle = 'rgba(70,92,112,.88)'; g.fill();
    }
  }

  trainPose(sim: Sim, t: Train, c: Camera) {
    const T = TRAIN[sim.lines.get(t.line)!.type], w = Math.max(T.w * c.k, Math.min(9.5, 5 + c.k * 14)), real = (T.len / T.cars) * c.k, scaled = T.w * c.k >= w - 0.01;
    const len = scaled ? real : Math.max(real, w * (T.cars > 6 ? 2.3 : 2.5)), n = scaled ? T.cars : Math.min(T.cars, c.k < 0.09 ? 2 : c.k < 0.2 ? 3 : c.k < 0.45 ? 5 : T.cars);
    return { T, w, len, n };
  }
  private trains(sim: Sim, c: Camera, v: View) {
    const g = this.g, cars: { c: Car; T: any; col: string; sel: boolean }[] = [];
    for (const t of sim.trains) {
      if (t.st === 'depot') continue; const l = sim.lines.get(t.line)!, h = sim.pos(t, 0); if (!h) continue; const x = c.sx(h.x), y = c.sy(h.y); if (x < -900 || y < -900 || x > c.w + 900 || y > c.h + 900) continue;
      const { T, w, len, n } = this.trainPose(sim, t, c), gap = w * 0.12, sel = (v.sel?.t === 'train' && v.sel.id === t.id) || (v.hover?.t === 'train' && v.hover.id === t.id), p = sim.path(t)!;
      const at = (back: number) => { const q = sim.pos(t, back)!; const s = t.s - back, over = s < 0 ? s : s > p.L ? s - p.L : 0; const X = c.sx(q.x) + Math.cos(q.a) * over * c.k, Y = c.sy(q.y) - Math.sin(q.a) * over * c.k; const e = sim.net.edges.get(Math.abs(q.e))!; const off = e.tracks === 2 ? (this.right && T.modes[0] === 'rail') || T.modes[0] !== 'rail' ? 1 : -1 : 0, d = off * Math.max(2.1 * c.k, w * 0.6); return { x: X + Math.sin(q.a) * d, y: Y + Math.cos(q.a) * d, tun: q.tun }; };
      for (let i = 0; i < n; i++) {
        const a = at((i * (len + gap)) / c.k), b = at((i * (len + gap) + len) / c.k), dx = a.x - b.x, dy = a.y - b.y; if (dx * dx + dy * dy < 0.01) continue;
        cars.push({ c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(dy, dx), len, w, first: i === 0, last: i === n - 1, tun: a.tun && b.tun, i }, T, col: l.color, sel });
      }
    }
    cars.sort((a, b) => a.c.y - b.c.y); for (const k of cars) drawCar(g, k.c, k.T, k.col, k.sel);
  }

  private text(s: string, x: number, y: number, font: string, col: string, halo = 'rgba(247,247,240,.9)') { const g = this.g; g.font = font; g.lineWidth = 3.5; g.strokeStyle = halo; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  private width(s: string, font: string) { const k = font + s; let w = this.wcache.get(k); if (w === undefined) { this.g.font = font; w = this.g.measureText(s).width; this.wcache.set(k, w); } return w; }
  private labels(sim: Sim, c: Camera, v: View) {
    const boxes: number[][] = [], put = (x: number, y: number, w: number, h: number) => { if (x > c.w || y > c.h || x + w < 0 || y + h < 0) return false; for (const b of boxes) if (x < b[2] && x + w > b[0] && y < b[3] && y + h > b[1]) return false; boxes.push([x, y, x + w, y + h]); return true; };
    const served = new Set([...sim.lines.values()].flatMap((l) => l.stops)), pick = new Set(v.linePick), S = [...sim.net.stations.values()].filter((s) => { const x = c.sx(s.x), y = c.sy(s.y); return x > -100 && y > -20 && x < c.w && y < c.h + 20; });
    const pr = (s: (typeof S)[0]) => ((v.sel?.t === 'station' && v.sel.id === s.id) || (v.hover?.t === 'station' && v.hover.id === s.id) ? 100 : 0) + (pick.has(s.id) ? 50 : 0) + (served.has(s.id) ? 20 : 0) + (s.mode === 'rail' ? s.platforms : 0);
    const P = this.r.places.filter((p) => { const x = c.sx(p[1]), y = c.sy(p[2]); return x > -80 && y > -20 && x < c.w + 80 && y < c.h + 20 && (p[3] === 0 || p[3] === 1 || (p[3] === 2 && c.k > 0.035) || (p[3] === 3 && c.k > 0.09)); }).sort((a, b) => a[3] - b[3] || b[4] - a[4]);
    const towns = (r0: number, r1: number) => { for (const p of P) { if (p[3] < r0 || p[3] > r1) continue; const z = [17, 13.5, 11.5, 11][p[3]], f = `${p[3] < 2 ? 700 : 500} ${z}px ${FONT}`, w = this.width(p[0], f), x = c.sx(p[1]) - w / 2, y = c.sy(p[2]); if (put(x - 4, y - z, w + 8, z + 6)) this.text(p[0], x, y, f, ['#3c4654', '#4d5866', '#6a7480', '#8a7f6f'][p[3]]); } };
    towns(0, 0);
    for (const s of S.sort((a, b) => pr(b) - pr(a))) { const q = pr(s); if (c.k < 0.03 && q < 5) continue; if (c.k < 0.02 && q < 20) continue; if (s.mode !== 'rail' && c.k < 0.06 && q < 50) continue; const f = `600 ${q >= 50 ? 13 : 12}px ${FONT}`, w = this.width(s.name, f), x = c.sx(s.x) + 11, y = c.sy(s.y) + 4; if (put(x - 2, y - 12, w + 6, 16)) this.text(s.name, x, y, f, INK, 'rgba(255,255,255,.95)'); }
    towns(1, 3);
  }
}
const box = (p: Flat): [number, number, number, number] => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
