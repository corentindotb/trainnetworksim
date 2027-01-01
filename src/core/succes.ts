// Succès : faits marquants, mesurés sur la partie en cours ou sur toutes les parties réunies. Aucun ne dépend de l'interface.
import { nombre, tr } from './langue';
import { TRAIN, TRAINS } from './catalog';
import { amenage, plafond } from './gares';
import type { Record_ } from './records';
import type { Mode } from './region';
import type { Sim } from './sim';
import { trajet } from './defis';

/** Ce que le joueur a fait dans toutes ses parties. */
export interface Palmares { trains: Record<string, Record_>; etoiles: number; parfaits: number; carriere: number; licences: number; toutes: number; conduite: { services: number; parfaits: number; km: number; ecole: boolean; tgv: boolean } } // étoiles des défis, défis à trois étoiles, étoiles de carrière, licences acquises et existantes, carrière de conducteur
export type Theme = string;
/** but : valeur à atteindre ; val : où on en est, ou null si la partie ne s'y prête pas. */
export interface Succes { id: string; nom: string; text: string; theme: Theme; but: number; val: (s: Sim, p: Palmares) => number }
const hier = (s: Sim) => s.hist[s.hist.length - 1], L = (s: Sim) => [...s.lines.values()].filter((l) => l.active && !l.error && l.tripsY > 0), E = (s: Sim) => [...s.net.edges.values()], mode = (s: Sim, m: Mode) => L(s).filter((l) => TRAIN[l.type].modes.includes(m) && !TRAIN[l.type].fret).length;
const tous = (p: Palmares, k: 'km' | 'pax', fret = false) => Object.entries(p.trains).reduce((a, [t, r]) => a + (TRAIN[t] && !!TRAIN[t].fret === fret ? r[k] : 0), 0), vite = (p: Palmares) => Math.max(0, ...Object.values(p.trains).map((r) => r.v));
const jour = (n: number, id: string, nom: string): Succes => ({ id, nom, text: tr`${nombre(n)} voyageurs en une journée`, theme: tr`Exploitation`, but: n, val: (s) => hier(s)?.pax ?? 0 });

export const SUCCES: Succes[] = [
  { id: 'depart', nom: tr`En voiture !`, text: tr`Faire rouler un premier train`, theme: tr`Exploitation`, but: 1, val: (_, p) => (tous(p, 'km') + tous(p, 'km', true) > 1 ? 1 : 0) },
  jour(1000, 'j1', tr`Premiers abonnés`), jour(10000, 'j2', tr`Heure de pointe`), jour(50000, 'j3', tr`Marée humaine`), jour(200000, 'j4', tr`Toute la ville à bord`),
  { id: 'total', nom: tr`Dix millions`, text: tr`Transporter 10 millions de voyageurs, toutes parties réunies`, theme: tr`Exploitation`, but: 1e7, val: (_, p) => tous(p, 'pax') },
  { id: 'heure', nom: tr`Réglé comme une horloge`, text: tr`Une journée entière sans un seul retard, avec au moins 100 trains`, theme: tr`Exploitation`, but: 100, val: (s) => { const n = L(s).reduce((a, l) => a + l.tripsY, 0); return hier(s)?.punct === 1 ? n : 0; } },
  { id: 'part', nom: tr`Adieu la voiture`, text: tr`30 % des trajets de la zone desservie faits en train`, theme: tr`Exploitation`, but: 0.3, val: (s) => (s.asg && hier(s)?.pax >= 2000 ? s.asg.total / (s.asg.total + s.asg.car) : 0) },
  { id: 'rentable', nom: tr`Dans le vert`, text: tr`5 M€ de bénéfice en un mois`, theme: tr`Exploitation`, but: 5e6, val: (s) => Object.entries(hier(s)?.led ?? {}).reduce((a, [k, v]) => (k === 'travaux' || k === 'materiel' || k === 'contrats' ? a : a + v), 0) },
  { id: 'dix', nom: tr`Dix ans déjà`, text: tr`Tenir une compagnie pendant 120 mois`, theme: tr`Exploitation`, but: 120, val: (s) => (s.lines.size ? s.day : 0) },
  { id: 'lignes', nom: tr`Toile d’araignée`, text: tr`10 lignes en service le même jour`, theme: tr`Réseau`, but: 10, val: (s) => L(s).length },
  { id: 'tram', nom: tr`Retour en ville`, text: tr`Ouvrir une ligne de tramway`, theme: tr`Réseau`, but: 1, val: (s) => mode(s, 'tram') },
  { id: 'metro', nom: tr`Sous les pavés`, text: tr`Ouvrir une ligne de métro`, theme: tr`Réseau`, but: 1, val: (s) => mode(s, 'metro') },
  { id: 'trois', nom: tr`Trois en un`, text: tr`Train, tramway et métro dans le même réseau`, theme: tr`Réseau`, but: 3, val: (s) => (['rail', 'tram', 'metro'] as Mode[]).filter((m) => mode(s, m)).length },
  { id: 'quatre', nom: tr`Grande artère`, text: tr`Une section à quatre voies`, theme: tr`Réseau`, but: 4, val: (s) => E(s).reduce((a, e) => Math.max(a, e.imported ? 0 : e.tracks), 0) },
  { id: 'lgv', nom: tr`Ruban d’acier`, text: tr`Construire 100 km de ligne à grande vitesse`, theme: tr`Réseau`, but: 100, val: (s) => E(s).reduce((a, e) => a + (e.kind === 'hsl' && !e.imported ? e.len / 1000 : 0), 0) },
  { id: 'tunnel', nom: tr`Taupe`, text: tr`Construire 10 km de tunnel`, theme: tr`Réseau`, but: 10, val: (s) => E(s).reduce((a, e) => a + (e.imported ? 0 : e.struct.reduce((b, q) => b + (q[2] === 'tunnel' ? (q[1] - q[0]) / 1000 : 0), 0)), 0) },
  { id: 'pole', nom: tr`Changez ici`, text: tr`Relier deux gares en pôle d’échange`, theme: tr`Réseau`, but: 1, val: (s) => s.net.links.length },
  { id: 'gare', nom: tr`Cathédrale du rail`, text: tr`Donner à une gare le plus grand bâtiment possible`, theme: tr`Réseau`, but: 1, val: (s) => ([...s.net.stations.values()].some((q) => q.mode === 'rail' && !q.depot && q.am && amenage(q).bat >= plafond(q, 'bat')) ? 1 : 0) },
  { id: 'fret', nom: tr`Le wagon de queue`, text: tr`1 000 tonnes de marchandises en une journée`, theme: tr`Exploitation`, but: 1000, val: (s) => Math.max(s.fretPrev, s.fretDay) },
  { id: 'fret2', nom: tr`Poids lourd`, text: tr`20 000 tonnes de marchandises en une journée`, theme: tr`Exploitation`, but: 20000, val: (s) => s.fretPrev },
  { id: 'v200', nom: tr`À fond de train`, text: tr`Atteindre 200 km/h`, theme: tr`Matériel`, but: 200, val: (_, p) => Math.round(vite(p)) },
  { id: 'v300', nom: tr`Plus vite que le vent`, text: tr`Atteindre 300 km/h`, theme: tr`Matériel`, but: 300, val: (_, p) => Math.round(vite(p)) },
  { id: 'couple', nom: tr`Main dans la main`, text: tr`Faire rouler deux rames accouplées`, theme: tr`Matériel`, but: 1, val: (s) => (s.trains.some((t) => t.um.length > 0 && t.st !== 'depot') ? 1 : 0) },
  { id: 'nuit', nom: tr`Marchand de sable`, text: tr`Faire rouler un train de nuit`, theme: tr`Matériel`, but: 1, val: (_, p) => (TRAINS.some((t) => t.nuit && (p.trains[t.id]?.km ?? 0) > 50) ? 1 : 0) },
  { id: 'livree', nom: tr`Haute couture`, text: tr`Dessiner sa propre livrée`, theme: tr`Matériel`, but: 1, val: (s) => (s.liv || [...s.lines.values()].some((l) => l.liv) ? 1 : 0) },
  { id: 'musee10', nom: tr`Collectionneur`, text: tr`10 modèles différents au musée`, theme: tr`Matériel`, but: 10, val: (_, p) => roules(p).length },
  { id: 'musee30', nom: tr`Conservateur`, text: tr`30 modèles différents au musée`, theme: tr`Matériel`, but: 30, val: (_, p) => roules(p).length },
  { id: 'million', nom: tr`Vingt-cinq fois le tour de la Terre`, text: tr`Un million de kilomètres, toutes parties réunies`, theme: tr`Matériel`, but: 1e6, val: (_, p) => tous(p, 'km') + tous(p, 'km', true) },
  { id: 'conduite', nom: tr`Aux commandes`, text: tr`Conduire un train jusqu’au terminus`, theme: tr`À bord`, but: 1, val: (s, p) => s.carnet.conduites + p.conduite.services },
  { id: 'parfait', nom: tr`Main de velours`, text: tr`Trois étoiles à la fin d’un service`, theme: tr`À bord`, but: 1, val: (s, p) => s.carnet.parfaites + p.conduite.parfaits },
  { id: 'parfait5', nom: tr`Chef de bord`, text: tr`Cinq services à trois étoiles, dans une partie ou en carrière`, theme: tr`À bord`, but: 5, val: (s, p) => Math.max(s.carnet.parfaites, p.conduite.parfaits) },
  { id: 'km100', nom: tr`L’appel du rail`, text: tr`Conduire 100 km, dans une partie ou en carrière`, theme: tr`À bord`, but: 100, val: (s, p) => Math.max(s.carnet.kmConduits, p.conduite.km) },
  { id: 'ecole', nom: tr`Permis en poche`, text: tr`Réussir les cinq leçons de l’école de conduite`, theme: tr`À bord`, but: 1, val: (_, p) => (p.conduite.ecole ? 1 : 0) },
  { id: 'tgv300', nom: tr`À trois cents à l’heure`, text: tr`Terminer un service de TGV en carrière de conducteur`, theme: tr`À bord`, but: 1, val: (_, p) => (p.conduite.tgv ? 1 : 0) },
  { id: 'contrat', nom: tr`Marché conclu`, text: tr`Tenir un contrat`, theme: tr`Objectifs`, but: 1, val: (s) => s.carnet.contrats },
  { id: 'contrat10', nom: tr`Parole tenue`, text: tr`10 contrats tenus dans la même partie`, theme: tr`Objectifs`, but: 10, val: (s) => s.carnet.contrats },
  { id: 'defi', nom: tr`Pari gagné`, text: tr`Trois étoiles à un défi`, theme: tr`Objectifs`, but: 1, val: (_, p) => p.parfaits },
  { id: 'defi15', nom: tr`Constellation`, text: tr`15 étoiles de défis`, theme: tr`Objectifs`, but: 15, val: (_, p) => p.etoiles },
  { id: 'carriere', nom: tr`Une affaire qui roule`, text: tr`5 étoiles en carrière`, theme: tr`Objectifs`, but: 5, val: (_, p) => p.carriere },
  { id: 'carriere2', nom: tr`Magnat du rail`, text: tr`40 étoiles en carrière`, theme: tr`Objectifs`, but: 40, val: (_, p) => p.carriere },
  { id: 'licences', nom: tr`Permis toutes catégories`, text: tr`Posséder toutes les licences de la carrière`, theme: tr`Objectifs`, but: 1, val: (_, p) => (p.toutes > 0 && p.licences >= p.toutes ? 1 : 0) },
  { id: 'sud', nom: tr`La Méditerranée en trois heures`, text: tr`Paris à Marseille en moins de 3 h 30, sur la carte de France`, theme: tr`Objectifs`, but: 1, val: (s) => { if (!s.region.grand) return 0; const m = trajet(s, 'Paris', 'Marseille'); return m !== null && m <= 210 ? 1 : 0; } },
];
/** Modèles qui ont vraiment roulé. */
export const roules = (p: Palmares) => TRAINS.filter((t) => (p.trains[t.id]?.km ?? 0) > 1);
/** Additionne les carnets de plusieurs parties. */
export function reunir(C: Record<string, Record_>[]): Record<string, Record_> { const o: Record<string, Record_> = {}; for (const c of C) for (const [t, r] of Object.entries(c)) { const q = (o[t] ??= { n: 0, km: 0, pax: 0, v: 0, t0: r.t0 }); q.n = Math.max(q.n, r.n); q.km += r.km; q.pax += r.pax; q.v = Math.max(q.v, r.v); q.t0 = Math.min(q.t0, r.t0); } return o; }
