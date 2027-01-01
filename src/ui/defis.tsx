// Défis et contrats : choix à l'accueil, objectifs en cours de partie, bilan final.
import { mot, tr } from '../core/langue';
import { useState } from 'preact/hooks';
import { demande, etat, rempli, suivi, type Contrat } from '../core/contrats';
import { avance, DEFI, DEFIS, etoiles, intitule, mesure, valeur, type Defi, type Partie } from '../core/defis';
import type { Game } from './game';
import { eur, Head, nf, pl, Stat } from './parts';
import { jouer } from './son';

const KEY = 'grand-reseau.defis';
interface Score { e: number; j: number }
/** Meilleur résultat de chaque défi, toutes parties confondues. */
export const scores = (): Record<string, Score> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
export function noter(p: Partie | null, day: number) { if (!p) return; const e = etoiles(p); if (!e) return; const S = scores(), o = S[p.id], j = Math.max(...p.got.map((g) => g ?? 0)); if (o && (o.e > e || (o.e === e && o.j <= j))) return; S[p.id] = { e, j: j || day }; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* stockage plein : le score se perd, pas la partie */ } }

const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z';
export const Etoiles = ({ n, s = 18 }: { n: number; s?: number }) => <span class="etoiles" role="img" aria-label={tr`${n} étoile${n > 1 ? 's' : ''} sur 3`}>{[0, 1, 2].map((i) => <svg key={i} viewBox="0 0 24 24" width={s} height={s} class={i < n ? 'on' : ''} aria-hidden="true"><path d={STAR} /></svg>)}</span>;
const Etoile = ({ on }: { on: boolean }) => <svg viewBox="0 0 24 24" width="20" height="20" class={`etoile${on ? ' on' : ''}`} aria-label={on ? tr`Étoile gagnée` : tr`Étoile à gagner`} role="img"><path d={STAR} /></svg>;
const ans = (m: number) => (m % 12 ? pl(m, tr`mois`, tr`mois##pl`) : pl(m / 12, tr`an`, tr`ans`));

/** Défis d'une région, sur l'écran d'accueil. */
export function Choix({ region, start, busy }: { region: string; start: (d: Defi) => void; busy: boolean }) {
  const L = DEFIS.filter((q) => q.region === region), S = scores(), [on, set] = useState(L[0]?.id), d = L.find((q) => q.id === on) ?? L[0]; if (!d) return <p>{tr`Pas encore de défi ici.`}</p>;
  return <>{L.length > 1 && <div class="choix-defi" role="group" aria-label={tr`Défis de la région`}>{L.map((q) => <button key={q.id} class={q === d ? 'on' : ''} aria-pressed={q === d} onClick={() => set(q.id)}><b>{q.name}</b><Etoiles n={S[q.id]?.e ?? 0} s={15} /></button>)}</div>}
    <div class="defi"><header><h3>{d.name}</h3><Etoiles n={S[d.id]?.e ?? 0} /></header><p>{d.text}</p><div class="stats"><Stat l={tr`Budget de départ`} v={eur(d.money)} /><Stat l={tr`Échéance`} v={ans(d.mois)} /><Stat l={tr`Réseau`} v={d.real ? tr`réel, sans train` : tr`carte vierge`} /><Stat l={tr`Travaux subventionnés`} v="50 %" /></div>
      <h4>{tr`Une étoile par objectif`}</h4><ol>{d.buts.map((b, i) => <li key={i}><Etoile on={false} />{intitule(b)}</li>)}</ol><p class="conseil">{d.tip}</p></div>
    <footer><button class="ok grand" disabled={busy} onClick={() => start(d)}>{tr`Relever le défi`}</button></footer></>;
}
/** Bouton de la barre du haut : étoiles et temps restant, ou nombre de contrats. */
export function Bouton({ g }: { g: Game }) {
  const s = g.sim, p = s.defi, d = p && DEFI[p.id], C = s.contrats, off = C.filter((c) => c.etat === 'offre').length, on = C.filter((c) => c.etat === 'signe').length; if (!d && !s.opt.contrats && !on) return null;
  return <button onClick={() => g.show('objectifs')} title={tr`Objectifs et contrats`}><small>{d ? tr`Défi` : tr`Contrats`}{off > 0 && <em class="pastille">{off}</em>}</small><b>{d ? <><Etoiles n={etoiles(p!)} s={16} /><i> {p!.fin !== null ? tr`terminé` : `${pl(Math.max(0, d.mois - s.day), tr`mois`, tr`mois##pl`)}`}</i></> : <>{on}<i> {tr`en cours`}</i></>}</b></button>;
}
const Carte = ({ g, c }: { g: Game; c: Contrat }) => {
  const s = g.sim, v = suivi(s, c), go = () => { g.cam.goto(c.x, c.y, Math.max(g.cam.k, 0.06)); g.emit(); }, left = c.fin - s.day, f = c.etat === 'tenu' ? 1 : v === null ? 0 : c.k === 'liaison' ? Math.min(1, Math.max(0.05, 1 - (v - c.n) / c.n)) : Math.min(1, v / c.n);
  return <li class={`contrat ${c.etat}`}><header><button class="lien" onClick={go}><b>{c.who}</b></button><span>{c.etat === 'tenu' ? `+${eur(c.prime)}` : c.etat === 'rate' ? `-${eur(c.peine)}` : tr`prime ${eur(c.prime)}`}</span></header><p>{demande(c)}</p>
    {c.etat === 'offre' ? <><small>{tr`${etat(c, v)}. ${pl(c.mois, tr`mois`, tr`mois##pl`)} pour y arriver, pénalité de ${eur(c.peine)}. Offre valable encore ${pl(left, tr`mois`, tr`mois##pl`)}.`}</small><footer><button class="ok" data-muet onClick={() => { jouer('tampon', { v: 0.9 }); s.repondre(c.id, true); g.emit(); }}>{tr`Signer`}</button><button onClick={() => { s.repondre(c.id, false); g.emit(); }}>{tr`Refuser`}</button></footer></> : c.etat === 'signe' ? <><div class="jauge"><i style={{ width: `${f * 100}%`, background: rempli(s, c) ? '#2f8f5b' : 'var(--bleu)' }} /></div><small>{rempli(s, c) ? tr`${etat(c, v)}, encore ${pl(left, tr`mois`, tr`mois##pl`)}. Objectif atteint, prime versée cette nuit` : tr`${etat(c, v)}, encore ${pl(left, tr`mois`, tr`mois##pl`)}`}</small></> : <small>{c.etat === 'tenu' ? tr`Contrat tenu au mois ${c.fin}` : tr`Contrat manqué au mois ${c.fin}`}</small>}</li>;
};
export function Objectifs({ g }: { g: Game }) {
  const s = g.sim, p = s.defi, d = p && DEFI[p.id], C = s.contrats, of = C.filter((c) => c.etat === 'offre'), on = C.filter((c) => c.etat === 'signe').sort((a, b) => a.fin - b.fin), old = C.filter((c) => c.etat === 'tenu' || c.etat === 'rate').sort((a, b) => b.fin - a.fin);
  return <section class="fiche large"><Head kicker={d ? (p!.fin !== null ? tr`Défi terminé` : tr`Encore ${pl(Math.max(0, d.mois - s.day), tr`mois`, tr`mois##pl`)}`) : mot(g.region.name)} close={() => g.show(null)}><h2>{d ? d.name : tr`Contrats`}</h2></Head>
    {d && <><ol class="buts">{d.buts.map((b, i) => { const got = p!.got[i], v = mesure(s, b); return <li key={i} class={got !== null ? 'fait' : ''}><Etoile on={got !== null} /><div><b>{intitule(b)}</b>{got !== null ? <small>{tr`gagnée au mois ${got}`}</small> : <><div class="jauge"><i style={{ width: `${avance(s, b) * 100}%`, background: 'var(--ambre)' }} /></div><small>{b.k === 'liaison' ? tr`aujourd’hui : ${valeur(b, v)}` : tr`hier : ${valeur(b, v)}`}{b.k === 'ponctualite' && s.hist.length > 0 && tr`, ${nf(s.hist[s.hist.length - 1].pax)} voyageurs`}</small></>}</div></li>; })}</ol><p class="conseil">{d.tip}</p></>}
    {(s.opt.contrats || on.length > 0) && <>{d && <h3>{tr`Contrats`}</h3>}{of.length + on.length === 0 && <p class="note">{s.lines.size ? tr`Aucune proposition pour le moment. Villes et industriels te contactent au fil des mois.` : tr`Villes et industriels te contacteront dès que ta première ligne existera.`}</p>}{on.length > 0 && <ul class="contrats">{on.map((c) => <Carte key={c.id} g={g} c={c} />)}</ul>}{of.length > 0 && <><h3>{tr`Propositions`}</h3><ul class="contrats">{of.map((c) => <Carte key={c.id} g={g} c={c} />)}</ul></>}{old.length > 0 && <><h3>{tr`Passés`}</h3><ul class="contrats">{old.slice(0, 8).map((c) => <Carte key={c.id} g={g} c={c} />)}</ul></>}</>}</section>;
}
export function Bilan({ g, quit }: { g: Game; quit: () => void }) {
  const s = g.sim, p = s.defi!, d = DEFI[p.id], n = etoiles(p), close = () => { p.vu = true; g.emit(); }, best = scores()[d.id];
  return <div class="voile"><section class="fiche pause bilan" aria-label={tr`Bilan du défi`}><Head kicker={d.name}><h2>{[tr`Échéance dépassée`, tr`Pari tenu`, tr`Beau travail`, tr`Sans faute`][n]}</h2></Head><Etoiles n={n} s={54} />
    <ol class="buts">{d.buts.map((b, i) => <li key={i} class={p.got[i] !== null ? 'fait' : ''}><Etoile on={p.got[i] !== null} /><div><b>{intitule(b)}</b><small>{p.got[i] !== null ? tr`gagnée au mois ${p.got[i]}` : tr`à la fin : ${valeur(b, mesure(s, b))}`}</small></div></li>)}</ol>
    <p class="note">{n === 3 ? tr`Terminé en ${pl(p.fin!, tr`mois`, tr`mois##pl`)} sur ${d.mois}.` : tr`${ans(d.mois)} se sont écoulés.`}{best && best.e > n && ` ${tr`Ton record : ${pl(best.e, tr`étoile`, tr`étoiles`)}.`}`}</p><footer><button class="ok" onClick={close}>{tr`Continuer sans objectif`}</button><button onClick={quit}>{tr`Retour au menu`}</button></footer></section></div>;
}
