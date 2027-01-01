// Décor en trois dimensions : vecteurs, matrices et maillages. Repère du monde : x vers l'est, y vers le nord, z vers le haut, en mètres.
export type V3 = [number, number, number];
export type M4 = Float32Array;
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], fois = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t, lim = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x), doux = (a: number, b: number, x: number) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Produit de deux matrices rangées par colonnes. */
export function mul(a: M4, b: M4): M4 { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
export function perspective(champ: number, asp: number, pres: number, loin: number): M4 { const f = 1 / Math.tan(champ / 2), o = new Float32Array(16); o[0] = f / asp; o[5] = f; o[10] = (loin + pres) / (pres - loin); o[11] = -1; o[14] = (2 * loin * pres) / (pres - loin); return o; }
/** Axes d'un regard : droite, haut et avant. `roulis` penche la tête, en radians. */
export function axes(avant: V3, roulis = 0): { d: V3; h: V3; a: V3 } { const a = norm(avant); let d = norm(cross(a, [0, 0, 1])), h = cross(d, a); if (roulis) { const c = Math.cos(roulis), s = Math.sin(roulis), d1 = add(fois(d, c), fois(h, s)); h = add(fois(h, c), fois(d, -s)); d = d1; } return { d, h, a }; }
/** Rotation du monde vers l'œil ; la position de l'œil est retirée avant, pour garder la précision loin de l'origine. */
export const vue = ({ d, h, a }: { d: V3; h: V3; a: V3 }): M4 => new Float32Array([d[0], h[0], -a[0], 0, d[1], h[1], -a[1], 0, d[2], h[2], -a[2], 0, 0, 0, 0, 1]);
/** Nombre entre 0 et 1, toujours le même pour les mêmes entiers. */
export const hasard = (a: number, b = 0, c = 0) => { let h = (Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/** Matières du décor ; leur aspect est dans les programmes de `lumiere.ts`. */
export const MAT = { uni: 0, maison: 1, immeuble: 2, ballast: 3, acier: 4, emet: 5, lampe: 6, vert: 7, quai: 8, verre: 9, fil: 10, tunnel: 11, tuile: 12, texte: 13, tram: 14, route: 15, habit: 16, reflet: 17, hangar: 18, ecran: 19, cabine: 20, feuilles: 21 } as const;
/** Octets par sommet : position (3 réels), normale et matière (4 octets), couleur et éclairage de nuit (4 octets), coordonnées de surface (2 réels). */
export const PAS = 28;
export class Maille {
  private b = new ArrayBuffer(PAS * 1536); private f = new Float32Array(this.b); private o = new Uint8Array(this.b); private s = new Int8Array(this.b); n = 0;
  /** Éclairage de nuit des sommets suivants, de 0 (noir) à 1 (sous un lampadaire). */
  lum = 0;
  private place(k: number) { if ((this.n + k) * PAS <= this.b.byteLength) return; const B = new ArrayBuffer(Math.max(this.b.byteLength * 2, (this.n + k) * PAS)); new Uint8Array(B).set(this.o); this.b = B; this.f = new Float32Array(B); this.o = new Uint8Array(B); this.s = new Int8Array(B); }
  som(p: V3, n: V3, m: number, c: number, u = 0, v = 0) { const i = this.n++ * PAS, f = i >> 2; this.f[f] = p[0]; this.f[f + 1] = p[1]; this.f[f + 2] = p[2]; this.s[i + 12] = n[0] * 127; this.s[i + 13] = n[1] * 127; this.s[i + 14] = n[2] * 127; this.s[i + 15] = m; this.o[i + 16] = c >> 16; this.o[i + 17] = (c >> 8) & 255; this.o[i + 18] = c & 255; this.o[i + 19] = this.lum * 255; this.f[f + 5] = u; this.f[f + 6] = v; }
  tri(a: V3, b: V3, c: V3, m: number, col: number, n: V3 = norm(cross(sub(b, a), sub(c, a)))) { this.place(3); this.som(a, n, m, col); this.som(b, n, m, col); this.som(c, n, m, col); }
  /** Quadrilatère a, b, c, d ; uv : coordonnées de surface de a et de c. */
  quad(a: V3, b: V3, c: V3, d: V3, m: number, col: number, uv: [number, number, number, number] = [0, 0, 0, 0], n: V3 = norm(cross(sub(b, a), sub(d, a)))) { this.place(6); const [u0, v0, u1, v1] = uv; this.som(a, n, m, col, u0, v0); this.som(b, n, m, col, u1, v0); this.som(c, n, m, col, u1, v1); this.som(a, n, m, col, u0, v0); this.som(c, n, m, col, u1, v1); this.som(d, n, m, col, u0, v1); }
  /** Boîte posée sur un rectangle orienté : centre, demi-longueur et demi-largeur, cap, de z0 à z1. Les façades portent leurs mètres en coordonnées de surface. */
  boite(x: number, y: number, l: number, w: number, a: number, z0: number, z1: number, m: number, col: number, toit = col, mt: number = MAT.uni) {
    const c = Math.cos(a), s = Math.sin(a), P = (u: number, v: number, z: number): V3 => [x + u * c - v * s, y + u * s + v * c, z], Q = [[l, w], [-l, w], [-l, -w], [l, -w]]; let t = 0;
    for (let i = 0; i < 4; i++) { const [u0, v0] = Q[i], [u1, v1] = Q[(i + 1) % 4], L = i % 2 ? 2 * w : 2 * l; this.quad(P(u0, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v0, z1), m, col, [t, 0, t + L, z1 - z0]); t += L; }
    this.quad(P(l, w, z1), P(-l, w, z1), P(-l, -w, z1), P(l, -w, z1), mt, toit, [0, 0, 2 * l, 2 * w], [0, 0, 1]);
  }
  /** Barre de section carrée entre deux points. */
  barre(a: V3, b: V3, e: number, m: number, col: number) { const d = norm(sub(b, a)), s = norm(Math.abs(d[2]) > 0.9 ? cross(d, [1, 0, 0]) : cross(d, [0, 0, 1])), t = cross(s, d), o = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]): V3 => [0, 1, 2].map((i) => (s[i] * x + t[i] * y) * e * 0.5) as V3); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(add(a, o[i]), add(b, o[i]), add(b, o[j]), add(a, o[j]), m, col); } }
  /** Cylindre ou cône vertical. */
  cone(x: number, y: number, z0: number, z1: number, r0: number, r1: number, k: number, m: number, col: number, lisse = true) { for (let i = 0; i < k; i++) { const a = (i * 2 * Math.PI) / k, b = ((i + 1) * 2 * Math.PI) / k, A: V3 = [x + r0 * Math.cos(a), y + r0 * Math.sin(a), z0], B: V3 = [x + r0 * Math.cos(b), y + r0 * Math.sin(b), z0], C: V3 = [x + r1 * Math.cos(b), y + r1 * Math.sin(b), z1], D: V3 = [x + r1 * Math.cos(a), y + r1 * Math.sin(a), z1], t = (r0 - r1) / Math.max(0.01, z1 - z0), h = (a + b) / 2, n = (q: number) => norm([Math.cos(q), Math.sin(q), t]); if (!lisse) this.quad(A, B, C, D, m, col, [i / k, 0, (i + 1) / k, z1 - z0], n(h)); else { this.place(6); const na = n(a), nb = n(b); this.som(A, na, m, col, i / k, 0); this.som(B, nb, m, col, (i + 1) / k, 0); this.som(C, nb, m, col, (i + 1) / k, z1 - z0); this.som(A, na, m, col, i / k, 0); this.som(C, nb, m, col, (i + 1) / k, z1 - z0); this.som(D, na, m, col, i / k, z1 - z0); } } }
  /** Disque tourné vers n. */
  disque(c: V3, r: number, n: V3, k: number, m: number, col: number) { const { d, h } = axes(n); for (let i = 0; i < k; i++) { const p = (q: number): V3 => add(c, add(fois(d, r * Math.cos(q)), fois(h, r * Math.sin(q)))); this.tri(c, p((i * 2 * Math.PI) / k), p(((i + 1) * 2 * Math.PI) / k), m, col, n); } }
  /** Boule à facettes, un peu irrégulière si `bosse` > 0 : feuillages. */
  boule(c: V3, r: V3, m: number, col: number, bosse = 0, graine = 1, plis = 1) {
    const t = (1 + Math.sqrt(5)) / 2, S: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(norm); let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (; plis; plis--) { const M = new Map<number, number>(), mid = (a: number, b: number) => { const k = Math.min(a, b) * 4096 + Math.max(a, b); let i = M.get(k); if (i === undefined) { i = S.push(norm(add(S[a], S[b]))) - 1; M.set(k, i); } return i; }; F = F.flatMap(([a, b, c0]) => { const x = mid(a, b), y = mid(b, c0), z = mid(c0, a); return [[a, x, z], [b, y, x], [c0, z, y], [x, y, z]]; }); }
    const P = S.map((q, i): V3 => { const k = 1 + bosse * (hasard(i, graine) - 0.5); return [c[0] + q[0] * r[0] * k, c[1] + q[1] * r[1] * k, c[2] + q[2] * r[2] * k]; }); for (const [a, b, e] of F) { this.place(3); for (const i of [a, b, e]) this.som(P[i], norm([S[i][0] / r[0], S[i][1] / r[1], S[i][2] / r[2]]), m, col, 0, (S[i][2] + 1) / 2); }
  }
  /** Touffes de feuilles : n cartes autour d'un centre, éclairées comme une masse ronde. */
  touffes(c: V3, r: V3, n: number, t: number, m: number, col: number, graine: number) { for (let i = 0; i < n; i++) { const z = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + graine, q = Math.sqrt(1 - z * z), d: V3 = [q * Math.cos(a), q * Math.sin(a), z], k = 0.62 + 0.3 * hasard(i, graine, 5), p: V3 = [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k], { d: u, h: v } = axes(norm([d[0] + hasard(i, graine, 1) - 0.5, d[1] + hasard(i, graine, 2) - 0.5, d[2] * 0.6 + hasard(i, graine, 3) - 0.5]), a), w = t * (0.8 + 0.5 * hasard(i, graine, 4)); this.place(6); const P = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => add(p, add(fois(u, x * w), fois(v, y * w)))), N = norm([d[0], d[1], d[2] + 0.35]); for (const [j, x, y] of [[0, 0, 0], [1, 1, 0], [2, 1, 1], [0, 0, 0], [2, 1, 1], [3, 0, 1]]) this.som(P[j], N, m, col, x + i, y); } }
  /** Change la première coordonnée de surface d'un sommet déjà posé : balancement des voyageurs. */
  balance(i: number, v: number) { this.f[(i * PAS) / 4 + 5] = v; }
  /** Change les coordonnées de surface d'un sommet déjà posé. */
  surface(i: number, u: number, v: number) { const k = (i * PAS) / 4 + 5; this.f[k] = u; this.f[k + 1] = v; }
  get octets() { return new Uint8Array(this.b, 0, this.n * PAS); }
}
