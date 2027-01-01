// Aménagement d'une gare : bâtiment, boutiques, parking, escalators et propreté, avec ce que cela coûte et rapporte.
import { useState } from 'preact/hooks';
import { amenage, attrait, BAT, EFFORTS, entretien, ESC, foule, loyers, PARK, plafond, prix, type Poste } from '../core/gares';
import { STATION } from '../core/catalog';
import type { Game } from './game';
import { eur, nf, Seg, Stat } from './parts';

const POSTES: [Poste, string, string][] = [['bat', 'Bâtiment', 'Plus c’est confortable, plus on vient'], ['com', 'Boutiques', 'Loyers selon le passage'], ['park', 'Parking', 'Attire les voitures de plus loin'], ['esc', 'Accès aux quais', 'Quais moins chargés, correspondances plus simples']];
const mille = (v: number) => (Math.abs(v) < 1e5 ? `${nf(v / 1e3, Math.abs(v) < 1e4 ? 1 : 0)} k€` : eur(v));
export function Amenager({ g, id }: { g: Game; id: number }) {
  const [open, setOpen] = useState(false), s = g.sim, q = s.net.stations.get(id)!, a = amenage(q), n = s.stats.get(id)?.prev ?? 0, L = loyers(a, n), cost = entretien(q, a), gain = L.com + L.park - cost, min = attrait(q, a), A = s.affluence(id), nom = (k: Poste) => (k === 'com' ? (a.com ? `${a.com} sur ${plafond(q, k)}` : plafond(q, k) ? 'Aucune' : 'Aucune place : agrandis le bâtiment') : (k === 'bat' ? BAT[q.mode] : k === 'park' ? PARK : ESC)[a[k]].nom);
  const set = (k: Poste, v: number) => { const e = s.amenager(id, k, v); if (e) g.toast(e, true); g.emit(); };
  return <><button class="amel" aria-expanded={open} onClick={() => setOpen(!open)}><b>Aménager la gare</b><span>{q.am ? `${BAT[q.mode][a.bat].nom}, ${a.com} boutique${a.com > 1 ? 's' : ''}, ${foule(A)}` : 'Bâtiment, boutiques, parking, accès'}</span><i>{open ? 'fermer' : 'ouvrir'}</i></button>
    {open && <div class="amenager">{POSTES.filter(([k]) => k === 'com' || plafond(q, k)).map(([k, t, d]) => { const M = plafond(q, k), c = a[k] < M ? s.net_(prix(q, k, a[k] + 1)) : 0; return <div key={k}><b>{t}</b><span>{nom(k)}</span><small>{d}</small><span class="step"><button aria-label={`Moins : ${t}`} disabled={!a[k]} onClick={() => set(k, a[k] - 1)}>−</button><b>{a[k]}</b><button aria-label={`Plus : ${t}`} disabled={a[k] >= M} onClick={() => set(k, a[k] + 1)}>+</button></span><i>{a[k] < M ? mille(c) : 'au complet'}</i></div>; })}
      <div class="ligne"><span>Entretien</span><Seg label="Effort d’entretien" v={a.ent} o={EFFORTS.map((e, i) => [i, e] as [number, string])} set={(v) => { s.soigner(id, v as 0 | 1 | 2); g.emit(); }} /></div>
      <div class="stats"><Stat l="Propreté" v={`${nf(a.etat * 100)} %`} bad={a.etat < 0.45} /><Stat l="Attrait" v={Math.abs(min) < 0.05 ? 'ordinaire' : `${nf(min, 1)} min gagnées`} bad={min < -0.05} /><Stat l="Loyers et parking" v={`${mille(L.com + L.park)} par mois`} /><Stat l="Entretien" v={`${mille(cost)} par mois`} /></div><p class="note">{STATION[q.mode].label} : {foule(A)}. {gain >= 0 ? `Les aménagements rapportent ${mille(gain)} par mois` : `Les aménagements coûtent ${mille(-gain)} par mois`}, sans compter les voyageurs gagnés.</p></div>}</>;
}
