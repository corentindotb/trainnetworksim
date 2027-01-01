import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { TRAIN, TRAINS } from '../src/core/catalog';
import { draw } from '../src/core/events';
import { chaikin, flatLen, Projection } from '../src/core/geo';
import { buildRegion } from '../src/core/importer';
import { Network, Terrain, type Anchor } from '../src/core/network';
import { fromOsm, seaPolygons, type OsmEl } from '../src/core/osm';
import type { Region } from '../src/core/region';
import { buildPath, drive, stopFront, vmaxAt, type Body } from '../src/core/routing';
import { partiel } from '../src/core/chantier';
import { Sim, type Line } from '../src/core/sim';

const real = (id: string): Region => JSON.parse(gunzipSync(readFileSync(`public/regions/${id}.bin`)).toString());
/** Deux villes de 60 000 habitants à 12 km, séparées par une rivière. */
const toy = (): Region => ({ id: 'essai', name: 'Essai', area: '', lon: 0, lat: 45, half: 20000, places: [['Aville', -6000, 0, 1, 60000], ['Bourg', 6000, 0, 1, 60000]], zones: [-6000, 6000].map((x, i) => ({ name: 'z' + i, x, y: 0, pop: 60000, jobs: 25000, size: 1500 })), real: { nodes: [], edges: [], stations: [] }, densN: 10, dens: new Array(100).fill(0), water: [[[-100, -9000, 100, -9000, 100, 9000, -100, 9000, -100, -9000]]], rivers: [], forest: [], urban: [], roads: {}, airports: [] });
const P = (x: number, y: number): Anchor => ({ x, y, snap: null });
const opts = { kind: 'rail', tracks: 1, elec: true, level: 'auto' } as const;
/** Offre à la ligne un dépôt relié, assez grand. */
function garage(s: Sim, l: Line, slots = 12) { const p = s.suggestDepot(l, slots, 1)!; expect(p?.error).toBeNull(); const d = s.buildDepot(p, slots, 1); if (typeof d === 'string') throw new Error(d); if (l.dep !== d.id) s.updateLine(l, { depot: d.id }); expect(l.dep).toBe(d.id); return d; }
function shuttle(tracks: 1 | 2, trains: number, mid = false, opt?: any) {
  const s = new Sim(toy(), 'libre', false, undefined, opt); expect(s.buildTrack(s.net.plan([P(-6000, 0), P(6000, 0)], { ...opts, tracks }))).toBeNull();
  const at = (x: number) => { const r = s.buildStation(s.net.snap(x, 0, 50, 'rail'), 'rail', 2, 220); if (typeof r === 'string') throw new Error(r); return r.id; };
  const ids = mid ? [at(-6000), at(0), at(6000)] : [at(-6000), at(6000)], l = s.addLine(ids, 'regio', '#f00'); s.updateLine(l, { peak: 10, off: 15, eve: 30 }); const d = garage(s, l); expect(s.setFleet(l, trains)).toBeNull(); return { s, l, d };
}
const run = (s: Sim, h: number, each?: () => void) => { for (let i = 0; i < h * 3600; i++) { s.step(1); if (each && i % 10 === 0) each(); } };

describe('tracé', () => {
  it('détecte le pont, chiffre le tunnel plus cher et refuse une courbe trop serrée', () => {
    const n = new Network(new Terrain(toy())); n.touch(); const a = [P(-3000, 0), P(3000, 0)], sol = n.plan(a, opts), tun = n.plan(a, { ...opts, level: 'tunnel' });
    expect(sol.bridge).toBeGreaterThan(150); expect(sol.bridge).toBeLessThan(400); expect(tun.cost).toBeGreaterThan(sol.cost * 3); expect(sol.vmin).toBe(160);
    expect(n.plan([P(0, 0), P(150, 0), P(0, 20)], opts).error).toMatch(/serrée/);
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

describe('construction assistée', () => {
  const straight = () => { const n = new Network(new Terrain(toy())); n.touch(); return n; };
  it('Maj : prolonge une voie existante tout droit, et tourne par pas de 15°', () => {
    const n = straight(); n.build(n.plan([P(-6000, 0), P(-2000, 0)], opts)); const end = n.snap(-2000, 0, 50), a = { ...n.straight([end], opts, 3000, 200), snap: null }; expect(a.y).toBeCloseTo(0, 0); expect(a.x).toBeCloseTo(3000, -1);
    const b = n.straight([end], opts, 1000, 3000 * Math.tan(0.77)); expect(b.turn).toBe(45); const p = n.plan([end, a], opts); expect(p.vmin).toBe(160); expect(p.len).toBeCloseTo(5000, -2);
  });
  it('Ctrl : suit la ligne réelle entre deux points aimantés', () => {
    const s = new Sim(real('strasbourg'), 'libre', false), g = s.net.guide, st = (q: string) => { const f = s.region.real.stations.find((x) => x.name === q && x.mode === 'rail')!; const N = s.region.real.nodes[f.node]; return g.nearest(N[0], N[1], 300, 'rail')!; }, A = st('Strasbourg'), B = st('Sélestat');
    const p = s.net.plan([{ x: A.x, y: A.y, snap: null, real: A.real }, { x: B.x, y: B.y, snap: null, real: B.real }], opts); expect(p.error).toBeNull(); expect(p.runs.length).toBe(1); const d = Math.hypot(A.x - B.x, A.y - B.y); expect(p.len).toBeGreaterThan(d); expect(p.len).toBeLessThan(d * 1.15); expect(p.vavg * 3.6).toBeGreaterThan(110);
    for (let i = 0; i < p.runs[0].pts.length; i += 40) expect(g.nearest(p.runs[0].pts[i], p.runs[0].pts[i + 1], 30)).not.toBeNull();
  });
  it('accepte une courbe serrée, mais les trains y ralentissent', () => {
    const v = (y: number) => { const n = straight(), q = n.plan([P(-4000, 0), P(0, 0), P(0, y), P(0, 6000)], opts); expect(q.error).toBeNull(); n.build(q); const a = n.addStation(n.snap(-4000, 0, 50), 'rail', 2, 220), b = n.addStation(n.snap(0, 6000, 50), 'rail', 2, 220), p = buildPath(n, [a.id, b.id], TRAIN.regio); if ('why' in p) throw new Error(p.why); return [q.vmin, Math.min(...p.v.slice(80, -80)) * 3.6]; };
    const [a, b] = [v(150), v(4000)]; expect(a[0]).toBeLessThan(90); expect(a[1]).toBeCloseTo(a[0], 0); expect(b[1]).toBeGreaterThan(a[1] + 30);
  });
  it('retouche une voie posée sans déplacer ses extrémités ni ranger les trains', () => {
    const { s, l } = shuttle(2, 4); run(s, 3); const id = s.paths.get(l.id)![0].legs.map((g) => g.e).sort((a, b) => s.net.edges.get(b)!.len - s.net.edges.get(a)!.len)[0], e = { ...s.net.edges.get(id)! }, H = s.net.handles(e), r = s.net.reshape(id, new Map([[H.length >> 1, [0, 400]]])); expect(r.error).toBeNull(); expect(r.len).toBeGreaterThan(e.len); expect(r.cost).toBeGreaterThan(0);
    expect(r.pts.slice(0, 2)).toEqual(e.pts.slice(0, 2)); expect(r.pts.slice(-2)).toEqual(e.pts.slice(-2)); const st = s.trains.map((t) => t.st); expect(s.reshape(r)).toBeNull(); expect(s.trains.map((t) => t.st)).toEqual(st); run(s, 3); expect(l.trips).toBeGreaterThan(10); s.undoLast(); expect(s.net.edges.get(id)!.len).toBeCloseTo(e.len, 0);
  });
  it('dessine autant de voies que de quais demandés, sans chevauchement', () => {
    for (const tr of [1, 2] as const) for (const q of [1, 2, 3, 4, 6, 9]) { const n = straight(); n.build(n.plan([P(-3000, 0), P(3000, 0)], { ...opts, tracks: tr })); const s = n.addStation(n.snap(0, 0, 50), 'rail', q, 220), y = n.layout(s); expect(y.tracks.length).toBe(Math.max(q, tr)); expect(y.plats.length).toBeGreaterThan(0); const t = [...y.tracks].sort((a, b) => a - b); for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBeGreaterThan(4); for (const v of y.tracks.slice(0, q)) { expect(y.plats.every(([a, b]) => v < a - 1 || v > b + 1)).toBe(true); expect(y.plats.some(([a, b]) => Math.min(Math.abs(v - a), Math.abs(v - b)) < 2)).toBe(true); } }
  });
});

describe('mouvement des trains', () => {
  it('chaque train démarre, freine et s’arrête à quai sans jamais dépasser ni la vitesse ni le point d’arrêt', () => {
    for (const T of TRAINS) for (const dt of [1, 0.1]) {
      const n = new Network(new Terrain(toy())), mode = T.modes[0]; n.touch(); n.build(n.plan([P(-6000, 0), P(-1500, 0), P(-1500, 5000)], { ...opts, kind: mode, tracks: 2 })); const a = n.addStation(n.snap(-6000, 0, 50), mode, 2, 400), b = n.addStation(n.snap(-1500, 5000, 50), mode, 2, 400), p = buildPath(n, [a.id, b.id], T); if ('why' in p) throw new Error(T.id + p.why);
      const m: Body = { s: T.len, v: 0, a: 0 }, end = stopFront(p, 1, T.len); let t = 0, over = 0, brake = 0, up = 0; while (end - m.s > 0.15 && t < 4000) { drive(T, p, m, end, dt); t += dt; over = Math.max(over, m.v - vmaxAt(p, m.s)); brake = Math.min(brake, m.a); up = Math.max(up, m.a); }
      expect(m.s).toBeLessThanOrEqual(end); expect(end - m.s).toBeLessThan(0.2); expect(over).toBeLessThan(0.8); expect(up).toBeLessThanOrEqual(T.a + 0.01); expect(brake).toBeGreaterThan(-T.b * 1.55); expect(t).toBeLessThan(1500);
    }
  });
  it('les caisses de chaque modèle font bien la longueur annoncée', () => { for (const T of TRAINS) { const l = T.look.cars.reduce((a, c) => a + c.l, 0) + T.look.gap * (T.look.cars.length - 1); expect(Math.abs(l - T.len), T.name).toBeLessThan(1.6); expect(T.look.cars.length).toBe(T.cars); } });
});

describe('dépôts', () => {
  it('sont obligatoires, limités en places et agrandissables', () => {
    const s = new Sim(toy(), 'libre', false); s.buildTrack(s.net.plan([P(-6000, 0), P(6000, 0)], opts)); const ids = [-6000, 6000].map((x) => (s.buildStation(s.net.snap(x, 0, 50, 'rail'), 'rail', 2, 260) as any).id), l = s.addLine(ids, 'regio', '#f00');
    expect(s.setFleet(l, 1)).toMatch(/dépôt/); expect(l.fleet).toBe(0); const d = garage(s, l, 2); expect(s.setFleet(l, 3)).toMatch(/Agrandis/); expect(s.setFleet(l, 2)).toBeNull(); expect(s.upgradeDepot(d.id, 6, 1)).toBeNull(); expect(s.setFleet(l, 5)).toBeNull(); expect(s.upgradeDepot(d.id, 4, 1)).toMatch(/occupées/); s.setType(l, 'ic'); expect(s.setFleet(l, 4)).toMatch(/3 places/);
  });
  it('les rames en sortent et y rentrent par la voie, sans jamais se téléporter', () => {
    const { s, l } = shuttle(2, 4), was = new Map<number, [number, number]>(); let jump = 0, out = 0; const D = s.net.stations.get(l.dep)!;
    for (let i = 0; i < 26 * 3600; i++) { s.step(1); for (const t of s.trains) { const q = t.st === 'depot' ? null : s.pos(t, TRAIN.regio.len / 2), w = was.get(t.id); if (q && w) jump = Math.max(jump, Math.hypot(q.x - w[0], q.y - w[1])); else if (q || w) { const [x, y] = q ? [q.x, q.y] : w!; expect(Math.hypot(x - D.x, y - D.y)).toBeLessThan(150); if (q) out++; } if (q) was.set(t.id, [q.x, q.y]); else was.delete(t.id); } if (Math.abs(s.hour - 3) < 0.001) expect(s.trains.every((t) => t.st === 'depot')).toBe(true); }
    expect(jump).toBeLessThan(60); expect(out).toBeGreaterThan(3); expect(l.trips + l.tripsY).toBeGreaterThan(60);
  });
  it('disparaissent avec leur raccordement', () => { const { s, l } = shuttle(2, 2); s.demolish('station', l.dep); expect([...s.net.edges.values()].some((e) => e.spur)).toBe(false); expect(l.dep).toBe(0); s.undoLast(); expect(l.dep).toBeGreaterThan(0); });
});

describe('options de partie', () => {
  it('horaires précis : les départs tombent à la minute choisie', () => { const { s, l } = shuttle(2, 6, false, { horaires: true, usure: false, evenements: false }); s.updateLine(l, { min: [7, 3] }); run(s, 3); for (const d of [0, 1] as const) { const h = s.headway(l, l.next[d]) / 60; expect((l.next[d] / 60) % h).toBeCloseTo(l.min[d] % h, 3); } const q = s.departures(l.stops[0]); expect(q.length).toBeGreaterThan(4); expect(q.every((x, i) => !i || q[i - 1].t + q[i - 1].delay <= x.t + x.delay)).toBe(true); });
  it('usure : les rames sont révisées au dépôt, et tombent en panne sans atelier', () => {
    const { s, d } = shuttle(2, 4, false, { horaires: false, usure: true, evenements: false }); for (const t of s.trains) t.wear = 0.7; run(s, 40); expect(Math.min(...s.trains.map((t) => t.wear))).toBeLessThan(0.5);
    s.net.stations.get(d.id)!.bays = 0; for (const t of s.trains) t.wear = 1.4; let broke = 0; run(s, 30, () => { broke += s.trains.filter((t) => t.brk).length; }); expect(broke).toBeGreaterThan(0); expect(s.trains.every((t) => t.wear > 1)).toBe(true);
  });
  it('événements : une panne ralentit les trains, puis tout rentre dans l’ordre', () => {
    const { s, l } = shuttle(2, 4, false, { horaires: false, usure: false, evenements: true }); run(s, 2); const arr = s.paths.get(l.id)![0].arr.at(-1), e = draw(s, 'signal')!; s.addEvent(e); let pire = 0; run(s, 1, () => { pire = Math.max(pire, ...s.trains.map((t) => t.delay)); }); const E = s.net.edges.get(e.edges![0])!; expect(E.slow).toBe(partiel(E, 30)); expect(partiel({ ...E, len: 7000 }, 30)).toBe(30); expect(partiel({ ...E, len: 40000 }, 30)).toBeGreaterThan(60); expect(s.paths.get(l.id)![0].arr.at(-1)).toBe(arr); expect(pire).toBeGreaterThan(30);
    run(s, 5); expect(s.net.edges.get(e.edges![0])!.slow).toBeUndefined(); s.setOptions({ evenements: false }); expect(s.events.length).toBe(0); for (const k of ['travaux', 'neige', 'affluence'] as const) expect(draw(s, k)?.title).toBeTruthy();
  });
  it('reprend une partie de la version 0.1.0 et offre les dépôts manquants', () => {
    const j = JSON.parse(gunzipSync(readFileSync('tests/donnees/partie-0.1.0.bin')).toString()); expect(j.v).toBe(1); const s = new Sim(real('strasbourg'), 'confort', true, j); expect(s.lines.size).toBe(3); expect(s.money).toBe(j.money);
    for (const l of s.lines.values()) { expect(l.error).toBeNull(); expect(s.depotUse(l.dep).free).toBeGreaterThanOrEqual(0); expect(l.fleet).toBe(j.lines.find((q: any) => q.id === l.id).fleet); } run(s, 3); expect([...s.lines.values()].every((l) => l.trips > 5)).toBe(true);
  });
});

describe('exploitation', () => {
  it('les courts raccords à voie unique du relevé ne coupent pas une double voie', () => {
    const r = real('strasbourg'), s = new Sim(r, 'libre', true), one = [...s.net.edges.values()].filter((e) => e.kind === 'tram' && e.tracks === 1), dbl = (n: number) => [...s.net.edges.values()].some((e) => e.kind === 'tram' && e.tracks === 2 && (e.a === n || e.b === n));
    expect(r.real.edges.filter((e) => e.mode === 'tram' && e.tracks === 1).length).toBeGreaterThan(one.length); expect(one.length).toBeGreaterThan(0); expect(one.filter((e) => e.len < 390 && dbl(e.a) && dbl(e.b))).toEqual([]);
  });
  it('une gare trop petite est désignée par une alerte', () => {
    const { s, l } = shuttle(2, 2); const id = l.stops[1]; run(s, 0.2); s.net.stations.get(id)!.platforms = 0; run(s, 1.5); const a = s.alerts.find((q) => q.text.startsWith('Quais saturés'))!; expect(a.text).toContain(s.net.stations.get(id)!.name);
  });
  it('une longue ligne se remplit vite depuis un dépôt éloigné de son terminus', () => {
    const s = new Sim(real('strasbourg'), 'confort', true, JSON.parse(gunzipSync(readFileSync('tests/donnees/partie-0.1.0.bin')).toString())); s.step(1); const S = [...s.net.stations.values()].filter((q) => q.mode === 'tram' && !q.depot); let best: number[] = [];
    for (const b of S) { if (b === S[0]) continue; const l = s.addLine([S[0].id, b.id], 'tram43e', '#f00'), m = l.error ? [] : s.paths.get(l.id)![0].els.filter((e) => e.t === 'p').map((e) => e.key as number); if (m.length > best.length) best = m; s.removeLine(l.id); }
    const l = s.addLine(best, 'tram43e', '#f00'); s.updateLine(l, { peak: 6, off: 10, eve: 20 }); const need = s.needed(l), u = s.depotUse(l.dep!); if (u.free < need) expect(s.upgradeDepot(l.dep!, u.slots + need - u.free, 0)).toBeNull(); expect(s.setFleet(l, need)).toBeNull();
    expect(Math.max(s.lead(l, 0), s.lead(l, 1))).toBeGreaterThan(1200); run(s, 1); const n = l.trips; run(s, 1); expect(l.trips - n).toBeGreaterThanOrEqual(10); expect(l.cancelled).toBe(0);
  });
  it('sur voie unique, deux trains de sens contraire ne partagent jamais la section', () => {
    const { s, l } = shuttle(1, 4, true); const seen = new Set<number>(); let conflict = 0;
    run(s, 15, () => { const m = new Map<number, Set<number>>(); for (const t of s.trains) { if (t.st !== 'run') continue; seen.add(t.id); const p = s.path(t)!, st = p.els.find((e) => t.s - TRAIN.regio.len > e.s0 && t.s < e.s1 && e.t === 'b'); if (st) { const k = m.get(st.arr) ?? new Set(); k.add(p.legs.find((g) => g.e === st.arr && st.s0 >= g.s0 - 1)!.fwd ? 1 : 0); m.set(st.arr, k); } } for (const k of m.values()) if (k.size > 1) conflict++; });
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
    const { s, l } = shuttle(2, 2); run(s, 2); s.demolish('edge', s.paths.get(l.id)![0].legs[0].e); expect(l.error).toMatch(/Pas de voie/); expect(s.trains.every((t) => t.st === 'depot')).toBe(true); s.undoLast(); expect(l.error).toBeNull();
  });
  it('sauvegarde et reprend à l’identique', () => { const { s } = shuttle(2, 4); run(s, 4); const j = JSON.parse(JSON.stringify(s.toJSON())), r = new Sim(toy(), 'libre', false, j); expect(JSON.parse(JSON.stringify(r.toJSON()))).toEqual(j); run(r, 2); expect(r.paxDay).toBeGreaterThan(s.paxDay); });
  it('fait faillite en mode réaliste seulement', () => { const s = new Sim(toy(), 'realiste', false); s.money = -1e6; for (let i = 0; i < 9 * 24; i++) s.step(3600); expect(s.over).toBe(true); });
});

describe('réseaux réels', () => {
  for (const [id, a, b, type] of [['strasbourg', 'Strasbourg', 'Sélestat', 'regio'], ['lyon', 'Lyon Part-Dieu', 'Vienne', 'duplex'], ['rennes', 'Rennes', 'Vitré', 'regio'], ['geneve', 'Genève', 'Annemasse', 'regio']]) it(`${a} à ${b}`, () => {
    const s = new Sim(real(id), 'libre', true), f = (n: string) => { const q = [...s.net.stations.values()].find((x) => x.mode === 'rail' && x.name === n); if (!q) throw new Error(`gare absente : ${n}`); return q; }, A = f(a), B = f(b), l = s.addLine([A.id, B.id], type, '#f00'); expect(l.error).toBeNull();
    const d = Math.hypot(A.x - B.x, A.y - B.y); expect(s.paths.get(l.id)![0].L).toBeLessThan(d * 2.2); garage(s, l, 24); expect(s.setFleet(l, s.needed(l))).toBeNull(); run(s, 5); expect(s.paxDay).toBeGreaterThan(200);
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
