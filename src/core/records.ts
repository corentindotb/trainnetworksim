// Carnet de la compagnie : ce que chaque modèle a fait dans cette partie, et les faits marquants qui servent aux succès.
/** n : plus grand nombre de rames possédées ; km parcourus ; pax : voyageurs, ou tonnes pour le fret ; v : vitesse maximale atteinte (km/h) ; t0 : jour du premier départ. */
export interface Record_ { n: number; km: number; pax: number; v: number; t0: number }
export interface Carnet { trains: Record<string, Record_>; conduites: number; parfaites: number; kmConduits: number; contrats: number; affluence: number; cle?: string } // cle : rayon du musée, quand il ne porte pas l'identifiant de la sauvegarde
export const CARNET = (): Carnet => ({ trains: {}, conduites: 0, parfaites: 0, kmConduits: 0, contrats: 0, affluence: 0 });
export const ligne = (c: Carnet, type: string, jour: number): Record_ => (c.trains[type] ??= { n: 0, km: 0, pax: 0, v: 0, t0: jour });
