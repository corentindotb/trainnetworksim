// Écrans de la carrière : compagnie et régions à l'accueil, étapes et licences en cours de partie.
import { minuscule, mot, tr, trx } from '../core/langue';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { bloque, CONTRATS_MAX, acheter, etapesDe, etoilesDe, gagnees, LICENCE, LICENCES, parContrats, prixRegion, rang, solde, type Compagnie } from '../core/carriere';
import { TRAIN, type Livery } from '../core/catalog';
import type { Region } from '../core/region';
import { Astre, compagnie, Cout, creer, dissoudre, modifier } from './compagnie';
import { PRESETS } from './fleet';
import type { Game } from './game';
import { store, type RegionMeta, type SaveMeta } from './io';
import { eur, Head, nf, pl, Portrait, Seg } from './parts';
import { Trophee } from './trophee';

/** Étoiles possibles dans une région. */
const maxi = 8 + CONTRATS_MAX;
const Reserve = ({ c }: { c: Compagnie }) => <span class="reserve"><Astre s={18} />{trx`${<b>{solde(c)}</b>} à dépenser`}</span>;

/** Licences : acquises, à portée, ou encore fermées. */
function Licences({ c, done }: { c: Compagnie; done: (c: Compagnie) => void }) {
  return <ul class="licences">{LICENCES.map((l) => { const on = c.lic.includes(l.id), non = on ? null : bloque(c, { licence: l.id }); return <li key={l.id} class={on ? 'acquise' : non ? 'fermee' : ''}>
    <div><b>{l.nom}</b><p>{l.text}</p>{l.trains.length > 0 && <div class="vitrine">{l.trains.slice(0, 2).map((t) => <Portrait key={t} t={TRAIN[t]} liv={c.liv} w={176} h={24} />)}</div>}</div>
    {on ? <em>{tr`acquise`}</em> : <span><Cout n={l.prix} /><button class={non ? '' : 'ok'} disabled={!!non} title={non ?? undefined} onClick={() => { const n = modifier((q) => acheter(q, { licence: l.id })); if (n) done(n); }}>{tr`Acquérir`}</button>{non && <small>{non}</small>}</span>}</li>; })}</ul>;
}
const Rang = ({ c }: { c: Compagnie }) => { const r = rang(c), n = gagnees(c); return <div class="rang"><b>{r.nom}</b><small>{pl(n, tr`étoile gagnée`, tr`étoiles gagnées`)}{r.suite && tr`, encore ${r.suite[0] - n} pour devenir « ${r.suite[1]} »`}</small></div>; };

// ───────── Accueil ─────────
/** Colonne de gauche : la compagnie et ses régions. */
export function Regions({ regs, id, set, c, licences, outils }: { regs: RegionMeta[]; id: string; set: (id: string) => void; c: Compagnie | null; licences: () => void; outils: ComponentChildren }) {
  return <>{c ? <div class="cie"><b>{c.nom}</b><Rang c={c} /><button onClick={licences}>{tr`Licences`} <Reserve c={c} /></button>{outils}</div> : <><p class="note">{tr`Une petite ligne, un seul modèle de train. Les étoiles gagnées ouvrent du matériel, des voies plus rapides et de nouvelles régions.`}</p>{outils}</>}
    <ol class="plan-ligne">{regs.filter((m) => c || m.id !== 'france').map((m, i) => { const f = c?.fiefs[m.id]; return <li key={m.id} class={m.id === id ? 'on' : ''} style={{ '--i': i }}><button aria-pressed={m.id === id} onClick={() => set(m.id)}><b>{mot(m.name)}</b><span>{f ? <em class="total">★ {etoilesDe(f)} / {maxi}</em> : c ? `${prixRegion(c, m.id)} ★` : mot(m.area)}</span></button></li>; })}</ol></>;
}
/** Nom et couleurs en cours de saisie : ils survivent au choix d'une autre région, qui recrée le volet. */
const brouillon: { nom: string; liv: Livery | null } = { nom: '', liv: null };
/** Volet de droite : fonder la compagnie, ouvrir une région, ou reprendre la partie. */
export function Depart({ r, c, save, set, busy, start, load }: { r: Region | null; c: Compagnie | null; save?: SaveMeta; set: (c: Compagnie | null) => void; busy: boolean; start: (r: Region, c: Compagnie) => void; load: (m: SaveMeta) => void }) {
  const [nom, setNom] = useState(brouillon.nom), [liv, setLiv] = useState<Livery | null>(brouillon.liv), [sur, setSur] = useState<'' | 'region' | 'compagnie'>(''), f = r && c?.fiefs[r.id]; useEffect(() => setSur(''), [r?.id]); brouillon.nom = nom; brouillon.liv = liv; if (!r) return <p>{tr`Chargement…`}</p>;
  const E = etapesDe(r), Liste = <ol class="buts serre">{E.map((e) => <li key={e.id} class={f?.etapes.includes(e.id) ? 'fait' : ''}><Astre on={!!f?.etapes.includes(e.id)} /><div><b>{e.text}</b><small>{tr`prime de ${eur(e.prime)}`}</small></div></li>)}<li><Astre on={!!f && parContrats(f.contrats) > 0} /><div><b>{tr`Une étoile pour deux contrats tenus`}</b><small>{tr`${f ? tr`${f.contrats} tenus, ` : ''}${CONTRATS_MAX} étoiles au plus`}</small></div></li></ol>;
  if (!c) return <><label class="champ"><b>{tr`Nom de la compagnie`}</b><input maxLength={28} placeholder={tr`Ma compagnie`} value={nom} onInput={(e) => setNom(e.currentTarget.value)} /></label>
    <fieldset><legend>{tr`Couleurs des trains`}</legend><Portrait t={TRAIN.diesel} liv={liv} w={320} h={54} /><div class="modeles court"><button class={liv ? '' : 'on'} onClick={() => setLiv(null)}><i style={{ background: 'linear-gradient(#8d9499 0 18%,#eceff0 18% 62%,#3f74a8 62% 78%,#eceff0 78%)' }} />{tr`D’origine`}</button>{PRESETS.map(([n, q]) => <button key={n} title={n} class={liv === q ? 'on' : ''} onClick={() => setLiv(q)}><i style={{ background: `linear-gradient(${q.roof} 0 18%,${q.body} 18% 62%,${q.band} 62% 78%,${q.body} 78%)` }} />{n}</button>)}</div></fieldset>
    <p class="note">{tr`${mot(r.name)} sera ta première région. Choisis-en une autre à gauche si tu préfères.`}</p><footer><button class="ok grand" disabled={busy} onClick={() => { const n = creer(nom, liv, r.id); brouillon.nom = ''; brouillon.liv = null; set(n); start(r, n); }}>{tr`Fonder la compagnie`}</button></footer></>;
  const non = bloque(c, { region: r.id }), neuf = () => start(r, c);
  return <>{f ? <p>{save ? tr`Jour ${save.day + 1}, ${pl(save.lines, tr`ligne`, tr`lignes`)}, ${eur(save.money)} en caisse.` : f.jour ? tr`La compagnie n’y exploite plus rien. Tes étoiles restent acquises.` : tr`Une petite ligne t’attend, avec son dépôt et ses premiers trains.`}</p> : <p>{tr`Une nouvelle petite ligne, un budget de départ, et ${maxi} étoiles à gagner.`}</p>}{Liste}
    {sur === 'region' && <p class="alerte">{tr`La partie en cours à ${mot(r.name)} sera effacée. Étoiles et licences restent.`}</p>}{sur === 'compagnie' && <p class="alerte">{tr`${c.nom}, ses étoiles, ses licences et toutes ses parties seront effacées.`}</p>}
    <div class="ligne discret">{save && sur !== 'compagnie' && <button class="lien" onClick={async () => { if (sur !== 'region') return setSur('region'); await store.remove(save.id); neuf(); }}>{sur === 'region' ? tr`Effacer et recommencer` : tr`Recommencer cette région`}</button>}{sur !== 'region' && <button class="lien" onClick={async () => { if (sur !== 'compagnie') return setSur('compagnie'); for (const k of Object.keys(c.fiefs)) await store.remove(`c-${k}`).catch(() => 0); dissoudre(); set(null); }}>{sur === 'compagnie' ? tr`Tout effacer` : tr`Dissoudre la compagnie`}</button>}{sur && <button class="lien" onClick={() => setSur('')}>{tr`Garder`}</button>}</div>
    <footer>{f ? <button class="ok grand" disabled={busy} onClick={() => (save ? load(save) : neuf())}>{save ? tr`Reprendre` : tr`Commencer`}</button> : <button class="ok grand" disabled={busy || !!non} onClick={() => { const n = modifier((q) => acheter(q, { region: r.id })); set(n); }}>{non ?? <>{tr`S’installer ici pour`} <Cout n={prixRegion(c, r.id)} /></>}</button>}</footer></>;
}
export const VoletLicences = ({ c, set, close }: { c: Compagnie; set: (c: Compagnie) => void; close: () => void }) => <div class="voile" onClick={(e) => e.target === e.currentTarget && close()}><section class="fiche volet"><Head kicker={c.nom} close={close}><h2>{tr`Licences`}</h2></Head><div class="entete"><Rang c={c} /><Reserve c={c} /></div><Licences c={c} done={set} /></section></div>;

// ───────── En cours de partie ─────────
export function BoutonCarriere({ g }: { g: Game }) { const c = compagnie(), k = g.sim.car!, n = k.etapes.length + parContrats(g.sim.carnet.contrats), d = c ? solde(c) : 0; return <button onClick={() => g.show('carriere')} title={tr`Étapes et licences de la compagnie`}><small>{tr`Carrière`}{d > 0 && <em class="pastille">{d}</em>}</small><b class="astres"><Astre s={16} />{n}<i> / {maxi}</i></b></button>; }
export function PanneauCarriere({ g }: { g: Game }) {
  const s = g.sim, k = s.car, [tab, setTab] = useState<'etapes' | 'licences'>('etapes'), [c, setC] = useState(compagnie); useEffect(() => setC(compagnie()), [s.day, k?.etapes.length]); if (!k || !c) return null; const n = s.carnet.contrats;
  return <section class="fiche large"><Head kicker={`${c.nom}, ${minuscule(rang(c).nom)}`} close={() => g.show(null)}><h2>{tr`Carrière`}</h2></Head><div class="entete"><Seg label={tr`Carrière`} v={tab} o={[['etapes', tr`Étapes`], ['licences', tr`Licences`]]} set={setTab} /><Reserve c={c} /></div>
    {tab === 'etapes' ? <><ol class="buts">{etapesDe(g.region).map((e) => { const ok = k.etapes.includes(e.id), v = ok ? e.but : e.val(s); return <li key={e.id} class={ok ? 'fait' : ''}><Astre on={ok} /><div><b>{e.text}</b>{ok ? <small>{tr`franchie, prime de ${eur(e.prime)} versée`}</small> : <><div class="jauge"><i style={{ width: `${Math.max(0, Math.min(1, v / e.but)) * 100}%`, background: 'var(--ambre)' }} /></div><small>{tr`hier : ${e.dit(v)}, prime de ${eur(e.prime)}`}</small></>}</div></li>; })}
      <li class={parContrats(n) >= CONTRATS_MAX ? 'fait' : ''}><Astre on={parContrats(n) > 0} /><div><b>{tr`Deux contrats tenus, une étoile`}</b><div class="jauge"><i style={{ width: `${Math.min(1, n / (2 * CONTRATS_MAX)) * 100}%`, background: 'var(--ambre)' }} /></div><small>{tr`${pl(n, tr`contrat tenu`, tr`contrats tenus`)}, ${pl(parContrats(n), tr`étoile`, tr`étoiles`)} sur ${CONTRATS_MAX}.`} <button class="lien" onClick={() => g.show('objectifs')}>{tr`Voir les contrats`}</button></small></div></li></ol>
      <p class="conseil">{tr`Reprendre une voie ou une gare qui existe déjà coûte cinq fois moins cher que du neuf : maintiens Ctrl pendant le tracé, et pose la gare à son vrai emplacement.`}</p></>
      : <Licences c={c} done={(q) => { const neuve = q.lic.filter((x) => !k.lic.includes(x)); k.lic = [...q.lic]; setC(q); if (neuve.length) g.toast(tr`Licence acquise : ${neuve.map((x) => LICENCE[x].nom).join(', ')}`); g.emit(); }} />}</section>;
}
/** Étoile ou succès obtenu : un bandeau de quelques secondes, l'un après l'autre. */
export function Annonce({ g }: { g: Game }) {
  const a = g.gains[0], next = () => { if (g.gains[0] === a) g.gains.shift(); g.emit(); }; useEffect(() => { if (!a) return; const t = setTimeout(next, g.gains.length > 2 ? 3000 : 6000); return () => clearTimeout(t); }, [a]);
  return a ? <button class="annonce" key={a.titre + a.text} onClick={next} aria-live="polite">{a.metal === undefined ? <Astre s={46} /> : <Trophee m={a.metal} s={52} />}<span><small>{a.titre}</small><b>{a.text}</b>{a.detail && <small>{a.detail}</small>}</span>{g.gains.length > 1 && <i>+{nf(g.gains.length - 1)}</i>}</button> : null;
}
