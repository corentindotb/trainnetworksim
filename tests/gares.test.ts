import { describe, expect, it } from 'vitest';
import { entretien, gene, jauge, loyers, NU, plafond, prix } from '../src/core/gares';
import { Sim } from '../src/core/sim';
import { base, line, run, toy } from './outils';

describe('gares à aménager', () => {
  it('une gare soignée attire du monde, rapporte des loyers et coûte à entretenir', () => {
    const { s, ids } = base(2), l = line(s, ids, 'regio', 4); run(s, 24); const before = s.asg!.total; s.opt.villes = false;
    expect(s.amenager(ids[0], 'com', 2)).toMatch(/bâtiment/); for (const i of ids) { expect(s.amenager(i, 'bat', 2)).toBeNull(); expect(s.amenager(i, 'com', 8)).toBeNull(); expect(s.amenager(i, 'park', 2)).toBeNull(); expect(s.amenager(i, 'esc', 1)).toBeNull(); s.soigner(i, 2); } run(s, 1); expect(s.asg!.total).toBeGreaterThan(before * 1.04);
    const g = s.hist[s.hist.length - 1].led.gares; run(s, 48); const h = s.hist[s.hist.length - 1]; expect(h.led.loyers).toBeGreaterThan(1e4); expect(h.led.gares).toBeLessThan(g * 1.5); expect(s.net.stations.get(ids[0])!.am!.etat).toBeGreaterThan(0.75); expect(l.fleet).toBe(4);
    const S = Object.assign(new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON())))); expect(S.net.stations.get(ids[0])!.am).toEqual(s.net.stations.get(ids[0])!.am); // les aménagements survivent à l'enregistrement
    s.soigner(ids[0], 0); run(s, 24 * 8); expect(s.net.stations.get(ids[0])!.am!.etat).toBeLessThan(0.6);
  });
  it('agrandir coûte, réduire est gratuit, et annuler rend l’argent', () => {
    const { s, ids } = base(2), q = s.net.stations.get(ids[0])!; s.diff = { ...s.diff, infinite: false }; s.money = 1e8; expect(s.amenager(ids[0], 'bat', 1)).toBeNull(); expect(s.money).toBe(1e8 - s.net_(3e6)); expect(plafond(q, 'com')).toBe(3); s.amenager(ids[0], 'com', 3); s.amenager(ids[0], 'bat', 0); expect(q.am).toMatchObject({ bat: 0, com: 0 }); expect(prix(q, 'bat', 0)).toBe(0); s.undoLast(); s.undoLast(); s.undoLast(); expect(s.money).toBeCloseTo(1e8, 0); expect(s.net.stations.get(ids[0])!.am).toBeUndefined();
    s.money = 1; expect(s.amenager(ids[0], 'bat', 3)).toMatch(/Fonds/); expect(entretien(q, { ...NU(), bat: 2, ent: 2 })).toBeGreaterThan(entretien(q, { ...NU(), bat: 2, ent: 0 }) * 3); expect(loyers({ ...NU(), com: 3, bat: 1 }, 10000).com).toBeGreaterThan(loyers({ ...NU(), com: 3, bat: 1 }, 500).com);
  });
  it('des quais bondés ralentissent les arrêts', () => {
    expect(gene(0.3)).toBe(1); expect(gene(1)).toBeCloseTo(1.5); expect(gene(9)).toBe(2.5); const stop = (n: number) => { const { s, ids } = base(2), l = line(s, ids, 'regio', 3); run(s, 2); const c = jauge(s.net.stations.get(ids[1])!, s.net.layout(s.net.stations.get(ids[1])!)); let tot = 0, k = 0; for (let i = 0; i < 7200; i++) { const q = s.stat(ids[1]); q.waiting = [{ to: ids[2], fin: ids[2], n: Math.round(n * c), t: s.time, pr: 2 }]; q.n = Math.round(n * c); s.step(1); for (const t of s.trains) if (t.st === 'dwell' && t.stop === 2 && t.dir === 0 && t.ta === s.time) { tot += (t.t - t.ta) / (1 + (t.mv! + t.on!)); k++; } } expect(l.fleet).toBe(3); return tot / k; };
    expect(stop(2)).toBeGreaterThan(stop(0.5) * 1.3);
  });
});
