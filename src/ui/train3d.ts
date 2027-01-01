// Trains en volume : chaque caisse est un maillage tiré de la section et du nez du modèle, habillé par trois
// élévations peintes en mètres (flanc, toit, face). Un seul contexte WebGL, dont l'image est reportée sur le canevas du jeu.
import type { CarSpec, Livery, TrainType } from '../core/catalog';
import { part, type Pal, type Part } from './modeles';

export type V3 = [number, number, number];
const cache = new Map<string, string>();
export const rgb = (hex: string): V3 => { const h = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), n = parseInt(h, 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Éclaircit (f>1) ou assombrit (f<1) une couleur hexadécimale. */
export function shade(hex: string, f: number): string {
  const k = hex + f.toFixed(2); let v = cache.get(k); if (v) return v; const q = rgb(hex).map((c) => Math.round(f <= 1 ? c * f : 255 - (255 - c) / f).toString(16).padStart(2, '0'));
  v = '#' + q.join(''); if (cache.size > 6000) cache.clear(); cache.set(k, v); return v;
}

// ───────── Pinceau : une élévation en mètres ─────────
/** Matières : peinture, vitre éclairée la nuit, vitre sombre (cabine), feu, trou. */
export const VITRE = 0.6, SOMBRE = 0.8, FEU = 0.35, TROU = 0;
export class Pen {
  constructor(readonly g: CanvasRenderingContext2D, readonly x0: number, readonly y0: number, readonly k: number, readonly h: number) { }
  X(x: number) { return this.x0 + x * this.k; } Y(z: number) { return this.y0 + (this.h - z) * this.k; }
  private ink(c: string, m: number, how: () => void) { const g = this.g; if (m > 0) { g.fillStyle = c; how(); } if (m < 1) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${1 - m})`; how(); g.globalCompositeOperation = 'source-over'; } }
  /** Rectangle de a à b en longueur et de z0 à z1 en hauteur, coins arrondis de rad. */
  r(a: number, b: number, z0: number, z1: number, c: string, m = 1, rad = 0) { if (b <= a || z1 <= z0) return; const g = this.g, x = this.X(a), y = this.Y(z1), w = (b - a) * this.k, h = (z1 - z0) * this.k; this.ink(c, m, () => { if (!rad) return g.fillRect(x, y, w, h); g.beginPath(); g.roundRect(x, y, w, h, Math.min(rad * this.k, w / 2, h / 2)); g.fill(); }); }
  /** Polygone, aux angles adoucis si rond > 0 (en mètres). */
  p(q: [number, number][], c: string, m = 1, rond = 0) {
    const g = this.g, n = q.length; g.beginPath(); if (!rond) for (const [x, z] of q) g.lineTo(this.X(x), this.Y(z));
    else for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], d = q[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), ld = Math.hypot(d[0] - b[0], d[1] - b[1]), r = Math.min(rond, la / 2, ld / 2); g.lineTo(this.X(b[0] + ((a[0] - b[0]) * r) / la), this.Y(b[1] + ((a[1] - b[1]) * r) / la)); g.quadraticCurveTo(this.X(b[0]), this.Y(b[1]), this.X(b[0] + ((d[0] - b[0]) * r) / ld), this.Y(b[1] + ((d[1] - b[1]) * r) / ld)); }
    g.closePath(); this.ink(c, m, () => g.fill());
  }
  /** Symétrique : le polygone donné pour la moitié droite (v ≥ 0) est complété par son reflet. */
  s(q: [number, number][], c: string, m = 1, rond = 0) { this.p([...q, ...q.slice().reverse().map(([v, z]): [number, number] => [-v, z])], c, m, rond); }
  /** Deux polygones en miroir, de part et d'autre de l'axe. */
  d(q: [number, number][], c: string, m = 1, rond = 0) { this.p(q, c, m, rond); this.p(q.map(([v, z]): [number, number] => [-v, z]), c, m, rond); }
  o(x: number, z: number, rx: number, rz: number, c: string, m = 1) { const g = this.g; g.beginPath(); g.ellipse(this.X(x), this.Y(z), rx * this.k, rz * this.k, 0, 0, 7); this.ink(c, m, () => g.fill()); }
  /** Paire de feux ronds. */
  oo(v: number, z: number, r: number, c: string, m = 1, rz = r) { this.o(v, z, r, rz, c, m); this.o(-v, z, r, rz, c, m); }
  l(q: [number, number][], c: string, w: number) { const g = this.g; g.strokeStyle = c; g.lineWidth = w * this.k; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (const [x, z] of q) g.lineTo(this.X(x), this.Y(z)); g.stroke(); }
  t(s: string, x: number, z: number, size: number, c: string, weight = 700, align: CanvasTextAlign = 'center') { const g = this.g; g.fillStyle = c; g.font = `${weight} ${size * this.k}px "Overpass Variable", sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, this.X(x), this.Y(z)); }
}

// ───────── Maillage ─────────
/** Zones du maillage : caisse, nez, about, sous-caisse ; sinon couleur unie. */
const BODY = 0, NOSE = 0.25, END = 0.5, UNDER = 0.75;
export class Geo {
  v: number[] = [];
  tri(p: V3[], n: V3[], c: number[]) { for (let i = 0; i < 3; i++) this.v.push(...p[i], ...n[i], ...c); }
  quad(a: V3, b: V3, c: V3, d: V3, col: number[], n?: V3[]) { const m = n ?? Array(4).fill(norm(cross(sub(b, a), sub(d, a)))); this.tri([a, b, c], [m[0], m[1], m[2]], col); this.tri([a, c, d], [m[0], m[2], m[3]], col); }
  /** Boîte posée de z0 à z1, dessus rétréci de t mètres. */
  box(u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, hex: string, t = 0) {
    const c = [...rgb(hex).map((q) => q / 255), 1], a = (z: number, i: number): V3[] => [[u0 + i, v0 + i, z], [u1 - i, v0 + i, z], [u1 - i, v1 - i, z], [u0 + i, v1 - i, z]], B = a(z0, 0), H = a(z1, t);
    this.quad(H[0], H[1], H[2], H[3], c, Array(4).fill([0, 0, 1])); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(B[i], B[j], H[j], H[i], c); }
  }
  /** Barre de section carrée entre deux points. */
  bar(a: V3, b: V3, w: number, hex: string) { const c = [...rgb(hex).map((q) => q / 255), 1], d = norm(sub(b, a)), s = norm(Math.abs(d[2]) > 0.9 ? cross(d, [1, 0, 0]) : cross(d, [0, 0, 1])), t = cross(s, d), o = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]): V3 => [0, 1, 2].map((i) => (s[i] * x + t[i] * y) * w * 0.5) as V3); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(add(a, o[i]), add(b, o[i]), add(b, o[j]), add(a, o[j]), c); } }
  /** Disque horizontal. */
  disc(u: number, v: number, z: number, r: number, hex: string, n = 14) { const c = [...rgb(hex).map((q) => q / 255), 1], N: V3 = [0, 0, 1]; for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n; this.tri([[u, v, z], [u + r * Math.cos(a), v + r * Math.sin(a), z], [u + r * Math.cos(b), v + r * Math.sin(b), z]], [N, N, N], c); } }
  /** Cylindre couché le long de la caisse, fonds bombés (citernes). */
  tank(u0: number, u1: number, v: number, z: number, r: number, hex: string, n = 20, bomb = 0.35) {
    const c = [...rgb(hex).map((q) => q / 255), 1], R = [[u0, 0.02], [u0 + bomb * 0.25, 0.72], [u0 + bomb, 1], [u1 - bomb, 1], [u1 - bomb * 0.25, 0.72], [u1, 0.02]], N = R.map(([, f], i): number => (i < 2 ? -1 + f * 0.7 : i > 3 ? 1 - f * 0.7 : 0)), P = (i: number, a: number): V3 => [R[i][0], v + r * R[i][1] * Math.cos(a), z + r * R[i][1] * Math.sin(a)], M = (i: number, a: number): V3 => norm([N[i] * 1.4, Math.cos(a), Math.sin(a)]);
    for (let j = 0; j < n; j++) { const a = (j * 2 * Math.PI) / n, b = ((j + 1) * 2 * Math.PI) / n; for (let i = 0; i < R.length - 1; i++) this.quad(P(i, a), P(i + 1, a), P(i + 1, b), P(i, b), c, [M(i, a), M(i + 1, a), M(i + 1, b), M(i, b)]); }
  }
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Interpolation monotone (Fritsch-Carlson) : pas de bosse entre deux points du profil. */
export function curve(X: number[], Y: number[]): (x: number) => number {
  const n = X.length, d = X.slice(1).map((x, i) => (Y[i + 1] - Y[i]) / (x - X[i])), m = X.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 0; while (x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (x - X[i]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h * m[i + 1]; };
}
/** Adoucit les angles d'une ligne brisée. */
const chaikin = (p: [number, number][], n: number): [number, number][] => { for (; n; n--) { const q: [number, number][] = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = p[i], [c, d] = p[i + 1]; if (i) q.push([a * 0.75 + c * 0.25, b * 0.75 + d * 0.25]); if (i < p.length - 2) q.push([a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]); } q.push(p[p.length - 1]); p = q; } return p; };

/** Caisse vue du nez : u = l/2 à l'avant. `faces` : nez à l'avant, nez à l'arrière. */
function mesh(T: TrainType, c: CarSpec, P: Part, C: Pal, faces: [boolean, boolean]): Geo {
  const G = new Geo(), W = (P.w ?? T.w) / 2, L = c.l / 2, half = P.hard ? P.sec : chaikin(P.sec, 2), low = P.sec[0][1], H = P.sec[P.sec.length - 1][1];
  const prof: [number, number][] = [...half.map(([w, z]): [number, number] => [-w, z]), ...half.slice(0, -1).reverse()], J = prof.length;
  if (P.build) P.build(G, c, C, W); if (P.nobody) return G;
  const ring = (u: number, w: number, top: number, chin: number): V3[] => prof.map(([a, z]): V3 => [u, a * W * w, chin + ((z - low) / (H - low)) * (top - chin)]);
  const N = P.nose ?? [[0, H, low, 1], [0.01, H, low, 1]], X = N.map((q) => q[0]), nl = X[X.length - 1], top = curve(X, N.map((q) => q[1])), chin = curve(X, N.map((q) => q[2])), wid = curve(X, N.map((q) => q[3]));
  const at = P.hard ? X : Array.from({ length: 22 }, (_, i) => nl * (i / 21) ** 1.6), rings: { r: V3[]; z: number }[] = [];
  if (faces[1]) for (const x of at) rings.push({ r: ring(-L + x, wid(x), top(x), chin(x)), z: NOSE }); else rings.push({ r: ring(-L, 1, H, low), z: BODY });
  if (!faces[0] || nl < L) rings.push({ r: ring(0, 1, H, low), z: BODY });
  if (faces[0]) for (const x of at.slice().reverse()) rings.push({ r: ring(L - x, wid(x), top(x), chin(x)), z: NOSE }); else rings.push({ r: ring(L, 1, H, low), z: BODY });
  const n = rings.map(({ r }, i) => r.map((p, j): V3 => { const a = rings[Math.max(0, i - 1)].r[j], b = rings[Math.min(rings.length - 1, i + 1)].r[j], e = r[Math.max(0, j - 1)], f = r[Math.min(J - 1, j + 1)]; void p; return norm(cross(sub(b, a), sub(f, e))); }));
  const sgn = n[0][J >> 1][2] < 0 ? -1 : 1; if (sgn < 0) for (const q of n) for (const v of q) { v[0] *= -1; v[1] *= -1; v[2] *= -1; }
  for (let i = 0; i < rings.length - 1; i++) { const A = rings[i], B = rings[i + 1], z = A.z === NOSE && B.z === NOSE ? NOSE : A.z === NOSE || B.z === NOSE ? NOSE : BODY; for (let j = 0; j < J - 1; j++) { let m: V3[] | undefined = [n[i][j], n[i + 1][j], n[i + 1][j + 1], n[i][j + 1]]; if (P.hard) { let f = norm(cross(sub(B.r[j], A.r[j]), sub(A.r[j + 1], A.r[j]))); if (f[2] < -0.02 || (Math.abs(f[2]) < 0.02 && f[1] * (A.r[j][1] + A.r[j + 1][1]) < 0)) f = [-f[0], -f[1], -f[2]]; m = [f, f, f, f]; } G.quad(A.r[j], B.r[j], B.r[j + 1], A.r[j + 1], [z, 0, 0, 0], m); } }
  // abouts : face avant ou paroi d'intercirculation
  for (const [k, f] of [[0, -1], [rings.length - 1, 1]] as const) { const r = rings[k].r, z = rings[k].z === NOSE ? NOSE : END, m: V3 = [f, 0, 0]; for (let j = 0; j < J >> 1; j++) G.quad(r[j], r[j + 1], r[J - 2 - j], r[J - 1 - j], [z, 0, 0, 0], [m, m, m, m]); }
  // sous-caisse en retrait : bogies et coffres peints sur le flanc
  const w = W - 0.22; for (const s of [-1, 1]) { const m: V3 = [0, s, 0], a = L - (faces[1] ? 0.8 : 0.05), b = L - (faces[0] ? 0.8 : 0.05); G.quad([-a, s * w, 0], [b, s * w, 0], [b, s * w, low + 0.35], [-a, s * w, low + 0.35], [UNDER, 0, 0, 0], [m, m, m, m]); }
  G.box(-L + 0.6, L - 0.6, -w + 0.5, w - 0.5, 0.25, low + 0.3, '#24282b');
  // soufflets : la moitié de l'intervalle de chaque côté
  const gap = T.look.gap; if (gap > 0.05 && !P.nogang) for (const [f, on] of [[1, !faces[0]], [-1, !faces[1]]] as const) if (on) { const bw = W * (P.gang ?? 0.8), z1 = H - (H - low) * 0.1; for (let i = 0; i < 3; i++) { const a = L + (gap * 0.56 * i) / 3, b = L + (gap * 0.56 * (i + 0.8)) / 3; G.box(Math.min(f * a, f * b), Math.max(f * a, f * b), -bw, bw, low, z1, i % 2 ? '#3d4348' : '#2b3034'); } }
  roof(G, c, P, C, H, W, L, faces, nl); return G;
}
/** Équipements de toiture : climatisations, coffres, pantographes. */
function roof(G: Geo, c: CarSpec, P: Part, C: Pal, H: number, W: number, L: number, faces: [boolean, boolean], nl: number) {
  const R = c.r ?? [], n = R.length, z = H - 0.06, a = -L + (faces[1] ? nl + 0.3 : 0.9), b = L - (faces[0] ? nl + 0.3 : 0.9), col = C.roof, st = (b - a) / Math.max(1, n);
  R.forEach((e, i) => {
    const m = a + st * (i + 0.5), s = Math.min(st * 0.42, e === 'long' ? 9 : e === 'pan' ? 1.5 : 1.7), h = P.eq ?? 0.26;
    if (e === 'clim') { G.box(m - s, m + s, -W * 0.62, W * 0.62, z, z + h, shade(col, 0.93), 0.09); for (const x of [-0.5, 0.5]) { G.disc(m + x * s, 0, z + h + 0.01, Math.min(0.42, s * 0.36), shade(col, 0.42)); G.disc(m + x * s, 0, z + h + 0.02, Math.min(0.14, s * 0.12), shade(col, 0.72)); } }
    else if (e === 'box') { G.box(m - s, m + s, -W * 0.56, W * 0.56, z, z + h * 0.85, shade(col, 0.8), 0.06); G.box(m - s * 0.7, m - s * 0.1, -W * 0.36, W * 0.36, z + h * 0.8, z + h, shade(col, 0.66), 0.03); }
    else if (e === 'long') { G.box(m - s, m + s, -W * 0.64, W * 0.64, z, z + h * 0.9, shade(col, 0.9), 0.1); for (let x = m - s + 0.9; x < m + s - 0.6; x += 1.5) G.box(x, x + 0.9, -W * 0.4, W * 0.4, z + h * 0.88, z + h * 0.92, shade(col, 0.5)); }
    else if (e === 'pan') panto(G, m, z, P.wire ?? 5.35);
  });
}
/** Pantographe à bras unique, levé jusqu'à la caténaire. */
export function panto(G: Geo, u: number, z: number, top: number, col = '#3c444a') {
  G.box(u - 0.95, u + 0.95, -0.62, 0.62, z, z + 0.09, '#5d666c'); for (const [x, y] of [[-0.8, -0.55], [-0.8, 0.55], [0.8, -0.55], [0.8, 0.55]]) G.box(u + x - 0.09, u + x + 0.09, y - 0.09, y + 0.09, z + 0.05, z + 0.24, '#8d5a3a');
  const b = z + 0.24, k = b + (top - b) * 0.46, w = 0.8; G.bar([u - 0.8, 0, b], [u + 0.95, 0, k], 0.12, col); G.bar([u - 0.55, 0, b - 0.02], [u + 0.95, 0, k - 0.1], 0.05, col); G.bar([u + 0.95, 0, k], [u - 0.25, 0, top - 0.04], 0.08, col);
  for (const x of [-0.42, -0.08]) { G.bar([u + x, -w * 0.72, top], [u + x, w * 0.72, top], 0.06, '#23282c'); for (const s of [-1, 1]) G.bar([u + x, s * w * 0.72, top], [u + x, s * w, top - 0.2], 0.05, col); }
}

// ───────── Planche peinte d'un modèle ─────────
interface Row { side: number[]; top: number[]; front: number[]; end: number[]; vao: WebGLVertexArrayObject; n: number }
interface Sheet { tex: WebGLTexture; rows: Row[]; at: number }
const PX = 32, PAD = 4;
/** Livrée appliquée à une partie du modèle : les vraies couleurs, sauf celles que la compagnie a choisies. */
export const colors = (P: Part, liv: Livery | null): Pal => { const C = { ...P.pal, ...(liv ? { body: liv.body, door: liv.door, band: liv.band, roof: liv.roof } : null) } as Pal; if (liv && P.pal.low === P.pal.body) C.low = C.body; return C; };
/** Nez de la caisse i : [vers l'avant de la caisse, vers l'arrière]. Les caisses de queue sont retournées. */
export function facing(T: TrainType, i: number): { f: [boolean, boolean]; rev: boolean } {
  const C = T.look.cars, k = C[i].k, n = C.length; if (k === 'loco') return { f: [true, true], rev: false }; if (k !== 'cab' && k !== 'pow') return { f: [false, false], rev: false };
  if (n === 1) return { f: [true, true], rev: false }; if (C.every((q) => q.k === 'cab')) return { f: [true, false], rev: i % 2 === 1 }; return { f: [true, false], rev: i >= n / 2 };
}
let GL: WebGL2RenderingContext | null | undefined, cv: HTMLCanvasElement, prog: WebGLProgram, U: Record<string, WebGLUniformLocation | null>, ani: any, clock = 0; const sheets = new Map<string, Sheet>();
const VS = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 c;uniform mat4 M;uniform vec2 R;uniform float I;out vec3 P,N,W;out vec4 C;
void main(){P=p;N=n;W=vec3(n.x*R.x-n.y*R.y,n.x*R.y+n.y*R.x,n.z);C=c;gl_Position=M*vec4(p+n*I,1.);}`;
const FS = `#version 300 es
precision highp float;in vec3 P,N,W;in vec4 C;uniform sampler2D T;uniform vec4 S,U,F,E,K,B;uniform vec3 L,V;uniform float night,al;out vec4 o;
void main(){
  if(K.a>0.){o=K;return;}
  vec3 n=normalize(N),w=normalize(W);vec4 t=vec4(C.rgb,1.);
  vec2 a=vec2(S.x-P.x*S.z,S.y-P.z*S.w),b=vec2(U.x-P.x*U.z,U.y+P.y*U.w),f=vec2(F.x+P.y*F.z,F.y-P.z*F.w),e=vec2(E.x+P.y*E.z,E.y-P.z*E.w);
  vec2 ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b),fx=dFdx(f),fy=dFdy(f),ex=dFdx(e),ey=dFdy(e);
  if(C.a<.5){float z=C.r;
    if(z>.7){t=textureGrad(T,a,ax,ay);if(t.a<.5)discard;t.a=1.;}
    else if(z>.4)t=textureGrad(T,e,ex,ey);
    else if(z>.2&&((abs(n.x)>.3&&abs(n.x)>abs(n.y)*.8)||(n.z>.6&&abs(n.x)>.12&&abs(n.x)>abs(n.y)*.35)))t=textureGrad(T,f,fx,fy);
    else if(n.z>.74&&z<.2)t=textureGrad(T,b,bx,by);
    else t=textureGrad(T,a,ax,ay);}
  if(B.a>0.&&C.a<.5&&C.r<.2&&n.z>.7&&abs(P.y)>B.a*.6&&abs(P.y)<B.a*.8)t=vec4(B.rgb,1.);
  float gl=smoothstep(.96,.84,t.a),li=smoothstep(.72,.62,t.a),fe=smoothstep(.5,.4,t.a);
  float d=max(dot(w,L),0.),sky=.5+.5*w.z;vec3 r=reflect(-V,w);
  float lum=.56+.18*sky+.4*d;lum*=mix(.62,1.,smoothstep(0.,1.1,P.z));
  vec3 q=t.rgb*lum;float fr=pow(1.-max(dot(w,V),0.),3.);
  vec3 env=mix(vec3(.2,.22,.24),mix(vec3(.78,.86,.93),vec3(.52,.68,.86),clamp(r.z,0.,1.)),smoothstep(-.15,.25,r.z));
  q=mix(q,q*.72+env*(.2+.5*fr),gl*(1.-fe));q+=(1.-gl)*(pow(max(dot(r,L),0.),22.)*.2+env*fr*.1);
  q=mix(q,q*vec3(.36,.4,.5),night);q=mix(q,vec3(1.,.86,.58)*(.72+.3*fract(sin(floor(P.x*.8))*43.7)),li*(1.-fe)*night*.92);q=mix(q,mix(t.rgb*.95,vec3(1.,.97,.88),night*.4),fe);
  o=vec4(q*al,al);}`;
function init(): WebGL2RenderingContext | null {
  if (GL !== undefined) return GL; cv = document.createElement('canvas'); GL = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, depth: true }); if (!GL) return GL; const g = GL;
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); GL = undefined; sheets.clear(); });
  const sh = (t: number, s: string) => { const q = g.createShader(t)!; g.shaderSource(q, s); g.compileShader(q); if (!g.getShaderParameter(q, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(q) ?? 'shader'); return q; };
  prog = g.createProgram()!; g.attachShader(prog, sh(g.VERTEX_SHADER, VS)); g.attachShader(prog, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(prog); if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(prog) ?? 'programme');
  U = Object.fromEntries(['M', 'R', 'I', 'T', 'S', 'U', 'F', 'E', 'K', 'B', 'L', 'V', 'night', 'al'].map((k) => [k, g.getUniformLocation(prog, k)])); ani = g.getExtension('EXT_texture_filter_anisotropic'); return g;
}
function upload(g: WebGL2RenderingContext, G: Geo): [WebGLVertexArrayObject, number] { const vao = g.createVertexArray()!, b = g.createBuffer(); g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(G.v), g.STATIC_DRAW); for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 40, o); } g.bindVertexArray(null); return [vao, G.v.length / 10]; }
/** Maillages et peinture d'un modèle, prêts pour le décor en trois dimensions qui partage ce contexte. */
export const planche = (T: TrainType, liv: Livery | null) => sheet(T, liv);
/** Contexte commun aux trains et au décor ; `place` garantit la taille de l'image, `rendre` la reporte sur un canevas. */
export function atelier() { const g = init(); return g ? { g, cv, place: fit, rendre: (c: CanvasRenderingContext2D, W: number, H: number, w: number, h: number) => c.drawImage(cv, 0, 0, W, H, 0, 0, w, h) } : null; }
function sheet(T: TrainType, liv: Livery | null): Sheet {
  const key = T.id + (liv ? `|${liv.body}${liv.door}${liv.band}${liv.roof}` : ''), had = sheets.get(key); if (had) { had.at = ++clock; return had; }
  const g = GL!, uniq: { key: string; c: CarSpec; P: Part; f: [boolean, boolean] }[] = [], map = T.look.cars.map((c, i) => { const f = facing(T, i).f, k = JSON.stringify([c, f]); let j = uniq.findIndex((q) => q.key === k); if (j < 0) { uniq.push({ key: k, c, P: part(T.id, c), f }); j = uniq.length - 1; } return j; });
  // disposition : flanc et toit de chaque caisse l'un sous l'autre, puis les faces
  const parts = [...new Set(uniq.map((q) => q.P))], Hm = 5.2, W = Math.max(512, Math.ceil(Math.max(...uniq.map((q) => q.c.l)) * PX) + 2 * PAD), hs = Math.ceil(Hm * PX), ht = Math.ceil(3.4 * PX), fk = PX * 1.8, fw = Math.ceil(3.5 * fk), fh = Math.ceil(Hm * fk), per = Math.max(1, Math.floor(W / (fw + PAD))), H = uniq.length * (hs + ht + 2 * PAD) + Math.ceil((parts.length * 2) / per) * (fh + PAD) + PAD;
  const el = document.createElement('canvas'); el.width = W; el.height = H; const x = el.getContext('2d', { willReadFrequently: true })!, rows: Row[] = [], faces = new Map<Part, number[][]>(); let y = PAD, col = 0; const clip = (a: number, b: number, w: number, h: number, f: () => void) => { x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); f(); x.restore(); };
  const boxes = uniq.map(({ c, P }) => {
    const C = colors(P, liv), l = c.l, side = new Pen(x, PAD, y, PX, Hm), ty = y + hs + PAD, top = new Pen(x, PAD, ty, PX, 1.7), lp = l * PX;
    clip(0, y - PAD / 2, W, hs + PAD, () => { P.side(side, c, C, T); }); clip(0, ty - PAD / 2, W, ht + PAD, () => { top.r(-0.2, l + 0.2, -1.9, 1.9, C.roof); top.g.fillStyle = 'rgba(20,28,34,.13)'; for (let u = 1.6; u < l; u += 1.6) top.g.fillRect(top.X(u), ty, 1.4, ht); for (const v of [-0.95, 0.95]) top.g.fillRect(PAD, top.Y(v), lp, 1.6); P.top?.(top, c, C, T); });
    const q = { side: [(PAD + (l / 2) * PX) / W, (y + Hm * PX) / H, PX / W, PX / H], top: [(PAD + (l / 2) * PX) / W, (ty + 1.7 * PX) / H, PX / W, PX / H] }; y = ty + ht + PAD; return q;
  });
  for (const P of parts) { const C = colors(P, liv), r: number[][] = []; for (const w of ['front', 'end'] as const) { if (col === per) { col = 0; y += fh + PAD; } const X0 = col * (fw + PAD); clip(X0, y, fw, fh, () => { const p = new Pen(x, X0 + fw / 2, y, fk, Hm); if (w === 'front') P.front?.(p, C, T); else { p.r(-1.8, 1.8, 0, Hm, shade(C.body, 0.8)); p.r(-0.62, 0.62, 0.6, 3, '#2b3034', 1, 0.06); p.r(-0.42, 0.42, 1, 2.85, '#8a939a', 1, 0.05); p.r(-0.26, 0.26, 1.7, 2.7, '#1c252c', SOMBRE, 0.05); P.end?.(p, C, T); } }); r.push([(X0 + fw / 2) / W, (y + Hm * fk) / H, fk / W, fk / H]); col++; } faces.set(P, r); }
  uniq.forEach(({ c, P, f }, i) => { const [vao, n] = upload(g, mesh(T, c, P, colors(P, liv), f)), F = faces.get(P)!; rows.push({ side: boxes[i].side, top: boxes[i].top, front: F[0], end: F[1], vao, n }); });
  const tex = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, tex); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, el); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, 4); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); if (ani) g.texParameterf(g.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  if (sheets.size > 40) { const [k, old] = [...sheets].sort((a, b) => a[1].at - b[1].at)[0]; g.deleteTexture(old.tex); for (const r of old.rows) g.deleteVertexArray(r.vao); sheets.delete(k); }
  const s = { tex, rows: map.map((i) => rows[i]), at: ++clock }; sheets.set(key, s); return s;
}

// ───────── Rendu ─────────
/** Une caisse à dessiner ; m : matrice du repère de la caisse (mètres) vers l'écran, r : cap pour l'éclairage. */
interface Item { T: TrainType; i: number; liv: Livery | null; m: number[]; r: [number, number]; al: number; sel: boolean; col?: string }
let stock: Geo | null = null, bed: [WebGLVertexArrayObject, number] | null = null;
function render(items: Item[], W: number, H: number, night: number, V: V3, L: V3, clear = true, ground?: number[]) {
  const g = GL!; g.viewport(0, cv.height - H, W, H); g.enable(g.SCISSOR_TEST); g.scissor(0, cv.height - H, W, H); if (clear) { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); } g.enable(g.DEPTH_TEST); g.disable(g.BLEND); g.disable(g.CULL_FACE); g.useProgram(prog); g.uniform3fv(U.L, norm(L)); g.uniform3fv(U.V, norm(V)); g.uniform1f(U.night, night); g.uniform1i(U.T, 0); g.activeTexture(g.TEXTURE0);
  const S = items.map((q) => sheet(q.T, q.liv)); // les planches se préparent avant le premier tracé
  if (ground) { if (!bed) { stock = new Geo(); ballast(stock); bed = upload(g, stock); } g.uniformMatrix4fv(U.M, false, ground); g.uniform2f(U.R, 1, 0); g.uniform1f(U.I, 0); g.uniform1f(U.al, 1); g.uniform4f(U.K, 0, 0, 0, 0); g.bindVertexArray(bed[0]); g.drawArrays(g.TRIANGLES, 0, bed[1]); }
  const go = (q: Item, i: number, halo: boolean) => { const r = S[i].rows[q.i]; g.bindTexture(g.TEXTURE_2D, S[i].tex); g.uniformMatrix4fv(U.M, false, q.m); g.uniform2f(U.R, q.r[0], q.r[1]); g.uniform1f(U.I, halo ? 0.32 : 0); g.uniform1f(U.al, q.al); g.uniform4f(U.K, 1, 0.76, 0.2, halo ? 1 : 0); if (q.col) { const [R, V, b] = rgb(q.col); g.uniform4f(U.B, R / 255, V / 255, b / 255, q.T.w / 2); } else g.uniform4f(U.B, 0, 0, 0, 0); g.uniform4fv(U.S, r.side); g.uniform4fv(U.U, r.top); g.uniform4fv(U.F, r.front); g.uniform4fv(U.E, r.end); g.bindVertexArray(r.vao); g.drawArrays(g.TRIANGLES, 0, r.n); };
  if (items.some((q) => q.sel)) { g.depthMask(false); items.forEach((q, i) => q.sel && go(q, i, true)); g.depthMask(true); } items.forEach((q, i) => go(q, i, false)); g.bindVertexArray(null); g.disable(g.SCISSOR_TEST);
}
/** Ballast, traverses et rails sous les portraits. */
function ballast(G: Geo) { G.box(-150, 60, -2.1, 2.1, -0.75, -0.32, '#a79c8b', 0.35); for (let u = -149; u < 59; u += 0.6) G.box(u, u + 0.26, -1.25, 1.25, -0.34, -0.18, '#8b857a'); for (const s of [-1, 1]) { G.box(-150, 60, s * 0.7525 - 0.04, s * 0.7525 + 0.04, -0.18, 0, '#7e8387'); G.box(-150, 60, s * 0.7525 - 0.035, s * 0.7525 + 0.035, -0.02, 0.002, '#cfd5d8'); } }
function fit(W: number, H: number) { if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); } }

/** x, y : centre au sol en pixels ; a : cap à l'écran (y vers le bas) ; len, w : longueur et largeur en pixels. */
export interface Car { x: number; y: number; a: number; len: number; w: number; tun: boolean; i: number; T: TrainType; liv: Livery | null; sel: boolean; col?: string }
const VERT = 0.72; // raccourci vertical de la projection
let fine = 1, cost = 0; // sans carte graphique, la finesse baisse pour garder une image fluide
/** Dessine les caisses proches sur le canevas du jeu. Faux si le volume est impossible sur cette machine. */
export function drawCars(c: CanvasRenderingContext2D, cars: Car[], w: number, h: number, dpr: number, night: number): boolean {
  if (!cars.length) return true; if (!init()) return false; const t0 = performance.now(), W = Math.round(w * dpr * fine), H = Math.round(h * dpr * fine); fit(W, H);
  const items = cars.map((q): Item => {
    const s = q.T.look.cars[q.i], rev = facing(q.T, q.i).rev, a = q.a + (rev ? Math.PI : 0), ca = Math.cos(a), sa = Math.sin(a), ku = q.len / s.l, kv = q.w / q.T.w, kz = kv * VERT, X = 2 / w, Y = -2 / h; // profondeur : le plus haut est le plus proche
    return { T: q.T, i: q.i, liv: q.liv, sel: q.sel, col: q.col, al: q.tun ? 0.35 : 1, r: [ca, sa], m: [ku * ca * X, ku * sa * Y, 0, 0, -kv * sa * X, kv * ca * Y, 0, 0, 0, -kz * Y, -0.1, 0, q.x * X - 1, q.y * Y + 1, 0.5, 1] };
  });
  // ombre portée
  c.fillStyle = `rgba(20,28,36,${0.26 * (1 - night * 0.6)})`; for (const q of cars) if (!q.tun) { const ca = Math.cos(q.a), sa = Math.sin(q.a), l = q.len / 2, v = q.w / 2, d = (q.w / q.T.w) * q.T.look.h * 0.36; c.beginPath(); for (const [x, y] of [[l, -v * 0.7], [l, v * 0.7], [l - v, v], [-l, v], [-l, -v], [l - v, -v]]) c.lineTo(q.x + x * ca - y * sa + d, q.y + x * sa + y * ca + d * 0.3); c.closePath(); c.fill(); }
  render(items, W, H, night, [0, VERT, 1], [-0.5, 0.2, 0.85]); c.drawImage(cv, 0, 0, W, H, 0, 0, w, h); cost += (Math.min(200, performance.now() - t0) - cost) * 0.04; if (cost > 24 && fine > 0.45) { fine *= 0.7; cost = 0; } return true;
}
/** Caméra des portraits : azimut et site en radians, visée en mètres, champ. */
function camera(az: number, el: number, dist: number, aim: V3, fov: number, asp: number, shift: [number, number] = [0, 0]): { m: number[]; v: V3 } {
  const v: V3 = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], e = add(aim, [v[0] * dist, v[1] * dist, v[2] * dist]), r = norm(cross([0, 0, 1], v)), u = cross(v, r), f = 1 / Math.tan(fov / 2), n = 2, F = 400, t = [-dot(r, e), -dot(u, e), -dot(v, e)];
  const P = [f / asp, f, (F + n) / (n - F), (2 * F * n) / (n - F)], m: number[] = []; for (let i = 0; i < 4; i++) { const a = i < 3 ? r[i] : t[0], b = i < 3 ? u[i] : t[1], c = i < 3 ? v[i] : t[2]; m.push(a * P[0] - c * shift[0], b * P[1] - c * shift[1], c * P[2] + (i === 3 ? P[3] : 0), -c); } return { m, v };
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (m: number[], u: number, flip: boolean): number[] => { const s = flip ? -1 : 1, o = m.slice(); for (let i = 0; i < 4; i++) { o[i] = m[i] * s; o[4 + i] = m[4 + i] * s; o[12 + i] = m[i] * u + m[12 + i]; } return o; };
function consist(T: TrainType, liv: Livery | null, m: number[], nose: number, max = 99): Item[] { let u = nose; const out: Item[] = []; T.look.cars.forEach((c, i) => { if (i >= max) return; const { rev } = facing(T, i); out.push({ T, i, liv, m: mul(m, u - c.l / 2, rev), r: [rev ? -1 : 1, 0], al: 1, sel: false }); u -= c.l + T.look.gap; }); return out; }
/** Portrait de trois quarts, sur sa voie : az fait tourner la caméra autour du nez. */
export function hero(el: HTMLCanvasElement, T: TrainType, liv: Livery | null, w: number, h: number, az = 0.62, night = 0) {
  const d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d), c = el.getContext('2d')!; el.width = W; el.height = H; if (!init()) return; fit(W, H);
  const cam = camera(az, T.fret ? 0.26 : 0.2, T.fret ? 40 : 21, [T.fret ? -13 : -3.2, 0, T.look.h * 0.46], 0.42, w / h, [0, 0]); render(consist(T, liv, cam.m, 0), W, H, night, cam.v, [0.55, 0.5, 0.75], true, cam.m); c.drawImage(cv, 0, 0, W, H, 0, 0, W, H);
}
/** Rame entière vue de côté, l'avant à droite. */
export function strip(el: HTMLCanvasElement, T: TrainType, liv: Livery | null, w: number, h: number, night = 0) {
  const d = Math.min(2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d), c = el.getContext('2d')!; el.width = W; el.height = H; if (!init()) return; fit(W, H); side(T, liv, W, H, d, night, null); c.drawImage(cv, 0, 0, W, H, 0, 0, W, H);
}
/** Vue de côté, légèrement plongeante ; nose : abscisse du nez en pixels, sinon la rame est centrée. */
function side(T: TrainType, liv: Livery | null, W: number, H: number, d: number, night: number, nose: number | null, scale?: number, base?: number) {
  const full = T.look.cars.reduce((a, c) => a + c.l + T.look.gap, 0) - T.look.gap, el = 0.16, tall = (T.look.h + 1.2) * Math.cos(el) + T.w * Math.sin(el), k = scale ?? Math.max((H / tall) * 0.34, Math.min(H / tall, (W * 0.97) / full)), x = nose ?? (full * k <= W ? (W + full * k) / 2 : W - 5 * d), y = base ?? H * 0.5 + ((T.look.h * Math.cos(el)) / 2) * k, X = 2 / W, Y = 2 / H;
  const m = [k * X, 0, 0, 0, 0, -k * Math.sin(el) * Y, -0.02, 0, 0, k * Math.cos(el) * Y, -0.002, 0, x * X - 1, 1 - y * Y, 0, 1]; render(consist(T, liv, m, 0), W, H, night, [0, Math.cos(el), Math.sin(el)], [0.35, 0.5, 0.8]);
}
/** Rame en marche sur l'écran de chargement : nez à x pixels, rail à y, k pixels par mètre. */
export function passing(c: CanvasRenderingContext2D, T: TrainType, x: number, y: number, k: number, w: number, h: number, dpr: number) { if (!init()) return; const W = Math.round(w * dpr), H = Math.round(h * dpr); fit(W, H); side(T, null, W, H, dpr, 0.75, x * dpr, k * dpr, y * dpr); c.drawImage(cv, 0, 0, W, H, 0, 0, w, h); }

/** Longueurs des caisses à l'écran, de l'avant vers l'arrière ; k : pixels par mètre. */
export function pose(T: TrainType, k: number): { w: number; real: boolean; cars: { i: number; len: number }[]; gap: number; total: number } {
  const C = T.look.cars, w = Math.max(T.w * k, k < 0.5 ? Math.min(9.5, 5 + k * 14) : 10.2 - k * 1.4), n = k < 0.09 ? 2 : k < 0.2 ? 3 : k < 0.45 ? 5 : 99;
  if (n < C.length) { const len = Math.max((T.len / n) * k, w * 2.3), gap = w * 0.1, ix = Array.from({ length: n }, (_, i) => (i === n - 1 ? C.length - 1 : i ? Math.min(C.length - 2, i) : 0)); return { w, real: false, cars: ix.map((i) => ({ i, len })), gap, total: n * (len + gap) }; }
  const f = Math.max(1, (w * 1.9 * C.length) / (T.len * k)), gap = T.look.gap * k * f; return { w, real: f < 1.02, cars: C.map((c, i) => ({ i, len: c.l * k * f })), gap, total: C.reduce((a, c) => a + c.l * k * f + gap, 0) };
}
/** Vue lointaine : un simple volume à la couleur de la ligne. */
export function drawFar(g: CanvasRenderingContext2D, c: Car, livery: string) {
  const L = c.len / 2, W = c.w / 2, H = c.T.look.h * (c.w / c.T.w) * VERT * 0.8, ca = Math.cos(c.a), sa = Math.sin(c.a), P = (u: number, v: number): [number, number] => [c.x + u * ca - v * sa, c.y + u * sa + v * ca], fill = (q: [number, number][], col: string) => { g.fillStyle = col; g.beginPath(); for (const [x, y] of q) g.lineTo(x, y); g.closePath(); g.fill(); };
  if (c.tun) g.globalAlpha = 0.35; const r = [P(L, -W), P(L, W), P(-L, W), P(-L, -W)]; if (c.sel) { g.lineWidth = 6; g.strokeStyle = '#ffc233'; g.beginPath(); for (const [x, y] of r) g.lineTo(x, y - H * 0.5); g.closePath(); g.stroke(); }
  fill(r, shade(livery, 0.55)); const t = r.map(([x, y]): [number, number] => [x, y - H]), s = ca > 0 ? [r[1], r[2]] : [r[3], r[0]]; fill([s[0], s[1], [s[1][0], s[1][1] - H], [s[0][0], s[0][1] - H]], shade(livery, 0.72)); fill(t, shade(livery, 1.15)); g.lineWidth = 1; g.strokeStyle = '#fff'; g.beginPath(); for (const [x, y] of t) g.lineTo(x, y); g.closePath(); g.stroke(); g.globalAlpha = 1;
}
