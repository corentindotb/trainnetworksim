// Fond satellite : les photos se posent sur la carte dessinée, qui reste dessous. Sans Internet, c'est elle qu'on voit.
import * as maplibre from 'maplibre-gl';
import { detourer, SOURCES, sourcesDe } from '../core/photos';
import type { Region } from '../core/region';

const toile = () => { const c = document.createElement('canvas'); c.width = c.height = 256; return c; };
/** Les services publics ratent parfois une image : on la redemande deux fois avant d'abandonner. */
async function demander(u: string, signal: AbortSignal): Promise<Response> {
  for (let i = 0; ; i++) {
    try { const r = await fetch(u, { signal }); if (i > 1 || (r.status !== 429 && r.status < 500)) return r; } catch (e) { if (signal.aborted) throw e; if (++rate > 5 && !bon) { panne?.(); panne = null; } if (i > 1) throw e; }
    await new Promise((f) => setTimeout(f, 600 * (i + 1))); signal.throwIfAborted();
  }
}
let bon = 0, rate = 0, panne: (() => void) | null = null;
maplibre.addProtocol('photo', async ({ url }, { signal }) => {
  const [id, z, x, y] = url.slice(8).split('/'), s = SOURCES.find((q) => q.id === id)!, r = await demander(s.url(+z, +x, +y), signal);
  bon++; if (r.status === 404 || r.status === 204) return { data: await createImageBitmap(toile()) }; if (!r.ok) throw new Error(`photo ${id} : ${r.status}`);
  const b = await r.blob(); if (!s.blanc || +z < 13) return { data: await createImageBitmap(b) };
  const i = await createImageBitmap(b), c = toile(), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0); const D = g.getImageData(0, 0, 256, 256); if (!detourer(D.data, 256)) return { data: i }; g.putImageData(D, 0, 0); return { data: await createImageBitmap(c) };
});
/** Ajoute ou retire les photos d'une carte, sous le calque `avant`. `ko` est appelé si aucune photo n'arrive. */
export function poser(m: maplibre.Map, r: Region, oui: boolean, avant: string, ko: () => void) {
  for (const s of SOURCES) { const k = `photo-${s.id}`; if (m.getLayer(k)) m.removeLayer(k); if (m.getSource(k)) m.removeSource(k); } panne = oui ? ko : null; bon = rate = 0; if (!oui) return;
  for (const s of sourcesDe(r)) {
    const k = `photo-${s.id}`; m.addSource(k, { type: 'raster', tiles: [`photo://${s.id}/{z}/{x}/{y}`], tileSize: 256, minzoom: s.z[0], maxzoom: s.z[1], bounds: s.boite });
    m.addLayer({ id: k, type: 'raster', source: k, paint: { 'raster-fade-duration': 180, 'raster-saturation': -0.15, ...(s.id === 'monde' ? { 'raster-brightness-min': 0.07 } : { 'raster-brightness-max': 0.94 }) } }, avant);
  }
}
