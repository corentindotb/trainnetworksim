// Trains en volume : chaque caisse est un prisme extrudé vers le haut de l'écran.
import type { TrainType } from '../core/catalog';

const cache = new Map<string, string>();
/** Éclaircit (f>1) ou assombrit (f<1) une couleur hexadécimale. */
export function shade(hex: string, f: number): string {
  const k = hex + f.toFixed(2); let v = cache.get(k); if (v) return v;
  const n = parseInt(hex.slice(1), 16), g = (c: number) => Math.round(f <= 1 ? c * f : 255 - (255 - c) / f);
  v = `rgb(${g(n >> 16)},${g((n >> 8) & 255)},${g(n & 255)})`; if (cache.size > 4000) cache.clear(); cache.set(k, v); return v;
}
export interface Car { x: number; y: number; a: number; len: number; w: number; first: boolean; last: boolean; tun: boolean; i: number }

/** Dessine une caisse ; x,y : centre au sol en pixels, a : cap écran (y vers le bas). */
export function drawCar(g: CanvasRenderingContext2D, c: Car, T: TrainType, livery: string, sel: boolean) {
  const { w } = c, L = c.len / 2, W = w / 2, h = w * 1.05, ca = Math.cos(c.a), sa = Math.sin(c.a), detail = w > 6;
  const [body, , roof] = T.colors, nose = Math.min(c.len * 0.42, w * T.nose * 1.5);
  const P = (u: number, v: number): [number, number] => [c.x + u * ca - v * sa, c.y + u * sa + v * ca];
  // contour au sol, effilé aux extrémités motrices
  const o: [number, number][] = [];
  if (c.first && nose > 0.5) o.push(P(L - nose, -W), P(L - nose * 0.25, -W * 0.72), P(L, -W * 0.36), P(L, W * 0.36), P(L - nose * 0.25, W * 0.72), P(L - nose, W)); else o.push(P(L, -W), P(L, W));
  if (c.last && nose > 0.5) o.push(P(-L + nose, W), P(-L + nose * 0.25, W * 0.72), P(-L, W * 0.36), P(-L, -W * 0.36), P(-L + nose * 0.25, -W * 0.72), P(-L + nose, -W)); else o.push(P(-L, W), P(-L, -W));
  const n = o.length, poly = (dy: number) => { g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(o[i][0], o[i][1] - dy) : g.moveTo(o[i][0], o[i][1] - dy); g.closePath(); };
  if (c.tun) { g.globalAlpha = 0.35; }
  else { g.fillStyle = 'rgba(30,38,45,.22)'; g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(o[i][0] + h * 0.55, o[i][1] + h * 0.18); g.closePath(); g.fill(); }
  if (sel) { g.lineWidth = 4; g.strokeStyle = '#ffc233'; poly(0); g.stroke(); poly(h); g.stroke(); }
  // flancs visibles : normale tournée vers le bas de l'écran
  for (let i = 0; i < n; i++) {
    const [x0, y0] = o[i], [x1, y1] = o[(i + 1) % n], ex = x1 - x0, ey = y1 - y0, l = Math.hypot(ex, ey); if (l < 0.3) continue;
    const ny = -ex / l, nx = ey / l; if (ny <= 0.02) continue; // sommets parcourus en sens horaire à l'écran
    const lit = 0.66 + 0.2 * ny - 0.12 * nx, q = (a: number, b: number, z0: number, z1: number) => { g.beginPath(); g.moveTo(x0 + ex * a, y0 + ey * a - h * z0); g.lineTo(x0 + ex * b, y0 + ey * b - h * z0); g.lineTo(x0 + ex * b, y0 + ey * b - h * z1); g.lineTo(x0 + ex * a, y0 + ey * a - h * z1); g.closePath(); g.fill(); };
    g.fillStyle = shade(body, lit); q(0, 1, 0, 1);
    g.fillStyle = shade(livery, lit + 0.08); q(0, 1, 0.1, detail ? 0.36 : 0.45);
    const side = l > c.len * 0.4;
    if (!side) { if (detail) { g.fillStyle = '#26323b'; q(0.05, 0.95, 0.5, 0.88); } continue; }
    if (!detail) { g.fillStyle = 'rgba(32,44,54,.8)'; q(0, 1, 0.55, 0.85); continue; }
    if (w < 13) { g.fillStyle = '#2b3a45'; q(0.04, 0.96, 0.52, 0.84); continue; }
    const k = Math.max(3, Math.round(c.len / w / 0.55)), two = T.id === 'duplex' || T.id === 'tgv';
    for (let j = 0; j < k; j++) { const door = k > 5 ? j === 1 || j === k - 2 : j === k >> 1, a = (j + 0.16) / k, b = (j + 0.84) / k; if (door) { g.fillStyle = shade(livery, lit - 0.12); q(a, b, 0.08, 0.86); g.fillStyle = '#31424e'; q(a + 0.12 / k, b - 0.12 / k, 0.5, 0.8); } else { g.fillStyle = '#2b3a45'; if (two) { q(a, b, 0.62, 0.84); q(a, b, 0.4, 0.55); } else q(a, b, 0.52, 0.82); } }
  }
  // toit
  g.fillStyle = detail && w > 11 ? shade(roof, 1.25) : shade(livery, 1.12); poly(h); g.fill();
  g.lineWidth = detail ? Math.max(1, w * 0.09) : 1; g.strokeStyle = detail ? livery : '#fff'; g.stroke();
  if (detail) {
    const R = (u0: number, u1: number, v: number, col: string) => { g.fillStyle = col; g.beginPath(); for (const [u, s] of [[u0, -v], [u1, -v], [u1, v], [u0, v]] as const) { const [x, y] = P(u, s); g.lineTo(x, y - h - w * 0.05); } g.closePath(); g.fill(); };
    R(-L * 0.62, L * 0.62, W * 0.62, w > 11 ? shade(roof, 1.02) : shade(roof, 1.5)); R(-L * 0.42, -L * 0.12, W * 0.46, shade(roof, 0.8)); R(L * 0.14, L * 0.44, W * 0.46, shade(roof, 0.8));
    if (T.elec && c.i === 1 % T.cars) { // pantographe
      const [ax, ay] = P(-L * 0.05, 0), [bx, by] = P(L * 0.12, 0), [c0, c1] = P(0, -W * 0.7), [d0, d1] = P(0, W * 0.7); g.strokeStyle = '#3a444c'; g.lineWidth = Math.max(0.8, w * 0.07);
      g.beginPath(); g.moveTo(ax, ay - h); g.lineTo(bx, by - h * 1.3); g.lineTo(ax, ay - h * 1.6); g.moveTo(c0, c1 - h * 1.6); g.lineTo(d0, d1 - h * 1.6); g.stroke();
    }
    if (c.first && T.nose > 0.25) { const f = L - nose * 0.35; g.fillStyle = '#26323b'; g.beginPath(); for (const [u, v] of [[L - nose * 1.05, -W * 0.7], [f, -W * 0.45], [f, W * 0.45], [L - nose * 1.05, W * 0.7]] as const) { const [x, y] = P(u, v); g.lineTo(x, y - h); } g.closePath(); g.fill(); }
  }
  g.globalAlpha = 1;
}
