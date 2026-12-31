// Trains en volume : chaque caisse est un solide à facettes, projeté vers le haut de l'écran.
// Les dimensions, les portes et le profil du nez viennent du catalogue (`look`).
import type { CarSpec, Look, TrainType } from '../core/catalog';

const cache = new Map<string, string>();
/** Éclaircit (f>1) ou assombrit (f<1) une couleur hexadécimale. */
export function shade(hex: string, f: number): string {
  const k = hex + f.toFixed(2); let v = cache.get(k); if (v) return v;
  const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16), g = (c: number) => Math.round(f <= 1 ? c * f : 255 - (255 - c) / f);
  v = `rgb(${g(n >> 16)},${g((n >> 8) & 255)},${g(n & 255)})`; if (cache.size > 6000) cache.clear(); cache.set(k, v); return v;
}
/** x,y : centre au sol en pixels ; a : cap écran (y vers le bas) ; len, w : longueur et largeur en pixels ; gap : intervalle avant la caisse voisine. */
export interface Car { x: number; y: number; a: number; len: number; w: number; first: boolean; last: boolean; tun: boolean; i: number; gap: number }
const VERT = 0.72; // raccourci vertical de la projection
// Profil des nez : [recul depuis la pointe, demi-largeur, hauteur], en parts du nez et de la caisse.
const NOSE: Record<Look['nose']['t'], { s: [number, number, number][]; glass: number }> = {
  plat: { s: [[0, 0.9, 0.93], [0.4, 0.98, 0.99], [1, 1, 1]], glass: -1 },
  rond: { s: [[0, 0.6, 0.46], [0.13, 0.8, 0.6], [0.5, 0.95, 0.93], [1, 1, 1]], glass: 1 },
  incline: { s: [[0, 0.74, 0.4], [0.1, 0.86, 0.5], [0.72, 0.97, 0.97], [1, 1, 1]], glass: 1 },
  fusee: { s: [[0, 0.26, 0.19], [0.1, 0.5, 0.34], [0.36, 0.78, 0.52], [0.56, 0.9, 0.64], [0.8, 0.98, 0.97], [1, 1, 1]], glass: 3 },
};
const faces = (k: CarSpec['k'], i: number, n: number, all: boolean): [boolean, boolean] => (k === 'loco' ? [true, true] : k !== 'cab' && k !== 'pow' ? [false, false] : n === 1 ? [true, true] : all ? [i % 2 === 0, i % 2 === 1] : [i === 0, i === n - 1]);

export function drawCar(g: CanvasRenderingContext2D, c: Car, T: TrainType, livery: string, sel: boolean, night = 0) {
  const K = T.look, spec = K.cars[c.i], L = c.len / 2, W = c.w / 2, sv = c.w / T.w, su = c.len / spec.l, H = K.h * sv * VERT, ca = Math.cos(c.a), sa = Math.sin(c.a), dim = 1 - 0.42 * night;
  const P = (u: number, v: number, z = 0): [number, number] => [c.x + u * ca - v * sa, c.y + u * sa + v * ca - z * H], fill = (q: [number, number][], col: string) => { g.fillStyle = col; g.beginPath(); for (const [x, y] of q) g.lineTo(x, y); g.closePath(); g.fill(); };
  const col = (h: string, f: number) => shade(h, f <= 1 ? f * dim : dim < 0.99 ? dim : f), glow = night > 0.25 ? '#ffdf9a' : '';
  if (c.tun) g.globalAlpha = 0.35;
  if (c.w < 6.5) { // vue lointaine : un simple volume à la couleur de la ligne
    const h = 0.8, r: [number, number][] = [P(L, -W), P(L, W), P(-L, W), P(-L, -W)]; if (sel) { g.lineWidth = 6; g.strokeStyle = '#ffc233'; g.beginPath(); for (const [x, y] of r) g.lineTo(x, y - H * h * 0.5); g.closePath(); g.stroke(); }
    fill(r, shade(livery, 0.55)); const t = r.map(([x, y]): [number, number] => [x, y - H * h]); const s = ca > 0 ? [r[1], r[2]] : [r[3], r[0]]; fill([s[0], s[1], [s[1][0], s[1][1] - H * h], [s[0][0], s[0][1] - H * h]], shade(livery, 0.72)); fill(t, shade(livery, 1.15)); g.lineWidth = 1; g.strokeStyle = '#fff'; g.beginPath(); for (const [x, y] of t) g.lineTo(x, y); g.closePath(); g.stroke(); g.globalAlpha = 1; return;
  }
  const [nf, nr] = faces(spec.k, c.i, K.cars.length, K.cars.length > 1 && K.cars.every((q) => q.k === 'cab')), N = NOSE[K.nose.t], nl = Math.min(K.nose.l * su, c.len * (nf && nr ? 0.42 : 0.6)), far = c.w > 13, close = c.w > 22;
  // sections de l'arrière vers l'avant : [u, demi-largeur, hauteur, facette vitrée ?]
  type S = [number, number, number]; const sec: S[] = [], zone: number[] = []; // zone : 0 caisse, 1 nez, 2 pare-brise
  if (nr) N.s.forEach(([b, w, h], i) => { sec.push([-L + b * nl, w, h]); if (i < N.s.length - 1) zone.push(i === N.glass ? 2 : 1); }); else sec.push([-L, 1, 1]);
  zone.push(0); if (nf) for (let i = N.s.length - 1; i >= 0; i--) { const [b, w, h] = N.s[i]; sec.push([L - b * nl, w, h]); if (i) zone.push(i - 1 === N.glass ? 2 : 1); } else sec.push([L, 1, 1]);
  const ring = ([u, w, h]: S): [number, number][] => { const e = W * w, r = e * 0.8, s = h * 0.89; return [P(u, -e), P(u, -e, s), P(u, -r, h), P(u, r, h), P(u, e, s), P(u, e)]; };
  const R = sec.map(ring), area = (q: [number, number][]) => { let a = 0; for (let i = 0; i < q.length; i++) { const [x, y] = q[i], [X, Y] = q[(i + 1) % q.length]; a += x * Y - X * y; } return a; };
  if (!c.tun) { const o = [...R.map((r) => r[0]), ...R.map((r) => r[5]).reverse()], d = H * 0.5; g.fillStyle = `rgba(20,28,36,${0.24 * (1 - night * 0.6)})`; g.beginPath(); for (const [x, y] of o) g.lineTo(x + d, y + d * 0.3); g.closePath(); g.fill(); }
  if (sel) { g.lineWidth = 5; g.strokeStyle = '#ffc233'; g.lineJoin = 'round'; for (const k of [[0, 5], [2, 3]]) { g.beginPath(); for (const r of R) g.lineTo(...r[k[0]]); for (const r of R.slice().reverse()) g.lineTo(...r[k[1]]); g.closePath(); g.stroke(); } }
  // soufflets d'intercirculation
  if (c.gap > 0.4) for (const [e, on] of [[1, !nf], [-1, !nr]] as const) if (on && !(e > 0 ? c.first : c.last)) { const a = L * e, b = a + e * c.gap * 0.62, w = W * 0.84; fill([P(a, -w), P(b, -w), P(b, -w, 0.9), P(b, w, 0.9), P(b, w), P(a, w)], col('#30363b', 0.9)); fill([P(a, -w, 0.9), P(b, -w, 0.9), P(b, w, 0.9), P(a, w, 0.9)], col('#4a5157', 1)); }
  const side = ca >= 0 ? 1 : -1, lit = 0.7 + 0.2 * Math.abs(ca) - 0.08 * side * sa, order = sec.slice(1).map((_, i) => i); if (sa < 0) order.reverse(); // du plus loin au plus près
  const front = K.nose.t === 'fusee' ? K.body : K.cab, cap = (r: [number, number][], u: number, nose: boolean, f: 1 | -1, h: number, hw: number) => {
    const q = f > 0 ? r.slice().reverse() : r; if (area(q) <= 0) return; const lf = 0.62 + 0.3 * Math.abs(sa); fill(r, nose ? col(front, lf) : col(K.low, lf)); if (!nose || !far) return; const w = W * hw;
    fill([P(u, -w), P(u, w), P(u, w, 0.1 * h), P(u, -w, 0.1 * h)], '#23282c'); fill([P(u, -w, 0.14), P(u, w, 0.14), P(u, w, 0.24), P(u, -w, 0.24)], col(livery, lf + 0.1)); if (N.glass < 0) fill([P(u, -w * 0.82, 0.48), P(u, w * 0.82, 0.48), P(u, w * 0.82, 0.86), P(u, -w * 0.82, 0.86)], col('#1a242c', 1));
    for (const s of [-1, 1]) { const [x, y] = P(u, s * w * 0.66, Math.min(0.3, h * 0.72)); g.fillStyle = f > 0 ? '#fffbe6' : '#ff4b3a'; g.beginPath(); g.arc(x, y, Math.max(0.9, c.w * 0.05), 0, 7); g.fill(); }
  };
  if (sa < 0) cap(R[R.length - 1], sec[sec.length - 1][0], nf, 1, sec[sec.length - 1][2], sec[sec.length - 1][1]); else cap(R[0], sec[0][0], nr, -1, sec[0][2], sec[0][1]);
  for (const i of order) {
    const A = R[i + 1], B = R[i], z = zone[i];
    for (let k = 0; k < 5; k++) {
      const q: [number, number][] = [A[k], A[k + 1], B[k + 1], B[k]]; if (area(q) <= 0) continue; const top = k === 2, sh = k === 1 || k === 3;
      fill(q, z === 2 && (top || sh) ? col('#1b262f', top ? 1.18 : 1) : z ? col(top && K.nose.t !== 'fusee' ? K.roof : sh || top ? front : K.body, top ? 1 : sh ? 0.93 : lit) : top ? col(K.roof, 1) : col(K.body, sh ? 0.95 : lit)); if (g.lineWidth !== 0.6) g.lineWidth = 0.6;
    }
    if (!z) { sideOf(sec[i][0], sec[i + 1][0]); roofOf(sec[i][0], sec[i + 1][0]); } else noseSide(i);
  }
  if (sa < 0) cap(R[0], sec[0][0], nr, -1, sec[0][2], sec[0][1]); else cap(R[R.length - 1], sec[sec.length - 1][0], nf, 1, sec[sec.length - 1][2], sec[sec.length - 1][1]);
  g.globalAlpha = 1;

  function noseSide(i: number) { // bas de caisse et bandeau sur les flancs du nez
    if (Math.abs(ca) < 0.05) return; const [u0, w0, h0] = sec[i], [u1, w1, h1] = sec[i + 1], q = (z0: number, z1: number, z2: number, z3: number, c: string) => fill([P(u0, side * W * w0, z0), P(u1, side * W * w1, z1), P(u1, side * W * w1, z2), P(u0, side * W * w0, z3)], c);
    q(0, 0, 0.1 * h1, 0.1 * h0, '#23282c'); const t = 0.36; q(Math.min(0.22, h0 * 0.5), Math.min(0.22, h1 * 0.5), Math.min(t, h1 * 0.86), Math.min(t, h0 * 0.86), col(livery, lit + 0.08));
    if (K.nose.t !== 'fusee' && Math.min(h0, h1) > 0.9) q(0.5, 0.5, 0.82, 0.82, col('#1b262f', 1));
  }
  function sideOf(u0: number, u1: number) {
    if (Math.abs(ca) < 0.05) return; const v = side * W, q = (a: number, b: number, z0: number, z1: number, c: string) => fill([P(a, v, z0), P(b, v, z0), P(b, v, z1), P(a, v, z1)], c), two = spec.lv === 2, m = (x: number) => (nr && !nf ? -L + x * su : L - x * su);
    q(u0, u1, 0, 0.1, '#262b2f'); q(u0, u1, 0.1, two ? 0.16 : 0.3, col(K.low, lit)); q(u0, u1, two ? 0.44 : 0.3, two ? 0.51 : 0.4, col(livery, lit + 0.08));
    if (K.band && far) q(u0, u1, two ? 0.84 : 0.42, two ? 0.87 : 0.44, col(K.band, lit));
    if (spec.k === 'loco' || spec.k === 'pow') { if (far) for (let x = 0; x < 5; x++) { const a = u0 + ((u1 - u0) * (0.14 + 0.15 * x)), b = a + (u1 - u0) * 0.1; q(a, b, 0.5, 0.78, col(K.low, lit * 0.72)); if (close) for (let y = 0; y < 5; y++) q(a, b, 0.53 + y * 0.05, 0.55 + y * 0.05, col(K.low, lit * 0.5)); } return; }
    const dw = (T.modes[0] === 'rail' ? (spec.k === 'car' ? 0.85 : 1.35) : 1.35) * su, doors = spec.d.map((x) => m(x * spec.l)).filter((u) => u > u0 && u < u1), rows: [number, number][] = two ? [[0.2, 0.39], [0.57, 0.77]] : [[0.47, 0.8]], G = glow || col(K.glass, 1.12);
    if (!far) { for (const [a, b] of rows) q(u0, u1, a, b, G); for (const d of doors) q(d - dw / 2, d + dw / 2, 0.1, 0.84, col(K.door, lit)); return; }
    // vitres réparties entre les portes
    const cut = [u0, ...doors.sort((a, b) => a - b).flatMap((d) => [d - dw / 2, d + dw / 2]), u1], pane = (T.modes[0] === 'rail' ? 1.75 : 2.1) * su;
    for (let i = 0; i < cut.length; i += 2) { const a = cut[i] + 0.16 * su, b = cut[i + 1] - 0.16 * su, l = b - a; if (l < 0.45 * su) continue; const n = Math.max(1, Math.round(l / pane)); for (const [z0, z1] of rows) { if (T.modes[0] !== 'rail') q(a, b, z0, z1, col(K.glass, 0.9)); for (let j = 0; j < n; j++) { const x = a + (l * (j + 0.07)) / n, y = a + (l * (j + 0.93)) / n; q(x, y, z0, z1, G); if (close && !glow) q(x, y, z0 + (z1 - z0) * 0.62, z1, col(K.glass, 1.5)); if (close && glow) q(x, y, z0, z0 + (z1 - z0) * 0.3, '#d9a85c'); } } }
    for (const d of doors) { q(d - dw / 2, d + dw / 2, 0.08, 0.85, col(K.door, lit * 0.96)); for (const s of [-1, 1]) q(d + s * dw * 0.24 - dw * 0.17, d + s * dw * 0.24 + dw * 0.17, 0.36, 0.78, G); if (close) q(d - 0.03 * su, d + 0.03 * su, 0.08, 0.85, 'rgba(20,28,34,.75)'); }
    if (close) for (const x of spec.k === 'nac' ? [0.5] : [0.16, 0.84]) { const u = u0 + (u1 - u0) * x; for (const s of [-1, 1]) { const [X, Y] = P(u + s * 1.05 * su, v, 0.02); g.fillStyle = '#15181b'; g.beginPath(); g.ellipse(X, Y, 0.42 * su, 0.42 * sv * VERT, 0, 0, 7); g.fill(); } }
  }
  function roofOf(u0: number, u1: number) {
    const mid = (u0 + u1) / 2, l = u1 - u0, box = (a: number, b: number, w: number, z: number, c: string) => { const e = W * w, r = (x: number, y: number, h: number) => P(x, y, 1 + h); if (Math.abs(ca) > 0.05) fill([r(a, side * e, 0), r(b, side * e, 0), r(b, side * e, z), r(a, side * e, z)], col(c, 0.68)); if (Math.abs(sa) > 0.05) { const u = sa > 0 ? b : a; fill([r(u, -e, 0), r(u, e, 0), r(u, e, z), r(u, -e, z)], col(c, 0.6)); } fill([r(a, -e, z), r(b, -e, z), r(b, e, z), r(a, e, z)], col(c, 1)); };
    // filet à la couleur de la ligne : la ligne se reconnaît aussi vue du dessus
    for (const s of [-1, 1]) fill([P(u0, s * W * 0.8, 1), P(u1, s * W * 0.8, 1), P(u1, s * W * 0.6, 1.001), P(u0, s * W * 0.6, 1.001)], col(livery, 1)); if (!far) return;
    if (close) for (let x = 1; x < l / (2.4 * su); x++) { const u = u0 + x * 2.4 * su; fill([P(u, -W * 0.58, 1), P(u + 0.07 * su, -W * 0.58, 1), P(u + 0.07 * su, W * 0.58, 1), P(u, W * 0.58, 1)], 'rgba(30,38,44,.16)'); }
    const eq = spec.r ?? [], n = eq.length; eq.forEach((e, i) => {
      const u = mid + (n > 1 ? (i - (n - 1) / 2) * Math.min(l * 0.42, 6.4 * su) : 0), s = Math.min(l * 0.3, (spec.k === 'loco' || spec.k === 'pow' ? 3 : 1.5) * su);
      if (e === 'clim') { box(u - s, u + s, 0.52, 0.055, K.roof); if (close) for (const x of [-0.45, 0.45]) { const [X, Y] = P(u + x * s, 0, 1.06); g.fillStyle = col('#59636a', 1); g.beginPath(); g.ellipse(X, Y, s * 0.26, W * 0.3, c.a, 0, 7); g.fill(); } }
      else if (e === 'box') box(u - s, u + s, 0.44, 0.04, '#8b959b');
      else { // pantographe levé
        box(u - 1.1 * su, u + 1.1 * su, 0.34, 0.02, '#6f7a81'); const a = P(u - 0.9 * su, 0, 1.02), b = P(u + 0.7 * su, 0, 1.17), t = P(u - 0.5 * su, 0, 1.36), x = P(u - 0.5 * su, -W * 0.62, 1.36), y = P(u - 0.5 * su, W * 0.62, 1.36); g.strokeStyle = night > 0.5 ? '#7f8a92' : '#2c353b'; g.lineWidth = Math.max(0.9, c.w * 0.045); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...t); g.moveTo(...x); g.lineTo(...y); g.stroke();
      }
    });
  }
}

/** Longueurs des caisses à l'écran, de l'avant vers l'arrière ; k : pixels par mètre. */
export function pose(T: TrainType, k: number): { w: number; real: boolean; cars: { i: number; len: number }[]; gap: number; total: number } {
  const C = T.look.cars, w = Math.max(T.w * k, k < 0.5 ? Math.min(9.5, 5 + k * 14) : 10.2 - k * 1.4), n = k < 0.09 ? 2 : k < 0.2 ? 3 : k < 0.45 ? 5 : 99;
  if (n < C.length) { const len = Math.max((T.len / n) * k, w * 2.3), gap = w * 0.1, ix = Array.from({ length: n }, (_, i) => (i === n - 1 ? C.length - 1 : i ? Math.min(C.length - 2, i) : 0)); return { w, real: false, cars: ix.map((i) => ({ i, len })), gap, total: n * (len + gap) }; }
  const f = Math.max(1, (w * 1.9 * C.length) / (T.len * k)), gap = T.look.gap * k * f; return { w, real: f < 1.02, cars: C.map((c, i) => ({ i, len: c.l * k * f })), gap, total: C.reduce((a, c) => a + c.l * k * f + gap, 0) };
}
/** Portrait d'un modèle, vu de côté : rame entière, ou premières caisses des plus longues. */
export function portrait(cv: HTMLCanvasElement, T: TrainType, livery: string, width: number, height: number, night = 0) {
  const d = Math.min(2, devicePixelRatio || 1), g = cv.getContext('2d')!; cv.width = width * d; cv.height = height * d; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, width, height);
  const C = T.look.cars, gp = T.look.gap, max = (height * 0.8) / (T.look.h * VERT * 1.3 + T.w), full = C.reduce((q, c) => q + c.l + gp, 0) - gp, k = Math.max(max * 0.42, Math.min(max, (width * 0.95) / full)), fits = full * k <= width, list: Car[] = [];
  let u = fits ? (width + full * k) / 2 : width * 0.975; const y = height * 0.5 + (T.look.h * VERT * k) / 2;
  for (let i = 0; i < C.length && u > 0; i++) { const l = C[i].l * k; list.push({ x: u - l / 2, y, a: 0, len: l, w: T.w * k, first: i === 0, last: i === C.length - 1, tun: false, i, gap: gp * k }); u -= l + gp * k; }
  for (const c of list) drawCar(g, c, T, livery, false, night);
}
