// Parties et régions : fichiers en application de bureau, IndexedDB dans un simple navigateur.
import { tr } from '../core/langue';
import type { Region } from '../core/region';
export interface SaveMeta { id: string; name: string; region: string; regionName: string; diff: string; day: number; money: number; when: number; km: number; lines: number; pax?: number; defi?: string; car?: boolean; img?: string } // img : petite image de la carte
export interface RegionMeta { id: string; name: string; area: string; lon: number; lat: number; pop: number; stations: number; km: number; grand?: true }
interface Store { list(): Promise<SaveMeta[]>; read(id: string): Promise<string>; write(id: string, meta: string | null, data: string): Promise<void>; remove(id: string): Promise<void>; quit?(): void }
export interface Update { version: string; size: number; portable: boolean; page: string }
interface Desk extends Store { zoom(f: number): void; langues: string[]; relancer(): void; fullscreen(on: boolean): Promise<void>; onFullscreen(f: (on: boolean) => void): () => void; version: string; checkUpdate(): Promise<{ update: Update | null; error?: string }>; installUpdate(): Promise<string | null>; onProgress(f: (p: number) => void): () => void }
declare global { interface Window { bureau?: Desk } const __VERSION__: string }

const idb = (): Promise<IDBDatabase> => new Promise((ok, ko) => { const q = indexedDB.open('grand-reseau', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
const op = async <T,>(m: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await idb(); return new Promise<T>((ok, ko) => { const q = f(d.transaction('f', m).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); }); };
const web: Store = {
  async list() { const k = (await op('readonly', (s) => s.getAllKeys())) as string[]; return Promise.all(k.filter((x) => x.startsWith('m:')).map(async (x) => JSON.parse(await op('readonly', (s) => s.get(x))))); },
  read: (id) => op('readonly', (s) => s.get('d:' + id)),
  async write(id, meta, data) { await op('readwrite', (s) => s.put(data, 'd:' + id)); if (meta) await op('readwrite', (s) => s.put(meta, 'm:' + id)); },
  async remove(id) { await op('readwrite', (s) => s.delete('d:' + id)); await op('readwrite', (s) => s.delete('m:' + id)); },
};
export const store: Store = window.bureau ?? web;

export const regionIndex = async (): Promise<RegionMeta[]> => (await fetch('./regions/index.json')).json();
export async function loadRegion(id: string): Promise<Region> {
  if (id.startsWith('osm-')) return JSON.parse(await store.read(id));
  const r = await fetch(`./regions/${id}.bin`); if (!r.ok) throw new Error(tr`Région introuvable : ${id}`);
  return JSON.parse(await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).text());
}
