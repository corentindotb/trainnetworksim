// Chantiers en cours : liste, avancement et délais.
import { tr } from '../core/langue';
import { handover, progress, type Work } from '../core/chantier';
import type { Game } from './game';
import { nf, pl, Stat } from './parts';

const QUOI: Record<Work['k'], string> = { neuf: tr`construction`, voie: tr`voie en plus`, elec: tr`électrification`, sig: tr`signalisation`, trace: tr`nouveau tracé`, quais: tr`agrandissement` };
/** Jour et délai de livraison. */
export const due = (g: Game, t: number) => { const h = (t - g.sim.time) / 3600; return h < 24 ? tr`dans ${nf(Math.max(1, h))} h` : tr`dans ${pl(Math.round(h / 24), tr`jour##dans`, tr`jours##dans`)}`; };
export const Delai = ({ g, d }: { g: Game; d: number }) => (g.sim.opt.chantiers ? <Stat l={tr`Chantier`} v={pl(Math.max(1, Math.round((handover(g.sim.time, d) - g.sim.time) / 86400)), tr`jour`, tr`jours`)} /> : null);
export const Site = ({ g, w }: { g: Game; w: Work }) => <div class="site"><b>{tr`En travaux : ${QUOI[w.k]}`}</b><span>{tr`${nf(progress(w, g.sim.time) * 100)} %, fin ${due(g, w.t1)}`}</span><div class="jauge"><i style={{ width: `${progress(w, g.sim.time) * 100}%` }} /></div></div>;
export function Works({ g }: { g: Game }) { const W = g.sim.works(); return W.length ? <div class="chantiers"><h3>{tr`${pl(W.length, tr`chantier`, tr`chantiers`)} en cours`}</h3><ul>{W.slice(0, 5).map((q, i) => <li key={i}><button onClick={() => (q.st ? g.select({ t: 'station', id: q.st }, true) : g.cam.goto(q.x, q.y, Math.max(g.cam.k, 0.2)))}><b>{q.name}</b><small>{tr`${QUOI[q.w.k]}, fin ${due(g, q.w.t1)}`}</small><div class="jauge"><i style={{ width: `${progress(q.w, g.sim.time) * 100}%` }} /></div></button></li>)}</ul>{W.length > 5 && <small>{tr`et ${W.length - 5} de plus`}</small>}</div> : null; }
