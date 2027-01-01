// Graphique de circulation : le temps en abscisse, la distance en ordonnée, une ligne oblique par train.
import { tr } from '../core/langue';
import { useMemo, useState } from 'preact/hooks';
import type { Line, Sim } from '../core/sim';
import type { Game } from './game';
import { Head, hm, nf, Num, pl, Seg, Slide } from './parts';

interface Trip { line: Line; d: 0 | 1; dep: number; pts: [number, number][]; up: boolean; own: boolean; sv: number }
interface Model { ys: { id: number; s: number; name: string }[]; L: number; single: [number, number][]; trips: Trip[]; clash: { t: number; s: number }[]; others: Line[] }
const yAt = (p: [number, number][], t: number) => { let i = 1; while (i < p.length - 1 && p[i][0] < t) i++; const [a, b] = [p[i - 1], p[i]]; return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); };

function model(sim: Sim, l: Line, t0: number, t1: number): Model | null {
  const P = sim.paths.get(l.id); if (!P) return null; const p = P[0], ys = p.els.filter((e) => e.t === 'p').map((e, i, a) => ({ id: e.key, s: i === 0 ? 0 : i === a.length - 1 ? p.L : (e.s0 + e.s1) / 2, name: sim.net.stations.get(e.key)?.name ?? '' })), Y = new Map(ys.map((q) => [q.id, q.s])), single: [number, number][] = [];
  for (const g of p.legs) if (sim.net.edges.get(g.e)!.tracks === 1) { const b = single[single.length - 1]; if (b && g.s0 - b[1] < 1) b[1] = g.s1; else single.push([g.s0, g.s1]); }
  const trips: Trip[] = [], others: Line[] = [];
  for (const m of [l, ...[...sim.lines.values()].filter((q) => q !== l)]) {
    const Q = sim.paths.get(m.id); if (!Q || (m !== l && (!m.fleet || !m.active))) continue; let any = false;
    for (const d of [0, 1] as const) for (let sv = 0; sv < m.sv.length; sv++) {
      const q = sim.pathFor(m.id, d, sv, 1); if (!q || !m.sv[sv].n) continue; const k: [number, number, number][] = []; let i = 0; // [arrivée, départ, ordonnée]
      q.els.forEach((e, j) => { if (e.t !== 'p') return; if (q.stopEl[i] === j) { if (Y.has(e.key)) k.push([q.arr[i], q.dep[i], Y.get(e.key)!]); i++; return; } if (!Y.has(e.key) || !i || i >= q.stops.length) return; const a = q.els[q.stopEl[i - 1]].s0, b = q.els[q.stopEl[i]].s0, t = q.dep[i - 1] + ((q.arr[i] - q.dep[i - 1]) * (e.s0 - a)) / Math.max(1, b - a); k.push([t, t, Y.get(e.key)!]); });
      if (k.length < 2 || new Set(k.map((x) => x[2])).size < 2) continue; any = true; const end = q.arr[q.arr.length - 1], up = k[k.length - 1][2] > k[0][2];
      for (const { t: dep, sv: is } of sim.plan(m, d, t0 - end, t1)) { if (is !== sv) continue; const pts = k.flatMap(([a, b, y]): [number, number][] => (a === b ? [[dep + a, y]] : [[dep + a, y], [dep + b, y]])); if (pts[pts.length - 1][0] >= t0) trips.push({ line: m, d, dep, pts, up, own: m === l, sv }); }
    }
    if (any && m !== l) others.push(m); if (trips.length > 900) break;
  }
  // croisements qui tomberaient en pleine voie unique
  const clash: Model['clash'] = [], A = trips.filter((t) => t.up), B = trips.filter((t) => !t.up);
  if (single.length) for (const a of A) for (const b of B) {
    if (!a.own && !b.own) continue; let lo = Math.max(a.pts[0][0], b.pts[0][0], t0), hi = Math.min(a.pts[a.pts.length - 1][0], b.pts[b.pts.length - 1][0], t1); if (lo >= hi) continue; const f = (t: number) => yAt(a.pts, t) - yAt(b.pts, t); if (f(lo) > 0 || f(hi) < 0) continue;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; f(m) < 0 ? (lo = m) : (hi = m); } const s = yAt(a.pts, lo); if (!single.some(([x, y]) => s > x + 1 && s < y - 1)) continue; const near = ys.find((q) => Math.abs(q.s - s) < 250); if (near && sim.net.stations.get(near.id)!.platforms > 1) continue; clash.push({ t: lo, s });
  }
  return { ys, L: p.L, single, trips, clash, others };
}

const W = 1000, H = 440, ML = 158, MR = 26, MT = 28, MB = 12, FQ = [2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 30, 40, 60, 90, 120], near = (v: number) => FQ.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(FQ[b] - v) ? i : b), 0);
export function Graph({ g, id }: { g: Game; id: number }) {
  const s = g.sim, l = s.lines.get(id)!, [span, setSpan] = useState(3), [off, setOff] = useState(0), [at, setAt] = useState<{ t: number; s: number } | null>(null), t0 = Math.floor((s.time - span * 600) / 900) * 900 + off * 3600, t1 = t0 + span * 3600;
  const M = useMemo(() => model(s, l, t0, t1), [t0, t1, s.net.rev, s.lines.size, l.next[0], l.next[1], l.peak, l.off, l.eve, l.start, l.end, l.min[0], l.min[1], l.type, l.active, l.sv, s.events.map((e) => e.plus?.length ?? '').join()]), close = () => { g.graph = 0; g.emit(); };
  if (!M) return <div class="voile"><section class="fiche"><Head kicker={l.name} close={close}><h2>{tr`Parcours invalide`}</h2></Head><p class="note">{l.error}</p></section></div>;
  const X = (t: number) => ML + ((t - t0) / (t1 - t0)) * (W - ML - MR), Y = (q: number) => MT + 10 + (q / M.L) * (H - MT - MB - 20), path = (p: [number, number][]) => p.map(([t, q], i) => `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(q).toFixed(1)}`).join(''), step = span <= 1.5 ? 600 : span <= 3 ? 1800 : 3600, ticks: number[] = []; for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) ticks.push(t);
  let hot: Trip | null = null, hd = 16; if (at) for (const t of M.trips) { if (at.t < t.pts[0][0] || at.t > t.pts[t.pts.length - 1][0]) continue; const d = Math.abs(Y(yAt(t.pts, at.t)) - Y(at.s)); if (d < hd) { hd = d; hot = t; } }
  let ly = -99; const labels = M.ys.map((q, i) => { const y = Y(q.s), ok = y - ly > 14 && (i === M.ys.length - 1 || Y(M.L) - y > 14 || i === 0); if (ok) ly = y; return { ...q, y, ok: ok || i === M.ys.length - 1 }; }), up = (p: Parameters<typeof s.updateLine>[1]) => { s.updateLine(l, p); g.emit(); };
  const live = s.trains.filter((t) => t.line === id && t.dir < 2 && (t.st === 'run' || t.st === 'dwell')).map((t) => ({ t, y: t.dir ? M.L - Math.min(t.s, M.L) : Math.min(t.s, M.L) })), dest = (t: Trip) => s.net.stations.get(t.line.eff[t.d ? 0 : t.line.eff.length - 1])?.name;
  return <div class="voile" onClick={(e) => e.target === e.currentTarget && close()}><section class="fiche circulation"><Head kicker={tr`Graphique de circulation : une oblique par train, d’autant plus raide qu’il va vite`} close={close}><h2><i class="puce" style={{ background: l.color }} />{l.name}</h2></Head>
    <div class="ligne"><Seg label={tr`Durée affichée`} v={span} o={[[1.5, '1 h 30'], [3, '3 h'], [6, '6 h']]} set={setSpan} /><div class="seg"><button onClick={() => setOff(off - 1)}>◂ 1 h</button><button class={off ? '' : 'on'} onClick={() => setOff(0)}>{tr`Maintenant`}</button><button onClick={() => setOff(off + 1)}>1 h ▸</button></div>
      <span class="legende"><i style={{ background: l.color }} />{l.name}{M.others.slice(0, 4).map((o) => <span key={o.id}><i style={{ background: o.color }} />{o.name}</span>)}{M.single.length > 0 && <span><i class="unique" />{tr`voie unique`}</span>}</span></div>
    <figure class="oblique"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr`Circulation de ${l.name} de ${hm(t0)} à ${hm(t1)}`} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; setAt(x > ML && x < W - MR && y > MT ? { t: t0 + ((x - ML) / (W - ML - MR)) * (t1 - t0), s: ((y - MT - 10) / (H - MT - MB - 20)) * M.L } : null); }} onPointerLeave={() => setAt(null)}>
      <defs><clipPath id="zone"><rect x={ML} y={MT} width={W - ML - MR} height={H - MT - MB} /></clipPath></defs>
      {M.single.map(([a, b], i) => <rect key={i} x={ML} y={Y(a)} width={W - ML - MR} height={Math.max(1, Y(b) - Y(a))} fill="#ece7d8" />)}
      {ticks.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={MT} y2={H - MB} stroke="#d9d9cc" /><text x={X(t)} y={MT - 9} text-anchor="middle">{hm(t)}</text></g>)}{labels.map((q, i) => <g key={i}><line x1={ML} x2={W - MR} y1={q.y} y2={q.y} stroke="#cfcfc1" />{q.ok && <text x={ML - 9} y={q.y + 4} text-anchor="end">{q.name.length > 21 ? `${q.name.slice(0, 20)}…` : q.name}</text>}</g>)}
      <g clip-path="url(#zone)">{M.trips.map((t) => <path key={`${t.line.id}/${t.d}/${t.dep}`} d={path(t.pts)} fill="none" stroke={t.line.color} stroke-width={t === hot ? 4 : t.own ? 2 : 1.4} stroke-dasharray={t.sv ? '9 4' : undefined} opacity={hot && t !== hot ? 0.35 : t.own ? 1 : 0.6} stroke-linejoin="round" />)}
        {s.time > t0 && s.time < t1 && <line x1={X(s.time)} x2={X(s.time)} y1={MT} y2={H - MB} stroke="#17233b" stroke-width="1.5" stroke-dasharray="4 4" />}{live.map(({ t, y }) => <circle key={t.id} cx={X(s.time)} cy={Y(y)} r="5.5" fill={l.color} stroke="#fff" stroke-width="2" />)}
        {M.clash.map((c, i) => <g key={i} transform={`translate(${X(c.t)} ${Y(c.s)})`}><circle r="8" fill="#b93226" stroke="#fff" stroke-width="2" /><text y="4.5" text-anchor="middle" class="blanc">!</text></g>)}</g></svg>
      {hot && at && <div class="bulle" style={{ left: `${(X(at.t) / W) * 100}%`, top: `${(Y(yAt(hot.pts, at.t)) / H) * 100}%` }}><b>{tr`${hot.line.name}${hot.line.sv.length > 1 ? `, ${hot.line.sv[hot.sv]?.name}` : ''} vers ${dest(hot) ?? ''}`}</b><span>{tr`départ ${hm(hot.dep)}, arrivée ${hm(hot.pts[hot.pts.length - 1][0])}`}</span></div>}</figure>
    {M.clash.length ? <p class="alerte">{tr`${pl(M.clash.length, tr`croisement tombe`, tr`croisements tombent`)} en pleine voie unique : un des deux trains attendra au point de croisement précédent. Décale les départs, ou double la voie.`}</p> : <p class="note">{tr`Aucun croisement en pleine voie unique sur cette période.`}</p>}
    <div class="reglage"><div>{([['peak', tr`Pointe`], ['off', tr`Creuse`], ['eve', tr`Soir, matin`]] as const).map(([k, t]) => <Slide key={k} label={t} v={near(l[k])} min={0} max={FQ.length - 1} show={(i) => tr`${FQ[i]} min`} set={(i) => up({ [k]: FQ[i] })} />)}</div>
      <div>{s.opt.horaires ? <>{([0, 1] as const).map((d) => <div class="ligne" key={d}><span class="gare">{s.net.stations.get(l.eff[d ? l.eff.length - 1 : 0])?.name}</span><span>{tr`part à h +`}</span><Num label={tr`Minute de départ, ${d ? tr`retour` : tr`aller`}`} v={l.min[d]} min={0} max={59} set={(n) => up({ min: d ? [l.min[0], n] : [n, l.min[1]] })} /></div>)}<button onClick={() => up({ min: [l.min[0], s.bestMin(l)] })}>{tr`Caler le retour au plus court`}</button></> : <p class="note">{tr`Active les horaires précis dans les options de la partie pour choisir la minute de chaque départ.`}</p>}<p class="note">{tr`${nf(s.needed(l))} rames nécessaires, ${l.fleet} achetées.`}</p></div></div>
    {hot && <p class="lecteur" role="status">{tr`${hot.line.name}, départ ${hm(hot.dep)}`}</p>}</section></div>;
}
