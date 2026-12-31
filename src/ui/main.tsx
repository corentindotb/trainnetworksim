import '@fontsource-variable/overpass'; import '@fontsource/overpass-mono/600.css'; import './style.css';
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { DIFFS } from '../core/catalog';
import type { Region } from '../core/region';
import { Sim } from '../core/sim';
import { Game } from './game';
import { loadRegion, regionIndex, store, type RegionMeta, type SaveMeta } from './io';
import { eur, Play } from './panels';
import type { Place } from './online';

/** Aperçu de la région : eau, zones bâties et réseau réel. */
function Preview({ r }: { r: Region | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const draw = () => {
      const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio); c.width = w * d; c.height = h * d; const g = c.getContext('2d')!; g.scale(d, d); g.fillStyle = '#e9ecdf'; g.fillRect(0, 0, w, h); if (!r) return;
      const k = Math.max(w, h) / (2 * r.half * 0.94), P = (p: number[]) => { for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](w / 2 + p[i] * k, h / 2 - p[i + 1] * k); };
      const fill = (a: number[][][], c: string) => { g.fillStyle = c; g.beginPath(); for (const q of a) for (const x of q) P(x); g.fill('evenodd'); }; fill(r.forest, '#cddabb'); fill(r.urban, '#d9d0c0'); fill(r.water, '#a5cde1');
      g.lineJoin = 'round'; for (const m of ['tram', 'metro', 'rail']) { g.beginPath(); for (const e of r.real.edges) if (e.mode === m) P(e.pts); g.lineWidth = m === 'rail' ? 2.6 : 1.8; g.strokeStyle = m === 'rail' ? '#17233b' : m === 'metro' ? '#7a4fb0' : '#d1382e'; g.stroke(); }
      g.font = '700 15px "Overpass Variable"'; g.textAlign = 'center'; const boxes: number[][] = []; for (const p of [...r.places].filter((p) => p[3] < 2).sort((a, b) => a[3] - b[3] || b[4] - a[4])) { const x = w / 2 + p[1] * k, y = h / 2 - p[2] * k, q = g.measureText(p[0]).width / 2; if (boxes.length > 13 || x < q || x > w - q || y < 20 || y > h - 8 || boxes.some((b) => Math.abs(b[0] - x) < b[1] + q + 12 && Math.abs(b[2] - y) < 26)) continue; boxes.push([x, q, y]); g.lineWidth = 4; g.strokeStyle = 'rgba(247,247,240,.92)'; g.strokeText(p[0], x, y); g.fillStyle = '#17233b'; g.fillText(p[0], x, y); }
    }; draw(); const o = new ResizeObserver(draw); o.observe(c); void document.fonts.ready.then(draw); return () => o.disconnect();
  }, [r]);
  return <canvas ref={ref} class="apercu" role="img" aria-label={r ? `Carte de ${r.name} et de son réseau actuel` : 'Chargement de la carte'} />;
}

function Menu({ start }: { start: (g: Game) => void }) {
  const [regs, setRegs] = useState<RegionMeta[]>([]), [saves, setSaves] = useState<SaveMeta[]>([]), [id, setId] = useState('strasbourg'), [r, setR] = useState<Region | null>(null), [real, setReal] = useState(false), [diff, setDiff] = useState('confort'), [tab, setTab] = useState<'new' | 'world' | 'load'>('new'), [err, setErr] = useState(''), [busy, setBusy] = useState<{ t: string; f: number } | null>(null), [q, setQ] = useState(''), [found, setFound] = useState<Place[] | null>(null), [del, setDel] = useState('');
  const refresh = () => store.list().then((l) => { l.sort((a, b) => b.when - a.when); setSaves(l); return l; }).catch(() => []);
  useEffect(() => { void regionIndex().then(setRegs); void refresh().then((l) => { if (l.length) setTab('load'); }); }, []);
  useEffect(() => { if (tab !== 'new') return; let live = true; setR(null); loadRegion(id).then((x) => live && setR(x)).catch((e) => live && setErr(e.message)); return () => { live = false; }; }, [id, tab]);
  const go = async () => { if (!r) return; setBusy({ t: 'Préparation du terrain…', f: 0.9 }); await new Promise((k) => setTimeout(k, 40)); try { start(new Game(r, new Sim(r, diff, real))); } catch (e) { setErr((e as Error).message); setBusy(null); } };
  const load = async (m: SaveMeta) => { setErr(''); setBusy({ t: `Ouverture de ${m.name}…`, f: 0.6 }); try { const [x, d] = await Promise.all([loadRegion(m.region), store.read(m.id)]); start(new Game(x, new Sim(x, m.diff, false, JSON.parse(d)), m)); } catch (e) { setErr(`Cette partie ne peut pas être ouverte : ${(e as Error).message}`); setBusy(null); } };
  const find = async (e: Event) => { e.preventDefault(); if (!q.trim()) return; setErr(''); setFound(null); setBusy({ t: 'Recherche…', f: 0.3 }); try { setFound(await (await import('./online')).search(q)); } catch (x) { setErr(`Recherche impossible : ${navigator.onLine ? (x as Error).message : 'pas de connexion Internet'}`); } setBusy(null); };
  const fetchPlace = async (p: Place) => { setErr(''); setR(null); try { const x = await (await import('./online')).download(p, (t, f) => setBusy({ t, f })); setR(x); const m = (x as any).missing as string[] | undefined; if (m) setErr(`Carte jouable mais incomplète, sans : ${m.join(', ')}. Choisis à nouveau ce lieu pour redemander ce qui manque.`); } catch (x) { setErr(`Téléchargement impossible : ${(x as Error).message}`); } setBusy(null); };
  const km = r && Math.round(r.real.edges.reduce((s, e) => { let l = 0; for (let i = 2; i < e.pts.length; i += 2) l += Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1]); return s + l; }, 0) / 1000);
  return <main class="accueil"><div class="quai"><h1>Grand Réseau</h1><p>Choisis un lieu réel, trace tes lignes, fais rouler tes trains.</p>
    <div class="onglets" role="tablist">{([['load', 'Mes parties'], ['new', 'Régions prêtes'], ['world', 'Ailleurs']] as const).filter((t) => t[0] !== 'load' || saves.length).map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => { setTab(k); setErr(''); setR(null); }}>{t}</button>)}</div>
    {tab === 'new' && <ol class="plan-ligne">{regs.map((m) => <li key={m.id} class={m.id === id ? 'on' : ''}><button aria-pressed={m.id === id} onClick={() => setId(m.id)}><b>{m.name}</b><span>{m.area}</span></button></li>)}</ol>}
    {tab === 'world' && <><form class="cherche" onSubmit={find}><input aria-label="Lieu" placeholder="Ville, village ou adresse" value={q} onInput={(e) => setQ(e.currentTarget.value)} /><button class="ok" disabled={!!busy}>Chercher</button></form><p class="note">Carte de 70 km de côté, téléchargée depuis OpenStreetMap. Compte une à trois minutes, davantage si leurs serveurs sont saturés, puis le lieu reste disponible hors ligne.</p>{found && (found.length ? <ul class="parties">{found.map((p, i) => <li key={i}><button disabled={!!busy} onClick={() => fetchPlace(p)}><b>{p.name}</b><span>{p.area}</span></button></li>)}</ul> : <p>Aucun lieu trouvé. Essaie avec le nom du pays.</p>)}</>}
    {tab === 'load' && <ul class="parties">{saves.map((m) => <li key={m.id}><button disabled={!!busy} onClick={() => load(m)}><b>{m.name}</b><span>jour {m.day + 1}, {m.lines} ligne{m.lines > 1 ? 's' : ''}, {m.diff === 'libre' ? 'argent illimité' : eur(m.money)}</span></button><button class="x" aria-label={`Supprimer ${m.name}`} onClick={async () => { if (del !== m.id) return setDel(m.id); await store.remove(m.id); setDel(''); void refresh().then((l) => { if (!l.length) setTab('new'); }); }}>{del === m.id ? 'Confirmer' : '×'}</button></li>)}</ul>}
  </div><div class="vue"><Preview r={r} />{(r || tab === 'new') && <section class="depart"><h2>{r?.name ?? 'Chargement…'}</h2>{r && <p>{(r.zones.reduce((s, z) => s + z.pop, 0) / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} million d’habitants, {km} km de voies et {r.real.stations.length} gares aujourd’hui.</p>}
    <fieldset><legend>Réseau de départ</legend><label class={!real ? 'on' : ''}><input type="radio" name="res" checked={!real} onChange={() => setReal(false)} /><b>Carte vierge</b><span>Tu construis tout, le réseau réel s’affiche en filigrane.</span></label><label class={real ? 'on' : ''}><input type="radio" name="res" checked={real} onChange={() => setReal(true)} /><b>Réseau réel</b><span>Voies et gares existantes, sans train : à toi de créer les lignes.</span></label></fieldset>
    <fieldset><legend>Budget</legend>{DIFFS.map((d) => <label key={d.id} class={diff === d.id ? 'on' : ''}><input type="radio" name="bud" checked={diff === d.id} onChange={() => setDiff(d.id)} /><b>{d.label}</b><span>{d.desc}</span></label>)}</fieldset><button class="ok grand" disabled={!r || !!busy} onClick={go}>Commencer</button></section>}
    {busy && <div class="charge" role="status"><span>{busy.t}</span><i style={{ width: `${busy.f * 100}%` }} /></div>}{err && <p class="alerte flotte" role="alert">{err}</p>}</div></main>;
}

function App() {
  const [g, setG] = useState<Game | null>(null);
  useEffect(() => { (window as any).__jeu = g; const f = () => { if (g) void g.save(true); }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [g]);
  return g ? <Play key={g.saveId} g={g} quit={async () => { await g.save(true); setG(null); }} /> : <Menu start={setG} />;
}
render(<App />, document.getElementById('app')!);
