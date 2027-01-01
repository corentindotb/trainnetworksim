// Couches de la carte : analyses, chantiers et leurs engins, immeubles nés autour des gares, zones tarifaires.
import { PC, nombre, tr } from '../core/langue';
import { charge, flux, gains, voitures, type Carte, type Charge, type Trafic } from '../core/analyse';
import { progress, type Work } from '../core/chantier';
import { at, hyp, slice, type Flat } from '../core/geo';
import { LANE, type TEdge } from '../core/network';
import type { Sim } from '../core/sim';
import type { Tarif } from '../core/tarif';
import type { Camera } from './camera';
import { ramp, stateOf } from './teintes';

const nf = (n: number, d = 0) => nombre(n, d);
/** Ce que les couches empruntent au peintre : tracé, volumes et étiquettes. */
export interface Brush { g: CanvasRenderingContext2D; trace(p: Flat, c: Camera, off?: number): void; block(p: Flat, c: Camera, h: number, wall: string, roof: string, windows: boolean): void; tag(s: string, x: number, y: number, col: string): void; rails(p: Flat, c: Camera, axes: number[], kind: string, tun?: boolean): void; lodOf(e: TEdge, k: number): Flat; seen(e: TEdge, c: Camera): boolean }
interface Bit { t: 'box' | 'vat' | 'heap'; x: number; y: number; p?: Flat; r?: number; h: number; a: string; b: string; w?: number }
interface House { p: Flat; y: number; h: number; wall: string; roof: string }

export class Couches {
  private fx = new Map<number, number>(); private ch = new Map<number, Charge>(); private tr: Trafic[] = []; private key = ''; private town = { rev: -1, day: -1, n: new Map<number, number>(), h: new Map<number, House[]>() };
  scale: [number, number] | null = null; private pad: HTMLCanvasElement | null = null;
  constructor(private b: Brush) {}
  /** Recalcule la carte affichée quand le réseau, les voyageurs ou l'heure ont changé. */
  private update(s: Sim, m: Carte) {
    const k = `${m}/${s.net.rev}/${s.day}/${Math.floor(s.time / 1800)}/${s.asg?.total ?? 0}/${[...s.lines.values()].map((l) => `${l.peak}${l.active}${l.fleet > 0}`)}`; if (k === this.key) return; this.key = k;
    if (m === 'flux') { this.fx = flux(s); const M = Math.max(0, ...this.fx.values()); this.scale = M ? [0, M] : null; } if (m === 'charge') { this.ch = charge(s); this.scale = null; }
    if (m === 'voiture') { this.tr = voitures(s); this.scale = this.tr.length ? [Math.round(this.tr[this.tr.length - 1].n / 10) * 10, Math.round(this.tr[0].n / 10) * 10] : null; } if (m === 'desserte') this.scale = [0, 0.3];
  }
  /** Quartiers colorés selon leur desserte, sous les voies. */
  under(s: Sim, c: Camera, m: Carte) {
    this.update(s, m); if (m !== 'desserte') return;
    // peints opaques à part puis posés d'un coup : deux quartiers qui se recouvrent ne foncent pas la carte
    const P = (this.pad ??= document.createElement('canvas')), W = Math.ceil(c.w / 2), H = Math.ceil(c.h / 2); if (P.width !== W || P.height !== H) { P.width = W; P.height = H; } const g = P.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.scale(0.5, 0.5); const A = s.asg;
    s.region.zones.map((z, i) => ({ z, i })).sort((a, b) => b.z.size - a.z.size).forEach(({ z, i }) => {
      const w = z.size * c.k, x = c.sx(z.x) - w / 2, y = c.sy(z.y) - w / 2; if (x > c.w || y > c.h || x + w < 0 || y + w < 0) return; const v = A?.zoneShare[i] ?? 0; g.fillStyle = v > 0.001 ? ramp('desserte', v / 0.3) : '#c9c9cb'; g.fillRect(x, y, w, w);
    }); this.b.g.globalAlpha = 0.72; this.b.g.drawImage(P, 0, 0, c.w, c.h); this.b.g.globalAlpha = 1;
  }
  /** Sections et trajets, par-dessus les voies. */
  over(s: Sim, c: Camera, m: Carte) {
    const g = this.b.g; g.lineCap = 'round';
    if (m === 'flux' || m === 'charge') {
      const M = this.scale?.[1] ?? 1, E = [...(m === 'flux' ? this.fx : this.ch).keys()].map((i) => s.net.edges.get(i)!).filter((e) => e && this.b.seen(e, c)), val = (e: TEdge) => (m === 'flux' ? this.fx.get(e.id)! / M : this.ch.get(e.id)!.r); E.sort((a, b) => val(a) - val(b));
      for (const halo of [true, false]) for (const e of E) { const v = val(e), w = m === 'flux' ? 3 + 11 * Math.sqrt(v) : v < 0.6 ? 4 : v < 0.9 ? 6.5 : 9; this.b.trace(this.b.lodOf(e, c.k), c); g.lineWidth = halo ? w + 3 : w; g.strokeStyle = halo ? 'rgba(255,255,255,.9)' : m === 'flux' ? ramp('flux', Math.sqrt(v)) : stateOf(v)[1]; g.stroke(); }
      const done: [number, number][] = []; for (const e of E.reverse()) { if (done.length > 9) break; if (m === 'charge' && val(e) < 0.6) break; const q = at(e.pts, e.cum, e.len / 2), x = c.sx(q.x), y = c.sy(q.y); if (x < 40 || y < 30 || x > c.w - 40 || y > c.h - 30 || done.some((d) => Math.hypot(d[0] - x, d[1] - y) < 90)) continue; done.push([x, y]); this.b.tag(m === 'flux' ? nf(this.fx.get(e.id)!) : `${nf(val(e) * 100)}${PC}`, x - 14, y + 4, '#17233b'); }
    }
    if (m === 'voiture') { const M = this.scale?.[1] ?? 1; [...this.tr].reverse().forEach((q) => { const [x, y] = this.bow(q, c); g.beginPath(); g.moveTo(c.sx(q.x0), c.sy(q.y0)); g.quadraticCurveTo(x, y, c.sx(q.x1), c.sy(q.y1)); g.lineWidth = 1.5 + 11 * (q.n / M); g.strokeStyle = ramp('voiture', Math.sqrt(q.n / M), 0.72); g.stroke(); }); const done: [number, number][] = []; this.tr.forEach((q) => { const [x, y] = this.mid(q, c); if (done.length > 7 || done.some((d) => Math.abs(d[0] - x) < 62 && Math.abs(d[1] - y) < 26)) return; done.push([x, y]); this.b.tag(nf(Math.round(q.n / 10) * 10), x - 14, y + 4, '#46194f'); }); }
  }
  private bow(q: Trafic, c: Camera): [number, number] { const x0 = c.sx(q.x0), y0 = c.sy(q.y0), x1 = c.sx(q.x1), y1 = c.sy(q.y1); return [(x0 + x1) / 2 + (y1 - y0) * 0.16, (y0 + y1) / 2 - (x1 - x0) * 0.16]; }
  private mid(q: Trafic, c: Camera): [number, number] { const [x, y] = this.bow(q, c); return [(c.sx(q.x0) + 2 * x + c.sx(q.x1)) / 4, (c.sy(q.y0) + 2 * y + c.sy(q.y1)) / 4]; }
  /** Valeur sous la souris. */
  probe(s: Sim, c: Camera, m: Carte, px: number, py: number): string[] | null {
    const x = c.wx(px), y = c.wy(py);
    if (m === 'voiture') { let b: Trafic | null = null, d = 22; for (const q of this.tr) { const [a, z] = this.mid(q, c), k = Math.hypot(a - px, z - py); if (k < d) { d = k; b = q; } } return b && [`${b.from} – ${b.to}`, tr`${nf(Math.round(b.n / 10) * 10)} trajets en voiture par jour`]; }
    if (m === 'desserte') { let b = -1; s.region.zones.forEach((z, i) => { if (Math.abs(z.x - x) < z.size / 2 && Math.abs(z.y - y) < z.size / 2 && (b < 0 || z.size < s.region.zones[b].size)) b = i; }); if (b < 0) return null; const z = s.demand.z[b], v = s.asg?.zoneShare[b] ?? 0, up = s.grow[b] - 1; return [v > 0.001 ? tr`${nf(v * 100)} % des trajets` : tr`Pas de gare à portée`, tr`${nf(z.pop)} habitants, ${nf(z.jobs)} emplois${up > 0.005 ? ` (+${nf(up * 100)}${PC})` : ''}`]; }
    const a = s.net.snap(x, y, 12 / c.k), e = a.snap?.t === 'edge' ? s.net.edges.get(a.snap.id) : undefined; if (!e) return null;
    if (m === 'flux') return [tr`${nf(this.fx.get(e.id) ?? 0)} voyageurs par jour`]; const q = this.ch.get(e.id); return q ? [tr`${nf(q.r * 100)} % de la capacité`, tr`${nf(q.n, 1)} trains par heure et par sens, ${nf(q.cap)} possibles`] : [tr`Aucun train prévu`];
  }
  /** Cercles des zones tarifaires. */
  zones(t: Tarif, c: Camera) { const g = this.b.g, x = c.sx(t.cx), y = c.sy(t.cy); [...t.r].reverse().forEach((r, i) => { g.beginPath(); g.arc(x, y, r * c.k, 0, 7); g.fillStyle = 'rgba(28,95,158,.09)'; g.fill(); g.lineWidth = 2; g.setLineDash([8, 6]); g.strokeStyle = 'rgba(28,95,158,.85)'; g.stroke(); g.setLineDash([]); this.b.tag(tr`Zone ${t.r.length - i}`, x - 22, y - r * c.k + 5, '#1c5f9e'); }); this.b.tag(tr`Zone ${t.r.length + 1}`, x - 22, y - (t.r[t.r.length - 1] ?? 0) * c.k - 20, '#1c5f9e'); }

  // ───────── Immeubles ─────────
  /** Immeubles construits autour des gares depuis le début : un pour 70 habitants ou emplois gagnés. */
  houses(s: Sim, c: Camera) {
    if (c.k < 0.3 || !s.opt.villes) return; const T = this.town; if (T.day !== s.day || T.rev !== s.net.rev) { if (T.rev !== s.net.rev) T.h.clear(); T.day = s.day; T.rev = s.net.rev; T.n = gains(s); }
    const L: { h: House; f: number }[] = []; for (const [id, n] of T.n) { const S = s.net.stations.get(id); if (!S) continue; const m = 800 * c.k, x = c.sx(S.x), y = c.sy(S.y); if (x < -m || y < -m || x > c.w + m || y > c.h + m) continue; let H = T.h.get(id); if (!H) T.h.set(id, (H = this.plots(s, S.x, S.y, S.len, id))); const k = n / 70; for (let i = 0; i < H.length && i < k; i++) L.push({ h: H[i], f: Math.min(1, k - i) }); }
    L.sort((a, b) => b.h.y - a.h.y); for (const q of L) if (c.k > 0.7) this.b.block(q.h.p, c, q.h.h * (0.15 + 0.85 * q.f), q.f < 1 ? '#b9a58a' : q.h.wall, q.f < 1 ? '#a08a6c' : q.h.roof, q.f >= 1); else { const g = this.b.g; g.beginPath(); for (let i = 0; i < 8; i += 2) g.lineTo(c.sx(q.h.p[i]), c.sy(q.h.p[i + 1])); g.closePath(); g.fillStyle = q.h.roof; g.fill(); }
  }
  /** Parcelles possibles, de la plus proche de la gare à la plus lointaine, hors de l'eau et des voies. */
  private plots(s: Sim, x: number, y: number, len: number, id: number): House[] {
    const o: House[] = [], a0 = (id * 1.7) % 1.2, dens = s.terrain.dens(x, y), rnd = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7 + id * 7.3) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 260 && o.length < 70; i++) {
      const r = 60 + len * 0.12 + 30 * Math.sqrt(i * 1.7), t = i * 2.39996 + id, X = x + Math.cos(t) * r, Y = y + Math.sin(t) * r, l = 15 + 20 * rnd(i, 1), w = 11 + 5 * rnd(i, 2); if (s.terrain.isWater(X, Y) || !s.net.clear(X, Y, 20 + l / 2) || o.some((q) => hyp(q.p[0] - X, q.p[1] - Y) < 34)) continue;
      const a = a0 + (rnd(i, 3) > 0.5 ? Math.PI / 2 : 0), ux = Math.cos(a), uy = Math.sin(a), p: Flat = [[-l, -w], [l, -w], [l, w], [-l, w]].flatMap(([u, v]) => [X + (ux * u - uy * v) / 2, Y + (uy * u + ux * v) / 2]), k = Math.floor(rnd(i, 4) * 5);
      o.push({ p, y: Y, h: 9 + (dens > 4000 ? 13 : 6) * rnd(i, 5) + Math.max(0, 9 - r / 40), wall: ['#e3d3ba', '#d8c3a5', '#cfd3d2', '#e6ddd0', '#c9a994'][k], roof: ['#9c5a45', '#7d8891', '#8a6a55', '#a3604a', '#6f7c86'][k] });
    } return o;
  }

  // ───────── Sites industriels ─────────
  private works = new Map<number, { rev: number; L: Bit[] }>();
  /** Cylindre dressé : cuve, silo, colonne ou cheminée. */
  private vat(c: Camera, x: number, y: number, r: number, h: number, col: string, top: string) { const g = this.b.g, X = c.sx(x), Y = c.sy(y), R = r * c.k, H = h * c.k * 0.72, b = g.createLinearGradient(X - R, 0, X + R, 0); b.addColorStop(0, col); b.addColorStop(0.35, top); b.addColorStop(1, col); g.fillStyle = 'rgba(20,28,40,.16)'; g.beginPath(); g.ellipse(X + H * 0.35, Y + H * 0.12, R * 1.15, R * 0.9, 0, 0, 7); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(X, Y, R, 0, Math.PI); g.lineTo(X - R, Y - H); g.lineTo(X + R, Y - H); g.closePath(); g.fill(); g.beginPath(); g.arc(X, Y - H, R, 0, 7); g.fillStyle = top; g.fill(); g.lineWidth = Math.max(0.6, 0.25 * c.k); g.strokeStyle = 'rgba(40,50,60,.45)'; g.stroke(); }
  private heap(c: Camera, x: number, y: number, r: number, col: string) { const g = this.b.g, X = c.sx(x), Y = c.sy(y), R = r * c.k, H = r * 0.75 * c.k * 0.72; g.beginPath(); g.ellipse(X, Y, R, R * 0.8, 0, 0, 7); g.fillStyle = col; g.fill(); g.beginPath(); g.moveTo(X - R, Y); g.quadraticCurveTo(X - R * 0.3, Y - H * 0.6, X, Y - H - R * 0.2); g.lineTo(X + R * 0.15, Y + R * 0.8); g.quadraticCurveTo(X - R, Y + R * 0.75, X - R, Y); g.fillStyle = 'rgba(255,250,235,.3)'; g.fill(); }
  private bit(c: Camera, b: Bit) { if (b.t === 'box') this.b.block(b.p!, c, b.h, b.a, b.b, b.w === 1); else if (b.t === 'vat') this.vat(c, b.x, b.y, b.r!, b.h, b.a, b.b); else this.heap(c, b.x, b.y, b.r!, b.a); }
  /** Bâtiments de chaque site : entrepôts, cuves, silos, tas de granulats, piles de conteneurs. */
  plants(s: Sim, c: Camera) {
    if (c.k < 0.25) return; for (const q of s.sites) { const m = 700 * c.k, x = c.sx(q.x), y = c.sy(q.y); if (x < -m || y < -m || x > c.w + m || y > c.h + m) continue; let W = this.works.get(q.id); if (!W || W.rev !== s.net.rev) this.works.set(q.id, (W = { rev: s.net.rev, L: this.layout(s, q.id) })); for (const b of W.L) this.bit(c, b); }
  }
  private layout(s: Sim, id: number): Bit[] {
    const q = s.sites[id], o: Bit[] = [], R = Math.min(430, Math.sqrt(q.ha * 1e4) * 0.42), a = (id * 0.9) % 1.5, rnd = (i: number, k: number) => { const v = Math.sin(i * 91.7 + k * 47.3 + id * 13.1) * 43758.5; return v - Math.floor(v); }, spots: [number, number, number][] = [];
    const ok = (x: number, y: number, r: number) => !s.terrain.isWater(x, y) && s.net.clear(x, y, r + 6) && spots.every((p) => hyp(p[0] - x, p[1] - y) > p[2] + r), n = Math.min(26, 7 + Math.sqrt(q.ha));
    const HALL = ['#d5d8d8', '#c7ccd0', '#dcd6c8', '#b9c3c9'], TOP = ['#eef0f0', '#a9b2b8', '#e4dfd2', '#8e9aa3'];
    for (let i = 0; i < 400 && spots.length < n; i++) {
      const r = R * Math.sqrt((i % 60) / 60), t = i * 2.39996, x = q.x + Math.cos(t) * r, y = q.y + Math.sin(t) * r, k = q.kind, z = rnd(i, 1);
      const vats = k === 'raffinerie' || k === 'chimie' ? 0.65 : k === 'agro' ? 0.45 : k === 'materiaux' ? 0.25 : 0, heaps = k === 'materiaux' ? 0.5 : k === 'siderurgie' ? 0.25 : k === 'port' ? 0.15 : 0, stack = k === 'port' ? 0.55 : k === 'logistique' ? 0.25 : 0;
      if (z < vats) { const slim = k !== 'agro' && rnd(i, 2) < 0.2, rr = slim ? 4 : k === 'agro' ? 9 : 14 + 12 * rnd(i, 3); if (!ok(x, y, rr + 6)) continue; spots.push([x, y, rr + 6]); o.push({ t: 'vat', x, y, r: rr, h: slim ? 38 : k === 'agro' ? 30 : 13, a: '#aeb6ba', b: k === 'agro' ? '#dcd9cd' : '#eef0ef' }); }
      else if (z < vats + heaps) { const rr = 14 + 14 * rnd(i, 3); if (!ok(x, y, rr + 4)) continue; spots.push([x, y, rr + 4]); o.push({ t: 'heap', x, y, r: rr, h: 0, a: k === 'siderurgie' ? '#6b5a4e' : ['#b9a77f', '#a8a29a', '#c9b58a'][i % 3], b: '' }); }
      else if (z < vats + heaps + stack) { if (!ok(x, y, 34)) continue; spots.push([x, y, 34]); for (let j = 0; j < 4; j++) for (let u = 0; u < 4; u++) { const col = ['#c4572a', '#2b5f94', '#8c2f2b', '#2f7a5c', '#d99a2b', '#e3e1d8'][Math.floor(rnd(i * 9 + j * 4 + u, 4) * 6)]; o.push({ t: 'box', x, y, p: this.box(x, y, a, -20 + u * 13, -9 + j * 6, 12.2, 2.5), h: 2.6 * (1 + Math.floor(rnd(i + j * 3 + u * 7, 5) * 4)), a: col, b: col }); } }
      else { const big = k === 'auto' || k === 'logistique' || k === 'siderurgie', l = (big ? 110 : 60) + 50 * rnd(i, 3), w = (big ? 52 : 28) + 20 * rnd(i, 4), rr = hyp(l, w) / 2; if (!ok(x, y, rr)) continue; spots.push([x, y, rr]); const j = Math.floor(rnd(i, 6) * 4); o.push({ t: 'box', x, y, p: this.box(x, y, a + (rnd(i, 5) > 0.6 ? Math.PI / 2 : 0), 0, 0, l, w), h: big ? 13 : 9, a: k === 'siderurgie' ? '#7f7a74' : HALL[j], b: k === 'siderurgie' ? '#6a655f' : TOP[j], w: k === 'logistique' ? 0 : 1 }); if (k === 'siderurgie' || k === 'chimie') { const X = x + Math.cos(a) * (l / 2 + 12), Y = y + Math.sin(a) * (l / 2 + 12); o.push({ t: 'vat', x: X, y: Y, r: 3, h: 46, a: '#a9a29a', b: '#d6d0c6' }); } }
    } return o.sort((p, r) => r.y - p.y);
  }
  /** Cour d'un terminal : marchandises en attente d'un côté, portique au-dessus des voies. */
  yard(s: Sim, id: number, c: Camera, t: number) {
    const q = s.net.stations.get(id)!, Y = s.net.layout(q), k = Math.max(...Y.tracks), n = Math.min(...Y.tracks), F = s.cargo.filter((f) => f.a === q.site), sum = (g: string) => F.reduce((a, f) => a + (f.g === g ? f.stock : 0), 0), P = (u: number, v: number): [number, number] => [q.x + Math.cos(Y.a) * u + Math.sin(Y.a) * v, q.y + Math.sin(Y.a) * u - Math.cos(Y.a) * v], L = q.len / 2 - 15, B: Bit[] = [];
    let u = -L; const room = (w: number) => { const x = u + w / 2; u += w; return x < L ? x : null; };
    for (let i = 0; i < Math.min(14, sum('cont') / 90); i++) { const x = room(14); if (x === null) break; for (let j = 0; j < 2; j++) { const [X, Z] = P(x, n - 14 - j * 3.4), col = ['#c4572a', '#2b5f94', '#8c2f2b', '#2f7a5c', '#d99a2b', '#e3e1d8'][(i * 5 + j * 2) % 6]; B.push({ t: 'box', x: X, y: Z, p: this.box(X, Z, Y.a, 0, 0, 12.2, 2.5), h: 2.6 * (1 + ((i * 3 + j) % 3)), a: col, b: col }); } }
    for (let i = 0; i < Math.min(5, sum('vrac') / 400); i++) { const x = room(26); if (x === null) break; const [X, Z] = P(x, n - 22); B.push({ t: 'heap', x: X, y: Z, r: 11, h: 0, a: i % 2 ? '#c9b58a' : '#b0a99e', b: '' }); }
    for (let i = 0; i < Math.min(5, sum('citerne') / 400); i++) { const x = room(24); if (x === null) break; const [X, Z] = P(x, n - 22); B.push({ t: 'vat', x: X, y: Z, r: 9, h: 11, a: '#aeb6ba', b: '#eef0ef' }); }
    for (let i = 0; i < Math.min(24, sum('auto') / 8); i++) { const x = room(i % 3 ? 0 : 6.5) ?? L, [X, Z] = P(x, n - 14 - (i % 3) * 3); B.push({ t: 'box', x: X, y: Z, p: this.box(X, Z, Y.a, 0, 0, 4.3, 1.8), h: 1.4, a: ['#b9c0c4', '#1f2428', '#8f2229', '#29548a'][i % 4], b: ['#e9ebec', '#3a4146', '#b4343d', '#3f6fa8'][i % 4] }); }
    for (let i = 0; i < Math.min(12, sum('acier') / 120); i++) { const x = room(5); if (x === null) break; const [X, Z] = P(x, n - 15); B.push({ t: 'vat', x: X, y: Z, r: 1.6, h: 1.8, a: '#6d757b', b: '#a5adb3' }); }
    for (const b of B.sort((a, b) => b.y - a.y)) this.bit(c, b); void k;
  }
  /** Portique roulant, dessiné après les trains : il passe au-dessus d'eux. */
  gantry(s: Sim, id: number, c: Camera, t: number) {
    const q = s.net.stations.get(id)!, Y = s.net.layout(q), k = Math.max(...Y.tracks) + 5, n = Math.min(...Y.tracks) - 20, H = 11, busy = s.trains.some((x) => (x.st === 'dwell' || x.st === 'term') && x.vq.some((v) => v.st === id)), at = busy ? Math.sin(t * 0.12) * (q.len / 2 - 40) : 0, P = (u: number, v: number, z: number): [number, number, number] => [q.x + Math.cos(Y.a) * u + Math.sin(Y.a) * v, q.y + Math.sin(Y.a) * u - Math.cos(Y.a) * v, z], C = '#e0a21a';
    for (const u of [at - 4, at + 4]) { for (const v of [n, k]) this.arm(c, [P(u, v, 0), P(u, v, H)], 0.7, '#b97f0e'); this.arm(c, [P(u, n - 3, H), P(u, k + 2, H)], 1.1, C); } for (const v of [n, k]) { this.arm(c, [P(at - 5, v, 0.6), P(at + 5, v, 0.6)], 1, '#51595e'); this.arm(c, [P(at - 4, v, H), P(at + 4, v, H)], 0.7, C); }
    const v = busy ? (n + k) / 2 + Math.sin(t * 0.4) * ((k - n) / 2 - 3) : n + 5, z = busy ? 5 + 3 * Math.cos(t * 0.8) : 8; this.arm(c, [P(at - 4, v, H + 0.6), P(at + 4, v, H + 0.6)], 2.4, '#5d666c'); this.arm(c, [P(at, v, H), P(at, v, z)], 0.15, '#33373b'); this.arm(c, [P(at - 5.6, v, z), P(at + 5.6, v, z)], 0.8, '#c4572a');
  }

  // ───────── Chantiers ─────────
  private box(x: number, y: number, a: number, u: number, v: number, l: number, w: number): Flat { const cx = Math.cos(a), sy = Math.sin(a), X = x + cx * u - sy * v, Y = y + sy * u + cx * v; return [[-l, -w], [l, -w], [l, w], [-l, w]].flatMap(([p, q]) => [X + (cx * p - sy * q) / 2, Y + (sy * p + cx * q) / 2]); }
  private arm(c: Camera, P: [number, number, number][], w: number, col: string) { const g = this.b.g; g.beginPath(); for (const [x, y, z] of P) g.lineTo(c.sx(x), c.sy(y) - z * c.k * 0.72); g.lineWidth = Math.max(1.2, w * c.k); g.strokeStyle = col; g.stroke(); }
  private digger(c: Camera, x: number, y: number, a: number, t: number) {
    const s = a + 0.9 * Math.sin(t * 0.5), z = Math.max(0, Math.sin(t)); this.b.block(this.box(x, y, a, 0, 0, 4.4, 3), c, 1, '#33373b', '#3f4448', false); this.b.block(this.box(x, y, s, -0.4, 0, 3.8, 2.7), c, 2.6, '#d99a12', '#f0b92e', false); this.b.block(this.box(x, y, s, 0.7, 0.7, 1.7, 1.3), c, 3.6, '#4a5a68', '#e6a817', false);
    const f = (d: number, h: number): [number, number, number] => [x + Math.cos(s) * d, y + Math.sin(s) * d, h]; this.arm(c, [f(1.2, 2.4), f(4, 5 + z), f(6.6, 0.6 + 2.6 * z)], 0.55, '#e6a817'); this.arm(c, [f(6.4, 0.9 + 2.6 * z), f(7, 0.2 + 2.6 * z)], 1.1, '#33373b');
  }
  private lorry(c: Camera, x: number, y: number, a: number, full: boolean) { this.b.block(this.box(x, y, a, 0, 0, 7.6, 2.5), c, 1, '#33373b', '#3f4448', false); this.b.block(this.box(x, y, a, -1.2, 0, 5, 2.5), c, 2.4, '#8b8f94', full ? '#8a6a45' : '#6d7278', false); this.b.block(this.box(x, y, a, 2.7, 0, 2, 2.4), c, 2.9, '#c9481e', '#e0622b', false); }
  crane(c: Camera, x: number, y: number, t: number) {
    const H = 27, a = t * 0.12, f = (d: number, h = H): [number, number, number] => [x + Math.cos(a) * d, y + Math.sin(a) * d, h]; this.b.block(this.box(x, y, 0.4, 0, 0, 4, 4), c, 1, '#8b8f94', '#a5a9ad', false);
    this.arm(c, [[x, y, 0], [x, y, H + 4]], 1.1, '#e6a817'); this.arm(c, [f(-8), f(24)], 0.8, '#e6a817'); this.arm(c, [f(-8), [x, y, H + 4], f(20)], 0.2, '#8a6a10'); this.arm(c, [f(-8, H - 0.5), f(-6, H - 0.5)], 2.2, '#6d7278'); const u = 12 + 7 * Math.sin(t * 0.23), h = 8 + 7 * Math.cos(t * 0.31); this.arm(c, [f(u), f(u, h)], 0.12, '#33373b'); this.arm(c, [f(u - 1.4, h), f(u + 1.4, h)], 0.9, '#b98d55');
  }
  /** Voie en construction : terrassement, puis rails posés à mesure que le chantier avance. */
  work(e: TEdge, c: Camera, now: number, t: number) {
    const g = this.b.g, w = e.wip!, f = progress(w, now), p = this.b.lodOf(e, c.k), near = c.k > 0.9, tun = e.struct.some((q) => q[2] === 'tunnel' && q[1] - q[0] > e.len * 0.9);
    if (!near) { const W = Math.max(3, 2 + e.tracks); this.b.trace(p, c); if (w.k === 'neuf') { g.lineWidth = W + 2.5; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); g.lineWidth = W; g.strokeStyle = '#b98d55'; g.stroke(); } g.lineCap = 'butt'; g.setLineDash([7, 7]); g.lineWidth = w.k === 'neuf' ? W : 2.4; g.strokeStyle = '#e0701a'; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; return; }
    const half = (e.tracks * LANE) / 2 + 1.2, s1 = e.len * f; if (w.k === 'neuf') { this.b.trace(p, c); g.lineWidth = (2 * half + 5) * c.k; g.lineCap = 'butt'; g.strokeStyle = tun ? 'rgba(120,100,80,.3)' : '#a98c66'; g.stroke(); g.lineWidth = (2 * half) * c.k; g.strokeStyle = tun ? 'rgba(120,100,80,.25)' : '#bfa47e'; g.stroke(); g.lineCap = 'round'; if (s1 > 2) this.b.rails(slice(e.pts, e.cum, 0, s1), c, Array.from({ length: e.tracks }, (_, i) => (i - (e.tracks - 1) / 2) * LANE), e.kind, tun); }
    g.lineCap = 'butt'; for (const v of w.k === 'neuf' ? [-half - 3, half + 3] : [half + 2.4]) for (const [col, d] of [['#fff', []], ['#e0701a', [2.2 * c.k, 2.2 * c.k]]] as [string, number[]][]) { this.b.trace(p, c, v * c.k); g.lineWidth = Math.max(1.6, 0.55 * c.k); g.setLineDash(d); g.strokeStyle = col; g.stroke(); } g.setLineDash([]); g.lineCap = 'round';
    const side = w.k === 'neuf' ? 0 : half + 6, put = (s: number, v: number): [number, number, number] => { const q = at(e.pts, e.cum, Math.max(0, Math.min(e.len, s))); return [q.x + Math.sin(q.a) * v, q.y - Math.cos(q.a) * v, q.a]; }, n = Math.max(1, Math.min(6, Math.round(e.len / 500)));
    for (let i = 0; i < n; i++) { const s = Math.min(e.len - 5, s1 + 8 + ((e.len - s1) * i) / n), q = put(s, side); if (w.k !== 'neuf') { const z = put(((i + 0.5) / n) * e.len, side); this.digger(c, z[0], z[1], z[2], t + i * 2); continue; } const L = Math.min(160, (e.len - s1) / n), u = (t * 0.02 + i * 0.37) % 1, back = u > 0.5, z = put(s + 14 + L * (back ? 2 - 2 * u : 2 * u) * 0.8, 1.5); this.lorry(c, z[0], z[1], back ? z[2] + Math.PI : z[2], back); this.digger(c, q[0], q[1], q[2], t + i * 2); }
  }
  /** Pastille d'avancement d'un chantier. */
  badge(x: number, y: number, w: Work, now: number) {
    const g = this.b.g, f = progress(w, now); g.beginPath(); g.arc(x, y, 13, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#f1cfae'; g.beginPath(); g.arc(x, y, 10.5, 0, 7); g.stroke(); g.strokeStyle = '#d9621a'; g.lineCap = 'butt'; g.beginPath(); g.arc(x, y, 10.5, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI); g.stroke(); g.lineCap = 'round';
    g.strokeStyle = '#17233b'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y + 4); g.lineTo(x + 2.5, y - 2.5); g.moveTo(x, y - 5); g.lineTo(x + 5, y); g.stroke();
  }
}
