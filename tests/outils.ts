// Petit monde d'essai partagé : trois villes alignées, une voie, des lignes.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect } from 'vitest';
import type { Anchor } from '../src/core/network';
import type { Region } from '../src/core/region';
import { Sim, type Line, type Options } from '../src/core/sim';

/** Trois villes alignées, 12 km d'un bout à l'autre. */
export const toy = (): Region => ({ id: 'essai', name: 'Essai', area: '', lon: 0, lat: 45, half: 20000, places: [['Aville', -6000, 0, 1, 60000], ['Milieu', 0, 0, 1, 40000], ['Bourg', 6000, 0, 1, 60000]], zones: [-6000, 0, 6000].map((x, i) => ({ name: 'z' + i, x, y: 0, pop: 60000, jobs: 25000, size: 1500 })), real: { nodes: [], edges: [], stations: [] }, densN: 10, dens: new Array(100).fill(0), water: [], rivers: [], forest: [], urban: [], roads: {}, airports: [] });
export const P = (x: number, y: number): Anchor => ({ x, y, snap: null });
export const run = (s: Sim, h: number, each?: () => void) => { for (let i = 0; i < h * 3600; i++) { s.step(1); if (each && i % 10 === 0) each(); } };
export const free = (s: Sim) => { const o = new Map<string, [number, number, number][]>(); let hit = 0; // deux trains ne se touchent jamais sur une même voie
  for (const t of s.trains) { if (t.st === 'depot' || !s.path(t)) continue; const p = s.path(t)!, len = s.typeOf(t).len; for (const q of t.ln) { const g = p.legs[q.g], a = Math.max(g.s0, t.s - len), b = Math.min(g.s1, t.s); if (b - a < 1) continue; const u = g.fwd ? [a - g.s0, b - g.s0] : [g.s1 - b, g.s1 - a], k = `${q.e}/${q.k}`, L = o.get(k) ?? []; for (const [x, y, w] of L) if (w !== t.id && Math.min(y, u[1]) - Math.max(x, u[0]) > 3 && !near(s, g.e, u, [x, y])) hit++; L.push([u[0], u[1], t.id]); o.set(k, L); } } return hit; };
/** Dans l'emprise d'une gare, les trains sont sur des voies à quai distinctes. */
const near = (s: Sim, id: number, a: number[], b: number[]) => { const e = s.net.edges.get(id)!, x = Math.max(a[0], b[0]), y = Math.min(a[1], b[1]), m = (n: number) => { const q = s.net.nodes.get(n)!.st; return q ? s.net.stations.get(q)!.len + 30 : 45; }; return y < m(e.a) || x > e.len - m(e.b); };
export function line(s: Sim, stops: number[], type: string, trains: number, every = 10): Line { const l = s.addLine(stops, type, '#f00'); expect(l.error).toBeNull(); s.updateLine(l, { peak: every, off: every, eve: every }); const p = s.suggestDepot(l, 20, 1)!, d = s.buildDepot(p, 20, 1); if (typeof d === 'string') throw new Error(d); s.updateLine(l, { depot: d.id }); expect(s.setFleet(l, trains)).toBeNull(); return l; }
export function base(tracks: number, plats = 4, len = 220, opt?: Options) { const s = new Sim(toy(), 'libre', false, undefined, opt); expect(s.buildTrack(s.net.plan([P(-6000, 0), P(6000, 0)], { kind: 'rail', tracks, elec: true, level: 'auto' }))).toBeNull(); const ids = [-6000, 0, 6000].map((x) => { const r = s.buildStation(s.net.snap(x, 0, 50, 'rail'), 'rail', plats, len); if (typeof r === 'string') throw new Error(r); return r.id; }); return { s, ids }; }
