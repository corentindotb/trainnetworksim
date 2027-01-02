import { describe, expect, it } from 'vitest';
import { prixDiagnostic, taille, type Faible } from '../src/core/diagnostic';
import { Sim } from '../src/core/sim';
import { base, line, P, run, toy } from './outils';

const W = globalThis as any; W.localStorage = { getItem: () => null, setItem() {} }; W.matchMedia = () => ({ matches: false }); W.document = { documentElement: { dataset: {}, style: { setProperty() {} } } }; // le strict nécessaire pour charger les phrases du rapport
const { dire } = await import('../src/ui/diagnostic');

const faible = (s: Sim, k: Faible) => s.rapport!.faibles.find((c) => c.k === k), part = (s: Sim, c: string) => { const C = s.rapport!.causes, t = C.reduce((a, q) => a + q.s, 0); return (C.find((q) => q.c === c)?.s ?? 0) / Math.max(1, t); };
/** Chaque constat doit se dire en une phrase complète, sans trou. */
const lisible = (s: Sim) => { const r = s.rapport!; for (const c of [...r.faibles, ...r.forts, ...r.pistes]) { const d = dire(c), T = `${d.t} ${d.d} ${d.a ?? ''}`; expect(d.t.length, c.k).toBeGreaterThan(5); expect(T, c.k).not.toMatch(/undefined|NaN|Infinity|null|\{\d/); expect(c.w).toBeGreaterThanOrEqual(0); expect(c.w).toBeLessThanOrEqual(1); } };

describe('diagnostic du réseau', () => {
  it('voie unique : les retards viennent des croisements, et le conseil est de doubler la voie', () => {
    const { s, ids } = base(1); line(s, ids, 'regio', 4, 8); run(s, 26); expect(s.diagnostic()).toBeNull(); lisible(s);
    const c = faible(s, 'croisement')!; expect(s.rapport!.causes[0].c).toBe('croisement'); expect(c.sel!.t).toBe('edge'); expect(s.net.edges.get(c.sel!.id)!.tracks).toBe(1); expect(c.v.prix).toBeGreaterThan(0); expect(dire(c).a).toMatch(/Double la voie/);
    const avant = s.rapport!.note; expect(s.upgradeEdge([...s.net.edges.values()].filter((e) => e.tracks < 2 && !e.spur).map((e) => e.id), 'voie')).toBeNull(); // le conseil suivi, le point faible disparaît
    run(s, 50); expect(s.diagnostic()).toBeNull(); expect(faible(s, 'croisement')).toBeUndefined(); expect(s.rapport!.note).toBeGreaterThan(avant); expect(s.rapport!.avant!.note).toBe(avant); lisible(s);
  }, 60000);
  it('trop peu de quais : la gare est nommée, et le prix d’une voie à quai donné', () => {
    const { s, ids } = base(2, 2); line(s, ids, 'regio', 8, 4); line(s, [ids[0], ids[1]], 'regio', 6, 4); run(s, 26); expect(s.diagnostic()).toBeNull(); lisible(s);
    const c = faible(s, 'quai')!; expect(ids).toContain(c.sel!.id); expect(c.n[0]).toBe(s.net.stations.get(c.sel!.id)!.name); expect(c.v.prix).toBeGreaterThan(0); expect(part(s, 'quai')).toBeGreaterThan(0.3); expect(part(s, 'croisement')).toBe(0);
  }, 60000);
  it('rames manquantes : le nombre et le prix, sans accuser la voie', () => {
    const { s, ids } = base(2), l = line(s, ids, 'regio', 2, 5); run(s, 26); expect(s.diagnostic()).toBeNull(); lisible(s);
    const c = faible(s, 'rames')!; expect(c.v.a).toBe(s.needed(l) - 2); expect(c.sel).toEqual({ t: 'line', id: l.id }); expect(c.v.sup).toBeGreaterThan(10); expect(faible(s, 'croisement')).toBeUndefined();
  }, 60000);
  it('un réseau qui tourne bien a des points forts et une meilleure note qu’un réseau bloqué', () => {
    const A = base(2); line(A.s, A.ids, 'regio', 5, 15); run(A.s, 26); A.s.diagnostic(); lisible(A.s); const B = base(1); line(B.s, B.ids, 'regio', 4, 8); run(B.s, 26); B.s.diagnostic();
    const r = A.s.rapport!; expect(r.forts.map((c) => c.k)).toEqual(expect.arrayContaining(['ponctuel', 'benefice', 'reserve'])); expect(r.faibles[0].k).toBe('plein'); expect(dire(r.faibles[0]).a).toMatch(/dorment au dépôt/); // à l'heure et rentable, mais bondée, avec deux rames qui dorment expect(r.note).toBeGreaterThan(B.s.rapport!.note + 15); expect(r.notes.every(([, n]) => n >= 0 && n <= 100)).toBe(true); expect(r.lignes[0].ponct).toBeGreaterThan(0.9);
  }, 60000);
  it('le prix suit la taille du réseau, se paie une fois, et rien n’est vendu sans mesure ni argent', () => {
    const s = new Sim(toy(), 'confort', false); expect(s.buildTrack(s.net.plan([P(-6000, 0), P(6000, 0)], { kind: 'rail', tracks: 2, elec: true, level: 'auto' }))).toBeNull(); const ids = [-6000, 0, 6000].map((x) => (s.buildStation(s.net.snap(x, 0, 50, 'rail'), 'rail', 4, 220) as { id: number }).id);
    line(s, [ids[0], ids[1]], 'regio', 3, 15); expect(s.diagnostic()).toMatch(/rien à mesurer/); expect(s.rapport).toBeNull(); const petit = taille(s), p0 = prixDiagnostic(s); line(s, ids, 'regio', 4, 15); const grand = taille(s), p1 = prixDiagnostic(s);
    expect(grand.km).toBeGreaterThan(petit.km); expect(grand.gares).toBe(petit.gares + 1); expect(p1).toBeGreaterThanOrEqual(p0); expect(p1 % 1e5).toBe(0); run(s, 3);
    const m = s.money, t = s.led.travaux, c = prixDiagnostic(s); s.money = c / 2; expect(s.diagnostic()).toMatch(/Fonds/); expect(s.rapport).toBeNull(); expect(s.money).toBe(c / 2); s.money = m; expect(s.diagnostic()).toBeNull(); expect(s.money).toBe(m - c); expect(s.led.travaux).toBe(t - c); expect(s.rapport!.cout).toBe(c);
  });
  it('le prix grandit avec les kilomètres et les gares', () => { const faux = (km: number, gares: number) => prixDiagnostic({ used: () => new Set([1]), net: { edges: new Map([[1, { len: km * 1000 }]]) }, lines: new Map([[1, { stops: Array.from({ length: gares }, (_, i) => i) }]]) } as unknown as Sim); expect(faux(1000, 100) / faux(100, 10)).toBeCloseTo(10, 0); expect(faux(1, 2)).toBe(1e5); expect(faux(5000, 300)).toBeGreaterThan(4e7); });
  it('le journal garde une journée au moins, et les secondes perdues restent vraisemblables', () => {
    const { s, ids } = base(1), l = line(s, ids, 'regio', 4, 8); run(s, 60); const J = s.journal.T; expect(J.length).toBe(5); expect(s.time - J.at(-1)!.t).toBeGreaterThanOrEqual(86400); expect(J.every((q, i) => !i || q.t === J[i - 1].t - 21600)).toBe(true);
    const perdu = J.reduce((a, q) => a + Object.values(q.r).reduce((b, [x]) => b + x, 0), 0), h = J.reduce((a, q) => a + (q.l[l.id]?.h ?? 0), 0); expect(perdu).toBeGreaterThan(0); expect(perdu).toBeLessThan(h * 1.05); // on ne perd pas plus de temps que les trains n'ont roulé
  }, 60000);
  it('le rapport et les mesures se retrouvent dans la sauvegarde ; une partie d’avant s’ouvre sans', () => {
    const { s, ids } = base(1); line(s, ids, 'regio', 4, 8); run(s, 12); s.diagnostic(); const j = JSON.parse(JSON.stringify(s.toJSON())), q = new Sim(toy(), 'libre', false, j); expect(JSON.parse(JSON.stringify(q.rapport))).toEqual(JSON.parse(JSON.stringify(s.rapport))); expect(q.journal.toJSON()).toEqual(JSON.parse(JSON.stringify(s.journal.toJSON()))); run(q, 2); expect(q.diagnostic()).toBeNull(); lisible(q);
    delete j.rapport; delete j.journal; const v = new Sim(toy(), 'libre', false, j); expect(v.rapport).toBeNull(); expect(v.diagnostic()).toMatch(/rien à mesurer/); run(v, 2); expect(v.diagnostic()).toBeNull();
  }, 60000);
  it('un réseau démoli après coup ne fait pas tomber le diagnostic', () => { const { s, ids } = base(1), l = line(s, ids, 'regio', 4, 8); line(s, [ids[0], ids[1]], 'regio', 2, 15); run(s, 8); s.removeLine(l.id); expect(s.diagnostic()).toBeNull(); lisible(s); expect(s.rapport!.lignes.length).toBe(1); });
  it('le tableau des départs compte le retard d’un train attendu et toujours absent', () => { const { s, ids } = base(1); line(s, ids, 'regio', 4, 8); run(s, 12); const D = ids.flatMap((id) => s.departures(id, 20)); expect(D.length).toBeGreaterThan(5); for (const d of D) expect(d.t + d.delay).toBeGreaterThanOrEqual(s.time - 1); });
});
