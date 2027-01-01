import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { offered, TRAIN, TRAINS } from '../src/core/catalog';
import type { Region } from '../src/core/region';
import { buildPath } from '../src/core/routing';
import { Sim, type Line } from '../src/core/sim';

let r: Region; const OPT = { horaires: false, usure: true, evenements: false, chantiers: false, villes: true, contrats: true };
beforeAll(() => { r = JSON.parse(gunzipSync(readFileSync('public/regions/france.bin')).toString()); });
const gare = (s: Sim, n: string) => { const S = [...s.net.stations.values()], q = S.find((x) => x.name === n) ?? S.find((x) => x.name.startsWith(n)); if (!q) throw new Error(`pas de gare ${n}`); return q.id; };
const ouvrir = (s: Sim, noms: string[], type: string, every: number): Line => { const l = s.addLine(noms.map((n) => gare(s, n)), type, '#c00'); expect(l.error).toBeNull(); if (!TRAIN[type].nuit) s.updateLine(l, { peak: every, off: every, eve: every }); const n = Math.min(48, s.needed(l) * 3), p = s.suggestDepot(l, n, 1)!, d = s.buildDepot(p, n, 1); if (typeof d === 'string') throw new Error(d); s.updateLine(l, { depot: d.id }); expect(s.setFleet(l, s.needed(l))).toBeNull(); return l; };
const jours = (s: Sim, n: number) => { const fin = s.day + n; while (s.day < fin) s.step(2); };

describe('grandes lignes', () => {
  it('les temps de parcours ressemblent à ceux des vrais trains', () => {
    const s = new Sim(r, 'libre', true), t = (a: string, b: string, type: string) => { const p = buildPath(s.net, [gare(s, a), gare(s, b)], TRAIN[type]); if ('why' in p) throw new Error(`${a} – ${b} : ${p.why}`); return p.arr[1] / 60; };
    for (const [a, b, type, min, max] of [['Paris Gare de Lyon', 'Lyon Part Dieu', 'tgv', 105, 130], ['Paris Gare de Lyon', 'Marseille', 'tgv', 170, 205], ['Paris Gare du Nord', 'Lille Flandres', 'tgv', 55, 75], ['Paris Montparnasse', 'Bordeaux', 'tgv', 115, 150], ['Paris Montparnasse', 'Rennes', 'tgv', 78, 105], ['Paris Est', 'Strasbourg', 'tgv', 98, 125], ['Paris Austerlitz', 'Toulouse', 'ic', 300, 430], ['Clermont-Ferrand', 'Béziers', 'regio', 270, 420]] as const) { const m = t(a, b, type); expect(m, `${a} – ${b}`).toBeGreaterThan(min); expect(m, `${a} – ${b}`).toBeLessThan(max); }
  });
  it('une ligne à grande vitesse est rentable, et un train de nuit prend ses voyageurs le soir', () => {
    const s = new Sim(r, 'realiste', true, undefined, OPT), l = ouvrir(s, ['Paris Gare de Lyon', 'Lyon Part Dieu', 'Marseille'], 'tgv', 120), n = ouvrir(s, ['Paris Austerlitz', 'Marseille', 'Toulon', 'Nice'], 'nuit', 0); jours(s, 3);
    expect(l.paxY).toBeGreaterThan(5000); expect(l.revY).toBeGreaterThan(l.costY * 1.2); expect(n.tripsY).toBe(2); expect(n.paxY).toBeGreaterThan(300); expect(n.revY).toBeGreaterThan(n.costY * 0.9); expect(s.nuits.length).toBeGreaterThan(0);
    const c = new Sim(r, 'realiste', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(c.lines.size).toBe(2); jours(c, 2); const m = [...c.lines.values()].find((q) => q.type === 'nuit')!; expect(m.paxY).toBeGreaterThan(300);
  }, 20000);
  it('les trains de nuit ne se vendent que sur la carte nationale', () => { expect(TRAINS.filter((t) => t.nuit).every((t) => !offered(t) && offered(t, true))).toBe(true); });
});
