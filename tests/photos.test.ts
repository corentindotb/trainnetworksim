import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { detourer, mentions, SOURCES, sourcesDe } from '../src/core/photos';
import type { Region } from '../src/core/region';

const carte = (id: string) => JSON.parse(gunzipSync(readFileSync(`public/regions/${id}.bin`)).toString()) as Region, ids = (r: Parameters<typeof sourcesDe>[0]) => sourcesDe(r).map((s) => s.id), N = 64;
/** Image de gris moyen, avec du blanc pur là où `f` le dit. */
const image = (f: (x: number, y: number) => boolean) => { const d = new Uint8ClampedArray(N * N * 4); for (let i = 0; i < N * N; i++) { const v = f(i % N, Math.floor(i / N)) ? 255 : 120; d.set([v, v, v, 255], i * 4); } return d; }, vus = (d: Uint8ClampedArray) => { let n = 0; for (let i = 3; i < d.length; i += 4) n += +(d[i] > 0); return n; };

describe('photos satellite', () => {
  it('chaque région trouve ses services, avec leurs mentions', () => {
    for (const f of readdirSync('public/regions').filter((q) => q.endsWith('.bin'))) { const r = carte(f.replace('.bin', '')); expect(ids(r)[0], f).toBe('monde'); expect(ids(r), f).toContain('france'); expect(mentions(r)).toMatch(/^© IGN/); }
    expect(ids(carte('strasbourg'))).toEqual(['monde', 'bade', 'france']); expect(ids(carte('mulhouse'))).toEqual(['monde', 'suisse', 'bade', 'france']); expect(ids(carte('geneve'))).toContain('suisse'); expect(ids(carte('brest'))).toEqual(['monde', 'france']);
    const tokyo = { lon: 139.7, lat: 35.7, half: 35000 }; expect(ids(tokyo)).toEqual(['monde']); expect(mentions(tokyo)).toMatch(/Copernicus Sentinel 2016/); for (const s of SOURCES) expect(s.mention).toBeTruthy();
  });
  it('de loin, la mosaïque mondiale ne se charge que si l’IGN ne couvre pas tout', () => { expect(sourcesDe(carte('lyon'))[0].z[0]).toBe(13); expect(sourcesDe({ lon: 139.7, lat: 35.7, half: 35000 })[0].z[0]).toBe(0); expect(sourcesDe({ lon: 9.7, lat: 48, half: 35000 })[0].z[0]).toBe(0); expect(SOURCES[0].z[0]).toBe(0); });
  it('les adresses suivent la numérotation de chaque service', () => { const U = (id: string) => SOURCES.find((s) => s.id === id)!.url(14, 8544, 5655); expect(U('monde')).toContain('/14/5655/8544.jpg'); expect(U('suisse')).toContain('/14/8544/5655.jpeg'); expect(U('france')).toContain('TILEMATRIX=14&TILEROW=5655&TILECOL=8544'); const b = /BBOX=([^&]*)/.exec(U('bade'))![1].split(',').map(Number); expect(b[2] - b[0]).toBeCloseTo(2446, 0); expect(b[0]).toBeCloseTo(861000, -3.5); expect(b[1]).toBeCloseTo(6204000, -4); });
  it('le blanc d’au-delà de la frontière devient transparent, pas celui des toits', () => {
    const f = image((x) => x >= 40); expect(detourer(f, N)).toBe(24 * N); expect(vus(f)).toBe(37 * N); // et 3 points de liseré
    const toit = image((x, y) => x > 20 && x < 40 && y > 20 && y < 40); expect(detourer(toit, N)).toBe(0); expect(vus(toit)).toBe(N * N); const bord = image((x, y) => x < 6 && y > 30 && y < 38); expect(detourer(bord, N)).toBe(0); expect(vus(bord)).toBe(N * N);
    const deux = image((x, y) => x >= 50 || (x > 10 && x < 20 && y > 10 && y < 20)); detourer(deux, N); expect(vus(deux)).toBe(47 * N);
  });
});
