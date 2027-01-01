// Aménagement d'une gare : bâtiment, boutiques, parking, escalators et propreté, avec ce que cela coûte et rapporte.
import { PC, tr } from '../core/langue';
import { useState } from 'preact/hooks';
import { amenage, attrait, BAT, EFFORTS, entretien, ESC, foule, loyers, PARK, plafond, prix, type Poste } from '../core/gares';
import { STATION } from '../core/catalog';
import type { Game } from './game';
import { eur, nf, Seg, Stat } from './parts';

const POSTES: [Poste, string, string][] = [['bat', tr`Bâtiment`, tr`Plus c’est confortable, plus on vient`], ['com', tr`Boutiques`, tr`Loyers selon le passage`], ['park', tr`Parking`, tr`Attire les voitures de plus loin`], ['esc', tr`Accès aux quais`, tr`Quais moins chargés, correspondances plus simples`]];
const mille = (v: number) => (Math.abs(v) < 1e5 ? (v < 0 ? '-' : '') + tr`${nf(Math.abs(v) / 1e3, Math.abs(v) < 1e4 ? 1 : 0)} k€` : eur(v));
export function Amenager({ g, id }: { g: Game; id: number }) {
  const [open, setOpen] = useState(false), s = g.sim, q = s.net.stations.get(id)!, a = amenage(q), n = s.stats.get(id)?.prev ?? 0, L = loyers(a, n), cost = entretien(q, a), gain = L.com + L.park - cost, min = attrait(q, a), A = s.affluence(id), nom = (k: Poste) => (k === 'com' ? (a.com ? tr`${a.com} sur ${plafond(q, k)}` : plafond(q, k) ? tr`Aucune` : tr`Aucune place : agrandis le bâtiment`) : (k === 'bat' ? BAT[q.mode] : k === 'park' ? PARK : ESC)[a[k]].nom);
  const set = (k: Poste, v: number) => { const e = s.amenager(id, k, v); if (e) g.toast(e, true); g.emit(); };
  return <><button class="amel" aria-expanded={open} onClick={() => setOpen(!open)}><b>{tr`Aménager la gare`}</b><span>{q.am ? tr`${BAT[q.mode][a.bat].nom}, ${a.com} boutique${a.com > 1 ? 's' : ''}, ${foule(A)}` : tr`Bâtiment, boutiques, parking, accès`}</span><i>{open ? tr`fermer` : tr`ouvrir`}</i></button>
    {open && <div class="amenager">{POSTES.filter(([k]) => k === 'com' || plafond(q, k)).map(([k, t, d]) => { const M = plafond(q, k), c = a[k] < M ? s.net_(prix(q, k, a[k] + 1)) : 0; return <div key={k}><b>{t}</b><span>{nom(k)}</span><small>{d}</small><span class="step"><button aria-label={tr`Moins : ${t}`} disabled={!a[k]} onClick={() => set(k, a[k] - 1)}>−</button><b>{a[k]}</b><button aria-label={tr`Plus : ${t}`} disabled={a[k] >= M} onClick={() => set(k, a[k] + 1)}>+</button></span><i>{a[k] < M ? mille(c) : tr`au complet`}</i></div>; })}
      <div class="ligne"><span>{tr`Entretien`}</span><Seg label={tr`Effort d’entretien`} v={a.ent} o={EFFORTS.map((e, i) => [i, e] as [number, string])} set={(v) => { s.soigner(id, v as 0 | 1 | 2); g.emit(); }} /></div>
      <div class="stats"><Stat l={tr`Propreté`} v={`${nf(a.etat * 100)}${PC}`} bad={a.etat < 0.45} /><Stat l={tr`Attrait`} v={Math.abs(min) < 0.05 ? 'ordinaire' : tr`${nf(min, 1)} min gagnées`} bad={min < -0.05} /><Stat l={tr`Loyers et parking`} v={tr`${mille(L.com + L.park)} par jour`} /><Stat l={tr`Entretien`} v={tr`${mille(cost)} par jour`} /></div><p class="note">{tr`${STATION[q.mode].label} : ${foule(A)}. ${gain >= 0 ? tr`Les aménagements rapportent ${mille(gain)} par jour` : tr`Les aménagements coûtent ${mille(-gain)} par jour`}, sans compter les voyageurs gagnés.`}</p></div>}</>;
}
