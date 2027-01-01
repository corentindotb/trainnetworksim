// La voie et ses ouvrages : ballast, rails, caténaire, remblais, ponts, tunnels et passages à niveau.
import { KINDS } from '../../core/catalog';
import { at, hyp, SegGrid, type Flat } from '../../core/geo';
import type { Network, TEdge } from '../../core/network';
import { axes, smooth, surGare, voieGare, voiesGare, type Axe } from '../emplacement';
import { hasard, lim, MAT, Maille, mix, type V3 } from './maille';
import { ROUTES, type Route, type Sol } from './sol';

/** Hauteur du rail au-dessus de la plate-forme, hauteur d'un viaduc, et longueur d'un tronçon dessiné d'un bloc. */
export const RAIL = { rail: 0.55, metro: 0.5, tram: 0.05 } as const, PONT = 6.5, FOSSE = 5.9, BOUT = 384, FIL = 5.35, SURPLOMB = 7.9;
/** Point d'une voie : position, hauteur du rail et cap. */
export interface Rep { x: number; y: number; z: number; a: number; s: number }
const pieces = (e: TEdge, k: 'pont' | 'tunnel') => e.struct.filter((z) => z[2] === k);
export const mode = (e: TEdge) => KINDS[e.kind].mode;
export const souterrain = (e: TEdge) => e.struct.some((z) => z[2] === 'tunnel' && z[1] - z[0] > e.len * 0.9);

export class Ouvrages {
  grille = new SegGrid<TEdge>(200); private rev = -1; private zn = new Map<number, number>(); private cr = new Map<number, { s: number; d: number; x: number; y: number; a: number; e: TEdge; u: number }[]>();
  constructor(readonly net: Network, readonly sol: Sol) {}
  /** À rappeler quand le réseau change. */
  suivre(): boolean { if (this.net.rev === this.rev) return false; this.rev = this.net.rev; this.grille = new SegGrid(200); this.zn.clear(); this.cr.clear(); for (const e of this.net.edges.values()) this.grille.add(e.pts, e); this.creuser(); return true; }
  /** Un tramway qui croise une voie ferrée sans ouvrage connu passe dessous, dans une trémie : portions couvertes, par voie. */
  private fosses = new Map<number, [number, number][]>();
  private creuser() {
    this.fosses.clear(); for (const e of this.net.edges.values()) { if (mode(e) !== 'tram' || e.spur || e.struct.length) continue; const L: [number, number][] = [], P = e.pts; for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], ay = P[i + 1], dx = P[i + 2] - ax, dy = P[i + 3] - ay, l = hyp(dx, dy); if (l < 0.1) continue; const E = new Set<TEdge>(); for (let t = 0; t <= l; t += 150) for (const q of this.grille.near(ax + (dx * t) / l, ay + (dy * t) / l, 160)) if (mode(q) === 'rail') E.add(q);
      for (const q of E) for (let j = 0; j + 3 < q.pts.length; j += 2) { const bx = q.pts[j], by = q.pts[j + 1], ex = q.pts[j + 2] - bx, ey = q.pts[j + 3] - by, D = dx * ey - dy * ex; if (Math.abs(D) < 1e-6) continue; const t = ((bx - ax) * ey - (by - ay) * ex) / D, w = ((bx - ax) * dy - (by - ay) * dx) / D; if (t < 0 || t > 1 || w < 0 || w > 1) continue; const u = q.cum[j >> 1] + w * hyp(ex, ey); if (this.enTunnel(q, u) || this.haut(q, u) > 3) continue; const r = (q.tracks * 2.1 + 3.4) / Math.max(0.35, Math.abs(D) / (l * hyp(ex, ey))), s = e.cum[i >> 1] + t * l; L.push([s - r, s + r]); } }
    if (!L.length) continue; L.sort((a, b) => a[0] - b[0]); const M: [number, number][] = [L[0]]; for (const [a, b] of L.slice(1)) { const z = M[M.length - 1]; if (a < z[1] + 24) z[1] = Math.max(z[1], b); else M.push([a, b]); } this.fosses.set(e.id, M); const ok = M.filter(([a, b]) => this.haut(e, a) < 0.9 - FOSSE && this.haut(e, b) < 0.9 - FOSSE); if (ok.length) this.fosses.set(e.id, ok); else this.fosses.delete(e.id); }
  }
  couvert(e: TEdge) { return this.fosses.get(e.id) ?? []; }
  /** Hauteur d'un nœud : en l'air seulement si tout ce qui y arrive est sur viaduc. */
  noeud(n: number): number { let z = this.zn.get(n); if (z === undefined) { const E = (this.net.adj.get(n) ?? []).map((i) => this.net.edges.get(i)!); z = E.length && E.every((e) => pieces(e, 'pont').some((q) => (e.a === n ? q[0] < 5 : q[1] > e.len - 5))) ? PONT : 0; this.zn.set(n, z); } return z; }
  private rampe(e: TEdge) { return mode(e) === 'tram' ? 75 : 230; }
  /** Hauteur de la plate-forme au-dessus du sol. */
  haut(e: TEdge, s: number): number {
    const P = pieces(e, 'pont'), za = this.noeud(e.a), zb = this.noeud(e.b); const F = this.fosses.get(e.id); if (!P.length && !F && !za && !zb) return 0; const R = this.rampe(e); let h = 0; for (const [a, b] of P) { const d = s < a ? a - s : s > b ? s - b : 0; h = Math.max(h, 1 - smooth(0, R, d)); } h *= PONT; if (F) { let c = 0; for (const [a, b] of F) { const d = s < a ? a - s : s > b ? s - b : 0; c = Math.max(c, 1 - smooth(0, R, d)); } h -= c * FOSSE; }
    const q = (n: number) => { const S = this.net.nodes.get(n)!.st, t = S ? this.net.stations.get(S) : undefined; return t ? t.len / 2 + 5 : 0; }, da = s - q(e.a), db = e.len - s - q(e.b), r = Math.min(R, e.len * 0.45); return mix(za, mix(zb, h, smooth(0, r, db)), smooth(0, r, da));
  }
  surPont(e: TEdge, s: number) { return pieces(e, 'pont').some((z) => s >= z[0] && s <= z[1]); }
  enTunnel(e: TEdge, s: number) { return pieces(e, 'tunnel').some((z) => s >= z[0] && s <= z[1]); }
  repere(e: TEdge, s: number, v = 0): Rep { const q = at(e.pts, e.cum, s); return { x: q.x + Math.sin(q.a) * v, y: q.y - Math.cos(q.a) * v, z: this.haut(e, s) + RAIL[mode(e)], a: q.a, s }; }
  /** Croisements d'une route avec les voies ferrées à l'air libre. */
  croisements(r: Route) {
    const old = this.cr.get(r.i); if (old) return old; const o: { s: number; d: number; x: number; y: number; a: number; e: TEdge; u: number }[] = []; let s = 0; for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], ay = r.p[i + 1], dx = r.p[i + 2] - ax, dy = r.p[i + 3] - ay, l = hyp(dx, dy); if (l < 0.1) continue; const E = new Set<TEdge>(); for (let t = 0; t <= l; t += 190) for (const e of this.grille.near(ax + (dx * t) / l, ay + (dy * t) / l, 200)) E.add(e);
      for (const e of E) { if (mode(e) !== 'rail' || e.spur) continue; for (let j = 0; j + 3 < e.pts.length; j += 2) { const bx = e.pts[j], by = e.pts[j + 1], ex = e.pts[j + 2] - bx, ey = e.pts[j + 3] - by, D = dx * ey - dy * ex; if (Math.abs(D) < 1e-6) continue; const t = ((bx - ax) * ey - (by - ay) * ex) / D, w = ((bx - ax) * dy - (by - ay) * dx) / D; if (t < 0 || t > 1 || w < 0 || w > 1) continue; const u = e.cum[j >> 1] + w * hyp(ex, ey); if (this.enTunnel(e, u) || this.haut(e, u) > 3) continue; o.push({ s: s + t * l, d: Math.atan2(ey, ex), x: ax + dx * t, y: ay + dy * t, a: Math.atan2(dy, dx), e, u }); } }
      s += l;
    } this.cr.set(r.i, o); return o;
  }
  /** Cette route passe-t-elle au-dessus des voies, au lieu de les couper à niveau ? */
  enjambe(r: Route, e: TEdge) { return ROUTES[r.k].pont || e.kind === 'hsl' || e.kind === 'fast' || e.tracks > 2; }
  hautRoute(r: Route, s: number): number { let h = 0; for (const c of this.croisements(r)) if (this.enjambe(r, c.e)) { const t = 9 + c.e.tracks * 2.4; h = Math.max(h, 1 - smooth(t, t + 120, Math.abs(s - c.s))); } return h * SURPLOMB; }
}

const BALLAST = 0xa59a8a, BETON = 0xbab6ab;
/** Une voie : ballast et traverses, rails, et fil de contact si la ligne est électrifiée. */
export function poserVoie(M: Maille, F: Rep[], o: { tram: boolean; herbe: boolean; fil: boolean; bord: [boolean, boolean]; fer?: boolean }) {
  const H = o.tram ? 0.05 : 0.18, P = (f: Rep, v: number, z: number): V3 => [f.x + Math.sin(f.a) * v, f.y - Math.cos(f.a) * v, f.z + z], W = 2.1;
  for (let i = 0; i + 1 < F.length; i++) {
    const a = F[i], b = F[i + 1], l = hyp(b.x - a.x, b.y - a.y), N: V3 = [0, 0, 1], S = (v: number): V3 => [Math.sin(a.a) * v, -Math.cos(a.a) * v, 0];
    if (o.tram) M.quad(P(a, 1.75, -0.03), P(b, 1.75, -0.03), P(b, -1.75, -0.03), P(a, -1.75, -0.03), MAT.tram, o.herbe ? 0x7f9a50 : 0xb9b3a7, [a.s, 1.75, a.s + l, -1.75], N);
    else { M.quad(P(a, W, -H), P(b, W, -H), P(b, -W, -H), P(a, -W, -H), MAT.ballast, BALLAST, [a.s, W, a.s + l, -W], N); for (const c of [0, 1]) if (o.bord[c]) { const g = c ? 1 : -1, A = [P(a, g * W, -H), P(b, g * W, -H), P(b, g * (W + 0.75), -0.55), P(a, g * (W + 0.75), -0.55)]; if (g > 0) A.reverse(); M.quad(A[0], A[1], A[2], A[3], MAT.ballast, BALLAST, [a.s, 3, a.s + l, 4], [S(g * 0.5)[0], S(g * 0.5)[1], 0.85]); } }
    for (const v of [-0.7525, 0.7525]) { const r = 0.042; M.quad(P(a, v + r, 0), P(b, v + r, 0), P(b, v - r, 0), P(a, v - r, 0), MAT.acier, 0xc9cfd2, [0, 0, 0, 0], N); if (!o.tram) for (const g of [-1, 1]) { const A = [P(a, v + g * r, 0), P(b, v + g * r, 0), P(b, v + g * r, -H), P(a, v + g * r, -H)]; if (g > 0) A.reverse(); M.quad(A[0], A[1], A[2], A[3], MAT.acier, 0x7c5a46, [0, 0, 0, 0], S(g)); } }
  }
  if (!o.fil || F.length < 2) return; // fil de contact, câble porteur et pendules
  const haut = o.tram ? 5.5 : FIL, sauts = o.tram ? 36 : 54; let k = 0; const fil = (s: number, g: number): V3 => { while (k > 0 && F[k].s > s) k--; while (k + 2 < F.length && F[k + 1].s < s) k++; const a = F[k], b = F[k + 1], t = lim((s - a.s) / (b.s - a.s || 1)); return [mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t) + g]; }, creux = (s: number) => { const t = ((s % sauts) + sauts) % sauts / sauts; return 1.25 - 0.85 * 4 * t * (1 - t); };
  M.lum = o.fer ? 0.5 : 1; const s0 = F[0].s, s1 = F[F.length - 1].s; for (let s = s0; s < s1 - 0.1; s += 9) { const e = Math.min(s1, s + 9); M.barre(fil(s, haut), fil(e, haut), 0.024, MAT.fil, 0x3d3a36); if (!o.tram) { M.barre(fil(s, haut + creux(s)), fil(e, haut + creux(e - 0.001)), 0.022, MAT.fil, 0x454b4a); M.barre(fil(s, haut), fil(s, haut + creux(s)), 0.012, MAT.fil, 0x454b4a); } } M.lum = 0;
}
/** Poteau et console pour les voies qu'il porte : v, position ; L, voies à tenir. */
function poteau(M: Maille, f: Rep, v: number, L: number[], h: number, tram: boolean) {
  const P = (q: number, z: number): V3 => [f.x + Math.sin(f.a) * q, f.y - Math.cos(f.a) * q, f.z + z], c = tram ? 0x56606a : 0x84908c, top = h + (tram ? 0.5 : 1.75); M.barre(P(v, -0.6), P(v, top), tram ? 0.16 : 0.24, MAT.uni, c);
  for (const t of L) { const d = Math.sign(t - v); if (tram) { M.barre(P(v, h + 0.25), P(t, h + 0.05), 0.05, MAT.uni, c); continue; } M.barre(P(v, h + 1.3), P(t, h + 1.24), 0.06, MAT.uni, c); M.barre(P(v, h + 0.1), P(t - d * 0.3, h + 1.2), 0.07, MAT.uni, c); M.barre(P(v + d * (Math.abs(t - v) * 0.45), h + 0.62), P(t + d * 0.25, h + 0.22), 0.04, MAT.uni, c); M.boite(P(v + d * 0.4, 0)[0], P(v + d * 0.4, 0)[1], 0.13, 0.05, f.a + Math.PI / 2, f.z + h + 1.22, f.z + h + 1.38, MAT.uni, 0x7a4b33); }
}
/** Tronçon d'une section, de a à b. `o` : centre du repère. */
export function troncon(O: Ouvrages, e: TEdge, a: number, b: number, ox: number, oy: number, ville: (x: number, y: number) => boolean): Maille {
  const M = new Maille(), net = O.net, m = mode(e), tram = m === 'tram', A = axes(net, e), n = e.tracks, large = ((n - 1) / 2) * 4.2, pas = tram ? 5 : 10, R = (s: number, v = 0): Rep => { const q = O.repere(e, s, v); return { ...q, x: q.x - ox, y: q.y - oy }; }, suite = (s0: number, s1: number, v: number) => { const k = Math.max(1, Math.ceil((s1 - s0) / pas)); return Array.from({ length: k + 1 }, (_, i) => R(s0 + ((s1 - s0) * i) / k, v)); };
  const tun = pieces(e, 'tunnel'), mid = R((a + b) / 2), herbe = tram && !ville(mid.x + ox, mid.y + oy);
  for (const g of A as Axe[]) { const s0 = Math.max(a, g.s0), s1 = Math.min(b, g.s1); if (s1 - s0 < 0.2) continue; const L = [...g.off].sort((p, q) => p - q); for (const v of L) poserVoie(M, suite(s0, s1, v), { tram, herbe, fil: e.elec && m !== 'metro', bord: [!L.some((q) => Math.abs(q - v + 4.2) < 0.3), !L.some((q) => Math.abs(q - v - 4.2) < 0.3)] }); if (tram) for (let i = 0; i + 1 < L.length; i++) { const F = suite(s0, s1, (L[i] + L[i + 1]) / 2), w = (L[i + 1] - L[i]) / 2 - 1.7; for (let j = 0; j + 1 < F.length; j++) { const p = F[j], q = F[j + 1], P = (f: Rep, v: number): V3 => [f.x + Math.sin(f.a) * v, f.y - Math.cos(f.a) * v, f.z - 0.03]; M.quad(P(p, w), P(q, w), P(q, -w), P(p, -w), MAT.tram, herbe ? 0x7f9a50 : 0xb9b3a7, [p.s, 3.4, q.s, 2.6], [0, 0, 1]); } } }
  // plate-forme en l'air : remblai, ou tablier de pont sur piles
  const F = suite(a, b, 0), w = large + 3.1, rb = RAIL[m], P = (f: Rep, v: number, z: number): V3 => [f.x + Math.sin(f.a) * v, f.y - Math.cos(f.a) * v, z]; for (let i = 0; i + 1 < F.length; i++) {
    const p = F[i], q = F[i + 1], zp = p.z - rb, zq = q.z - rb; if (Math.min(zp, zq) < -0.05) { const W = large + 2.7; M.quad(P(p, W, zp - 0.02), P(q, W, zq - 0.02), P(q, -W, zq - 0.02), P(p, -W, zp - 0.02), MAT.uni, 0x9b988f, [0, 0, 0, 0], [0, 0, 1]); for (const g of [-1, 1]) { const Q = [P(p, g * W, zp), P(q, g * W, zq), P(q, g * W, 0.05), P(p, g * W, 0.05)], n: V3 = [-Math.sin(p.a) * g, Math.cos(p.a) * g, 0]; if (g > 0) Q.reverse(); M.quad(Q[0], Q[1], Q[2], Q[3], MAT.uni, 0xaaa69b, [0, 0, 1, 1], n); M.barre(P(p, g * (W + 0.15), 0.95), P(q, g * (W + 0.15), 0.95), 0.07, MAT.uni, 0x5e7480); M.barre(P(p, g * (W + 0.15), 0), P(p, g * (W + 0.15), 0.95), 0.07, MAT.uni, 0x5e7480); } continue; } if (Math.max(zp, zq) < 0.05) continue; const pont = O.surPont(e, (p.s + q.s) / 2), N = (g: number, z: number): V3 => [Math.sin(p.a) * g, -Math.cos(p.a) * g, z]; M.quad(P(p, w, zp), P(q, w, zq), P(q, -w, zq), P(p, -w, zp), MAT.uni, pont ? BETON : 0x9c9484, [0, 0, 0, 0], [0, 0, 1]);
    for (const g of [-1, 1]) { const f = (Q: V3[]) => (g > 0 ? [...Q].reverse() : Q), quad = (Q: V3[], m: number, c: number, n: V3) => { const z = f(Q); M.quad(z[0], z[1], z[2], z[3], m, c, [p.s, 0.55, q.s, 0.55], n); };
      if (pont) { quad([P(p, g * w, zp + 0.25), P(q, g * w, zq + 0.25), P(q, g * w, zq - 1.5), P(p, g * w, zp - 1.5)], MAT.uni, 0xc9c5ba, N(g, 0)); quad([P(q, g * (w - 0.25), zq + 0.25), P(p, g * (w - 0.25), zp + 0.25), P(p, g * w, zp + 0.25), P(q, g * w, zq + 0.25)], MAT.uni, 0xc9c5ba, [0, 0, 1]); M.barre(P(p, g * w * 0.985, zp + 1.25), P(q, g * w * 0.985, zq + 1.25), 0.07, MAT.uni, 0x5e7480); M.barre(P(p, g * w * 0.985, zp + 0.75), P(q, g * w * 0.985, zq + 0.75), 0.04, MAT.uni, 0x5e7480); M.barre(P(p, g * w * 0.985, zp + 0.2), P(p, g * w * 0.985, zp + 1.25), 0.07, MAT.uni, 0x5e7480); }
      else quad([P(p, g * w, zp), P(q, g * w, zq), P(q, g * (w + zq * 1.6), 0), P(p, g * (w + zp * 1.6), 0)], MAT.vert, 0x93a75c, N(g * 0.5, 0.8)); }
    if (pont) { M.quad(P(p, -w, zp - 1.5), P(q, -w, zq - 1.5), P(q, w, zq - 1.5), P(p, w, zp - 1.5), MAT.uni, 0x8d897f, [0, 0, 0, 0], [0, 0, -1]); if (Math.floor(q.s / 30) > Math.floor(p.s / 30)) { M.boite(q.x, q.y, 0.9, Math.max(1.6, w * 0.62), q.a, 0, zq - 2.3, MAT.uni, BETON); M.boite(q.x, q.y, 1.15, w * 0.9, q.a, zq - 2.3, zq - 1.5, MAT.uni, 0xc9c5ba); } }
  }
  for (const [c0, c1] of O.couvert(e)) { if ((c0 + c1) / 2 < a || (c0 + c1) / 2 >= b) continue; const W = large + 3.4, D = Array.from({ length: 7 }, (_, i) => R(c0 + ((c1 - c0) * i) / 6)); for (let i = 0; i < 6; i++) { const p = D[i], q = D[i + 1]; M.quad(P(p, W, 0.03), P(q, W, 0.03), P(q, -W, 0.03), P(p, -W, 0.03), MAT.uni, 0xb5b0a4, [0, 0, 0, 0], [0, 0, 1]); M.quad(P(p, -W, -0.5), P(q, -W, -0.5), P(q, W, -0.5), P(p, W, -0.5), MAT.uni, 0x77736a, [0, 0, 0, 0], [0, 0, -1]); } for (const [f, g] of [[D[0], -1], [D[6], 1]] as const) { const Q = [P(f, -W, -0.5), P(f, W, -0.5), P(f, W, 0.5), P(f, -W, 0.5)]; if (g > 0) Q.reverse(); M.quad(Q[0], Q[1], Q[2], Q[3], MAT.uni, 0xc9c5ba, [0, 0, 1, 1], [Math.cos(f.a) * g, Math.sin(f.a) * g, 0]); } }
  // supports de caténaire
  if (e.elec && m !== 'metro' && !e.spur) { const d = tram ? 36 : 54; for (let s = Math.ceil(a / d) * d; s < b; s += d) { if (O.enTunnel(e, s)) continue; const f = R(s), h = tram ? 5.5 : FIL, tous = A.filter((g) => s >= g.s0 && s <= g.s1).flatMap((g) => g.off).sort((p, q) => p - q), cote = [e.a, e.b].map((nd, i) => { const S = net.nodes.get(nd)!.st, t = S ? net.stations.get(S) : undefined; if (!t || t.depot) return 0; const Y = net.layout(t), u = i ? e.len - s : s; return u < Math.max(Y.u1, -Y.u0) + Y.throat * 0.6 ? Math.max(...Y.tracks.map(Math.abs), ...Y.plats.map((z) => Math.max(Math.abs(z[0]), Math.abs(z[1])))) + 1.2 : 0; }), ga = Math.max(...cote); if (!tous.length) continue;
      if (ga) { if (tram) continue; const top = h + 1.6, Z = (v: number, z: number): V3 => [f.x + Math.sin(f.a) * v, f.y - Math.cos(f.a) * v, f.z + z]; for (const v of [-ga, ga]) M.barre(Z(v, -0.6), Z(v, top + 0.3), 0.28, MAT.uni, 0x84908c); M.barre(Z(-ga, top), Z(ga, top), 0.2, MAT.uni, 0x84908c); M.barre(Z(-ga, top + 0.6), Z(ga, top + 0.6), 0.12, MAT.uni, 0x84908c); for (let v = -ga; v < ga; v += 1.4) M.barre(Z(v, top), Z(Math.min(ga, v + 1.4), top + 0.6), 0.06, MAT.uni, 0x84908c); continue; }
      if (tram && n > 1) { M.barre([f.x, f.y, f.z], [f.x, f.y, f.z + h + 0.5], 0.17, MAT.uni, 0x56606a); for (const t of tous) poteauBras(M, f, t, h); } else if (n > 2) { const v = large + 2.9, Z = (q: number, z: number): V3 => [f.x + Math.sin(f.a) * q, f.y - Math.cos(f.a) * q, f.z + z]; for (const g of [-v, v]) M.barre(Z(g, -0.6), Z(g, h + 2), 0.28, MAT.uni, 0x84908c); M.barre(Z(-v, h + 1.6), Z(v, h + 1.6), 0.2, MAT.uni, 0x84908c); } else { poteau(M, f, large + 2.9, n > 1 ? [tous[tous.length - 1]] : [tous[0]], h, tram); if (n > 1) poteau(M, f, -large - 2.9, [tous[0]], h, tram); } } }
  // tunnels : voûte, et entrée maçonnée sous une butte
  for (const [t0, t1] of tun) { const s0 = Math.max(a, t0), s1 = Math.min(b, t1); if (s1 - s0 < 0.5) continue; const gare = (s: number) => { let r = 0; [e.a, e.b].forEach((nd, i) => { const S = net.nodes.get(nd)!.st, t = S ? net.stations.get(S) : undefined; if (!t || t.depot) return; const Y = net.layout(t), d = i ? e.len - s : s, L = Y.ids.indexOf(e.id) === 1 ? -Y.u0 : Y.u1, far = Math.max(...Y.tracks.map(Math.abs), ...Y.plats.map((z) => Math.max(Math.abs(z[0]), Math.abs(z[1])))) + 1.6; r = Math.max(r, d < L ? far : d < L + Y.throat ? mix(far, 0, (d - L) / Y.throat) : 0); }); return Math.max(large + 2.5, r); }; voute(M, suite(s0, s1, 0), gare, rb);
    for (const [s, g] of [[t0, 1], [t1, -1]] as const) { if (s < a - 0.1 || s > b + 0.1 || (s < 3 && voisin(O, e, e.a)) || (s > e.len - 3 && voisin(O, e, e.b))) continue; entree(M, O, e, s, g, large + 2.5, ox, oy); } }
  return M;
}
/** Autour d'une trémie, le sol cache ce qui est plus bas, sauf par l'ouverture : deux surfaces qui ne servent qu'à la profondeur. */
export function fosse(O: Ouvrages, e: TEdge, a: number, b: number, ox: number, oy: number): { bord: Maille; trou: Maille } | null {
  if (!O.couvert(e).length) return null; const bord = new Maille(), trou = new Maille(), W = ((e.tracks - 1) / 2) * 4.2 + 2.7, n = Math.max(1, Math.ceil((b - a) / 5)), F = Array.from({ length: n + 1 }, (_, i) => O.repere(e, a + ((b - a) * i) / n)), P = (f: Rep, v: number, z: number): V3 => [f.x - ox + Math.sin(f.a) * v, f.y - oy - Math.cos(f.a) * v, z], U: [number, number, number, number] = [0, 0, 0, 0], H: V3 = [0, 0, 1];
  for (let i = 0; i < n; i++) { const p = F[i], q = F[i + 1], r = RAIL[mode(e)]; if (Math.min(p.z, q.z) - r > -0.05) continue; for (const [v0, v1] of [[-W - 45, -W], [W, W + 45]]) bord.quad(P(p, v1, -0.1), P(q, v1, -0.1), P(q, v0, -0.1), P(p, v0, -0.1), MAT.uni, 0, U, H); trou.quad(P(p, W, -0.05), P(q, W, -0.05), P(q, -W, -0.05), P(p, -W, -0.05), MAT.uni, 0, U, H); }
  return trou.n ? { bord, trou } : null;
}
const voisin = (O: Ouvrages, e: TEdge, n: number) => (O.net.adj.get(n) ?? []).some((i) => { const q = O.net.edges.get(i)!; return q !== e && pieces(q, 'tunnel').some((z) => (q.a === n ? z[0] < 5 : z[1] > q.len - 5)); });
function poteauBras(M: Maille, f: Rep, t: number, h: number) { const P = (q: number, z: number): V3 => [f.x + Math.sin(f.a) * q, f.y - Math.cos(f.a) * q, f.z + z]; M.barre(P(0, h + 0.3), P(t, h + 0.04), 0.06, MAT.uni, 0x56606a); M.barre(P(0, h - 0.3), P(t * 0.7, h + 0.1), 0.03, MAT.uni, 0x56606a); }
/** Paroi intérieure : murs droits puis voûte, face vers la voie. */
function voute(M: Maille, F: Rep[], w: (s: number) => number, rb: number) {
  const prof = (f: Rep): [V3, number][] => { const W = w(f.s), o: [V3, number][] = [], P = (v: number, z: number): V3 => [f.x + Math.sin(f.a) * v, f.y - Math.cos(f.a) * v, f.z - rb + z]; o.push([P(-W, 0), -4.6], [P(-W, 3.3), -3.15]); for (let i = 1; i < 8; i++) { const a = Math.PI - (i * Math.PI) / 8; o.push([P(Math.cos(a) * W, 3.3 + Math.sin(a) * 3.1), -3.15 + (i * 6.3) / 8]); } o.push([P(W, 3.3), 3.15], [P(W, 0), 4.6]); return o; };
  let A = prof(F[0]); for (let i = 1; i < F.length; i++) { const B = prof(F[i]); for (let j = 0; j + 1 < A.length; j++) M.quad(A[j][0], B[j][0], B[j + 1][0], A[j + 1][0], MAT.tunnel, 0xb9b4a8, [F[i - 1].s, A[j][1], F[i].s, A[j + 1][1]]); A = B; }
}
function entree(M: Maille, O: Ouvrages, e: TEdge, s: number, g: number, w: number, ox: number, oy: number) {
  const f = O.repere(e, s), P = (u: number, v: number, z: number): V3 => [f.x - ox + Math.cos(f.a) * u * g + Math.sin(f.a) * v, f.y - oy + Math.sin(f.a) * u * g - Math.cos(f.a) * v, z], W = w + 2.2, H = 8.2, arc: [number, number][] = [[-w, 0], [-w, 3.3]]; for (let i = 1; i < 8; i++) { const a = Math.PI - (i * Math.PI) / 8; arc.push([Math.cos(a) * w, 3.3 + Math.sin(a) * 3.1]); } arc.push([w, 3.3], [w, 0]); const face = (A: V3[], m: number, c: number, uv: [number, number, number, number], n?: V3) => { const Q = g > 0 ? A : [...A].reverse(); M.quad(Q[0], Q[1], Q[2], Q[3], m, c, uv, n); }, N: V3 = [-Math.cos(f.a) * g, -Math.sin(f.a) * g, 0];
  for (let i = 0; i + 1 < arc.length; i++) { const [v0, z0] = arc[i], [v1, z1] = arc[i + 1], q = (v: number, z: number): [number, number] => (i === 0 ? [-W, z] : i === arc.length - 2 ? [W, z] : [v * (W / w), H]), a = q(v0, z0), b = q(v1, z1); face([P(-0.1, v0, z0), P(-0.1, a[0], a[1]), P(-0.1, b[0], b[1]), P(-0.1, v1, z1)].reverse(), MAT.uni, 0xc2b8a3, [0, 0, 1, 1], N); }
  M.quad(P(-0.5, -W - 0.3, H), P(-0.5, W + 0.3, H), P(0.5, W + 0.3, H), P(0.5, -W - 0.3, H), MAT.uni, 0xd8d0bd, [0, 0, 0, 0], [0, 0, 1]); face([P(-0.5, -W - 0.3, H - 0.7), P(-0.5, -W - 0.3, H), P(-0.5, W + 0.3, H), P(-0.5, W + 0.3, H - 0.7)].reverse(), MAT.uni, 0xd8d0bd, [0, 0, 1, 1], N);
  // butte herbeuse au-dessus de l'entrée
  const L = [0, 30, 75, 130, 190], Z = [H - 0.2, H + 2.6, H + 2.8, H, 1]; for (let i = 0; i + 1 < L.length; i++) { const t = (k: number, v: number, z: number) => P(L[k] + 0.1, v, z), b = (k: number) => W + 0.2 + Z[k] * 1.5; for (const [p, q, n] of [[[-W - 0.2, Z[i], Z[i + 1]], [W + 0.2, Z[i], Z[i + 1]], [0, 0, 1]]] as [number[], number[], V3][]) { const A = [t(i, p[0], p[1]), t(i, q[0], q[1]), t(i + 1, q[0], q[2]), t(i + 1, p[0], p[2])]; M.quad(A[0], A[1], A[2], A[3], MAT.vert, 0x93a75c, [0, 0.6, 1, 0.6], n); } for (const c of [-1, 1]) M.quad(t(i, c * (W + 0.2), Z[i]), t(i + 1, c * (W + 0.2), Z[i + 1]), t(i + 1, c * b(i + 1), 0), t(i, c * b(i), 0), MAT.vert, 0x8da156, [0, 0.55, 1, 0.55], [Math.sin(f.a) * c * 0.55, -Math.cos(f.a) * c * 0.55, 0.8]); }
  for (const c of [-1, 1]) { const A = [P(-0.1, c * W, 0), P(-0.1, c * W, H), P(-0.1, c * (W + H * 1.5), 0), P(-0.1, c * (W + H * 1.5), 0)]; M.tri(A[0], A[1], A[2], MAT.uni, 0xb7ad98, N); }
}
/** Voies propres à une gare, aiguillages compris. */
export function voiesDeGare(M: Maille, O: Ouvrages, s: import('../../core/network').Station, ox: number, oy: number, pave: boolean) {
  const net = O.net, Y = net.layout(s), E = Y.ids.map((i) => net.edges.get(i)), tram = s.mode === 'tram', u0 = Y.dead ? 0 : Y.u0 - Y.throat, u1 = Y.u1 + Y.throat, rep = (u: number, v: number): Rep => { const [x, y, a] = surGare(net, s, Y, u, v), e = u >= 0 ? E[0] : E[1], f = e && e.a === s.node, d = e ? Math.min(Math.abs(u), e.len) : 0; return { x: x - ox, y: y - oy, z: (e ? O.haut(e, f ? d : e.len - d) : O.noeud(s.node)) + RAIL[s.mode], a, s: u }; };
  for (const k of voiesGare(Y)) { const n = Math.max(2, Math.ceil((u1 - u0) / (tram ? 5 : 9))), F = Array.from({ length: n + 1 }, (_, i) => { const u = u0 + ((u1 - u0) * i) / n; return rep(u, voieGare(Y, k, u)); }); for (let i = 0; i < F.length; i++) { const a = F[Math.max(0, i - 1)], b = F[Math.min(F.length - 1, i + 1)]; F[i].a = Math.atan2(b.y - a.y, b.x - a.x); } poserVoie(M, F, { tram, herbe: false, fil: !!E[0]?.elec && s.mode !== 'metro', bord: [false, false] }); }
  void pave; return rep;
}
export { hasard };
export type { Flat };
