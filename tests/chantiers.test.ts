import { describe, expect, it } from 'vitest';
import { charge, flux, voitures } from '../src/core/analyse';
import { DAY } from '../src/core/chantier';
import { NO_OPT, Sim } from '../src/core/sim';
import { monthly, price, TARIF, zoneOf } from '../src/core/tarif';
import { base, free, line, P, run, toy } from './outils';

const ON = { ...NO_OPT, chantiers: true };
describe('chantiers', () => {
  it('une ligne se prépare pendant les travaux et ouvre à 4 h du matin', () => {
    const { s, ids } = base(2, 4, 220, ON), l = line(s, ids, 'regio', 4, 15); expect(l.shut).toBe(true); expect(s.trains.length).toBe(4); expect(s.works().length).toBeGreaterThan(3); const t = l.soon; expect((t / 3600) % 24).toBeCloseTo(4, 5); expect(t - s.time).toBeGreaterThan(DAY); run(s, 10); expect(l.trips).toBe(0); expect(s.trains.every((q) => q.st === 'depot')).toBe(true);
    const r = new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))); expect([...r.lines.values()][0].shut).toBe(true); while (s.time < t + 120) s.step(1); expect(l.shut).toBe(false); expect(l.soon).toBe(0); expect(s.works().length).toBe(0); run(s, 6); expect(l.trips).toBeGreaterThan(20); expect(l.cancelled).toBeLessThan(3);
  });
  it('un prolongement n’arrête pas la ligne, qui s’allonge à la livraison', () => {
    const { s, ids } = base(2, 4); const l = line(s, ids, 'regio', 6, 12); run(s, 1); s.setOptions({ chantiers: true }); const n = s.net.nodes.get(s.net.stations.get(ids[2])!.node)!; expect(s.buildTrack(s.net.plan([{ x: n.x, y: n.y, snap: { t: 'node', id: n.id } }, P(12000, 0)], { kind: 'rail', tracks: 2, elec: true, level: 'auto' }))).toBeNull();
    const z = s.buildStation(s.net.snap(12000, 0, 60, 'rail'), 'rail', 4, 220); if (typeof z === 'string') throw new Error(z); s.updateLine(l, { stops: [...ids, z.id] }); expect(l.error).toBeNull(); expect(l.shut).toBe(false); expect(l.eff).toEqual(ids); expect(l.soon).toBeGreaterThan(s.time); run(s, 3); expect(l.trips).toBeGreaterThan(8);
    while (l.soon) s.step(1); expect(l.eff.length).toBe(4); run(s, 5); expect(s.trains.some((t) => t.s > 12500 || t.dir === 1)).toBe(true); expect(free(s)).toBe(0);
  });
  it('élargir une voie en service ralentit les trains, puis la livre', () => {
    const { s, ids } = base(2, 4), l = line(s, ids, 'regio', 6, 12), t0 = s.cycle(l); s.setOptions({ chantiers: true }); const e = s.paths.get(l.id)![0].legs[0].e; expect(s.upgradeEdge(s.net.section(e), 'voie')).toBeNull(); expect(s.net.edges.get(e)!.tracks).toBe(2); expect(s.cycle(l)).toBeGreaterThan(t0 + 100); expect(s.upgradeEdge(e, 'sig')).toMatch(/déjà/);
    s.setOptions({ chantiers: false }); expect(s.net.edges.get(e)!.tracks).toBe(3); expect(s.net.edges.get(e)!.wip).toBeUndefined(); expect(s.cycle(l)).toBe(t0);
  });
});
describe('tarifs', () => {
  it('prix à la distance, par zones ou unique', () => { const t = TARIF(0, 0), a = { x: 0, y: 0 }, b = { x: 15000, y: 0 }; expect(price(t, a, b)).toBeCloseTo(2.95); expect(zoneOf(t, a)).toBe(1); expect(zoneOf(t, b)).toBe(3); expect(price({ ...t, mode: 'zone' }, a, b)).toBeCloseTo(3.7); expect(price({ ...t, mode: 'plat' }, a, b)).toBe(1.3); expect(monthly(t, a, b)).toBe(78); });
  it('plus cher : moins de voyageurs ; les recettes suivent les prix', () => {
    const { s, ids } = base(2, 4); line(s, ids, 'regio', 6, 12); s.step(1); const A = s.trial(s.tarif)!, B = s.trial({ ...s.tarif, base: 4 })!, F = s.trial({ ...s.tarif, base: 0, km: 0 })!; expect(B.total).toBeLessThan(A.total * 0.9); expect(F.total).toBeGreaterThan(A.total * 1.05); expect(F.rev).toBe(0); expect(A.total).toBe(s.asg!.total);
    run(s, 6); const got = s.led.billets; expect(got).toBeGreaterThan(0); s.setTarif({ base: 0, km: 0 }); for (const q of s.stats.values()) q.waiting = []; for (const t of s.trains) { t.load = []; t.pax = 0; } run(s, 1); expect(s.led.billets - got).toBeLessThan(1);
  });
});
describe('villes et cartes', () => {
  it('un quartier bien desservi grandit plus vite qu’un quartier à l’écart', () => { const { s, ids } = base(2, 4); line(s, [ids[0], ids[1]], 'regio', 6, 12); const p0 = s.demand.z[0].pop; run(s, 24 * 6); expect(s.grow[0]).toBeGreaterThan(1.002); expect(s.grow[2]).toBeLessThan(s.grow[0]); expect(s.demand.z[0].pop).toBeGreaterThan(p0); const r = new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(r.demand.z[0].pop / s.demand.z[0].pop).toBeCloseTo(1, 2); });
  it('flux, saturation et voitures', () => { const { s, ids } = base(1, 2), l = line(s, ids, 'regio', 4, 20); expect(voitures(s).length).toBeGreaterThan(0); run(s, 5); const f = flux(s), c = charge(s), e = s.paths.get(l.id)![0].legs[0].e; expect(f.get(e)).toBeGreaterThan(50); expect(c.get(e)!.n).toBe(3); expect(c.get(e)!.r).toBeGreaterThan(0.3); const v = voitures(s); expect(v[0].n).toBeGreaterThan(v[v.length - 1].n - 1); });
});
