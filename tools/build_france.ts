// usage : npx tsx tools/build_france.ts BRUT.json → public/regions/france.bin
// Carte des grandes lignes : un graphe simple tiré des tracés de SNCF Réseau, avec vitesses, nombre de voies et électrification réels.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { at, cumul, hyp, nearestOn, Projection, SegGrid, type Flat } from '../src/core/geo';
import { importNetwork, nameAt } from '../src/core/importer';
import type { RawRegion, RawSite, Region, Zone } from '../src/core/region';

type Attr = [number, string, Flat][];
const raw = JSON.parse(readFileSync(process.argv[2], 'utf8')) as RawRegion & { attr: Record<'v' | 'n' | 'e', Attr>; freq: Record<string, number>; ailleurs: Flat[][]; rails: ['rail', number, Flat, string][] };
const real = importNetwork(raw, { cell: 80, dil: 1, hole: 10, spur: 9000, reach: 1600, vmax: 160, vmin: 40, z: 4 });
const index = (A: Attr) => { const g = new SegGrid<number>(1000); A.forEach((q, i) => g.add(q[2], i)); return (x: number, y: number, r: number) => { const o = new Map<string, [number, number]>(); for (const i of g.near(x, y, r)) { const d = nearestOn(A[i][2], x, y).d; if (d < r && d < (o.get(A[i][1])?.[1] ?? 1e9)) o.set(A[i][1], [A[i][0], d]); } return [...o.values()].sort((a, b) => a[1] - b[1]); }; };
const V = index(raw.attr.v), N = index(raw.attr.n), E = index(raw.attr.e), med = (a: number[], f = 0.5) => a.sort((x, y) => x - y)[Math.floor(a.length * f)];
for (const e of real.edges) {
  const c = cumul(e.pts), L = c[c.length - 1], n = Math.max(2, Math.round(L / 500)), vs: number[] = [], tr: number[] = []; let el = 0;
  for (let i = 0; i < n; i++) { const q = at(e.pts, c, ((i + 0.5) * L) / n), v = V(q.x, q.y, 260).map((a) => a[0]); vs.push(v.length ? Math.max(...v) : 0); const t = N(q.x, q.y, 200); if (t.length) tr.push(Math.min(4, t.reduce((a, b) => a + b[0], 0))); if (E(q.x, q.y, 260).length) el++; }
  for (let i = 0; i < n; i++) if (!vs[i]) vs[i] = vs.slice(0, i).reverse().find((v) => v) ?? vs.slice(i).find((v) => v) ?? 90;
  // paliers d'au moins 1,5 km : la vitesse la plus basse l'emporte sur un tronçon trop court
  const w = vs.map((v, i) => { const a = vs.slice(Math.max(0, i - 1), i + 2).sort((x, y) => x - y); return a[Math.floor((a.length - 1) / 2)]; }), S: [number, number][] = [];
  w.forEach((v, i) => { const end = Math.round(((i + 1) * L) / n), p = S[S.length - 1], q = Math.max(30, Math.min(320, Math.round(v / 10) * 10)); if (p && p[1] === q) p[0] = end; else if (p && p[0] - (S[S.length - 2]?.[0] ?? 0) < 1500) { p[0] = end; p[1] = Math.min(p[1], q); } else S.push([end, q]); });
  e.v = med(w.slice()); e.vs = S; e.tracks = tr.length ? med(tr, 0.4) : 1; if (el < n * 0.8) e.diesel = 1;
}
for (const s of real.stations) { const f = raw.freq[s.name] ?? 0; s.platforms = f > 4e7 ? 16 : f > 1.5e7 ? 12 : f > 5e6 ? 9 : f > 2e6 ? 6 : f > 5e5 ? 4 : 3; }
// Zones : un bassin de vie par case, plus fin autour des grandes villes
const G = raw.gridN, cell = (2 * raw.half) / G, zones: Zone[] = [];
const rec = (i: number, j: number, n: number) => {
  let p = 0, w = 0, sx = 0, sy = 0, jb = 0;
  for (let a = i; a < Math.min(G, i + n); a++) for (let b = j; b < Math.min(G, j + n); b++) { const q = raw.pop[a * G + b], e = raw.jobs[a * G + b], t = (q + e) ** 1.3; p += q; jb += e; w += t; sx += t * (-raw.half + (b + 0.5) * cell); sy += t * (raw.half - (a + 0.5) * cell); }
  if (p + jb < 1500) return; if ((n > 16 && p + jb > 50000) || (n > 8 && p + jb > 160000) || (n > 4 && p + jb > 420000)) { const h = n / 2; rec(i, j, h); rec(i, j + h, h); rec(i + h, j, h); rec(i + h, j + h, h); return; }
  zones.push({ name: '', x: Math.round(sx / w), y: Math.round(sy / w), pop: p, jobs: jb, size: Math.round(n * cell) });
};
for (let i = 0; i < G; i += 32) for (let j = 0; j < G; j += 32) rec(i, j, 32);
for (const z of zones) z.name = nameAt(raw.places, z.x, z.y);
const M = G / 2, dens = new Array(M * M).fill(0); raw.pop.forEach((p, k) => { dens[Math.floor(Math.floor(k / G) / 2) * M + Math.floor((k % G) / 2)] += p; });
// Grands sites de fret, placés à la main d'après leur commune
const FRET: RawSite[] = [
  ['Port du Havre', 'port', 0.17, 49.475, 400], ['Raffinerie de Gonfreville', 'raffinerie', 0.26, 49.49, 300], ['Port de Marseille-Fos', 'port', 4.87, 43.42, 400], ['Port de Dunkerque', 'port', 2.19, 51.02, 350], ['Aciérie de Dunkerque', 'siderurgie', 2.3, 51.04, 350],
  ['Aciérie de Florange', 'siderurgie', 6.13, 49.33, 250], ['Port de Nantes-Saint-Nazaire', 'port', -2.13, 47.32, 300], ['Port de Rouen', 'agro', 1.03, 49.42, 300], ['Port de La Pallice', 'agro', -1.21, 46.16, 220], ['Port de Strasbourg', 'port', 7.79, 48.56, 250], ['Port de Bassens', 'agro', -0.53, 44.9, 180],
  ['Port de Gennevilliers', 'port', 2.28, 48.94, 300], ['Triage de Valenton', 'logistique', 2.46, 48.75, 250], ['Plateforme de Dourges', 'logistique', 2.97, 50.42, 300], ['Plateforme de Vénissieux', 'logistique', 4.89, 45.71, 250], ['Plateforme de Perpignan', 'logistique', 2.84, 42.68, 250], ['Plateforme de Fenouillet', 'logistique', 1.4, 43.68, 150], ['Plateforme de Cavaillon', 'logistique', 5.03, 43.82, 130],
  ['Usine automobile de Sochaux', 'auto', 6.83, 47.515, 300], ['Usine automobile de Mulhouse', 'auto', 7.41, 47.79, 250], ['Usine automobile de Rennes', 'auto', -1.72, 48.055, 200], ['Usine automobile de Valenciennes', 'auto', 3.6, 50.38, 250], ['Usine automobile de Poissy', 'auto', 2.05, 48.94, 180],
  ['Vallée de la chimie', 'raffinerie', 4.85, 45.66, 300], ['Usine chimique de Tavaux', 'chimie', 5.42, 47.05, 220], ['Usine chimique de Pont-de-Claix', 'chimie', 5.7, 45.12, 180], ['Usine chimique de Lacq', 'chimie', -0.63, 43.41, 250], ['Carrières de Thouars', 'materiaux', -0.21, 46.98, 200], ['Carrières de Voutré', 'materiaux', -0.29, 48.13, 200], ['Silos de Châlons', 'agro', 4.36, 48.96, 200],
], PR = new Projection(raw.lon, raw.lat), fret = FRET.map(([n, k, x, y, ha]): RawSite => { const p = PR.fwd(x, y); let b = { d: 1e9, x: 0, y: 0 }; for (const e of real.edges) { const q = nearestOn(e.pts, p[0], p[1]); if (q.d < b.d) b = q; } // les embranchements de fret ne figurent pas sur la carte : le site se rapproche de la voie la plus proche
  const f = Math.min(1, 800 / b.d); if (b.d > 8000) console.log('site loin des voies', n, Math.round(b.d)); return [n, k, Math.round(b.x + (p[0] - b.x) * f), Math.round(b.y + (p[1] - b.y) * f), ha]; });
const { id, name, area, lon, lat, half, places, water, rivers, forest, urban, roads, airports, ailleurs } = raw, r: Region = { id, name, area, lon, lat, half, places: places.filter((p) => p[3] < 3 || p[4] > 15000), zones, real, densN: M, dens, water, rivers, forest, urban, roads, airports, fret, grand: true, ailleurs };
const out = process.argv[3] ?? 'public/regions/france.bin'; writeFileSync(out, gzipSync(JSON.stringify(r), { level: 9 }));
const list = JSON.parse(readFileSync('public/regions/index.json', 'utf8')).filter((m: any) => m.id !== id); if (!process.argv[3]) writeFileSync('public/regions/index.json', JSON.stringify([{ id, name, area, lon, lat, pop: zones.reduce((s, z) => s + z.pop, 0), stations: real.stations.length, km: Math.round(real.edges.reduce((s, e) => s + cumul(e.pts).at(-1)!, 0) / 1000), grand: true }, ...list]));
const km = (f: (e: (typeof real.edges)[number]) => unknown) => Math.round(real.edges.reduce((s, e) => s + (f(e) ? cumul(e.pts).at(-1)! : 0), 0) / 1000), deg = new Map<number, number>(); for (const e of real.edges) for (const k of [e.a, e.b]) deg.set(k, (deg.get(k) ?? 0) + 1);
console.log(`${Math.round(statSync(out).size / 1000)} ko`, `zones ${zones.length}`, `arêtes ${real.edges.length}`, `gares ${real.stations.length}`, `km ${km(() => 1)}`, `grande vitesse ${km((e) => e.v >= 250)}`, `voie unique ${km((e) => e.tracks < 2)}`, `diesel ${km((e) => e.diesel)}`, `points ${real.edges.reduce((s, e) => s + e.pts.length / 2, 0)}`, 'absentes', Object.keys(raw.freq).filter((k) => !real.stations.some((s) => s.name === k)).join(', '));
console.log('courtes', real.edges.filter((e) => cumul(e.pts).at(-1)! < 800).length, 'impasses sans gare', [...deg].filter(([k, d]) => d === 1 && !real.stations.some((s) => s.node === k)).length);
