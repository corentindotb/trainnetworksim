// Fiche d'une ligne : service, arrêts et types de trains, voies suivies, résultats.
import { PC, tr, trx } from '../core/langue';
import { useState } from 'preact/hooks';
import { canCouple, DEPOT, LINE_COLORS, slotsOf, TRAIN, depotMax } from '../core/catalog';
import { MAX_TRACKS } from '../core/network';
import { periode } from '../core/renfort';
import type { Line, Svc } from '../core/sim';
import { Cargo, Fretstop } from './fret';
import type { Game } from './game';
import { eur, Head, hm, I, Icon, mn, Name, nf, Num, pl, Portrait, Seg, Slide, Stat, Step } from './parts';
import { due } from './travaux';

export const punct = (l: Line) => (l.tripsY ? `${nf(100 * Math.max(0, 1 - l.lateY / Math.max(l.tripsY, l.lateY)))}${PC}` : tr`demain`);
export const FQ = [2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 30, 40, 60, 90, 120], near = (v: number, F = FQ) => F.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(F[b] - v) ? i : b), 0);
const FQF = [30, 40, 60, 90, 120, 180, 240, 360, 480, 720, 1440];
const FQG = [30, 40, 60, 90, 120, 180, 240];
const NOMS = [tr`Omnibus`, tr`Express`, tr`Direct`];
const stName = (g: Game, q: number) => g.sim.net.stations.get(q)?.name ?? tr`Gare supprimée`;
type Up = (p: Parameters<Game['sim']['updateLine']>[1]) => void;

/** Arrêts sautés d'office par un nouveau service : on garde le tiers des gares intermédiaires les plus fréquentées. */
function expressSkip(g: Game, l: Line, keep: number): number[] {
  const mid = l.stops.slice(1, -1), w = (q: number) => { const s = g.sim.net.stations.get(q), t = g.sim.stats.get(q); return (t ? t.prev + t.day : 0) + (s?.platforms ?? 0) * 40; }, top = [...mid].sort((a, b) => w(b) - w(a)).slice(0, mid.length > 2 ? Math.max(0, Math.floor(mid.length * keep)) : 0); return mid.filter((q) => !top.includes(q));
}
function Services({ g, l, up }: { g: Game; l: Line; up: Up }) {
  const s = g.sim, N = l.sv.reduce((a, q) => a + q.n, 0), set = (i: number, p: Partial<Svc>) => up({ sv: l.sv.map((q, k) => (k === i ? { ...q, ...p } : q)) }), add = () => { const i = l.sv.length; up({ sv: [...l.sv, { name: NOMS[i], skip: expressSkip(g, l, i > 1 ? 0 : 0.34), n: 1 }] }); };
  const time = (i: number) => { const p = s.pathFor(l.id, 0, i, 1); return p ? p.arr[p.arr.length - 1] / 60 : 0; };
  if (l.sv.length < 2) return <><h3>{tr`Arrêts`}</h3><ol class="arrets" style={{ '--c': l.color }}>{l.stops.map((q, i) => <li key={i}><button onClick={() => g.select({ t: 'station', id: q }, true)}>{stName(g, q)}</button></li>)}</ol>
    {l.stops.length > 2 && <><button class="amel" onClick={add}><b>{tr`Ajouter un service express`}</b><span>{tr`Des trains de la même ligne qui sautent des arrêts`}</span><i>+</i></button></>}</>;
  return <><h3>{tr`Types de trains`}</h3><ul class="services">{l.sv.map((q, i) => <li key={i}><Name label={tr`Nom du service ${i + 1}`} v={q.name} set={(name) => set(i, { name })} /><small>{l.error ? '' : tr`${nf(time(i))} min, un train toutes les ${nf((l.off * N) / Math.max(1, q.n))} min`}</small><label>{tr`${q.n} départ${q.n > 1 ? 's' : ''} sur ${N}`}<Step label={tr`départs ${q.name}`} v={q.n} min={1} max={5} set={(n) => set(i, { n })} /></label>{i > 0 && <button class="x" aria-label={tr`Supprimer ${q.name}`} onClick={() => up({ sv: l.sv.filter((_, k) => k !== i) })}>×</button>}</li>)}</ul>
    {l.sv.length < 3 && <button class="lien" onClick={add}>{tr`Ajouter un autre type de train`}</button>}
    <table class="desserte" style={{ '--c': l.color }}><thead><tr><th>{tr`Arrêts`}</th>{l.sv.map((q, i) => <th key={i} title={q.name}>{q.name}</th>)}</tr></thead><tbody>{l.stops.map((q, k) => { const end = !k || k === l.stops.length - 1; return <tr key={k}><td><button onClick={() => g.select({ t: 'station', id: q }, true)}>{stName(g, q)}</button></td>{l.sv.map((v, i) => { const on = end || !v.skip.includes(q); return <td key={i}><button class={`arret${on ? ' on' : ''}`} disabled={end || !i} aria-pressed={on} aria-label={`${v.name} ${on ? tr`s’arrête à` : tr`passe sans arrêt à`} ${stName(g, q)}`} onClick={() => set(i, { skip: on ? [...v.skip, q] : v.skip.filter((x) => x !== q) })} /></td>; })}</tr>; })}</tbody></table>
    <p class="note">{tr`Clique sur un point pour faire sauter l’arrêt. Un rapide double un omnibus là où il y a 3 voies ou plus, en ligne ou en gare.`}</p></>;
}
function Units({ g, l, up }: { g: Game; l: Line; up: Up }) {
  const s = g.sim, T = TRAIN[l.type], M = s.umMax(l), q = l.stops.map((i) => s.net.stations.get(i)).filter(Boolean).sort((a, b) => a!.len - b!.len)[0]; if (!canCouple(T) || l.error) return null;
  if (M < 2) return <p class="note">{tr`Pour accoupler deux rames, il faut des quais de ${Math.ceil(T.len * 2 + 0.6)} m partout : ${q?.name ?? ''} en a ${q?.len ?? 0}.`}</p>;
  const f = (k: 0 | 1) => <div class="ligne"><span>{k ? tr`Le reste du temps` : tr`Aux heures de pointe`}</span><Step label={k ? tr`rames par train hors pointe` : tr`rames par train en pointe`} v={Math.min(M, l.um[k])} min={1} max={M} set={(n) => up({ um: k ? [l.um[0], n] : [n, l.um[1]] })} /><small>{tr`${nf(T.cap * Math.min(M, l.um[k]))} places`}</small></div>;
  return <><h3>{tr`Rames par train`}</h3>{f(0)}{f(1)}{M < 3 && <p class="note">{tr`Au maximum ${M}, à cause des quais de ${q?.name ?? ''} (${q?.len ?? 0} m).`}</p>}</>;
}
function Tracks({ g, l, up }: { g: Game; l: Line; up: Up }) {
  const s = g.sim, P = s.paths.get(l.id)?.[0]; if (!P) return <p class="note">{tr`Parcours invalide.`}</p>; const at = P.els.filter((e) => e.t === 'p' && !s.net.stations.get(e.key)!.depot).map((e) => e.key), wide = P.legs.some((q) => s.net.edges.get(q.e)!.tracks > 2);
  return <><h3>{tr`En ligne`}</h3><Seg label={tr`Voies suivies`} v={l.voie} o={[['auto', tr`Au mieux`], ['ext', tr`Extérieures`], ['int', tr`Centrales`]]} set={(voie) => up({ voie })} /><p class="note">{wide ? { auto: tr`Les trains rapides et les express prennent les voies du milieu, les autres celles du bord.`, ext: tr`Ces trains restent sur les voies du bord, sauf si elles sont prises.`, int: tr`Ces trains prennent les voies du milieu, sauf si elles sont prises.` }[l.voie] : tr`Ce choix compte à partir de 3 voies. Une section peut en avoir jusqu’à ${MAX_TRACKS} : clique sur une voie pour l’élargir.`}</p>
    <h3>{tr`En gare`}</h3><ul class="voies">{at.map((id, i) => { const S = s.net.stations.get(id)!, q = l.quais[id], nom = (d: 0 | 1) => (q?.[d] ? q[d]!.map((k) => s.trackName(id, k)).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).join(', ') : 'toutes'), end = !i || i === at.length - 1; return <li key={i}><button onClick={() => { g.gare = id; g.emit(); }}><b>{S.name}</b><span>{!P.stops.some((x) => x.st === id) ? tr`sans arrêt, ` : ''}{!q ? tr`toutes les voies` : end || nom(0) === nom(1) ? tr`voie ${nom(0)}` : tr`voies ${nom(0)} et ${nom(1)}`}</span></button></li>; })}</ul><p class="note">{tr`Clique sur une gare pour ouvrir son plan et choisir les voies.`}</p></>;
}
/** Train de nuit : un seul départ par soir et par sens, dont l'heure fait tout. */
function Nuitee({ g, l, up }: { g: Game; l: Line; up: Up }) {
  const s = g.sim, P = s.paths.get(l.id), N = s.nuits.filter((q) => q.line === l.id), h = (x: number) => hm(((x % 86400) + 86400) % 86400);
  return <><h3>{tr`Départ du soir`}</h3><Slide label={tr`Heure`} v={l.start} min={18} max={23} show={(n) => tr`${n} h##heure`} set={(start) => up({ start, end: start + 1 })} />
    {P && <table class="nuit"><tbody>{([0, 1] as const).map((d) => { const p = P[d], n = N.filter((q) => q.dir === d).reduce((a, q) => a + q.n, 0), t0 = l.start * 3600 + l.min[d] * 60, fin = t0 + p.arr[p.arr.length - 1], tot = (fin % 86400) / 3600 < 6; return <tr key={d}><td>{stName(g, l.stops[d ? l.stops.length - 1 : 0])}</td><td>{h(t0)}</td><td>→ {h(fin)}{tot && <em class="bad"> {tr`trop tôt`}</em>}</td><td>{tr`${nf(n)} voy.`}</td></tr>; })}</tbody></table>}
    <p class="note">{tr`Un train par soir dans chaque sens. On le prend entre 20 h et minuit, et on veut arriver entre 6 h et 9 h 30 : règle l’heure, ou ajoute des arrêts.`}</p></>;
}
const TABS = [['service', tr`Service`], ['arrets', tr`Arrêts`], ['voies', tr`Voies`], ['comptes', tr`Résultats`]] as const;
export function LinePanel({ g, id }: { g: Game; id: number }) {
  const [sure, setSure] = useState(false), s = g.sim, l = s.lines.get(id); if (!l) return null; const tab = g.tab, F = TRAIN[l.type].fret ? FQF : g.region.grand ? FQG : FQ;
  const T = TRAIN[l.type], need = s.needed(l), up: Up = (p) => { s.updateLine(l, p); g.emit(); }, cyc = s.cycle(l), D = l.dep ? s.net.stations.get(l.dep) : null, U = D && s.depotUse(D.id), buy = (n: number) => { const e = s.setFleet(l, n); if (e) g.toast(e, true); g.emit(); }, miss = need - l.fleet, lack = U ? Math.max(0, miss) * slotsOf(T) - U.free : 0;
  const others = [...s.net.stations.values()].filter((q) => q.depot && T.modes.includes(q.mode));
  return <section class="fiche"><Head kicker={tr`${l.stops.length} arrêts, ${cyc ? tr`${nf(cyc / 60)} min aller-retour` : tr`parcours invalide`}`} close={() => g.select(null)}><Name label={tr`Nom de la ligne`} v={l.name} set={(n) => up({ name: n })} /></Head>
    {l.error && <p class="alerte">{l.error}</p>}{!l.error && l.soon > 0 && <p class="conseil">{l.shut ? tr`Ouverture ${due(g, l.soon)}, à la fin des travaux.` : tr`En attendant la fin des travaux, ${due(g, l.soon)}, la ligne va de ${stName(g, l.eff[0])} à ${stName(g, l.eff[l.eff.length - 1])}.`}</p>}
    {s.events.filter((e) => e.plus?.some((q) => q.id === id)).map((e) => { const [a, b] = periode(e); return <button key={e.id} class="amel" onClick={() => { g.evt = e.id; g.panel = 'events'; g.emit(); }}><b>{tr`Renforcée de ${hm(a)} à ${hm(b)}`}</b><span>{e.title}</span></button>; })}
    {!l.error && !D && <div class="alerte"><p>{tr`Il faut un dépôt relié à la ligne : les rames en sortent le matin et y rentrent le soir.`}</p><footer><button class="ok" onClick={() => g.autoDepot(id)}>{tr`Le placer pour moi`}</button><button onClick={() => { g.depot.mode = s.net.stations.get(l.stops[0])?.mode ?? 'rail'; g.setTool('depot'); }}>{tr`Choisir l’endroit`}</button></footer></div>}
    {!l.error && D && lack > 0 && <div class="alerte"><p>{tr`${D.name} est trop petit : il manque ${pl(lack, tr`place`, tr`places`)} pour toutes les rames.`}</p><footer>{U!.slots + lack <= depotMax(g.region.grand) && <button class="ok" onClick={() => { const e = s.upgradeDepot(D.id, U!.slots + lack, D.bays ?? 0); if (e) g.toast(e, true); g.emit(); }}>{tr`Agrandir (${eur(s.net_(lack * DEPOT[D.mode].slot * 1e6))})`}</button>}<button onClick={() => g.autoDepot(id)}>{tr`Construire un autre dépôt`}</button></footer></div>}
    {!l.error && D && !l.fleet && <p class="conseil">{tr`Achète des rames pour ouvrir la ligne : il en faut ${need} pour tenir ces fréquences.`}</p>}{!l.error && D && l.fleet > 0 && miss > 0 && <p class="conseil">{tr`Il manque ${pl(miss, tr`rame`, tr`rames`)} pour tenir la fréquence prévue.`}</p>}
    <div class="couleurs" role="group" aria-label={tr`Couleur`}>{LINE_COLORS.map((c) => <button key={c} aria-label={tr`Couleur ${c}`} aria-pressed={c === l.color} class={c === l.color ? 'on' : ''} style={{ background: c }} onClick={() => up({ color: c })} />)}</div>
    <nav class="tabs" role="tablist">{TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => { g.tab = k; g.emit(); }}>{t}</button>)}</nav>
    {tab === 'service' && <><button class="modele" onClick={() => g.catalogue(id)}><Portrait t={T} liv={s.livery(l)} w={300} h={48} /><b>{T.name}</b><i>{tr`Changer`}</i><span>{tr`${T.v} km/h, ${T.len} m, ${T.fret ? tr`${nf(T.cap)} tonnes` : tr`${T.cap} voyageurs`}`}</span></button><button class="lien" onClick={() => { g.liv = id; g.emit(); }}>{l.liv ? tr`Modifier la livrée de la ligne` : tr`Donner une livrée à la ligne`}</button>
      <div class="ligne"><span>{tr`Rames`}</span><Step label={tr`rames`} v={l.fleet} min={0} max={99} set={buy} />{miss > 0 && D && lack <= 0 && <button class="ok petit" onClick={() => buy(need)}>{tr`Acheter ${miss} (${eur(miss * T.price * 1e6)})`}</button>}</div>
      {D && <div class="ligne"><span>{tr`Dépôt`}</span>{others.length > 1 ? <select aria-label={tr`Dépôt de la ligne`} value={l.dep} onChange={(e) => { up({ depot: +e.currentTarget.value }); if (l.dep !== +e.currentTarget.value) g.toast(tr`Ce dépôt n’est pas relié à la ligne`, true); }}>{others.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</select> : <button class="lien" onClick={() => g.select({ t: 'station', id: D.id }, true)}>{D.name}</button>}<small class={U!.free < 0 ? 'bad' : ''}>{tr`${U!.used} / ${U!.slots} places`}</small></div>}
      {T.nuit ? <Nuitee g={g} l={l} up={up} /> : <><h3>{tr`Un train toutes les…`}</h3>{([['peak', tr`Pointe`], ['off', tr`Creuse`], ['eve', tr`Soir, matin`]] as const).map(([k, t]) => <Slide key={k} label={t} v={near(l[k], F)} min={0} max={F.length - 1} show={(i) => (F[i] > 90 ? `${F[i] / 60} h` : tr`${F[i]} min`)} set={(i) => up({ [k]: F[i] })} />)}
      <div class="ligne">{trx`Service de ${<Num label={tr`Heure de début`} v={l.start} min={0} max={23} set={(n) => up({ start: n })} />} h à ${<Num label={tr`Heure de fin`} v={l.end} min={1} max={24} set={(n) => up({ end: n })} />} h`}</div></>}
      {s.opt.horaires && !T.nuit && <><h3>{tr`Minutes de départ`}</h3>{([0, 1] as const).map((d) => <div class="ligne" key={d}><span class="gare">{stName(g, l.stops[d ? l.stops.length - 1 : 0])}</span>{trx`h + ${<Num label={tr`Minute de départ, ${d ? tr`retour` : tr`aller`}`} v={l.min[d]} min={0} max={59} set={(n) => up({ min: d ? [l.min[0], n] : [n, l.min[1]] })} />} min`}</div>)}{s.bestMin(l) !== l.min[1] && <button class="lien" onClick={() => up({ min: [l.min[0], s.bestMin(l)] })}>{tr`Caler le retour à h + ${s.bestMin(l)} : attente la plus courte au terminus`}</button>}</>}
      <Units g={g} l={l} up={up} />{T.fret && <Cargo g={g} l={l} />}</>}
    {tab === 'arrets' && <>{T.fret ? <Fretstop g={g} l={l} /> : <Services g={g} l={l} up={up} />}<button onClick={() => g.editLine(id)}>{tr`Modifier le parcours`}</button></>}
    {tab === 'voies' && <Tracks g={g} l={l} up={up} />}
    {tab === 'comptes' && <><h3>{tr`Hier`}</h3><div class="stats"><Stat l={T.fret ? tr`Tonnes livrées` : tr`Voyageurs`} v={l.tripsY ? nf(l.paxY) : tr`demain`} /><Stat l={tr`Ponctualité`} v={punct(l)} /><Stat l={tr`Recettes`} v={l.tripsY ? eur(l.revY) : tr`demain`} /><Stat l={tr`Dépenses`} v={l.tripsY ? eur(l.costY) : tr`demain`} /><Stat l={tr`Remplissage moyen`} v={`${nf(l.load * 100)}${PC}`} bad={l.load > 0.9} /><Stat l={tr`Retard moyen`} v={mn(l.delay)} bad={l.delay > 300} /></div>
      {!T.fret && <><h3>{tr`Prix sur cette ligne`}</h3><Slide label={tr`Tarif`} v={l.tar} min={0} max={2} step={0.05} show={(n) => (n === 0 ? tr`gratuit` : `${nf(n * 100)}${PC}`)} set={(tar) => up({ tar })} /><p class="note">{tr`Par rapport aux tarifs du réseau. Plus cher, la ligne rapporte plus par voyageur mais en attire moins.`}</p><button class="lien" onClick={() => g.show('tarifs')}>{tr`Tarifs du réseau`}</button></>}</>}
    <footer><button disabled={!!l.error} onClick={() => { g.graph = id; g.emit(); }}><Icon d={I.graph} s={16} />{tr`Graphique de circulation`}</button><button onClick={() => up({ active: !l.active })}>{l.active ? tr`Suspendre` : tr`Reprendre`}</button><button class="rouge" onClick={() => { if (!sure) return setSure(true); s.removeLine(id); g.select(null); }}>{sure ? tr`Confirmer` : tr`Supprimer`}</button></footer></section>;
}
