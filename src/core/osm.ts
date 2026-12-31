// Conversion d'une réponse Overpass (OpenStreetMap) en région brute. Sans accès réseau : testable.
import { flatLen, hyp, Projection, simplify, type Flat } from './geo';
import type { Mode, RawRegion } from './region';

type LL = { lat: number; lon: number };
export interface OsmEl { type: 'node' | 'way' | 'relation'; id: number; lat?: number; lon?: number; tags?: Record<string, string>; geometry?: (LL | null)[]; members?: { type: string; role: string; geometry?: (LL | null)[] }[] }

export const HALF_ONLINE = 35_000;
export function queries(b: string, lat: number, lon: number) {
  const q = (s: string, t = 90) => `[out:json][timeout:${t}][bbox:${b}];(${s});out geom;`;
  return {
    rail: q('way[railway~"^(rail|light_rail|subway|tram|narrow_gauge)$"][!service];nwr[railway~"^(station|halt|tram_stop)$"][name];node[place~"^(city|town|village|hamlet|suburb|quarter|neighbourhood)$"][name];'),
    water: q('way[natural=water](if:length()>1200);relation[natural=water];way[waterway~"^(river|canal)$"];way[natural=coastline];', 120),
    land: q('way[landuse~"^(residential|industrial|commercial|retail)$"](if:length()>900);relation[landuse~"^(residential|industrial)$"];way[natural=wood](if:length()>4000);way[landuse=forest](if:length()>4000);relation[landuse=forest];relation[natural=wood];', 120),
    road: q('way[highway~"^(motorway|trunk|primary|secondary|tertiary)$"];way[highway~"^(residential|unclassified|living_street)$"](around:9000,' + `${lat},${lon}` + ');', 120),
  };
}

function clipPoly(p: Flat, H: number): Flat {
  let q = p;
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1]] as const) {
    const o: Flat = [], n = q.length / 2, ins = (i: number) => q[i * 2 + ax] * s <= H;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = ins(i), b = ins(j); if (a) o.push(q[i * 2], q[i * 2 + 1]); if (a !== b) { const t = (H * s - q[i * 2 + ax]) / (q[j * 2 + ax] - q[i * 2 + ax]); o.push(q[i * 2] + t * (q[j * 2] - q[i * 2]), q[i * 2 + 1] + t * (q[j * 2 + 1] - q[i * 2 + 1])); } }
    q = o; if (q.length < 6) return [];
  }
  return [...q, q[0], q[1]];
}
function clipLine(p: Flat, H: number): Flat[] {
  const out: Flat[] = []; let cur: Flat = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    let t0 = 0, t1 = 1; const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1];
    for (const [d, a] of [[dx, p[i]], [dy, p[i + 1]]]) for (const s of [1, -1]) { const D = d * s, Q = H - a * s; if (Math.abs(D) < 1e-9) { if (Q < 0) t0 = 2; } else if (D > 0) t1 = Math.min(t1, Q / D); else t0 = Math.max(t0, Q / D); }
    if (t0 >= t1) { if (cur.length) { out.push(cur); cur = []; } continue; }
    if (!cur.length || t0 > 0) { if (cur.length) out.push(cur); cur = [p[i] + t0 * dx, p[i + 1] + t0 * dy]; }
    cur.push(p[i] + t1 * dx, p[i + 1] + t1 * dy); if (t1 < 1) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur); return out;
}
/** Assemble des tronçons orientés bout à bout. */
function join(ls: Flat[], oriented: boolean): Flat[] {
  const key = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`, start = new Map<string, Flat[]>(), left = new Set(ls);
  const idx = (k: string, l: Flat) => { const a = start.get(k); a ? a.push(l) : start.set(k, [l]); };
  for (const l of ls) { idx(key(l[0], l[1]), l); if (!oriented) idx(key(l[l.length - 2], l[l.length - 1]), l); }
  const rev = (l: Flat) => { const o: Flat = []; for (let i = l.length - 2; i >= 0; i -= 2) o.push(l[i], l[i + 1]); return o; }, out: Flat[] = [];
  for (const l0 of ls) {
    if (!left.delete(l0)) continue; let cur = l0.slice();
    for (const back of oriented ? [false, true] : [false]) for (;;) {
      if (cur[0] === cur[cur.length - 2] && cur[1] === cur[cur.length - 1]) break;
      if (!back) { const k = key(cur[cur.length - 2], cur[cur.length - 1]), n = (start.get(k) ?? []).find((q) => left.has(q)); if (!n) break; left.delete(n); cur.push(...(key(n[0], n[1]) === k ? n : rev(n)).slice(2)); }
      else { const k = key(cur[0], cur[1]), n = [...left].find((q) => key(q[q.length - 2], q[q.length - 1]) === k); if (!n) break; left.delete(n); cur = [...n, ...cur.slice(2)]; }
    }
    out.push(cur);
  }
  return out;
}
/** Mer : la terre est à gauche du trait de côte ; on referme les traits ouverts le long du cadre. */
export function seaPolygons(coast: Flat[], H: number): Flat[][] {
  const lines = join(coast, true), open: Flat[] = [], seas: Flat[][] = [], isles: Flat[] = [];
  for (const l of lines) for (const c of clipLine(l, H)) { if (c.length < 4) continue; const closed = hyp(c[0] - c[c.length - 2], c[1] - c[c.length - 1]) < 1; closed ? isles.push(c) : open.push(c); }
  if (!open.length) return [];
  const pos = (x: number, y: number) => (Math.abs(y - H) < 1 ? x + H : Math.abs(x - H) < 1 ? 2 * H + (H - y) : Math.abs(y + H) < 1 ? 4 * H + (H - x) : 6 * H + (y + H)); // sens horaire depuis le coin haut gauche
  const onB = (x: number, y: number) => Math.abs(Math.abs(x) - H) < 1 || Math.abs(Math.abs(y) - H) < 1;
  const good = open.filter((l) => onB(l[0], l[1]) && onB(l[l.length - 2], l[l.length - 1])), left = new Set(good), C: [number, number, number][] = [[0, -H, H], [2 * H, H, H], [4 * H, H, -H], [6 * H, -H, -H]];
  for (const l0 of good) {
    if (!left.has(l0)) continue; const ring: Flat = []; let l = l0;
    for (let g = 0; g < 500; g++) {
      left.delete(l); ring.push(...l); const e = pos(l[l.length - 2], l[l.length - 1]);
      // eau à droite : depuis la sortie, on longe le cadre en sens horaire jusqu'à l'entrée suivante
      const d = (p: number) => (p - e + 8 * H) % (8 * H); let n = l0, best = d(pos(l0[0], l0[1])) || 8 * H;
      for (const q of left) { const v = d(pos(q[0], q[1])); if (v < best) { best = v; n = q; } }
      for (const c of C.map((c) => [d(c[0]), c[1], c[2]]).filter((c) => c[0] > 0 && c[0] < best).sort((a, b) => a[0] - b[0])) ring.push(c[1], c[2]);
      if (n === l0) break; l = n;
    }
    ring.push(ring[0], ring[1]); seas.push([ring]);
  }
  for (const i of isles) if (seas[0]) seas[0].push(i); return seas;
}

export function fromOsm(meta: { id: string; name: string; area: string; lon: number; lat: number }, els: OsmEl[], pop: number[] | null, gridN: number): RawRegion {
  const pr = new Projection(meta.lon, meta.lat), H = HALF_ONLINE, cell = (2 * H) / gridN;
  const flat = (g?: (LL | null)[]) => { const o: Flat = []; for (const p of g ?? []) if (p) { const [x, y] = pr.fwd(p.lon, p.lat); o.push(Math.round(x), Math.round(y)); } return o; };
  const r: RawRegion = { ...meta, half: H, rails: [], stations: [], places: [], gridN, pop: [], jobs: [], airports: [], water: [], rivers: [], forest: [], urban: [], roads: {} };
  const seen = new Set<string>(), coast: Flat[] = [], jobs = new Float64Array(gridN * gridN), rank: Record<string, number> = { city: 0, town: 1, village: 2, suburb: 3, quarter: 3, neighbourhood: 3, hamlet: 4 };
  const area = (p: Flat) => { let a = 0; for (let i = 0; i + 3 < p.length; i += 2) a += p[i] * p[i + 3] - p[i + 2] * p[i + 1]; return Math.abs(a / 2); };
  const poly = (e: OsmEl, tol: number, amin: number): Flat[][] => {
    const closed = (p: Flat) => p.length >= 8 && hyp(p[0] - p[p.length - 2], p[1] - p[p.length - 1]) < 2;
    if (e.type === 'way') { const p = flat(e.geometry); if (!closed(p) || area(p) < amin) return []; const q = clipPoly(simplify(p, tol).slice(0, -2), H); return q.length ? [[q]] : []; }
    const part = (role: string) => join((e.members ?? []).filter((m) => m.type === 'way' && (m.role || 'outer') === role).map((m) => flat(m.geometry)).filter((p) => p.length >= 4), false).filter((p) => closed(p) && area(p) > amin).map((p) => clipPoly(simplify(p, tol).slice(0, -2), H)).filter((p) => p.length);
    const o = part('outer'); if (!o.length) return []; return [[...o.slice(0, 1), ...(o.length === 1 ? part('inner') : [])], ...o.slice(1).map((x) => [x])];
  };
  for (const e of els) {
    const k = e.type + e.id; if (seen.has(k)) continue; seen.add(k); const t = e.tags ?? {}, rw = t.railway;
    const c = e.lat !== undefined ? pr.fwd(e.lon!, e.lat) : null, first = e.geometry?.find((q) => q) ?? e.members?.find((m) => m.geometry)?.geometry?.find((q) => q), at = c ?? (first ? pr.fwd(first.lon, first.lat) : null), inB = at && Math.abs(at[0]) < H && Math.abs(at[1]) < H;
    if (t.place && e.type === 'node') { if (inB) r.places.push([t.name, Math.round(at[0]), Math.round(at[1]), rank[t.place] ?? 4, parseInt(t.population ?? '0', 10) || 0]); continue; }
    if (rw === 'station' || rw === 'halt' || rw === 'tram_stop') { if (inB && t.usage !== 'tourism' && t.station !== 'miniature' && t.station !== 'funicular') r.stations.push([t.name, Math.round(at[0]), Math.round(at[1]), t.station === 'subway' || t.subway === 'yes' ? 'metro' : rw === 'tram_stop' || t.station === 'light_rail' || (t.tram === 'yes' && t.train !== 'yes') ? 'tram' : 'rail']); continue; }
    if (e.type === 'way' && rw) { if (t.service || t.usage === 'industrial' || t.usage === 'military') continue; const m: Mode = rw === 'subway' ? 'metro' : rw === 'tram' || rw === 'light_rail' ? 'tram' : 'rail'; for (const l of clipLine(flat(e.geometry), H)) r.rails.push([m, t.highspeed === 'yes' ? 1 : 0, l]); continue; }
    if (t.natural === 'coastline') { const p = flat(e.geometry); if (p.length >= 4) coast.push(p); continue; }
    if (t.natural === 'water') { r.water.push(...poly(e, 12, 12_000)); continue; }
    if (t.waterway) { for (const l of clipLine(flat(e.geometry), H)) if (flatLen(l) > 300) r.rivers.push(simplify(l, 12)); continue; }
    if (t.highway) { for (const l of clipLine(flat(e.geometry), H)) (r.roads[/^(res|unc|liv)/.test(t.highway) ? 'local' : t.highway] ??= []).push(simplify(l, 10)); continue; }
    if (t.natural === 'wood' || t.landuse === 'forest') { r.forest.push(...poly(e, 40, 90_000)); continue; }
    if (t.landuse) {
      const ps = poly(e, 25, 20_000); r.urban.push(...ps);
      if (t.landuse !== 'residential') for (const p of ps) { let sx = 0, sy = 0, n = 0; for (let i = 0; i < p[0].length; i += 2) { sx += p[0][i]; sy += p[0][i + 1]; n++; } const i = Math.floor((H - sy / n) / cell), j = Math.floor((sx / n + H) / cell); if (i >= 0 && j >= 0 && i < gridN && j < gridN) jobs[i * gridN + j] += (Math.min(area(p[0]), 2e6) / 1e4) * (t.landuse === 'industrial' ? 1 : 2.5); }
    }
  }
  r.water.push(...seaPolygons(coast, H));
  // Population : grille Meta si disponible, sinon étalement gaussien autour des localités.
  let P = pop;
  if (!P || P.reduce((s, v) => s + v, 0) < 500) {
    const g = new Float64Array(gridN * gridN), dflt = [150_000, 15_000, 1200, 0, 60];
    for (const [, x, y, k, n] of r.places) { const v = n || dflt[k]; if (!v) continue; const sg = Math.max(cell * 0.6, Math.sqrt(v / 3500) * 420), R = Math.ceil((sg * 2.5) / cell), i0 = Math.floor((H - y) / cell), j0 = Math.floor((x + H) / cell); let tot = 0; const w: [number, number][] = [];
      for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) { if (i < 0 || j < 0 || i >= gridN || j >= gridN) continue; const d = hyp(-H + (j + 0.5) * cell - x, H - (i + 0.5) * cell - y), q = Math.exp((-d * d) / (2 * sg * sg)); w.push([i * gridN + j, q]); tot += q; }
      for (const [i, q] of w) g[i] += (v * q) / tot; }
    P = [...g].map(Math.round);
  }
  r.pop = P; const tp = P.reduce((s, v) => s + v, 0), dense = P.map((v) => v ** 1.25), td = dense.reduce((s, v) => s + v, 0) || 1, tj = jobs.reduce((s, v) => s + v, 0);
  r.jobs = dense.map((v, i) => Math.round(0.42 * tp * ((tj ? 0.65 : 1) * (v / td) + (tj ? (0.35 * jobs[i]) / tj : 0)))); return r;
}
