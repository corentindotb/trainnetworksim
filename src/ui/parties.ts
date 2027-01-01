// Gestion des parties : renommer, dupliquer, emporter dans un fichier et reprendre un fichier.
import { mot, tr } from '../core/langue';
import { DIFFS } from '../core/catalog';
import type { Region } from '../core/region';
import { Sim } from '../core/sim';
import { loadRegion, regionIndex, store, type SaveMeta } from './io';

export interface Lieu { id: string; name: string; area: string }
/** Lieux déjà téléchargés : ils restent jouables sans connexion. */
export const lieux = (): Lieu[] => { try { return JSON.parse(localStorage.getItem('grand-reseau.lieux') ?? '[]'); } catch { return []; } };
export const retenirLieu = (l: Lieu) => { try { localStorage.setItem('grand-reseau.lieux', JSON.stringify([l, ...lieux().filter((k) => k.id !== l.id)].slice(0, 30))); } catch { /* sans importance */ } };

const neuf = () => `p-${Date.now()}${Math.floor(Math.random() * 1000)}`;
export async function renommer(m: SaveMeta, name: string) { await store.write(m.id, JSON.stringify({ ...m, name }), await store.read(m.id)); }
export async function dupliquer(m: SaveMeta) { const c = { ...m, id: neuf(), name: tr`${m.name.slice(0, 32)} (copie)`, when: Date.now() }; await store.write(c.id, JSON.stringify(c), await store.read(m.id)); return c; }

const FORMAT = 1; export const EXT = 'grandreseau';
/** Contenu d'un fichier : une partie, ou une carrière si genre est indiqué (voir `transfert.tsx`). */
export interface Lu { jeu: string; format: number; version: string; genre?: string; meta?: SaveMeta; partie?: string; region?: string; compagnie?: unknown; parties?: unknown; conducteur?: unknown }
const gz = (d: Blob, s: GenericTransformStream) => new Response(d.stream().pipeThrough(s as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>));
/** Fait télécharger un fichier par l'application, qui demande où l'enregistrer. */
export function telecharger(b: Blob, nom: string) { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = nom.replace(/[\\/:*?"<>|]/g, ' '); a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
export const emballer = (o: Partial<Lu>): Promise<Blob> => gz(new Blob([JSON.stringify({ jeu: 'grand-reseau', format: FORMAT, version: __VERSION__, ...o })]), new CompressionStream('gzip')).blob();
export const emballerPartie = async (m: SaveMeta) => emballer({ meta: m, partie: await store.read(m.id), region: m.region.startsWith('osm-') ? await store.read(m.region) : undefined });
export async function exporter(m: SaveMeta) { telecharger(await emballerPartie(m), tr`${m.name}, jour ${m.day + 1}.${EXT}`); }
export const ACCEPTE = `.${EXT}`;

export const txt = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : ''), nb = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** Ouvre un fichier du jeu, quel que soit son genre. */
export async function lire(f: Blob): Promise<Lu> {
  let o: Lu; try { o = JSON.parse(await gz(f, new DecompressionStream('gzip')).text()); } catch { throw new Error(tr`ce n’est pas un fichier de Grand Réseau, ou il est abîmé`); }
  if (o?.jeu !== 'grand-reseau' || (!o.genre && (!o.meta || typeof o.partie !== 'string'))) throw new Error(tr`ce n’est pas un fichier de Grand Réseau`); if (!(o.format <= FORMAT)) throw new Error(tr`il vient d’une version plus récente du jeu`); return o;
}
/** Charge une partie pour vérifier qu'elle se joue vraiment. */
export async function essayer(region: string, diff: string, partie: string, carte?: Region): Promise<{ r: Region; s: Sim }> { const r = carte ?? (await loadRegion(region)); try { const s = new Sim(r, diff, false, JSON.parse(partie)); s.step(1); return { r, s }; } catch { throw new Error(tr`le contenu de la partie est abîmé`); } }
/** Fiche d'une partie reçue, sans rien reprendre d'inattendu. */
export const fiche = (m: SaveMeta, r: Region, diff: string): SaveMeta => ({ id: neuf(), name: txt(m.name, 40) || mot(r.name), region: r.id, regionName: r.name, diff, day: nb(m.day), money: nb(m.money), when: Date.now(), km: nb(m.km), lines: nb(m.lines), pax: nb(m.pax), defi: txt(m.defi, 60) || undefined, img: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,200000}$/.test(m.img ?? '') ? m.img : undefined });
/** Vérifie une partie reçue, puis la range avec les autres. */
export async function importer(o: Lu): Promise<SaveMeta> {
  const m = o.meta!, rid = txt(m.region, 80); if (m.car) throw new Error(tr`cette partie appartient à une carrière, qui s’exporte en entier`);
  let r: Region, ajout = false; if (rid.startsWith('osm-')) { if (!/^osm-[\w-]{1,70}$/.test(rid)) throw new Error(tr`lieu inconnu`); try { r = await loadRegion(rid); } catch { if (!o.region) throw new Error(tr`la carte du lieu manque dans le fichier`); r = JSON.parse(o.region); ajout = true; if (r.id !== rid || !r.real?.edges || !r.zones) throw new Error(tr`la carte du lieu est abîmée`); } } else { if (!(await regionIndex()).some((q) => q.id === rid)) throw new Error(tr`lieu inconnu`); r = await loadRegion(rid); }
  const diff = DIFFS.some((d) => d.id === m.diff) ? m.diff : 'realiste'; await essayer(rid, diff, o.partie!, r); const n = fiche(m, r, diff);
  if (ajout) { await store.write(r.id, null, o.region!); retenirLieu({ id: r.id, name: r.name, area: r.area }); } await store.write(n.id, JSON.stringify(n), o.partie!); return n;
}
