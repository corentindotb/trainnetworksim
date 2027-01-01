// Matchs et concerts : annonce avec son bouton « Renforcer », fiche détaillée et bilan.
import { tr } from '../core/langue';
import { TRAIN } from '../core/catalog';
import type { GameEvent } from '../core/events';
import { periode } from '../core/renfort';
import type { Game } from './game';
import { eur, Head, hm, nf, pl } from './parts';

/** Le renfort n'a plus de sens une fois la foule repartie. */
const tard = (g: Game, e: GameEvent) => g.sim.time > e.t0 + 12600, ouvre = (g: Game, e: GameEvent) => { g.evt = e.id; g.panel = 'events'; if (e.x !== undefined) g.cam.goto(e.x, e.y!, Math.max(g.cam.k, 0.25)); g.emit(); };
const quand = (g: Game, e: GameEvent) => (e.on ? tr`jusqu’à ${hm(e.t1)}` : e.t0 - g.sim.time > 72000 ? tr`demain ${hm(e.t0)}` : tr`à ${hm(e.t0)}##heure`), renforce = (g: Game, e: GameEvent, oui = true) => { g.sim.renforcer(e, oui); g.emit(); };
const Retirer = ({ g, e }: { g: Game; e: GameEvent }) => <button class="x" aria-label={tr`Fermer le bilan`} onClick={() => { g.sim.events = g.sim.events.filter((q) => q !== e); if (g.panel === 'events' && g.evt === e.id) g.panel = null; g.emit(); }}>×</button>;

/** Annonce en haut de l'écran : un clic sur le bouton suffit, un clic sur le titre ouvre le détail. */
export function Annonce({ g, e }: { g: Game; e: GameEvent }) {
  if (e.fini) { const [a, r] = e.emmenes!, [va, vr] = e.venus!; return <div class="foule bilan"><button onClick={() => ouvre(g, e)}><b>{e.title}</b><small>{tr`Aller : ${nf(Math.min(a, va))} voyageurs transportés sur ${nf(va)}`}</small><small>{tr`Retour : ${nf(Math.min(r, vr))} sur ${nf(vr)}`}</small></button><Retirer g={g} e={e} /></div>; }
  const r = g.sim.renfort(e), utile = !!r?.lignes.some((q) => q.rames || !q.avant || q.h < q.avant);
  return <div class={`foule${e.on ? ' on' : ''}`}><button onClick={() => ouvre(g, e)}><b>{e.title}</b><small>{quand(g, e)}, {tr`${nf(e.n!)} voyageurs`}</small></button>{tard(g, e) ? null : e.renf ? <span>{tr`Renforcé`}</span> : utile ? <button class="ok" onClick={() => renforce(g, e)}>{tr`Renforcer`}</button> : r && <span>{tr`Rien à prévoir`}</span>}</div>;
}

/** Une prévision s'arrondit à cinquante voyageurs, un bilan est exact. */
const Barre = ({ t, n, sur, on, exact }: { t: string; n: number; sur: number; on?: boolean; exact?: boolean }) => <div class="places"><span>{t}</span><b>{nf(exact ? n : Math.round(n / 50) * 50)}</b><div class="jauge"><i class={on ? 'on' : ''} style={{ width: `${Math.min(100, (n / sur) * 100)}%` }} /></div></div>;
/** Fiche d'un événement : horaires, places, lignes renforcées et rames qui manquent. */
export function Affluence({ g }: { g: Game }) {
  const s = g.sim, e = s.events.find((q) => q.id === g.evt); if (!e || e.k !== 'affluence') return null; const close = () => g.show(null);
  if (e.fini) { const [a, r] = e.emmenes!, [va, vr] = e.venus!, perdus = Math.max(0, va - a) + Math.max(0, vr - r); return <section class="fiche affluence"><Head kicker={tr`Bilan`} close={close}><h2>{e.title}</h2></Head><Barre t={tr`À l’aller, sur ${nf(va)} voyageurs`} n={Math.min(a, va)} sur={Math.max(1, va)} on exact /><Barre t={tr`Au retour, sur ${nf(vr)} voyageurs`} n={Math.min(r, vr)} sur={Math.max(1, vr)} on exact /><p class="note">{perdus < (va + vr) * 0.05 ? tr`Presque tout le monde a voyagé en train.` : e.renf ? tr`Les autres ont trop attendu. Il aurait fallu plus de rames, ou des voies et des quais plus grands.` : tr`Les autres ont trop attendu, ou n’avaient plus de train. La prochaine fois, renforce les lignes dès l’annonce, ou ajoute des rames.`}</p></section>; }
  const r = s.renfort(e), [a, b] = periode(e), L = r?.lignes.filter((q) => s.lines.has(q.id)) ?? [], plus = L.filter((q) => q.rames || !q.avant || q.h < q.avant), M = r && r.avec < e.n! * 0.97 ? L.filter((q) => q.manque) : [], fini = tard(g, e);
  const acheter = (id: number, n: number) => { const l = s.lines.get(id)!, err = s.setFleet(l, l.fleet + n); if (err) { g.toast(err, true); g.select({ t: 'line', id }); } else if (e.renf) s.renforcer(e); g.emit(); };
  return <section class="fiche affluence"><Head kicker={tr`${nf(e.n!)} voyageurs attendus`} close={close}><h2>{e.title}</h2></Head>
    <dl><dt>{tr`Arrivées`}</dt><dd>{tr`de ${hm(e.t0 - 7200)} à ${hm(e.t0)}`}</dd><dt>{tr`Retours`}</dt><dd>{tr`de ${hm(e.t0 + 7200)} à ${hm(e.t0 + 12600)}`}</dd></dl>
    {!r ? <p class="conseil">{tr`Aucune ligne en service ne dessert cette gare.`}</p> : !plus.length && !M.length ? <p class="note">{tr`Tes trains habituels suffisent : rien à prévoir.`}</p> : <>
      <h3>{tr`Voyageurs que tes trains peuvent emmener`}</h3><Barre t={tr`Service habituel`} n={r.sans} sur={e.n!} />{plus.length > 0 && <Barre t={tr`Avec le renfort`} n={r.avec} sur={e.n!} on />}
      {fini ? <p class="note">{tr`Les derniers voyageurs rentrent. Le bilan arrive bientôt.`}</p> : e.renf ? <><p class="bien">{tr`Renfort prévu de ${hm(a)} à ${hm(b)}. Ensuite, tout redevient normal.`}</p><footer><button onClick={() => renforce(g, e, false)}>{tr`Annuler le renfort`}</button></footer></> : plus.length > 0 && <><footer><button class="ok" onClick={() => renforce(g, e)}>{tr`Renforcer`}</button></footer><p class="note">{tr`Tes rames en attente au dépôt roulent de ${hm(a)} à ${hm(b)}, puis tout redevient normal. Coût de circulation : environ ${eur(r.cout)}.`}</p></>}
      {!fini && M.length > 0 ? <><h3>{tr`Pour emmener tout le monde`}</h3>{M.map((q) => { const l = s.lines.get(q.id)!; return <button key={q.id} class="amel" onClick={() => acheter(q.id, q.manque)}><b>{tr`Acheter ${pl(q.manque, tr`rame`, tr`rames`)}`}</b><span>{l.name}</span><i>{eur(q.manque * TRAIN[l.type].price * 1e6)}</i></button>; })}<p class="note">{tr`Elles restent à toi après l’événement.`}</p></> : !fini && r.avec < e.n! * 0.97 && <p class="note">{tr`Les voies ou les quais sont pleins : il faudrait les agrandir pour faire mieux.`}</p>}
      {plus.length > 0 && <><h3>{tr`Lignes renforcées`}</h3><ul class="liste">{plus.map((q) => { const l = s.lines.get(q.id)!; return <li key={q.id}><button onClick={() => g.select({ t: 'line', id: q.id })}><i style={{ background: l.color }} /><span>{l.name}<small>{q.avant ? (q.h < q.avant ? tr`un train toutes les ${nf(q.h)} min au lieu de ${nf(q.avant)}` : tr`trains plus longs`) : tr`ouverte plus tard, un train toutes les ${nf(q.h)} min`}{q.rames > 0 && `, ${pl(q.rames, tr`rame de plus`, tr`rames de plus`)}`}</small></span></button></li>; })}</ul></>}
    </>}</section>;
}
