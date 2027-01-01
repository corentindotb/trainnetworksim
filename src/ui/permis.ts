// Ce que le conducteur a réussi : leçons et services, gardés hors des sauvegardes.
import { PERMIS, type Permis } from '../core/services';

const KEY = 'grand-reseau.conducteur';
export const permis = (): Permis => { try { return { ...PERMIS(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return PERMIS(); } };
export const garder = (p: Permis) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* stockage plein : le résultat se perd, pas la conduite */ } };
