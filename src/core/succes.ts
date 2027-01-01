// Succès : faits marquants, mesurés sur la partie en cours ou sur toutes les parties réunies, récompensés par des trophées de bronze, de fer ou d'or. Aucun ne dépend de l'interface.
import { nombre, PC, tr } from './langue';
import { TRAIN, TRAINS } from './catalog';
import { amenage, plafond } from './gares';
import type { Record_ } from './records';
import type { Mode } from './region';
import type { Sim } from './sim';
import { trajet } from './defis';

/** Ce que le joueur a fait dans toutes ses parties. */
export interface Palmares { trains: Record<string, Record_>; etoiles: number; parfaits: number; carriere: number; licences: number; toutes: number; conduite: { services: number; parfaits: number; km: number; ecole: boolean; tgv: boolean } } // étoiles des défis, défis à trois étoiles, étoiles de carrière, licences acquises et existantes, carrière de conducteur
export type Theme = string;
/** Métal d'un trophée, du plus facile au plus difficile : bronze, fer, or. */
export type Metal = 0 | 1 | 2;
export const METAL = [tr`Trophée de bronze`, tr`Trophée de fer`, tr`Trophée d’or`];
/** id : clé enregistrée chez le joueur, à ne jamais changer ; but : valeur à atteindre. */
export interface Palier { id: string; m: Metal; but: number }
/** text : ce qu'il faut faire pour atteindre n ; court : n seul, sur un trophée ; val : où en est le joueur, 0 si la partie ne s'y prête pas. */
export interface Succes { id: string; nom: string; theme: Theme; text: (n: number) => string; court: (n: number) => string; paliers: Palier[]; val: (s: Sim, p: Palmares) => number }
const hier = (s: Sim) => s.hist[s.hist.length - 1], L = (s: Sim) => [...s.lines.values()].filter((l) => l.active && !l.error && l.tripsY > 0), E = (s: Sim) => [...s.net.edges.values()], mode = (s: Sim, m: Mode) => L(s).filter((l) => TRAIN[l.type].modes.includes(m) && !TRAIN[l.type].fret).length;
const tous = (p: Palmares, k: 'km' | 'pax', fret = false) => Object.entries(p.trains).reduce((a, [t, r]) => a + (TRAIN[t] && !!TRAIN[t].fret === fret ? r[k] : 0), 0), vite = (p: Palmares) => Math.max(0, ...Object.values(p.trains).map((r) => r.v));
const N = nombre, EX = tr`Exploitation`, RE = tr`Réseau`, MA = tr`Matériel`, BO = tr`À bord`, OB = tr`Objectifs`, jour = (n: number) => tr`${N(n)} voyageurs en une journée`;
/** Succès en trois paliers : bronze, fer, or. */
const trois = (id: string, theme: Theme, nom: string, text: Succes['text'], P: [string, number][], val: Succes['val'], court: Succes['court'] = (n) => N(n)): Succes => ({ id, nom, theme, text, court, val, paliers: P.map(([k, but], m) => ({ id: k, m: m as Metal, but })) });
/** Succès d'un seul trophée, dont le métal dit la difficulté. */
const un = (id: string, theme: Theme, m: Metal, nom: string, text: string, val: Succes['val'], but = 1): Succes => ({ id, nom, theme, text: () => text, court: (n) => N(n), val, paliers: [{ id, m, but }] });

export const SUCCES: Succes[] = [
  un('depart', EX, 0, tr`En voiture !`, tr`Faire rouler un premier train`, (_, p) => (tous(p, 'km') + tous(p, 'km', true) > 1 ? 1 : 0)),
  un('j1', EX, 0, tr`Premiers abonnés`, jour(1000), (s) => hier(s)?.pax ?? 0, 1000),
  trois('voyageurs', EX, tr`Marée humaine`, jour, [['j2', 1e4], ['j3', 5e4], ['j4', 2e5]], (s) => hier(s)?.pax ?? 0),
  trois('millions', EX, tr`Des millions à bord`, (n) => tr`Transporter ${n / 1e6} million${n > 1e6 ? 's' : ''} de voyageurs, toutes parties réunies`, [['total1', 1e6], ['total', 1e7], ['total50', 5e7]], (_, p) => tous(p, 'pax'), (n) => tr`${n / 1e6} M##millions`),
  trois('horloge', EX, tr`Réglé comme une horloge`, (n) => tr`Une journée entière sans un seul retard, avec au moins ${n} trains`, [['heure20', 20], ['heure', 100], ['heure300', 300]], (s) => (hier(s)?.punct === 1 ? L(s).reduce((a, l) => a + l.tripsY, 0) : 0)),
  trois('voiture', EX, tr`Adieu la voiture`, (n) => tr`${Math.round(n * 100)} % des trajets de la zone desservie faits en train`, [['part10', 0.1], ['part20', 0.2], ['part', 0.3]], (s) => (s.asg && hier(s)?.pax >= 2000 ? s.asg.total / (s.asg.total + s.asg.car) : 0), (n) => `${Math.round(n * 100)}${PC}`),
  trois('benefice', EX, tr`Dans le vert`, (n) => tr`${n / 1e6} M€ de bénéfice en une journée`, [['rentable1', 1e6], ['rentable', 5e6], ['rentable15', 1.5e7]], (s) => Object.entries(hier(s)?.led ?? {}).reduce((a, [k, v]) => (k === 'travaux' || k === 'materiel' || k === 'contrats' ? a : a + v), 0), (n) => tr`${N(n / 1e6)} M€`),
  trois('duree', EX, tr`Fidèle au poste`, (n) => tr`Tenir une compagnie pendant ${n} jours`, [['jours30', 30], ['dix', 120], ['jours365', 365]], (s) => (s.lines.size ? s.day : 0)),
  trois('tonnes', EX, tr`Poids lourd`, (n) => tr`${N(n)} tonnes de marchandises en une journée`, [['fret', 1000], ['fret5', 5000], ['fret2', 20000]], (s) => Math.max(s.fretPrev, s.fretDay)),
  trois('toile', RE, tr`Toile d’araignée`, (n) => tr`${n} lignes en service le même jour`, [['lignes3', 3], ['lignes', 10], ['lignes20', 20]], (s) => L(s).length),
  un('tram', RE, 0, tr`Retour en ville`, tr`Ouvrir une ligne de tramway`, (s) => mode(s, 'tram')),
  un('metro', RE, 0, tr`Sous les pavés`, tr`Ouvrir une ligne de métro`, (s) => mode(s, 'metro')),
  un('trois', RE, 1, tr`Trois en un`, tr`Train, tramway et métro dans le même réseau`, (s) => (['rail', 'tram', 'metro'] as Mode[]).filter((m) => mode(s, m)).length, 3),
  un('quatre', RE, 0, tr`Grande artère`, tr`Une section à quatre voies`, (s) => E(s).reduce((a, e) => Math.max(a, e.imported ? 0 : e.tracks), 0), 4),
  trois('ruban', RE, tr`Ruban d’acier`, (n) => tr`Construire ${n} km de ligne à grande vitesse`, [['lgv25', 25], ['lgv', 100], ['lgv300', 300]], (s) => E(s).reduce((a, e) => a + (e.kind === 'hsl' && !e.imported ? e.len / 1000 : 0), 0)),
  trois('taupe', RE, tr`Taupe`, (n) => tr`Construire ${n} km de tunnel`, [['tunnel2', 2], ['tunnel', 10], ['tunnel30', 30]], (s) => E(s).reduce((a, e) => a + (e.imported ? 0 : e.struct.reduce((b, q) => b + (q[2] === 'tunnel' ? (q[1] - q[0]) / 1000 : 0), 0)), 0)),
  trois('poles', RE, tr`Changez ici`, (n) => tr`Créer ${n} pôle${n > 1 ? 's' : ''} d’échange entre deux gares`, [['pole', 1], ['pole5', 5], ['pole10', 10]], (s) => s.net.links.length),
  trois('cathedrale', RE, tr`Cathédrale du rail`, (n) => tr`Donner à ${n} gare${n > 1 ? 's' : ''} le plus grand bâtiment possible`, [['gare', 1], ['gare3', 3], ['gare8', 8]], (s) => [...s.net.stations.values()].filter((q) => q.mode === 'rail' && !q.depot && q.am && amenage(q).bat >= plafond(q, 'bat')).length),
  trois('vitesse', MA, tr`Plus vite que le vent`, (n) => tr`Atteindre ${n} km/h`, [['v160', 160], ['v200', 200], ['v300', 300]], (_, p) => Math.round(vite(p))),
  un('couple', MA, 0, tr`Main dans la main`, tr`Faire rouler deux rames accouplées`, (s) => (s.trains.some((t) => t.um.length > 0 && t.st !== 'depot') ? 1 : 0)),
  un('nuit', MA, 1, tr`Marchand de sable`, tr`Faire rouler un train de nuit`, (_, p) => (TRAINS.some((t) => t.nuit && (p.trains[t.id]?.km ?? 0) > 50) ? 1 : 0)),
  un('livree', MA, 0, tr`Haute couture`, tr`Dessiner sa propre livrée`, (s) => (s.liv || [...s.lines.values()].some((l) => l.liv) ? 1 : 0)),
  trois('musee', MA, tr`Conservateur`, (n) => tr`${n} modèles différents au musée`, [['musee10', 10], ['musee20', 20], ['musee30', 30]], (_, p) => roules(p).length),
  trois('lune', MA, tr`De la Terre à la Lune`, (n) => tr`${N(n)} km parcourus par tes trains, toutes parties réunies`, [['tour', 4e4], ['lune', 384000], ['million', 1e6]], (_, p) => tous(p, 'km') + tous(p, 'km', true)),
  trois('commandes', BO, tr`Aux commandes`, (n) => tr`Conduire ${n} train${n > 1 ? 's' : ''} jusqu’au terminus`, [['conduite', 1], ['conduite10', 10], ['conduite25', 25]], (s, p) => s.carnet.conduites + p.conduite.services),
  trois('velours', BO, tr`Main de velours`, (n) => tr`Finir ${n} service${n > 1 ? 's' : ''} avec trois étoiles, dans une partie ou en carrière`, [['parfait', 1], ['parfait5', 5], ['parfait16', 16]], (s, p) => Math.max(s.carnet.parfaites, p.conduite.parfaits)),
  trois('appel', BO, tr`L’appel du rail`, (n) => tr`Conduire ${n} km, dans une partie ou en carrière`, [['km25', 25], ['km100', 100], ['km500', 500]], (s, p) => Math.max(s.carnet.kmConduits, p.conduite.km)),
  un('ecole', BO, 0, tr`Permis en poche`, tr`Réussir les cinq leçons de l’école de conduite`, (_, p) => (p.conduite.ecole ? 1 : 0)),
  un('tgv300', BO, 2, tr`À trois cents à l’heure`, tr`Terminer un service de TGV en carrière de conducteur`, (_, p) => (p.conduite.tgv ? 1 : 0)),
  trois('parole', OB, tr`Parole tenue`, (n) => tr`Tenir ${n} contrat${n > 1 ? 's' : ''} dans la même partie`, [['contrat', 1], ['contrat10', 10], ['contrat25', 25]], (s) => s.carnet.contrats),
  trois('pari', OB, tr`Pari gagné`, (n) => tr`Réussir ${n} défi${n > 1 ? 's' : ''} avec trois étoiles`, [['defi', 1], ['defi5', 5], ['defi12', 12]], (_, p) => p.parfaits),
  trois('constellation', OB, tr`Constellation`, (n) => tr`${n} étoiles de défis`, [['etoiles5', 5], ['defi15', 15], ['etoiles30', 30]], (_, p) => p.etoiles),
  trois('magnat', OB, tr`Magnat du rail`, (n) => tr`${n} étoiles en carrière`, [['carriere', 5], ['carriere20', 20], ['carriere2', 40]], (_, p) => p.carriere),
  un('licences', OB, 2, tr`Permis toutes catégories`, tr`Posséder toutes les licences de la carrière`, (_, p) => (p.toutes > 0 && p.licences >= p.toutes ? 1 : 0)),
  un('sud', OB, 2, tr`La Méditerranée en trois heures`, tr`Paris à Marseille en moins de 3 h 30, sur la carte de France`, (s) => { if (!s.region.grand) return 0; const m = trajet(s, 'Paris', 'Marseille'); return m !== null && m <= 210 ? 1 : 0; }),
];
export const THEMES: Theme[] = [EX, RE, MA, BO, OB];
export const TROPHEES = SUCCES.flatMap((q) => q.paliers);
/** Date d'obtention de chaque trophée. */
export type Faits = Record<string, number>;
/** Un trophée en vaut d'autres : ceux des paliers inférieurs, même s'ils ont été créés après. */
export function completer(F: Faits): Faits { for (const { paliers: P } of SUCCES) for (let i = P.length - 1; i > 0; i--) if (F[P[i].id] && !F[P[i - 1].id]) F[P[i - 1].id] = F[P[i].id]; return F; }
/** Trophées gagnés depuis F : un par succès, le plus haut, avec tous ceux qu'il emporte. */
export function gagnes(s: Sim, p: Palmares, F: Faits, seuls?: string[]): { q: Succes; p: Palier; ids: string[] }[] {
  return SUCCES.flatMap((q) => { if ((seuls && !seuls.includes(q.id)) || q.paliers.every((x) => F[x.id])) return []; const v = q.val(s, p), R = q.paliers.filter((x) => !F[x.id] && v >= x.but); return R.length ? [{ q, p: R[R.length - 1], ids: R.map((x) => x.id) }] : []; });
}
/** Modèles qui ont vraiment roulé. */
export const roules = (p: Palmares) => TRAINS.filter((t) => (p.trains[t.id]?.km ?? 0) > 1);
/** Additionne les carnets de plusieurs parties. */
export function reunir(C: Record<string, Record_>[]): Record<string, Record_> { const o: Record<string, Record_> = {}; for (const c of C) for (const [t, r] of Object.entries(c)) { const q = (o[t] ??= { n: 0, km: 0, pax: 0, v: 0, t0: r.t0 }); q.n = Math.max(q.n, r.n); q.km += r.km; q.pax += r.pax; q.v = Math.max(q.v, r.v); q.t0 = Math.min(q.t0, r.t0); } return o; }
