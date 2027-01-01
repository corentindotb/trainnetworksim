// Ce qui vit vu de près : voyageurs sur les quais et dans les trains, aménagements des gares, signaux devant le train conduit.
import { amenage, PARK, type Amenage } from '../core/gares';
import type { Layout, Station } from '../core/network';
import type { Sim, Train } from '../core/sim';
import type { Flat } from '../core/geo';
import type { Camera } from './camera';
import type { Car } from './train3d';

interface Outils {
  g: CanvasRenderingContext2D; along(sim: Sim, s: Station, Y: Layout, u: number, v: number): [number, number, number];
  block(p: Flat, c: Camera, height: number, wall: string, roof: string, windows: boolean): void; poly(p: Flat, c: Camera, dy?: number): void;
}
const HABITS = ['#31465e', '#8a3b34', '#3d6b55', '#7c6a3e', '#5b4a78', '#22303f', '#a8643a', '#5f7f96', '#8d8f99', '#b04f68'], PEAU = ['#e9c6a4', '#d9ab84', '#b07d56', '#7d5436', '#f0d3b6'];
/** Suite bien répartie entre 0 et 1, toujours la même pour un même rang. */
const h1 = (i: number) => (i * 0.61803398875) % 1, h2 = (i: number) => (i * 0.75487766625 + 0.37) % 1, h3 = (i: number) => (i * 0.5698402909 + 0.71) % 1;
/** Voyageurs dessinés par quai, au plus. */
const MAX = 150;

import { etats, formes } from './couleurs';
export class Vie {
  constructor(readonly o: Outils) {}
  /** Un voyageur debout, vu de trois quarts. */
  private qui(x: number, y: number, k: number, i: number) {
    const g = this.o.g, r = Math.max(0.95, 0.3 * k); g.fillStyle = 'rgba(20,28,40,.22)'; g.fillRect(x - r * 0.6, y - r * 0.5, r * 2, r * 0.8);
    g.fillStyle = HABITS[i % HABITS.length]; g.fillRect(x - r * 0.85, y - r * 3.7, r * 1.7, r * 3.4); g.fillStyle = PEAU[(i * 3) % PEAU.length]; if (r < 1.3) { g.fillRect(x - r * 0.7, y - r * 5, r * 1.4, r * 1.4); return; }
    g.beginPath(); g.arc(x, y - r * 4.5, r * 0.95, 0, 7); g.fill(); g.fillStyle = ['#3a2c22', '#1f1a18', '#8a6a3f', '#5b5350'][i % 4]; g.beginPath(); g.arc(x, y - r * 4.9, r * 0.95, 3.3, 6.1); g.fill();
  }
  /** Voyageurs d'une gare : ceux qui attendent, ceux qui montent et ceux qui viennent de descendre. */
  foule(sim: Sim, s: Station, Y: Layout, c: Camera, t: number, anim: boolean) {
    const n = sim.stats.get(s.id)?.n ?? 0, k = c.k, lift = 1.1 * k, L = Y.u1 - Y.u0, N = Y.plats.length; if (k < 1.2 || !N) return; const g = this.o.g, a0 = g.globalAlpha; if (Y.under) g.globalAlpha = 0.75;
    const P: [number, number, number][] = [], put = (u: number, v: number, i: number) => { const q = this.o.along(sim, s, Y, u, v); P.push([c.sx(q[0]), c.sy(q[1]) - lift, i]); };
    // les trains à quai : portes, montées et descentes
    const here: { a: number; b: number; side: 0 | 1; p: number; tr: Train; e: number }[] = []; for (const tr of sim.trains) {
      if ((tr.st !== 'dwell' && tr.st !== 'term') || tr.ta === undefined || sim.time - tr.ta > 90) continue; const q = tr.vq.find((z) => z.st === s.id); if (!q || (tr.st === 'dwell' && sim.path(tr)?.stops[tr.stop - 1]?.st !== s.id)) continue; const w = Y.tracks[q.k], len = Math.min(sim.typeOf(tr).len, L);
      Y.plats.forEach(([a, b], p) => { const side = Math.abs(a - 1.7 - w) < 0.5 ? 0 : Math.abs(b + 1.7 - w) < 0.5 ? 1 : -1; if (side >= 0) here.push({ a: Y.dead ? Y.u0 + 4 : (Y.u0 + Y.u1 - len) / 2, b: Y.dead ? Y.u0 + 4 + len : (Y.u0 + Y.u1 + len) / 2, side: side as 0 | 1, p, tr, e: sim.time - tr.ta! }); });
    }
    Y.plats.forEach(([a, b], p) => {
      const W = b - a, m = Math.min(MAX, Math.round(n / N)), full = n / N / (W * L * 0.75), wide = Math.min(0.46, 0.2 + full * 0.3); // plus il y a de monde, plus on s'étale
      for (let j = 0; j < m; j++) { const i = j + p * 977, u = Y.u0 + L * (0.5 + (h1(i) - 0.5) * 2 * wide), e = h2(i), v = a + W * (0.1 + 0.8 * (e < 0.5 ? 2 * e * e : 1 - 2 * (1 - e) * (1 - e))), q = anim ? Math.sin(t * 0.4 + i) * 0.35 : 0; put(u + q, v, i); }
      for (const z of here) {
        if (z.p !== p) continue; const edge = z.side ? b : a, off = Math.min(70, z.tr.mv ?? 0), on = Math.min(70, z.tr.on ?? 0), out = Y.u0 + L * 0.5;
        for (let j = 0; j < off; j++) { const t0 = 1 + (j / 70) * 16 + h3(j) * 3, w = z.e - t0; if (w < 0) continue; const u0 = z.a + (z.b - z.a) * h1(j * 3 + z.tr.id), du = out - u0, d = Math.abs(du), x = w * 1.45; if (x > d) continue; const v = edge + (a + W * (0.25 + 0.5 * h2(j)) - edge) * Math.min(1, x / 5); put(u0 + Math.sign(du) * x, v, j + z.tr.id * 13); }
        for (let j = 0; j < on; j++) { const t0 = 4 + (j / 70) * 18 + h3(j + 5) * 4, w = z.e - t0; if (w > 5) continue; const f = Math.max(0, w / 5), i = j + z.tr.id * 31, u0 = z.a + (z.b - z.a) * h1(j * 5 + z.tr.id), du = (h2(i) - 0.5) * 7, v0 = a + W * (0.2 + 0.6 * h3(i)); put(u0 + du * (1 - f), v0 + (edge - v0) * f, i); }
      }
    });
    P.sort((x, y) => x[1] - y[1]); for (const [x, y, i] of P) if (x > -9 && y > -9 && x < c.w + 9 && y < c.h + 20) this.qui(x, y, k, i); g.globalAlpha = a0;
  }

  /** Intérieur des voitures, toit ôté : chaque point est un voyageur. */
  dedans(sim: Sim, t: Train, cars: Car[], c: Camera) {
    const g = this.o.g, T = sim.typeOf(t); if (T.fret || c.k < 2.2) return; const f = Math.min(1.25, t.pax / T.cap); let id = 0;
    for (const q of cars) {
      const S = q.T.look.cars[q.i]; if (!S || S.k === 'loco' || S.k === 'pow' || S.k === 'wag' || q.tun) { id += 200; continue; } const ca = Math.cos(q.a), sa = Math.sin(q.a), lift = q.T.look.h * (q.w / q.T.w) * 0.72 * 0.55, L = q.len / 2 - (S.k === 'cab' ? q.w * 0.9 : q.w * 0.25), W = q.w / 2 - Math.max(1, q.w * 0.07), P = (u: number, v: number): [number, number] => [q.x + u * ca - v * sa, q.y + u * sa + v * ca - lift];
      const u0 = S.k === 'cab' && q.i === 0 ? -q.len / 2 + q.w * 0.25 : -L, u1 = S.k === 'cab' && q.i !== 0 ? q.len / 2 - q.w * 0.25 : L; g.beginPath(); for (const [u, v] of [[u0, -W], [u1, -W], [u1, W], [u0, W]]) g.lineTo(...P(u, v)); g.closePath(); g.fillStyle = '#e9e6dc'; g.fill(); g.lineWidth = Math.max(1, 0.12 * c.k); g.strokeStyle = '#39455c'; g.stroke();
      const pas = (q.w / q.T.w) * 1.15, rows = Math.max(1, Math.floor((u1 - u0) / pas)), r = Math.max(1, q.w * 0.085), cols = [-0.74, -0.36, 0.36, 0.74];
      for (let i = 0; i < rows; i++) { const u = u0 + ((i + 0.5) * (u1 - u0)) / rows, door = S.d.some((d) => Math.abs(u / q.len + 0.5 - d) < 0.035); for (const z of door ? [-0.5, 0, 0.5] : cols) { const j = id++, [x, y] = P(u, z * W); if (!door) { g.fillStyle = '#8fa6c4'; g.fillRect(x - r, y - r, 2 * r, 2 * r); } if (h1(j * 7 + 3) < (door ? f - 0.55 : f)) { g.beginPath(); g.arc(x, y - r * 0.3, r * 0.95, 0, 7); g.fillStyle = HABITS[(j * 7) % HABITS.length]; g.fill(); g.beginPath(); g.arc(x, y - r * 0.7, r * 0.5, 0, 7); g.fillStyle = PEAU[(j * 3) % PEAU.length]; g.fill(); } } }
      id += 7;
    }
  }

  /** Bâtiment, boutiques, parking et escalators d'une gare. `front` : bord de quai côté ville (m à droite de l'axe). */
  abords(sim: Sim, s: Station, Y: Layout, c: Camera) {
    const a: Amenage = amenage(s), P = (u: number, v: number) => this.o.along(sim, s, Y, u, v), quad = (u0: number, u1: number, v0: number, v1: number): Flat => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => P(u, v).slice(0, 2)), mid = (Y.u0 + Y.u1) / 2, r = Math.max(...Y.plats.map((q) => q[1]), ...Y.tracks) + 3, rail = s.mode === 'rail', g = this.o.g;
    if (Y.under || !Y.plats.length) return; const L = Math.min((Y.u1 - Y.u0) * 0.46, rail ? [7 + s.platforms * 1.5, 15 + s.platforms * 4, 34 + s.platforms * 5, 55 + s.platforms * 6][a.bat] : [0, 8, 20][a.bat] ?? 20), D = rail ? [7, 11, 16, 22][a.bat] : 6;
    if (a.bat >= 3) for (const [x, y] of Y.plats.length ? [[Math.min(...Y.plats.map((q) => q[0]), ...Y.tracks) - 2, r]] : []) { const p = quad(mid - L * 0.85, mid + L * 0.85, x, y), h = 13 * c.k * 0.72; this.o.poly(p, c, h); g.fillStyle = 'rgba(150,186,206,.3)'; g.fill(); g.lineWidth = Math.max(1, 0.35 * c.k); g.strokeStyle = 'rgba(52,74,92,.75)'; g.stroke(); for (let i = 1; i < 9; i++) { const u = mid - L * 0.85 + (L * 1.7 * i) / 9, A = P(u, x), B = P(u, y); g.beginPath(); g.moveTo(c.sx(A[0]), c.sy(A[1]) - h); g.lineTo(c.sx(B[0]), c.sy(B[1]) - h); g.stroke(); } } // verrière
    if (a.park) { const pl = [0, 20, 48, 48][a.park], rows = a.park > 1 ? 4 : 2, n = pl / rows, v0 = r + D + 9, w = n * 2.6, u0 = mid - w / 2; this.o.poly(quad(u0 - 3, u0 + w + 3, v0 - 3, v0 + rows * 5.2 + (rows / 2) * 6), c); g.fillStyle = '#8d9097'; g.fill();
      if (a.park === 3) this.o.block(quad(u0, u0 + w, v0, v0 + 26), c, 10, '#a9b0b5', '#767d84', true); else { const full = Math.min(1, ((sim.stats.get(s.id)?.prev ?? 0) * 0.12) / PARK[a.park].pl!) * (sim.hour > 7 && sim.hour < 19 ? 1 : 0.25); for (let z = 0; z < rows; z++) for (let i = 0; i < n; i++) { const v = v0 + z * 5.2 + Math.ceil(z / 2) * 6, q = quad(u0 + i * 2.6 + 0.3, u0 + i * 2.6 + 2.2, v, v + 4.4), j = z * 50 + i; if (h1(j + 3) < full) { this.o.poly(q, c); g.fillStyle = ['#d9dde0', '#3b4450', '#8f2f2a', '#2f5d8a', '#b8bdc2', '#1f2730'][j % 6]; g.fill(); } else if (c.k > 2) { this.o.poly(q, c); g.lineWidth = 0.5; g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(); } } } }
    if (rail || a.bat) { this.o.block(quad(mid - L, mid + L, r, r + D), c, [5, 7.5, 11, 15][a.bat], a.bat > 2 ? '#dccfb4' : '#cdbfa6', a.bat > 1 ? '#5f6f7c' : '#8c5a48', true); if (a.bat > 1) for (const z of a.bat > 2 ? [-1, 0, 1] : [0]) this.o.block(quad(mid + z * L * 0.82 - 6, mid + z * L * 0.82 + 6, r + 2, r + D + 1.5), c, a.bat > 2 ? 22 : 15, '#e2d7c0', '#4f6170', true); }
    for (let i = 0; i < Math.min(a.com, 14); i++) { const w = Math.min(5, (2 * L) / Math.min(14, a.com)), u = mid - (Math.min(14, a.com) * w) / 2 + i * w; this.o.block(quad(u + 0.4, u + w - 0.4, r + D, r + D + 3), c, 3.2, '#f4efe2', ['#c2453a', '#2f7d5b', '#d99a2b', '#2f5f93', '#8a4f8f'][i % 5], false); }
    if (a.esc) for (const [x, y] of Y.plats) for (const f of a.esc > 1 ? [0.2, 0.42, 0.62, 0.8] : [0.3, 0.7]) { const u = Y.u0 + (Y.u1 - Y.u0) * f, m = (x + y) / 2, w = Math.min(1.1, (y - x) * 0.22); this.o.poly(quad(u - 5, u + 5, m - w, m + w), c, 1.1 * c.k); g.fillStyle = '#3b4657'; g.fill(); if (c.k > 2) { g.strokeStyle = '#c9d2dc'; g.lineWidth = Math.max(0.6, 0.1 * c.k); for (let i = 0; i < 8; i++) { const A = P(u - 4.5 + i * 1.3, m - w), B = P(u - 4.5 + i * 1.3, m + w); g.beginPath(); g.moveTo(c.sx(A[0]), c.sy(A[1]) - 1.1 * c.k); g.lineTo(c.sx(B[0]), c.sy(B[1]) - 1.1 * c.k); g.stroke(); } } }
  }

  /** Signaux et repère d'arrêt devant le train conduit. */
  signaux(sim: Sim, c: Camera) {
    const C = sim.cond, t = C && C.phase !== 'fin' && sim.trains.find((q) => q.id === C.id), p = t && sim.path(t); if (!C || !t || !p) return; const g = this.o.g, B = p.els.filter((e) => e.t === 'b' && e.s0 > t.s && e.s0 < t.s + 6000).map((e) => e.s0), F = C.ferme, side = sim.net.edges.size && sim.right([...sim.net.edges.values()][0]) ? 1 : -1;
    if (F !== null && !B.some((x) => Math.abs(x - F) < 12)) B.push(F); B.sort((a, b) => a - b);
    B.forEach((x, i) => { const red = F !== null && x > F - 12, far = F !== null && x > F + 12; if (far) return; const nx = B[i + 1], y = F !== null && nx !== undefined && Math.abs(nx - F) < 12, q = sim.posOn(p, x), o = 5.2 * side, X = c.sx(q.x + Math.sin(q.a) * o), Z = c.sy(q.y - Math.cos(q.a) * o), k = Math.max(1.3, 1.1 * c.k), feux = etats().feux, col = red ? feux[2] : y ? feux[1] : feux[0]; if (X < -60 || Z < -60 || X > c.w + 60 || Z > c.h + 60) return;
      g.strokeStyle = '#2b3442'; g.lineWidth = Math.max(1, 0.35 * k); g.beginPath(); g.moveTo(X, Z); g.lineTo(X, Z - 4.4 * k); g.stroke(); g.fillStyle = '#151b26'; g.beginPath(); g.roundRect(X - 1.3 * k, Z - 8.4 * k, 2.6 * k, 4.6 * k, 0.9 * k); g.fill(); const z = g.createRadialGradient(X, Z - 6.2 * k, 0, X, Z - 6.2 * k, 7 * k); z.addColorStop(0, col); z.addColorStop(0.16, col); z.addColorStop(0.2, `${col}66`); z.addColorStop(1, `${col}00`); g.fillStyle = z; g.fillRect(X - 7 * k, Z - 13 * k, 14 * k, 14 * k); });
  }
}
