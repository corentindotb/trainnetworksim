// Raccourcis clavier : une action, une touche, que le joueur change dans les réglages.
import { tr } from '../core/langue';
import { setSetting, settings } from './settings';

export type Lieu = 'jeu' | 'bord' | 'conduite';
export type Acte = 'pause' | 'v1' | 'v2' | 'v3' | 'v4' | 'v5' | 'select' | 'track' | 'station' | 'depot' | 'line' | 'demolish' | 'annuler' | 'enregistrer' | 'plus' | 'moins' | 'haut' | 'bas' | 'gauche' | 'droite' | 'photo' | 'muet' | 'morceau' | 'avant' | 'apres' | 'tirer' | 'freiner' | 'neutre' | 'urgence' | 'portes' | 'klaxon' | 'halte' | 'radio' | 'veille' | 'essuie' | 'camera' | 'centrer';
export interface Action { id: Acte; nom: string; groupe: string; ou: Lieu[]; base: string }
const T: Lieu[] = ['jeu', 'bord', 'conduite'], J: Lieu[] = ['jeu'], C: Lieu[] = ['conduite'], B: Lieu[] = ['bord'];
const A = (groupe: string, ou: Lieu[], L: [Acte, string, string][]): Action[] => L.map(([id, nom, base]) => ({ id, nom, groupe, ou, base }));
export const ACTIONS: Action[] = [
  ...A(tr`Temps`, ['jeu', 'bord'], [['pause', tr`Pause ou reprise`, ' ']]), ...A(tr`Temps`, T, [['v1', tr`Vitesse ×1`, '1'], ['v2', tr`Vitesse ×10 (×2 aux commandes)`, '2'], ['v3', tr`Vitesse ×60 (×4 aux commandes)`, '3'], ['v4', tr`Vitesse ×400 (×8 aux commandes)`, '4']]), ...A(tr`Temps`, J, [['v5', tr`Vitesse ×2000`, '5']]),
  ...A(tr`Outils`, J, [['select', tr`Choisir`, 's'], ['track', tr`Voie`, 'v'], ['station', tr`Gare`, 'g'], ['depot', tr`Dépôt`, 'd'], ['line', tr`Ligne`, 'l'], ['demolish', tr`Démolir`, 'x'], ['annuler', tr`Annuler##défaire`, 'ctrl+z']]),
  ...A(tr`Carte`, J, [['haut', tr`Aller vers le haut`, 'ArrowUp'], ['bas', tr`Aller vers le bas`, 'ArrowDown'], ['gauche', tr`Aller à gauche`, 'ArrowLeft'], ['droite', tr`Aller à droite`, 'ArrowRight'], ['plus', tr`Zoomer`, '+'], ['moins', tr`Dézoomer`, '-']]),
  ...A(tr`À bord`, B, [['avant', tr`Train précédent`, 'ArrowLeft'], ['apres', tr`Train suivant`, 'ArrowRight']]), ...A(tr`À bord`, ['bord', 'conduite'], [['camera', tr`Changer de point de vue`, 'c'], ['centrer', tr`Regarder droit devant`, 'x']]),
  ...A(tr`Conduite`, C, [['tirer', tr`Accélérer (maintenir)`, 'ArrowUp'], ['freiner', tr`Freiner (maintenir)`, 'ArrowDown'], ['neutre', tr`Neutre`, 'n'], ['urgence', tr`Freinage d’urgence`, 'Backspace'], ['portes', tr`Ouvrir ou fermer les portes`, ' '], ['klaxon', tr`Avertisseur`, 'k'], ['radio', tr`Appeler le régulateur`, 'r'], ['veille', tr`Confirmer la veille`, 'v'], ['essuie', tr`Essuie-glaces`, 'e'], ['halte', tr`Pause aux commandes`, 'p']]),
  ...A(tr`Partie`, J, [['enregistrer', tr`Enregistrer`, 'ctrl+s']]), ...A(tr`Partie`, ['jeu', 'bord'], [['photo', tr`Mode photo`, 'f8']]), ...A(tr`Partie`, T, [['muet', tr`Couper ou remettre le son`, 'm'], ['morceau', tr`Morceau suivant`, 'j']]),
];
const PAR = new Map(ACTIONS.map((a) => [a.id, a]));
/** Secondes touches, valables tant que le joueur ne les a pas données à autre chose. */
const AUSSI: [string, Acte, Lieu][] = [['=', 'plus', 'jeu'], ['z', 'tirer', 'conduite'], ['w', 'tirer', 'conduite'], ['s', 'freiner', 'conduite'], ['0', 'neutre', 'conduite'], ['p', 'pause', 'bord']];
/** Touches gardées par le jeu : Échap ferme, Entrée valide, Tab change de bouton. */
const GARDE = ['escape', 'enter', 'tab', 'shift', 'control', 'alt', 'meta', 'altgraph', 'dead', 'capslock', 'f5', 'f11', 'f12', 'process', 'unidentified'];

/** Nom d'une touche frappée. La rangée des chiffres compte comme des chiffres, même sur un clavier français sans Maj. */
export function clef(e: KeyboardEvent): string {
  const c = e.ctrlKey || e.metaKey, d = /^(?:Digit|Numpad)([0-9])$/.exec(e.code), k = d && (!c || d) && !(e.code.startsWith('Digit') && /^[-_]$/.test(e.key)) ? d[1] : e.key.length === 1 ? e.key.toLowerCase() : e.key.startsWith('Arrow') || e.key === 'Backspace' ? e.key : e.key.toLowerCase(); return (c ? 'ctrl+' : '') + k;
}
export const touche = (id: Acte) => settings.touches[id] ?? PAR.get(id)!.base;
/** Action demandée par une touche, là où se trouve le joueur. */
export function acte(k: string, ou: Lieu): Acte | null { for (const a of ACTIONS) if (a.ou.includes(ou) && touche(a.id) === k) return a.id; return AUSSI.find(([q, , o]) => q === k && o === ou)?.[1] ?? null; }
const NOMS: Record<string, string> = { ' ': tr`Espace`, ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: tr`Retour arr.`, delete: tr`Suppr`, insert: tr`Inser`, home: tr`Début`, end: tr`Fin`, pageup: tr`Page ↑`, pagedown: tr`Page ↓`, '': tr`aucune`, enter: tr`Entrée`, escape: tr`Échap`, tab: tr`Tab`, shift: tr`Maj` };
export const ecrit = (k: string): string => (k.startsWith('ctrl+') ? tr`Ctrl ${ecrit(k.slice(5))}` : NOMS[k] ?? (k.length === 1 || /^f\d+$/.test(k) ? k.toUpperCase() : k));
export const permise = (k: string) => !GARDE.includes(k.replace('ctrl+', ''));
/** Donne une touche à une action ; l'action qui la portait au même endroit la perd. Renvoie cette action. */
export function donner(id: Acte, k: string): Action | null {
  const a = PAR.get(id)!, T1 = { ...settings.touches }, b = ACTIONS.find((q) => q.id !== id && touche(q.id) === k && q.ou.some((o) => a.ou.includes(o))) ?? null; if (b) T1[b.id] = ''; if (k === a.base) delete T1[id]; else T1[id] = k; setSetting('touches', T1); return b;
}
/** Touche d'une action, telle qu'on l'affiche dans un bouton. */
export const K = ({ a }: { a: Acte }) => (touche(a) ? <kbd>{ecrit(touche(a))}</kbd> : null);
