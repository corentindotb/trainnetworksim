// Couleurs des cartes d'analyse : une seule teinte, du clair au foncé, pour les quantités ; trois états nommés pour la saturation.
export const RAMPS: Record<'flux' | 'desserte' | 'voiture', string[]> = { flux: ['#86b6ef', '#3987e5', '#1c5cab', '#0d366b'], desserte: ['#d5e6dc', '#7fbf9d', '#2f8f63', '#0f5437'], voiture: ['#cda2d6', '#a064b0', '#743b86', '#46194f'] };
export const STATES: [number, string, string][] = [[0, '#2a78d6', 'fluide, moins de 60 %'], [0.6, '#eda100', 'chargé, de 60 à 90 %'], [0.9, '#d03b3b', 'saturé, plus de 90 %']];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Couleur d'une rampe pour t de 0 à 1. */
export function ramp(k: keyof typeof RAMPS, t: number, a = 1) { const R = RAMPS[k], x = Math.max(0, Math.min(0.9999, t)) * (R.length - 1), i = Math.floor(x), p = hex(R[i]), q = hex(R[i + 1]), f = x - i; return `rgba(${p.map((v, j) => Math.round(v + (q[j] - v) * f)).join(',')},${a})`; }
export const stateOf = (r: number) => [...STATES].reverse().find((q) => r >= q[0])!;
