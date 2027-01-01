// À bord : la vue en trois dimensions ou la carte, l'afficheur des voyageurs, et tout ce qui entoure la conduite.
import { tr, trx } from '../core/langue';
import { useEffect, useRef, useState } from 'preact/hooks';
import { bilan, NIVEAUX, type Conduite } from '../core/conduite';
import { foule } from '../core/gares';
import { stopFront, type Path } from '../core/routing';
import type { Train } from '../core/sim';
import { TRAIN } from '../core/catalog';
import { ALLURES, type Game } from './game';
import { loin } from './consigne';
import { cadran, ligne, type Geste } from './monde/instruments';
import { CAMERAS, GESTES } from './monde/poste';
import { Abandon, Etapes, Fin } from './ecole';
import { setSetting, settings } from './settings';
import { ecrit, K, touche } from './touches';
import { hm, mn, nf, Portrait } from './parts';

export const Etoiles = ({ n }: { n: number }) => <span class="etoiles" role="img" aria-label={tr`${n} étoile${n > 1 ? 's' : ''} sur 3`}>{[1, 2, 3].map((i) => <i key={i} class={i <= n ? 'on' : ''}>★</i>)}</span>;
/** Arrêts de la ligne sur un trait : ceux passés s'effacent, le train avance entre deux. */
function Trajet({ g, t, p }: { g: Game; t: Train; p: Path }) {
  const s = g.sim, l = s.lines.get(t.line)!, T = s.typeOf(t), S = p.stops, n = S.length, i = Math.min(t.stop, n - 1), a = stopFront(p, i - 1, T.len), b = stopFront(p, i, T.len), f = t.st === 'run' ? Math.max(0, Math.min(1, (t.s - a) / Math.max(1, b - a))) : 0, from = Math.max(0, Math.min(i - 2, n - 7)), W = S.slice(from, from + 7), x = (k: number) => (k / Math.max(1, W.length - 1)) * 100;
  return <div class="trajet" style={{ '--c': l.color }}><i class="fil" /><i class="fait" style={{ width: `${x(i - 1 - from + f)}%` }} /><b class="ici" style={{ left: `${x(i - 1 - from + f)}%` }} />{W.map((q, k) => { const j = k + from, past = j < i && !(j === i - 1 && t.st !== 'run'); return <span key={j} class={past ? 'passe' : j === i ? 'proche' : ''} style={{ left: `${x(k)}%` }}><em>{s.net.stations.get(q.st)?.name}</em><small>{hm(t.sched + (j ? p.arr[j] : p.dep[0]))}</small></span>; })}</div>;
}

/** La consigne, toujours à la même place, et le point sur le prochain arrêt. */
function Bandeau({ g, t, p, C }: { g: Game; t: Train; p: Path; C: Conduite }) {
  const s = g.sim, q = g.poste?.dit, d = stopFront(p, t.stop, s.typeOf(t).len) - t.s, roule = t.st === 'run', nom = s.net.stations.get(p.stops[t.stop - (t.st === 'run' ? 0 : 1)]?.st)?.name, dep = C.phase === 'attente' ? s.lines.get(t.line)!.next[t.dir as 0 | 1] : t.sched + p.dep[Math.max(0, t.stop - 1)], rest = dep - s.time, tard = roule ? Math.max(0, t.delay, s.time - t.sched - p.arr[t.stop]) : Math.max(0, s.time - dep), c = C.confort;
  return <div class={`consigne ${q?.ton ?? ''}`}>{q?.t ? <p role="status">{q.t}{q.g && <K a={q.g} />}</p> : null}
    <dl><div><dt>{roule && C.phase !== 'quai' ? tr`Prochain arrêt` : tr`À quai`}</dt><dd>{nom}</dd></div>{roule && <div><dt>{tr`Distance`}</dt><dd>{loin(d)}</dd></div>}<div><dt>{roule ? tr`Arrivée prévue` : tr`Départ prévu`}</dt><dd>{hm(roule ? t.sched + p.arr[t.stop] : dep)}</dd></div><div><dt>{tr`Horaire`}</dt><dd class={tard > 60 ? 'retard' : ''}>{tard > 60 ? mn(tard) : tr`à l’heure`}</dd></div>{!s.typeOf(t).fret && <div><dt>{tr`Confort`}</dt><dd class="mini"><i style={{ width: `${c}%` }} class={c < 40 ? 'bas' : ''} /></dd></div>}</dl>
    {(C.phase === 'attente' || C.phase === 'echange') && rest > 25 && <button onClick={() => { g.saute = true; }}>{tr`Passer l’attente`}</button>}</div>;
}
/** Manette à l'écran, quand la cabine n'est pas visible. */
function Manette({ C, set }: { C: Conduite; set: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null), at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(), v = 1 - (2 * (e.clientY - r.top - 14)) / (r.height - 28); set(Math.abs(v) < 0.08 ? 0 : v); }, c = C.secours ? -1 : C.cmd, n = Math.round(Math.abs(c) * 100);
  return <div class="manette" ref={ref} role="slider" tabIndex={-1} aria-label={tr`Manette`} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(c * 100)} aria-valuetext={c > 0 ? tr`traction ${n} %` : c < 0 ? tr`freinage ${n} %` : tr`neutre`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => e.buttons && at(e)}><i class="tire" style={{ height: `${Math.max(0, c) * 50}%` }} /><i class="freine" style={{ height: `${Math.max(0, -c) * 50}%` }} /><b style={{ top: `${50 - c * 50}%` }}>{c ? n : 'N'}</b></div>;
}
/** Instruments à l'écran : les mêmes que ceux du pupitre. */
function Cadrans({ g }: { g: Game }) {
  const a = useRef<HTMLCanvasElement>(null), b = useRef<HTMLCanvasElement>(null), T = g.poste?.T; useEffect(() => { const d = Math.min(2, devicePixelRatio || 1), A = a.current, B = b.current; if (!T || !A || !B) return; const r = A.clientWidth * d, w = B.clientWidth * d, h = B.clientHeight * d; if (A.width !== Math.round(r)) A.width = A.height = Math.round(r); if (B.width !== Math.round(w)) { B.width = Math.round(w); B.height = Math.round(h); } const x = A.getContext('2d')!; x.clearRect(0, 0, A.width, A.height); cadran(x, r / 2, r / 2, r / 2 - 3, T); if (T.niveau !== 'expert') ligne(B.getContext('2d')!, 0, 0, B.width, B.height, T, d * 0.78); });
  return <><canvas ref={a} class="rond" role="img" aria-label={T ? tr`${Math.round(T.v)} km/h, ${Math.round(T.va)} permis` : ''} /><canvas ref={b} class="bande" role="img" aria-label={tr`Ligne devant le train`} hidden={T?.niveau === 'expert'} /></>;
}
function Pupitre({ g, C }: { g: Game; C: Conduite }) {
  const s = g.sim, B = ({ q, t, c = '' }: { q: Geste; t: string; c?: string }) => <button class={c} onClick={() => g.geste(q)}>{t}<K a={q as 'portes'} /></button>, pr = C.phase === 'quai' || C.phase === 'pret';
  return <div class="pupitre"><Manette C={C} set={(n) => { s.manier(n); g.emit(); }} /><Cadrans g={g} /><div class="cote"><B q="portes" t={C.phase === 'pret' ? tr`Fermer les portes` : tr`Ouvrir les portes`} c={pr ? 'actif' : ''} /><B q="klaxon" t={tr`Avertisseur`} /><B q="radio" t={tr`Radio`} c={C.inc?.k === 'signal' && !C.inc.etat ? 'actif' : ''} />{C.niveau === 'expert' && <B q="veille" t={tr`Veille`} c={C.veille > 50 ? 'actif' : ''} />}<B q="urgence" t={tr`Urgence`} c="stop" /></div></div>;
}
const INCIDENTS: Record<string, string> = { signal: tr`Signal en panne`, animal: tr`Animal sur la voie`, porte: tr`Porte bloquée`, travaux: tr`Travaux` };
function Resultat({ g, C }: { g: Game; C: Conduite }) {
  const B = bilan(C), s = g.sim, t = s.trains.find((q) => q.id === C.id), again = t && t.dir < 2 && (t.st === 'term' || t.st === 'dwell');
  return <div class="voile"><section class="fiche bilan-conduite"><h2>{tr`Terminus`}</h2><p>{tr`${nf(C.km, 1)} km en ${Math.round((s.time - C.t0) / 60)} min, ${C.arrets.length} arrêt${C.arrets.length > 1 ? 's' : ''}, ${nf(C.vmax * 3.6)} km/h au plus.`}</p><p class="score"><b>{B.total}</b> / 100 <Etoiles n={B.etoiles} /></p><Notes C={C} /><footer>{again && <button class="ok" onClick={() => g.conduire(C.id, C.niveau)}>{tr`Repartir dans l’autre sens`}</button>}<button class={again ? '' : 'ok'} onClick={() => { s.lacher(); g.emit(); }}>{tr`Rester à bord`}</button><button onClick={() => g.descendre()}>{tr`Revenir au réseau`}</button></footer></section></div>;
}
/** Détail de la note d'un trajet, et incidents rencontrés. */
export const Notes = ({ C }: { C: Conduite }) => <><ul>{bilan(C).notes.map((n) => <li key={n.nom}><span>{n.nom}</span><i class="jauge"><i style={{ width: `${(100 * n.pts) / n.sur}%` }} /></i><b>{n.pts} / {n.sur}</b><small>{n.mot}</small></li>)}</ul>{C.faits.length > 0 && <p class="faits">{C.faits.map((q, i) => <span key={i} class={q.bien ? 'bien' : 'rate'}>{INCIDENTS[q.k]}</span>)}</p>}</>;

/** Les commandes au clavier et à la souris, en un coup d'œil. */
export const Memo = ({ expert }: { expert?: boolean }) => <ul class="memo"><li><K a="tirer" /><K a="freiner" /><span>{tr`maintenir pour accélérer ou freiner`}</span></li><li><K a="portes" /><span>{tr`portes`}</span></li><li><K a="klaxon" /><span>{tr`avertisseur`}</span></li><li><K a="radio" /><span>{tr`radio du régulateur`}</span></li><li><K a="essuie" /><span>{tr`essuie-glaces`}</span></li><li><K a="urgence" /><span>{tr`arrêt d’urgence`}</span></li>{expert && <li><K a="veille" /><span>{tr`confirmer la veille`}</span></li>}<li><K a="camera" /><span>{tr`changer de vue`}</span></li><li><em>{tr`Souris`}</em><span>{tr`tire les leviers, appuie sur les boutons du pupitre, tourne la tête`}</span></li></ul>;
/** Choix du niveau avant de prendre les commandes. */
function Choix({ g, t }: { g: Game; t: Train }) {
  const [n, setN] = useState(settings.niveau), [i, setI] = useState(settings.incidents), T = g.sim.typeOf(t), ref = useRef<HTMLButtonElement>(null); useEffect(() => ref.current?.focus(), []);
  return <div class="voile" onClick={(e) => { if (e.target === e.currentTarget) { g.choix = 0; g.emit(); } }}><section class="fiche choix-niveau" role="dialog" aria-label={tr`Prendre les commandes`}><header><div><h2>{tr`Prendre les commandes`}</h2><small>{T.name}</small></div><button class="x" aria-label={tr`Fermer`} onClick={() => { g.choix = 0; g.emit(); }}>×</button></header>
    <div class="niveaux" role="radiogroup" aria-label={tr`Niveau##difficulté`}>{NIVEAUX.map((q) => <button key={q.id} role="radio" aria-checked={n === q.id} class={n === q.id ? 'choisi' : ''} onClick={() => setN(q.id)} onDblClick={() => g.conduire(t.id, q.id, i)}><b>{q.nom}</b><span>{q.desc}</span></button>)}</div>
    <label class={`bascule${i ? ' on' : ''}`}><input type="checkbox" checked={i} onChange={(e) => setI(e.currentTarget.checked)} /><span>{tr`Incidents en route`}<small>{tr`Signal en panne, travaux, animal sur la voie ou porte bloquée : la consigne dit quoi faire`}</small></span><i /></label><Memo expert={n === 'expert'} />
    <footer><button class="ok" ref={ref} onClick={() => { setSetting('niveau', n); setSetting('incidents', i); g.conduire(t.id, n, i); }}>{tr`Prendre les commandes`}</button></footer></section></div>;
}

export function Bord({ g }: { g: Game }) {
  const s = g.sim, t0 = s.trains.find((q) => q.id === g.bord), t = t0 && s.leader(t0), l = t && s.lines.get(t.line), p = t && s.path(t), C = s.cond, vue = g.vue, [aide, setAide] = useState(false);
  if (!t || !l || !p || t.st === 'depot') return <section class="bord"><div class="barre-bord"><p>{tr`Ce train est rentré au dépôt.`}</p><button onClick={() => g.suivant(1)}>{tr`Train suivant`}</button><button onClick={() => g.descendre()}>{tr`Quitter`}</button></div></section>;
  const T = s.typeOf(t), n = 1 + t.um.length, i = Math.min(t.stop, p.stops.length - 1), nx = p.stops[i], S = s.net.stations.get(t.st === 'run' ? nx.st : p.stops[Math.max(0, i - 1)].st), eta = Math.max(0, t.sched + p.arr[i] + Math.max(0, t.delay) - s.time), drive = C && C.id === t.id && C.phase !== 'fin', w = S ? s.stats.get(S.id)?.n ?? 0 : 0, pr = g.poste && vue !== 'carte' ? g.poste.pret : 1, vise = g.poste?.vise;
  return <section class={`bord${drive ? ' conduit' : ''}${vue === 'carte' ? '' : ' en3d'}`} style={{ '--c': l.color }}>
    <div class="haut"><div class="destination"><i>{l.name}</i><b>{t.dir > 3 ? tr`Retour au dépôt` : s.net.stations.get(p.stops[p.stops.length - 1].st)?.name}</b>{l.sv.length > 1 && t.dir < 2 && <span>{l.sv[t.sv]?.name}</span>}</div><time>{hm(s.time)}</time>
      <div class="vit" role="group" aria-label={tr`Vitesse du temps`}>{drive ? ALLURES.map((q, k) => <button key={q} class={g.allure === q && g.speed ? 'on' : ''} onClick={() => { g.allure = q; if (!g.speed) g.setSpeed(1); g.emit(); }} title={tr`Touche ${ecrit(touche(`v${k + 1}` as 'v1'))}`}>×{q}</button>) : [1, 10, 60].map((q, k) => <button key={q} class={g.speed === k + 1 ? 'on' : ''} disabled={vue !== 'carte' && k > 1} title={tr`Touche ${ecrit(touche(`v${k + 1}` as 'v1'))}`} onClick={() => g.setSpeed(k + 1)}>×{q}</button>)}<button class={g.speed ? '' : 'on'} aria-label={tr`Pause`} title={tr`Pause (${ecrit(touche(drive ? 'halte' : 'pause'))})`} onClick={() => g.setSpeed(g.speed ? 0 : g.lastSpeed)}>❚❚</button></div>
      <div class="vit vues" role="group" aria-label={tr`Point de vue`}>{CAMERAS.map((q) => <button key={q.id} class={vue === q.id ? 'on' : ''} onClick={() => g.voir(q.id)}>{q.nom}</button>)}</div>
      <nav>{!drive && !g.cours && <><button onClick={() => g.suivant(-1)} aria-label={tr`Train précédent`}>‹</button><button onClick={() => g.suivant(1)} aria-label={tr`Train suivant`}>›</button></>}{!T.fret && vue === 'carte' && !drive && <button class={g.dedans ? 'on' : ''} onClick={() => { g.dedans = !g.dedans; g.emit(); }}>{tr`Voir à l’intérieur`}</button>}{drive ? <><button class={aide ? 'on' : ''} aria-label={tr`Commandes`} title={tr`Commandes`} onClick={() => setAide(!aide)}>?</button>{!g.cours && <button onClick={() => { s.lacher(); g.toast(tr`Le train continue tout seul`); g.emit(); }}>{tr`Rendre les commandes`}</button>}</> : t.dir < 2 && !g.cours && <button class="ok" onClick={() => g.demander(t.id)}>{tr`Prendre les commandes`}</button>}<button onClick={() => g.descendre()}>{tr`Quitter`}<kbd>{tr`Échap`}</kbd></button></nav></div>
    {drive && <Bandeau g={g} t={t} p={p} C={C!} />}{drive && aide && <div class="aide-bord"><Memo expert={C!.niveau === 'expert'} /></div>}<div class="vide" />
    {drive ? vue !== 'cabine' && <Pupitre g={g} C={C!} /> : <div class="afficheur">{t.dir < 2 && <Trajet g={g} t={t} p={p} />}<div class="ligne-bord"><div class="prochain"><small>{t.st === 'run' ? tr`Prochain arrêt` : t.st === 'term' ? tr`Au terminus` : tr`À quai`}</small><b>{S?.depot ? tr`Dépôt` : S?.name}</b><span>{t.st === 'run' ? tr`dans ${eta < 60 ? tr`moins d’une minute` : tr`${Math.round(eta / 60)} min`}, ${loin(stopFront(p, i, T.len) - t.s)}` : t.st === 'term' ? tr`départ à ${hm(Math.max(s.time, l.next[t.dir as 0 | 1]))}` : t.why ? t.why : tr`départ à ${hm(Math.max(s.time, t.sched + p.dep[i - 1]))}`}{!T.fret && S && !S.depot && w > 0 && tr`, ${nf(w)} voyageurs sur le quai, ${foule(s.affluence(S.id))}`}</span></div>
      <div class="chiffre"><b>{nf(t.v * 3.6)}</b><small>km/h</small></div><div class="chiffre"><b>{nf(t.pax)}</b><small>{T.fret ? tr`tonnes sur ${nf(T.cap)}` : tr`voyageurs, ${nf(T.cap)} places`}</small></div><div class="chiffre"><b class={t.delay > 120 ? 'retard' : ''}>{mn(t.delay)}</b><small>{t.brk ? tr`en panne` : t.why && t.v < 1 && t.st === 'run' ? t.why : tr`horaire`}</small></div><div class="rame"><Portrait t={TRAIN[l.type]} liv={s.livery(l)} w={250} h={44} /><small>{n > 1 ? `${n} ` : ''}{TRAIN[l.type].name}</small></div></div></div>}
    {vise && vue === 'cabine' && g.mouse.in && <div class="bulle" style={{ left: `${g.mouse.x}px`, top: `${g.mouse.y}px` }}>{GESTES[vise.g]}{vise.g !== 'manette' && vise.g !== 'traction' && vise.g !== 'frein' && <K a={vise.g} />}</div>}
    {pr < 1 && <div class="attente-decor" role="status"><p>{trx`Construction du décor autour de ${<b>{S?.name}</b>}`}</p><i class="jauge"><i style={{ width: `${Math.round(pr * 100)}%` }} /></i></div>}
    {g.choix > 0 && t.dir < 2 && <Choix g={g} t={t} />}{C?.phase === 'fin' && C.id === t.id && !g.cours && <Resultat g={g} C={C} />}{g.cours && !g.fin && pr >= 1 && <Etapes g={g} />}{g.fin && <Fin g={g} />}{g.part && <Abandon g={g} />}
  </section>;
}
