import { describe, expect, it } from 'vitest';
import { reste, stopFront } from '../src/core/routing';
import { Sim } from '../src/core/sim';
import { base, free, line, P, run, toy } from './outils';

describe('quais attribués', () => {
  it('chaque ligne garde ses voies, sans blocage', () => {
    const { s, ids } = base(2, 4), a = line(s, ids, 'regio', 4, 12), b = line(s, [ids[0], ids[2]], 'diesel', 5, 14); for (const i of ids) s.spread(i); const U = s.usersOf(ids[1]).filter((u) => u.stop); expect(U.length).toBe(2); expect(U[0].l.quais[ids[1]][U[0].d]).not.toEqual(U[1].l.quais[ids[1]][U[1].d]);
    const T = s.usersOf(ids[0]); expect(T.length).toBe(2); expect(T.every((u) => u.term)).toBe(true); const all = T.flatMap((u) => u.l.quais[ids[0]][0]!); expect(new Set(all).size).toBe(4);
    let bad = 0, hit = 0; run(s, 5, () => { hit += free(s); for (const t of s.trains) if (t.st === 'dwell' || t.st === 'term') for (const q of t.vq) { const l = s.lines.get(t.line)!, z = l.quais[q.st]?.[(t.dir & 1) as 0 | 1]; if (z && !z.includes(q.k) && t.wait < 1) bad++; } }); expect(hit).toBe(0); expect(bad).toBeLessThan(10); expect(a.trips).toBeGreaterThan(30); expect(b.trips).toBeGreaterThan(25);
    s.setQuais(T[0], ids[0], null); expect(T[0].l.quais[ids[0]]).toBeUndefined();
  });
  it('les voies se numérotent dans l’ordre du plan', () => { const { s, ids } = base(4, 2), Y = s.net.layout(s.net.stations.get(ids[1])!); const o = Y.tracks.map((v, k) => [v, Y.nom[k]] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1]); expect(o).toEqual(['1', 'D1', 'D2', '2']); });
});
describe('correspondances à pied et gares souterraines', () => {
  const two = () => { const { s, ids } = base(2, 4); expect(s.buildTrack(s.net.plan([P(-300, 700), P(-300, 6000)], { kind: 'metro', tracks: 2, elec: true, level: 'tunnel' }))).toBeNull(); const m = [700, 3300, 6000].map((y) => { const r = s.buildStation(s.net.snap(-300, y, 50, 'metro'), 'metro', 2, 60); if (typeof r === 'string') throw new Error(r); return r; }); return { s, ids, m }; };
  it('une gare posée sur un tunnel est souterraine et coûte plus cher', () => { const { s, ids, m } = two(); expect(s.net.layout(m[1]).under).toBe(true); expect(s.net.layout(s.net.stations.get(ids[1])!).under).toBe(false); expect(s.net.stationCost('rail', 2, 220, 0, 0, true)).toBeGreaterThan(5 * s.net.stationCost('rail', 2, 220, 0, 0)); const r = s.buildStation(P(3000, 3000), 'rail', 2, 220, true); expect(typeof r === 'object' && s.net.layout(r).under).toBe(true); });
  it('le passage ouvre des trajets avec correspondance, et suit les sauvegardes', () => {
    const { s, ids, m } = two(); line(s, ids, 'regio', 4, 12); const l = s.addLine(m.map((q) => q.id), 'metro52', '#00f'), p = s.net.planDepot(-600, 2000, 'metro', 10, 1), d = s.buildDepot(p, 10, 1); if (typeof d === 'string') throw new Error(d); expect(s.setFleet(l, 4)).toBeNull(); s.step(1);
    const far = () => { const A = s.asg!; return A.cost[A.idx.get(ids[0])! * A.n + A.idx.get(m[2].id)!]; }; expect(far()).toBe(Infinity); expect(s.net.around(ids[1])[0].id).toBe(m[0].id); expect(s.link(ids[1], m[0].id)).toBeNull(); s.step(1); expect(far()).toBeLessThan(60);
    const r = new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(r.net.linked(m[0].id, ids[1])).toBe(true); s.undoLast(); expect(s.net.links.length).toBe(0); s.link(ids[1], m[0].id); s.demolish('station', m[0].id); expect(s.net.links.length).toBe(0);
  });
});

it('à bord, le temps annoncé avant l’arrêt tient compte du retard pris depuis le dernier', () => {
  // voie unique chargée : des trains partent ou s'arrêtent en retard sans que leur retard soit encore compté
  const { s, ids } = base(1, 2); line(s, ids, 'regio', 4, 10); const A = new Map<number, { stop: number; dit: [number, number, number][] }>(); let n = 0, neuf = 0, vieux = 0, folie = 0;
  run(s, 6, () => { for (const t of s.trains) {
    const a = A.get(t.id); if (a && (t.st !== 'run' || t.stop !== a.stop)) { for (const [quand, e, h] of a.dit) { const vrai = s.time - quand; n++; neuf += Math.abs(e - vrai); vieux += Math.abs(h - vrai); if (vrai > 150 && e < 60) folie++; } A.delete(t.id); }
    if (t.st !== 'run' || t.dir > 1) continue; const p = s.path(t)!, i = t.stop, len = s.typeOf(t).len, D = Math.max(0, stopFront(p, i, len) - t.s), b = A.get(t.id) ?? { stop: i, dit: [] }; b.dit.push([s.time, reste(t, p, i, D, len, s.time), Math.max(0, t.sched + p.arr[i] + Math.max(0, t.delay) - s.time)]); A.set(t.id, b);
  } });
  expect(n).toBeGreaterThan(1500); expect(neuf / n).toBeLessThan(25); expect(neuf).toBeLessThanOrEqual(vieux); expect(folie).toBe(0);
});
