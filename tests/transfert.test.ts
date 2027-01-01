import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Compagnie } from '../src/core/carriere';
import type { Permis } from '../src/core/services';

// Le strict nécessaire d'un navigateur : fichiers, fiches et petits réglages en mémoire.
const F = new Map<string, string>(), M = new Map<string, string>(), L = new Map<string, string>(), W = globalThis as any; let panne = '';
W.localStorage = { getItem: (k: string) => L.get(k) ?? null, setItem: (k: string, v: string) => void L.set(k, v), removeItem: (k: string) => void L.delete(k) };
W.matchMedia = () => ({ matches: false }); W.document = { documentElement: { dataset: {}, style: { setProperty() {} } } };
W.window = { bureau: { zoom() {}, list: async () => [...M.values()].map((m) => JSON.parse(m)), read: async (id: string) => { const v = F.get(id); if (v === undefined) throw new Error('absent'); return v; }, remove: async (id: string) => { F.delete(id); M.delete(id); }, write: async (id: string, m: string | null, d: string) => { if (id === panne) { panne = ''; throw new Error('disque plein'); } F.set(id, d); if (m) M.set(id, m); } } };
W.fetch = async (u: string) => { const f = `public/${String(u).replace(/^\.?\//, '')}`; return existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 }); };
const { emballerCompagnie, emballerConducteur, poserCompagnie, poserConducteur, verifier } = await import('../src/ui/transfert'), { importer, lire, emballer } = await import('../src/ui/parties'), { compagnie, remplacer } = await import('../src/ui/compagnie'), { garder, permis } = await import('../src/ui/permis');
const { amorcer, ETAPES, etapesDe, gagnees } = await import('../src/core/carriere'), { GRADES, LECONS, points, reunirPermis } = await import('../src/core/services'), { Sim } = await import('../src/core/sim'), { loadRegion } = await import('../src/ui/io');

const fief = (etapes: string[] = [], prix = 0) => ({ etapes, contrats: 2, jour: 3, prix }), cie = (o: Partial<Compagnie> = {}): Compagnie => ({ nom: 'Rail des Vosges', liv: { body: '#f1ede1', door: '#b8261f', band: '#b8261f', roof: '#8c8f90' }, lic: ['ter', 'tram'], fiefs: { strasbourg: fief(['v1', 'v2', 'heure']), brest: fief(['v1'], 2) }, cree: 12, ...o });
/** Une vraie partie de carrière, avec sa première ligne. */
const jouee = async (region: string) => { const r = await loadRegion(region), s = new Sim(r, 'carriere', false, undefined, { horaires: false, usure: true, evenements: true, chantiers: false, villes: true, contrats: true }); s.engager({ lic: ['ter', 'tram'], etapes: ['v1'] }); expect(amorcer(s)).toBeNull(); for (let t = 0; t < 1800; t++) s.step(1); return JSON.stringify(s.toJSON()); };
const ranger = (region: string, partie: string, name: string) => { const id = `c-${region}`; F.set(id, partie); M.set(id, JSON.stringify({ id, name, region, regionName: region, diff: 'carriere', day: 3, money: 5e7, when: 7, km: 20, lines: 1, car: true })); };
const S = await jouee('strasbourg'), B = await jouee('brest'), passer = async (b: Blob) => verifier(await lire(b)), photo = () => JSON.stringify([[...F].sort(), [...M].sort(), [...L].sort()]);

describe('carrière dans un fichier', () => {
  beforeEach(() => { F.clear(); M.clear(); L.clear(); panne = ''; });
  it('la compagnie repart à l’identique sur un autre ordinateur, avec toutes ses parties', async () => {
    remplacer(cie()); ranger('strasbourg', S, 'Rail des Vosges'); ranger('brest', B, 'Rail des Vosges'); F.set('p-1', '{}'); M.set('p-1', JSON.stringify({ id: 'p-1', region: 'lyon', when: 1 })); const b = await emballerCompagnie(compagnie()!);
    F.clear(); M.clear(); L.clear(); const q = await passer(b); if (q.genre !== 'compagnie') throw new Error('genre'); expect(compagnie()).toBeNull(); expect(F.size).toBe(0); // rien ne change avant d'accepter
    await poserCompagnie(q); expect(compagnie()).toEqual(cie()); expect([...F.keys()].sort()).toEqual(['c-brest', 'c-strasbourg']); expect(F.get('c-strasbourg')).toBe(S); expect(JSON.parse(M.get('c-brest')!)).toMatchObject({ car: true, region: 'brest', diff: 'carriere', name: 'Rail des Vosges', day: 3, when: 7 });
  }, 60000);
  it('elle remplace l’actuelle, ses parties comprises, sans toucher aux autres', async () => {
    remplacer(cie()); ranger('strasbourg', S, 'Rail des Vosges'); const b = await emballerCompagnie(compagnie()!), q = await passer(b); remplacer(cie({ nom: 'Autre', cree: 99 })); ranger('brest', B, 'Autre'); ranger('strasbourg', B, 'Autre'); F.set('p-1', 'libre'); M.set('p-1', JSON.stringify({ id: 'p-1', region: 'lyon', when: 1 }));
    if (q.genre === 'compagnie') await poserCompagnie(q); expect(compagnie()!.nom).toBe('Rail des Vosges'); expect(F.get('c-strasbourg')).toBe(S); expect(F.has('c-brest')).toBe(false); expect(F.get('p-1')).toBe('libre');
  }, 60000);
  it('si l’écriture échoue en route, l’ancienne compagnie est intacte', async () => {
    remplacer(cie()); ranger('strasbourg', S, 'Rail des Vosges'); ranger('brest', B, 'Rail des Vosges'); const q = await passer(await emballerCompagnie(compagnie()!)); F.clear(); M.clear(); remplacer(cie({ nom: 'Autre', cree: 99, fiefs: { strasbourg: fief() } })); ranger('strasbourg', B, 'Autre'); const avant = photo();
    if (q.genre !== 'compagnie') throw new Error('genre'); panne = `c-${q.parties[1].meta.region}`; await expect(poserCompagnie(q)).rejects.toThrow('disque plein'); expect(photo()).toBe(avant);
  }, 60000);
  it('le conducteur emporte ses leçons et ses services ; à l’arrivée, le meilleur des deux carnets est gardé', async () => {
    const [a, b, c] = GRADES.flatMap((g) => g.services.map((q) => q.id)), p: Permis = { lecons: [LECONS[0].id, LECONS[1].id], notes: { [a]: { total: 95, etoiles: 3, niveau: 'expert' }, [b]: { total: 60, etoiles: 1, niveau: 'facile' } }, km: 120.5 }; garder(p); const f = await emballerConducteur(permis()); L.clear(); const q = await passer(f); if (q.genre !== 'conducteur') throw new Error('genre'); expect(q.p).toEqual(p); poserConducteur(q.p); expect(permis()).toEqual(p);
    garder({ lecons: [LECONS[2].id], notes: { [b]: { total: 90, etoiles: 3, niveau: 'normal' }, [c]: { total: 70, etoiles: 2, niveau: 'facile' } }, km: 300 }); poserConducteur(q.p); const r = permis(); expect(r.lecons.length).toBe(3); expect(r.notes[a].total).toBe(95); expect(r.notes[b].total).toBe(90); expect(r.notes[c].total).toBe(70); expect(r.km).toBe(300); expect(points(r)).toBeGreaterThan(points(p)); poserConducteur(q.p); expect(permis()).toEqual(r); expect(reunirPermis(p, p)).toEqual(p);
  });
  it('refuse un fichier abîmé, et n’en garde que ce que le jeu connaît', async () => {
    const o = (x: object) => emballer(x as any), partie = { meta: { region: 'strasbourg', car: true }, partie: S };
    await expect(passer(new Blob(['bonjour']))).rejects.toThrow(/pas un fichier/); await expect(passer(await o({ genre: 'compagnie', compagnie: { nom: 'x', fiefs: {} } }))).rejects.toThrow(/abîmé/); await expect(passer(await o({ genre: 'conducteur' }))).rejects.toThrow(/abîmé/); await expect(passer(await o({ genre: 'autre' }))).rejects.toThrow(/plus récente/); await expect(passer(await o({ genre: 'compagnie', format: 99, compagnie: cie() }))).rejects.toThrow(/plus récente/);
    await expect(passer(await o({ genre: 'compagnie', compagnie: cie(), parties: [{ ...partie, partie: '{"net":1}' }] }))).rejects.toThrow(/abîmé/); await expect(passer(await o({ genre: 'compagnie', compagnie: cie(), parties: [partie, partie] }))).rejects.toThrow(/abîmé/); await expect(passer(await o({ genre: 'compagnie', compagnie: cie(), parties: [{ ...partie, meta: { region: '../autre' } }] }))).rejects.toThrow(/abîmé/); await expect(importer(await lire(await o({ meta: partie.meta, partie: S })))).rejects.toThrow(/carrière/);
    const q = await passer(await o({ genre: 'compagnie', compagnie: { nom: ' '.repeat(40), liv: { body: 'url(x)' }, lic: ['ter', 'ter', 'pirate', 4], fiefs: { strasbourg: { etapes: ['v1', 'v1', 'zz'], contrats: 'dix', prix: -3 }, '../x': {} } } })); if (q.genre !== 'compagnie') throw new Error('genre'); expect(q.c).toMatchObject({ nom: 'Ma compagnie', liv: null, lic: ['ter'], fiefs: { strasbourg: { etapes: ['v1'], contrats: 0, jour: 0, prix: 0 } } }); expect(Object.keys(q.c.fiefs)).toEqual(['strasbourg']); expect(gagnees(q.c)).toBe(1);
    const p = await passer(await o({ genre: 'conducteur', conducteur: { lecons: ['x', LECONS[0].id], notes: { pirate: {}, [GRADES[0].services[0].id]: { total: 'x', etoiles: 12, niveau: 'dieu' } }, km: -5 } })); expect(p).toEqual({ genre: 'conducteur', p: { lecons: [LECONS[0].id], notes: { [GRADES[0].services[0].id]: { total: 0, etoiles: 3, niveau: 'facile' } }, km: 0 } });
  }, 60000);
  it('connaît toutes les étapes d’une région', async () => { for (const r of ['strasbourg', 'france']) expect(etapesDe(await loadRegion(r)).map((e) => e.id)).toEqual(ETAPES); });
});
