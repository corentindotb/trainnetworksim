// Fond du menu : la France de nuit. Le vrai réseau, les villes éclairées, et les trains comme des points de lumière.
// La caméra vole jusqu'à la région choisie, dont le réseau détaillé apparaît alors.
import { de, mot, tr } from '../core/langue';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Projection, simplify, type Flat } from '../core/geo';
import type { Region } from '../core/region';
import { loadRegion, type RegionMeta } from './io';
import { settings } from './settings';

interface Coureur { e: number; d: 1 | -1; s: number }
/** Trains décoratifs : ils suivent les voies et continuent tout droit aux bifurcations. */
function coureurs(r: Region, n: number) {
  const E = r.real.edges.map((e) => { const cum = [0]; for (let i = 2; i < e.pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1])); return { ...e, cum, L: cum[cum.length - 1] }; }), at = new Map<number, number[]>(); E.forEach((e, i) => { for (const k of [e.a, e.b]) { const l = at.get(k); l ? l.push(i) : at.set(k, [i]); } });
  const pos = (i: number, s: number): [number, number] => { const e = E[i]; let k = 1; while (k < e.cum.length - 1 && e.cum[k] < s) k++; const f = Math.max(0, Math.min(1, (s - e.cum[k - 1]) / (e.cum[k] - e.cum[k - 1] || 1))), q = k * 2; return [e.pts[q - 2] + (e.pts[q] - e.pts[q - 2]) * f, e.pts[q - 1] + (e.pts[q + 1] - e.pts[q - 1]) * f]; };
  const out = (i: number, d: number): [number, number] => { const p = E[i].pts, n = p.length, [a, b] = d > 0 ? [0, 2] : [n - 2, n - 4], l = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]) || 1; return [(p[b] - p[a]) / l, (p[b + 1] - p[a + 1]) / l]; }; // direction de départ
  const rail = E.map((e, i) => ({ i, w: e.L * (e.v >= 250 ? 3 : 1) })).filter((q) => E[q.i].mode === 'rail' && q.w > 200), tot = rail.reduce((a, q) => a + q.w, 0), pick = () => { let x = Math.random() * tot; for (const q of rail) if ((x -= q.w) <= 0) return q.i; return rail[0].i; };
  const L: Coureur[] = rail.length ? Array.from({ length: n }, () => { const e = pick(); return { e, d: Math.random() < 0.5 ? 1 : -1, s: Math.random() * E[e].L }; }) : [];
  return { L, vite: (q: Coureur) => Math.min(300, E[q.e].v) / 3.6, step(q: Coureur, m: number) {
    q.s += q.d * m; for (let k = 0; k < 20 && (q.s < 0 || q.s > E[q.e].L); k++) {
      const e = E[q.e], over = q.s < 0 ? -q.s : q.s - e.L, node = q.s < 0 ? e.a : e.b, [ux, uy] = out(q.e, -q.d); let b = -1, bd: 1 | -1 = 1, best = 0.3; // au moins grossièrement tout droit
      for (const i of at.get(node)!) for (const d of [1, -1] as const) { if ((i === q.e) || E[i].mode !== 'rail' || (d > 0 ? E[i].a : E[i].b) !== node) continue; const [x, y] = out(i, d), c = -(x * ux + y * uy) + Math.random() * 0.02; if (c > best) { best = c; b = i; bd = d; } }
      if (b < 0) { q.d = -q.d as 1 | -1; q.s = q.d > 0 ? Math.min(over, e.L) : Math.max(0, e.L - over); break; } q.e = b; q.d = bd; q.s = bd > 0 ? over : E[b].L - over;
    } return pos(q.e, Math.max(0, Math.min(E[q.e].L, q.s)));
  } };
}

interface Scene { r: Region; x: number; y: number; eau: Path2D; terre: Path2D; ailleurs: Path2D; rail: Path2D; gv: Path2D; metro: Path2D; tram: Path2D; villes: [number, number, number][]; T: ReturnType<typeof coureurs> }
const chemin = (L: Flat[][]) => { const p = new Path2D(); for (const q of L) for (const a of q) { for (let i = 0; i < a.length; i += 2) p[i ? 'lineTo' : 'moveTo'](a[i], a[i + 1]); p.closePath(); } return p; };
const traits = (L: Flat[]) => { const p = new Path2D(); for (const a of L) for (let i = 0; i < a.length; i += 2) p[i ? 'lineTo' : 'moveTo'](a[i], a[i + 1]); return p; };
/** Prépare une région pour le dessin : tracés allégés, halos des villes et trains. */
function monter(r: Region, x: number, y: number): Scene {
  const E = r.real.edges, fin = r.grand ? 260 : 12, L = (f: (e: (typeof E)[number]) => boolean) => traits(E.filter(f).map((e) => simplify(e.pts, fin))), H = r.half, m = r.grand ? 39 : 15, terre = new Path2D(); terre.rect(-H, -H, 2 * H, 2 * H);
  return { r, x, y, terre, eau: chemin(r.water), ailleurs: chemin(r.ailleurs ?? []), rail: L((e) => e.mode === 'rail' && e.v < 250), gv: L((e) => e.mode === 'rail' && e.v >= 250), metro: L((e) => e.mode === 'metro'), tram: L((e) => e.mode === 'tram'), villes: r.zones.map((z) => [z.x, z.y, Math.min(r.grand ? 42000 : 4200, Math.sqrt(z.pop) * m)]), T: coureurs(r, r.grand ? 170 : Math.min(46, Math.ceil(E.length / 5))) };
}
/** La France reste prête d'un passage au menu à l'autre. */
let france: Promise<Scene> | null = null; const pays = () => (france ??= loadRegion('france').then((r) => monter(r, 0, 0)).catch((e) => { france = null; throw e; }));
/** Grain très léger, posé sur les dégradés : sans lui, un écran ordinaire y montre des bandes. */
let grain = ''; const bruit = () => { if (grain) return grain; const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 160; const m = g.createImageData(160, 160); for (let i = 0; i < m.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; m.data[i] = m.data[i + 1] = m.data[i + 2] = v; m.data[i + 3] = Math.random() * 7; } g.putImageData(m, 0, 0); return (grain = `url(${c.toDataURL()})`); };
let halo: HTMLCanvasElement | null = null, point: HTMLCanvasElement | null = null;
const lueur = (n: number, S: [number, string][]) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const [a, b] of S) q.addColorStop(a, b); g.fillStyle = q; g.fillRect(0, 0, n, n); return c; };

export interface Cadre { g: number; d: number } // largeur prise à gauche et à droite par les panneaux
interface Vue { x: number; y: number; k: number; ox: number }
const OMBRE = '#070d1a';
/** `vise` : région à rejoindre ; `r` : sa carte, une fois chargée ; `villes` : régions que l'on peut choisir sur la carte. */
export function Nuit({ r, vise, cadre, villes, choisir, sombre }: { r: Region | null; vise: { lon: number; lat: number; half: number } | null; cadre: Cadre; villes?: RegionMeta[]; choisir?: (id: string) => void; sombre?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), lab = useRef<HTMLDivElement>(null), A = useRef({ r, vise, cadre, villes }), [pret, setPret] = useState(false); A.current = { r, vise, cadre, villes };
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!, fond = document.createElement('canvas'), f = fond.getContext('2d')!, det = document.createElement('canvas'), dg = det.getContext('2d')!; let F: Scene | null = null, S: Scene | null = null, P: Projection | null = null, raf = 0, w = 0, h = 0, d = 1, last = performance.now(), t = 0, cle = '', but = '', c: Vue | null = null, de: Vue | null = null, vers: Vue | null = null, vf: Vue | null = null, vd: Vue | null = null, vol = 1, duree = 1, voile = 0, vu: Region | null = null, mort = false;
    halo ??= lueur(128, [[0, 'rgba(255,206,130,.55)'], [0.3, 'rgba(255,170,80,.2)'], [1, 'rgba(255,150,60,0)']]); point ??= lueur(48, [[0, 'rgba(255,255,242,1)'], [0.22, 'rgba(255,240,195,.55)'], [1, 'rgba(255,220,140,0)']]);
    void pays().then((q) => { if (mort) return; F = q; P = new Projection(q.r.lon, q.r.lat); setPret(true); }).catch(() => 0);
    const taille = () => { w = cv.clientWidth; h = cv.clientHeight; d = Math.min(2, devicePixelRatio); for (const q of [cv, fond, det]) { q.width = Math.round(w * d); q.height = Math.round(h * d); } cle = ''; vf = vd = null; }; taille(); const o = new ResizeObserver(taille); o.observe(cv);
    const cible = (): Vue => { const { vise: v, cadre: m } = A.current, L = Math.max(320, w - m.g - m.d), ox = m.g + L / 2; if (v && P) { const [x, y] = P.fwd(v.lon, v.lat); return { x, y, k: Math.max(L / (2 * v.half), h / (2 * v.half)) * 1.03, ox }; } const H = F?.r.half ?? 565000; return { x: 14000, y: 8000, k: Math.min((L * 1.06) / (1.78 * H), (h * 1.13) / (2 * H)), ox }; };
    const pose = (x: CanvasRenderingContext2D, v: Vue, s: Scene) => x.setTransform(d * v.k, 0, 0, -d * v.k, d * (v.ox + (s.x - v.x) * v.k), d * (h / 2 - (s.y - v.y) * v.k));
    /** Terre, eau, villes et voies d'une région, dans sa propre teinte. */
    const peindre = (x: CanvasRenderingContext2D, v: Vue, s: Scene, pays: boolean, a = 1) => {
      const k = v.k, px = 1 / k, W = w / k, H = h / k; pose(x, v, s); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = '#0e1a2f'; x.fill(s.terre); x.fillStyle = '#0a1324'; x.fill(s.ailleurs, 'evenodd'); x.fillStyle = OMBRE; x.fill(s.eau, 'evenodd');
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = a; for (const [X, Y, R] of s.villes) if (Math.abs(X + s.x - v.x) < W && Math.abs(Y + s.y - v.y) < H) x.drawImage(halo!, X - R, Y - R, 2 * R, 2 * R);
      x.lineJoin = x.lineCap = 'round'; const tr = (p: Path2D, l: number, col: string) => { x.lineWidth = l * px; x.strokeStyle = col; x.stroke(p); };
      if (!pays) { tr(s.tram, 1.3, 'rgba(255,120,96,.5)'); tr(s.metro, 1.6, 'rgba(178,132,255,.62)'); } tr(s.rail, pays ? 1 : 1.9, pays ? 'rgba(120,160,220,.36)' : 'rgba(150,190,245,.72)'); tr(s.gv, pays ? 6 : 9, 'rgba(255,190,60,.10)'); tr(s.gv, pays ? 1.8 : 2.6, 'rgba(255,205,90,.95)'); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    };
    /** Deux calques tracés une fois pour une vue donnée, puis déplacés et agrandis tant que la caméra vole. */
    const dessous = (v: Vue) => { if (!F) return; vf = v; f.setTransform(1, 0, 0, 1, 0, 0); f.fillStyle = OMBRE; f.fillRect(0, 0, fond.width, fond.height); peindre(f, v, F, true); f.setTransform(d, 0, 0, d, 0, 0); const H = F.r.half * v.k, X = v.ox - v.x * v.k, Y = h / 2 + v.y * v.k, b = 130000 * v.k; for (const [x0, y0, x1, y1] of [[X - H, 0, X - H + b, 0], [X + H, 0, X + H - b, 0], [0, Y - H, 0, Y - H + b * 0.6], [0, Y + H, 0, Y + H - b * 0.6]]) { const z = f.createLinearGradient(x0, y0, x1, y1); z.addColorStop(0, OMBRE); z.addColorStop(1, OMBRE + '00'); f.fillStyle = z; f.fillRect(0, 0, w, h); } };
    const dessus = (v: Vue) => { if (!S) return; vd = v; dg.setTransform(1, 0, 0, 1, 0, 0); dg.clearRect(0, 0, det.width, det.height); peindre(dg, v, S, false); dg.setTransform(d, 0, 0, d, 0, 0); dg.globalCompositeOperation = 'destination-in'; const hr = S.r.half * v.k, sx = v.ox + (S.x - v.x) * v.k, sy = h / 2 - (S.y - v.y) * v.k; for (const z of [dg.createLinearGradient(sx - hr, 0, sx + hr, 0), dg.createLinearGradient(0, sy - hr, 0, sy + hr)]) { z.addColorStop(0, '#0000'); z.addColorStop(0.09, '#000'); z.addColorStop(0.91, '#000'); z.addColorStop(1, '#0000'); dg.fillStyle = z; dg.fillRect(0, 0, w, h); }dg.globalCompositeOperation = 'source-over'; };
    const couvre = (a: Vue, v: Vue) => { const s = a.k / v.k, x0 = a.ox + (v.x - a.x) * a.k - v.ox * s, y0 = h / 2 - (v.y - a.y) * a.k - (h / 2) * s; return x0 >= -1 && y0 >= -1 && x0 + w * s <= w + 1 && y0 + h * s <= h + 1; };
    const poser = (q: HTMLCanvasElement, a: Vue, v: Vue) => { const s = v.k / a.k; g.drawImage(q, d * (v.ox + (a.x - v.x) * v.k - a.ox * s), d * ((h / 2) * (1 - s) - (a.y - v.y) * v.k), q.width * s, q.height * s); };
    const fondre = (a: number) => a * a * (3 - 2 * a);
    const boucle = (now: number) => {
      raf = requestAnimationFrame(boucle); const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!F || !w) return; t += dt; const q = A.current;
      const n = cible(), k0 = `${n.x.toFixed(0)},${n.y.toFixed(0)},${n.k.toFixed(6)},${n.ox.toFixed(0)}`; if (k0 !== but) { const saut = !c || but.split(',').slice(0, 2).join() === k0.split(',').slice(0, 2).join(); but = k0; vers = n; de = c; const loin = c ? Math.hypot(n.x - c.x, n.y - c.y) * Math.min(c.k, n.k) + Math.abs(Math.log(n.k / c.k)) * 260 : 0; vol = !c || !settings.anim ? 1 : 0; duree = saut ? 0.5 : Math.min(2.1, 0.75 + loin / 900); if (vol === 1) c = n; }
      if (vol < 1 && de && vers) { vol = Math.min(1, vol + dt / duree); const e = fondre(vol), k = Math.exp(Math.log(de.k) + (Math.log(vers.k) - Math.log(de.k)) * e), dist = Math.hypot(vers.x - de.x, vers.y - de.y), haut = Math.min(1, (Math.min(w, h) * 0.9) / Math.max(1, dist) / Math.min(de.k, vers.k)), u = Math.abs(1 / vers.k - 1 / de.k) < 1e-9 * (1 / de.k) ? e : Math.abs(Math.log(vers.k / de.k)) > 0.6 ? (1 / k - 1 / de.k) / (1 / vers.k - 1 / de.k) : e;
        c = { x: de.x + (vers.x - de.x) * u, y: de.y + (vers.y - de.y) * u, k: k * Math.pow(haut, Math.sin(Math.PI * vol)), ox: de.ox + (vers.ox - de.ox) * e }; } const v = c!;
      // la carte détaillée se révèle quand la caméra arrive
      const R = q.vise && q.r && !q.r.grand ? q.r : null; if (R !== vu) { vu = R; if (R && P) { const [x, y] = P.fwd(R.lon, R.lat); S = monter(R, x, y); voile = 0; vd = null; cle = ''; } } const sors = !R; if (S) { const a = settings.anim ? voile + (dt / (sors ? 0.35 : 0.8)) * (sors ? -1 : vol > 0.55 ? 1 : 0) : sors ? 0 : 1; const a1 = Math.max(0, Math.min(1, a)); if (a1 !== voile) voile = a1; if (!voile && sors) S = null; }
      const key = `${v.x.toFixed(0)},${v.y.toFixed(0)},${v.k.toFixed(7)},${v.ox.toFixed(1)},${w},${h},${S?.r.id ?? ''}`;
      if (vol < 1) { cle = ''; if (!vf || v.k / vf.k > 2.4 || !couvre(vf, v)) dessous({ x: v.x + (w / 2 - v.ox) / v.k, y: v.y, k: v.k / 1.45, ox: w / 2 }); if (S && !vd && vol > 0.5 && vers) dessus(vers); } else if (key !== cle) { cle = key; dessous(v); if (S) dessus(v); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; if (vf) poser(fond, vf, v); if (S && vd && voile) { g.globalAlpha = fondre(voile); poser(det, vd, v); g.globalAlpha = 1; }
      // trains, et quelques villes qui scintillent
      g.setTransform(d, 0, 0, d, 0, 0); g.globalCompositeOperation = 'lighter'; const trains = (s: Scene, a: number, vite: number, r0: number) => { if (a < 0.02) return; g.globalAlpha = a; for (const z of s.T.L) { const [x, y] = s.T.step(z, settings.anim ? s.T.vite(z) * vite * dt : 0), X = v.ox + (x + s.x - v.x) * v.k, Y = h / 2 - (y + s.y - v.y) * v.k; if (X > -20 && Y > -20 && X < w + 20 && Y < h + 20) g.drawImage(point!, X - r0, Y - r0, 2 * r0, 2 * r0); } }; const fr = S ? 1 - fondre(voile) : 1; trains(F, fr, 150, 8); if (S) trains(S, fondre(voile), 9, 9);
      if (settings.anim && fr > 0.5) for (let i = 0; i < 46; i++) { const z = F.villes[(i * 97) % F.villes.length], a = Math.sin(t * (0.7 + (i % 7) * 0.13) + i * 1.9); if (a < 0.35) continue; const X = v.ox + (z[0] - v.x) * v.k, Y = h / 2 - (z[1] - v.y) * v.k, e = z[2] * v.k * 0.8; g.globalAlpha = (a - 0.35) * 0.5; g.drawImage(halo!, X - e, Y - e, 2 * e, 2 * e); } g.globalAlpha = 1;
      if (lab.current && P && q.villes) for (const b of lab.current.children as unknown as HTMLElement[]) { const m = q.villes.find((z) => z.id === b.dataset.id); if (!m) continue; const z = P.fwd(m.lon, m.lat), X = v.ox + (z[0] - v.x) * v.k, Y = h / 2 - (z[1] - v.y) * v.k; const bord = g.canvas.clientWidth - q.cadre.d, nom = mot(m.name), long = nom.length * 9 * settings.texte, libre = bord - X - 24, deux = long > libre && nom.includes(' ') && long * .4 < libre, inv = long > libre && !deux; b.classList.toggle('inverse', inv); b.classList.toggle('deuxlignes', deux); b.hidden = X > bord - 8 || bord - q.cadre.g < 400; b.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)${inv ? ' translateX(-100%)' : ''}`; }
    }; raf = requestAnimationFrame(boucle);
    return () => { mort = true; cancelAnimationFrame(raf); o.disconnect(); };
  }, []);
  return <div class={`nuit${sombre ? ' sombre' : ''}${pret ? ' pret' : ''}`}><canvas ref={ref} role="img" aria-label={r && vise ? tr`Réseau ${de(mot(r.name))}, de nuit` : tr`Le réseau ferré français, de nuit`} /><i class="ecran" /><i class="ecran grain" style={{ backgroundImage: bruit() }} />{villes && choisir && <div class={`villes${vise ? ' loin' : ''}`} ref={lab}>{villes.map((m) => <button key={m.id} data-id={m.id} tabIndex={-1} aria-hidden="true" onClick={() => choisir(m.id)}>{mot(m.name)}</button>)}</div>}</div>;
}
