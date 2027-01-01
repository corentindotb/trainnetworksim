// École de conduite et carrière de conducteur : de vrais parcours, sur les vraies lignes des cartes fournies.
import { TRAIN } from './catalog';
import { bilan, type Conduite, type Niveau } from './conduite';
import type { Prevu } from './incidents';
import { tr } from './langue';
import type { Region } from './region';
import { buildPath, stopFront } from './routing';
import { Sim, type Train } from './sim';

export type Temps = NonNullable<Sim['temps']>;
/** Un parcours : gares de passage (premières lettres de leur nom), toutes desservies ou non, heure, intervalle entre deux trains, temps et incidents écrits d'avance. */
export interface Trajet { region: string; type: string; gares: string[]; direct?: boolean; h: number; pas: number; temps?: Temps; prevus?: Prevu[]; plein?: number } // plein : remplissage au départ, 0,4 sinon
/** km, min : longueur et durée, arrondies, annoncées au menu. */
export interface Service extends Trajet { id: string; nom: string; texte: string; km: number; min: number }
export interface Grade { id: string; nom: string; texte: string; pts: number; services: Service[] }

const PLUIE: Temps = { grip: 0.78, v: 1, k: 'pluie' }, NEIGE: Temps = { grip: 0.7, v: 0.9, k: 'neige' }, BROUILLARD: Temps = { grip: 0.92, v: 1, k: 'brouillard' }, TEMPETE: Temps = { grip: 0.72, v: 0.85, k: 'tempete' }, CLAIR: Temps = { grip: 1, v: 1, k: 'clair' };

export const GRADES: Grade[] = [
  { id: 'tram', nom: tr`Conducteur de tramway`, texte: tr`Arrêts rapprochés, rues étroites : le meilleur endroit pour apprendre à s’arrêter juste.`, pts: 0, services: [
    { id: 'tram1', km: 2, min: 6, nom: tr`Premier service`, texte: tr`Strasbourg, neuf heures et demie, ciel clair. Quelques arrêts pour prendre le tramway en main.`, region: 'strasbourg', type: 'tram45', gares: ['Rotonde', 'Homme de Fer'], h: 9.5, pas: 6, temps: CLAIR },
    { id: 'tram2', km: 3, min: 9, plein: 0.65, nom: tr`Les quais de Bordeaux`, texte: tr`Le long de la Garonne à l’heure de pointe, puis une portion en travaux.`, region: 'bordeaux', type: 'tram32', gares: ['Quinconces-Fleuve', 'Gare Saint-Jean'], h: 17.5, pas: 5, temps: CLAIR, prevus: [{ k: 'travaux', km: 0.9 }] },
    { id: 'tram3', km: 4, min: 15, nom: tr`Sous la neige de Grenoble`, texte: tr`Le soir tombe, les rails glissent : freine tôt et doucement.`, region: 'grenoble', type: 'tfs', gares: ['Grenoble - Gares', 'Maison Communale'], h: 18.6, pas: 10, temps: NEIGE },
  ] },
  { id: 'metro', nom: tr`Conducteur de métro`, texte: tr`Un départ toutes les trois minutes et des quais à la longueur du train : chaque mètre compte.`, pts: 5, services: [
    { id: 'metro1', km: 5, min: 9, nom: tr`Sous la Saône`, texte: tr`La ligne D de Lyon, de Vaise à la Guillotière, en passant sous la rivière.`, region: 'lyon', type: 'mpl85', gares: ['Gare de Vaise', 'Guillotière'], h: 10, pas: 5 },
    { id: 'metro2', km: 5, min: 10, plein: 0.8, nom: tr`Heure de pointe à Toulouse`, texte: tr`Des quais pleins, un départ toutes les trois minutes et une porte capricieuse.`, region: 'toulouse', type: 'metro52', gares: ['Arènes', 'Jolimont'], h: 8.1, pas: 3, prevus: [{ k: 'porte', km: 0.8 }] },
    { id: 'metro3', km: 7, min: 17, nom: tr`Le Vieux-Port`, texte: tr`À Marseille, un signal s’éteint entre deux stations : appelle le régulateur avant d’avancer.`, region: 'marseille', type: 'mp89', gares: ['La Fourragère', 'Saint-Charles'], h: 12.2, pas: 5, prevus: [{ k: 'signal', km: 1.5 }] },
  ] },
  { id: 'regional', nom: tr`Conducteur de train régional`, texte: tr`140 km/h entre deux villages : il faut freiner un kilomètre avant la gare.`, pts: 11, services: [
    { id: 'regio1', km: 23, min: 21, nom: tr`La plaine d’Alsace`, texte: tr`De Sélestat à Erstein le matin, toutes les gares, au milieu des champs.`, region: 'strasbourg', type: 'regio', gares: ['Sélestat', 'Erstein'], h: 8.2, pas: 15, temps: CLAIR },
    { id: 'regio2', km: 15, min: 14, nom: tr`La Côte Bleue`, texte: tr`De L’Estaque à Carry, le long de la Méditerranée, au coucher du soleil.`, region: 'marseille', type: 'diesel', gares: ['L\'Estaque', 'Carry-le-Rouet'], h: 19.6, pas: 30, temps: CLAIR },
    { id: 'regio3', km: 41, min: 36, nom: tr`Tempête sur le Finistère`, texte: tr`De Landerneau à Morlaix sous la tempête. Attention aux animaux échappés sur la voie.`, region: 'brest', type: 'diesel', gares: ['Landerneau', 'Morlaix'], h: 16.5, pas: 30, temps: TEMPETE, prevus: [{ k: 'animal', km: 3.5 }] },
    { id: 'regio4', km: 28, min: 18, nom: tr`Le train des neiges`, texte: tr`D’Albertville à Moûtiers, au petit matin, sous les flocons.`, region: 'annecy', type: 'agc', gares: ['Albertville', 'Moûtiers'], h: 7.4, pas: 30, temps: NEIGE },
  ] },
  { id: 'loco', nom: tr`Conducteur de grandes lignes`, texte: tr`Une locomotive, des centaines de tonnes derrière, et des freins qui prennent leur temps.`, pts: 20, services: [
    { id: 'loco1', km: 63, min: 37, nom: tr`Corail pour Saint-Nazaire`, texte: tr`Huit voitures Corail de Nantes à Saint-Nazaire, sous la pluie de l’Atlantique.`, region: 'nantes', type: 'tercorail', gares: ['Nantes', 'Savenay', 'Saint-Nazaire'], direct: true, h: 11, pas: 30, temps: PLUIE },
    { id: 'loco2', km: 42, min: 24, nom: tr`Brouillard sur la Garonne`, texte: tr`Une vieille BB 67400 au départ de Bordeaux. On ne voit pas à trois cents mètres.`, region: 'bordeaux', type: 'terdiesel', gares: ['Bordeaux-Saint-Jean', 'Langon'], direct: true, h: 7.8, pas: 30, temps: BROUILLARD, prevus: [{ k: 'travaux', km: 12 }] },
    { id: 'loco3', km: 95, min: 57, plein: 0.7, nom: tr`Le train de nuit`, texte: tr`Des voyageurs dorment derrière toi : pas un à-coup entre Limoges et Brive.`, region: 'france', type: 'nuit', gares: ['Limoges', 'Brive'], direct: true, h: 23, pas: 60, temps: CLAIR, prevus: [{ k: 'signal', km: 30 }] },
  ] },
  { id: 'tgv', nom: tr`Conducteur de TGV`, texte: tr`300 km/h. À cette vitesse, un arrêt se prépare huit kilomètres à l’avance.`, pts: 28, services: [
    { id: 'tgv1', km: 87, min: 31, nom: tr`La ligne du soleil`, texte: tr`D’Avignon à Marseille, avec un arrêt à Aix-en-Provence.`, region: 'france', type: 'tgv', gares: ['Avignon TGV', 'Aix-en-Provence TGV', 'Marseille Saint-Charles'], direct: true, h: 15, pas: 60, temps: CLAIR },
    { id: 'tgv2', km: 175, min: 52, plein: 0.6, nom: tr`Plein est`, texte: tr`La ligne la plus rapide de France, de la Champagne à la Lorraine, sous la pluie.`, region: 'france', type: 'tgvm', gares: ['Champagne-Ardenne TGV', 'Meuse TGV', 'Lorraine TGV'], direct: true, h: 18, pas: 60, temps: PLUIE, prevus: [{ k: 'travaux', km: 20 }] },
    { id: 'tgv3', km: 122, min: 44, nom: tr`Le premier TGV`, texte: tr`La rame orange de 1978 sur la ligne Paris-Lyon, du Creusot à la Part-Dieu.`, region: 'france', type: 'tgvse', gares: ['Le Creusot', 'Mâcon Loché TGV', 'Lyon Part Dieu'], direct: true, h: 7, pas: 60, temps: CLAIR, prevus: [{ k: 'animal', km: 25 }] },
  ] },
];
export const SERVICE: Record<string, Service & { grade: Grade }> = Object.fromEntries(GRADES.flatMap((g) => g.services.map((q) => [q.id, { ...q, grade: g }])));

// ───────── Mise en place ─────────
const PAR_DEFAUT = { horaires: false, usure: false, evenements: false, chantiers: false, villes: false, contrats: false };
/** Réseau réel où roule la ligne du parcours, arrêté juste avant le départ du train à conduire. */
export function preparer(r: Region, q: Trajet): { s: Sim; train: number } {
  const s = new Sim(r, 'libre', true, undefined, PAR_DEFAUT), T = TRAIN[q.type], G = [...s.net.stations.values()].filter((g) => !g.depot && g.site === undefined && T.modes.includes(g.mode) && g.len >= T.len - 1);
  const via = q.gares.map((n) => { const g = G.filter((x) => x.name.startsWith(n)).sort((a, b) => a.name.length - b.name.length || b.platforms - a.platforms)[0]; if (!g) throw new Error(tr`Gare introuvable : ${n}`); return g.id; }), p = buildPath(s.net, via, T); if ('why' in p) throw new Error(`${q.gares[0]} : ${p.why}`);
  const stops = q.direct ? via : p.els.filter((e) => e.t === 'p' && G.some((g) => g.id === e.key)).map((e) => e.key), l = s.addLine(stops, q.type, '#1d5fa6'); if (l.error) throw new Error(l.error);
  s.updateLine(l, { peak: q.pas, off: q.pas, eve: q.pas, start: Math.floor(q.h) - 2, end: Math.min(24, Math.floor(q.h) + 4) }); const n = s.needed(l) + (T.modes[0] === 'rail' ? 0 : 1), d = s.suggestDepot(l, Math.max(6, n * 2), 1), D = d && s.buildDepot(d, Math.max(6, n * 2), 1, true); if (!D || typeof D === 'string') throw new Error(typeof D === 'string' ? D : tr`Pas de place pour le premier dépôt`);
  s.updateLine(l, { depot: D.id }); const e = s.setFleet(l, n); if (e) throw new Error(e); s.time = (q.h - 0.55) * 3600; s.temps = null;
  const pret = () => s.trains.find((t) => t.line === l.id && t.st === 'term' && t.dir === 0 && t.t <= l.next[0]); for (let i = 0; i < 7200; i++) { s.step(1); const t = s.time >= q.h * 3600 - 60 && pret(), dans = l.next[0] - s.time; if (t && dans > 20 && dans < 50) { s.temps = q.temps ?? null; s.garnir(l, q.plein ?? 0.4); s.step(0.1); return { s, train: t.id }; } } throw new Error(tr`Aucun train prêt au départ`);
}
/** Donne les commandes, avec les incidents prévus et aucun autre. */
export function commencer(s: Sim, train: number, q: Trajet, niveau: Niveau): string | null { const e = s.conduire(train, niveau); if (e) return e; const C = s.cond!; C.prevus = (q.prevus ?? []).map((x) => ({ ...x })); C.prochain = Infinity; return null; }

// ───────── Leçons ─────────
/** Ce que voit une étape : le train, la conduite, la distance au prochain repère, et une valeur gardée d'un instant à l'autre. */
export interface Vue { s: Sim; t: Train; C: Conduite; d: number; x: number; dt: number }
export interface Etape { t: string; d: string; fait: (q: Vue) => boolean }
export interface Lecon extends Trajet { id: string; nom: string; texte: string; niveau: Niveau; fin: string; etapes: Etape[] }
const kmh = (v: number) => v * 3.6, juste = (C: Conduite, k: number, m: number) => C.arrets.filter((a) => Math.abs(a.ecart) <= m).length >= k;
export const LECONS: Lecon[] = [
  { id: 'depart', nom: tr`Premier départ`, texte: tr`Fermer les portes, partir, rouler, s’arrêter. Tout se fait avec quatre touches.`, niveau: 'facile', region: 'strasbourg', type: 'tram45', gares: ['Rotonde', 'Homme de Fer'], h: 10, pas: 6, temps: CLAIR, fin: tr`Tu sais partir et t’arrêter. Le reste n’est que de la précision.`, etapes: [
    { t: tr`Ferme les portes`, d: tr`À l’heure du départ, le bouton des portes s’allume. Appuie sur [portes], ou clique dessus.`, fait: (q) => q.C.phase === 'route' },
    { t: tr`Monte à 30 km/h`, d: tr`Maintiens [tirer], ou pousse le levier à la souris. Plus tu le pousses, plus le train tire.`, fait: (q) => kmh(q.t.v) >= 29 },
    { t: tr`Laisse rouler`, d: tr`Maintiens [freiner] jusqu’à ce que le levier revienne au milieu. Le train roule sur son élan.`, fait: (q) => (q.x = Math.abs(q.C.cmd) < 0.06 && q.t.v > 2 ? q.x + q.dt : 0) > 2 },
    { t: tr`Arrête-toi au quai`, d: tr`La voie devient orange là où il faut freiner. Maintiens [freiner], et vise le portique vert.`, fait: (q) => q.C.phase === 'quai' || q.C.arrets.length > 0 },
    { t: tr`Ouvre les portes`, d: tr`Encore [portes] : les voyageurs descendent et montent.`, fait: (q) => q.C.arrets.length > 0 },
  ] },
  { id: 'repere', nom: tr`S’arrêter au repère`, texte: tr`Un train met longtemps à s’arrêter. Le secret : freiner tôt, puis relâcher un peu.`, niveau: 'facile', region: 'strasbourg', type: 'regio', gares: ['Sélestat', 'Erstein'], h: 10, pas: 15, temps: CLAIR, fin: tr`À moins de trois mètres : les portes tombent en face des voyageurs.`, etapes: [
    { t: tr`Prends de la vitesse`, d: tr`Ferme les portes à l’heure, puis tire jusqu’à 90 km/h. La zone verte du cadran montre la vitesse conseillée.`, fait: (q) => kmh(q.t.v) >= 88 },
    { t: tr`Freine dès que la voie devient orange`, d: tr`Mets le levier à moitié du freinage et laisse-le. Si l’orange disparaît, tu freines assez.`, fait: (q) => q.C.cmd < -0.2 && q.d < 1500 || q.C.arrets.length > 0 },
    { t: tr`Arrête-toi à moins de 5 m`, d: tr`L’avant du train doit venir sous le portique vert. Dans les derniers mètres, relâche presque tout.`, fait: (q) => juste(q.C, 1, 5) },
    { t: tr`Recommence, à moins de 3 m`, d: tr`À la gare suivante, même méthode. Si tu t’arrêtes trop tôt, avance doucement : rien ne presse.`, fait: (q) => q.C.arrets.length > 1 && Math.abs(q.C.arrets[q.C.arrets.length - 1].ecart) <= 3 },
  ] },
  { id: 'signaux', nom: tr`Lire les signaux`, texte: tr`Vert, la voie est libre. Jaune, le prochain est rouge. Rouge, on s’arrête avant.`, niveau: 'normal', region: 'strasbourg', type: 'regio', gares: ['Sélestat', 'Erstein'], h: 11, pas: 15, temps: CLAIR, prevus: [{ k: 'ferme', km: 1 }, { k: 'signal', km: 7.4 }], fin: tr`Un signal n’est jamais franchi sans autorisation : c’est toute la sécurité du chemin de fer.`, etapes: [
    { t: tr`Pars et prends de la vitesse`, d: tr`Les signaux sont à droite de la voie. L’écran de ligne montre aussi les prochains, avec leur couleur.`, fait: (q) => q.C.ferme !== null && q.C.phase === 'route' },
    { t: tr`Arrête-toi avant le signal rouge`, d: tr`Au jaune, commence à freiner. Ici, le train ne freine plus à ta place : si tu attends trop, c’est l’arrêt d’urgence.`, fait: (q) => q.C.ferme !== null && q.t.v < 0.1 && q.C.ferme - q.t.s < 220 },
    { t: tr`Attends le vert, et repars`, d: tr`Un train passait devant. Dès que le signal s’ouvre, tu peux tirer.`, fait: (q) => q.C.ferme === null && q.t.v > 5 },
    { t: tr`Un signal éteint se respecte comme un rouge`, d: tr`Continue jusqu’au signal en panne, arrête-toi devant, puis appelle le régulateur avec [radio].`, fait: (q) => q.C.inc?.k === 'signal' && q.C.inc.appel > 0 },
    { t: tr`Avance à 30 km/h`, d: tr`Autorisation reçue. Roule doucement jusqu’au signal suivant : la voie n’est pas surveillée.`, fait: (q) => q.C.faits.some((f) => f.k === 'signal') },
  ] },
  { id: 'vitesse', nom: tr`Tenir les limites`, texte: tr`Les panneaux annoncent la vitesse permise. Il faut y être avant le panneau, pas après.`, niveau: 'normal', region: 'strasbourg', type: 'regio', gares: ['Sélestat', 'Erstein'], h: 14, pas: 15, temps: CLAIR, prevus: [{ k: 'travaux', km: 2.2 }], fin: tr`Anticiper, c’est le métier. Les voyageurs n’ont rien senti.`, etapes: [
    { t: tr`Monte à 110 km/h`, d: tr`Le trait rouge du cadran est la vitesse à ne jamais dépasser. Il bouge avec la ligne.`, fait: (q) => kmh(q.t.v) >= 108 },
    { t: tr`Freine avant les travaux`, d: tr`Chantier devant : 40 km/h au panneau. Sur l’écran de ligne, la courbe jaune est ta distance de freinage.`, fait: (q) => q.C.inc?.k === 'travaux' && q.t.s >= q.C.inc.s && kmh(q.t.v) < 44 },
    { t: tr`Tiens 40 jusqu’au bout du chantier`, d: tr`Tout le train doit être sorti de la zone avant de reprendre de la vitesse : pense aux voitures derrière toi.`, fait: (q) => q.C.faits.some((f) => f.k === 'travaux') },
    { t: tr`Arrête-toi en gare`, d: tr`Reprends de la vitesse, puis arrête-toi au repère et ouvre les portes.`, fait: (q) => q.C.arrets.length > 0 },
  ] },
  { id: 'pluie', nom: tr`Conduire sous la pluie`, texte: tr`Rails mouillés : les roues patinent au départ et glissent au freinage.`, niveau: 'normal', region: 'strasbourg', type: 'tram45', gares: ['Rotonde', 'Homme de Fer'], h: 17.8, pas: 7, temps: { grip: 0.62, v: 1, k: 'pluie' }, fin: tr`Doucement au départ, tôt au freinage : tu peux conduire par tous les temps.`, etapes: [
    { t: tr`Pars sans patiner`, d: tr`Ne pousse le levier qu’à la moitié. Si les roues patinent, relâche un peu : elles raccrochent aussitôt.`, fait: (q) => (q.x = q.C.patine ? 0 : q.x + q.dt) > 1 && kmh(q.t.v) >= 25 },
    { t: tr`Arrête-toi à moins de 8 m`, d: tr`Il faut presque deux fois plus de distance pour s’arrêter. Freine plus tôt, et jamais à fond.`, fait: (q) => juste(q.C, 1, 8) },
    { t: tr`Encore une fois`, d: tr`Les essuie-glaces sont sur [essuie]. Recommence à l’arrêt suivant.`, fait: (q) => juste(q.C, 2, 8) },
  ] },
];
export const LECON = Object.fromEntries(LECONS.map((l) => [l.id, l])) as Record<string, Lecon>;

/** Une leçon ou un service en cours. */
export class Cours {
  i = 0; private x = 0; constructor(readonly k: 'lecon' | 'service', readonly id: string, readonly niveau: Niveau) {}
  get lecon(): Lecon | null { return this.k === 'lecon' ? LECON[this.id] : null; }
  get trajet(): Lecon | (Service & { grade: Grade }) { return this.k === 'lecon' ? LECON[this.id] : SERVICE[this.id]; }
  get nom() { return this.trajet.nom; }
  /** Leçon réussie : toutes les étapes sont franchies. */
  get reussie() { const L = this.lecon; return !!L && this.i >= L.etapes.length; }
  /** Fait avancer la leçon ; vrai quand une étape vient d'être franchie. */
  suivre(s: Sim, dt: number): boolean {
    const L = this.lecon, C = s.cond, t = C && s.trains.find((q) => q.id === C.id), p = t && s.path(t); if (!L || !C || !t || !p || this.reussie) return false;
    const q: Vue = { s, t, C, d: stopFront(p, t.stop, s.typeOf(t).len) - t.s, x: this.x, dt }, oui = L.etapes[this.i].fait(q); this.x = q.x; if (oui) { this.i++; this.x = 0; } return oui;
  }
}

// ───────── Carrière ─────────
/** Leçons réussies, et meilleur résultat de chaque service : note sur 100, étoiles et niveau. */
export interface Permis { lecons: string[]; notes: Record<string, { total: number; etoiles: number; niveau: Niveau }>; km: number }
export const PERMIS = (): Permis => ({ lecons: [], notes: {}, km: 0 });
/** Points d'un service : ses étoiles, avec un supplément aux niveaux difficiles. L'école complète en vaut trois. */
export const VALEUR: Record<Niveau, number> = { facile: 0, normal: 1, expert: 2 };
export const pointsDe = (n: Permis['notes'][string] | undefined) => (n && n.etoiles ? n.etoiles + VALEUR[n.niveau] : 0);
export const points = (p: Permis) => Object.values(p.notes).reduce((a, n) => a + pointsDe(n), 0) + (LECONS.every((l) => p.lecons.includes(l.id)) ? 3 : 0);
type Resultat = Permis['notes'][string];
const depasse = (n: Resultat, a: Resultat | undefined) => !a || pointsDe(n) > pointsDe(a) || (pointsDe(n) === pointsDe(a) && n.total > a.total);
/** Deux carnets en un : toutes les leçons, et le meilleur résultat de chaque service. */
export const reunirPermis = (a: Permis, b: Permis): Permis => { const notes = { ...a.notes }; for (const [k, n] of Object.entries(b.notes)) if (depasse(n, notes[k])) notes[k] = n; return { lecons: [...new Set([...a.lecons, ...b.lecons])], notes, km: Math.max(a.km, b.km) }; };
export const ouvert = (p: Permis, g: Grade) => points(p) >= g.pts;
/** Grade atteint, et le suivant. */
export const gradeDe = (p: Permis) => { const i = GRADES.reduce((a, g, k) => (ouvert(p, g) ? k : a), 0); return { g: GRADES[i], suite: GRADES[i + 1] ?? null }; };
/** Inscrit un résultat ; renvoie le grade qui vient de s'ouvrir, s'il y en a un. */
export function inscrireService(p: Permis, id: string, C: Conduite): { mieux: boolean; grade: Grade | null } {
  const B = bilan(C), n = { total: B.total, etoiles: B.etoiles, niveau: C.niveau }, a = p.notes[id], avant = gradeDe(p).g, mieux = depasse(n, a); p.km += C.km; if (mieux) p.notes[id] = n; const g = gradeDe(p).g; return { mieux, grade: g !== avant ? g : null };
}
