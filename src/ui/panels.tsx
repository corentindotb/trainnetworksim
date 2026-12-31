import type { ComponentChildren } from 'preact';
import { useEffect, useReducer, useState } from 'preact/hooks';
import { KINDS, LINE_COLORS, STATION, TRAIN, TRAINS, type TrackKind } from '../core/catalog';
import type { Cat, Line } from '../core/sim';
import { SPEEDS, type Game, type Tool } from './game';

const nf = (n: number, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
export const eur = (n: number) => { const a = Math.abs(n); return a >= 1e9 ? `${nf(n / 1e9, 2)} Md€` : a >= 1e5 ? `${nf(n / 1e6, 1)} M€` : `${nf(n / 1e3)} k€`; };
const hm = (t: number) => { const m = Math.floor((t / 60) % 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const mn = (s: number) => (s < 60 ? 'à l’heure' : `+${Math.round(s / 60)} min`);

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>;
const I = {
  select: 'M5 3l14 8-6 2-3 6z', track: 'M8 3L5 21M16 3l3 18M7.3 7h9.4M6.6 12h10.8M5.8 17h12.4', station: 'M4 21V10l8-5 8 5v11M4 21h16M9 21v-6h6v6M12 9v.01', line: 'M5 19a2 2 0 100-4 2 2 0 000 4zM19 9a2 2 0 100-4 2 2 0 000 4zM7 17h6a4 4 0 004-4V9', demolish: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10h-2',
};
const Seg = <T extends string | number | boolean>({ v, o, set, label }: { v: T; o: [T, string][]; set: (v: T) => void; label: string }) => <div class="seg" role="group" aria-label={label}>{o.map(([k, l]) => <button key={String(k)} class={k === v ? 'on' : ''} aria-pressed={k === v} onClick={() => set(k)}>{l}</button>)}</div>;
const Step = ({ v, set, min, max, label }: { v: number; set: (n: number) => void; min: number; max: number; label: string }) => <span class="step"><button aria-label={`Moins : ${label}`} disabled={v <= min} onClick={() => set(v - 1)}>−</button><b>{v}</b><button aria-label={`Plus : ${label}`} disabled={v >= max} onClick={() => set(v + 1)}>+</button></span>;
const Stat = ({ l, v, bad }: { l: string; v: ComponentChildren; bad?: boolean }) => <div class="stat"><span>{l}</span><b class={bad ? 'bad' : ''}>{v}</b></div>;
const Head = ({ kicker, children, close }: { kicker: string; children: ComponentChildren; close: () => void }) => <header><div><small>{kicker}</small>{children}</div><button class="x" aria-label="Fermer" onClick={close}>×</button></header>;
const Name = ({ v, set, label }: { v: string; set: (s: string) => void; label: string }) => <input class="nom" aria-label={label} value={v} maxLength={40} onChange={(e) => set(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;

function Top({ g, quit }: { g: Game; quit: () => void }) {
  const s = g.sim, y = s.hist[s.hist.length - 1], res = y ? Object.entries(y.led).reduce((a, [k, v]) => (k === 'travaux' || k === 'materiel' ? a : a + v), 0) : null;
  return <div class="top">
    <div class="lieu"><b>{g.saveName}</b><small>{s.diff.label}</small></div>
    <div class="heure"><time>{hm(s.time)}</time><small>jour {s.day + 1}</small>
      <div class="vit" role="group" aria-label="Vitesse du temps">{SPEEDS.map((_, i) => <button key={i} class={g.speed === i ? 'on' : ''} aria-pressed={g.speed === i} title={i ? `Vitesse ${i} (touche ${i})` : 'Pause (espace)'} aria-label={i ? `Vitesse ${i}` : 'Pause'} onClick={() => g.setSpeed(i)}>{i ? '▸'.repeat(i) : '❚❚'}</button>)}</div></div>
    <div class="chiffres">
      <button onClick={() => { g.panel = g.panel === 'money' ? null : 'money'; g.emit(); }}><small>Trésorerie</small><b class={s.money < 0 ? 'bad' : ''}>{s.diff.infinite ? 'illimitée' : eur(s.money)}</b></button>
      <button onClick={() => { g.panel = g.panel === 'money' ? null : 'money'; g.emit(); }}><small>Résultat mensuel</small><b class={res !== null && res < 0 ? 'bad' : ''}>{res === null ? 'dès demain' : eur(res)}</b></button>
      <button onClick={() => { g.panel = g.panel === 'lines' ? null : 'lines'; g.emit(); }}><small>Voyageurs</small><b>{nf(s.paxDay)}{y && <i> / {nf(y.pax)} hier</i>}</b></button>
    </div>
    <div class="menu"><button onClick={() => { g.panel = g.panel === 'lines' ? null : 'lines'; g.emit(); }}>Lignes</button><button onClick={() => { g.panel = g.panel === 'help' ? null : 'help'; g.emit(); }}>Aide</button><button onClick={() => g.save()}>Enregistrer</button><button onClick={quit}>Menu</button></div>
  </div>;
}

const TOOLS: [Tool, string, string][] = [['select', 'Consulter', 'S'], ['track', 'Voie', 'V'], ['station', 'Gare', 'G'], ['line', 'Ligne', 'L'], ['demolish', 'Démolir', 'X']];
const Tools = ({ g }: { g: Game }) => <nav class="outils" aria-label="Outils">{TOOLS.map(([t, l, k]) => <button key={t} class={g.tool === t ? 'on' : ''} aria-pressed={g.tool === t} title={`${l} (${k})`} onClick={() => g.setTool(t)}><Icon d={I[t]} /><span>{l}</span></button>)}<button title="Annuler (Ctrl+Z)" onClick={() => g.undo()}><Icon d={I.undo} /><span>Annuler</span></button></nav>;

function Bar({ g }: { g: Game }) {
  const t = g.tool, up = (f: () => void) => { f(); g.emit(); };
  if (t === 'track') {
    const o = g.track, p = g.plan, K = KINDS[o.kind];
    return <div class="barre"><div class="opts">
      <label>Type<select value={o.kind} onChange={(e) => g.setKind(e.currentTarget.value as TrackKind)}>{Object.entries(KINDS).map(([k, q]) => <option key={k} value={k}>{q.label}, {q.v} km/h</option>)}</select></label>
      <Seg label="Nombre de voies" v={o.tracks} o={[[1, 'Voie unique'], [2, 'Double voie']]} set={(v) => up(() => { o.tracks = v; g.replan(); })} />
      <Seg label="Niveau" v={o.level} o={[['auto', 'Au sol'], ['viaduc', 'Viaduc'], ['tunnel', 'Tunnel']]} set={(v) => up(() => { o.level = v; g.replan(); })} />
      {K.mode === 'rail' && <Seg label="Alimentation" v={o.elec} o={[[true, 'Électrifiée'], [false, 'Sans caténaire']]} set={(v) => up(() => { o.elec = v; g.replan(); })} />}
    </div><div class="devis">{p ? <>{p.error ? <strong class="err">{p.error}</strong> : <><Stat l="Longueur" v={`${nf(p.len / 1000, 1)} km`} /><Stat l="Coût après aides" v={eur(g.sim.net_(p.cost))} bad={!g.sim.afford(g.sim.net_(p.cost))} /><Stat l="Vitesse moy. / mini" v={`${nf(p.vavg)} / ${nf(p.vmin)} km/h`} /><Stat l="Ponts" v={p.bridge ? `${nf(p.bridge / 1000, 1)} km` : 'aucun'} />{p.tunnel > 0 && <Stat l="Tunnel" v={`${nf(p.tunnel / 1000, 1)} km`} />}{p.land > 5e5 && <Stat l="dont foncier" v={eur(g.sim.net_(p.land))} />}</>}</> : <p>Clique pour poser le premier point. Le tracé s’accroche aux voies et aux gares existantes.</p>}
      <button class="ok" disabled={g.anchors.length < 2} onClick={() => g.build()}>Construire<kbd>Entrée</kbd></button></div></div>;
  }
  if (t === 'station') {
    const S = g.station, M = STATION[S.mode];
    return <div class="barre"><div class="opts"><Seg label="Type de gare" v={S.mode} o={[['rail', 'Train'], ['metro', 'Métro'], ['tram', 'Tram']]} set={(m) => up(() => { g.station = { mode: m, platforms: 2, len: STATION[m].len }; })} /><label>Quais <Step label="quais" v={S.platforms} min={1} max={S.mode === 'rail' ? 12 : 4} set={(n) => up(() => { S.platforms = n; })} /></label>{M.lens.length > 1 && <Seg label="Longueur des quais" v={S.len} o={M.lens.map((l) => [l, `${l} m`] as [number, string])} set={(l) => up(() => { S.len = l; })} />}</div>
      <div class="devis">{g.stationInfo ? <><Stat l="Nom proposé" v={g.stationInfo.name} /><Stat l="Coût après aides" v={eur(g.stationInfo.cost)} bad={!g.sim.afford(g.stationInfo.cost)} /></> : <p>Emplacement déjà occupé.</p>}<p>Clique sur une voie, ou en terrain libre pour y amener une voie ensuite.</p></div></div>;
  }
  if (t === 'line') {
    const L = g.line, n = g.lineStops.length;
    return <div class="barre"><div class="opts"><label>Matériel<select value={L.type} disabled={!!L.edit} onChange={(e) => up(() => { L.type = e.currentTarget.value; g.refreshLine(); })}>{TRAINS.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</select></label><Seg label="Desserte" v={L.omni} o={[[true, 'Toutes les gares'], [false, 'Gares choisies']]} set={(v) => up(() => { L.omni = v; g.refreshLine(); })} />{L.picks.length > 0 && <button class="plat" onClick={() => up(() => { L.picks = []; g.refreshLine(); })}>Effacer</button>}</div>
      <div class="devis">{g.lineErr ? <strong class="err">{g.lineErr}</strong> : n < 2 ? <p>Clique sur les gares à desservir, dans l’ordre. Deux terminus suffisent.</p> : <p><b>{g.sim.net.stations.get(g.lineStops[0])?.name}</b> → <b>{g.sim.net.stations.get(g.lineStops[n - 1])?.name}</b>, {n} arrêts</p>}<button class="ok" disabled={n < 2 || !!g.lineErr} onClick={() => g.finishLine()}>{L.edit ? 'Valider' : 'Créer la ligne'}<kbd>Entrée</kbd></button></div></div>;
  }
  if (t === 'demolish') return <div class="barre"><p>Clique sur une voie ou une gare à démolir. Ctrl+Z annule.</p></div>;
  return null;
}

const Punct = (l: Line) => (l.tripsY ? `${nf(100 * Math.max(0, 1 - l.lateY / Math.max(l.tripsY, l.lateY)))} %` : 'demain');
function LinePanel({ g, id }: { g: Game; id: number }) {
  const s = g.sim, l = s.lines.get(id); const [sure, setSure] = useState(false); if (!l) return null; const T = TRAIN[l.type], need = s.needed(l), up = (p: Parameters<typeof s.updateLine>[1]) => { s.updateLine(l, p); g.emit(); }, cyc = s.cycle(l), mode = s.net.stations.get(l.stops[0])?.mode ?? 'rail';
  const H = ({ k, t }: { k: 'peak' | 'off' | 'eve'; t: string }) => <label class="freq"><span>{t}</span><input type="range" min={0} max={FQ.length - 1} value={near(l[k])} onInput={(e) => up({ [k]: FQ[+e.currentTarget.value] })} aria-label={`Intervalle, ${t}`} /><b>{l[k]} min</b></label>;
  return <section class="fiche"><Head kicker={`${l.stops.length} arrêts, ${cyc ? `${nf(cyc / 60)} min aller-retour` : 'parcours invalide'}`} close={() => g.select(null)}><Name label="Nom de la ligne" v={l.name} set={(name) => up({ name })} /></Head>
    {l.error && <p class="alerte">{l.error}</p>}{!l.error && !l.fleet && <p class="conseil">Achète des rames pour ouvrir la ligne : il en faut {need} pour tenir ces fréquences.</p>}{!l.error && l.fleet > 0 && l.fleet < need && <p class="conseil">Il manque {need - l.fleet} rame{need - l.fleet > 1 ? 's' : ''} pour tenir la fréquence prévue.</p>}
    <div class="couleurs" role="group" aria-label="Couleur">{LINE_COLORS.map((c) => <button key={c} aria-label={`Couleur ${c}`} aria-pressed={c === l.color} class={c === l.color ? 'on' : ''} style={{ background: c }} onClick={() => up({ color: c })} />)}</div>
    <h3>Matériel</h3><select aria-label="Matériel roulant" value={l.type} onChange={(e) => { s.setType(l, e.currentTarget.value); g.emit(); }}>{TRAINS.filter((q) => q.modes.includes(mode)).map((q) => <option key={q.id} value={q.id}>{q.name}, {q.cap} places, {nf(q.price, 1)} M€</option>)}</select><p class="note">{T.desc}. {T.v} km/h, {T.len} m, {T.elec ? 'électrique' : 'diesel'}.</p>
    <div class="ligne"><span>Rames</span><Step label="rames" v={l.fleet} min={0} max={99} set={(n) => { const e = s.setFleet(l, n); if (e) g.toast(e, true); g.emit(); }} />{need > l.fleet && <button class="ok petit" onClick={() => { const e = s.setFleet(l, need); if (e) g.toast(e, true); g.emit(); }}>Acheter {need - l.fleet} ({eur((need - l.fleet) * T.price * 1e6)})</button>}</div>
    <h3>Un train toutes les…</h3><H k="peak" t="Pointe" /><H k="off" t="Creuse" /><H k="eve" t="Soir, matin" />
    <div class="ligne"><span>Service de</span><input type="number" min={0} max={23} value={l.start} aria-label="Heure de début" onChange={(e) => up({ start: Math.min(23, Math.max(0, +e.currentTarget.value)) })} /><span>h à</span><input type="number" min={1} max={24} value={l.end} aria-label="Heure de fin" onChange={(e) => up({ end: Math.min(24, Math.max(1, +e.currentTarget.value)) })} /><span>h</span></div>
    <h3>Résultats d’hier</h3><div class="stats"><Stat l="Voyageurs" v={l.tripsY ? nf(l.paxY) : 'demain'} /><Stat l="Ponctualité" v={Punct(l)} /><Stat l="Recettes / mois" v={eur(l.revY)} /><Stat l="Dépenses / mois" v={eur(l.costY)} /><Stat l="Remplissage moyen" v={`${nf(l.load * 100)} %`} bad={l.load > 0.9} /><Stat l="Retard moyen" v={mn(l.delay)} bad={l.delay > 300} /></div>
    <h3>Arrêts</h3><ol class="arrets" style={{ '--c': l.color }}>{l.stops.map((q, i) => <li key={i}><button onClick={() => g.select({ t: 'station', id: q }, true)}>{s.net.stations.get(q)?.name ?? 'Gare supprimée'}</button></li>)}</ol>
    <footer><button onClick={() => g.editLine(id)}>Modifier les arrêts</button><button onClick={() => up({ active: !l.active })}>{l.active ? 'Suspendre' : 'Reprendre'}</button><button class="rouge" onClick={() => { if (!sure) return setSure(true); s.removeLine(id); g.select(null); }}>{sure ? 'Confirmer' : 'Supprimer'}</button></footer></section>;
}
const FQ = [2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 30, 40, 60, 90, 120], near = (v: number) => FQ.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(FQ[b] - v) ? i : b), 0);

function StationPanel({ g, id }: { g: Game; id: number }) {
  const s = g.sim, q = s.net.stations.get(id); if (!q) return null; const S = STATION[q.mode], st = s.stats.get(id), to = new Map<number, number>(); for (const w of st?.waiting ?? []) to.set(w.fin, (to.get(w.fin) ?? 0) + w.n);
  const up = (p: number, l: number) => { const e = s.upgradeStation(id, p, l); if (e) g.toast(e, true); g.emit(); }, ls = [...s.lines.values()].filter((l) => l.stops.includes(id));
  return <section class="fiche"><Head kicker={S.label} close={() => g.select(null)}><Name label="Nom de la gare" v={q.name} set={(n) => { s.rename(id, n); g.emit(); }} /></Head>
    <div class="stats"><Stat l="En attente" v={nf(st?.n ?? 0)} bad={(st?.n ?? 0) > 800} /><Stat l="Montées aujourd’hui" v={nf(st?.day ?? 0)} /><Stat l="Montées hier" v={nf(st?.prev ?? 0)} /><Stat l="Voyageurs perdus" v={nf(st?.lost ?? 0)} bad={(st?.lost ?? 0) > 50} /></div>
    <div class="ligne"><span>Quais</span><Step label="quais" v={q.platforms} min={1} max={q.mode === 'rail' ? 24 : 6} set={(n) => up(n, q.len)} /></div>{S.lens.length > 1 && <div class="ligne"><span>Longueur</span><Seg label="Longueur des quais" v={q.len} o={S.lens.map((l) => [l, `${l} m`] as [number, string])} set={(l) => up(q.platforms, l)} /></div>}
    <p class="note">{q.platforms < 2 ? 'Avec un seul quai, deux trains ne peuvent pas se croiser ici.' : 'Sur voie unique, les trains peuvent se croiser ici.'}</p>
    <h3>Lignes</h3>{ls.length ? <ul class="liste">{ls.map((l) => <li key={l.id}><button onClick={() => g.select({ t: 'line', id: l.id })}><i style={{ background: l.color }} />{l.name}</button></li>)}</ul> : <p class="note">Aucune ligne ne dessert cette gare.</p>}
    {to.size > 0 && <><h3>Destinations attendues</h3><table><tbody>{[...to].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => <tr key={k}><td>{s.net.stations.get(k)?.name}</td><td>{nf(n)}</td></tr>)}</tbody></table></>}
    <footer><button onClick={() => { g.setTool('line'); g.line.picks = [id]; if (!TRAIN[g.line.type].modes.includes(q.mode)) g.line.type = q.mode === 'rail' ? 'regio' : q.mode === 'metro' ? 'metro52' : 'tram32'; g.refreshLine(); g.emit(); }}>Nouvelle ligne d’ici</button><button class="rouge" onClick={() => { s.demolish('station', id); g.select(null); g.toast('Démoli. Ctrl+Z pour annuler'); }}>Démolir</button></footer></section>;
}
function EdgePanel({ g, id }: { g: Game; id: number }) {
  const s = g.sim, e = s.net.edges.get(id); if (!e) return null; const K = KINDS[e.kind], vm = Math.min(...e.speeds.map((q) => q[2])), vM = Math.max(...e.speeds.map((q) => q[2])), len = (t: string) => e.struct.reduce((a, q) => a + (q[2] === t ? q[1] - q[0] : 0), 0);
  const B = ({ w, t, d }: { w: 'double' | 'elec' | 'sig'; t: string; d: string }) => <button class="amel" onClick={() => { const r = s.upgradeEdge(id, w); if (r) g.toast(r, true); g.emit(); }}><b>{t}</b><span>{d}</span><i>{eur(s.upgradeCost(id, w))}</i></button>;
  return <section class="fiche"><Head kicker={e.imported ? 'Réseau existant' : 'Voie construite'} close={() => g.select(null)}><h2>{K.label}</h2></Head>
    <div class="stats"><Stat l="Longueur" v={`${nf(e.len / 1000, 1)} km`} /><Stat l="Voies" v={e.tracks === 2 ? 'double' : 'unique'} /><Stat l="Vitesse" v={vm === vM ? `${vm} km/h` : `${vm} à ${vM} km/h`} /><Stat l="Alimentation" v={e.elec ? 'électrique' : 'aucune'} /><Stat l="Signalisation" v={e.sig === 2 ? 'renforcée' : 'standard'} /><Stat l="Ponts / tunnels" v={`${nf(len('pont') / 1000, 1)} / ${nf(len('tunnel') / 1000, 1)} km`} /></div>
    <h3>Améliorer</h3>{e.tracks === 1 && <B w="double" t="Doubler la voie" d="Les trains se croisent sans attendre" />}{!e.elec && <B w="elec" t="Électrifier" d="Ouvre la ligne au matériel électrique" />}{e.sig === 1 && <B w="sig" t="Renforcer la signalisation" d="Cantons plus courts, trains plus rapprochés" />}{e.tracks === 2 && e.elec && e.sig === 2 && <p class="note">Cette voie est au maximum.</p>}
    <footer><button class="rouge" onClick={() => { s.demolish('edge', id); g.select(null); g.toast('Démoli. Ctrl+Z pour annuler'); }}>Démolir</button></footer></section>;
}
function TrainPanel({ g, id }: { g: Game; id: number }) {
  const s = g.sim, t = s.trains.find((q) => q.id === id), l = t && s.lines.get(t.line); if (!t || !l) return null; const T = TRAIN[l.type], p = s.path(t), nx = p?.stops[t.stop], name = (k?: number) => (k ? s.net.stations.get(k)?.name : '');
  return <section class="fiche"><Head kicker={T.name} close={() => g.select(null)}><h2><i class="puce" style={{ background: l.color }} />{l.name}</h2></Head>
    {t.st === 'depot' ? <p class="note">Au dépôt, en attente du prochain départ.</p> : <><p class="dest">vers <b>{name(p?.stops[p.stops.length - 1].st)}</b></p><div class="stats"><Stat l="Vitesse" v={`${nf(t.v * 3.6)} km/h`} /><Stat l="Horaire" v={mn(t.delay)} bad={t.delay > 300} /><Stat l="Prochain arrêt" v={name(nx?.st)} /><Stat l="Occupation" v={`${nf(t.pax)} / ${T.cap}`} bad={t.pax > T.cap * 0.95} /></div><div class="jauge"><i style={{ width: `${Math.min(100, (100 * t.pax) / T.cap)}%`, background: l.color }} /></div>{t.why && t.v < 1 && t.wait > 5 && <p class="conseil">À l’arrêt : {t.why}.</p>}</>}
    <footer><button class={g.follow ? 'on' : ''} onClick={() => { g.follow = !g.follow; if (g.follow) { const q = s.pos(t, 0); if (q) g.cam.goto(q.x, q.y, Math.max(g.cam.k, 1.2)); } g.emit(); }}>{g.follow ? 'Ne plus suivre' : 'Suivre'}</button><button onClick={() => g.select({ t: 'line', id: l.id })}>Voir la ligne</button></footer></section>;
}

const Lines = ({ g }: { g: Game }) => { const s = g.sim, A = s.asg; return <section class="fiche large"><Head kicker={A ? `${nf((100 * A.total) / (A.total + A.car), 1)} % des trajets de la zone desservie se font en train` : 'Aucun service en circulation'} close={() => { g.panel = null; g.emit(); }}><h2>Lignes</h2></Head>
  {s.lines.size ? <table class="tab"><thead><tr><th>Ligne</th><th>Voyageurs / jour</th><th>Résultat / mois</th><th>Ponctualité</th><th>Rames</th></tr></thead><tbody>{[...s.lines.values()].map((l) => <tr key={l.id}><td><button onClick={() => g.select({ t: 'line', id: l.id }, true)}><i style={{ background: l.color }} />{l.name}</button>{l.error && <em>{l.error}</em>}</td><td>{l.tripsY ? nf(l.paxY) : 'demain'}</td><td class={l.revY < l.costY ? 'bad' : ''}>{l.tripsY ? eur(l.revY - l.costY) : 'demain'}</td><td>{Punct(l)}</td><td>{l.fleet} / {s.needed(l)}</td></tr>)}</tbody></table> : <p class="note">Pas encore de ligne. Choisis l’outil Ligne, puis clique sur deux gares.</p>}
  <footer><button class="ok" onClick={() => { g.panel = null; g.setTool('line'); }}>Nouvelle ligne</button></footer></section>; };

const CATS: [Cat, string][] = [['billets', 'Billets'], ['subventions', 'Subventions d’exploitation'], ['trains', 'Circulation et personnel'], ['infra', 'Entretien des voies'], ['gares', 'Entretien des gares'], ['interets', 'Intérêts'], ['materiel', 'Achat de matériel'], ['travaux', 'Travaux']];
/** Barres d'une seule série ; le détail au survol reprend la valeur exacte. */
function Bars({ v, f, title, signed }: { v: { day: number; y: number }[]; f: (n: number) => string; title: string; signed?: boolean }) {
  const [h, setH] = useState(-1); const W = 420, H = 110, n = Math.max(12, v.length), bw = W / n, mx = Math.max(1, ...v.map((q) => q.y)), mi = signed ? Math.min(0, ...v.map((q) => q.y)) : 0, y = (q: number) => 6 + ((mx - q) / (mx - mi)) * (H - 12), z = y(0), cur = v[h] ?? v[v.length - 1];
  return <figure class="graphe"><figcaption>{title}<b>{cur ? `jour ${cur.day + 1} : ${f(cur.y)}` : ''}</b></figcaption><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}, ${v.length} jours`} onPointerLeave={() => setH(-1)}><line x1="0" x2={W} y1={z} y2={z} stroke="#b9bdb4" stroke-width="1" />{v.map((q, i) => { const a = y(Math.max(0, q.y)), b = y(Math.min(0, q.y)), ht = Math.max(1, b - a), r = Math.min(4, ht, bw / 2 - 1), x = i * bw + 1, w = Math.max(1, bw - 2), d = q.y >= 0 ? `M${x} ${b}V${a + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${b}z` : `M${x} ${a}V${b - r}q0 ${r} ${r} ${r}h${w - 2 * r}q${r} 0 ${r} ${-r}V${a}z`; return <g key={q.day} onPointerEnter={() => setH(i)}><rect x={i * bw} width={bw} y="0" height={H} fill="transparent" /><path d={d} fill={q.y < 0 ? '#c8402f' : '#2a6fb0'} opacity={h < 0 || h === i ? 1 : 0.5} /></g>; })}</svg></figure>;
}
function Money({ g }: { g: Game }) {
  const s = g.sim, H = s.hist.slice(-40), y = s.hist[s.hist.length - 1], op = (l: Record<Cat, number>) => CATS.slice(0, 6).reduce((a, [k]) => a + l[k], 0);
  return <section class="fiche large"><Head kicker="Un jour de jeu compte pour un mois de comptes" close={() => { g.panel = null; g.emit(); }}><h2>Finances</h2></Head>
    <div class="stats"><Stat l="Trésorerie" v={s.diff.infinite ? 'illimitée' : eur(s.money)} bad={s.money < 0} /><Stat l="Dette" v={eur(s.debt)} /><Stat l="Travaux subventionnés" v={`${nf(s.diff.grant * 100)} %`} /></div>
    {H.length > 0 && <><Bars title="Résultat d’exploitation" signed v={H.map((q) => ({ day: q.day, y: op(q.led) }))} f={eur} /><Bars title="Voyageurs par jour" v={H.map((q) => ({ day: q.day, y: q.pax }))} f={(n) => nf(n)} /></>}
    <table class="tab"><thead><tr><th>Poste</th><th>Hier</th><th>Aujourd’hui</th></tr></thead><tbody>{CATS.map(([k, l]) => <tr key={k}><td>{l}</td><td class={y && y.led[k] < 0 ? 'moins' : ''}>{y ? eur(y.led[k]) : ''}</td><td class={s.led[k] < 0 ? 'moins' : ''}>{eur(s.led[k])}</td></tr>)}<tr class="tot"><td>Résultat d’exploitation</td><td>{y ? eur(op(y.led)) : ''}</td><td>{eur(op(s.led))}</td></tr></tbody></table>
    <h3>Tarifs</h3><label class="freq"><span>Prix des billets</span><input type="range" min={0} max={2} step={0.1} value={s.fare} aria-label="Niveau des tarifs" onInput={(e) => { s.fare = +e.currentTarget.value; s.dirty = true; g.emit(); }} /><b>{s.fare === 0 ? 'gratuit' : `${nf(s.fare * 100)} %`}</b></label><p class="note">Un trajet de 20 km coûte {nf((0.9 + 2.4) * s.fare, 2)} €. Baisser les prix attire des automobilistes.</p>
    {s.diff.loan > 0 && <><h3>Emprunt à 3,5 % par an</h3><footer><button disabled={s.debt >= s.diff.loan} onClick={() => { s.borrow(1e8); g.emit(); }}>Emprunter 100 M€</button><button disabled={!s.debt || s.money < 1e6} onClick={() => { s.borrow(-1e8); g.emit(); }}>Rembourser 100 M€</button></footer></>}</section>;
}
function Help({ g }: { g: Game }) {
  const s = g.sim, e = s.net.edges.size > 0, st = s.net.stations.size > 1, l = s.lines.size > 0, f = [...s.lines.values()].some((q) => q.fleet > 0), real = [...s.net.edges.values()].some((q) => q.imported);
  const L = ({ ok, t, d, a }: { ok: boolean; t: string; d: string; a?: () => void }) => <li class={ok ? 'fait' : ''}><button disabled={!a} onClick={a}><b>{t}</b><span>{d}</span></button></li>;
  return <section class="fiche"><Head kicker={g.region.name} close={() => { g.panel = null; g.emit(); }}><h2>Premiers pas</h2></Head><ol class="pas">
    <L ok={e} t="Construire une voie" d={real ? 'Le réseau réel est en place : tu peux l’exploiter tel quel ou le prolonger.' : 'Outil Voie : pose des points, puis Entrée.'} a={() => g.setTool('track')} /><L ok={st} t="Placer deux gares" d="Outil Gare : clique sur la voie, près des zones habitées." a={() => g.setTool('station')} /><L ok={l} t="Créer une ligne" d="Outil Ligne : clique sur les deux terminus." a={() => g.setTool('line')} /><L ok={f} t="Acheter des rames" d="Dans la fiche de la ligne, avec la fréquence voulue." a={l ? () => g.select({ t: 'line', id: [...s.lines.keys()][0] }) : undefined} /><L ok={s.paxDay + s.paxPrev > 0} t="Lancer le temps" d="Barre d’espace, ou touches 1 à 4." a={() => g.setSpeed(2)} /></ol>
    <h3>Raccourcis</h3><dl><dt>S V G L X</dt><dd>choisir un outil</dd><dt>Entrée</dt><dd>construire, valider</dd><dt>Clic droit</dt><dd>terminer l’action</dd><dt>Retour arrière</dt><dd>retirer le dernier point</dd><dt>Ctrl+Z</dt><dd>annuler la dernière construction</dd><dt>Molette, glisser</dt><dd>zoomer, se déplacer</dd></dl></section>;
}

export function Play({ g, quit }: { g: Game; quit: () => void }) {
  const [, tick] = useReducer((x: number) => x + 1, 0); const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => g.on(() => tick(0)), [g]); useEffect(() => { if (!el) return; g.mount(el); return () => g.unmount(); }, [el, g]);
  const s = g.sim, sel = g.sel; const Y = (k: keyof typeof g.layers, t: string) => <label><input type="checkbox" checked={g.layers[k]} onChange={() => { g.layers[k] = !g.layers[k]; g.emit(); }} />{t}</label>;
  return <main class="jeu"><div class="carte" ref={setEl} /><Top g={g} quit={quit} /><Tools g={g} /><Bar g={g} />
    <aside>{g.panel === 'lines' ? <Lines g={g} /> : g.panel === 'money' ? <Money g={g} /> : g.panel === 'help' ? <Help g={g} /> : sel?.t === 'line' ? <LinePanel key={sel.id} g={g} id={sel.id} /> : sel?.t === 'station' ? <StationPanel key={sel.id} g={g} id={sel.id} /> : sel?.t === 'edge' ? <EdgePanel g={g} id={sel.id} /> : sel?.t === 'train' ? <TrainPanel g={g} id={sel.id} /> : null}</aside>
    <div class="coin"><fieldset><legend>Afficher</legend>{Y('density', 'Population')}{Y('ghost', 'Réseau réel')}{Y('lines', 'Couleurs des lignes')}{Y('labels', 'Noms')}</fieldset><Scale g={g} /><small>© contributeurs OpenStreetMap, Overture Maps, Meta HRSL</small></div>
    <div class="infos" aria-live="polite">{s.alerts.filter((a) => s.time - a.t < 5400).slice(0, 3).map((a) => <button key={a.key + a.t} onClick={() => a.x !== undefined && g.cam.goto(a.x, a.y!, Math.max(g.cam.k, 0.25))}><time>{hm(a.t)}</time>{a.text}</button>)}{g.toasts.map((t) => <p key={t.id} class={t.bad ? 'mal' : ''}>{t.text}</p>)}</div>
    {s.over && <div class="voile"><section class="fiche"><h2>Faillite</h2><p>La compagnie est restée sept mois à découvert. Elle a transporté {nf(s.hist.reduce((a, q) => a + q.pax, 0))} voyageurs en {s.day} jours.</p><footer><button class="ok" onClick={quit}>Retour au menu</button><button onClick={() => { s.over = false; s.red = 0; (s as any).diff = { ...s.diff, fail: false }; g.emit(); }}>Continuer sans faillite</button></footer></section></div>}
  </main>;
}
const Scale = ({ g }: { g: Game }) => { const m = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].find((q) => q * g.cam.k > 60) ?? 20000; return <div class="echelle" style={{ width: `${m * g.cam.k}px` }}>{m >= 1000 ? `${m / 1000} km` : `${m} m`}</div>; };
