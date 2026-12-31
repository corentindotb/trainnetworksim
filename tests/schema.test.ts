import { describe, expect, it } from 'vitest';
import { PAS, schema, traverse, type Trace } from '../src/core/schema';

type St = { id: number; name: string; x: number; y: number; mode: 'rail' | 'tram' };
const reseau = (P: [number, number, ('rail' | 'tram')?][], links: { a: number; b: number }[] = []) => ({ stations: new Map(P.map(([x, y, mode = 'rail'], i) => [i, { id: i, name: `G${i}`, x, y, mode } as St])), links }) as any;
const L = (id: number, seq: number[], stops = seq): Trace => ({ id, color: '#000', name: `${id}`, seq, stops: new Set(stops) });
/** Toutes les portions suivent une direction à 45°, au décalage des traits parallèles près. */
const droits = (pts: { x: number; y: number }[]) => pts.slice(1).every((p, i) => { const dx = Math.abs(p.x - pts[i].x), dy = Math.abs(p.y - pts[i].y); return Math.hypot(dx, dy) < PAS || Math.min(dx, dy) < 1 || Math.abs(dx - dy) < 1; });
describe('plan schématique', () => {
  it('une croix et sa branche : tout y est, à 45°, sans superposition', () => {
    const P: [number, number][] = []; for (let i = -6; i <= 6; i++) P.push([i * 1300 + (i % 2) * 260, i * 210]); for (let i = -5; i <= 5; i++) if (i) P.push([i * 180, i * 1500 + 90]); for (let i = 1; i <= 4; i++) P.push([5200 + i * 700, 800 + i * 1200]);
    const ew = [...Array(13).keys()], ns = [13, 14, 15, 16, 17, 6, 18, 19, 20, 21, 22], br = [...ew.slice(0, 11), 23, 24, 25, 26], S = schema(reseau(P), [L(1, ew), L(2, ns), L(3, br)]); expect(S.arrets.length).toBe(27); for (const l of S.lignes) expect(droits(l.pts)).toBe(true);
    for (const a of S.arrets) for (const b of S.arrets) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(PAS * 0.55); expect(S.arrets.find((a) => a.id === 6)!.lines).toEqual([1, 2, 3]); expect(S.arrets.find((a) => a.id === 0)!.end.sort()).toEqual([1, 3]); const o = S.arrets.find((a) => a.id === 0)!, e = S.arrets.find((a) => a.id === 12)!, n = S.arrets.find((a) => a.id === 22)!, s = S.arrets.find((a) => a.id === 13)!; expect(o.x).toBeLessThan(e.x); expect(n.y).toBeLessThan(s.y); expect(schema(reseau(P), [L(1, ew), L(2, ns), L(3, br)])).toEqual(S);
  });
  it('boucles, gares traversées sans arrêt et pôles d’échange', () => {
    const R: [number, number][] = [...Array(12).keys()].map((i) => [3000 * Math.cos((i * Math.PI) / 6), 3000 * Math.sin((i * Math.PI) / 6)]), ring = [...R.keys(), 0], S = schema(reseau(R), [L(1, ring)]); expect(S.arrets.length).toBe(12); expect(droits(S.lignes[0].pts)).toBe(true); expect(S.w).toBeGreaterThan(PAS * 2); expect(S.h).toBeGreaterThan(PAS * 2);
    const Q = schema(reseau([[0, 0], [1000, 0], [2000, 0], [3000, 0], [1050, 90, 'tram'], [1050, 900, 'tram'], [2600, 400, 'tram']], [{ a: 2, b: 6 }]), [L(1, [0, 1, 2, 3], [0, 3]), L(2, [0, 1, 2, 3]), L(3, [4, 5, 6])]); expect(Q.arrets.length).toBe(5); expect(Q.arrets.find((a) => a.name === 'G1')!.lines).toEqual([2, 3]); expect(Q.arrets.find((a) => a.name === 'G2')!.lines).toEqual([2, 3]); expect(schema(reseau([]), [])).toMatchObject({ arrets: [], w: 0 });
  });
  it('les gares d’un parcours, sans doublon', () => { expect(traverse([{ t: 'p', key: 4 }, { t: 'e', key: 9 }, { t: 'p', key: 5 }, { t: 'p', key: 5 }, { t: 'p', key: 6 }], 3)).toEqual([4, 5]); });
});
