// Menu principal : la France de nuit, et toutes les pages qui mènent à une partie.
import { mot, nombre, region, tr } from '../core/langue';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { amorcer, type Compagnie } from '../core/carriere';
import { budget, DIFFS } from '../core/catalog';
import { DEFI, DEFIS, type Defi } from '../core/defis';
import type { Region } from '../core/region';
import { Sim, type Options } from '../core/sim';
import { Depart, Regions, VoletLicences } from './carriere';
import { Colonne, monterCours, Programme, retour as revenir, type Demande } from './ecole';
import { compagnie } from './compagnie';
import { aLire, Credits, lues, Nouveautes } from './credits';
import { Choix, scores } from './defis';
import { Game } from './game';
import { loadRegion, regionIndex, store, type RegionMeta, type SaveMeta } from './io';
import { OPTIONS } from './menus';
import { Musee } from './musee';
import { Nuit } from './nuit';
import type { Place } from './online';
import { ACCEPTE, dupliquer, exporter, importer, lieux, lire as ouvrirFichier, renommer, retenirLieu, type Lieu } from './parties';
import { Check, eur, Head, Name, nf, pl } from './parts';
import { Langues } from './langues';
import { Reglages, surOnglet } from './reglages';
import { reprise, setSetting, settings } from './settings';
import { jouer, morceau, musique, onMorceau } from './son';
import { Accueillir, debute, exporterCompagnie, exporterConducteur, Transfert, verifier, type Recu } from './transfert';
import { permis } from './permis';
import { guideFini, REGION_GUIDE } from './tuto';
import { UpdateBox } from './update';

const gens = (n: number) => n < 2e6 ? tr`${nombre(n / 1e6, 2)} million d’habitants` : tr`${nombre(n / 1e6, 2)} millions d’habitants`;
/** Dernière région de carrière jouée : on y revient directement. */
const derniere = () => localStorage.getItem('grand-reseau.onglet'), retenir = (t: string) => { try { localStorage.setItem('grand-reseau.onglet', t); } catch { /* sans importance */ } };
export type Open = (text: string, make: () => Promise<Game>) => Promise<void>;
type Page = 'titre' | 'neuve' | 'train' | 'car' | 'new' | 'defi' | 'world' | 'load' | 'set' | 'news' | 'credits';
const PARENT: Record<Page, Page> = { titre: 'titre', neuve: 'titre', train: 'neuve', car: 'neuve', new: 'neuve', defi: 'neuve', world: 'neuve', load: 'titre', set: 'titre', news: 'titre', credits: 'titre' };
const TITRE: Record<Page, string> = { titre: '', neuve: tr`Nouvelle partie`, train: tr`Conducteur de train`, car: tr`Carrière`, new: tr`Partie libre`, defi: tr`Défis`, world: tr`Ailleurs dans le monde`, load: tr`Charger une partie`, set: tr`Réglages`, news: tr`Nouveautés`, credits: tr`Crédits` };
const etat = (m: SaveMeta) => tr`${mot(m.regionName) !== mot(m.name) ? `${mot(m.regionName)}, ` : ''}${m.defi ? `${DEFI[m.defi]?.name ?? mot(m.defi)}, ` : ''}jour ${m.day + 1}, ${pl(m.lines, tr`ligne`, tr`lignes`)}, ${m.diff === 'libre' ? tr`argent illimité` : eur(m.money)}`;
const quand = (t: number) => new Date(t).toLocaleDateString(region, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Entrée de menu : un titre, et une ligne d'explication s'il en faut une. */
const Entree = ({ t, d, go, on, neuf, off }: { t: string; d?: string; go: () => void; on?: boolean; neuf?: boolean; off?: boolean }) => <button class={on ? 'premier' : ''} disabled={off} data-muet onPointerEnter={() => !off && jouer('survol', { v: 0.35 })} onClick={() => { jouer('ouvrir', { v: 0.7 }); go(); }}><b>{t}{neuf && <em>{__VERSION__}</em>}</b>{d && <span>{d}</span>}</button>;
/** Musique en cours, et de quoi la couper. */
function Platine() {
  const [m, setM] = useState(morceau), [muet, setMuet] = useState(settings.muet); useEffect(() => onMorceau(() => setM(morceau())), []);
  return <p class="platine">{m && !muet && <span>♪ {m}, Kevin MacLeod</span>}<button aria-pressed={muet} onClick={() => { setSetting('muet', !muet); setMuet(!muet); }}>{muet ? tr`Remettre le son` : tr`Couper le son`}</button><Langues /></p>;
}

function Partie({ m, load, redo, dire }: { m: SaveMeta; load: (m: SaveMeta) => void; redo: () => Promise<unknown>; dire: (t: string) => void }) {
  const [sur, setSur] = useState(false), [nom, setNom] = useState(false), fait = (f: () => Promise<unknown>, ko: string) => () => void f().then(redo).catch((e) => dire(tr`${ko} : ${(e as Error).message}`));
  return <li class={m.car ? 'carriere' : ''}><button class="image" onClick={() => load(m)} aria-label={tr`Ouvrir ${m.name}`}>{m.img ? <img src={m.img} alt="" width={320} height={180} /> : <i>{mot(m.regionName)}</i>}{m.car && <em>{tr`Carrière`}</em>}<span>{tr`Ouvrir`}</span></button>
    <div>{nom ? <Name v={m.name} label={tr`Nom de la partie`} auto set={(n) => { setNom(false); fait(() => renommer(m, n), tr`Nom inchangé`)(); }} fin={() => setNom(false)} /> : <b>{m.name}</b>}<span>{etat(m)}</span><small>{quand(m.when)}</small></div>
    {m.car ? <p>{tr`Liée à ta compagnie : à retrouver et à exporter depuis Carrière.`}</p> : <footer><button onClick={() => setNom(true)}>{tr`Renommer`}</button><button onClick={fait(() => dupliquer(m), tr`Copie impossible`)}>{tr`Dupliquer`}</button><button onClick={fait(() => exporter(m), tr`Export impossible`)}>{tr`Exporter`}</button><button class="rouge" onBlur={() => setSur(false)} onClick={() => (sur ? fait(() => store.remove(m.id), tr`Suppression impossible`)() : setSur(true))}>{sur ? tr`Confirmer` : tr`Supprimer`}</button></footer>}</li>;
}

export function Accueil({ open }: { open: Open }) {
  const [page, setPage] = useState<Page>('titre'), [regs, setRegs] = useState<RegionMeta[]>([]), [saves, setSaves] = useState<SaveMeta[]>([]), [pret, setPret] = useState(false), [id, setId] = useState(''), [r, setR] = useState<Region | null>(null), [real, setReal] = useState(false), [diff, setDiff] = useState('confort'), [opt, setOpt] = useState<Options>({ horaires: false, usure: true, evenements: true, chantiers: false, villes: true, contrats: true });
  const [err, setErr] = useState(''), [busy, setBusy] = useState<{ t: string; f: number } | null>(null), [q, setQ] = useState(''), [found, setFound] = useState<Place[] | null>(null), [cie, setCie] = useState(compagnie), [lic, setLic] = useState(false), [mus, setMus] = useState(false), [lire, setLire] = useState(aLire), [recu, setRecu] = useState<Recu | null>(null), ctl = useRef<AbortController | null>(null), nav = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const refresh = () => store.list().then((t) => { t.sort((a, b) => b.when - a.when); setSaves(t); return t; }).catch(() => []);
  useEffect(() => { musique('menu'); if (revenir.page) { setPage('train'); setId(revenir.page); revenir.page = ''; } void regionIndex().then(setRegs); void refresh().then((t) => { setPret(true); const p = reprise(), m = t.find((q) => q.id === p); if (m) load(m); else if (p === ':set') { surOnglet('jeu'); aller('set'); } }); return () => ctl.current?.abort(); }, []);
  const choix = page === 'car' || page === 'new' || page === 'defi';
  useEffect(() => { if (!choix || !id) return; let live = true; if (r?.id !== id) setR(null); loadRegion(id).then((x) => live && setR(x)).catch((e) => live && setErr(e.message)); return () => { live = false; }; }, [id, choix]);
  const cancel = () => { ctl.current?.abort(); ctl.current = null; setBusy(null); setErr(''); };
  const aller = (p: Page) => { setErr(''); setPage(p); if (p === 'news') { lues(); setLire(false); } if (p === 'car') { const k = (derniere() ?? '').split(' ')[1]; setId(cie ? (cie.fiefs[k] ? k : Object.keys(cie.fiefs)[0]) : ''); } else if (p !== page) { setId(''); setR(null); } };
  const retour = () => { jouer('fermer', { v: 0.6 }); if (recu) return setRecu(null); if (lic) return setLic(false); if (mus) return setMus(false); if (busy) return cancel(); if (((choix || page === 'train') && id) || (page === 'world' && r)) { setId(''); setR(null); setErr(''); return; } aller(PARENT[page]); };
  // clavier : flèches pour passer d'une entrée à l'autre, Échap pour revenir
  const cle = useRef<(e: KeyboardEvent) => void>(() => 0); cle.current = (e) => { const el = e.target as HTMLElement; if (el.closest?.('input,select,textarea')) return; if (e.key === 'Escape') { if (page !== 'titre' || mus || lic || recu || busy) retour(); return; } const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d || mus || lic || recu || el.closest?.('[role=tabpanel],.generique')) return; const L = [...(nav.current?.querySelectorAll<HTMLButtonElement>('.entrees button:not(:disabled),.plan-ligne button,.parties button') ?? [])]; if (!L.length) return; e.preventDefault(); const i = L.indexOf(document.activeElement as HTMLButtonElement); L[(i + d + L.length) % L.length].focus(); jouer('survol', { v: 0.35 }); };
  useEffect(() => { const f = (e: KeyboardEvent) => cle.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  /** Tâche interrompue par « Annuler » : son résultat, même tardif, est ignoré. */
  const task = async (t: string, f: (sig: AbortSignal) => Promise<void>, fail: string) => { ctl.current?.abort(); const c = (ctl.current = new AbortController()); setErr(''); setBusy({ t, f: 0.05 }); try { await f(c.signal); } catch (e) { if (!c.signal.aborted) setErr(tr`${fail} : ${navigator.onLine ? (e as Error).message : tr`pas de connexion Internet`}`); } if (ctl.current === c) { ctl.current = null; setBusy(null); } };
  const jeu = (t: string, f: () => Promise<Game>, ko = '') => { setErr(''); void open(t, f).catch((e) => setErr(ko ? tr`${ko} : ${(e as Error).message}` : (e as Error).message)); };
  const go = () => { retenir(''); if (r) jeu(tr`Préparation du terrain`, async () => new Game(r, new Sim(r, diff, real, undefined, { ...opt }))); };
  const relever = (d: Defi) => r && jeu(d.name, async () => new Game(r, new Sim(r, 'realiste', d.real, undefined, { ...opt }, d)));
  const lancer = (x: Region, c: Compagnie) => { retenir(`car ${x.id}`); jeu(c.nom, async () => { const s = new Sim(x, 'carriere', false, undefined, { horaires: false, usure: true, evenements: true, chantiers: false, villes: true, contrats: true }); s.engager({ lic: [...c.lic], etapes: [] }); const e = amorcer(s); if (e) throw new Error(e); s.liv = c.liv; s.carnet.cle = `c-${x.id}-${Date.now()}`; return new Game(x, s); }); };
  const guider = () => { retenir(''); jeu(tr`Partie guidée`, async () => { const x = await loadRegion(REGION_GUIDE), g = new Game(x, new Sim(x, 'confort', false, undefined, { horaires: false, usure: false, evenements: false, chantiers: false, villes: false, contrats: false })); g.saveName = tr`Partie guidée`; g.panel = null; g.guide = 0; return g; }); };
  const conduire = (q: Demande, nom: string) => jeu(nom, () => monterCours(q), tr`Départ impossible`);
  const load = (m: SaveMeta) => { retenir(m.car ? `car ${m.region}` : ''); jeu(tr`Ouverture de ${m.name}`, async () => { const [x, d] = await Promise.all([loadRegion(m.region), store.read(m.id)]); const s = new Sim(x, m.diff, false, JSON.parse(d)); if (s.car) s.car.lic = [...(compagnie()?.lic ?? s.car.lic)]; return new Game(x, s, m); }, tr`Cette partie ne peut pas être ouverte`); };
  const find = (e: Event) => { e.preventDefault(); if (!q.trim()) return; setFound(null); void task(tr`Recherche du lieu`, async (sig) => { const l = await (await import('./online')).search(q, sig); if (!sig.aborted) setFound(l); }, tr`Recherche impossible`); };
  const fetchPlace = (p: Place) => { setR(null); void task(tr`Connexion à OpenStreetMap`, async (sig) => {
    const x = await (await import('./online')).download(p, sig, (t, f) => { if (!sig.aborted) setBusy({ t, f }); }); if (sig.aborted) return; setR(x); const m = (x as any).missing as string[] | undefined;
    if (m) setErr(tr`Carte jouable mais incomplète, sans : ${m.join(', ')}. Choisis à nouveau ce lieu pour redemander ce qui manque.`); else retenirLieu({ id: x.id, name: p.name, area: p.area });
  }, tr`Téléchargement impossible`); };
  const reopen = (k: Lieu) => { setR(null); void task(tr`Ouverture de ${k.name}`, async (sig) => { const x = await loadRegion(k.id); if (!sig.aborted) setR(x); }, tr`Lieu illisible`); };
  /** Un fichier reçu se reconnaît tout seul : une partie rejoint les autres, une carrière demande d'abord confirmation. */
  const prendre = (f?: File) => { if (f) void task(tr`Lecture du fichier`, async (sig) => { try { const o = await ouvrirFichier(f), q = o.genre ? await verifier(o) : await importer(o); if (sig.aborted) return void refresh(); jouer('valider', { v: 0.7 }); if ('genre' in q) setRecu(q); else { await refresh(); if (page !== 'load') aller('load'); } } catch (e) { if (sig.aborted) return; jouer('refus', { v: 0.7 }); setErr(tr`Import impossible : ${(e as Error).message}.`); } }, ''); };
  const installe = () => { const c = compagnie(), k = recu!.genre === 'compagnie'; setRecu(null); jouer('valider', { v: 0.7 }); setCie(c); void refresh(); setErr(''); if (k) { retenir(''); setPage('car'); setId(Object.keys(c!.fiefs)[0]); } else { setPage('train'); setId(''); } };
  const entrer = () => file.current?.click();

  const S = scores(), best = (k: string) => DEFIS.filter((d) => d.region === k).reduce((a, d) => a + (S[d.id]?.e ?? 0), 0), liste = page === 'defi' ? regs.filter((m) => DEFIS.some((d) => d.region === m.id)) : page === 'car' && !cie ? regs.filter((m) => m.id !== 'france') : regs, der = saves[0], neuf = pret && !guideFini() && !saves.length && !cie, volet = ((choix || page === 'train') && !!id) || (page === 'world' && !!r), meta = regs.find((m) => m.id === id);
  const vise = page === 'world' ? (r ? { lon: r.lon, lat: r.lat, half: r.half } : null) : choix && meta && !meta.grand ? { lon: meta.lon, lat: meta.lat, half: 35000 } : null, km = r && Math.round(r.real.edges.reduce((s, e) => { let l = 0; for (let i = 2; i < e.pts.length; i += 2) l += Math.hypot(e.pts[i] - e.pts[i - 2], e.pts[i + 1] - e.pts[i - 1]); return s + l; }, 0) / 1000);
  const large = page === 'load' || page === 'set' || page === 'news' || page === 'credits', poser = (k: string) => { setErr(''); setId(k); };
  let corps: ComponentChildren;
  if (page === 'titre') corps = <nav class="entrees" aria-label={tr`Menu principal`}>{der && <Entree on t={tr`Continuer`} d={tr`${der.name}, jour ${der.day + 1}`} go={() => load(der)} />}{neuf && <Entree on t={tr`Partie guidée`} d={tr`Première fois ici ? Une voie, une ligne, tes premiers trains, pas à pas.`} go={guider} />}<Entree t={tr`Nouvelle partie`} go={() => aller('neuve')} /><Entree t={tr`Charger une partie`} go={() => aller('load')} /><Entree t={tr`Musée et succès`} go={() => setMus(true)} /><Entree t={tr`Réglages`} go={() => aller('set')} /><Entree t={tr`Nouveautés`} neuf={lire} go={() => aller('news')} /><Entree t={tr`Crédits`} go={() => aller('credits')} />{window.bureau && <Entree t={tr`Quitter`} go={() => window.bureau!.quit?.()} />}</nav>;
  else if (page === 'neuve') corps = <nav class="entrees detaillees" aria-label={tr`Genre de partie`}><Entree t={tr`Carrière`} d={cie ? tr`${cie.nom} : étoiles, licences et nouvelles régions` : tr`Une petite ligne, un seul modèle de train, et une compagnie à faire grandir`} go={() => aller('car')} /><Entree t={tr`Conducteur de train`} d={tr`L’école de conduite, puis une carrière du tramway au TGV`} go={() => aller('train')} /><Entree t={tr`Partie libre`} d={tr`Une région réelle, ton budget, tes options`} go={() => aller('new')} /><Entree t={tr`Défis`} d={tr`${DEFIS.length} situations à résoudre dans un temps donné`} go={() => aller('defi')} /><Entree t={tr`Ailleurs dans le monde`} d={tr`N’importe quelle ville, téléchargée depuis OpenStreetMap`} go={() => aller('world')} /><Entree t={tr`Partie guidée`} d={tr`Les bases, pas à pas, en dix minutes`} go={guider} /></nav>;
  else if (page === 'train') corps = <Colonne id={id} set={poser} outils={<Transfert sortir={debute(permis()) ? undefined : exporterConducteur} entrer={entrer} dire={setErr} />} />;
  else if (page === 'car') corps = <Regions regs={regs} id={id} set={poser} c={cie} licences={() => setLic(true)} outils={<Transfert sortir={cie ? () => exporterCompagnie(cie) : undefined} entrer={entrer} dire={setErr} />} />;
  else if (page === 'new' || page === 'defi') corps = <><p class="note">{page === 'new' ? tr`Choisis une région dans la liste ou sur la carte.` : tr`Chaque défi a son budget, son échéance et trois étoiles à gagner.`}</p><ol class="plan-ligne">{liste.map((m, i) => <li key={m.id} class={m.id === id ? 'on' : ''} style={{ '--i': i }}><button aria-pressed={m.id === id} onClick={() => poser(m.id)}><b>{mot(m.name)}</b><span>{page === 'defi' ? <em class="total">★ {best(m.id)} / {3 * DEFIS.filter((d) => d.region === m.id).length}</em> : mot(m.area)}</span></button></li>)}</ol></>;
  else if (page === 'world') { const mine = lieux(); corps = <><form class="cherche" onSubmit={find}><input aria-label={tr`Lieu`} placeholder={tr`Ville, village ou adresse`} value={q} onInput={(e) => setQ(e.currentTarget.value)} /><button class="ok" disabled={!!busy}>{tr`Chercher`}</button></form><p class="note">{tr`Carte de 70 km de côté, téléchargée depuis OpenStreetMap. Compte une à trois minutes, davantage si leurs serveurs sont saturés. Tu peux annuler à tout moment.`}</p>{found && (found.length ? <ul class="parties">{found.map((p, i) => <li key={i} style={{ '--i': i }}><button disabled={!!busy} onClick={() => fetchPlace(p)}><b>{p.name}</b><span>{p.area}</span></button></li>)}</ul> : <p>{tr`Aucun lieu trouvé. Essaie avec le nom du pays.`}</p>)}{mine.length > 0 && <><h2 class="sous">{tr`Déjà téléchargés`}</h2><ul class="parties">{mine.map((k, i) => <li key={k.id} style={{ '--i': i }}><button disabled={!!busy} onClick={() => reopen(k)}><b>{k.name}</b><span>{k.area}</span></button></li>)}</ul></>}</>; }
  else if (page === 'load') corps = <><p class="note">{saves.length ? tr`${pl(saves.length, tr`partie enregistrée`, tr`parties enregistrées`)}, de la plus récente à la plus ancienne.` : tr`Aucune partie pour l’instant.`}</p><p class="note">{tr`Exporter crée un fichier à garder ou à donner. Importer l’ajoute à tes parties, sans rien remplacer.`}</p><button class="secondaire" onClick={entrer}>{tr`Importer un fichier`}</button></>;
  else corps = <p class="note">{page === 'set' ? tr`Ils s’appliquent à toutes tes parties.` : page === 'news' ? tr`Tu joues à la version ${__VERSION__}.` : ''}</p>;

  return <main class="accueil nocturne"><Nuit r={r} vise={vise} sombre={large} cadre={{ g: 430, d: volet ? 400 : 0 }} villes={choix ? liste.filter((m) => !m.grand) : undefined} choisir={choix ? poser : undefined} />
    <div class={`colonne ${page}`} ref={nav}>{page === 'titre' ? <h1>Grand<br />Réseau</h1> : <header><button class="retour" data-muet onClick={retour}>‹ {volet && page === 'train' ? TITRE.train : volet && page !== 'world' ? tr`Toutes les régions` : PARENT[page] === 'titre' ? tr`Menu` : TITRE[PARENT[page]]}</button><h1>{TITRE[page]}</h1></header>}<div class="page" key={page}>{corps}</div>{page === 'titre' && <div class="bas"><UpdateBox /><small>{tr`Version ${__VERSION__}`}</small></div>}</div>
    {large && <section class={`grand-volet ${page}`} key={page}>{page === 'load' ? (saves.length ? <ul class="galerie">{saves.map((m) => <Partie key={m.id} m={m} load={load} redo={refresh} dire={setErr} />)}</ul> : <p class="vide">{tr`Tes parties apparaîtront ici, avec une image de leur carte.`}<button class="ok" onClick={() => aller('neuve')}>{tr`Commencer une partie`}</button></p>) : page === 'set' ? <Reglages /> : page === 'news' ? <Nouveautes /> : <Credits />}</section>}
    {volet && page === 'train' && <Programme key={id} id={id} close={retour} partir={conduire} busy={!!busy} />}{volet && page !== 'train' && <section class="depart" key={r?.id ?? id}><Head kicker={mot(r?.area ?? meta?.area ?? '')} close={retour}><h2>{r || meta ? mot((r ?? meta)!.name) : tr`Chargement…`}</h2></Head>{r && <p>{tr`${gens(r.zones.reduce((s, z) => s + z.pop, 0))}, ${nf(km!)} km de voies et ${r.real.stations.length} gares aujourd’hui.`}</p>}
      {page === 'car' ? <Depart r={r} c={cie} save={saves.find((m) => m.car && m.region === id)} set={setCie} busy={!!busy} start={lancer} load={load} /> : page === 'defi' ? r && <Choix key={r.id} region={r.id} start={relever} busy={!!busy} /> : <>
        <fieldset><legend>{tr`Réseau de départ`}</legend><label class={!real ? 'on' : ''}><input type="radio" name="res" checked={!real} onChange={() => setReal(false)} /><b>{tr`Carte vierge`}</b><span>{tr`Tu construis tout, le réseau réel s’affiche en filigrane.`}</span></label><label class={real ? 'on' : ''}><input type="radio" name="res" checked={real} onChange={() => setReal(true)} /><b>{tr`Réseau réel`}</b><span>{tr`Voies et gares existantes, sans train : à toi de créer les lignes.`}</span></label></fieldset>
        <fieldset><legend>{tr`Budget`}</legend>{DIFFS.map((d) => budget(d, r?.grand, real)).map((d) => <label key={d.id} class={diff === d.id ? 'on' : ''}><input type="radio" name="bud" checked={diff === d.id} onChange={() => setDiff(d.id)} /><b>{d.label}</b><span>{d.desc}</span></label>)}</fieldset>
        <fieldset><legend>{tr`Options, modifiables en cours de partie`}</legend>{OPTIONS.map(([k, t, d]) => <Check key={k} t={t} d={d} v={opt[k]} set={(v) => setOpt({ ...opt, [k]: v })} />)}</fieldset>
        <footer><button class="ok grand" disabled={!r || !!busy} onClick={go}>{tr`Commencer`}</button></footer></>}</section>}
    {page === 'titre' && <Platine />}
    {busy && <div class="charge"><span role="status">{busy.t}</span><button onClick={cancel}>{tr`Annuler`}</button><i><b style={{ width: `${busy.f * 100}%` }} /></i></div>}{err && <p class="alerte flotte" role="alert">{err}</p>}
    <input ref={file} type="file" accept={ACCEPTE} hidden onChange={(e) => { prendre(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />{recu && <Accueillir q={recu} regs={regs} close={() => setRecu(null)} fait={installe} dire={setErr} />}
    {lic && cie && <VoletLicences c={cie} set={setCie} close={() => setLic(false)} />}{mus && <Musee close={() => setMus(false)} liv={cie?.liv} />}</main>;
}
