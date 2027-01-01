// Carrière : une compagnie part d'une petite ligne, gagne des étoiles et débloque du matériel, des voies et des régions.
import { PC, nombre, tr } from './langue';
import { TRAIN, TRAINS, type TrackKind } from './catalog';
import { benefice, DEFIS } from './defis';
import { hyp } from './geo';
import { Network } from './network';
import type { Mode, Region } from './region';
import { buildPath, type Path } from './routing';
import type { Sim } from './sim';

/** Une licence s'achète une fois pour toutes, avec des étoiles, et vaut dans toutes les régions. */
export interface Licence { id: string; nom: string; text: string; prix: number; apres?: string; trains: string[]; voies?: TrackKind[]; modes?: Mode[] }
export const LICENCES: Licence[] = [
  { id: 'ter', nom: tr`Trains régionaux`, text: tr`Automotrices modernes, électriques ou bimodes, et le petit Picasso pour les lignes rurales.`, prix: 1, trains: ['picasso', 'agc', 'regio', 'flirt', 'zter'] },
  { id: 'tractes', nom: tr`Trains tractés`, text: tr`Une locomotive et ses voitures Corail : beaucoup de places assises pour les longs trajets.`, prix: 2, apres: 'ter', trains: ['terdiesel', 'tercorail', 'ic'] },
  { id: 'banlieue', nom: tr`Trains de banlieue`, text: tr`Rames à deux niveaux et larges portes, pour les foules du matin.`, prix: 3, apres: 'ter', trains: ['z50000', 'z20500', 'mi09', 'rerng', 'ter2n', 'kiss', 'duplex'] },
  { id: 'tram', nom: tr`Tramway`, text: tr`Voies, arrêts et rames de tramway, au cœur des villes.`, prix: 2, trains: ['tram32', 'tram43e', 'tram45', 'tfs', 'urbos'], voies: ['tram'], modes: ['tram'] },
  { id: 'tramtrain', nom: tr`Tram-train`, text: tr`Le même véhicule en ville et sur la voie ferrée.`, prix: 1, apres: 'tram', trains: ['avanto', 'tramtrain'] },
  { id: 'metro', nom: tr`Métro`, text: tr`Tunnels, stations et rames automatiques, pour les grandes villes.`, prix: 4, apres: 'tram', trains: ['cityval', 'metro52', 'metro90', 'mpl85', 'mf01', 'mp89'], voies: ['metro'], modes: ['metro'] },
  { id: 'fret', nom: tr`Fret`, text: tr`Terminaux et trains de marchandises, avec les contrats des industriels.`, prix: 2, trains: TRAINS.filter((t) => t.fret).map((t) => t.id) },
  { id: 'rapide', nom: tr`Lignes rapides`, text: tr`Des voies tracées pour 220 km/h.`, prix: 3, apres: 'ter', trains: [], voies: ['fast'] },
  { id: 'lgv', nom: tr`Grande vitesse`, text: tr`Lignes à 320 km/h et premiers TGV. Ouvre aussi la carte de France.`, prix: 6, apres: 'rapide', trains: ['tgvse', 'tgv'], voies: ['hsl'] },
  { id: 'europe', nom: tr`Trains à grande vitesse d’Europe`, text: tr`TGV M, ICE 3 et Eurostar.`, prix: 4, apres: 'lgv', trains: ['tgvm', 'ice3', 'eurostar'] },
  { id: 'nuit', nom: tr`Trains de nuit`, text: tr`Couchettes et voitures-lits, sur la carte de France.`, prix: 2, apres: 'lgv', trains: ['nuit', 'nightjet'] },
];
export const LICENCE = Object.fromEntries(LICENCES.map((l) => [l.id, l])) as Record<string, Licence>;
/** Seul modèle de la compagnie à ses débuts. */
export const PREMIER = 'diesel';
/** Partie de carrière : licences acquises, étapes franchies dans cette région. */
export interface Carriere { lic: string[]; etapes: string[] }

const parTrain = new Map(LICENCES.flatMap((l) => l.trains.map((t) => [t, l] as const))), parVoie = new Map(LICENCES.flatMap((l) => (l.voies ?? []).map((v) => [v as string, l] as const))), parMode = new Map(LICENCES.flatMap((l) => (l.modes ?? []).map((m) => [m as string, l] as const)));
/** Licence qui manque pour un modèle, un type de voie, ou un genre de gare ; null si rien ne s'y oppose. */
export function manque(c: Carriere | null, q: { train?: string; voie?: TrackKind; mode?: Mode; fret?: boolean }): Licence | null {
  if (!c) return null; const l = q.train ? parTrain.get(q.train) : q.voie ? parVoie.get(q.voie) : q.fret ? LICENCE.fret : q.mode ? parMode.get(q.mode) : undefined; return l && !c.lic.includes(l.id) ? l : null;
}
export const refus = (l: Licence | null) => (l ? tr`Il te faut la licence « ${l.nom} »` : null);

// ───────── Étapes ─────────
export interface Etape { id: string; text: string; but: number; prime: number; val: (s: Sim) => number; dit: (v: number) => string }
const nf = (n: number) => nombre(n, 1), rond = (n: number) => { const p = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1); return Math.max(50, Math.round(n / p) * p); };
const hier = (s: Sim) => s.hist[s.hist.length - 1];
/** Trafic qu'une très belle compagnie atteint dans la région : il vient des défis, vérifiés par simulation. */
const ampleur = (region: string) => Math.max(15000, ...DEFIS.filter((d) => d.region === region).flatMap((d) => d.buts).map((b) => (b.k === 'voyageurs' ? b.n : 0)));
/** Gares où un train de voyageurs s'est arrêté hier. */
export const gares = (s: Sim) => new Set([...s.lines.values()].filter((l) => l.active && !l.error && l.tripsY && !TRAIN[l.type].fret).flatMap((l) => l.eff)).size;
/** Les étapes d'une région, dans l'ordre : les mêmes partout, seuls les buts changent. */
export const ETAPES = ['v1', 'v2', 'v3', 'v4', 'gares', 'heure', 'g1', 'g2'];
export function etapesDe(r: Region): Etape[] {
  const g = !!r.grand, A = ampleur(r.id), M = g ? 6 : 1, pax = (id: string, f: number, min: number, prime: number): Etape => { const but = Math.max(min, rond(A * f)); return { id, text: tr`${nf(but)} voyageurs par jour`, but, prime: prime * M * 1e6, val: (s) => hier(s)?.pax ?? 0, dit: (v) => nf(v) }; };
  const gain = (id: string, M0: number, prime: number): Etape => ({ id, text: tr`${nf(M0)} M€ de bénéfice par jour`, but: M0 * 1e6, prime: prime * M * 1e6, val: (s) => (s.lines.size ? (benefice(s) ?? 0) : 0), dit: (v) => (v < 0 ? '-' : '') + tr`${nf(Math.abs(v) / 1e6)} M€` }), min = Math.max(7000, rond(A * 0.12)), n = g ? 15 : Math.min(25, Math.floor(r.real.stations.filter((q) => q.mode === 'rail').length * 0.6));
  return [pax('v1', 0.035, 6500, 20), pax('v2', 0.2, 9000, 40), pax('v3', 0.5, 12000, 80), pax('v4', 1, 15000, 120), { id: 'gares', text: tr`${n} gares desservies`, but: n, prime: 30 * M * 1e6, val: gares, dit: (v) => nf(v) },
    { id: 'heure', text: tr`90 % de trains à l’heure, avec ${nf(min)} voyageurs`, but: 90, prime: 20 * M * 1e6, val: (s) => { const h = hier(s); return h && h.pax >= min ? h.punct * 100 : 0; }, dit: (v) => (v ? `${nf(v)}${PC}` : tr`pas assez de voyageurs`) },
    gain('g1', g ? 6 : Math.max(0.3, Math.round(A / 2e5 * 10) / 10), 20), gain('g2', g ? 25 : Math.max(0.6, Math.round(A / 2.5e4 * 10) / 10), 60)];
}
/** Étoiles d'une région : une par étape, puis une pour deux contrats tenus, cinq au plus. */
export const CONTRATS_MAX = 5, parContrats = (n: number) => Math.min(CONTRATS_MAX, Math.floor(n / 2));
/** Chaque nuit : étapes franchies depuis la veille. */
export function avancer(s: Sim): Etape[] { const c = s.car; if (!c) return []; const o = etapesDe(s.region).filter((e) => !c.etapes.includes(e.id) && e.val(s) >= e.but); c.etapes.push(...o.map((e) => e.id)); return o; }

// ───────── Compagnie ─────────
export interface Fief { etapes: string[]; contrats: number; jour: number; prix: number } // étoiles payées pour ouvrir la région
export interface Compagnie { nom: string; liv: import('./catalog').Livery | null; lic: string[]; fiefs: Record<string, Fief>; cree: number }
export const fonder = (nom: string, liv: Compagnie['liv'], region: string, t: number): Compagnie => ({ nom: nom.trim() || tr`Ma compagnie`, liv, lic: [], fiefs: { [region]: { etapes: [], contrats: 0, jour: 0, prix: 0 } }, cree: t });
export const etoilesDe = (f: Fief) => f.etapes.length + parContrats(f.contrats);
export const gagnees = (c: Compagnie) => Object.values(c.fiefs).reduce((a, f) => a + etoilesDe(f), 0);
/** Étoiles encore à dépenser. */
export const solde = (c: Compagnie) => gagnees(c) - c.lic.reduce((a, l) => a + (LICENCE[l]?.prix ?? 0), 0) - Object.values(c.fiefs).reduce((a, f) => a + f.prix, 0);
/** Prix de la prochaine région ; la carte de France demande d'abord la grande vitesse. */
export const prixRegion = (c: Compagnie, region: string) => (region === 'france' ? 6 : Math.min(6, 1 + Object.keys(c.fiefs).length));
export function bloque(c: Compagnie, q: { licence?: string; region?: string }): string | null {
  const l = q.licence && LICENCE[q.licence], prix = l ? l.prix : prixRegion(c, q.region!); if (l && l.apres && !c.lic.includes(l.apres)) return tr`Après «\u00a0${LICENCE[l.apres].nom}\u00a0»`; if (q.region === 'france' && !c.lic.includes('lgv')) return tr`Après «\u00a0${LICENCE.lgv.nom}\u00a0»`;
  const d = prix - solde(c); return d > 0 ? tr`Encore ${d} étoile${d > 1 ? 's' : ''}` : null;
}
export function acheter(c: Compagnie, q: { licence?: string; region?: string }): boolean {
  if (bloque(c, q)) return false; if (q.licence) { if (c.lic.includes(q.licence)) return false; c.lic.push(q.licence); } else { if (c.fiefs[q.region!]) return false; c.fiefs[q.region!] = { etapes: [], contrats: 0, jour: 0, prix: prixRegion(c, q.region!) }; } return true;
}
const RANGS: [number, string][] = [[0, tr`Petite compagnie locale`], [5, tr`Compagnie départementale`], [15, tr`Compagnie régionale`], [32, tr`Compagnie interrégionale`], [55, tr`Compagnie nationale`], [90, tr`Grande compagnie européenne`]];
export const rang = (c: Compagnie) => { const n = gagnees(c), i = RANGS.reduce((a, r, k) => (n >= r[0] ? k : a), 0); return { nom: RANGS[i][1], suite: RANGS[i + 1] ?? null }; };

// ───────── Première ligne ─────────
/** Ne garde du réseau réel qu'une ligne entre la ville principale et une voisine, avec son dépôt et deux rames. */
export function amorcer(s: Sim): string | null {
  const r = s.region, grand = !!r.grand; s.net.importReal(r); s.net.touch(); const N = s.net, T = TRAIN[grand ? s.autorise(['ic', 'regio']) : PREMIER], ici = (p: (typeof r.places)[number]) => p[3] < 2 && r.name.startsWith(p[0]);
  const big = r.places.find(ici) ?? [...r.places].filter((p) => p[3] === 0).sort((a, b) => b[4] - a[4])[0] ?? r.places[0], G = [...N.stations.values()].filter((q) => q.mode === 'rail' && !q.depot && q.site === undefined && q.len >= T.len), near = (q: { x: number; y: number }, R: number) => r.places.reduce((a, p) => a + (hyp(p[1] - q.x, p[2] - q.y) < R ? p[4] : 0), 0);
  const H = G.filter((q) => hyp(q.x - big[1], q.y - big[2]) < (grand ? 9000 : 4500)).sort((a, b) => +b.name.startsWith(big[0]) - +a.name.startsWith(big[0]) || b.platforms - a.platforms).slice(0, grand ? 6 : 1), lo = grand ? 90000 : 9000, hi = grand ? 160000 : 20000; let best: { p: Path; w: number; h: number; b: number } | null = null;
  for (const h of H) for (const q of G) {
    const d = hyp(q.x - h.x, q.y - h.y); if (d < lo || d > hi || Math.max(Math.abs(q.x), Math.abs(q.y)) > r.half * 0.95) continue; const pop = near(q, grand ? 9000 : 2500); if (pop < (grand ? 60000 : 4000)) continue;
    const p = buildPath(N, [h.id, q.id], T), L = 'why' in p ? 0 : p.legs[p.legs.length - 1].s1; if ('why' in p || L > d * 1.4) continue; const mid = p.els.filter((e) => e.t === 'p').length - 2, w = Math.sqrt(pop) * (1.3 - L / (hi * 1.4)) * (grand ? 1 : (mid < 7 ? 1 : 0.4) * (L < 12500 || mid < 2 ? 0.6 : 1)); if (!best || w > best.w) best = { p, w, h: h.id, b: q.id };
  }
  if (!best) return tr`Aucune ligne de départ dans cette région`; const E = new Set(best.p.legs.map((l) => l.e)), gares = new Set(best.p.els.filter((e) => e.t === 'p').map((e) => e.key)), j = N.toJSON(); j.links = []; j.edges = j.edges.filter((e) => E.has(e.id)); const K = new Set(j.edges.flatMap((e) => [e.a, e.b]));
  j.nodes = j.nodes.filter((n) => K.has(n.id)); j.stations = j.stations.filter((q) => gares.has(q.id)); for (const q of j.stations) q.platforms = Math.min(q.platforms, q.id === best.h ? 4 : 2); for (const n of j.nodes) if (n.st && !gares.has(n.st)) n.st = 0;
  s.net = Network.from(s.terrain, j); s.net.touch(); s.changed();
  const stops = grand ? [best.h, best.b] : best.p.els.filter((e) => e.t === 'p' && s.net.stations.get(e.key)!.len >= T.len).map((e) => e.key), l = s.addLine(stops, T.id, '#d1382e'), e = grand ? 120 : 60; if (l.error) return l.error; s.updateLine(l, { peak: e / 2, off: e, eve: e });
  const n = grand ? 16 : 8, d = s.suggestDepot(l, n, 1); if (!d) return tr`Pas de place pour le premier dépôt`; const D = s.buildDepot(d, n, 1, true); if (typeof D === 'string') return D; const c = s.money; s.money = 1e12; s.updateLine(l, { depot: D.id }); s.setFleet(l, s.needed(l)); s.money = c; for (const k of Object.keys(s.led) as (keyof typeof s.led)[]) s.led[k] = 0; s.undo = []; return null;
}
