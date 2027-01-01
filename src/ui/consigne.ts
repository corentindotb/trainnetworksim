// La consigne du conducteur : une seule phrase, toujours à la même place, qui dit quoi faire maintenant et pourquoi.
import { nombre, tr } from '../core/langue';
import { APRES, AVANT, VEILLE, type Conduite, type Conseil } from '../core/conduite';
import { stopFront } from '../core/routing';
import type { Sim, Train } from '../core/sim';
import type { Acte } from './touches';
import { hm } from './parts';

export type Ton = '' | 'fort' | 'att' | 'mal' | 'bon';
/** t : la phrase ; g : la commande à utiliser, mise en valeur au pupitre ; d : distance restante, en mètres. */
export interface Consigne { t: string; ton: Ton; g?: Acte; d?: number }
export const loin = (m: number) => (m < 950 ? `${nombre(Math.max(0, Math.round(m / 10) * 10))} m` : `${nombre(m / 1000, 1)} km`);
const kmh = (v: number) => nombre(Math.max(5, Math.round((v * 3.6) / 5) * 5));

export function consigne(s: Sim, t: Train, C: Conduite, c: Conseil): Consigne {
  const p = s.path(t)!, T = s.typeOf(t), end = stopFront(p, t.stop, T.len), d = end - t.s, v = t.v, q = C.inc, nom = s.net.stations.get(p.stops[t.stop]?.st)?.name ?? '', aide = C.niveau === 'facile', expert = C.niveau === 'expert', dep = C.phase === 'attente' ? s.lines.get(t.line)!.next[t.dir as 0 | 1] : t.sched + p.dep[t.stop - 1], rest = dep - s.time;
  const U: Record<string, string> = { vitesse: tr`Tu roulais trop vite : le contrôle de vitesse arrête le train`, signal: tr`Tu allais franchir un signal fermé : arrêt d’urgence`, quai: tr`Tu allais dépasser le quai : arrêt d’urgence`, veille: tr`La veille n’a pas été confirmée : arrêt d’urgence`, obstacle: tr`Obstacle droit devant : arrêt d’urgence`, joueur: tr`Freinage d’urgence` };
  if (C.urg) return { t: U[C.urg], ton: 'mal' }; if (C.secours && v > 0.1) return { t: U.joueur, ton: 'mal' };
  if (C.phase === 'attente') return { t: tr`Départ à ${hm(dep)}. Les voyageurs montent`, ton: '' };
  if (C.phase === 'echange') return { t: rest > 0 ? tr`Les voyageurs montent. Départ à ${hm(dep)}` : s.time < t.t ? tr`Les voyageurs montent` : tr`Départ retenu : ${t.why || tr`voie occupée`}`, ton: '' };
  if (C.phase === 'pret') return q?.k === 'porte' ? { t: q.coups ? tr`La porte est libre : referme les portes` : tr`Une porte est bloquée : rouvre les portes`, ton: 'mal', g: 'portes' } : { t: tr`C’est l’heure : ferme les portes`, ton: 'fort', g: 'portes' };
  if (C.phase === 'quai') return { t: tr`Le train est à quai : ouvre les portes`, ton: 'fort', g: 'portes' };
  if (t.brk) return { t: tr`Le train est en panne : le dépannage est en route`, ton: 'mal' };
  if (C.niveau === 'expert' && C.veille > VEILLE) return { t: tr`Confirme la veille`, ton: 'mal', g: 'veille' };
  if (q?.k === 'animal') return q.etat ? { t: tr`La vache s’en va : tu peux reprendre de la vitesse`, ton: 'bon' } : { t: tr`Une vache sur la voie à ${loin(q.s - t.s)} : klaxonne et freine`, ton: 'mal', g: 'klaxon' };
  if (q?.k === 'signal' && q.s > t.s - 5) { if (q.etat) return { t: tr`Autorisation reçue : avance à 30 km/h au plus`, ton: 'fort', g: 'tirer' }; if (q.appel) return { t: tr`Le régulateur vérifie que la voie est libre`, ton: 'att' }; return v < 0.2 && q.s - t.s < 90 ? { t: tr`Signal en panne : appelle le régulateur`, ton: 'fort', g: 'radio' } : v < 0.2 ? { t: tr`Avance jusqu’au signal en panne, à ${loin(q.s - t.s)}`, ton: 'att', g: 'tirer' } : { t: tr`Signal en panne à ${loin(q.s - t.s)} : arrête-toi juste devant`, ton: 'att', g: aide && v > c.v + 0.5 ? 'freiner' : undefined }; }
  if (q?.k === 'signal') return { t: tr`Roule à 30 km/h au plus jusqu’au signal suivant`, ton: 'att' };
  if (C.trop) return { t: tr`Trop vite : freine jusqu’à ${kmh(s.permis(t))} km/h`, ton: 'mal', g: 'freiner' };
  if (q?.k === 'travaux') return t.s < q.s ? { t: tr`Travaux dans ${loin(q.s - t.s)} : ralentis à ${kmh(q.v)} km/h`, ton: 'att', g: aide && v > c.v + 0.5 ? 'freiner' : undefined } : { t: tr`Zone de travaux : ${kmh(q.v)} km/h au plus`, ton: 'att' };
  if (v < 0.1 && C.ferme !== null && C.ferme - t.s < 60) return { t: t.why ? tr`Signal fermé (${t.why}) : attends qu’il s’ouvre` : tr`Signal fermé : attends qu’il s’ouvre`, ton: 'att' };
  if (v < 0.1 && d < -APRES) return { t: tr`Arrêt manqué de ${loin(-d)}`, ton: 'mal' };
  if (v < 0.1) return { t: d < 260 && t.s > stopFront(p, t.stop - 1, T.len) + 20 ? tr`Avance encore de ${nombre(Math.max(1, Math.round(d)))} m jusqu’au repère` : C.patine ? tr`Les roues patinent : pousse moins fort` : tr`Pousse la manette pour démarrer`, ton: 'fort', g: 'tirer' };
  if (expert) return { t: C.patine ? tr`Les roues patinent` : '', ton: C.patine ? 'att' : '' };
  if (C.patine) return { t: C.cmd > 0 ? tr`Les roues patinent : pousse moins fort` : tr`Les roues glissent : freine moins fort`, ton: 'att' };
  const B = c.but, vers = !B ? '' : B.cause === 'arret' ? tr`arrêt à ${nom} dans ${loin(B.d)}` : B.cause === 'signal' ? tr`signal fermé à ${loin(B.d)}` : tr`limite ${kmh(B.v)} km/h à ${loin(B.d)}`;
  if (aide && C.auto) return { t: tr`Le train freine tout seul : ${vers || tr`vitesse limitée`}`, ton: 'att', g: 'freiner' };
  if (aide && B && v > c.v + 0.4) return { t: tr`Freine maintenant : ${vers}`, ton: 'fort', g: 'freiner', d: B.d };
  if (C.ferme !== null) return { t: tr`Signal fermé à ${loin(C.ferme - t.s)} : prépare-toi à t’arrêter`, ton: 'att' };
  if (d < Math.min(900, 150 + v * v * 0.9) && d > 1) return { t: tr`Arrêt à ${nom} dans ${loin(d)} : vise le repère`, ton: 'att' };
  if (d <= 1 && d > -APRES) return { t: d > -AVANT ? tr`Au repère : arrête-toi` : tr`Repère dépassé de ${nombre(-d)} m : arrête-toi`, ton: 'fort', g: 'freiner' };
  if (B && B.d < 1500) return { t: tr`Prépare-toi : ${vers}`, ton: '' };
  if (aide && v < c.v - 3.5) return { t: C.cmd > 0.25 ? tr`Tu peux monter jusqu’à ${kmh(c.v)} km/h` : tr`Tu peux accélérer jusqu’à ${kmh(c.v)} km/h`, ton: '', g: C.cmd > 0.25 ? undefined : 'tirer' };
  return { t: aide ? tr`Tout va bien : garde cette vitesse` : tr`Voie libre`, ton: '' };
}
