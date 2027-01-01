// Photos aériennes et satellite publiques : qui couvre quoi, à quel niveau, et la mention que chaque licence demande d'afficher.
import type { Region } from './region';

type Boite = [number, number, number, number]; // ouest, sud, est, nord
/** z : niveaux demandés. blanc : hors du pays, le service renvoie du blanc, qu'il faut ôter. Chaque licence demande d'afficher la mention. */
interface Source { id: string; mention: string; boite: Boite; z: [number, number]; blanc?: boolean; url: (z: number, x: number, y: number) => string }
const M = 20037508.342789244, cadre = (z: number, x: number, y: number) => { const p = (2 * M) / 2 ** z; return [x * p - M, M - (y + 1) * p, (x + 1) * p - M, M - y * p].join(','); };
/** De la plus lointaine à celle qui passe au-dessus. */
export const SOURCES: Source[] = [
  { id: 'monde', mention: 'EOxCloudless, EOX IT Services GmbH (Copernicus Sentinel 2016)', boite: [-180, -85, 180, 85], z: [0, 14], url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg` },
  { id: 'suisse', mention: '© swisstopo', boite: [5.9, 45.8, 10.55, 47.83], z: [13, 19], url: (z, x, y) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg` },
  { id: 'bade', mention: 'LGL-BW (dl-de/by-2-0)', boite: [7.5, 47.5, 10.5, 49.8], z: [13, 19], url: (z, x, y) => `https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=IMAGES_DOP_20_RGB&STYLES=&CRS=EPSG:3857&BBOX=${cadre(z, x, y)}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE` },
  { id: 'france', mention: '© IGN', boite: [-5.5, 41.2, 9.8, 51.3], z: [0, 19], blanc: true, url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}` },
];
const lieu = (r: Pick<Region, 'lon' | 'lat' | 'half'>): Boite => { const a = r.half / 111320, o = a / Math.cos((r.lat * Math.PI) / 180); return [r.lon - o, r.lat - a, r.lon + o, r.lat + a]; };
/** Services utiles à une région ; la mosaïque mondiale ne sert de loin que là où l'IGN ne couvre pas tout. */
export function sourcesDe(r: Pick<Region, 'lon' | 'lat' | 'half'>): Source[] {
  const b = lieu(r), F = SOURCES[3].boite, dedans = b[0] > F[0] && b[1] > F[1] && b[2] < F[2] && b[3] < F[3];
  return SOURCES.filter((s) => b[0] < s.boite[2] && b[2] > s.boite[0] && b[1] < s.boite[3] && b[3] > s.boite[1]).map((s) => (s.id === 'monde' && dedans ? { ...s, z: [13, 14] } : s));
}
export const mentions = (r: Pick<Region, 'lon' | 'lat' | 'half'>) => sourcesDe(r).reverse().map((s) => s.mention).join(', ');

/** Rend transparent le blanc pur qui touche un bord de l'image, et le liseré qu'y laisse la compression. Renvoie le nombre de points ôtés. */
export function detourer(d: Uint8ClampedArray, n: number): number {
  const blanc = (i: number) => d[i * 4] > 249 && d[i * 4 + 1] > 249 && d[i * 4 + 2] > 249, vu = new Uint8Array(n * n), Q: number[] = [], voir = (i: number) => { if (!vu[i] && blanc(i)) { vu[i] = 1; Q.push(i); } };
  for (let i = 0; i < n; i++) for (const j of [i, (n - 1) * n + i, i * n, i * n + n - 1]) voir(j);
  for (let k = 0; k < Q.length; k++) { const i = Q[k], x = i % n; if (x) voir(i - 1); if (x < n - 1) voir(i + 1); if (i >= n) voir(i - n); if (i < n * (n - 1)) voir(i + n); }
  if (Q.length < n) return 0; // un toit ou une serre au bord de l'image, pas une frontière
  for (const i of Q) for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const x = (i % n) + u, y = Math.floor(i / n) + v; if (x >= 0 && y >= 0 && x < n && y < n) d[(y * n + x) * 4 + 3] = 0; }
  return Q.length;
}
