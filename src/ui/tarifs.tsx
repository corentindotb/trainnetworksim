// Tarifs : on essaie des prix, l'effet attendu s'affiche, puis on les applique.
import { PC, tr } from '../core/langue';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { MONTH } from '../core/sim';
import { monthly, price, zoneOf, type Tarif } from '../core/tarif';
import type { Game } from './game';
import { eur, Head, nf, Seg, Slide } from './parts';

const e2 = (n: number) => (n < 0.005 ? tr`gratuit` : tr`${nf(n, 2)} €`), pct = (a: number, b: number) => { const v = b ? Math.round((a / b - 1) * 100) : 0; return v ? `${v > 0 ? '+' : '−'}${Math.abs(v)}${PC}` : tr`inchangé`; };
export function Tarifs({ g }: { g: Game }) {
  const s = g.sim, [d, setD] = useState<Tarif>(() => ({ ...s.tarif, r: s.tarif.r.slice() })), up = (p: Partial<Tarif>) => setD({ ...d, ...p }), same = JSON.stringify(d) === JSON.stringify(s.tarif);
  useEffect(() => { g.zones = d.mode === 'zone' ? d : null; g.emit(); return () => { g.zones = null; }; }, [d]);
  const was = useMemo(() => s.trial(s.tarif), [s.asg, JSON.stringify(s.tarif)]), A = useMemo(() => s.trial(d), [s.asg, d]), st = (i: number) => s.net.stations.get(i);
  const top = useMemo(() => { const P = [...(was?.pairs ?? [])].filter((p) => p.a < p.b).sort((x, y) => y.am + y.pm + y.day - x.am - x.pm - x.day), o: [number, number][] = []; for (const p of P) { const a = was!.ids[p.a], b = was!.ids[p.b]; if (o.length < 4 && !o.some(([x, y]) => x === a || y === b)) o.push([a, b]); } return o; }, [was]);
  const ring = (n: number) => { const r = d.r.slice(0, n); while (r.length < n) r.push((r[r.length - 1] ?? 3000) + 6000); up({ r }); };
  return <section class="fiche large"><Head kicker={tr`Le prix joue sur le nombre de voyageurs`} close={() => g.show('money')}><h2>{tr`Tarifs`}</h2></Head>
    <Seg label={tr`Façon de fixer les prix`} v={d.mode} o={[['km', tr`À la distance`], ['zone', tr`Par zones`], ['plat', tr`Prix unique`]]} set={(mode) => up({ mode })} />
    <Slide label={d.mode === 'plat' ? tr`Le billet` : tr`Prix de base`} v={d.base} min={0} max={6} step={0.1} show={e2} set={(base) => up({ base })} />
    {d.mode === 'km' && <Slide label={tr`Par kilomètre`} v={d.km} min={0} max={0.3} step={0.01} show={e2} set={(km) => up({ km })} />}
    {d.mode === 'zone' && <><Slide label={tr`Par zone`} v={d.zone} min={0} max={4} step={0.1} show={e2} set={(zone) => up({ zone })} /><Slide label={tr`Zones`} v={d.r.length + 1} min={2} max={6} show={(n) => `${n}`} set={(n) => ring(n - 1)} />{d.r.map((r, i) => <Slide key={i} label={tr`Bord zone ${i + 1}`} v={r / 1000} min={1} max={45} step={0.5} show={(n) => `${nf(n, 1)} km`} set={(n) => up({ r: d.r.map((q, k) => (k === i ? n * 1000 : q)).sort((a, b) => a - b) })} />)}<button class="lien" onClick={() => up({ cx: g.cam.wx(g.cam.w / 2), cy: g.cam.wy(g.cam.h / 2) })}>{tr`Mettre le centre des zones au milieu de l’écran`}</button></>}
    <Slide label={tr`Abonnés`} v={d.abo} min={0} max={1} step={0.05} show={(n) => (n === 0 ? tr`gratuit` : `${nf(n * 100)}${PC}`)} set={(abo) => up({ abo })} /><p class="note">{tr`Un trajet d’abonné coûte ${nf(d.abo * 100)} % du billet. Les gens qui vont travailler prennent un abonnement, les autres paient au trajet.`}</p>
    {was && A ? <><h3>{tr`Effet attendu`}</h3><table class="tab"><thead><tr><th /><th>{tr`Aujourd’hui`}</th><th>{tr`Avec ces prix`}</th><th /></tr></thead><tbody><tr><td>{tr`Voyageurs par jour`}</td><td>{nf(was.total)}</td><td>{nf(A.total)}</td><td>{pct(A.total, was.total)}</td></tr><tr><td>{tr`Billets par mois`}</td><td>{eur(was.rev * MONTH)}</td><td>{eur(A.rev * MONTH)}</td><td>{pct(A.rev, was.rev)}</td></tr></tbody></table></> : <p class="note">{tr`L’effet sur les voyageurs s’affichera dès qu’une ligne roulera.`}</p>}
    {top.length > 0 && <><h3>{tr`Exemples`}</h3><table class="tab"><thead><tr><th>{tr`Trajet`}</th><th>{tr`Billet`}</th><th>{tr`Abonnement / mois`}</th></tr></thead><tbody>{top.map(([a, b]) => { const p = st(a), q = st(b); return p && q && <tr key={`${a}/${b}`}><td>{p.name} – {q.name}{d.mode === 'zone' && <small> {tr`zones ${zoneOf(d, p)} et ${zoneOf(d, q)}`}</small>}</td><td>{e2(price(d, p, q))}</td><td>{tr`${nf(monthly(d, p, q))} €`}</td></tr>; })}</tbody></table></>}
    <footer><button class="ok" disabled={same} onClick={() => { s.setTarif({ ...d, r: d.r.slice() }); g.toast(tr`Nouveaux tarifs en vigueur`); g.emit(); }}>{tr`Appliquer`}</button><button disabled={same} onClick={() => setD({ ...s.tarif, r: s.tarif.r.slice() })}>{tr`Revenir aux prix actuels`}</button></footer></section>;
}
