// Contrats : une ville ou un industriel demande un service, avec une prime à la clé et une pénalité si l'on échoue.
import { nombre, tr } from './langue';
import { manque } from './carriere';
import { garesDe, trajet } from './defis';
import type { Sim } from './sim';

export type Demande = 'desserte' | 'liaison' | 'affluence' | 'fret';
export interface Contrat { id: number; k: Demande; who: string; x: number; y: number; site?: number; hub?: string; n: number; mois: number; prime: number; peine: number; etat: 'offre' | 'signe' | 'tenu' | 'rate'; fin: number } // mois : délai en jours de jeu (nom gardé pour les parties enregistrées) ; fin : jour où l'offre expire, où le contrat arrive à échéance, ou où il s'est conclu
const OFFRES = 3, round = (n: number, k: number) => Math.round(n / k) * k, M = (n: number, max = 90) => round(Math.min(max, Math.max(2, n)), 0.5) * 1e6;
const place = (s: Sim, c: { who: string; x: number; y: number }) => s.region.places.find((p) => p[0] === c.who && p[1] === c.x && p[2] === c.y);
const gares = (s: Sim, c: { who: string; x: number; y: number }) => { const p = place(s, c); return p ? new Set(garesDe(s, p).map((i) => s.asg!.ids[i])) : new Set<number>(); };
/** Où en est la demande : trains ou voyageurs par jour, minutes, tonnes. */
export function suivi(s: Sim, c: Contrat): number | null {
  if (c.k === 'fret') return s.cargo.reduce((a, f) => a + (f.a === c.site || f.b === c.site ? f.prev : 0), 0); if (c.k === 'liaison') return trajet(s, c.hub!, c.who); const G = gares(s, c); if (!G.size) return 0;
  return c.k === 'desserte' ? [...s.lines.values()].reduce((a, l) => a + (l.active && !l.error && l.eff.some((q) => G.has(q)) ? l.tripsY : 0), 0) : [...G].reduce((a, g) => a + (s.stats.get(g)?.prev ?? 0), 0);
}
export const rempli = (s: Sim, c: Contrat) => { const v = suivi(s, c); return v !== null && (c.k === 'liaison' ? v <= c.n + 0.5 : v >= c.n); };
const nf = (n: number) => nombre(n);
export const demande = (c: Contrat) => c.k === 'desserte' ? tr`Une gare desservie par ${nf(c.n)} trains par jour` : c.k === 'liaison' ? tr`${c.hub!} en ${c.n} min, attente comprise` : c.k === 'affluence' ? tr`${nf(c.n)} voyageurs par jour au départ` : tr`${nf(c.n)} tonnes par jour sur le rail`;
export const etat = (c: Contrat, v: number | null) => v === null ? tr`pas encore relié` : !v ? (c.k === 'desserte' ? tr`aucun train hier` : c.k === 'fret' ? tr`rien de livré hier` : tr`aucun voyageur hier`) : c.k === 'desserte' ? tr`${nf(v)} trains hier` : c.k === 'liaison' ? tr`${nf(v)} min aujourd’hui` : c.k === 'affluence' ? tr`${nf(v)} voyageurs hier` : tr`${nf(v)} tonnes hier`;

/** Une nouvelle demande, adaptée au réseau existant : villes oubliées à desservir, villes desservies à servir mieux. */
export function proposer(s: Sim, id: number, rnd = Math.random): Contrat | null {
  const P = s.region.places, hub = P.filter((p) => p[3] === 0).sort((a, b) => b[4] - a[4])[0]; if (!hub || !s.net.nodes.size) return null; const busy = new Set(s.contrats.filter((c) => c.etat === 'offre' || c.etat === 'signe' || s.day - c.fin < 40).map((c) => c.who)), pick = <T,>(L: T[]) => L[Math.floor(rnd() * L.length)];
  const c = (k: Demande, p: (typeof P)[number], n: number, mois: number, prime: number, more: Partial<Contrat> = {}): Contrat => ({ id, k, who: p[0], x: p[1], y: p[2], n, mois, prime: M(prime), peine: M(prime * 0.25), etat: 'offre', fin: s.day + 8, ...more });
  if (s.sites.length && !manque(s.car, { fret: true }) && rnd() < 0.22) { const q = pick(s.sites), t = s.cargo.reduce((a, f) => a + (f.a === q.id || f.b === q.id ? f.t * f.k : 0), 0); if (t > 900 && !busy.has(q.name)) { const n = round(Math.min(4000, t * 0.3), 100), on = s.terminals(q.id).length > 0; return c('fret', [q.name, q.x, q.y, 0, 0], n, on ? 10 : 16, 6 + n / 180 + (on ? 0 : 8), { site: q.id }); } }
  // une ville assez grande, pas trop loin du réseau ferré
  const far = (p: (typeof P)[number]) => { let b = Infinity; for (const e of s.net.edges.values()) for (let i = 0; i < e.pts.length; i += 6) b = Math.min(b, Math.hypot(e.pts[i] - p[1], e.pts[i + 1] - p[2])); return b / 1000; };
  const V = P.filter((p) => p !== hub && p[3] > 0 && p[3] < 3 && p[4] > 3500 && !busy.has(p[0]) && Math.abs(p[1]) < s.region.half * 0.94 && Math.abs(p[2]) < s.region.half * 0.94); if (!V.length) return null; const W = V.map((p) => Math.sqrt(p[4])), sum = W.reduce((a, w) => a + w, 0);
  if (s.region.grand) { // à l'échelle d'un pays : relier les villes moyennes, rapprocher les grandes
    const big = P.filter((p) => p[3] === 0); for (let i = 0; i < 8; i++) {
      let u = rnd() * sum, j = 0; while (j < V.length - 1 && (u -= W[j]) > 0) j++; const p = rnd() < 0.35 ? pick(big) : V[j], h = rnd() < 0.7 ? hub : pick(big), km = Math.hypot(p[1] - h[1], p[2] - h[2]) / 1000; if (p === h || km < 60 || p[4] < 15000 || busy.has(p[0])) continue;
      const on = gares(s, { who: p[0], x: p[1], y: p[2] }), t = trajet(s, h[0], p[0]), g = (k: Demande, n: number, mois: number, prime: number, more = {}): Contrat => ({ ...c(k, p, n, mois, 0, more), prime: M(prime, 400), peine: M(prime * 0.25, 100) });
      if (!on.size || t === null) { if (far(p) > 9) continue; return rnd() < 0.55 ? g('desserte', p[4] > 190000 ? 16 : p[4] > 60000 ? 10 : 6, 14, 15 + p[4] / 9000) : g('liaison', round(70 + km * 0.5, 5), 16, 20 + km / 12 + p[4] / 9000, { hub: h[0] }); }
      const n = [...on].reduce((a, q) => a + (s.stats.get(q)?.prev ?? 0), 0); if (rnd() < 0.5 && t > 55 + km * 0.32) return g('liaison', round(Math.max(45 + km * 0.28, t * 0.85), 5), 14, 20 + km / 6 + p[4] / 12000, { hub: h[0] }); if (n > 300) return g('affluence', round(n * 1.35 + 200, 100), 12, 10 + n / 300);
    } return null;
  }
  for (let i = 0; i < 6; i++) {
    let u = rnd() * sum, j = 0; while (j < V.length - 1 && (u -= W[j]) > 0) j++; const p = V[j], G = gares(s, { who: p[0], x: p[1], y: p[2] }), t = trajet(s, hub[0], p[0]), km = Math.hypot(p[1] - hub[1], p[2] - hub[2]) / 1000;
    if (!G.size || t === null) { const d = far(p); if (d > 9) continue; const n = p[4] > 20000 ? 40 : p[4] > 9000 ? 24 : 14, cost = 5 + d * 5 + p[4] / 4000; return rnd() < 0.55 || km < 8 ? c('desserte', p, n, 10 + Math.round(d), cost) : c('liaison', p, round(14 + km * 1.05, 5), 12 + Math.round(d), cost * 1.3, { hub: hub[0] }); }
    const n = [...G].reduce((a, g) => a + (s.stats.get(g)?.prev ?? 0), 0); if (rnd() < 0.5 && t > 18 + km * 0.8) return c('liaison', p, round(Math.max(12 + km * 0.7, t * 0.8), 1), 10, 4 + p[4] / 4000 + km / 4, { hub: hub[0] }); if (n > 150) return c('affluence', p, round(n * 1.35 + 100, 50), 10, 3 + n / 900);
  } return null;
}
/** Chaque nuit : contrats tenus, manqués, offres périmées et nouvelle proposition. Rend les messages à afficher. */
export function clore(s: Sim, pay: (v: number) => void, newId: () => number): { t: string; x: number; y: number }[] {
  const o: { t: string; x: number; y: number }[] = [], say = (c: Contrat, t: string) => o.push({ t, x: c.x, y: c.y });
  for (const c of s.contrats) { if (c.etat !== 'signe') continue; if (rempli(s, c)) { c.etat = 'tenu'; s.carnet.contrats++; c.fin = s.day; pay(c.prime); say(c, tr`Contrat tenu avec ${c.who} : prime de ${nf(c.prime / 1e6)} M€`); } else if (s.day >= c.fin) { c.etat = 'rate'; pay(-c.peine); say(c, tr`Contrat manqué avec ${c.who} : pénalité de ${nf(c.peine / 1e6)} M€`); } }
  s.contrats = s.contrats.filter((c) => c.etat !== 'offre' || s.day < c.fin); const done = s.contrats.filter((c) => c.etat === 'tenu' || c.etat === 'rate'); if (done.length > 30) s.contrats = s.contrats.filter((c) => c !== done[0]);
  if (s.lines.size && s.contrats.filter((c) => c.etat === 'offre').length < OFFRES && s.contrats.filter((c) => c.etat === 'signe').length < 5 && Math.random() < 0.55) { const c = proposer(s, newId()); if (c) { s.contrats.push(c); say(c, tr`Contrat proposé par ${c.who} : ${demande(c)}`); } }
  return o;
}
