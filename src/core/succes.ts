// Succès : faits marquants, mesurés sur la partie en cours ou sur toutes les parties réunies. Aucun ne dépend de l'interface.
import { TRAIN, TRAINS } from './catalog';
import { amenage, plafond } from './gares';
import type { Record_ } from './records';
import type { Mode } from './region';
import type { Sim } from './sim';
import { trajet } from './defis';

/** Ce que le joueur a fait dans toutes ses parties. */
export interface Palmares { trains: Record<string, Record_>; etoiles: number; parfaits: number; carriere: number; licences: number; toutes: number } // étoiles des défis, défis à trois étoiles, étoiles de carrière, licences acquises et existantes
export type Theme = 'Exploitation' | 'Réseau' | 'Matériel' | 'À bord' | 'Objectifs';
/** but : valeur à atteindre ; val : où on en est, ou null si la partie ne s'y prête pas. */
export interface Succes { id: string; nom: string; text: string; theme: Theme; but: number; val: (s: Sim, p: Palmares) => number }
const hier = (s: Sim) => s.hist[s.hist.length - 1], L = (s: Sim) => [...s.lines.values()].filter((l) => l.active && !l.error && l.tripsY > 0), E = (s: Sim) => [...s.net.edges.values()], mode = (s: Sim, m: Mode) => L(s).filter((l) => TRAIN[l.type].modes.includes(m) && !TRAIN[l.type].fret).length;
const tous = (p: Palmares, k: 'km' | 'pax', fret = false) => Object.entries(p.trains).reduce((a, [t, r]) => a + (TRAIN[t] && !!TRAIN[t].fret === fret ? r[k] : 0), 0), vite = (p: Palmares) => Math.max(0, ...Object.values(p.trains).map((r) => r.v));
const jour = (n: number, id: string, nom: string): Succes => ({ id, nom, text: `${n.toLocaleString('fr-FR')} voyageurs en une journée`, theme: 'Exploitation', but: n, val: (s) => hier(s)?.pax ?? 0 });

export const SUCCES: Succes[] = [
  { id: 'depart', nom: 'En voiture !', text: 'Faire rouler un premier train', theme: 'Exploitation', but: 1, val: (_, p) => (tous(p, 'km') + tous(p, 'km', true) > 1 ? 1 : 0) },
  jour(1000, 'j1', 'Premiers abonnés'), jour(10000, 'j2', 'Heure de pointe'), jour(50000, 'j3', 'Marée humaine'), jour(200000, 'j4', 'Toute la ville à bord'),
  { id: 'total', nom: 'Dix millions', text: 'Transporter 10 millions de voyageurs, toutes parties réunies', theme: 'Exploitation', but: 1e7, val: (_, p) => tous(p, 'pax') },
  { id: 'heure', nom: 'Réglé comme une horloge', text: 'Une journée entière sans un seul retard, avec au moins 100 trains', theme: 'Exploitation', but: 100, val: (s) => { const n = L(s).reduce((a, l) => a + l.tripsY, 0); return hier(s)?.punct === 1 ? n : 0; } },
  { id: 'part', nom: 'Adieu la voiture', text: '30 % des trajets de la zone desservie faits en train', theme: 'Exploitation', but: 0.3, val: (s) => (s.asg && hier(s)?.pax >= 2000 ? s.asg.total / (s.asg.total + s.asg.car) : 0) },
  { id: 'rentable', nom: 'Dans le vert', text: '5 M€ de bénéfice en un mois', theme: 'Exploitation', but: 5e6, val: (s) => Object.entries(hier(s)?.led ?? {}).reduce((a, [k, v]) => (k === 'travaux' || k === 'materiel' || k === 'contrats' ? a : a + v), 0) },
  { id: 'dix', nom: 'Dix ans déjà', text: 'Tenir une compagnie pendant 120 mois', theme: 'Exploitation', but: 120, val: (s) => (s.lines.size ? s.day : 0) },
  { id: 'lignes', nom: 'Toile d’araignée', text: '10 lignes en service le même jour', theme: 'Réseau', but: 10, val: (s) => L(s).length },
  { id: 'tram', nom: 'Retour en ville', text: 'Ouvrir une ligne de tramway', theme: 'Réseau', but: 1, val: (s) => mode(s, 'tram') },
  { id: 'metro', nom: 'Sous les pavés', text: 'Ouvrir une ligne de métro', theme: 'Réseau', but: 1, val: (s) => mode(s, 'metro') },
  { id: 'trois', nom: 'Trois en un', text: 'Train, tramway et métro dans le même réseau', theme: 'Réseau', but: 3, val: (s) => (['rail', 'tram', 'metro'] as Mode[]).filter((m) => mode(s, m)).length },
  { id: 'quatre', nom: 'Grande artère', text: 'Une section à quatre voies', theme: 'Réseau', but: 4, val: (s) => E(s).reduce((a, e) => Math.max(a, e.imported ? 0 : e.tracks), 0) },
  { id: 'lgv', nom: 'Ruban d’acier', text: 'Construire 100 km de ligne à grande vitesse', theme: 'Réseau', but: 100, val: (s) => E(s).reduce((a, e) => a + (e.kind === 'hsl' && !e.imported ? e.len / 1000 : 0), 0) },
  { id: 'tunnel', nom: 'Taupe', text: 'Construire 10 km de tunnel', theme: 'Réseau', but: 10, val: (s) => E(s).reduce((a, e) => a + (e.imported ? 0 : e.struct.reduce((b, q) => b + (q[2] === 'tunnel' ? (q[1] - q[0]) / 1000 : 0), 0)), 0) },
  { id: 'pole', nom: 'Changez ici', text: 'Relier deux gares en pôle d’échange', theme: 'Réseau', but: 1, val: (s) => s.net.links.length },
  { id: 'gare', nom: 'Cathédrale du rail', text: 'Donner à une gare le plus grand bâtiment possible', theme: 'Réseau', but: 1, val: (s) => ([...s.net.stations.values()].some((q) => q.mode === 'rail' && !q.depot && q.am && amenage(q).bat >= plafond(q, 'bat')) ? 1 : 0) },
  { id: 'fret', nom: 'Le wagon de queue', text: '1 000 tonnes de marchandises en une journée', theme: 'Exploitation', but: 1000, val: (s) => Math.max(s.fretPrev, s.fretDay) },
  { id: 'fret2', nom: 'Poids lourd', text: '20 000 tonnes de marchandises en une journée', theme: 'Exploitation', but: 20000, val: (s) => s.fretPrev },
  { id: 'v200', nom: 'À fond de train', text: 'Atteindre 200 km/h', theme: 'Matériel', but: 200, val: (_, p) => Math.round(vite(p)) },
  { id: 'v300', nom: 'Plus vite que le vent', text: 'Atteindre 300 km/h', theme: 'Matériel', but: 300, val: (_, p) => Math.round(vite(p)) },
  { id: 'couple', nom: 'Main dans la main', text: 'Faire rouler deux rames accouplées', theme: 'Matériel', but: 1, val: (s) => (s.trains.some((t) => t.um.length > 0 && t.st !== 'depot') ? 1 : 0) },
  { id: 'nuit', nom: 'Marchand de sable', text: 'Faire rouler un train de nuit', theme: 'Matériel', but: 1, val: (_, p) => (TRAINS.some((t) => t.nuit && (p.trains[t.id]?.km ?? 0) > 50) ? 1 : 0) },
  { id: 'livree', nom: 'Haute couture', text: 'Dessiner sa propre livrée', theme: 'Matériel', but: 1, val: (s) => (s.liv || [...s.lines.values()].some((l) => l.liv) ? 1 : 0) },
  { id: 'musee10', nom: 'Collectionneur', text: '10 modèles différents au musée', theme: 'Matériel', but: 10, val: (_, p) => roules(p).length },
  { id: 'musee30', nom: 'Conservateur', text: '30 modèles différents au musée', theme: 'Matériel', but: 30, val: (_, p) => roules(p).length },
  { id: 'million', nom: 'Vingt-cinq fois le tour de la Terre', text: 'Un million de kilomètres, toutes parties réunies', theme: 'Matériel', but: 1e6, val: (_, p) => tous(p, 'km') + tous(p, 'km', true) },
  { id: 'conduite', nom: 'Aux commandes', text: 'Conduire un train jusqu’au terminus', theme: 'À bord', but: 1, val: (s) => s.carnet.conduites },
  { id: 'parfait', nom: 'Main de velours', text: 'Trois étoiles à la fin d’un service', theme: 'À bord', but: 1, val: (s) => s.carnet.parfaites },
  { id: 'parfait5', nom: 'Chef de bord', text: 'Cinq services à trois étoiles dans la même partie', theme: 'À bord', but: 5, val: (s) => s.carnet.parfaites },
  { id: 'km100', nom: 'L’appel du rail', text: 'Conduire 100 km dans la même partie', theme: 'À bord', but: 100, val: (s) => s.carnet.kmConduits },
  { id: 'contrat', nom: 'Marché conclu', text: 'Tenir un contrat', theme: 'Objectifs', but: 1, val: (s) => s.carnet.contrats },
  { id: 'contrat10', nom: 'Parole tenue', text: '10 contrats tenus dans la même partie', theme: 'Objectifs', but: 10, val: (s) => s.carnet.contrats },
  { id: 'defi', nom: 'Pari gagné', text: 'Trois étoiles à un défi', theme: 'Objectifs', but: 1, val: (_, p) => p.parfaits },
  { id: 'defi15', nom: 'Constellation', text: '15 étoiles de défis', theme: 'Objectifs', but: 15, val: (_, p) => p.etoiles },
  { id: 'carriere', nom: 'Une affaire qui roule', text: '5 étoiles en carrière', theme: 'Objectifs', but: 5, val: (_, p) => p.carriere },
  { id: 'carriere2', nom: 'Magnat du rail', text: '40 étoiles en carrière', theme: 'Objectifs', but: 40, val: (_, p) => p.carriere },
  { id: 'licences', nom: 'Permis toutes catégories', text: 'Posséder toutes les licences de la carrière', theme: 'Objectifs', but: 1, val: (_, p) => (p.toutes > 0 && p.licences >= p.toutes ? 1 : 0) },
  { id: 'sud', nom: 'La Méditerranée en trois heures', text: 'Paris à Marseille en moins de 3 h 30, sur la carte de France', theme: 'Objectifs', but: 1, val: (s) => { if (!s.region.grand) return 0; const m = trajet(s, 'Paris', 'Marseille'); return m !== null && m <= 210 ? 1 : 0; } },
];
/** Modèles qui ont vraiment roulé. */
export const roules = (p: Palmares) => TRAINS.filter((t) => (p.trains[t.id]?.km ?? 0) > 1);
/** Additionne les carnets de plusieurs parties. */
export function reunir(C: Record<string, Record_>[]): Record<string, Record_> { const o: Record<string, Record_> = {}; for (const c of C) for (const [t, r] of Object.entries(c)) { const q = (o[t] ??= { n: 0, km: 0, pax: 0, v: 0, t0: r.t0 }); q.n = Math.max(q.n, r.n); q.km += r.km; q.pax += r.pax; q.v = Math.max(q.v, r.v); q.t0 = Math.min(q.t0, r.t0); } return o; }
