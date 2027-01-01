// Réglages de l'application, communs à toutes les parties.
import type { Code } from '../core/langue';
import type { Niveau } from '../core/conduite';
export type Bus = 'musique' | 'ambiance' | 'trains' | 'annonces' | 'interface';
export type Couleurs = 'normal' | 'rougevert' | 'bleujaune';
export interface Settings {
  scale: number; anim: boolean; night: boolean; filet: boolean; auto: 'jour' | '5' | '15' | 'non'; full: boolean; update: boolean;
  vol: Record<Bus | 'general', number>; muet: boolean; fond: boolean;   // volumes de 0 à 1 ; fond : continuer en arrière-plan
  couleurs: Couleurs; contraste: boolean; texte: number; touches: Record<string, string>; // touches : raccourcis changés par le joueur
  rendu: 'auto' | 'beau' | 'leger'; niveau: Niveau; incidents: boolean; vue: 'cabine' | 'dehors' | 'voie' | 'carte'; vueBord: 'cabine' | 'dehors' | 'voie' | 'carte'; // conduite : qualité du décor, niveau, incidents, points de vue préférés
  langue: 'auto' | Code; // auto : celle de l'ordinateur
}
const KEY = 'grand-reseau.reglages';
export const BASE: Settings = {
  scale: 1, anim: !matchMedia('(prefers-reduced-motion: reduce)').matches, night: true, filet: false, auto: 'jour', full: false, update: true,
  vol: { general: 0.8, musique: 0.5, ambiance: 0.7, trains: 0.7, annonces: 0.7, interface: 0.6 }, muet: false, fond: false, couleurs: 'normal', contraste: matchMedia('(prefers-contrast: more)').matches, texte: 1, touches: {}, rendu: 'auto', niveau: 'facile', incidents: true, vue: 'cabine', vueBord: 'carte', langue: 'auto',
};
const lu = (): Partial<Settings> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } }, L = lu();
export const settings: Settings = { ...BASE, ...L, vol: { ...BASE.vol, ...L.vol }, touches: { ...L.touches } };
const subs = new Set<() => void>(), suivi = new Set<() => void>();
/** Prévient à chaque changement de réglage. */
export const onSettings = (f: () => void) => { suivi.add(f); return () => { suivi.delete(f); }; };
function apply() {
  const d = document.documentElement; d.dataset.anim = settings.anim ? 'oui' : 'non'; d.dataset.contraste = settings.contraste ? 'oui' : 'non'; d.style.setProperty('--texte', String(settings.texte));
  window.bureau?.zoom(settings.scale); suivi.forEach((f) => f());
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* stockage indisponible : le réglage vaut pour cette session */ } };
export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) { settings[k] = v; keep(); if (k === 'full') void fullscreen(v as boolean); apply(); }
/** Remet une page de réglages comme à l'installation. */
export function remettre(k: (keyof Settings)[]) { for (const q of k) (settings as any)[q] = structuredClone(BASE[q]); keep(); apply(); }
/** Prévient quand le plein écran change sans passer par les réglages (F11, Échap). */
export const onFull = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function startSettings() {
  const f = (v: boolean) => { settings.full = v; keep(); subs.forEach((q) => q()); }; apply();
  if (window.bureau) { window.bureau.onFullscreen(f); if (settings.full) void window.bureau.fullscreen(true); } else { settings.full = false; document.addEventListener('fullscreenchange', () => f(!!document.fullscreenElement)); }
}
async function fullscreen(on: boolean) { if (window.bureau) return window.bureau.fullscreen(on); try { on ? await document.documentElement.requestFullscreen() : document.fullscreenElement && (await document.exitFullscreen()); } catch { /* refusé par le navigateur */ } }

/** Ce qu'il faut faire avant de relancer la page : enregistrer la partie ouverte. Renvoie son nom de fichier, '' s'il n'y en a pas, null si l'écriture a échoué. */
export const avantRelance: { f: () => Promise<string | null> } = { f: async () => '' };
const REPRISE = 'grand-reseau.reprise';
/** Change la langue du jeu. Les textes sont choisis au chargement : la page se relance, là où en était le joueur. */
export async function changerLangue(v: Settings['langue'], page = 'titre'): Promise<boolean> {
  const p = await avantRelance.f(); if (p === null) return false; settings.langue = v; keep(); try { sessionStorage.setItem(REPRISE, p || `:${page}`); } catch { /* on reviendra au menu */ }
  if (window.bureau) window.bureau.relancer(); else location.reload(); return true;
}
/** Partie (ou « :page » du menu) à rouvrir après un changement de langue. */
export function reprise(): string { try { const v = sessionStorage.getItem(REPRISE) ?? ''; sessionStorage.removeItem(REPRISE); return v; } catch { return ''; } }
