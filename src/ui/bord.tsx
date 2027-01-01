// À bord : la carte suit le train, avec l'afficheur des voyageurs.
import { nombre, tr } from '../core/langue';
import { foule } from '../core/gares';
import { reste, stopFront, type Path } from '../core/routing';
import type { Train } from '../core/sim';
import { TRAIN } from '../core/catalog';
import type { Game } from './game';
import { mentions } from '../core/photos';
import { settings } from './settings';
import { ecrit, touche } from './touches';
import { hm, mn, nf, Portrait } from './parts';

const loin = (m: number) => (m < 950 ? `${nombre(Math.max(0, Math.round(m / 10) * 10))} m` : `${nombre(m / 1000, 1)} km`);
/** Arrêts de la ligne sur un trait : ceux passés s'effacent, le train avance entre deux. */
function Trajet({ g, t, p }: { g: Game; t: Train; p: Path }) {
  const s = g.sim, l = s.lines.get(t.line)!, T = s.typeOf(t), S = p.stops, n = S.length, i = Math.min(t.stop, n - 1), a = stopFront(p, i - 1, T.len), b = stopFront(p, i, T.len), f = t.st === 'run' ? Math.max(0, Math.min(1, (t.s - a) / Math.max(1, b - a))) : 0, from = Math.max(0, Math.min(i - 2, n - 7)), W = S.slice(from, from + 7), x = (k: number) => (k / Math.max(1, W.length - 1)) * 100;
  return <div class="trajet" style={{ '--c': l.color }}><i class="fil" /><i class="fait" style={{ width: `${x(i - 1 - from + f)}%` }} /><b class="ici" style={{ left: `${x(i - 1 - from + f)}%` }} />{W.map((q, k) => { const j = k + from, past = j < i && !(j === i - 1 && t.st !== 'run'); return <span key={j} class={past ? 'passe' : j === i ? 'proche' : ''} style={{ left: `${x(k)}%` }}><em>{s.net.stations.get(q.st)?.name}</em><small>{hm(t.sched + (j ? p.arr[j] : p.dep[0]))}</small></span>; })}</div>;
}

export function Bord({ g }: { g: Game }) {
  const s = g.sim, t0 = s.trains.find((q) => q.id === g.bord), t = t0 && s.leader(t0), l = t && s.lines.get(t.line), p = t && s.path(t);
  if (!t || !l || !p || t.st === 'depot') return <section class="bord"><div class="barre-bord"><p>{tr`Ce train est rentré au dépôt.`}</p><button onClick={() => g.suivant(1)}>{tr`Train suivant`}</button><button onClick={() => g.descendre()}>{tr`Quitter`}</button></div></section>;
  const T = s.typeOf(t), n = 1 + t.um.length, i = Math.min(t.stop, p.stops.length - 1), nx = p.stops[i], S = s.net.stations.get(t.st === 'run' ? nx.st : p.stops[Math.max(0, i - 1)].st), D = Math.max(0, stopFront(p, i, T.len) - t.s), eta = reste(t, p, i, D, T.len, s.time), tard = Math.max(t.delay, t.st === 'run' ? s.time + eta - t.sched - p.arr[i] : t.st === 'dwell' ? s.time - t.sched - p.dep[Math.max(0, i - 1)] : 0), w = S ? s.stats.get(S.id)?.n ?? 0 : 0;
  return <section class="bord" style={{ '--c': l.color }}>
    <div class="haut"><div class="destination"><i>{l.name}</i><b>{t.dir > 3 ? tr`Retour au dépôt` : s.net.stations.get(p.stops[p.stops.length - 1].st)?.name}</b>{l.sv.length > 1 && t.dir < 2 && <span>{l.sv[t.sv]?.name}</span>}</div><time>{hm(s.time)}</time>
      <div class="vit" role="group" aria-label={tr`Vitesse du temps`}>{[1, 10, 60].map((q, k) => <button key={q} class={g.speed === k + 1 ? 'on' : ''} title={tr`Touche ${ecrit(touche(`v${k + 1}` as 'v1'))}`} onClick={() => g.setSpeed(k + 1)}>×{q}</button>)}<button class={g.speed ? '' : 'on'} aria-label={tr`Pause`} title={tr`Pause (${ecrit(touche('pause'))})`} onClick={() => g.setSpeed(g.speed ? 0 : g.lastSpeed)}>❚❚</button></div>
      <nav><button onClick={() => g.suivant(-1)} aria-label={tr`Train précédent`}>‹</button><button onClick={() => g.suivant(1)} aria-label={tr`Train suivant`}>›</button>{!T.fret && <button class={g.dedans ? 'on' : ''} onClick={() => { g.dedans = !g.dedans; g.emit(); }}>{tr`Voir à l’intérieur`}</button>}<button onClick={() => g.descendre()}>{tr`Quitter`}<kbd>{tr`Échap`}</kbd></button></nav></div>
    {settings.satellite && <small class="sources">{tr`Photos : ${mentions(g.region)}`}</small>}<div class="afficheur">{t.dir < 2 && <Trajet g={g} t={t} p={p} />}<div class="ligne-bord"><div class="prochain"><small>{t.st === 'run' ? tr`Prochain arrêt` : t.st === 'term' ? tr`Au terminus` : tr`À quai`}</small><b>{S?.depot ? tr`Dépôt` : S?.name}</b><span>{t.st === 'run' ? tr`dans ${eta < 60 ? tr`moins d’une minute` : tr`${Math.round(eta / 60)} min`}, ${loin(D)}` : t.st === 'term' ? tr`départ à ${hm(Math.max(s.time, l.next[t.dir as 0 | 1]))}` : t.why ? t.why : tr`départ à ${hm(Math.max(s.time, t.sched + p.dep[i - 1]))}`}{!T.fret && S && !S.depot && w > 0 && tr`, ${nf(w)} voyageurs sur le quai, ${foule(s.affluence(S.id))}`}</span></div>
      <div class="chiffre"><b>{nf(t.v * 3.6)}</b><small>km/h</small></div><div class="chiffre"><b>{nf(t.pax)}</b><small>{T.fret ? tr`tonnes sur ${nf(T.cap)}` : tr`voyageurs, ${nf(T.cap)} places`}</small></div><div class="chiffre"><b class={tard > 120 ? 'retard' : ''}>{mn(tard)}</b><small>{t.brk ? tr`en panne` : t.why && t.v < 1 && t.st === 'run' ? t.why : tr`horaire`}</small></div><div class="rame"><Portrait t={TRAIN[l.type]} liv={s.livery(l)} w={250} h={44} /><small>{n > 1 ? `${n} ` : ''}{TRAIN[l.type].name}</small></div></div></div>
  </section>;
}
