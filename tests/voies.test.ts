import { describe, expect, it } from 'vitest';
import { lanesOf } from '../src/core/network';
import { base, free, line, run } from './outils';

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
