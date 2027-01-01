// Choix d'une carte d'analyse et légende.
import { tr } from '../core/langue';
import type { Carte } from '../core/analyse';
import type { Game } from './game';
import { nf } from './parts';
import { RAMPS, STATES, teinteEtat } from './teintes';

const CARTES: [Carte, string, string][] = [['flux', tr`Voyageurs`, tr`Voyageurs par jour sur chaque section`], ['charge', tr`Saturation`, tr`Trains prévus en pointe, comparés à ce que la voie peut écouler`], ['desserte', tr`Desserte##carte`, tr`Part des trajets faits en transport en commun, par quartier`], ['voiture', tr`Voitures`, tr`Les plus gros trajets encore faits en voiture`]];
export function Cartes({ g }: { g: Game }) {
  const c = g.carte, q = CARTES.find((x) => x[0] === c), M = g.scale;
  return <div class="cartes">{q && <div class="cle"><b>{q[2]}</b>{c === 'charge' ? <ul>{STATES.map(([, , t], i) => <li key={t}><i style={{ background: teinteEtat(i) }} />{t}</li>)}</ul> : !M ? <p>{c === 'flux' ? tr`Fais rouler des trains pour voir les flux.` : tr`Rien à montrer pour l’instant.`}</p> : <div class="rampe"><i style={{ background: `linear-gradient(90deg,${RAMPS[c!].join(',')})` }} /><span>{c === 'desserte' ? '0 %' : nf(M[0])}</span><span>{c === 'desserte' ? tr`${nf(M[1] * 100)} % et plus` : nf(M[1])}</span></div>}{c === 'desserte' && <ul><li><i class="hors" />{tr`hors de portée d’une gare desservie`}</li></ul>}</div>}
    <div class="seg" role="group" aria-label={tr`Cartes d’analyse`}>{CARTES.map(([k, t]) => <button key={k} class={c === k ? 'on' : ''} aria-pressed={c === k} onClick={() => { g.carte = c === k ? null : k; g.tip = null; g.emit(); }}>{t}</button>)}</div></div>;
}
