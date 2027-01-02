// Petites pièces d'interface. Elles sont toutes déclarées ici, hors des panneaux : une pièce recréée
// à chaque rafraîchissement perdrait sa saisie et son curseur.
import { langue, nombre, tr } from '../core/langue';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState, useLayoutEffect } from 'preact/hooks';
import type { Livery, TrainType } from '../core/catalog';
import { hero, strip } from './train3d';

export const nf = (n: number, d = 0) => nombre(n, d, d);
export const eur = (n: number) => { const a = Math.abs(n); return a < 500 ? tr`0 €` : (n < 0 ? '-' : '') + (a >= 1e9 ? tr`${nf(a / 1e9, 2)} Md€` : a >= 1e5 ? tr`${nf(a / 1e6, 1)} M€` : tr`${nf(a / 1e3)} k€`); };
export const hm = (t: number) => { const m = Math.floor((((t / 60) % 1440) + 1440) % 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const mn = (s: number) => (s < 60 ? tr`à l’heure` : tr`+${Math.round(s / 60)} min`);
/** Nombre et son nom accordé : en français et en portugais, « 1,5 » reste au singulier. */
export const pl = (n: number, s: string, p: string) => `${nf(n)} ${(langue === 'fr' || langue === 'pt' ? Math.abs(n) < 2 : Math.abs(n) === 1) ? s : p}`;

export const Icon = ({ d, s = 22 }: { d: string; s?: number }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>;
export const I = {
  select: 'M5 3l14 8-6 2-3 6z', track: 'M8 3L5 21M16 3l3 18M7.3 7h9.4M6.6 12h10.8M5.8 17h12.4', station: 'M4 21V10l8-5 8 5v11M4 21h16M9 21v-6h6v6M12 9v.01', depot: 'M3 21V9l9-5 9 5v12M7 21v-9h10v9M7 15h10M7 18h10', line: 'M5 19a2 2 0 100-4 2 2 0 000 4zM19 9a2 2 0 100-4 2 2 0 000 4zM7 17h6a4 4 0 004-4V9', demolish: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  pouls: 'M3 12h4l3-8 4 16 3-8h4', plan: 'M4 18l5-5h6l5-7M9 13V5M4 18v.01M9 5v.01M20 6v.01M15 13l3 6v.01',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2', train: 'M7 4h10a2 2 0 012 2v9a3 3 0 01-3 3H8a3 3 0 01-3-3V6a2 2 0 012-2zM5 11h14M8.5 14.5v.01M15.5 14.5v.01M8 18l-2 3M16 18l2 3', graph: 'M4 4v16h16M6 17l4-9 4 6 5-9', help: 'M9.5 9a2.5 2.5 0 114 2c-1 .8-1.5 1.2-1.5 2.5M12 17v.01M12 21a9 9 0 100-18 9 9 0 000 18z', menu: 'M4 7h16M4 12h16M4 17h16', plus: 'M12 5v14M5 12h14', table: 'M4 5h16v14H4zM4 10h16M10 10v9',
};
export const Seg = <T extends string | number | boolean>({ v, o, set, label }: { v: T; o: [T, string][]; set: (v: T) => void; label: string }) => <div class="seg" role="group" aria-label={label}>{o.map(([k, l]) => <button key={String(k)} type="button" class={k === v ? 'on' : ''} aria-pressed={k === v} onClick={() => set(k)}>{l}</button>)}</div>;
export const Step = ({ v, set, min, max, label }: { v: number; set: (n: number) => void; min: number; max: number; label: string }) => <span class="step"><button type="button" aria-label={tr`Moins : ${label}`} disabled={v <= min} onClick={() => set(v - 1)}>−</button><b>{v}</b><button type="button" aria-label={tr`Plus : ${label}`} disabled={v >= max} onClick={() => set(v + 1)}>+</button></span>;
export const Stat = ({ l, v, bad }: { l: string; v: ComponentChildren; bad?: boolean }) => <div class="stat"><span>{l}</span><b class={bad ? 'bad' : ''}>{v}</b></div>;
export const Head = ({ kicker, children, close }: { kicker: string; children: ComponentChildren; close?: () => void }) => <header><div><small>{kicker}</small>{children}</div>{close && <button class="x" aria-label={tr`Fermer`} onClick={close}>×</button>}</header>;
export const Check = ({ v, set, t, d }: { v: boolean; set: (v: boolean) => void; t: string; d: string }) => <label class={`bascule${v ? ' on' : ''}`}><input type="checkbox" role="switch" checked={v} onChange={(e) => set(e.currentTarget.checked)} /><i /><b>{t}</b><span>{d}</span></label>;

/** Nom modifiable : la saisie reste locale tant que le champ a le focus. */
export function Name({ v, set, label, auto, fin }: { v: string; set: (s: string) => void; label: string; auto?: boolean; fin?: () => void }) {
  const [d, setD] = useState<string | null>(null), esc = useRef(false), ref = useRef<HTMLInputElement>(null), end = () => { if (d !== null && !esc.current && d.trim() && d.trim() !== v) set(d.trim()); esc.current = false; setD(null); fin?.(); }; useLayoutEffect(() => { if (auto) ref.current?.focus(); }, []);
  return <input ref={ref} class="nom" aria-label={label} title={tr`Cliquer pour renommer`} value={d ?? v} maxLength={40} spellcheck={false} onFocus={(e) => { setD(v); e.currentTarget.select(); }} onInput={(e) => setD(e.currentTarget.value)} onBlur={end} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { esc.current = true; e.currentTarget.blur(); } }} />;
}
/** Nombre au clavier, pris en compte à la validation ou à la sortie du champ. */
export function Num({ v, set, min, max, label }: { v: number; set: (n: number) => void; min: number; max: number; label: string }) {
  const [d, setD] = useState<string | null>(null), end = (t: string) => { if (t.trim() !== '' && Number.isFinite(+t)) { const n = Math.min(max, Math.max(min, Math.round(+t))); if (n !== v) set(n); } setD(null); };
  return <input type="number" min={min} max={max} aria-label={label} value={d ?? v} onFocus={(e) => e.currentTarget.select()} onInput={(e) => setD(e.currentTarget.value)} onChange={(e) => end(e.currentTarget.value)} onBlur={() => setD(null)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}
/** Curseur : suit la main pendant le geste, n'applique la valeur qu'une fois relâché. */
export function Slide({ v, set, min, max, step = 1, label, show }: { v: number; set: (n: number) => void; min: number; max: number; step?: number; label: string; show: (n: number) => string }) {
  const [d, setD] = useState<number | null>(null), moved = useRef(false), n = d ?? v, end = (e: { currentTarget: HTMLInputElement }) => { if (!moved.current) return; moved.current = false; const x = +e.currentTarget.value; setD(null); if (x !== v) set(x); };
  // valeur en texte : la réécrire à l'identique pendant le geste empêcherait le navigateur d'émettre « change »
  return <label class="freq"><span>{label}</span><input type="range" min={min} max={max} step={step} value={String(n)} aria-label={label} aria-valuetext={show(n)} style={{ '--p': `${((n - min) / (max - min)) * 100}%` }} onInput={(e) => { moved.current = true; setD(+e.currentTarget.value); }} onChange={end} onPointerUp={end} onBlur={end} /><b>{show(n)}</b></label>;
}
// Peindre un modèle prend quelques centièmes de seconde : les portraits se préparent un par image.
const wait: (() => void)[] = []; let busy = false;
const next = () => { const f = wait.shift(); if (!f) { busy = false; return; } f(); requestAnimationFrame(next); };
const later = (f: () => void) => { wait.push(f); if (!busy) { busy = true; requestAnimationFrame(next); } return () => { const i = wait.indexOf(f); if (i >= 0) wait.splice(i, 1); }; };
/** Rame entière, vue de côté. */
export function Portrait({ t, liv = null, w, h }: { t: TrainType; liv?: Livery | null; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null), k = liv && liv.body + liv.door + liv.band + liv.roof; useEffect(() => later(() => ref.current && strip(ref.current, t, liv, w, h)), [t, k, w, h]);
  return <canvas ref={ref} class="portrait" style={{ width: `${w}px`, height: `${h}px` }} role="img" aria-label={tr`${t.name}, vu de côté`} />;
}
/** Vue de trois quarts, que l'on fait tourner à la souris. */
export function Hero({ t, liv = null, w, h }: { t: TrainType; liv?: Livery | null; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null), [az, setAz] = useState(0.62), grab = useRef<[number, number] | null>(null), k = liv && liv.body + liv.door + liv.band + liv.roof;
  useEffect(() => { const f = requestAnimationFrame(() => ref.current && hero(ref.current, t, liv, w, h, az)); return () => cancelAnimationFrame(f); }, [t, k, w, h, az]);
  return <canvas ref={ref} class="heros" style={{ width: `${w}px`, height: `${h}px` }} role="img" aria-label={tr`${t.name}, vu de trois quarts. Fais glisser pour tourner autour.`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = [e.clientX, az]; }} onPointerMove={(e) => grab.current && setAz(Math.max(-1.45, Math.min(1.45, grab.current[1] - (e.clientX - grab.current[0]) * 0.006)))} onPointerUp={() => (grab.current = null)} />;
}
