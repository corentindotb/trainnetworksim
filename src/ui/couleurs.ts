// Couleurs qui portent un sens (bon, moyen, mauvais ; signaux). Le joueur choisit le jeu de couleurs qu'il distingue le mieux.
import { onSettings, settings, type Couleurs } from './settings';

interface Jeu { bon: string; moyen: string; mal: string; feux: [string, string, string]; nuit: [string, string, string] } // feux : voie libre, avertissement, arrêt ; nuit : les trois états sur fond sombre
export const JEUX: Record<Couleurs, Jeu> = {
  normal: { bon: '#2f8f5b', moyen: '#d99a1c', mal: '#b93226', feux: ['#36c46a', '#ffc233', '#e5382b'], nuit: ['#58c48c', '#ffc233', '#ff9d8f'] },
  rougevert: { bon: '#1667b7', moyen: '#e0a800', mal: '#b5460b', feux: ['#4aa3ff', '#ffd84a', '#ff6a1f'], nuit: ['#62aef7', '#ffd84a', '#ff8a4c'] },
  bleujaune: { bon: '#00806a', moyen: '#e07a9c', mal: '#a11420', feux: ['#19c6a4', '#ffb3cb', '#ff3b46'], nuit: ['#35cfb0', '#ffb3cb', '#ff6b73'] },
};
export const etats = (): Jeu => JEUX[settings.couleurs];
/** Vrai si une forme doit doubler la couleur. */
export const formes = () => settings.couleurs !== 'normal';
/** Taille d'un texte dessiné sur la carte. */
export const tx = (n: number) => Math.round(n * settings.texte * 10) / 10;
export function startCouleurs() {
  const f = () => { const j = etats(), s = document.documentElement.style; s.setProperty('--bon', j.bon); s.setProperty('--moyen', j.moyen); s.setProperty('--rouge', j.mal); j.feux.forEach((c, i) => s.setProperty(['--feu-vert', '--feu-jaune', '--feu-rouge'][i], c)); j.nuit.forEach((c, i) => s.setProperty(['--bon-nuit', '--moyen-nuit', '--mal-nuit'][i], c)); }; f(); onSettings(f);
}
