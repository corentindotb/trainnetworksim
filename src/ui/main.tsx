// Départ du jeu : la langue d'abord, tout le reste ensuite. Les modules traduisent leurs textes en se chargeant.
import '@fontsource-variable/overpass'; import '@fontsource/overpass-mono/600.css'; import './style.css'; import './menu.css';
import { choisir, LANGUES, parler, type Code, type Dico } from '../core/langue';

const DICOS: Record<Exclude<Code, 'fr'>, () => Promise<{ default: Dico }>> = { en: () => import('../langues/en'), de: () => import('../langues/de'), es: () => import('../langues/es'), it: () => import('../langues/it'), pt: () => import('../langues/pt') };
/** Langue choisie dans les réglages, sinon celle de l'ordinateur. */
function voulue(): Code {
  let v = ''; try { v = JSON.parse(localStorage.getItem('grand-reseau.reglages') ?? '{}').langue; } catch { /* réglages illisibles */ }
  return LANGUES.find(([k]) => k === v)?.[0] ?? choisir(window.bureau?.langues ?? navigator.languages);
}
async function partir() {
  const c = voulue(); document.documentElement.lang = c === 'pt' ? 'pt-BR' : c; if (c !== 'fr') parler(c, (await DICOS[c]()).default);
  (await import('./app')).demarrer();
}
void partir();
