import { describe, expect, it } from 'vitest';
import { coupled, TRAIN } from '../src/core/catalog';
import { OMNIBUS, pattern, Sim } from '../src/core/sim';
import { base, free, line, run, toy } from './outils';

describe('omnibus et express', () => {
  it('mêle les départs régulièrement', () => {
    const o = (...n: number[]) => pattern(n.map((q) => ({ name: '', skip: [], n: q }))).join(''); expect(o(1)).toBe('0'); expect(o(1, 1)).toBe('01'); expect(o(2, 1)).toBe('010'); expect(o(3, 1)).toMatch(/^0*10*$/); expect(o(1, 1, 1)).toBe('012'); expect(o(0, 0)).toBe('0');
  });
  it('l’express saute les arrêts choisis, arrive plus tôt et transporte des voyageurs', () => {
    const { s, ids } = base(2, 4), l = line(s, ids, 'regio', 6, 10); s.updateLine(l, { sv: [OMNIBUS(), { name: 'Express', skip: [ids[1]], n: 1 }] }); const [a, b] = [0, 1].map((k) => s.pathFor(l.id, 0, k, 1)!); expect(a.stops.length).toBe(3); expect(b.stops.length).toBe(2); expect(b.L).toBe(a.L); expect(a.arr.at(-1)! - b.arr.at(-1)!).toBeGreaterThan(60);
    const at = new Set<number>(), seen = new Set<number>(); let hit = 0; run(s, 6, () => { hit += free(s); for (const t of s.trains) if (t.dir < 2 && (t.st === 'run' || t.st === 'dwell')) { seen.add(t.sv); if (t.sv && t.st === 'dwell' && t.stop > 1) at.add(t.stop); } }); expect(hit).toBe(0); expect([...seen].sort()).toEqual([0, 1]); expect(at.size).toBe(0); expect(l.trips).toBeGreaterThan(60); expect(l.cancelled).toBeLessThan(3); expect(s.paxDay).toBeGreaterThan(300);
    const D = s.departures(ids[1], 12); expect(D.length).toBeGreaterThan(3); expect(D.every((d) => d.sv === 'Omnibus')).toBe(true); expect(new Set(s.departures(ids[0], 12).map((d) => d.sv)).size).toBe(2);
  });
  it('un omnibus se range pour laisser passer l’express derrière lui', () => {
    const { s, ids } = base(2, 4), slow = line(s, ids, 'diesel', 6, 9), fast = line(s, [ids[0], ids[2]], 'tgv', 3, 20); void fast; let over = 0, hit = 0, held = 0; const ahead = new Map<string, boolean>();
    run(s, 6, () => { hit += free(s); for (const b of s.trains) if (b.line === slow.id && b.why.startsWith('laisse')) held++; for (const a of s.trains) for (const b of s.trains) if (a.line === fast.id && b.line === slow.id && a.dir === b.dir && a.dir < 2 && a.st !== 'term' && b.st !== 'term' && a.st !== 'depot' && b.st !== 'depot') { const k = `${a.id}/${b.id}/${a.sched}/${b.sched}`, f = a.s > b.s; if (ahead.get(k) === false && f) over++; ahead.set(k, f); } });
    expect(hit).toBe(0); expect(held).toBeGreaterThan(0); expect(over).toBeGreaterThan(1); expect(Math.max(...s.trains.map((t) => t.wait))).toBeLessThan(600);
  });
  it('changer les services en route ne fait disparaître aucun train', () => {
    const { s, ids } = base(2, 4), l = line(s, ids, 'regio', 6, 8); run(s, 2); const on = s.trains.filter((t) => t.st !== 'depot').length; expect(on).toBeGreaterThan(1); s.updateLine(l, { sv: [{ name: 'Omnibus', skip: [], n: 1 }, { name: 'Express', skip: [ids[1]], n: 2 }] }); expect(s.trains.filter((t) => t.st !== 'depot').length).toBe(on); run(s, 2);
    s.updateLine(l, { sv: [OMNIBUS()] }); expect(s.trains.filter((t) => t.st !== 'depot').length).toBeGreaterThan(1); run(s, 2); expect(l.trips).toBeGreaterThan(60); expect(free(s)).toBe(0);
  });
});

describe('rames accouplées', () => {
  it('un train de deux rames compte double, en gardant sa vitesse', () => { const T = TRAIN.regio, U = coupled(T, 2); expect(U.cap).toBe(2 * T.cap); expect(U.len).toBeCloseTo(144.6, 1); expect(U.v).toBe(T.v); expect(coupled(T, 1)).toBe(T); });
  it('roule à deux en pointe, seul ensuite, et tout le monde rentre', () => {
    const { s, ids } = base(2, 4), l = line(s, ids, 'regio', 8, 15); expect(s.umMax(l)).toBe(3); s.updateLine(l, { um: [2, 1], off: 20, eve: 30 }); expect(s.needed(l)).toBeGreaterThanOrEqual(4); const n: Record<string, Record<number, number>> = { pointe: {}, creux: {} }; let hit = 0, lost = 0;
    run(s, 23, () => { hit += free(s); const h = s.hour, k = h > 7.5 && h < 9.3 ? 'pointe' : h > 11.5 && h < 15.5 ? 'creux' : ''; const um = s.trains.filter((t) => t.st === 'um').length, tow = s.trains.reduce((a, t) => a + t.um.length, 0); if (um !== tow) lost++; if (k) for (const t of s.trains) if (t.dir < 2 && t.st === 'run') n[k][1 + t.um.length] = (n[k][1 + t.um.length] ?? 0) + 1; });
    expect(hit).toBe(0); expect(lost).toBe(0); expect(n.pointe[2]).toBeGreaterThan(2 * (n.pointe[1] ?? 0)); expect(n.creux[1]).toBeGreaterThan(2 * (n.creux[2] ?? 0)); expect(l.cancelled + s.hist.length).toBeLessThan(6);
    run(s, 1.5); expect(s.trains.filter((t) => t.st !== 'depot').length).toBeLessThan(3); expect(s.trains.length).toBe(8);
  });
  it('se limite à la longueur des quais, se sauvegarde et se vend', () => {
    const { s, ids } = base(2, 4, 100), l = line(s, ids, 'regio', 6, 12); s.updateLine(l, { um: [3, 3] }); expect(s.umMax(l)).toBe(1); run(s, 1); expect(s.trains.every((t) => !t.um.length)).toBe(true); for (const i of ids) expect(s.upgradeStation(i, 4, 220)).toBeNull(); expect(s.umMax(l)).toBe(3); s.updateLine(l, { um: [2, 2] }); run(s, 3); expect(s.trains.some((t) => t.um.length === 1)).toBe(true);
    const r = new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(r.trains.map((t) => [t.st, t.um.length])).toEqual(s.trains.map((t) => [t.st, t.um.length])); run(r, 1); const m = r.lines.get(l.id)!; expect(r.setFleet(m, 1)).toBeNull(); expect(r.trains.length).toBe(1); expect(r.trains[0].st === 'um').toBe(false); run(r, 1); expect(r.setFleet(m, 0)).toBeNull(); expect(free(r)).toBe(0);
  });
});
