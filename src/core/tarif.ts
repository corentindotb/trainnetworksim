// Tarifs : prix d'un billet entre deux gares, abonnements, zones.
export interface Tarif {
  mode: 'km' | 'zone' | 'plat'; base: number; km: number; zone: number; // €, € par km, € par zone traversée en plus
  abo: number; // prix d'un trajet d'abonné, en part du billet
  cx: number; cy: number; r: number[]; // centre et rayons des zones (m)
}
export const TARIF = (cx = 0, cy = 0): Tarif => ({ mode: 'km', base: 1.3, km: 0.11, zone: 1.2, abo: 0.6, cx, cy, r: [6000, 13000, 22000] });
interface P { x: number; y: number }
/** Zone d'un point : 1 au centre. */
export const zoneOf = (t: Tarif, p: P) => { const d = Math.hypot(p.x - t.cx, p.y - t.cy); let z = 1; for (const r of t.r) if (d > r) z++; return z; };
/** Prix d'un billet à l'unité. */
export function price(t: Tarif, a: P, b: P): number { return t.mode === 'plat' ? t.base : t.mode === 'zone' ? t.base + t.zone * Math.abs(zoneOf(t, a) - zoneOf(t, b)) : t.base + (t.km * Math.hypot(a.x - b.x, a.y - b.y)) / 1000; }
/** Abonnement mensuel : 44 trajets au prix d'abonné. */
export const monthly = (t: Tarif, a: P, b: P) => Math.round(price(t, a, b) * t.abo * 44);
