// Mode « n'importe où » : recherche du lieu, OpenStreetMap via Overpass, population Meta (HRSL).
import { tr } from '../core/langue';
import { fromUrl } from 'geotiff';
import { buildRegion } from '../core/importer';
import { fromOsm, HALF_ONLINE, queries, type OsmEl } from '../core/osm';
import type { Region } from '../core/region';
import { store } from './io';

export interface Place { name: string; area: string; lon: number; lat: number }
/** Attente interrompue dès que le joueur annule. */
const sleep = (ms: number, sig: AbortSignal) => new Promise<void>((ok, ko) => { if (sig.aborted) return ko(sig.reason); const t = setTimeout(ok, ms); sig.addEventListener('abort', () => { clearTimeout(t); ko(sig.reason); }, { once: true }); });
export async function search(q: string, sig: AbortSignal): Promise<Place[]> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=fr&layer=address&q=${encodeURIComponent(q)}`, { signal: sig });
  if (!r.ok) throw new Error(tr`recherche indisponible (${r.status})`);
  return ((await r.json()) as any[]).map((x) => { const p = String(x.display_name).split(', '); return { name: x.name || p[0], area: [p[1], p[p.length - 1]].filter((v, i, a) => v && v !== p[0] && a.indexOf(v) === i).join(', '), lon: +x.lon, lat: +x.lat }; });
}
let first = 0; // serveur qui a répondu en dernier : on commence par lui
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
// Ces serveurs publics et gratuits sont souvent saturés : on insiste quelques minutes, sans les marteler.
const PATIENCE = 240_000, got = new Map<string, OsmEl[]>(); // morceaux déjà reçus, gardés si une étape suivante échoue
async function overpass(q: string, sig: AbortSignal, wait: (s: string) => void, patience = PATIENCE): Promise<OsmEl[]> {
  const old = got.get(q); if (old) return old;
  const end = Date.now() + patience; let err = '';
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(MIRRORS[(first + k) % 2], { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.any([sig, AbortSignal.timeout(150_000)]) });
      if (r.ok) { const j = await r.json(); if (!j.remark?.includes('error')) { first = (first + k) % 2; got.set(q, j.elements); return j.elements; } err = tr`zone trop dense pour le serveur`; }
      else { err = tr`serveurs OpenStreetMap saturés (${r.status}), réessaie dans quelques minutes`; if (r.status === 400) throw new Error(tr`requête refusée`); }
    } catch (e) { sig.throwIfAborted(); if ((e as Error).message === tr`requête refusée`) throw e; if (!navigator.onLine) throw new Error(tr`pas de connexion Internet`); err ||= tr`serveurs OpenStreetMap injoignables`; }
    const pause = k % 2 ? Math.min(20_000, 6000 + 2000 * k) : 1500; // une pause après avoir essayé les deux serveurs
    if (Date.now() + pause > end) throw new Error(err);
    if (k) wait(tr`Serveurs OpenStreetMap saturés, essai n° ${k + 2}…`);
    await sleep(pause, sig);
  }
}
const HRSL = 'https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/hrsl_general/';
export async function population(lon: number, lat: number, n: number, sig?: AbortSignal): Promise<number[] | null> {
  const dLat = HALF_ONLINE / 111_320, dLon = dLat / Math.cos((lat * Math.PI) / 180), B = [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
  const vrt = new DOMParser().parseFromString(await (await fetch(HRSL + 'hrsl_general-latest.vrt', { signal: sig })).text(), 'text/xml'), gt = vrt.querySelector('GeoTransform')!.textContent!.split(',').map(Number), px = gt[1], g = new Float64Array(n * n); let hit = false;
  for (const s of vrt.querySelectorAll('ComplexSource,SimpleSource')) {
    const d = s.querySelector('DstRect')!, v = (k: string) => +d.getAttribute(k)!, x0 = gt[0] + v('xOff') * px, y1 = gt[3] - v('yOff') * px, x1 = x0 + v('xSize') * px, y0 = y1 - v('ySize') * px;
    if (x0 > B[2] || x1 < B[0] || y0 > B[3] || y1 < B[1]) continue;
    const im = await (await fromUrl(HRSL + s.querySelector('SourceFilename')!.textContent!, {}, sig)).getImage(), W = im.getWidth(), H = im.getHeight();
    const w = [Math.max(0, Math.floor((B[0] - x0) / px)), Math.max(0, Math.floor((y1 - B[3]) / px)), Math.min(W, Math.ceil((B[2] - x0) / px)), Math.min(H, Math.ceil((y1 - B[1]) / px))]; if (w[2] <= w[0] || w[3] <= w[1]) continue;
    const a = (await im.readRasters({ window: w as [number, number, number, number], samples: [0], signal: sig }))[0] as Float64Array, cw = w[2] - w[0]; hit = true;
    for (let i = 0; i < a.length; i++) { const q = a[i]; if (!(q > 0)) continue; const lo = x0 + (w[0] + (i % cw) + 0.5) * px, la = y1 - (w[1] + Math.floor(i / cw) + 0.5) * px, cx = Math.floor(((lo - B[0]) / (B[2] - B[0])) * n), cy = Math.floor(((B[3] - la) / (B[3] - B[1])) * n); if (cx >= 0 && cy >= 0 && cx < n && cy < n) g[cy * n + cx] += q; }
  }
  return hit ? [...g].map(Math.round) : null;
}
export async function download(p: Place, sig: AbortSignal, say: (s: string, f: number) => void): Promise<Region> {
  const dLat = HALF_ONLINE / 111_320, dLon = dLat / Math.cos((p.lat * Math.PI) / 180), q = queries([p.lat - dLat, p.lon - dLon, p.lat + dLat, p.lon + dLon].map((v) => v.toFixed(4)).join(','), p.lat, p.lon);
  const id = `osm-${p.lat.toFixed(2)}_${p.lon.toFixed(2)}`.replace(/\./g, 'd'), N = 280;
  let old: Region | null = null; try { old = JSON.parse(await store.read(id)); } catch { /* pas encore téléchargée */ }
  if (old && !(old as any).missing) return old; // une carte incomplète est redemandée
  const popWait = population(p.lon, p.lat, N, sig).catch(() => null); // en parallèle : environ une minute
  say(tr`Voies ferrées, gares et localités…`, 0.1); let els: OsmEl[]; try { els = [...await overpass(q.rail, sig, (t) => say(t, 0.1))]; } catch (e) { sig.throwIfAborted(); if (old) return old; throw e; } const miss: string[] = [];
  for (const [k, n, f] of [['water', tr`Cours d’eau et littoral…`, 0.35], ['road', tr`Routes…`, 0.62], ['land', tr`Forêts et zones bâties…`, 0.78]] as const) { say(n, f); try { for (const e of await overpass(q[k], sig, (t) => say(t, f), PATIENCE / 2)) els.push(e); } catch { sig.throwIfAborted(); miss.push(n.replace('…', '').toLowerCase()); } }
  say(tr`Population…`, 0.88); const pop = await popWait; sig.throwIfAborted(); if (!pop) miss.push(tr`population détaillée`);
  say(tr`Assemblage du réseau…`, 0.93); await sleep(30, sig);
  const r = buildRegion(fromOsm({ id, name: p.name, area: p.area, lon: p.lon, lat: p.lat }, els, pop, N)); if (!r.zones.length) throw new Error(tr`zone inhabitée : choisis un lieu plus peuplé`);
  if (!miss.length) { await store.write(id, null, JSON.stringify(r)); got.clear(); } else (r as any).missing = miss; return r;
}
