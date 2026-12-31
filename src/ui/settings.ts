// Réglages de l'application, communs à toutes les parties.
export interface Settings { scale: number; anim: boolean; night: boolean; auto: 'jour' | '5' | '15' | 'non'; full: boolean; update: boolean }
const KEY = 'grand-reseau.reglages', BASE: Settings = { scale: 1, anim: !matchMedia('(prefers-reduced-motion: reduce)').matches, night: true, auto: 'jour', full: false, update: true };
export const settings: Settings = { ...BASE, ...(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })() };
export function apply() {
  document.documentElement.dataset.anim = settings.anim ? 'oui' : 'non';
  window.bureau?.zoom?.(settings.scale);
}
export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) { settings[k] = v; try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* stockage indisponible : le réglage vaut pour cette session */ } if (k === 'full') void fullscreen(v as boolean); apply(); }
export async function fullscreen(on: boolean) { if (window.bureau?.fullscreen) return window.bureau.fullscreen(on); try { on ? await document.documentElement.requestFullscreen() : document.fullscreenElement && (await document.exitFullscreen()); } catch { /* refusé par le navigateur */ } }
