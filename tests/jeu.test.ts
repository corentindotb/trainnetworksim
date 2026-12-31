import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { TRAIN } from '../src/core/catalog';
import { chaikin, flatLen, Projection } from '../src/core/geo';
import { buildRegion } from '../src/core/importer';
import { Network, Terrain, type Anchor } from '../src/core/network';
import { fromOsm, seaPolygons, type OsmEl } from '../src/core/osm';
import type { Region } from '../src/core/region';
import { Sim } from '../src/core/sim';

const real = (id: string): Region => JSON.parse(gunzipSync(readFileSync(`public/regions/${id}.bin`)).toString());
/** Deux villes de 60 000 habitants à 12 km, séparées par une rivière. */
const toy = (): Region => ({ id: 'essai', name: 'Essai', area: '', lon: 0, lat: 45, half: 20000, places: [['Aville', -6000, 0, 1, 60000], ['Bourg', 6000, 0, 1, 60000]], zones: [-6000, 6000].map((x, i) => ({ name: 'z' + i, x, y: 0, pop: 60000, jobs: 25000, size: 1500 })), real: { nodes: [], edges: [], stations: [] }, densN: 10, dens: new Array(100).fill(0), water: [[[-100, -9000, 100, -9000, 100, 9000, -100, 9000, -100, -9000]]], rivers: [], forest: [], urban: [], roads: {}, airports: [] });
const P = (x: number, y: number): Anchor => ({ x, y, snap: null });
const opts = { kind: 'rail', tracks: 1, elec: true, level: 'auto' } as const;
function shuttle(tracks: 1 | 2, trains: number, mid = false) {
  const s = new Sim(toy(), 'libre', false); expect(s.buildTrack(s.net.plan([P(-6000, 0), P(6000, 0)], { ...opts, tracks }))).toBeNull();
  const at = (x: number) => { const r = s.buildStation(s.net.snap(x, 0, 50, 'rail'), 'rail', 2, 220); if (typeof r === 'string') throw new Error(r); return r.id; };
  const ids = mid ? [at(-6000), at(0), at(6000)] : [at(-6000), at(6000)], l = s.addLine(ids, 'regio', '#f00'); s.updateLine(l, { peak: 10, off: 15, eve: 30 }); s.setFleet(l, trains); return { s, l };
}
const run = (s: Sim, h: number, each?: () => void) => { for (let i = 0; i < h * 3600; i++) { s.step(1); if (each && i % 10 === 0) each(); } };

describe('tracé', () => {
  it('détecte le pont, chiffre le tunnel plus cher et refuse une courbe trop serrée', () => {
    const n = new Network(new Terrain(toy())); n.touch(); const a = [P(-3000, 0), P(3000, 0)], sol = n.plan(a, opts), tun = n.plan(a, { ...opts, level: 'tunnel' });
    expect(sol.bridge).toBeGreaterThan(150); expect(sol.bridge).toBeLessThan(400); expect(tun.cost).toBeGreaterThan(sol.cost * 3); expect(sol.vmin).toBe(160);
    expect(n.plan([P(0, 0), P(400, 0), P(0, 60)], opts).error).toMatch(/serrée/);
    expect(n.plan([P(-3000, 0), P(0, 0), P(0, 3000)], opts).error).toBeNull();
  });
  it('raccorde une branche en tangence et recolle la voie après suppression de la gare', () => {
    const n = new Network(new Terrain(toy())); n.touch(); n.build(n.plan([P(-6000, 500), P(6000, 500)], opts)); const L = [...n.edges.values()][0].len;
    const st = n.addStation(n.snap(3000, 500, 30), 'rail', 2, 220); expect(n.edges.size).toBe(2); n.removeStation(st.id); expect(n.edges.size).toBe(1); expect([...n.edges.values()][0].len).toBeCloseTo(L, 0);
    n.build(n.plan([n.snap(2000, 500, 30), P(6000, 4000)], opts)); const j = [...n.nodes.values()].find((q) => n.adj.get(q.id)!.length === 3)!, e = n.adj.get(j.id)!.map((i) => n.edges.get(i)!);
    expect(e.flatMap((a, i) => e.slice(i + 1).map((b) => n.smooth(a, b, j.id))).filter(Boolean).length).toBe(2);
  });
  it('arrondit sans déplacer les extrémités', () => { const p = [0, 0, 100, 0, 100, 100], q = chaikin(p, 3); expect(q.slice(0, 2)).toEqual([0, 0]); expect(q.slice(-2)).toEqual([100, 100]); expect(flatLen(q)).toBeLessThan(200); });
});

describe('exploitation', () => {
  it('sur voie unique, deux trains de sens contraire ne partagent jamais la section', () => {
    const { s, l } = shuttle(1, 4, true); const seen = new Set<number>(); let conflict = 0;
    run(s, 15, () => { const m = new Map<number, Set<number>>(); for (const t of s.trains) { if (t.st !== 'run') continue; seen.add(t.id); const p = s.path(t)!, st = p.els.find((e) => t.s - TRAIN.regio.len > e.s0 && t.s < e.s1 && e.t === 'b'); if (st) { const k = m.get(st.arr) ?? new Set(); k.add(t.dir); m.set(st.arr, k); } } for (const k of m.values()) if (k.size > 1) conflict++; });
    expect(conflict).toBe(0); expect(seen.size).toBeGreaterThan(1); expect(l.trips).toBeGreaterThan(40); expect(Math.max(...s.trains.map((t) => t.wait))).toBeLessThan(900);
  });
  it('sur double voie, le service est ponctuel, transporte des voyageurs et leur nombre est conservé', () => {
    const { s } = shuttle(2, 4); run(s, 48); const h = s.hist[1]; expect(h.punct).toBeGreaterThan(0.97); expect(h.pax).toBeGreaterThan(500); expect(h.led.billets).toBeGreaterThan(0);
    for (const t of s.trains) { expect(t.pax).toBe(t.load.reduce((a, g) => a + g.n, 0)); expect(t.pax).toBeLessThanOrEqual(TRAIN.regio.cap); }
  });
  it('un train garde sa place quand on ajoute une gare sur sa ligne', () => {
    const { s } = shuttle(2, 4); run(s, 3); const before = s.trains.map((t) => [t.st, t.s]); s.buildStation(s.net.snap(1500, 0, 50, 'rail'), 'rail', 2, 220); expect(s.trains.map((t) => [t.st, t.s])).toEqual(before); run(s, 2); expect([...s.lines.values()][0].error).toBeNull();
  });
  it('signale une voie coupée, puis repart après annulation', () => {
    const { s, l } = shuttle(2, 2); run(s, 2); s.demolish('edge', [...s.net.edges.keys()][0]); expect(l.error).toMatch(/Pas de voie/); expect(s.trains.every((t) => t.st === 'depot')).toBe(true); s.undoLast(); expect(l.error).toBeNull();
  });
  it('sauvegarde et reprend à l’identique', () => { const { s } = shuttle(2, 4); run(s, 4); const j = JSON.parse(JSON.stringify(s.toJSON())), r = new Sim(toy(), 'libre', false, j); expect(JSON.parse(JSON.stringify(r.toJSON()))).toEqual(j); run(r, 2); expect(r.paxDay).toBeGreaterThan(s.paxDay); });
  it('fait faillite en mode réaliste seulement', () => { const s = new Sim(toy(), 'realiste', false); s.money = -1e6; for (let i = 0; i < 9 * 24; i++) s.step(3600); expect(s.over).toBe(true); });
});

describe('réseaux réels', () => {
  for (const [id, a, b, type] of [['strasbourg', 'Strasbourg', 'Sélestat', 'regio'], ['lyon', 'Lyon Part-Dieu', 'Vienne', 'duplex'], ['rennes', 'Rennes', 'Vitré', 'regio'], ['geneve', 'Genève', 'Annemasse', 'regio']]) it(`${a} à ${b}`, () => {
    const s = new Sim(real(id), 'libre', true), f = (n: string) => { const q = [...s.net.stations.values()].find((x) => x.mode === 'rail' && x.name === n); if (!q) throw new Error(`gare absente : ${n}`); return q; }, A = f(a), B = f(b), l = s.addLine([A.id, B.id], type, '#f00'); expect(l.error).toBeNull();
    const d = Math.hypot(A.x - B.x, A.y - B.y); expect(s.paths.get(l.id)![0].L).toBeLessThan(d * 2.2); s.setFleet(l, s.needed(l)); run(s, 5); expect(s.paxDay).toBeGreaterThan(200);
  });
});

describe('OpenStreetMap', () => {
  it('convertit une réponse Overpass : voies parallèles fusionnées, voies de service exclues', () => {
    const pr = new Projection(2, 47), ll = (x: number, y: number) => { const [lon, lat] = pr.inv(x, y); return { lon, lat }; };
    const way = (id: number, tags: any, pts: [number, number][]): OsmEl => ({ type: 'way', id, tags, geometry: pts.map((p) => ll(...p)) }), node = (id: number, tags: any, x: number, y: number): OsmEl => ({ type: 'node', id, tags, ...ll(x, y) });
    const raw = fromOsm({ id: 'osm-x', name: 'X', area: '', lon: 2, lat: 47 }, [way(1, { railway: 'rail' }, [[-9000, 0], [9000, 0]]), way(2, { railway: 'rail' }, [[-9000, 4], [9000, 4]]), way(3, { railway: 'rail', service: 'yard' }, [[0, 30], [900, 30]]), node(4, { railway: 'station', name: 'Ouest' }, -8000, 10), node(5, { railway: 'halt', name: 'Est' }, 8000, 10), node(6, { place: 'town', name: 'Ville', population: '20000' }, 0, 0)], null, 280);
    expect(raw.rails.length).toBe(2); const r = buildRegion(raw); expect(r.real.stations.map((s) => s.name).sort()).toEqual(['Est', 'Ouest']); expect(r.real.edges.every((e) => e.tracks === 2)).toBe(true); expect(r.zones.reduce((s, z) => s + z.pop, 0)).toBeGreaterThan(15000);
  });
  it('place la mer à droite du trait de côte', () => { const area = (p: number[]) => { let a = 0; for (let i = 0; i + 3 < p.length; i += 2) a += p[i] * p[i + 3] - p[i + 2] * p[i + 1]; return Math.abs(a / 2); }; const s = seaPolygons([[400, -2000, 400, 0], [400, 0, 400, 2000]], 1000); expect(s.length).toBe(1); expect(area(s[0][0])).toBeCloseTo(600 * 2000, -2); });
});
