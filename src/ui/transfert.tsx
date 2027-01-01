// Emporter sa carrière dans un fichier : la compagnie avec toutes ses parties, ou les résultats du conducteur.
import { mot, tr } from '../core/langue';
import { ETAPES, gagnees, LICENCES, rang, type Compagnie, type Fief } from '../core/carriere';
import type { Livery } from '../core/catalog';
import { NIVEAUX } from '../core/conduite';
import { GRADES, gradeDe, LECONS, points, reunirPermis, type Permis } from '../core/services';
import { compagnie, idCarriere, remplacer } from './compagnie';
import { regionIndex, store, type RegionMeta, type SaveMeta } from './io';
import { Head, nf, pl } from './parts';
import { emballer, essayer, EXT, fiche, nb, telecharger, txt, type Lu } from './parties';
import { garder, permis } from './permis';

export type Recu = { genre: 'compagnie'; c: Compagnie; parties: { meta: SaveMeta; partie: string }[] } | { genre: 'conducteur'; p: Permis };
type Un = Record<string, any>;
const objet = (v: unknown): Un => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Un) : {}), liste = (v: unknown): unknown[] => (Array.isArray(v) ? v : []), entier = (v: unknown, n: number) => Math.max(0, Math.min(n, Math.round(nb(v))));

// ───────── Écrire ─────────
export async function emballerCompagnie(c: Compagnie): Promise<Blob> {
  const M = (await store.list()).filter((m) => m.car && c.fiefs[m.region]); return emballer({ genre: 'compagnie', compagnie: c, parties: await Promise.all(M.map(async (meta) => ({ meta, partie: await store.read(meta.id) }))) });
}
export const emballerConducteur = (p: Permis) => emballer({ genre: 'conducteur', conducteur: p });
export const debute = (p: Permis) => !p.lecons.length && !Object.keys(p.notes).length && p.km < 1;
export const exporterCompagnie = async (c: Compagnie) => telecharger(await emballerCompagnie(c), tr`${c.nom}, carrière.${EXT}`);
export const exporterConducteur = async () => telecharger(await emballerConducteur(permis()), tr`Conducteur de train.${EXT}`);

// ───────── Lire ─────────
/** Ne garde d'un fichier que ce que le jeu connaît, et vérifie que chaque partie se joue vraiment. */
export async function verifier(o: Lu): Promise<Recu> {
  const abime = () => new Error(tr`le contenu du fichier est abîmé`);
  if (o.genre === 'conducteur') {
    const P = objet(o.conducteur), N = objet(P.notes), S = new Set(GRADES.flatMap((g) => g.services.map((q) => q.id))), notes: Permis['notes'] = {}; if (!o.conducteur) throw abime();
    for (const k of Object.keys(N)) if (S.has(k)) { const n = objet(N[k]); notes[k] = { total: entier(n.total, 1000), etoiles: entier(n.etoiles, 3), niveau: NIVEAUX.find((q) => q.id === n.niveau)?.id ?? 'facile' }; }
    return { genre: 'conducteur', p: { lecons: LECONS.map((l) => l.id).filter((l) => liste(P.lecons).includes(l)), notes, km: Math.max(0, nb(P.km)) } };
  }
  if (o.genre !== 'compagnie') throw new Error(tr`il vient d’une version plus récente du jeu`); const C = objet(o.compagnie), R = new Set((await regionIndex()).map((r) => r.id)), fiefs: Record<string, Fief> = {};
  for (const [k, v] of Object.entries(objet(C.fiefs))) if (R.has(k)) { const f = objet(v); fiefs[k] = { etapes: ETAPES.filter((e) => liste(f.etapes).includes(e)), contrats: entier(f.contrats, 1e6), jour: entier(f.jour, 1e6), prix: entier(f.prix, 6) }; } if (!Object.keys(fiefs).length) throw abime();
  const V = objet(C.liv), T = ['body', 'door', 'band', 'roof'] as const, c: Compagnie = { nom: txt(C.nom, 28).trim() || tr`Ma compagnie`, liv: T.every((k) => /^#[0-9a-f]{6}$/i.test(V[k])) ? (Object.fromEntries(T.map((k) => [k, V[k]])) as unknown as Livery) : null, lic: LICENCES.map((l) => l.id).filter((l) => liste(C.lic).includes(l)), fiefs, cree: nb(C.cree) || Date.now() };
  const parties: { meta: SaveMeta; partie: string }[] = []; for (const q of liste(o.parties).map(objet)) { const m = objet(q.meta) as SaveMeta, k = txt(m.region, 80); if (!fiefs[k] || parties.some((p) => p.meta.region === k) || typeof q.partie !== 'string') throw abime(); const { r, s } = await essayer(k, 'carriere', q.partie); if (!s.car) throw abime(); parties.push({ meta: { ...fiche(m, r, 'carriere'), id: idCarriere(k), name: c.nom, when: nb(m.when) || Date.now(), car: true }, partie: q.partie }); }
  return { genre: 'compagnie', c, parties };
}
/** Installe la compagnie du fichier à la place de l'actuelle ; si l'écriture échoue, l'ancienne est remise telle quelle. */
export async function poserCompagnie({ c, parties }: Extract<Recu, { genre: 'compagnie' }>): Promise<void> {
  const avant = await Promise.all((await store.list()).filter((m) => m.car).map(async (m) => ({ m, d: await store.read(m.id) }))), ids = new Set(parties.map((p) => p.meta.id)), vieux = new Set(avant.map((a) => a.m.id));
  try { for (const p of parties) await store.write(p.meta.id, JSON.stringify(p.meta), p.partie); remplacer(c); }
  catch (e) { for (const k of ids) if (!vieux.has(k)) await store.remove(k).catch(() => 0); for (const a of avant) if (ids.has(a.m.id)) await store.write(a.m.id, JSON.stringify(a.m), a.d).catch(() => 0); throw e; }
  for (const k of vieux) if (!ids.has(k)) await store.remove(k);
}
export const poserConducteur = (p: Permis) => garder(reunirPermis(permis(), p));

// ───────── À l'accueil ─────────
/** Les deux boutons, sous la compagnie ou sous le grade du conducteur. */
export const Transfert = ({ sortir, entrer, dire }: { sortir?: () => Promise<unknown>; entrer: () => void; dire: (t: string) => void }) => <div class="transfert">{sortir && <button onClick={() => void sortir().catch((e) => dire(tr`${tr`Export impossible`} : ${(e as Error).message}`))}>{tr`Exporter`}</button>}<button onClick={entrer}>{sortir ? tr`Importer` : tr`Importer une carrière`}</button></div>;
/** Ce que contient le fichier, et ce qu'il va changer, avant de l'accepter. */
export function Accueillir({ q, regs, close, fait, dire }: { q: Recu; regs: RegionMeta[]; close: () => void; fait: () => void; dire: (t: string) => void }) {
  const a = compagnie(), ok = () => void (q.genre === 'compagnie' ? poserCompagnie(q) : Promise.resolve(poserConducteur(q.p))).then(fait).catch((e) => { close(); dire(tr`Import impossible : ${(e as Error).message}.`); }), etoiles = (c: Compagnie) => pl(gagnees(c), tr`étoile`, tr`étoiles`);
  return <div class="voile" onClick={(e) => e.target === e.currentTarget && close()}><section class="fiche recu">{q.genre === 'compagnie' ? <><Head kicker={tr`Importer une compagnie`} close={close}><h2>{q.c.nom}</h2></Head>
    <dl><dt>{tr`Rang`}</dt><dd>{rang(q.c).nom}, {etoiles(q.c)}</dd><dt>{tr`Licences`}</dt><dd>{q.c.lic.length} / {LICENCES.length}</dd><dt>{tr`Régions`}</dt><dd>{regs.filter((m) => q.c.fiefs[m.id]).map((m) => mot(m.name)).join(', ')}</dd><dt>{tr`Parties en cours`}</dt><dd>{q.parties.length}</dd></dl>
    {a && <p class="alerte">{tr`Elle remplacera ${a.nom} (${etoiles(a)}) et toutes ses parties.`}</p>}<footer><button class="ok" onClick={ok}>{a ? tr`Remplacer ma compagnie` : tr`Importer`}</button>{a && <button onClick={() => void exporterCompagnie(a).catch((e) => dire(tr`${tr`Export impossible`} : ${(e as Error).message}`))}>{tr`Exporter la mienne d’abord`}</button>}<button onClick={close}>{tr`Annuler`}</button></footer></>
    : <><Head kicker={tr`Importer un conducteur`} close={close}><h2>{gradeDe(q.p).g.nom}</h2></Head>
      <dl><dt>{tr`Points`}</dt><dd>{points(q.p)}</dd><dt>{tr`École de conduite`}</dt><dd>{q.p.lecons.length} / {LECONS.length}</dd><dt>{tr`Services réussis`}</dt><dd>{Object.values(q.p.notes).filter((n) => n.etoiles).length} / {GRADES.reduce((s, g) => s + g.services.length, 0)}</dd><dt>{tr`Distance`}</dt><dd>{tr`${nf(q.p.km)} km`}</dd></dl>
      {!debute(permis()) && <p class="note">{tr`Rien ne se perd : pour chaque parcours, le meilleur résultat est gardé, le tien ou celui du fichier.`}</p>}<footer><button class="ok" onClick={ok}>{tr`Importer`}</button><button onClick={close}>{tr`Annuler`}</button></footer></>}</section></div>;
}
