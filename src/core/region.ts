import type { Flat } from './geo';

export type Mode = 'rail' | 'metro' | 'tram';
/** Région brute, identique qu'elle vienne des fichiers préparés ou d'OpenStreetMap en direct. */
export interface RawRegion {
  id: string; name: string; area: string; lon: number; lat: number; half: number;
  rails: [Mode, number, Flat][];                 // mode, 1 si ligne à grande vitesse, tracé
  stations: [string, number, number, Mode][];
  places: [string, number, number, number, number][]; // nom, x, y, rang (0 ville … 4 hameau), population
  gridN: number; pop: number[]; jobs: number[];
  airports: [string, number, number][];
  water: Flat[][]; rivers: Flat[]; forest: Flat[][]; urban: Flat[][]; roads: Record<string, Flat[]>; fret?: RawSite[];
}
/** Site de fret : nom, activité, x, y, surface en hectares. */
export type RawSite = [string, SiteKind, number, number, number];
export type SiteKind = 'port' | 'raffinerie' | 'siderurgie' | 'auto' | 'chimie' | 'agro' | 'materiaux' | 'logistique' | 'zone';
export interface RealEdge { a: number; b: number; pts: Flat; mode: Mode; tracks: number; v: number; vs?: [number, number][]; diesel?: 1 } // vs : vitesses relevées, [fin du tronçon (m), km/h] ; diesel : ligne sans caténaire
export interface RealStation { node: number; name: string; platforms: number; mode: Mode }
export interface RealNetwork { nodes: [number, number][]; edges: RealEdge[]; stations: RealStation[] }
/** Zone de demande : population et emplois agrégés. */
export interface Zone { name: string; x: number; y: number; pop: number; jobs: number; size: number }
export interface Region {
  id: string; name: string; area: string; lon: number; lat: number; half: number;
  places: [string, number, number, number, number][];
  zones: Zone[]; real: RealNetwork;
  densN: number; dens: number[];                  // habitants par cellule, pour la carte et l'expropriation
  water: Flat[][]; rivers: Flat[]; forest: Flat[][]; urban: Flat[][]; roads: Record<string, Flat[]>;
  airports: [string, number, number][]; fret?: RawSite[];
  grand?: true; ailleurs?: Flat[][];              // carte d'un pays : voyages à longue distance ; terres hors du pays
}
