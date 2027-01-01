import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SaveMeta } from '../src/ui/io';

// Le strict nécessaire d'un navigateur pour charger réglages, touches et gestion des parties.
const F = new Map<string, string>(), M = new Map<string, string>(), L = new Map<string, string>(), W = globalThis as any;
W.localStorage = { getItem: (k: string) => L.get(k) ?? null, setItem: (k: string, v: string) => void L.set(k, v), removeItem: (k: string) => void L.delete(k) };
W.matchMedia = () => ({ matches: false }); W.document = { documentElement: { dataset: {}, style: { setProperty() {} } } };
W.window = { bureau: { zoom() {}, read: async (id: string) => { const v = F.get(id); if (v === undefined) throw new Error('absent'); return v; }, write: async (id: string, m: string | null, d: string) => { F.set(id, d); if (m) M.set(id, m); } } };
W.fetch = async (u: string) => { const f = `public/${String(u).replace(/^\.?\//, '')}`; return existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 }); };
const { ACTIONS, acte, donner, ecrit, permise, touche } = await import('../src/ui/touches'), { remettre, settings } = await import('../src/ui/settings'), { dupliquer, emballerPartie, importer, lire, renommer } = await import('../src/ui/parties'), { JEUX } = await import('../src/ui/couleurs');
const meta = (o: Partial<SaveMeta> = {}): SaveMeta => ({ id: 'p-1', name: 'Mon réseau', region: 'strasbourg', regionName: 'Strasbourg', diff: 'confort', day: 3, money: 1e9, when: 1, km: 100, lines: 1, ...o }) as SaveMeta, partie = gunzipSync(readFileSync('tests/donnees/partie-0.1.0.bin')).toString();
const recevoir = async (b: Blob) => importer(await lire(b));

describe('touches', () => {
  beforeEach(() => remettre(['touches']));
  it('chaque action a sa touche, sans doublon dans un même écran', () => { for (const ou of ['jeu', 'bord', 'conduite'] as const) { const T = ACTIONS.filter((a) => a.ou.includes(ou)).map((a) => touche(a.id)); expect(T.every(Boolean)).toBe(true); expect(new Set(T).size).toBe(T.length); } });
  it('une touche donnée à une action est retirée à l’autre', () => { const t = touche('station'), b = donner('track', t); expect(b?.id).toBe('station'); expect(acte(t, 'jeu')).toBe('track'); expect(touche('station')).toBe(''); expect(ecrit(touche('station'))).toBe('aucune'); });
  it('la même touche peut servir en conduite et sur la carte', () => { expect(acte(' ', 'jeu')).toBe('pause'); expect(acte(' ', 'conduite')).toBe('portes'); });
  it('Entrée et Échap restent réservées', () => { expect(permise('enter')).toBe(false); expect(permise('escape')).toBe(false); expect(permise('w')).toBe(true); });
  it('les réglages gardent les touches choisies', () => { donner('track', 'w'); expect(JSON.parse(L.get('grand-reseau.reglages')!).touches.track).toBe('w'); expect(settings.touches.track).toBe('w'); });
});

describe('parties', () => {
  beforeEach(() => { F.clear(); M.clear(); F.set('p-1', partie); });
  it('se renomme et se copie sans toucher à l’original', async () => { await renommer(meta(), 'Alsace'); expect(JSON.parse(M.get('p-1')!).name).toBe('Alsace'); const c = await dupliquer(meta()); expect(c.id).not.toBe('p-1'); expect(F.get(c.id)).toBe(partie); expect(F.get('p-1')).toBe(partie); });
  it('un fichier exporté se réimporte à l’identique, à côté de l’original', async () => { const n = await recevoir(await emballerPartie(meta())); expect(n.id).not.toBe('p-1'); expect(n.name).toBe('Mon réseau'); expect(F.get(n.id)).toBe(partie); expect(F.size).toBe(2); });
  it('refuse un fichier étranger, abîmé, d’une version future ou une carrière', async () => {
    const gz = async (o: unknown) => new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).blob(), bon = { jeu: 'grand-reseau', format: 1, version: '1.0.0', meta: meta(), partie };
    await expect(recevoir(new Blob(['bonjour']))).rejects.toThrow(/pas un fichier/); await expect(recevoir(await gz({ ...bon, jeu: 'autre' }))).rejects.toThrow(/pas un fichier/); await expect(recevoir(await gz({ ...bon, format: 99 }))).rejects.toThrow(/plus récente/);
    await expect(recevoir(await gz({ ...bon, partie: '{"net":1}' }))).rejects.toThrow(/abîmé/); await expect(recevoir(await gz({ ...bon, meta: meta({ region: '../autre' }) }))).rejects.toThrow(/lieu inconnu/); await expect(recevoir(await gz({ ...bon, meta: { ...meta(), car: 'x' } }))).rejects.toThrow(/carrière/); expect(F.size).toBe(1);
  });
});

describe('sons', () => {
  const lire = (f: string): Record<string, [number, number]> => { const b = readFileSync(`public/sons/voix/${f}.bin`), n = b.readUInt32LE(0); return JSON.parse(b.subarray(4, 4 + n).toString()); };
  it('chaque gare des cartes fournies a son nom enregistré', () => { const R: { id: string }[] = JSON.parse(readFileSync('public/regions/index.json', 'utf8')); for (const { id } of R) { const V = lire(id), S = JSON.parse(gunzipSync(readFileSync(`public/regions/${id}.bin`)).toString()).real.stations as { name: string; mode: string }[], sans = S.filter((s) => s.mode === 'rail' && !V[s.name]).map((s) => s.name); expect(sans, id).toEqual([]); } });
  it('chaque son demandé existe, et chaque fichier sert', () => {
    const code = (readdirSync('src/ui', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(`src/ui/${f}`, 'utf8')).join('\n'), fichiers = readdirSync('public/sons').filter((f) => f.endsWith('.ogg')).map((f) => f.slice(0, -4));
    const N = new Set(code.split(/\bjouer\(/).slice(1).flatMap((s) => [...s.slice(0, 160).split('{')[0].split(';')[0].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]))); expect(N.size).toBeGreaterThan(14);
    for (const n of N) expect(fichiers, n).toContain(n); for (const f of fichiers) expect(code, f).toContain(`'${f}'`);
  });
});

it('bon et mauvais restent distincts dans chaque jeu de couleurs', () => { for (const j of Object.values(JEUX)) for (const T of [[j.bon, j.moyen, j.mal], j.feux, j.nuit]) expect(new Set(T).size).toBe(3); });
