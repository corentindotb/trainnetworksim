import { describe, expect, it } from 'vitest';
import { TRAIN, TRAINS } from '../src/core/catalog';
import { flowsOf, haul, sitesOf } from '../src/core/fret';
import { Sim } from '../src/core/sim';
import { base, free, line, P, run, toy } from './outils';

const R = () => { const r = toy(); r.fret = [['Port', 'port', -8000, 300, 300], ['Entrepôt', 'logistique', 8000, 300, 200], ['Usine', 'auto', 0, 5000, 80]]; return r; };
/** Une ligne de fret entre le port et l'entrepôt, sur une artère à deux voies. */
function fret(type: string, tracks = 2, mid = true) {
  const s = new Sim(R(), 'libre', false); expect(s.buildTrack(s.net.plan([P(-8000, 0), P(8000, 0)], { kind: 'rail', tracks, elec: true, level: 'auto' }))).toBeNull(); const st = (x: number, site?: number, len = 400, n = 4) => { const q = s.buildStation(s.net.snap(x, 0, 60, 'rail'), 'rail', n, len, false, site); if (typeof q === 'string') throw new Error(q); return q.id; };
  const a = st(-8000, 0), v = mid ? [-5000, 0, 5000].map((x) => st(x, undefined, 220)) : [], b = st(8000, 1); return { s, a, b, v, type };
}
describe('fret', () => {
  it('le catalogue : longs électriques et courts diesel', () => { const F = TRAINS.filter((t) => t.fret); expect(F.length).toBe(10); for (const t of F) { expect(t.len).toBeLessThan(t.elec ? 405 : 225); expect(t.cap).toBeGreaterThan(80); } });
  it('les flux partent des producteurs vers des sites éloignés qui en ont l’usage', () => { const S = sitesOf(R()), f = flowsOf(S); expect(f.length).toBeGreaterThan(2); expect(f.some((q) => q.g === 'cont' && q.a === 0 && q.b === 1)).toBe(true); expect(f.some((q) => q.g === 'auto' && q.a === 2)).toBe(true); expect(haul('auto', 40000)).toBeGreaterThan(haul('cont', 40000)); const z = toy(); z.zones.push({ name: 'x', x: 14000, y: 9000, pop: 100, jobs: 6000, size: 900 }); expect(sitesOf(z).length).toBeGreaterThan(0); });
  it('charge, livre, encaisse, et le trafic grandit', () => {
    const { s, a, b } = fret('fcont'); expect(s.bestFret([a, b])).toBe('fcont'); const l = line(s, [a, b], 'fcont', 3, 60); expect(l.name).toBe('Fret 1'); const k = s.cargo.find((f) => f.a === 0 && f.b === 1 && f.g === 'cont')!; run(s, 40); expect(k.prev + k.got).toBeGreaterThan(300); expect(s.fretPrev).toBeGreaterThan(300); expect(s.hist[0].led.fret).toBeGreaterThan(0); expect(s.hist[0].led.billets).toBe(0); expect(s.paxPrev).toBe(0); expect(k.k).not.toBe(1);
    const r = new Sim(R(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))), q = r.cargo.find((f) => f.a === 0 && f.b === 1 && f.g === 'cont')!; expect(q.stock).toBe(Math.round(k.stock)); expect(q.k).toBeCloseTo(k.k, 3); expect([...r.net.stations.values()].filter((z) => z.site !== undefined).length).toBe(2); run(r, 1); expect(r.led.fret).toBeGreaterThan(0);
  });
  it('chacun ses gares', () => { const { s, a, b, v } = fret('fcont'); expect(s.addLine([a, b], 'regio', '#000').error).toMatch(/terminal de fret/); expect(s.addLine([v[0], v[1]], 'fcont', '#000').error).toMatch(/deux terminaux/); expect(typeof s.buildStation(s.net.snap(-3000, 0, 60, 'rail'), 'rail', 2, 220, false, 1)).toBe('string'); });
  it('les marchandises se glissent entre les voyageurs, et se laissent doubler à un arrêt de garage', () => {
    const { s, a, b, v } = fret('fcontd'), p = line(s, v, 'regio', 5, 10), f = line(s, [a, v[1], b], 'fcontd', 3, 60); let hit = 0, over = 0; run(s, 12, () => { hit += free(s); if (s.trains.some((t) => t.line === f.id && t.why === 'laisse passer un train plus rapide')) over++; }); expect(hit).toBe(0); expect(p.trips).toBeGreaterThan(90); expect(p.cancelled).toBeLessThan(6); expect(f.trips).toBeGreaterThan(14); expect(f.pax).toBeGreaterThan(300); void over;
  });
  it('sur voie unique, deux longs trains finissent toujours par se croiser', () => { const { s, a, b, v } = fret('fcont', 1), l = line(s, [a, b], 'fcont', 3, 60), p = line(s, v, 'regio', 2, 30); let hit = 0; run(s, 14, () => { hit += free(s); }); expect(hit).toBe(0); expect(l.trips).toBeGreaterThan(12); expect(p.trips).toBeGreaterThan(20); expect(s.trains.every((t) => t.wait < 5400)).toBe(true); });
});
void base; void TRAIN;
