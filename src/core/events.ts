// Événements de la partie (option) : affluence, travaux, pannes de signalisation, météo.
import { de, nombre, tr } from './langue';
import { KINDS } from './catalog';
import type { Plus } from './renfort';
import type { Sim } from './sim';

export type EventKind = 'affluence' | 'travaux' | 'signal' | 'pluie' | 'neige' | 'tempete' | 'canicule';
export interface GameEvent { id: number; k: EventKind; t0: number; t1: number; title: string; text: string; st?: number; edges?: number[]; n?: number; x?: number; y?: number; on: boolean; renf?: boolean; plus?: Plus[]; go?: boolean; venus?: [number, number]; emmenes?: [number, number]; fini?: boolean } // renf : renfort demandé ; plus : lignes renforcées ; go : renfort commencé ; venus, emmenes : voyageurs de l'aller et du retour, puis ceux qui sont arrivés ; fini : il ne reste que le bilan
export const WEATHER: Partial<Record<EventKind, { grip: number; v: number; title: string; text: string }>> = {
  pluie: { grip: 0.86, v: 1, title: tr`Pluie`, text: tr`Adhérence réduite : démarrages et freinages plus longs` },
  neige: { grip: 0.72, v: 0.85, title: tr`Neige`, text: tr`Adhérence faible et vitesse réduite de 15 %` },
  tempete: { grip: 0.8, v: 0.7, title: tr`Tempête`, text: tr`Vitesse réduite de 30 % sur tout le réseau` },
  canicule: { grip: 1, v: 0.88, title: tr`Canicule`, text: tr`Rails dilatés : vitesse réduite de 12 %` },
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a), pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Prépare un événement au hasard ; null si le réseau ne s'y prête pas encore. */
export function draw(s: Sim, k?: EventKind): GameEvent | null {
  const id = s.newId(), now = s.time; k ??= pick<EventKind>(['affluence', 'affluence', 'travaux', 'signal', 'signal', 'pluie', 'pluie', 'neige', 'tempete', 'canicule']);
  const w = WEATHER[k]; if (w) { const t0 = now + rnd(0.5, 3) * 3600; return { id, k, t0, t1: t0 + rnd(4, 12) * 3600, title: w.title, text: w.text, on: false }; }
  if (k === 'affluence') {
    const A = s.asg; if (!A || A.pairs.length < 2) return null; const w8 = new Map<number, number>(); for (const p of A.pairs) w8.set(p.b, (w8.get(p.b) ?? 0) + p.am + p.day); const best = [...w8].sort((a, b) => b[1] - a[1]).slice(0, 5), b = pick(best); if (!b) return null;
    const S = s.net.stations.get(A.ids[b[0]])!, day = Math.floor(now / 86400) * 86400; let t0 = day + pick([14, 18, 20, 21]) * 3600; if (t0 < now + 4 * 3600) t0 += 86400;
    const n = Math.round((Math.min(9000, Math.max(300, b[1] * 1.5)) * rnd(0.7, 1.4)) / 100) * 100;
    return { id, k, t0, t1: t0 + 3.5 * 3600, title: tr`${pick([tr`Match`, tr`Concert`, tr`Festival`, tr`Grand salon`])} à ${S.name}`, text: tr`${nombre(n)} voyageurs de plus attendus avant et après`, st: S.id, n, x: S.x, y: S.y, on: false };
  }
  const used = [...s.used()].map((i) => s.net.edges.get(i)!).filter((e) => e && !e.spur && !e.slow && e.len > 200); if (!used.length) return null;
  const e = pick(used), m = e.pts.length >> 2, near = [e.a, e.b].map((q) => s.net.nodes.get(q)!.st).map((q) => (q ? s.net.stations.get(q)?.name : '')).find(Boolean), mode = KINDS[e.kind].mode, v = k === 'travaux' ? (mode === 'rail' ? 50 : 20) : mode === 'rail' ? 30 : 15, t0 = now + (k === 'travaux' ? rnd(6, 14) * 3600 : 60);
  return { id, k, t0, t1: t0 + (k === 'travaux' ? rnd(24, 60) : rnd(1.5, 4)) * 3600, title: near ? (k === 'travaux' ? tr`Travaux près ${de(near)}` : tr`Panne de signalisation près ${de(near)}`) : k === 'travaux' ? tr`Travaux` : tr`Panne de signalisation`, text: tr`Trains limités à ${v} km/h sur ${nombre(Math.min(8, e.len / 1000), 1, 1)} km${k === 'travaux' ? tr`, horaires adaptés` : ''}`, edges: [e.id], n: v, x: e.pts[m * 2], y: e.pts[m * 2 + 1], on: false };
}
