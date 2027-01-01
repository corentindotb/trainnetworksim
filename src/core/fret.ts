// Fret : sites industriels, flux de marchandises entre eux, trains qui les transportent.
import { de, tr } from './langue';
import { GOODS, type Good } from './catalog';
import { hyp } from './geo';
import type { Region } from './region';

export interface Site { id: number; name: string; kind: string; x: number; y: number; ha: number }
/** Flux d'un site à un autre. t : tonnes par jour, k : croissance, stock : tonnes prêtes à partir, got et prev : livrées aujourd'hui et hier. */
export interface Flow { a: number; b: number; g: Good; t: number; k: number; stock: number; got: number; prev: number }
export const KIND: Record<string, { label: string; out: Partial<Record<Good, number>>; want: Partial<Record<Good, number>> }> = {
  port: { label: tr`Port`, out: { cont: 1, vrac: 0.5, citerne: 0.3 }, want: { cont: 1, vrac: 0.6, auto: 0.7, acier: 0.5 } },
  raffinerie: { label: tr`Raffinerie`, out: { citerne: 1.6 }, want: { vrac: 0.1, acier: 0.1 } },
  siderurgie: { label: tr`Aciérie`, out: { acier: 1.6 }, want: { vrac: 1.6 } },
  auto: { label: tr`Usine automobile`, out: { auto: 1.3 }, want: { acier: 0.8, cont: 0.5 } },
  chimie: { label: tr`Usine chimique`, out: { citerne: 1, cont: 0.2 }, want: { citerne: 0.8, vrac: 0.4 } },
  agro: { label: tr`Usine agroalimentaire`, out: { vrac: 0.4, cont: 0.5 }, want: { vrac: 1.2 } },
  materiaux: { label: tr`Matériaux de construction`, out: { vrac: 1.6 }, want: { citerne: 0.2 } },
  logistique: { label: tr`Plateforme logistique`, out: { cont: 1.4 }, want: { cont: 1.3, auto: 0.8 } },
  zone: { label: tr`Zone industrielle`, out: { cont: 0.5, acier: 0.2 }, want: { cont: 0.5, acier: 0.4, vrac: 0.35, citerne: 0.3 } },
};
/** Sites du relevé ; à défaut (région téléchargée), les zones où l'on travaille bien plus qu'on n'habite. */
export function sitesOf(r: Region): Site[] {
  if (r.fret?.length) return r.fret.map(([name, kind, x, y, ha], id) => ({ id, name, kind: KIND[kind] ? kind : 'zone', x, y, ha }));
  const o: Site[] = [], near = (x: number, y: number) => { let b = '', d = 1e9; for (const p of r.places) { const q = hyp(p[1] - x, p[2] - y); if (q < d) { d = q; b = p[0]; } } return b; }, K = ['logistique', 'zone', 'chimie', 'materiaux', 'agro', 'zone', 'auto', 'zone'];
  for (const z of [...r.zones].sort((a, b) => b.jobs - 0.6 * b.pop - (a.jobs - 0.6 * a.pop))) { if (o.length >= 14 || z.jobs < 300) break; if (o.some((q) => hyp(q.x - z.x, q.y - z.y) < 4500)) continue; const kind = K[o.length % K.length]; o.push({ id: o.length, name: tr`${KIND[kind].label} ${de(near(z.x, z.y))}##site`, kind, x: z.x, y: z.y, ha: Math.min(400, 30 + z.jobs / 40) }); }
  return o;
}
/** Portée d'un site : un terminal doit être posé à moins de cette distance de son centre (m). */
export const reach = (s: Site) => 900 + 60 * Math.sqrt(s.ha);
const mass = (s: Site) => 90 * s.ha ** 0.6;
/** Flux entre les sites : chaque producteur se partage entre ses trois meilleurs clients. */
export function flowsOf(S: Site[]): Flow[] {
  const o: Flow[] = []; for (const a of S) for (const [g, w] of Object.entries(KIND[a.kind].out) as [Good, number][]) {
    const C = S.filter((b) => b !== a && KIND[b.kind].want[g]).map((b) => { const d = hyp(a.x - b.x, a.y - b.y); return { b, w: d < 4000 ? 0 : KIND[b.kind].want[g]! * mass(b) * Math.min(1, d / 15000) }; }).filter((q) => q.w > 0).sort((p, q) => q.w - p.w).slice(0, 3), sum = C.reduce((n, q) => n + q.w, 0);
    for (const q of C) { const t = Math.round((mass(a) * w * GOODS[g].mass * q.w) / sum / 10) * 10; if (t >= 100 * GOODS[g].mass) o.push({ a: a.id, b: q.b.id, g, t, k: 1, stock: t, got: 0, prev: 0 }); }
  } return o;
}
/** Prix du transport d'une tonne sur une distance donnée (m). */
export const haul = (g: Good, d: number) => GOODS[g].px * (4 + (0.14 * Math.min(d, 1e5)) / 1000 + (0.05 * Math.max(0, d - 1e5)) / 1000); // dégressif au-delà de 100 km
/** Évolution d'un flux en un jour : une desserte fiable attire du trafic, une mauvaise en fait perdre. */
export const evolve = (f: Flow) => { const r = f.prev / (f.t * f.k); f.k = Math.max(0.7, Math.min(2.5, f.k * (r > 0.75 ? 1.02 : r < 0.25 ? 0.99 : 1.005))); };
