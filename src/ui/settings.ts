// Réglages de l'application, communs à toutes les parties.
export interface Settings { scale: number; anim: boolean; night: boolean; filet: boolean; auto: 'jour' | '5' | '15' | 'non'; full: boolean; update: boolean }
const KEY = 'grand-reseau.reglages', BASE: Settings = { scale: 1, anim: !matchMedia('(prefers-reduced-motion: reduce)').matches, night: true, filet: false, auto: 'jour', full: false, update: true };
export const settings: Settings = { ...BASE, ...(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })() };
function apply() {
  document.documentElement.dataset.anim = settings.anim ? 'oui' : 'non';
  window.bureau?.zoom(settings.scale);
}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* stockage indisponible : le réglage vaut pour cette session */ } };
export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) { settings[k] = v; keep(); if (k === 'full') void fullscreen(v as boolean); apply(); }
const subs = new Set<() => void>();
/** Prévient quand le plein écran change sans passer par les réglages (F11, Échap). */
export const onFull = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function startSettings() {
  const f = (v: boolean) => { settings.full = v; keep(); subs.forEach((q) => q()); }; apply();
  if (window.bureau) { window.bureau.onFullscreen(f); if (settings.full) void window.bureau.fullscreen(true); } else { settings.full = false; document.addEventListener('fullscreenchange', () => f(!!document.fullscreenElement)); }
}
async function fullscreen(on: boolean) { if (window.bureau) return window.bureau.fullscreen(on); try { on ? await document.documentElement.requestFullscreen() : document.fullscreenElement && (await document.exitFullscreen()); } catch { /* refusé par le navigateur */ } }
