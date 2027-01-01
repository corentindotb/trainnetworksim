import { clamp } from '../core/geo';
/** Caméra 2D : centre en mètres locaux, échelle en pixels par mètre. */
export class Camera {
  x = 0; y = 0; k = 0.02; w = 1; h = 1; private tx = 0; private ty = 0; private tk = 0.02; private half = 50000;
  setup(half: number, f = 2.2) { this.half = half; this.x = this.y = this.tx = this.ty = 0; this.k = this.tk = this.min() * f; }
  min() { return Math.max(this.w, this.h) / (2 * this.half) * 0.72; }
  sx(x: number) { return (x - this.x) * this.k + this.w / 2; }
  sy(y: number) { return this.h / 2 - (y - this.y) * this.k; }
  wx(px: number) { return (px - this.w / 2) / this.k + this.x; }
  wy(py: number) { return (this.h / 2 - py) / this.k + this.y; }
  pan(dx: number, dy: number) { this.x = this.tx = this.lim(this.x - dx / this.k); this.y = this.ty = this.lim(this.y + dy / this.k); }
  private lim(v: number) { return clamp(v, -this.half, this.half); }
  zoom(f: number, px: number, py: number) {
    const k = clamp(this.tk * f, this.min(), 16), wx = this.wx(px), wy = this.wy(py);
    this.tk = k; this.tx = this.lim(wx - (px - this.w / 2) / k); this.ty = this.lim(wy - (this.h / 2 - py) / k);
  }
  goto(x: number, y: number, k?: number) { this.tx = this.lim(x); this.ty = this.lim(y); if (k) this.tk = clamp(k, this.min(), 16); }
  fit(x0: number, y0: number, x1: number, y1: number) { this.goto((x0 + x1) / 2, (y0 + y1) / 2, Math.min((this.w * 0.55) / Math.max(200, x1 - x0), (this.h * 0.6) / Math.max(200, y1 - y0))); }
  follow(x: number, y: number) { this.tx = this.x = x; this.ty = this.y = y; }
  /** Amortit vers la cible ; renvoie vrai si la vue a bougé. */
  tick(dt: number) {
    const f = 1 - Math.exp(-dt * 14); if (Math.abs(this.tk / this.k - 1) < 1e-4 && Math.abs(this.tx - this.x) * this.k < 0.05 && Math.abs(this.ty - this.y) * this.k < 0.05) { this.k = this.tk; return; }
    const k1 = Math.exp(Math.log(this.k) + (Math.log(this.tk) - Math.log(this.k)) * f);
    // le centre suit l'interpolation en 1/k pour que le point visé reste sous le curseur
    const u = Math.abs(1 / this.tk - 1 / this.k) < 1e-12 ? f : (1 / k1 - 1 / this.k) / (1 / this.tk - 1 / this.k);
    this.x += (this.tx - this.x) * u; this.y += (this.ty - this.y) * u; this.k = k1;
  }
}
