import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, test } from 'vitest';
import { acheter, amorcer, avancer, bloque, etapesDe, fonder, gagnees, LICENCES, manque, parContrats, PREMIER, rang, solde } from '../src/core/carriere';
import { KINDS, TRAIN, TRAINS } from '../src/core/catalog';
import { CARNET } from '../src/core/records';
import type { Region } from '../src/core/region';
import { Sim } from '../src/core/sim';
import { completer, gagnes, reunir, SUCCES, TROPHEES, type Faits, type Palmares } from '../src/core/succes';

const lire = (id: string): Region => JSON.parse(gunzipSync(readFileSync(`public/regions/${id}.bin`)).toString()), IDS: string[] = JSON.parse(readFileSync('public/regions/index.json', 'utf8')).map((m: { id: string }) => m.id);
const partie = (r: Region, lic: string[] = [], opt = {}) => { const s = new Sim(r, 'carriere', false, undefined, { horaires: false, usure: true, evenements: false, chantiers: false, villes: false, contrats: false, ...opt }); s.engager({ lic: [...lic], etapes: [] }); return s; };
const GRAND = ['ter', 'rapide', 'lgv'], jusqu = (s: Sim, j: number) => { while (s.day < j) s.step(2); };

describe('Licences', () => {
  it('couvrent chaque modèle une seule fois, sauf le premier', () => { const L = LICENCES.flatMap((l) => l.trains); expect(new Set(L).size).toBe(L.length); expect([...L, PREMIER].sort()).toEqual(TRAINS.map((t) => t.id).sort()); for (const k of Object.keys(KINDS)) if (k !== 'rail') expect(LICENCES.some((l) => l.voies?.includes(k as 'rail'))).toBe(true); });
  it('s’achètent dans l’ordre et jamais à crédit', () => {
    const c = fonder(' ', null, 'brest', 0), f = c.fiefs.brest; expect(c.nom).toBe('Ma compagnie'); expect(acheter(c, { licence: 'ter' })).toBe(false); f.etapes = ['v1', 'v2', 'heure']; f.contrats = 5; expect(gagnees(c)).toBe(5);
    expect(bloque(c, { licence: 'banlieue' })).toContain('Après'); expect(acheter(c, { licence: 'ter' })).toBe(true); expect(acheter(c, { licence: 'ter' })).toBe(false); expect(solde(c)).toBe(4); expect(bloque(c, { region: 'france' })).toContain('Grande vitesse');
    expect(acheter(c, { region: 'rennes' })).toBe(true); expect(solde(c)).toBe(2); expect(bloque(c, { region: 'nantes' })).toContain('Encore 1'); expect(rang(c).nom).toBe('Compagnie départementale'); expect(parContrats(99)).toBe(5);
  });
  it('sont vérifiées par la simulation, pas seulement par les boutons', () => {
    const s = partie(lire('brest')); expect(amorcer(s)).toBeNull(); const l = [...s.lines.values()][0], n = l.fleet; expect(s.replace(l, 'regio')).toContain('Trains régionaux'); expect(l.type).toBe(PREMIER); expect(l.fleet).toBe(n);
    expect(s.buildTrack(s.net.plan([s.net.snap(0, 0, 1, 'tram'), s.net.snap(900, 0, 1, 'tram')], { kind: 'tram', tracks: 2, elec: true, level: 'auto' }))).toContain('Tramway'); expect(s.buildStation(s.net.snap(0, 0, 1, 'metro'), 'metro', 2, 100)).toContain('Métro');
    const f = s.addLine(l.stops, 'regio', '#000'); s.money = 1e9; expect(s.setFleet(f, 1)).toBeTruthy(); expect(f.fleet).toBe(0); s.car!.lic.push('ter'); expect(manque(s.car, { train: 'regio' })).toBeNull(); expect(s.autorise(['tgv', 'regio'])).toBe('regio');
  });
});

describe('Première ligne', () => {
  test.each(IDS)('%s', (id) => {
    const r = lire(id), s = partie(r, r.grand ? GRAND : []); expect(amorcer(s)).toBeNull(); const l = [...s.lines.values()][0], m0 = s.money; expect(l.error).toBeFalsy(); expect(l.fleet).toBeGreaterThan(0); expect(l.fleet).toBe(s.needed(l)); expect(s.money).toBe(s.diff.money);
    jusqu(s, 2); expect(s.hist[1].pax).toBeGreaterThan(1500); expect(s.hist[1].pax).toBeLessThan(etapesDe(r)[0].but); expect(m0 - s.money).toBeLessThan(m0 * 0.02); const E = etapesDe(r); expect(new Set(E.map((e) => e.id)).size).toBe(8); expect(E.filter((e) => e.id.startsWith('v')).map((e) => e.but)).toEqual(E.filter((e) => e.id.startsWith('v')).map((e) => e.but).sort((a, b) => a - b));
  }, 20000);
});

describe('Progression', () => {
  const r = lire('brest');
  it('verse la prime d’une étape une seule fois, et la garde après sauvegarde', () => {
    const s = partie(r); amorcer(s); jusqu(s, 1); s.hist[0].pax = 9500; const m = s.money, o = avancer(s); expect(o.map((e) => e.id)).toEqual(expect.arrayContaining(['v1', 'v2'])); expect(avancer(s)).toEqual([]); expect(s.money).toBe(m); // la prime est versée par la simulation, à minuit
    const t = new Sim(r, 'carriere', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(t.car).toEqual(s.car); expect(t.terrain.rachat).toBe(true); expect(avancer(t)).toEqual([]);
  });
  it('reprend les voies et gares existantes à bas prix', () => {
    const cher = new Sim(r, 'realiste', false), s = partie(r), g = r.real.stations.find((q) => q.mode === 'rail' && q.name.startsWith('Landivisiau'))!, [x, y] = r.real.nodes[g.node], [u, v] = r.real.nodes[r.real.stations.find((q) => q.name.startsWith('Landerneau'))!.node];
    expect(s.net.stationCost('rail', 2, 220, x, y)).toBeLessThan(cher.net.stationCost('rail', 2, 220, x, y) * 0.3); const P = [s, cher].map((q) => { const a = q.net.guide.nearest(u, v, 300, 'rail')!, b = q.net.guide.nearest(x, y, 300, 'rail')!; return q.net.plan([{ x: a.x, y: a.y, snap: null, real: a.real }, { x: b.x, y: b.y, snap: null, real: b.real }], { kind: 'rail', tracks: 1, elec: false, level: 'auto' }); });
    expect(P[0].error).toBeNull(); expect(P[0].cost).toBeLessThan(P[1].cost * 0.3); const loin = (q: Sim) => q.net.plan([q.net.snap(x, y + 3000, 1, 'rail'), q.net.snap(x + 4000, y + 6000, 1, 'rail')], { kind: 'rail', tracks: 1, elec: false, level: 'auto' }).cost; expect(loin(s)).toBe(loin(cher));
  });
});

describe('Succès', () => {
  const vide: Palmares = { trains: {}, etoiles: 0, parfaits: 0, carriere: 0, licences: 0, toutes: 11, conduite: { services: 0, parfaits: 0, km: 0, ecole: false, tgv: false } };
  it('aucun n’est donné d’avance, et la première journée en apporte', () => {
    const r = lire('brest'), s = partie(r), rien = new Sim(r, 'libre', true); for (const x of [s, rien]) expect(gagnes(x, vide, {}).map((g) => g.q.nom)).toEqual([]);
    amorcer(s); jusqu(s, 1); const p = { ...vide, trains: reunir([s.carnet.trains]) }, ok = gagnes(s, p, {}).flatMap((g) => g.ids); expect(ok).toContain('depart'); expect(ok).toContain('j1'); expect(ok).not.toContain('j3');
  });
  it('garde les trophées des versions précédentes, et range les paliers du plus facile au plus difficile', () => {
    const avant = 'depart j1 j2 j3 j4 total heure part rentable dix lignes tram metro trois quatre lgv tunnel pole gare fret fret2 v200 v300 couple nuit livree musee10 musee30 million conduite parfait parfait5 km100 ecole tgv300 contrat contrat10 defi defi15 carriere carriere2 licences sud'.split(' '), K = TROPHEES.map((q) => q.id);
    expect(avant.length).toBe(43); expect(avant.filter((k) => !K.includes(k))).toEqual([]); expect(new Set(K).size).toBe(K.length); expect(new Set(SUCCES.map((q) => q.id)).size).toBe(SUCCES.length);
    for (const q of SUCCES) { expect([1, 3]).toContain(q.paliers.length); if (q.paliers.length === 3) expect(q.paliers.map((x) => x.m)).toEqual([0, 1, 2]); q.paliers.forEach((x, i) => { if (i) expect(x.but, q.nom).toBeGreaterThan(q.paliers[i - 1].but); expect(q.text(x.but)).not.toMatch(/undefined|NaN/); }); }
  });
  it('un palier emporte ceux du dessous, et n’est annoncé qu’une fois', () => {
    expect(completer({ j4: 7, part: 5 })).toEqual({ j4: 7, j3: 7, j2: 7, part: 5, part20: 5, part10: 5 });
    const s = new Sim(lire('brest'), 'libre', true), p = { ...vide, etoiles: 16 }, F: Faits = {}, a = gagnes(s, p, F); expect(a.map((g) => [g.p.id, g.p.m])).toEqual([['defi15', 1]]); expect(a[0].ids).toEqual(['etoiles5', 'defi15']); for (const k of a[0].ids) F[k] = 1;
    expect(gagnes(s, p, F)).toEqual([]); expect(gagnes(s, { ...p, etoiles: 30 }, F).map((g) => g.ids)).toEqual([['etoiles30']]); expect(gagnes(s, { ...p, etoiles: 30 }, F, ['ecole'])).toEqual([]);
  });
  it('additionne les carnets de plusieurs parties', () => { const a = CARNET().trains, b = CARNET().trains; a.diesel = { n: 2, km: 100, pax: 50, v: 120, t0: 3 }; b.diesel = { n: 5, km: 30, pax: 10, v: 110, t0: 1 }; expect(reunir([a, b]).diesel).toEqual({ n: 5, km: 130, pax: 60, v: 120, t0: 1 }); expect(a.diesel.km).toBe(100); expect(TRAIN.diesel.v).toBeGreaterThanOrEqual(120); });
});
