// Musée et succès : gardés hors des sauvegardes, toutes parties réunies.
import { tr } from '../core/langue';
import { gagnees, LICENCES } from '../core/carriere';
import type { Record_ } from '../core/records';
import type { Sim } from '../core/sim';
import { reunir, SUCCES, type Palmares } from '../core/succes';
import { GRADES, LECONS } from '../core/services';
import { compagnie } from './compagnie';
import { scores } from './defis';
import type { Gain } from './game';
import { permis } from './permis';

const lire = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } }, ecrire = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein */ } };
const MUSEE = 'grand-reseau.musee', FAITS = 'grand-reseau.succes';
/** Carnet de chaque partie, par identifiant de sauvegarde : rouvrir une partie ne compte rien deux fois. */
type Album = Record<string, { nom: string; t: Record<string, Record_> }>;
export const obtenus = (): Record<string, number> => lire(FAITS, {});
export function palmares(): Palmares {
  const S = Object.values(scores()), c = compagnie(), d = permis(), N = Object.values(d.notes).filter((n) => n.etoiles); return { conduite: { services: N.length, parfaits: N.filter((n) => n.etoiles === 3).length, km: d.km, ecole: LECONS.every((l) => d.lecons.includes(l.id)), tgv: GRADES[GRADES.length - 1].services.some((q) => d.notes[q.id]?.etoiles) }, trains: reunir(Object.values(lire<Album>(MUSEE, {})).map((a) => a.t)), etoiles: S.reduce((a, q) => a + q.e, 0), parfaits: S.filter((q) => q.e === 3).length, carriere: c ? gagnees(c) : 0, licences: c ? c.lic.length : 0, toutes: LICENCES.length };
}
/** Met le musée à jour avec la partie en cours et renvoie les succès qui viennent d'être obtenus. */
export function consigner(id: string, nom: string, s: Sim): Gain[] {
  const A = lire<Album>(MUSEE, {}), t: Record<string, Record_> = {}; for (const [k, r] of Object.entries(s.carnet.trains)) if (r.km > 1) t[k] = { n: r.n, km: Math.round(r.km), pax: Math.round(r.pax), v: Math.round(r.v), t0: r.t0 }; if (Object.keys(t).length) { A[s.carnet.cle ?? id] = { nom, t }; ecrire(MUSEE, A); }
  return recompenser(s);
}
/** Les succès qui viennent d'être obtenus ; un parcours de conducteur ne compte que pour ceux de la conduite. */
export function recompenser(s: Sim, seuls?: string[]): Gain[] {
  const F = obtenus(), p = palmares(), o: Gain[] = []; for (const q of SUCCES) if ((!seuls || seuls.includes(q.id)) && !F[q.id] && q.val(s, p) >= q.but) { F[q.id] = Date.now(); o.push({ titre: tr`Succès`, text: q.nom, detail: q.text }); } if (o.length) ecrire(FAITS, F); return o;
}
