// La compagnie du mode carrière : une seule à la fois, gardée d'une région à l'autre, en dehors des sauvegardes.
import { tr } from '../core/langue';
import { etoilesDe, fonder, gagnees, rang, type Compagnie } from '../core/carriere';
import type { Livery } from '../core/catalog';
import type { Sim } from '../core/sim';
import type { Gain } from './game';

const KEY = 'grand-reseau.carriere';
export const idCarriere = (region: string) => `c-${region}`;
export const compagnie = (): Compagnie | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const garder = (c: Compagnie | null) => { try { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch { /* stockage plein : la partie continue */ } return c; };
export const creer = (nom: string, liv: Livery | null, region: string) => garder(fonder(nom, liv, region, Date.now()))!;
export const dissoudre = () => garder(null);
/** Met une autre compagnie à la place ; contrairement à la sauvegarde courante, un échec se signale. */
export const remplacer = (c: Compagnie) => localStorage.setItem(KEY, JSON.stringify(c));
/** Change la compagnie enregistrée ; f renvoie false pour renoncer. */
export function modifier(f: (c: Compagnie) => void | boolean): Compagnie | null { const c = compagnie(); if (!c || f(c) === false) return c; return garder(c); }
/** Reporte les progrès de la partie sur la compagnie ; renvoie ce qu'il faut annoncer. */
export function inscrire(region: string, s: Sim): Gain[] {
  const k = s.car; if (!k) return []; const o: Gain[] = []; modifier((c) => {
    const f = c.fiefs[region]; if (!f) return false; const r0 = rang(c).nom, n0 = etoilesDe(f), e0 = f.etapes.length; for (const e of k.etapes) if (!f.etapes.includes(e)) f.etapes.push(e); f.contrats = Math.max(f.contrats, s.carnet.contrats); f.jour = s.day;
    if (etoilesDe(f) - n0 > f.etapes.length - e0) o.push({ titre: tr`Une étoile de plus`, text: tr`${s.carnet.contrats} contrats tenus`, detail: tr`Chaque paire de contrats tenus vaut une étoile` });
    const r1 = rang(c).nom; if (r1 !== r0) o.push({ titre: tr`Nouveau rang`, text: r1, detail: tr`${c.nom} compte ${gagnees(c)} étoiles` });
  }); return o;
}
const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z';
export const Astre = ({ on = true, s = 20 }: { on?: boolean; s?: number }) => <svg viewBox="0 0 24 24" width={s} height={s} class={`etoile${on ? ' on' : ''}`} aria-hidden="true"><path d={STAR} /></svg>;
/** Prix en étoiles. */
export const Cout = ({ n }: { n: number }) => <span class="cout" aria-label={tr`${n} étoile${n > 1 ? 's' : ''}`}>{n}<Astre s={15} /></span>;
