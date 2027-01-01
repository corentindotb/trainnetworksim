// Musée : album des trains que le joueur a fait rouler, et succès obtenus.
import { region, tr } from '../core/langue';
import { useState } from 'preact/hooks';
import { TRAINS, type Livery, type TrainType } from '../core/catalog';
import type { Sim } from '../core/sim';
import { SUCCES, THEMES, TROPHEES, type Faits, type Metal, type Succes } from '../core/succes';
import { obtenus, palmares } from './palmares';
import { Head, Hero, nf, pl, Portrait, Seg, Stat } from './parts';
import { Trophee } from './trophee';

type Salle = 'tram' | 'metro' | 'rail' | 'fret';
const SALLES: [Salle, string][] = [['rail', tr`Trains`], ['tram', tr`Trams`], ['metro', tr`Métros`], ['fret', tr`Fret`]], salle = (t: TrainType): Salle => (t.fret ? 'fret' : t.modes[0]);
const METAUX: [Metal, string][] = [[0, tr`Bronze`], [1, tr`Fer##métal`], [2, tr`Or##métal`]], jourDe = (t: number) => new Date(t).toLocaleDateString(region, { day: 'numeric', month: 'long', year: 'numeric' });
/** Un succès : le plus haut trophée gagné, ce qu'il reste à faire, et ses paliers. En jeu, une jauge montre où on en est. */
function Carte({ q, F, v }: { q: Succes; F: Faits; v: number | null }) {
  const P = q.paliers, eus = P.filter((x) => F[x.id]), haut = eus[eus.length - 1], suite = P.find((x) => !F[x.id]), d = Math.max(0, ...eus.map((x) => F[x.id]));
  return <li class={haut ? 'fait' : ''}><Trophee m={(haut ?? P[0]).m} on={!!haut} s={42} muet={!haut} /><div><b>{q.nom}</b><small>{q.text((suite ?? haut).but)}</small>
    {suite && v !== null && v > 0 && <div class="jauge"><i style={{ width: `${Math.min(1, v / suite.but) * 100}%`, background: 'var(--bleu)' }} /></div>}
    {P.length > 1 && <ol>{P.map((x) => <li key={x.id} class={F[x.id] ? 'eu' : ''}><Trophee m={x.m} on={!!F[x.id]} s={18} />{q.court(x.but)}</li>)}</ol>}{d > 0 && <small>{jourDe(d)}</small>}</div></li>;
}
export function Musee({ close, liv = null, sim }: { close: () => void; liv?: Livery | null; sim?: Sim }) {
  const [P] = useState(palmares), [F] = useState(obtenus), [vue, setVue] = useState<'album' | 'succes'>('album'), [s, setS] = useState<Salle>('rail'), ok = (t: TrainType) => (P.trains[t.id]?.km ?? 0) > 1, L = TRAINS.filter((t) => salle(t) === s), [on, setOn] = useState(''), T = L.find((t) => t.id === on) ?? L.find(ok) ?? L[0], R = ok(T) ? P.trains[T.id] : null, n = TRAINS.filter(ok).length, nT = TROPHEES.filter((q) => F[q.id]).length;
  return <div class="voile" onClick={(e) => e.target === e.currentTarget && close()}><section class="fiche catalogue musee"><Head kicker={tr`${n} sur ${TRAINS.length} modèles déjà exposés, ${nT} trophées sur ${TROPHEES.length}`} close={close}><h2>{tr`Musée`}</h2></Head>
    <div class="entete"><Seg label={tr`Musée`} v={vue} o={[['album', tr`Album`], ['succes', tr`Succès`]]} set={setVue} />{vue === 'album' && <Seg label={tr`Salle`} v={s} o={SALLES.map(([k, t]) => [k, `${t} ${TRAINS.filter((q) => salle(q) === k && ok(q)).length}/${TRAINS.filter((q) => salle(q) === k).length}`] as [Salle, string])} set={setS} />}</div>
    {vue === 'album' ? <div class="deux"><nav><ul>{L.map((t) => { const r = P.trains[t.id]; return <li key={t.id}><button class={`${t.id === T.id ? 'on' : ''}${ok(t) ? '' : ' ombre'}`} aria-pressed={t.id === T.id} onClick={() => setOn(t.id)}><Portrait t={t} liv={ok(t) ? liv : null} w={372} h={44} /><b>{t.name}</b><span>{ok(t) ? `${nf(r.km)} km` : tr`jamais roulé`}</span></button></li>; })}</ul></nav>
      <article key={T.id} class={R ? '' : 'ombre'}><Hero t={T} liv={R ? liv : null} w={590} h={330} /><Portrait t={T} liv={R ? liv : null} w={590} h={62} /><h3>{T.name}</h3><small>{T.maker}</small><p>{T.desc}.</p>
        {R ? <div class="stats"><Stat l={tr`Distance parcourue`} v={`${nf(R.km)} km`} /><Stat l={T.fret ? tr`Marchandises` : tr`Voyageurs transportés`} v={T.fret ? tr`${nf(R.pax)} tonnes` : nf(R.pax)} /><Stat l={tr`Vitesse record`} v={tr`${nf(R.v)} km/h sur ${T.v}`} /><Stat l={tr`Plus grand parc`} v={pl(R.n, tr`rame`, tr`rames`)} /></div> : <p class="conseil">{tr`Fais rouler ce modèle dans n’importe quelle partie pour l’exposer ici, avec ses records.`}</p>}</article></div>
      : <div class="trophees"><div class="palmares">{METAUX.map(([m, nom]) => { const T = TROPHEES.filter((q) => q.m === m); return <p key={m}><Trophee m={m} s={40} muet /><b>{T.filter((q) => F[q.id]).length} / {T.length}</b><span>{nom}</span></p>; })}</div>
        {THEMES.map((t) => <section key={t}><h3>{t}</h3><ul>{SUCCES.filter((q) => q.theme === t).map((q) => <Carte key={q.id} q={q} F={F} v={sim ? q.val(sim, P) : null} />)}</ul></section>)}</div>}</section></div>;
}
