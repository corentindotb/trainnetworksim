// Fret : fiche d'un site industriel, d'un terminal, et marchandises transportées par une ligne.
import { PC, minuscule, tr, trx } from '../core/langue';
import { GOODS, STATION, TRAIN, type Good } from '../core/catalog';
import { shut } from '../core/chantier';
import { haul, KIND, type Flow } from '../core/fret';
import { MONTH, type Line, type Train } from '../core/sim';
import { useState } from 'preact/hooks';
import type { Game } from './game';
import { eur, Head, Name, nf, pl, Seg, Stat, Step } from './parts';
import { Site as Works } from './travaux';
import { ecrit, touche } from './touches';

export const Puce = ({ k }: { k: Good }) => <i class="puce" style={{ background: GOODS[k].col }} />;
const served = (f: Flow) => Math.min(1, f.prev / Math.max(1, f.t * f.k));
/** Tableau de flux ; `at` : site d'où l'on regarde (l'autre bout est affiché), sinon les deux noms. */
export function Flows({ g, L: all, at }: { g: Game; L: Flow[]; at?: number }) {
  const [open, set] = useState(false), S = [...all].sort((a, b) => b.t * b.k - a.t * a.k), L = open || S.length < 8 ? S : S.slice(0, 6), s = g.sim, nm = (i: number) => <button class="lien" onClick={() => g.select({ t: 'site', id: i }, true)}>{s.sites[i].name}</button>;
  return <><table class="tab flux"><thead><tr><th>{at === undefined ? tr`Flux` : tr`Avec`}</th><th>{tr`Tonnes / j`}</th><th>{tr`En attente`}</th><th>{tr`Livré`}</th></tr></thead><tbody>{L.map((f, i) => <tr key={i}><td><Puce k={f.g} />{at === undefined ? <><span class="vers">{tr`vers`}</span> {nm(f.b)}</> : nm(f.a === at ? f.b : f.a)}<small>{GOODS[f.g].label}{at !== undefined && !s.terminals(f.a === at ? f.b : f.a).length && tr`, à relier`}</small></td><td>{nf(f.t * f.k)}</td><td>{s.terminals(f.a).length ? `${nf(f.stock)} t` : '–'}</td><td class={f.prev && served(f) < 0.5 ? 'bad' : ''}>{f.prev ? `${nf(served(f) * 100)}${PC}` : tr`rien`}</td></tr>)}</tbody></table>{L.length < S.length && <button class="lien" onClick={() => set(true)}>{tr`Voir les ${S.length - L.length} autres`}</button>}</>;
}
const worth = (g: Game, L: Flow[]) => L.reduce((a, f) => { const A = g.sim.sites[f.a], B = g.sim.sites[f.b]; return a + f.t * f.k * haul(f.g, Math.hypot(A.x - B.x, A.y - B.y)) * MONTH; }, 0);
export function SitePanel({ g, id }: { g: Game; id: number }) {
  const s = g.sim, q = s.sites[id]; if (!q) return null; const T = s.terminals(id), out = s.cargo.filter((f) => f.a === id), inn = s.cargo.filter((f) => f.b === id), all = [...out, ...inn];
  return <section class="fiche large"><Head kicker={`${KIND[q.kind].label}, ${nf(q.ha)} ha`} close={() => g.select(null)}><h2>{q.name}</h2></Head>
    {T.length ? <ul class="liste">{T.map((t) => <li key={t.id}><button onClick={() => g.select({ t: 'station', id: t.id }, true)}>{t.name}</button></li>)}</ul> : <div class="alerte"><p>{tr`Pas encore relié au rail. Construis un terminal de fret à côté du site, puis fais-y venir une ligne.`}</p><footer><button class="ok" onClick={() => { g.setTool('station'); g.station = { mode: 'rail', platforms: 2, len: 400, fret: true }; g.cam.goto(q.x, q.y, Math.max(g.cam.k, 0.14)); g.emit(); }}>{tr`Construire un terminal`}</button></footer></div>}
    <div class="stats"><Stat l={tr`Trafic possible`} v={tr`${nf(all.reduce((a, f) => a + f.t * f.k, 0))} t / jour`} /><Stat l={tr`Recettes possibles`} v={tr`${eur(worth(g, all))} / mois`} /></div>
    {out.length > 0 && <><h3>{tr`Expédie`}</h3><Flows g={g} L={out} at={id} /></>}{inn.length > 0 && <><h3>{tr`Reçoit`}</h3><Flows g={g} L={inn} at={id} /></>}{!all.length && <p class="note">{tr`Ce site n’a pas de partenaire assez éloigné dans la région.`}</p>}<p class="note">{tr`Un flux livré à plus de 75 % grandit de mois en mois ; délaissé, il fond.`}</p></section>;
}
export function TerminalPanel({ g, id }: { g: Game; id: number }) {
  const s = g.sim, q = s.net.stations.get(id)!, S = s.sites[q.site!], ls = [...s.lines.values()].filter((l) => l.stops.includes(id)), L = s.cargo.filter((f) => f.a === S.id || f.b === S.id), up = (p: number, l: number) => { const e = s.upgradeStation(id, p, l); if (e) g.toast(e, true); g.emit(); };
  return <section class="fiche large"><Head kicker={tr`Terminal de fret, ${pl(q.platforms, tr`voie`, tr`voies`)}`} close={() => g.select(null)}><Name label={tr`Nom du terminal`} v={q.name} set={(n) => { s.rename(id, n); g.emit(); }} /></Head>
    {q.wip && <Works g={g} w={q.wip} />}<button class="amel" onClick={() => g.select({ t: 'site', id: S.id })}><b>{S.name}</b><span>{tr`${KIND[S.kind].label}, ${nf(S.ha)} ha`}</span><i>{tr`voir`}</i></button>
    {L.length > 0 && !shut(q) && <Flows g={g} L={L} at={S.id} />}
    <div class="ligne"><span>{tr`Voies`}</span><Step label={tr`voies`} v={q.platforms} min={1} max={12} set={(n) => up(n, q.len)} /><small>{tr`${eur(s.net_(((s.platCost(id) * q.len) / STATION.rail.len) * 1e6))} la voie`}</small></div><div class="ligne"><span>{tr`Longueur`}</span><Seg label={tr`Longueur des voies`} v={q.len} o={STATION.rail.lens.map((l) => [l, `${l} m`] as [number, string])} set={(l) => up(q.platforms, l)} /></div><p class="note">{tr`Il faut 400 m pour les longs trains électriques, 220 m pour les courts trains diesel.`}</p>
    <button class="amel" onClick={() => { g.gare = id; g.emit(); }}><b>{tr`Plan des voies`}</b><span>{tr`Choisis les voies de chaque ligne`}</span><i>{tr`ouvrir`}</i></button>
    <h3>{tr`Lignes`}</h3>{ls.length ? <ul class="liste">{ls.map((l) => <li key={l.id}><button onClick={() => g.select({ t: 'line', id: l.id })}><i style={{ background: l.color }} />{l.name}</button></li>)}</ul> : <p class="note">{tr`Aucune ligne ne dessert ce terminal.`}</p>}
    <footer><button onClick={() => { g.setTool('line'); g.pickLine(id); }}>{tr`Nouvelle ligne d’ici`}</button><button class="rouge" onClick={() => { s.demolish('station', id); g.select(null); g.toast(tr`Démoli. ${ecrit(touche('annuler'))} pour annuler`, false, 'gravier'); }}>{tr`Démolir`}</button></footer></section>;
}
/** Marchandises d'une ligne de fret, et arrêts : terminaux ou simples garages. */
export function Cargo({ g, l }: { g: Game; l: Line }) {
  const s = g.sim, G = TRAIN[l.type].fret!, L = s.flowsOn(l.stops, G), other = s.flowsOn(l.stops).filter((f) => f.g !== G), best = s.bestFret(l.stops);
  return <><h3>{tr`Marchandises`}</h3>{L.length ? <Flows g={g} L={L} /> : <p class="alerte">{tr`Ces terminaux n’échangent pas ce type de marchandise : ${minuscule(GOODS[G].label)}.`}</p>}
    {other.length > 0 && <p class="conseil">{trx`Aussi à prendre ici : ${[...new Set(other.map((f) => minuscule(GOODS[f.g].label)))].join(', ')}. Il faut une ligne par type de wagon.${!L.length && <> <button class="lien" onClick={() => { const e = s.replace(l, best); g.toast(e ?? tr`Trains remplacés : ${TRAIN[best].name}`, !!e); g.emit(); }}>{tr`Passer à ${TRAIN[best].name}`}</button></>}`}</p>}</>;
}
export const Fretstop = ({ g, l }: { g: Game; l: Line }) => <><h3>{tr`Arrêts`}</h3><ol class="arrets" style={{ '--c': l.color }}>{l.stops.map((q, i) => { const S = g.sim.net.stations.get(q); return <li key={i}><button onClick={() => g.select({ t: 'station', id: q }, true)}>{S?.name ?? tr`Gare supprimée`}{S && S.site === undefined && <small> {tr`garage##fret`}</small>}</button></li>; })}</ol><p class="note">{tr`Ajoute une gare de voyageurs assez longue au parcours pour y garer le train : s’il y a trois voies à quai ou plus, il se laisse doubler avant de repartir.`}</p></>;
export const Loads = ({ g, t }: { g: Game; t: Train }) => (t.load.length ? <ul class="liste chargement-fret">{t.load.map((q, i) => { const f = g.sim.cargo[q.fin]; return f && <li key={i}><Puce k={f.g} />{tr`${nf(q.n)} t pour ${g.sim.sites[f.b].name}`}</li>; })}</ul> : <p class="note">{tr`Wagons vides.`}</p>);
