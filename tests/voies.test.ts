import { describe, expect, it } from 'vitest';
import type { Anchor } from '../src/core/network';
import { lanesOf } from '../src/core/network';
import type { Region } from '../src/core/region';
import { Sim, type Line } from '../src/core/sim';

/** Trois villes alignées, 12 km d'un bout à l'autre. */
export const toy = (): Region => ({ id: 'essai', name: 'Essai', area: '', lon: 0, lat: 45, half: 20000, places: [['Aville', -6000, 0, 1, 60000], ['Milieu', 0, 0, 1, 40000], ['Bourg', 6000, 0, 1, 60000]], zones: [-6000, 0, 6000].map((x, i) => ({ name: 'z' + i, x, y: 0, pop: 60000, jobs: 25000, size: 1500 })), real: { nodes: [], edges: [], stations: [] }, densN: 10, dens: new Array(100).fill(0), water: [], rivers: [], forest: [], urban: [], roads: {}, airports: [] });
export const P = (x: number, y: number): Anchor => ({ x, y, snap: null });
export const run = (s: Sim, h: number, each?: () => void) => { for (let i = 0; i < h * 3600; i++) { s.step(1); if (each && i % 10 === 0) each(); } };
export const free = (s: Sim) => { const o = new Map<string, [number, number, number][]>(); let hit = 0; // deux trains ne se touchent jamais sur une même voie
  for (const t of s.trains) { if (t.st === 'depot' || !s.path(t)) continue; const p = s.path(t)!, len = s.typeOf(t).len; for (const q of t.ln) { const g = p.legs[q.g], a = Math.max(g.s0, t.s - len), b = Math.min(g.s1, t.s); if (b - a < 1) continue; const u = g.fwd ? [a - g.s0, b - g.s0] : [g.s1 - b, g.s1 - a], k = `${q.e}/${q.k}`, L = o.get(k) ?? []; for (const [x, y, w] of L) if (w !== t.id && Math.min(y, u[1]) - Math.max(x, u[0]) > 3 && !near(s, g.e, u, [x, y])) hit++; L.push([u[0], u[1], t.id]); o.set(k, L); } } return hit; };
/** Dans l'emprise d'une gare, les trains sont sur des voies à quai distinctes. */
const near = (s: Sim, id: number, a: number[], b: number[]) => { const e = s.net.edges.get(id)!, x = Math.max(a[0], b[0]), y = Math.min(a[1], b[1]), m = (n: number) => { const q = s.net.nodes.get(n)!.st; return q ? s.net.stations.get(q)!.len + 30 : 45; }; return y < m(e.a) || x > e.len - m(e.b); };
export function line(s: Sim, stops: number[], type: string, trains: number, every = 10): Line { const l = s.addLine(stops, type, '#f00'); expect(l.error).toBeNull(); s.updateLine(l, { peak: every, off: every, eve: every }); const p = s.suggestDepot(l, 20, 1)!, d = s.buildDepot(p, 20, 1); if (typeof d === 'string') throw new Error(d); s.updateLine(l, { depot: d.id }); expect(s.setFleet(l, trains)).toBeNull(); return l; }
function base(tracks: number, plats = 4) { const s = new Sim(toy(), 'libre', false); expect(s.buildTrack(s.net.plan([P(-6000, 0), P(6000, 0)], { kind: 'rail', tracks, elec: true, level: 'auto' }))).toBeNull(); const ids = [-6000, 0, 6000].map((x) => { const r = s.buildStation(s.net.snap(x, 0, 50, 'rail'), 'rail', plats, 220); if (typeof r === 'string') throw new Error(r); return r.id; }); return { s, ids }; }

describe('sections à plus de deux voies', () => {
  it('répartit les voies par sens, celle du milieu servant aux deux', () => {
    expect(lanesOf(2, true, true)).toEqual([1]); expect(lanesOf(2, true, false)).toEqual([0]); expect(lanesOf(3, true, true)).toEqual([2, 1]); expect(lanesOf(3, false, true)).toEqual([0, 1]); expect(lanesOf(4, true, true)).toEqual([3, 2]); expect(lanesOf(5, false, true)).toEqual([0, 1, 2]);
  });
  it('le plan des gares suit le nombre de voies, sans chevauchement', () => {
    for (const tr of [3, 4, 5, 6]) for (const q of [1, 2, 3, 4, 6, 9]) { const { s, ids } = base(tr, q), y = s.net.layout(s.net.stations.get(ids[1])!); expect(y.tracks.length).toBe(Math.max(q, tr)); const t = [...y.tracks].sort((a, b) => a - b); for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBeGreaterThan(4); for (const [a, b] of y.plats) for (const v of y.tracks) expect(v > a - 1.5 && v < b + 1.5).toBe(false); for (const E of y.ends) { expect(E.length).toBe(y.tracks.length); expect(new Set(E.map((v) => v.toFixed(1))).size).toBe(tr); } }
  });
  it('coûtent de plus en plus cher, et s’ajoutent à une voie existante sans déranger les trains', () => {
    const { s, ids } = base(2), l = line(s, ids, 'regio', 4), e = s.paths.get(l.id)![0].legs[0].e; run(s, 2); const c = [2, 3, 4].map((n) => s.net.edgeCost(s.net.edges.get(e)!, n)); expect(c[1]).toBeGreaterThan(c[0]); expect(c[2] - c[1]).toBeCloseTo(c[1] - c[0], -4);
    const st = s.trains.map((t) => [t.st, t.s]); expect(s.upgradeEdge(s.net.section(e), 'voie')).toBeNull(); expect(s.net.edges.get(e)!.tracks).toBe(3); expect(s.trains.map((t) => [t.st, t.s])).toEqual(st); run(s, 1); expect(l.trips).toBeGreaterThan(8);
  });
  for (const tr of [3, 4]) it(`${tr} voies : les rapides doublent les lents, sans jamais se toucher`, () => {
    const { s, ids } = base(tr, 4), slow = line(s, ids, 'diesel', 6, 6), fast = line(s, [ids[0], ids[2]], 'flirt', 5, 7), ahead = new Map<string, boolean>(); let over = 0, hit = 0, both = 0;
    run(s, 8, () => {
      hit += free(s); const on = s.trains.filter((t) => t.dir < 2 && t.st !== 'term' && t.st !== 'depot'); // la voie centrale ne sert qu'à un sens à la fois
      if (tr === 3) { const m = new Map<number, Set<boolean>>(); for (const t of s.trains) for (const q of t.ln) if (q.k === 1 && t.st !== 'depot') { const g = s.path(t)!.legs[q.g]; if (t.s > g.s0 && t.s - s.typeOf(t).len < g.s1) { const k = m.get(q.e) ?? new Set(); k.add(g.fwd); m.set(q.e, k); } } for (const k of m.values()) if (k.size > 1) both++; }
      for (const a of on) for (const b of on) if (a.line === fast.id && b.line === slow.id && a.dir === b.dir) { const k = `${a.id}/${b.id}/${a.sched}/${b.sched}`, f = a.s > b.s; if (ahead.get(k) === false && f) over++; ahead.set(k, f); }
    });
    expect(hit).toBe(0); expect(both).toBe(0); expect(over).toBeGreaterThan(5); expect(fast.trips).toBeGreaterThan(60); expect(slow.trips).toBeGreaterThan(80); expect(Math.max(...s.trains.map((t) => t.wait))).toBeLessThan(600);
  });
});
