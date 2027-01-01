// Villes qui évoluent (option) : un quartier bien desservi gagne des habitants et des emplois.
import type { Zone } from './region';

export const GROW_MAX = 2.2;
/** Croissance d'une zone en un jour. part : trajets faits en transport en commun ; les quartiers déjà très denses se densifient moins vite. */
export function growth(z: Zone, part: number, f: number): number {
  const d = ((z.pop * f) / (z.size * z.size)) * 1e6, room = Math.max(0.2, Math.min(1.2, 1.6 - d / 12000)); return f >= GROW_MAX ? 0 : 0.006 * Math.max(0, Math.min(1, (part - 0.04) / 0.22)) * room;
}
