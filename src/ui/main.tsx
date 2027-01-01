import '@fontsource-variable/overpass'; import '@fontsource/overpass-mono/600.css'; import './style.css';
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { budget, DIFFS } from '../core/catalog';
import { DEFIS, type Defi } from '../core/defis';
import type { Region } from '../core/region';
import { Sim, type Options } from '../core/sim';
import { Choix, scores } from './defis';
import { Game } from './game';
import { loadRegion, regionIndex, store, type RegionMeta, type SaveMeta } from './io';
import { Loading, OPTIONS, SettingsForm } from './menus';
import type { Place } from './online';
import { Play } from './panels';
import { Check, eur, Head, nf, Seg } from './parts';
import { Preview } from './preview';
import { settings, startSettings } from './settings';
import { UpdateBox } from './update';

interface Known { id: string; name: string; area: string }
/** Lieux déjà téléchargés : ils restent jouables sans connexion. */
const known = (): Known[] => { try { return JSON.parse(localStorage.getItem('grand-reseau.lieux') ?? '[]'); } catch { return []; } };
const people = (n: number) => `${(n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} million${n >= 2e6 ? 's' : ''}`;
type Open = (text: string, make: () => Promise<Game>) => Promise<void>;
type Tab = 'new' | 'world' | 'load';

function Menu({ open }: { open: Open }) {
  const [regs, setRegs] = useState<RegionMeta[]>([]), [saves, setSaves] = useState<SaveMeta[]>([]), [id, setId] = useState('strasbourg'), [r, setR] = useState<Region | null>(null), [real, setReal] = useState(false), [diff, setDiff] = useState('confort'), [opt, setOpt] = useState<Options>({ horaires: false, usure: true, evenements: true, chantiers: false, villes: true, contrats: true }), [tab, setTab] = useState<Tab>('new'), [err, setErr] = useState(''), [busy, setBusy] = useState<{ t: string; f: number } | null>(null), [q, setQ] = useState(''), [found, setFound] = useState<Place[] | null>(null), [del, setDel] = useState(''), [hov, setHov] = useState(''), [set, setSet] = useState(false), [dare, setDare] = useState(false), ctl = useRef<AbortController | null>(null);
  const refresh = () => store.list().then((l) => { l.sort((a, b) => b.when - a.when); setSaves(l); return l; }).catch(() => []);
  useEffect(() => { void regionIndex().then(setRegs); void refresh().then((l) => { if (l.length) setTab('load'); }); return () => ctl.current?.abort(); }, []);
  // fond : la région choisie, ou celle de la partie survolée
  const back = tab === 'new' ? id : tab === 'load' ? hov || saves[0]?.region : undefined;
  useEffect(() => { if (!back) return; let live = true; if (r?.id !== back) setR(null); loadRegion(back).then((x) => live && setR(x)).catch((e) => live && tab === 'new' && setErr(e.message)); return () => { live = false; }; }, [back]);
  const cancel = () => { ctl.current?.abort(); ctl.current = null; setBusy(null); setErr(''); };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (set) setSet(false); else if (busy) cancel(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [set, busy]);
  /** Tâche interrompue par « Annuler » : son résultat, même tardif, est ignoré. */
  const task = async (t: string, f: (sig: AbortSignal) => Promise<void>, fail: string) => { ctl.current?.abort(); const c = (ctl.current = new AbortController()); setErr(''); setBusy({ t, f: 0.05 }); try { await f(c.signal); } catch (e) { if (!c.signal.aborted) setErr(`${fail} : ${navigator.onLine ? (e as Error).message : 'pas de connexion Internet'}`); } if (ctl.current === c) { ctl.current = null; setBusy(null); } };
  const go = () => r && open('Préparation du terrain', async () => new Game(r, new Sim(r, diff, real, undefined, { ...opt }))).catch((e) => setErr((e as Error).message));
  const relever = (d: Defi) => r && open(d.name, async () => new Game(r, new Sim(r, 'realiste', d.real, undefined, { ...opt }, d))).catch((e) => setErr((e as Error).message)), S = scores(), defis = DEFIS.some((q) => q.region === id), best = (k: string) => DEFIS.filter((q) => q.region === k).reduce((a, q) => a + (S[q.id]?.e ?? 0), 0);
  const load = (m: SaveMeta) => { setErr(''); void open(`Ouverture de ${m.name}`, async () => { const [x, d] = await Promise.all([loadRegion(m.region), store.read(m.id)]); return new Game(x, new Sim(x, m.diff, false, JSON.parse(d)), m); }).catch((e) => setErr(`Cette partie ne peut pas être ouverte : ${(e as Error).message}`)); };
  const find = (e: Event) => { e.preventDefault(); if (!q.trim()) return; setFound(null); void task('Recherche du lieu', async (sig) => { const l = await (await import('./online')).search(q, sig); if (!sig.aborted) setFound(l); }, 'Recherche impossible'); };
  const fetchPlace = (p: Place) => { setR(null); void task('Connexion à OpenStreetMap', async (sig) => {
    const x = await (await import('./online')).download(p, sig, (t, f) => { if (!sig.aborted) setBusy({ t, f }); }); if (sig.aborted) return; setTab('world'); setR(x); const m = (x as any).missing as string[] | undefined;
    if (m) setErr(`Carte jouable mais incomplète, sans : ${m.join(', ')}. Choisis à nouveau ce lieu pour redemander ce qui manque.`); else localStorage.setItem('grand-reseau.lieux', JSON.stringify([{ id: x.id, name: p.name, area: p.area }, ...known().filter((k) => k.id !== x.id)].slice(0, 30)));
  }, 'Téléchargement impossible'); };
  const reopen = (k: Known) => { setR(null); void task(`Ouverture de ${k.name}`, async (sig) => { const x = await loadRegion(k.id); if (!sig.aborted) setR(x); }, 'Lieu illisible'); };
  const km = r && Math.round(r.real.edges.reduce((s, e) => { let l = 0; for (let i = 2; i < e.pts.length; i += 2) l += Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1]); return s + l; }, 0) / 1000), mine = tab === 'world' ? known() : [], tabs = ([['load', 'Mes parties'], ['new', 'Régions prêtes'], ['world', 'Ailleurs']] as [Tab, string][]).filter((t) => t[0] !== 'load' || saves.length);
  return <main class="accueil"><div class="colonne"><h1>Grand Réseau</h1><p>Choisis un lieu réel, trace tes lignes, fais rouler tes trains.</p>
    <div class="onglets" role="tablist">{tabs.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => { if (k === tab) return; setTab(k); setErr(''); if (k === 'world') setR(null); }}>{t}</button>)}</div>
    <div class="page" key={tab}>
      {tab === 'new' && <ol class="plan-ligne">{regs.map((m, i) => <li key={m.id} class={m.id === id ? 'on' : ''} style={{ '--i': i }}><button aria-pressed={m.id === id} onClick={() => setId(m.id)}><b>{m.name}</b><span>{m.area}{best(m.id) > 0 && <em class="total">★ {best(m.id)} / {3 * DEFIS.filter((q) => q.region === m.id).length}</em>}</span></button></li>)}</ol>}
      {tab === 'world' && <><form class="cherche" onSubmit={find}><input aria-label="Lieu" placeholder="Ville, village ou adresse" value={q} onInput={(e) => setQ(e.currentTarget.value)} /><button class="ok" disabled={!!busy}>Chercher</button></form><p class="note">Carte de 70 km de côté, téléchargée depuis OpenStreetMap. Compte une à trois minutes, davantage si leurs serveurs sont saturés. Tu peux annuler à tout moment.</p>{found && (found.length ? <ul class="parties">{found.map((p, i) => <li key={i} style={{ '--i': i }}><button disabled={!!busy} onClick={() => fetchPlace(p)}><b>{p.name}</b><span>{p.area}</span></button></li>)}</ul> : <p>Aucun lieu trouvé. Essaie avec le nom du pays.</p>)}
        {mine.length > 0 && <><h2 class="sous">Déjà téléchargés</h2><ul class="parties">{mine.map((k, i) => <li key={k.id} style={{ '--i': i }}><button disabled={!!busy} onClick={() => reopen(k)}><b>{k.name}</b><span>{k.area}</span></button></li>)}</ul></>}</>}
      {tab === 'load' && <ul class="parties">{saves.map((m, i) => <li key={m.id} style={{ '--i': i }}><button onPointerEnter={() => setHov(m.region)} onClick={() => load(m)}><b>{m.name}</b><span>{m.regionName !== m.name ? `${m.regionName}, ` : ''}{m.defi ? `${m.defi}, ` : ''}jour {m.day + 1}, {m.lines} ligne{m.lines > 1 ? 's' : ''}, {m.diff === 'libre' ? 'argent illimité' : eur(m.money)}</span></button><button class="x" aria-label={`Supprimer ${m.name}`} onBlur={() => setDel('')} onClick={async () => { if (del !== m.id) return setDel(m.id); await store.remove(m.id); setDel(''); void refresh().then((l) => { if (!l.length) setTab('new'); }); }}>{del === m.id ? 'Confirmer' : '×'}</button></li>)}</ul>}
    </div><UpdateBox /><div class="pied"><button onClick={() => setSet(true)}>Réglages</button>{window.bureau && <button onClick={() => window.bureau!.quit?.()}>Quitter le jeu</button>}<small>{__VERSION__}</small></div>
  </div><div class="vue"><Preview r={r} />{(tab === 'new' || (r && tab === 'world')) && <section class="depart" key={r?.id ?? '-'}><Head kicker={r?.area ?? ''} close={tab === 'world' ? () => { setR(null); setErr(''); } : undefined}><h2>{r?.name ?? 'Chargement…'}</h2></Head>{r && <p>{people(r.zones.reduce((s, z) => s + z.pop, 0))} d’habitants, {nf(km!)} km de voies et {r.real.stations.length} gares aujourd’hui.</p>}
    {tab === 'new' && defis && <Seg label="Type de partie" v={dare} o={[[false, 'Partie libre'], [true, 'Défis']]} set={setDare} />}{tab === 'new' && dare && defis ? r && <Choix key={r.id} region={r.id} start={relever} busy={!!busy} /> : <>
    <fieldset><legend>Réseau de départ</legend><label class={!real ? 'on' : ''}><input type="radio" name="res" checked={!real} onChange={() => setReal(false)} /><b>Carte vierge</b><span>Tu construis tout, le réseau réel s’affiche en filigrane.</span></label><label class={real ? 'on' : ''}><input type="radio" name="res" checked={real} onChange={() => setReal(true)} /><b>Réseau réel</b><span>Voies et gares existantes, sans train : à toi de créer les lignes.</span></label></fieldset>
    <fieldset><legend>Budget</legend>{DIFFS.map((d) => budget(d, r?.grand, real)).map((d) => <label key={d.id} class={diff === d.id ? 'on' : ''}><input type="radio" name="bud" checked={diff === d.id} onChange={() => setDiff(d.id)} /><b>{d.label}</b><span>{d.desc}</span></label>)}</fieldset>
    <fieldset><legend>Options, modifiables en cours de partie</legend>{OPTIONS.map(([k, t, d]) => <Check key={k} t={t} d={d} v={opt[k]} set={(v) => setOpt({ ...opt, [k]: v })} />)}</fieldset>
    <footer>{tab === 'world' && <button class="grand" onClick={() => { setR(null); setErr(''); }}>Annuler</button>}<button class="ok grand" disabled={!r || !!busy} onClick={go}>Commencer</button></footer></>}</section>}
    {busy && <div class="charge"><span role="status">{busy.t}</span><button onClick={cancel}>Annuler</button><i><b style={{ width: `${busy.f * 100}%` }} /></i></div>}{err && <p class="alerte flotte" role="alert">{err}</p>}</div>
    {set && <div class="voile" onClick={(e) => e.target === e.currentTarget && setSet(false)}><section class="fiche pause"><Head kicker="S’appliquent à toutes tes parties" close={() => setSet(false)}><h2>Réglages</h2></Head><SettingsForm /><footer><button class="ok" onClick={() => setSet(false)}>Fermer</button></footer></section></div>}</main>;
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, settings.anim ? ms : Math.min(ms, 40)));
interface Job { t: string; f: number; out?: boolean }
function App() {
  const [g, setG] = useState<Game | null>(null), [job, setJob] = useState<Job | null>(null), lift = async (t: string) => { setJob({ t, f: 1 }); await wait(750); setJob({ t, f: 1, out: true }); await wait(320); setJob(null); };
  useEffect(() => { (window as any).__jeu = g; const f = () => { if (g) void g.save(true); }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [g]);
  const open: Open = async (t, make) => {
    setJob({ t, f: 0.35 }); await wait(700); let x: Game; try { x = await make(); } catch (e) { setJob(null); throw e; }
    setJob({ t: 'Affichage de la carte', f: 0.75 }); await wait(250); setG(x); for (const t0 = performance.now(); !x.shown && performance.now() - t0 < 3500; ) await new Promise((ok) => setTimeout(ok, 50)); await lift('En voiture !');
  };
  const quit = async (lose = false) => {
    if (!g || job) return; g.setSpeed(0); setJob({ t: lose ? 'Fermeture de la partie' : 'Enregistrement de la partie', f: 0.45 }); await wait(700);
    if (!lose && !(await g.save(true))) { g.unsaved = true; g.menu = 'pause'; setJob(null); g.emit(); return; } setG(null); await lift('Retour à l’accueil');
  };
  return <>{g ? <Play key={g.saveId} g={g} quit={quit} /> : <Menu open={open} />}{job && <Loading text={job.t} f={job.f} out={job.out} />}</>;
}
startSettings();
render(<App />, document.getElementById('app')!);
