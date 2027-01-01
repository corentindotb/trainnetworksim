// Raccourcis clavier : une action, une touche, que le joueur change dans les réglages.
import { setSetting, settings } from './settings';

export type Lieu = 'jeu' | 'bord' | 'conduite';
export type Acte = 'pause' | 'v1' | 'v2' | 'v3' | 'v4' | 'v5' | 'select' | 'track' | 'station' | 'depot' | 'line' | 'demolish' | 'annuler' | 'enregistrer' | 'plus' | 'moins' | 'haut' | 'bas' | 'gauche' | 'droite' | 'photo' | 'muet' | 'morceau' | 'avant' | 'apres' | 'tirer' | 'freiner' | 'neutre' | 'urgence' | 'portes' | 'klaxon' | 'halte';
export interface Action { id: Acte; nom: string; groupe: string; ou: Lieu[]; base: string }
const T: Lieu[] = ['jeu', 'bord', 'conduite'], J: Lieu[] = ['jeu'], C: Lieu[] = ['conduite'], B: Lieu[] = ['bord'];
const A = (groupe: string, ou: Lieu[], L: [Acte, string, string][]): Action[] => L.map(([id, nom, base]) => ({ id, nom, groupe, ou, base }));
export const ACTIONS: Action[] = [
  ...A('Temps', ['jeu', 'bord'], [['pause', 'Pause ou reprise', ' ']]), ...A('Temps', T, [['v1', 'Vitesse ×1', '1'], ['v2', 'Vitesse ×10 (×2 aux commandes)', '2'], ['v3', 'Vitesse ×60 (×4 aux commandes)', '3'], ['v4', 'Vitesse ×400 (×8 aux commandes)', '4']]), ...A('Temps', J, [['v5', 'Vitesse ×2000', '5']]),
  ...A('Outils', J, [['select', 'Choisir', 's'], ['track', 'Voie', 'v'], ['station', 'Gare', 'g'], ['depot', 'Dépôt', 'd'], ['line', 'Ligne', 'l'], ['demolish', 'Démolir', 'x'], ['annuler', 'Annuler', 'ctrl+z']]),
  ...A('Carte', J, [['haut', 'Aller vers le haut', 'ArrowUp'], ['bas', 'Aller vers le bas', 'ArrowDown'], ['gauche', 'Aller à gauche', 'ArrowLeft'], ['droite', 'Aller à droite', 'ArrowRight'], ['plus', 'Zoomer', '+'], ['moins', 'Dézoomer', '-']]),
  ...A('À bord', B, [['avant', 'Train précédent', 'ArrowLeft'], ['apres', 'Train suivant', 'ArrowRight']]),
  ...A('Conduite', C, [['tirer', 'Manipulateur vers la traction', 'ArrowUp'], ['freiner', 'Manipulateur vers le frein', 'ArrowDown'], ['neutre', 'Neutre', 'n'], ['urgence', 'Freinage d’urgence', 'Backspace'], ['portes', 'Ouvrir ou fermer les portes', ' '], ['klaxon', 'Avertisseur', 'k'], ['halte', 'Pause aux commandes', 'p']]),
  ...A('Partie', J, [['enregistrer', 'Enregistrer', 'ctrl+s']]), ...A('Partie', ['jeu', 'bord'], [['photo', 'Mode photo', 'f8']]), ...A('Partie', T, [['muet', 'Couper ou remettre le son', 'm'], ['morceau', 'Morceau suivant', 'j']]),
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
const NOMS: Record<string, string> = { ' ': 'Espace', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: '⌫', delete: 'Suppr', insert: 'Inser', home: 'Début', end: 'Fin', pageup: 'Page ↑', pagedown: 'Page ↓', '': 'aucune', enter: 'Entrée', escape: 'Échap', tab: 'Tab', shift: 'Maj' };
export const ecrit = (k: string): string => (k.startsWith('ctrl+') ? `Ctrl ${ecrit(k.slice(5))}` : NOMS[k] ?? (k.length === 1 || /^f\d+$/.test(k) ? k.toUpperCase() : k));
export const permise = (k: string) => !GARDE.includes(k.replace('ctrl+', ''));
/** Donne une touche à une action ; l'action qui la portait au même endroit la perd. Renvoie cette action. */
export function donner(id: Acte, k: string): Action | null {
  const a = PAR.get(id)!, T1 = { ...settings.touches }, b = ACTIONS.find((q) => q.id !== id && touche(q.id) === k && q.ou.some((o) => a.ou.includes(o))) ?? null; if (b) T1[b.id] = ''; if (k === a.base) delete T1[id]; else T1[id] = k; setSetting('touches', T1); return b;
}
/** Touche d'une action, telle qu'on l'affiche dans un bouton. */
export const K = ({ a }: { a: Acte }) => (touche(a) ? <kbd>{ecrit(touche(a))}</kbd> : null);
