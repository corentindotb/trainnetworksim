// usage : npx tsx tools/build_regions.ts DOSSIER_BRUT [id …] → public/regions/*.bin
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { buildRegion } from '../src/core/importer';
import type { RawRegion } from '../src/core/region';
const [src, ...want] = process.argv.slice(2);
mkdirSync('public/regions', { recursive: true });
const list = JSON.parse(readFileSync('tools/regions.json', 'utf8')) as { id: string }[];
const metaPath = 'public/regions/index.json';
const metas: Record<string, any> = existsSync(metaPath) ? Object.fromEntries(JSON.parse(readFileSync(metaPath, 'utf8')).map((m: any) => [m.id, m])) : {};
for (const f of readdirSync(src).filter((f) => f.endsWith('.json'))) {
  const id = f.slice(0, -5); if (want.length && !want.includes(id)) continue;
  const t = Date.now(), raw = JSON.parse(readFileSync(`${src}/${f}`, 'utf8')) as RawRegion, r = buildRegion(raw);
  writeFileSync(`public/regions/${id}.bin`, gzipSync(JSON.stringify(r), { level: 9 })); // JSON compressé
  const km = (m: string) => Math.round(r.real.edges.filter((e) => e.mode === m).reduce((s, e) => { let l = 0; for (let i = 2; i < e.pts.length; i += 2) l += Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1]); return s + l; }, 0) / 1000);
  metas[id] = { id, name: r.name, area: r.area, lon: r.lon, lat: r.lat, pop: r.zones.reduce((s, z) => s + z.pop, 0), stations: r.real.stations.length, km: km('rail') + km('metro') + km('tram') };
  console.log(id, `${Date.now() - t} ms`, `${Math.round(statSync(`public/regions/${id}.bin`).size / 1000)} ko`, `zones ${r.zones.length}`, `arêtes ${r.real.edges.length}`, `gares ${r.real.stations.length}`, `rail ${km('rail')} métro ${km('metro')} tram ${km('tram')} km`);
}
writeFileSync(metaPath, JSON.stringify([...Object.values(metas).filter((m) => m.grand), ...list.map((l) => metas[l.id]).filter(Boolean)]));
