// Langue du jeu. Les textes sont écrits en français, à leur place dans le code : tr`Ligne ${n}`.
// La phrase française sert de clé (« Ligne {0} ») dans les dictionnaires de src/langues.
//   {0}, {1}…          valeurs, dans l'ordre que la langue préfère
//   {0?train|trains}   singulier ou pluriel selon la valeur 0
//   ##mot              à la fin d'un texte : précise le sens quand le même mot se traduit de deux façons ; jamais affiché
// La langue est fixée avant le chargement du reste du jeu, qui peut donc traduire ses constantes ; en changer relance la page.
export type Code = 'fr' | 'en' | 'de' | 'es' | 'it' | 'pt';
export const LANGUES: [Code, string][] = [['fr', 'Français'], ['en', 'English'], ['de', 'Deutsch'], ['es', 'Español'], ['it', 'Italiano'], ['pt', 'Português (Brasil)']];
const REGIONS: Record<Code, string> = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE', es: 'es-ES', it: 'it-IT', pt: 'pt-BR' };
export type Dico = Record<string, string>;
type Valeur = string | number;
type Part = string | number | { i: number; un: string; plus: string };

/** Langue en cours, et son code complet pour les nombres et les dates. */
export let langue: Code = 'fr', region = REGIONS.fr;
/** Ce qui suit un nombre pour en faire un pourcentage : « 15 % », mais « 15% » en anglais. */
export let PC = '\u00a0%';
let dico: Dico | null = null, vus = new WeakMap<TemplateStringsArray, Part[]>();

/** Première langue de l'ordinateur que le jeu connaît ; l'anglais si aucune. */
export function choisir(voulues: readonly string[]): Code {
  for (const v of voulues) { const c = v.toLowerCase().split(/[-_]/)[0]; const L = LANGUES.find(([k]) => k === c); if (L) return L[0]; }
  return 'en';
}
/** À appeler avant de charger le reste du jeu. Sans dictionnaire, les textes restent en français. */
export function parler(c: Code, d: Dico | null) { langue = c; region = REGIONS[c]; PC = c === 'en' || c === 'it' || c === 'pt' ? '%' : '\u00a0%'; dico = d; vus = new WeakMap(); }

/** Clé d'un texte : la phrase française, ses valeurs remplacées par {0}, {1}… */
export const clef = (q: readonly string[]) => q.reduce((a, s, i) => (i ? `${a}{${i - 1}}${s}` : s), '');
/** Découpe une traduction en morceaux prêts à assembler. */
export function decoupe(s: string): Part[] {
  const o: Part[] = []; let fin = 0;
  for (const m of s.matchAll(/\{(\d)(?:\?([^|{}]*)\|([^|{}]*))?\}/g)) { if (m.index > fin) o.push(s.slice(fin, m.index)); o.push(m[2] === undefined ? +m[1] : { i: +m[1], un: m[2], plus: m[3] }); fin = m.index + m[0].length; }
  if (fin < s.length) o.push(s.slice(fin)); return o;
}
const un = (v: unknown) => { const s = String(v).trim(); return langue === 'pt' ? /^[01](,\d+)?$/.test(s) : s === '1'; };
/** L'espace qui précède « : ; ! ? % » ne se coupe pas en fin de ligne. */
const insecable = (s: string) => s.replace(/ (?=[:;!?%»])|(?<=«) /g, '\u00a0');
function parts(q: TemplateStringsArray): Part[] {
  let p = vus.get(q); if (p) return p; const k = clef(q), t = dico?.[k];
  p = t !== undefined ? decoupe(t) : q.flatMap((s, i) => { const b = i === q.length - 1 ? s.replace(/##.*$/, '') : s; return [...(i ? [i - 1] : []), ...(b ? [b] : [])]; }); p = p.map((x) => (typeof x === 'string' ? insecable(x) : x)); vus.set(q, p); return p;
}
/** Texte dans la langue du joueur : tr`Il manque ${n} places`. */
export function tr(q: TemplateStringsArray, ...v: Valeur[]): string { let s = ''; for (const p of parts(q)) s += typeof p === 'string' ? p : typeof p === 'number' ? v[p] : un(v[p.i]) ? p.un : p.plus; return s; }
/** Comme tr, quand des éléments d'interface sont pris dans la phrase : trx`Il manque ${<b>{n}</b>} places`. */
export function trx(q: TemplateStringsArray, ...v: any[]): any[] { return parts(q).map((p) => (typeof p === 'string' ? p : typeof p === 'number' ? v[p] : un(v[p.i]) ? p.un : p.plus)); }
/** Traduit un texte venu des données ; tel quel s'il n'est pas au dictionnaire. */
export const mot = (s: string) => dico?.[s] ?? s;

/** Nombre écrit à la façon du pays. */
export const nombre = (n: number, max = 0, min = 0) => n.toLocaleString(region, { maximumFractionDigits: max, minimumFractionDigits: min });
/** « de Lyon », « d’Annecy », « du Mans » ; les autres langues n'ont besoin que du nom. */
export const de = (n: string) => (langue !== 'fr' ? n : /^[AEIOUYÉÈÊÀÂÎÔH]/i.test(n) ? `d’${n}` : n.startsWith('Le ') ? `du ${n.slice(3)}` : n.startsWith('Les ') ? `des ${n.slice(4)}` : `de ${n}`);
/** Mot pris au milieu d'une phrase ; l'allemand garde la majuscule de ses noms. */
export const minuscule = (s: string) => (langue === 'de' ? s : s.toLowerCase());
