// Aperçu animé d'une région : eau, zones bâties, réseau réel et trains qui le parcourent.
import { useEffect, useRef } from 'preact/hooks';
import type { Region } from '../core/region';
import { settings } from './settings';

const COLORS = ['#ffc233', '#d1382e', '#1c5f9e', '#2f8f5b', '#e07b2a'];
interface Runner { e: number; d: 1 | -1; s: number; v: number; c: string; tail: [number, number][] }
/** Trains décoratifs : ils suivent les voies et continuent tout droit aux bifurcations. */
function runners(r: Region, n: number) {
  const E = r.real.edges.map((e) => { const cum = [0]; for (let i = 2; i < e.pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1])); return { ...e, cum, L: cum[cum.length - 1] }; }), at = new Map<number, number[]>(); E.forEach((e, i) => { for (const k of [e.a, e.b]) { const l = at.get(k); l ? l.push(i) : at.set(k, [i]); } });
  const pos = (i: number, s: number): [number, number] => { const e = E[i]; let k = 1; while (k < e.cum.length - 1 && e.cum[k] < s) k++; const f = Math.max(0, Math.min(1, (s - e.cum[k - 1]) / (e.cum[k] - e.cum[k - 1] || 1))), q = k * 2; return [e.pts[q - 2] + (e.pts[q] - e.pts[q - 2]) * f, e.pts[q - 1] + (e.pts[q + 1] - e.pts[q - 1]) * f]; };
  const out = (i: number, d: number): [number, number] => { const p = E[i].pts, n = p.length, [a, b] = d > 0 ? [0, 2] : [n - 2, n - 4], l = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]) || 1; return [(p[b] - p[a]) / l, (p[b + 1] - p[a + 1]) / l]; }; // direction de départ
  const rail = E.map((e, i) => ({ i, w: e.L })).filter((q) => E[q.i].mode === 'rail' && q.w > 200), tot = rail.reduce((a, q) => a + q.w, 0), pick = () => { let x = Math.random() * tot; for (const q of rail) if ((x -= q.w) <= 0) return q.i; return rail[0].i; };
  const L: Runner[] = rail.length ? Array.from({ length: n }, (_, i) => { const e = pick(); return { e, d: Math.random() < 0.5 ? 1 : -1, s: Math.random() * E[e].L, v: 0.75 + Math.random() * 0.6, c: COLORS[i % COLORS.length], tail: [] }; }) : [];
  return { L, step(q: Runner, m: number) {
    q.s += q.d * m; for (let k = 0; k < 20 && (q.s < 0 || q.s > E[q.e].L); k++) {
      const e = E[q.e], over = q.s < 0 ? -q.s : q.s - e.L, node = q.s < 0 ? e.a : e.b, [ux, uy] = out(q.e, -q.d); let b = -1, bd: 1 | -1 = 1, best = 0.3; // au moins grossièrement tout droit
      for (const i of at.get(node)!) for (const d of [1, -1] as const) { if ((i === q.e) || E[i].mode !== 'rail' || (d > 0 ? E[i].a : E[i].b) !== node) continue; const [x, y] = out(i, d), c = -(x * ux + y * uy) + Math.random() * 0.02; if (c > best) { best = c; b = i; bd = d; } }
      if (b < 0) { q.d = -q.d as 1 | -1; q.s = q.d > 0 ? Math.min(over, e.L) : Math.max(0, e.L - over); q.tail = []; break; } q.e = b; q.d = bd; q.s = bd > 0 ? over : E[b].L - over;
    } return pos(q.e, Math.max(0, Math.min(E[q.e].L, q.s)));
  } };
}
export function Preview({ r }: { r: Region | null }) {
  const ref = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, t = top.current!; let k = 1, w = 0, h = 0, raf = 0;
    const draw = () => {
      w = c.clientWidth; h = c.clientHeight; const d = Math.min(2, devicePixelRatio); for (const x of [c, t]) { x.width = w * d; x.height = h * d; x.getContext('2d')!.setTransform(d, 0, 0, d, 0, 0); } const g = c.getContext('2d')!; g.fillStyle = '#e9ecdf'; g.fillRect(0, 0, w, h); if (!r) return;
      k = Math.max(w, h) / (2 * r.half * 0.94); const P = (p: number[]) => { for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](w / 2 + p[i] * k, h / 2 - p[i + 1] * k); };
      const fill = (a: number[][][], c: string) => { g.fillStyle = c; g.beginPath(); for (const q of a) for (const x of q) P(x); g.fill('evenodd'); }; fill(r.forest, '#cddabb'); fill(r.urban, '#d9d0c0'); fill(r.ailleurs ?? [], '#d3d6cb'); fill(r.water, '#a5cde1');
      g.lineJoin = 'round'; for (const m of ['tram', 'metro', 'rail']) { g.beginPath(); for (const e of r.real.edges) if (e.mode === m) P(e.pts); g.lineWidth = r.grand ? 1.3 : m === 'rail' ? 2.6 : 1.8; g.strokeStyle = m === 'rail' ? '#17233b' : m === 'metro' ? '#7a4fb0' : '#d1382e'; g.stroke(); }
      if (r.grand) { g.beginPath(); for (const e of r.real.edges) if (e.v >= 250) P(e.pts); g.lineWidth = 3; g.strokeStyle = '#1c5f9e'; g.stroke(); }
      g.font = '700 15px "Overpass Variable"'; g.textAlign = 'center'; const boxes: number[][] = []; for (const p of [...r.places].filter((p) => p[3] < 2).sort((a, b) => a[3] - b[3] || b[4] - a[4])) { const x = w / 2 + p[1] * k, y = h / 2 - p[2] * k, q = g.measureText(p[0]).width / 2; if (boxes.length > 13 || x < q || x > w - q || y < 20 || y > h - 8 || boxes.some((b) => Math.abs(b[0] - x) < b[1] + q + 12 && Math.abs(b[2] - y) < 26)) continue; boxes.push([x, q, y]); g.lineWidth = 4; g.strokeStyle = 'rgba(247,247,240,.92)'; g.strokeText(p[0], x, y); g.fillStyle = '#17233b'; g.fillText(p[0], x, y); }
    }; draw(); const o = new ResizeObserver(draw); o.observe(c); void document.fonts.ready.then(draw);
    if (r && settings.anim) {
      const R = runners(r, Math.min(26, Math.ceil(r.real.edges.length / 6))); let last = performance.now();
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (now - last) / 1000), g = t.getContext('2d')!; last = now; g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
        for (const q of R.L) { const [x, y] = R.step(q, (q.v * dt * 22) / k); q.tail.unshift([x, y]); let a = 0, i = 1; for (; i < q.tail.length; i++) { a += Math.hypot(q.tail[i][0] - q.tail[i - 1][0], q.tail[i][1] - q.tail[i - 1][1]) * k; if (a > 15) break; } q.tail.length = Math.min(q.tail.length, i + 1); if (q.tail.length < 2) continue; for (const [l, s] of [[7, '#17233b'], [4, q.c]] as const) { g.lineWidth = l; g.strokeStyle = s; g.beginPath(); q.tail.forEach(([a, b], j) => g[j ? 'lineTo' : 'moveTo'](w / 2 + a * k, h / 2 - b * k)); g.stroke(); } }
      }; raf = requestAnimationFrame(loop);
    } return () => { o.disconnect(); cancelAnimationFrame(raf); };
  }, [r]);
  return <div class="apercu" key={r?.id ?? ''}><canvas ref={ref} role="img" aria-label={r ? `Carte de ${r.name} et de son réseau actuel` : 'Chargement de la carte'} /><canvas ref={top} aria-hidden="true" /></div>;
}
