import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../src/core/events';
import { Sim } from '../src/core/sim';
import { base, line, run, toy } from './outils';

const OPT = { horaires: false, usure: false, evenements: true, chantiers: false, villes: false, contrats: false };
/** Une ligne de trois gares à la veille d'un match au terminus ; la partie est arrêtée à 8 h, le deuxième jour. */
function match(rames: number, n: number, h: number, voies = 2, fin = 23) {
  const { s, ids } = base(voies, 4, 220, { ...OPT }), l = line(s, ids, 'regio', rames); s.updateLine(l, { peak: 12, off: 20, eve: 30, end: fin }); (s as any).nextEv = 1e12; run(s, 32 - s.time / 3600);
  const e: GameEvent = { id: s.newId(), k: 'affluence', t0: 86400 + h * 3600, t1: 86400 + (h + 3.5) * 3600, title: 'Match à Bourg', text: '', st: ids[2], n, on: false }; s.addEvent(e); return { s, l, e, ids };
}
const jusquAu = (s: Sim, t: number) => { while (s.time < t) s.step(1); }, part = (e: GameEvent, i: 0 | 1) => e.emmenes![i] / e.venus![i];

describe('jours d’affluence', () => {
  it('sans renfort, la ligne ferme et personne ne rentre du match ; renforcée, elle ramène tout le monde', () => {
    const A = match(8, 5000, 21); jusquAu(A.s, A.e.t1 + 4600); expect(A.e.fini).toBe(true); expect(part(A.e, 1)).toBe(0); expect(part(A.e, 0)).toBeLessThan(0.7);
    const { s, l, e } = match(8, 5000, 21), r = s.renfort(e)!, argent = s.led.materiel; expect(r.avec).toBeGreaterThan(r.sans * 3); expect(r.cout).toBeGreaterThan(0); expect(r.lignes[0].avant).toBe(0); s.renforcer(e); expect(s.headway(l, e.t0)).toBe(r.lignes[0].h * 60); expect(s.headway(l, e.t0 - 4 * 3600)).toBe(s.rythme(l, e.t0 - 4 * 3600));
    jusquAu(s, e.t1 + 4600); expect(e.fini).toBe(true); expect(part(e, 0)).toBeGreaterThan(0.95); expect(part(e, 1)).toBeGreaterThan(0.95); // que des rames de la compagnie, et tout redevient normal
    expect(l.fleet).toBe(8); expect(s.trains.length).toBe(8); expect(s.led.materiel).toBe(argent); expect(s.headway(l, s.time)).toBe(s.rythme(l, s.time)); jusquAu(s, 2 * 86400 + 3 * 3600); expect(s.trains.every((t) => t.st === 'depot')).toBe(true);
    jusquAu(s, e.t1 + 4500 + 43300); expect(s.events).toEqual([]); expect(l.trips).toBeGreaterThan(20);
  }, 60000);
  it('annonce honnêtement ce que les rames peuvent emmener, et ce qu’il en manque', () => {
    const { s, l, e } = match(4, 6000, 20), r = s.renfort(e)!; expect(r.avec).toBeLessThan(e.n! * 0.9); expect(r.lignes[0].manque).toBeGreaterThan(0); expect(s.setFleet(l, 4 + r.lignes[0].manque)).toBeNull(); const q = s.renfort(e)!; expect(q.avec).toBeGreaterThan(r.avec); expect(q.lignes[0].manque).toBe(0);
    const B = match(4, 6000, 20); B.s.renforcer(B.e); jusquAu(B.s, B.e.t1 + 4600); expect(((B.e.emmenes![0] + B.e.emmenes![1]) / 2)).toBeGreaterThan(r.avec * 0.9); expect(B.l.fleet).toBe(4);
  }, 60000);
  it('avec deux rames, n’annonce que ce qu’elles peuvent tenir', () => {
    const A = match(2, 4000, 21), { s, l, e } = match(2, 4000, 21), r = s.renfort(e)!; expect(r.lignes[0].h * 60 * 2).toBeGreaterThanOrEqual(s.cycle(l)); expect(r.lignes[0].manque).toBeGreaterThan(0); expect(r.avec).toBeGreaterThan(r.sans); s.renforcer(e); jusquAu(s, e.t1 + 4600); jusquAu(A.s, A.e.t1 + 4600);
    const n = (q: GameEvent) => q.emmenes![0] + q.emmenes![1]; expect(n(e)).toBeGreaterThan(n(A.e)); expect(n(e) / 2).toBeGreaterThan(r.avec * 0.85); expect(l.cancelled).toBeLessThan(6);
  }, 60000);
  it('tient aussi sur une voie unique, sans bloquer les trains', () => { const { s, l, e } = match(8, 3000, 20, 1); s.renforcer(e); jusquAu(s, e.t1 + 4600); expect(part(e, 0)).toBeGreaterThan(0.9); expect(part(e, 1)).toBeGreaterThan(0.9); expect(l.cancelled).toBeLessThan(4); expect(l.delay).toBeLessThan(240); }, 60000);
  it('rouvre une ligne déjà fermée, même renforcée en plein match', () => {
    for (const h of [0, 22.5]) { const { s, e } = match(8, 3000, 21, 2, 18); if (h) jusquAu(s, 86400 + h * 3600); s.renforcer(e); jusquAu(s, e.t1 + 4600); expect(part(e, 1), `${h}`).toBeGreaterThan(0.9); if (!h) expect(part(e, 0)).toBeGreaterThan(0.9); }
  }, 60000);
  it('s’annule, et survit à une sauvegarde', () => {
    const { s, l, e } = match(8, 3000, 20); s.renforcer(e); expect(e.plus!.length).toBe(1); s.renforcer(e, false); expect(e.plus).toBeUndefined(); expect(s.headway(l, e.t0 + 7200)).toBe(s.rythme(l, e.t0 + 7200)); s.renforcer(e); jusquAu(s, e.t0 - 1800);
    const z = new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))), f = z.events[0]; expect(f.plus).toEqual(e.plus); jusquAu(z, f.t1 + 4600); expect(f.fini).toBe(true); expect(part(f, 0)).toBeGreaterThan(0.9); expect(part(f, 1)).toBeGreaterThan(0.9); z.setOptions({ evenements: false }); expect(z.events).toEqual([]);
  }, 60000);
});
