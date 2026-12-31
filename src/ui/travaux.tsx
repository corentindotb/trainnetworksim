// Chantiers en cours : liste, avancement et délais.
import { handover, progress, type Work } from '../core/chantier';
import type { Game } from './game';
import { nf, pl, Stat } from './parts';

const QUOI: Record<Work['k'], string> = { neuf: 'construction', voie: 'voie en plus', elec: 'électrification', sig: 'signalisation', trace: 'nouveau tracé', quais: 'agrandissement' };
/** Jour et délai de livraison. */
export const due = (g: Game, t: number) => { const h = (t - g.sim.time) / 3600; return h < 24 ? `dans ${nf(Math.max(1, h))} h` : `dans ${pl(Math.round(h / 24), 'jour')}`; };
export const Delai = ({ g, d }: { g: Game; d: number }) => (g.sim.opt.chantiers ? <Stat l="Chantier" v={pl(Math.max(1, Math.round((handover(g.sim.time, d) - g.sim.time) / 86400)), 'jour')} /> : null);
export const Site = ({ g, w }: { g: Game; w: Work }) => <div class="site"><b>En travaux : {QUOI[w.k]}</b><span>{nf(progress(w, g.sim.time) * 100)} %, fin {due(g, w.t1)}</span><div class="jauge"><i style={{ width: `${progress(w, g.sim.time) * 100}%` }} /></div></div>;
export function Works({ g }: { g: Game }) { const W = g.sim.works(); return W.length ? <div class="chantiers"><h3>{pl(W.length, 'chantier')} en cours</h3><ul>{W.slice(0, 5).map((q, i) => <li key={i}><button onClick={() => (q.st ? g.select({ t: 'station', id: q.st }, true) : g.cam.goto(q.x, q.y, Math.max(g.cam.k, 0.2)))}><b>{q.name}</b><small>{QUOI[q.w.k]}, fin {due(g, q.w.t1)}</small><div class="jauge"><i style={{ width: `${progress(q.w, g.sim.time) * 100}%` }} /></div></button></li>)}</ul>{W.length > 5 && <small>et {W.length - 5} de plus</small>}</div> : null; }
