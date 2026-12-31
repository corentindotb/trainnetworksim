// Couches de la carte : analyses, chantiers et leurs engins, immeubles nés autour des gares, zones tarifaires.
import { charge, flux, gains, voitures, type Carte, type Charge, type Trafic } from '../core/analyse';
import { progress, type Work } from '../core/chantier';
import { at, hyp, slice, type Flat } from '../core/geo';
import { LANE, type TEdge } from '../core/network';
import type { Sim } from '../core/sim';
import type { Tarif } from '../core/tarif';
import type { Camera } from './camera';
import { ramp, stateOf } from './teintes';

const nf = (n: number, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
/** Ce que les couches empruntent au peintre : tracé, volumes et étiquettes. */
export interface Brush { g: CanvasRenderingContext2D; trace(p: Flat, c: Camera, off?: number): void; block(p: Flat, c: Camera, h: number, wall: string, roof: string, windows: boolean): void; tag(s: string, x: number, y: number, col: string): void; rails(p: Flat, c: Camera, axes: number[], kind: string, tun?: boolean): void; lodOf(e: TEdge, k: number): Flat; seen(e: TEdge, c: Camera): boolean }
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
      const done: [number, number][] = []; for (const e of E.reverse()) { if (done.length > 9) break; if (m === 'charge' && val(e) < 0.6) break; const q = at(e.pts, e.cum, e.len / 2), x = c.sx(q.x), y = c.sy(q.y); if (x < 40 || y < 30 || x > c.w - 40 || y > c.h - 30 || done.some((d) => Math.hypot(d[0] - x, d[1] - y) < 90)) continue; done.push([x, y]); this.b.tag(m === 'flux' ? nf(this.fx.get(e.id)!) : `${nf(val(e) * 100)} %`, x - 14, y + 4, '#17233b'); }
    }
    if (m === 'voiture') { const M = this.scale?.[1] ?? 1; [...this.tr].reverse().forEach((q) => { const [x, y] = this.bow(q, c); g.beginPath(); g.moveTo(c.sx(q.x0), c.sy(q.y0)); g.quadraticCurveTo(x, y, c.sx(q.x1), c.sy(q.y1)); g.lineWidth = 1.5 + 11 * (q.n / M); g.strokeStyle = ramp('voiture', Math.sqrt(q.n / M), 0.72); g.stroke(); }); const done: [number, number][] = []; this.tr.forEach((q) => { const [x, y] = this.mid(q, c); if (done.length > 7 || done.some((d) => Math.abs(d[0] - x) < 62 && Math.abs(d[1] - y) < 26)) return; done.push([x, y]); this.b.tag(nf(Math.round(q.n / 10) * 10), x - 14, y + 4, '#46194f'); }); }
  }
  private bow(q: Trafic, c: Camera): [number, number] { const x0 = c.sx(q.x0), y0 = c.sy(q.y0), x1 = c.sx(q.x1), y1 = c.sy(q.y1); return [(x0 + x1) / 2 + (y1 - y0) * 0.16, (y0 + y1) / 2 - (x1 - x0) * 0.16]; }
  private mid(q: Trafic, c: Camera): [number, number] { const [x, y] = this.bow(q, c); return [(c.sx(q.x0) + 2 * x + c.sx(q.x1)) / 4, (c.sy(q.y0) + 2 * y + c.sy(q.y1)) / 4]; }
  /** Valeur sous la souris. */
  probe(s: Sim, c: Camera, m: Carte, px: number, py: number): string[] | null {
    const x = c.wx(px), y = c.wy(py);
    if (m === 'voiture') { let b: Trafic | null = null, d = 22; for (const q of this.tr) { const [a, z] = this.mid(q, c), k = Math.hypot(a - px, z - py); if (k < d) { d = k; b = q; } } return b && [`${b.from} – ${b.to}`, `${nf(Math.round(b.n / 10) * 10)} trajets en voiture par jour`]; }
    if (m === 'desserte') { let b = -1; s.region.zones.forEach((z, i) => { if (Math.abs(z.x - x) < z.size / 2 && Math.abs(z.y - y) < z.size / 2 && (b < 0 || z.size < s.region.zones[b].size)) b = i; }); if (b < 0) return null; const z = s.demand.z[b], v = s.asg?.zoneShare[b] ?? 0, up = s.grow[b] - 1; return [v > 0.001 ? `${nf(v * 100)} % des trajets` : 'Pas de gare à portée', `${nf(z.pop)} habitants, ${nf(z.jobs)} emplois${up > 0.005 ? ` (+${nf(up * 100)} %)` : ''}`]; }
    const a = s.net.snap(x, y, 12 / c.k), e = a.snap?.t === 'edge' ? s.net.edges.get(a.snap.id) : undefined; if (!e) return null;
    if (m === 'flux') return [`${nf(this.fx.get(e.id) ?? 0)} voyageurs par jour`]; const q = this.ch.get(e.id); return q ? [`${nf(q.r * 100)} % de la capacité`, `${nf(q.n, 1)} trains par heure et par sens, ${nf(q.cap)} possibles`] : ['Aucun train prévu'];
  }
  /** Cercles des zones tarifaires. */
  zones(t: Tarif, c: Camera) { const g = this.b.g, x = c.sx(t.cx), y = c.sy(t.cy); [...t.r].reverse().forEach((r, i) => { g.beginPath(); g.arc(x, y, r * c.k, 0, 7); g.fillStyle = 'rgba(28,95,158,.09)'; g.fill(); g.lineWidth = 2; g.setLineDash([8, 6]); g.strokeStyle = 'rgba(28,95,158,.85)'; g.stroke(); g.setLineDash([]); this.b.tag(`Zone ${t.r.length - i}`, x - 22, y - r * c.k + 5, '#1c5f9e'); }); this.b.tag(`Zone ${t.r.length + 1}`, x - 22, y - (t.r[t.r.length - 1] ?? 0) * c.k - 20, '#1c5f9e'); }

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
