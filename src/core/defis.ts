// Défis : un lieu, un budget, une échéance et trois objectifs, chacun valant une étoile.
import { PC, nombre, tr } from './langue';
import type { Region } from './region';
import type { Sim } from './sim';

export type But = { k: 'voyageurs'; n: number } | { k: 'part'; n: number } | { k: 'resultat'; n: number } | { k: 'fret'; n: number } | { k: 'ponctualite'; n: number; min: number } | { k: 'liaison'; a: string; b: string; n: number };
/** Un mois de comptes dure un jour simulé : `mois` se compte donc en jours. */
export interface Defi { id: string; region: string; name: string; text: string; tip: string; mois: number; money: number; real: boolean; buts: [But, But, But] }
/** Avancement : jour où chaque étoile a été gagnée, jour de fin, et si le bilan a été montré. */
export interface Partie { id: string; got: (number | null)[]; fin: number | null; vu: boolean }

const d = (region: string, id: string, name: string, text: string, tip: string, ans: number, M: number, buts: Defi['buts'], real = true): Defi => ({ id: `${region}-${id}`, region, name, text, tip, mois: ans * 12, money: M * 1e6, real, buts });
const voy = (n: number): But => ({ k: 'voyageurs', n }), li = (a: string, b: string, n: number): But => ({ k: 'liaison', a, b, n }), po = (n: number, min: number): But => ({ k: 'ponctualite', n, min }), part = (n: number): But => ({ k: 'part', n }), fr = (n: number): But => ({ k: 'fret', n }), re = (n: number): But => ({ k: 'resultat', n: n * 1e6 });
export const DEFIS: Defi[] = [
  d('strasbourg', 'rer', tr`Le RER de Strasbourg`, tr`La ville veut un vrai réseau express autour de sa gare : des trains souvent, partout, à l’heure.`, tr`Des lignes qui traversent Strasbourg libèrent les quais, et un express vers le nord gagne de précieuses minutes.`, 10, 250, [voy(200000), li('Strasbourg', 'Haguenau', 30), po(90, 200000)]),
  d('strasbourg', 'port', tr`Le port du Rhin`, tr`Conteneurs, céréales, hydrocarbures : trop de marchandises du port partent encore par la route. Mets-les sur le rail.`, tr`Un seul terminal au port, puis un chez chaque client. Les longs trains électriques coûtent bien moins cher à la tonne.`, 4, 150, [fr(5000), fr(10000), re(0.5)]),
  d('mulhouse', 'trois-pays', tr`Trois pays, un réseau`, tr`France, Suisse, Allemagne : trois réseaux qui se tournent le dos autour de Bâle. À toi de les faire travailler ensemble.`, tr`Les frontaliers vont à Bâle : fais-y converger les lignes, puis ajoute des express.`, 5, 250, [voy(140000), li('Basel', 'Mulhouse', 30), li('Basel', 'Freiburg im Breisgau', 44)]),
  d('geneve', 'leman', tr`Autour du Léman`, tr`L’arc lémanique étouffe sous les voitures. Relie les deux rives et la Haute-Savoie à Genève.`, tr`Omnibus et express se partagent la rive nord : sépare-les avec des gares où l’on double. Pour Annecy, le train rebrousse à La Roche-sur-Foron.`, 5, 250, [voy(100000), li('Genève', 'Lausanne', 45), li('Genève', 'Annecy', 80)]),
  d('lyon', 'etoile', tr`L’étoile lyonnaise`, tr`Des voies ferrées partent de Lyon dans toutes les directions : il ne manque que les trains.`, tr`Commence par les branches les plus peuplées, l’argent des billets paiera les suivantes.`, 4, 200, [voy(280000), li('Lyon', 'Saint-Étienne', 45), po(92, 280000)]),
  d('lyon', 'page-blanche', tr`Page blanche`, tr`Et si Lyon n’avait jamais eu ni train ni métro ? Tu as sept cents millions, une carte vide et cinq ans.`, tr`Un tramway coûte cinq fois moins cher au kilomètre qu’un métro. Garde le métro pour quand les rames débordent.`, 5, 700, [voy(100000), voy(250000), re(5)], false),
  d('marseille', 'littoral', tr`Marseille à toute vapeur`, tr`Entre mer et collines, l’autoroute sature. Le train doit devenir le plus rapide vers Aix et Toulon.`, tr`La ligne d’Aix est en partie à voie unique : regarde où les trains se croisent dans le graphique de circulation.`, 4, 200, [voy(190000), li('Marseille', 'Aix-en-Provence', 32), li('Marseille', 'Toulon', 48)]),
  d('toulouse', 'desserrer', tr`Desserrer Toulouse`, tr`La Ville rose grandit plus vite que ses routes. Offre-lui une étoile ferroviaire digne de ce nom.`, tr`La banlieue ouest est dense : une fréquence élevée y rapporte plus qu’une ligne lointaine.`, 4, 180, [voy(110000), li('Toulouse', 'Montauban', 36), part(12)]),
  d('lille', 'frontiere', tr`Sans frontière`, tr`Lille, Tournai et Courtrai forment une seule métropole, coupée par une frontière que les trains passent rarement.`, tr`Une ligne qui traverse Lille de bout en bout remplit ses trains dans les deux sens.`, 4, 250, [voy(180000), li('Lille', 'Tournai', 25), li('Lille', 'Kortrijk', 27)]),
  d('bordeaux', 'gironde', tr`Le RER girondin`, tr`Libourne, Arcachon, Langon : la Gironde attend ses trains du quotidien depuis des années.`, tr`Fais passer les lignes de part et d’autre de Bordeaux sans terminus en gare Saint-Jean.`, 4, 180, [voy(95000), li('Bordeaux', 'Libourne', 28), po(90, 95000)]),
  d('nantes', 'estuaire', tr`L’estuaire`, tr`Entre Nantes et Saint-Nazaire, voyageurs et marchandises se disputent la même ligne.`, tr`Une troisième voie ou des gares de garage évitent que le fret ne retarde les autres.`, 5, 200, [li('Nantes', 'Saint-Nazaire', 45), voy(80000), fr(4000)]),
  d('rennes', 'cote', tr`Cap sur la côte`, tr`Les Rennais filent à la plage en voiture. Donne-leur un train plus rapide que la quatre-voies.`, tr`Peu d’arrêts pour Saint-Malo, beaucoup de trains pour la banlieue.`, 4, 180, [li('Rennes', 'Saint-Malo', 52), voy(50000), part(10)]),
  d('brest', 'finistere', tr`Au bout des rails`, tr`Brest et Quimper se tournent le dos : la ligne qui les relie est lente et tortueuse. Fais-la revivre sans te ruiner.`, tr`Ici, chaque train compte : des rames légères, une fréquence raisonnable, puis du fret pour équilibrer les comptes.`, 5, 120, [voy(15000), li('Brest', 'Quimper', 72), re(0.5)]),
  d('grenoble', 'vallees', tr`Le Y grenoblois`, tr`Trois vallées, une ville au fond : ici la géographie a déjà tracé les lignes, il reste à y faire rouler les trains.`, tr`Double la voie là où les trains s’attendent, avant d’acheter de nouvelles rames.`, 5, 200, [voy(90000), li('Grenoble', 'Chambéry', 46), po(85, 90000)]),
  d('annecy', 'lacs', tr`Entre deux lacs`, tr`Annecy, Aix-les-Bains, Chambéry : des villes voisines que la voie unique éloigne.`, tr`Vers Cluses, le train change de sens à La Roche-sur-Foron. Sur voie unique, deux gares de croisement bien placées valent mieux qu’une voie double partout.`, 5, 250, [li('Annecy', 'Chambéry', 45), voy(55000), li('Annecy', 'Cluses', 58)]),
  d('france', 'paris', tr`Sans passer par Paris`, tr`Pour aller de Lyon à Nantes ou de Bordeaux à Marseille, on passe encore trop souvent par la capitale. Relie les régions entre elles.`, tr`Les lignes qui partent de Paris remplissent la caisse : ouvre-les d’abord, puis les transversales. Les TGV roulent aussi sur les lignes classiques, sans y gagner de temps.`, 5, 2000, [voy(100000), li('Lyon', 'Nantes', 265), li('Bordeaux', 'Marseille', 305)]),
];
export const DEFI: Record<string, Defi> = Object.fromEntries(DEFIS.map((q) => [q.id, q]));

const nf = (n: number) => nombre(n, 1);
export const intitule = (b: But) => b.k === 'voyageurs' ? tr`${nf(b.n)} voyageurs par jour` : b.k === 'part' ? tr`${b.n} % des trajets en train` : b.k === 'resultat' ? tr`${nf(b.n / 1e6)} M€ de bénéfice par mois` : b.k === 'fret' ? tr`${nf(b.n)} tonnes de fret par jour` : b.k === 'ponctualite' ? tr`${b.n} % de trains à l’heure, avec ${nf(b.min)} voyageurs` : tr`${b.a} – ${b.b} en ${b.n} min, attente comprise`;
export const valeur = (b: But, v: number | null) => v === null ? tr`pas encore` : b.k === 'part' || b.k === 'ponctualite' ? `${nf(v)}${PC}` : b.k === 'resultat' ? (v < 0 ? '-' : '') + tr`${nf(Math.abs(v) / 1e6)} M€` : b.k === 'liaison' ? tr`${Math.round(v)} min` : b.k === 'fret' ? `${nf(Math.round(v))} t` : nf(Math.round(v));

type Lieu = Region['places'][number];
export const lieu = (r: Region, name: string): Lieu | undefined => r.places.filter((p) => p[0] === name).sort((a, b) => a[3] - b[3])[0];
/** Gares en service autour d'un lieu : on va plus loin pour rejoindre celle d'une grande ville. */
export const garesDe = (s: Sim, p: Lieu | [string, number, number, number, number]) => { const A = s.asg, R = (p[3] === 0 ? 3300 : 2000) * (s.region.grand ? 3.6 : 1); return A ? A.ids.map((id, i) => [i, s.net.stations.get(id)] as const).filter(([, q]) => q && Math.hypot(q.x - p[1], q.y - p[2]) < R).map(([i]) => i) : []; };
/** Temps de gare à gare entre deux lieux, attente et correspondances comprises (min). */
export function trajet(s: Sim, a: string, b: string): number | null {
  const A = lieu(s.region, a), B = lieu(s.region, b), M = s.asg; if (!A || !B || !M) return null; let t = Infinity; const E = garesDe(s, B); for (const i of garesDe(s, A)) for (const j of E) t = Math.min(t, M.cost[i * M.n + j]); return t < 1800 ? t : null;
}
const hier = (s: Sim) => s.hist[s.hist.length - 1];
/** Résultat d'exploitation d'un mois, sans travaux ni achats de rames. */
export const benefice = (s: Sim) => { const h = hier(s); return h ? Object.entries(h.led).reduce((a, [k, v]) => (k === 'travaux' || k === 'materiel' || k === 'contrats' ? a : a + v), 0) : null; };
export function mesure(s: Sim, b: But): number | null {
  const h = hier(s); if (b.k === 'liaison') return trajet(s, b.a, b.b); if (!h) return null;
  if (b.k === 'voyageurs') return h.pax; if (b.k === 'fret') return s.fretPrev; if (b.k === 'resultat') return s.lines.size ? benefice(s) : null; if (b.k === 'ponctualite') return h.pax ? h.punct * 100 : null; const A = s.asg; return A && A.total ? (100 * A.total) / (A.total + A.car) : null;
}
export const atteint = (s: Sim, b: But) => { const v = mesure(s, b); return v !== null && (b.k === 'liaison' ? v <= b.n + 0.5 : b.k === 'ponctualite' ? v >= b.n && (hier(s)?.pax ?? 0) >= b.min : v >= b.n); };
/** Part du chemin parcourue vers un objectif, de 0 à 1. */
export const avance = (s: Sim, b: But) => { const v = mesure(s, b); if (v === null) return 0; if (b.k === 'liaison') return Math.min(1, Math.max(0.05, 1 - (v - b.n) / b.n)); const f = Math.max(0, v / b.n); return Math.min(1, b.k === 'ponctualite' ? Math.min(f, (hier(s)?.pax ?? 0) / b.min) : f); };
/** Chaque nuit : étoiles gagnées, puis fin du défi si tout est fait ou si le temps est écoulé. */
export function juger(s: Sim, p: Partie): string[] {
  const q = DEFI[p.id], o: string[] = []; if (!q || p.fin !== null) return o;
  q.buts.forEach((b, i) => { if (p.got[i] === null && atteint(s, b)) { p.got[i] = s.day; o.push(tr`Étoile gagnée : ${intitule(b)}`); } });
  if (p.got.every((g) => g !== null) || s.day >= q.mois || s.over) p.fin = s.day; return o;
}
export const etoiles = (p: Partie) => p.got.filter((g) => g !== null).length;
