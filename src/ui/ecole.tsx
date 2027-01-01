// Conducteur de train : l'école et la carrière, au menu puis à bord.
import { tr, trx } from '../core/langue';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { TRAIN } from '../core/catalog';
import { bilan, NIVEAUX, type Niveau } from '../core/conduite';
import { commencer, Cours, gradeDe, GRADES, inscrireService, LECON, LECONS, ouvert, points, pointsDe, preparer, VALEUR, type Grade, type Permis } from '../core/services';
import { Etoiles, Notes } from './bord';
import { Game } from './game';
import { loadRegion } from './io';
import { Head, nf, pl, Portrait } from './parts';
import { recompenser } from './palmares';
import { garder, permis } from './permis';
import { setSetting, settings } from './settings';
import { jouer } from './son';
import { K, type Acte } from './touches';

/** Ce qu'on demande à conduire, et la page du menu où revenir ensuite. */
export interface Demande { k: Cours['k']; id: string; niveau: Niveau }
export const retour = { page: '' };
const ECOLE = 'ecole';

/** Charge la région, met la ligne en service et installe le joueur au pupitre. */
export async function monterCours(q: Demande): Promise<Game> {
  const c = new Cours(q.k, q.id, q.niveau), L = c.trajet; retour.page = c.lecon ? ECOLE : (L as unknown as { grade: Grade }).grade.id; const r = await loadRegion(L.region), { s, train } = preparer(r, L), e = commencer(s, train, L, q.niveau); if (e) throw new Error(e);
  const g = new Game(r, s); g.saveId = `cours-${Date.now()}`; g.saveName = c.nom; g.panel = null; g.layers.ghost = false; g.cours = c; if (c.lecon) setSetting('vue', 'cabine'); g.monter(train); g.allure = 1; g.setSpeed(1); return g;
}
/** Enregistre la fin d'un parcours ; renvoie ce qu'il y a à annoncer. */
export function clore(g: Game): void {
  const c = g.cours, C = g.sim.cond; if (!c || !C || g.fin) return; const p = permis(), avant = gradeDe(p).g, pts = points(p);
  if (c.lecon) { if (c.reussie && !p.lecons.includes(c.id)) p.lecons.push(c.id); g.fin = { ok: c.reussie, mieux: false, gagne: points(p) - pts, grade: gradeDe(p).g !== avant ? gradeDe(p).g : null }; }
  else { const r = inscrireService(p, c.id, C); g.fin = { ok: bilan(C).etoiles > 0, mieux: r.mieux, gagne: points(p) - pts, grade: r.grade }; }
  garder(p); g.gains.push(...recompenser(g.sim, ['commandes', 'velours', 'appel', 'ecole', 'tgv300'])); jouer(g.fin.grade ? 'succes' : g.fin.ok ? 'etoile' : 'gong', { v: 0.9 });
}

// ───────── Au menu ─────────
/** Colonne de gauche : où en est le conducteur, l'école, puis les grades. */
export function Colonne({ id, set, outils }: { id: string; set: (id: string) => void; outils: ComponentChildren }) {
  const p = permis(), { g, suite } = gradeDe(p), n = points(p), faites = LECONS.filter((l) => p.lecons.includes(l.id)).length;
  return <><div class="cie"><b>{g.nom}</b><div class="rang"><small>{pl(n, tr`point`, tr`points`)}{suite && tr`, encore ${suite.pts - n} pour devenir « ${suite.nom} »`}</small>{p.km >= 1 && <small>{tr`${nf(p.km)} km conduits`}</small>}</div>{outils}</div>
    <ol class="plan-ligne grades"><li class={id === ECOLE ? 'on' : ''} style={{ '--i': 0 }}><button aria-pressed={id === ECOLE} onClick={() => set(ECOLE)}><b>{tr`École de conduite`}</b><span>{faites} / {LECONS.length}</span></button></li>
      {GRADES.map((q, i) => { const on = ouvert(p, q), e = q.services.reduce((a, x) => a + (p.notes[x.id]?.etoiles ?? 0), 0); return <li key={q.id} class={`${id === q.id ? 'on' : ''}${on ? '' : ' ferme'}`} style={{ '--i': i + 1 }}><button aria-pressed={id === q.id} onClick={() => set(q.id)}><b>{q.nom}</b><span>{on ? <em class="total">★ {e} / {q.services.length * 3}</em> : tr`à ${q.pts} points`}</span></button></li>; })}</ol></>;
}
const Niveaux = ({ n, set }: { n: Niveau; set: (n: Niveau) => void }) => <fieldset><legend>{tr`Niveau##difficulté`}</legend>{NIVEAUX.map((q) => <label key={q.id} class={n === q.id ? 'on' : ''}><input type="radio" name="niveau" checked={n === q.id} onChange={() => set(q.id)} /><b>{q.nom}{VALEUR[q.id] ? <em class="plus">{tr`+${VALEUR[q.id]} point${VALEUR[q.id] > 1 ? 's' : ''}`}</em> : null}</b><span>{q.desc}</span></label>)}</fieldset>;
/** Volet de droite : les leçons, ou les services d'un grade. */
export function Programme({ id, close, partir, busy }: { id: string; close: () => void; partir: (q: Demande, nom: string) => void; busy: boolean }) {
  const p = permis(), G = GRADES.find((q) => q.id === id), L = G ? G.services : LECONS, libre = !G || ouvert(p, G), fait = (q: string) => (G ? !!p.notes[q]?.etoiles : p.lecons.includes(q)), [sur, setSur] = useState(() => (L.find((q) => !fait(q.id)) ?? L[0]).id), q = L.find((x) => x.id === sur) ?? L[0], [n, setN] = useState<Niveau>(settings.niveau), N = p.notes[q.id];
  return <section class="depart programme" key={id}><Head kicker={G ? tr`Carrière de conducteur` : tr`Cinq leçons`} close={close}><h2>{G ? G.nom : tr`École de conduite`}</h2></Head><p>{G ? G.texte : tr`Cinq parcours courts, avec une consigne à la fois. L’école terminée vaut trois points pour ta carrière.`}</p>
    {!libre && <p class="alerte">{tr`Il te faut ${G!.pts} points. Tu en as ${points(p)} : gagne des étoiles dans les grades précédents.`}</p>}
    <div class="choix-defi" role="group" aria-label={G ? tr`Services` : tr`Leçons`}>{L.map((x, i) => <button key={x.id} class={x === q ? 'on' : ''} aria-pressed={x === q} onClick={() => setSur(x.id)}><b>{G ? '' : `${i + 1}. `}{x.nom}</b>{G ? <Etoiles n={p.notes[x.id]?.etoiles ?? 0} /> : <span class={fait(x.id) ? 'vu' : ''}>{fait(x.id) ? tr`réussie` : ''}</span>}</button>)}</div>
    <div class="defi"><p>{q.texte}</p><div class="vitrine"><Portrait t={TRAIN[q.type]} w={316} h={38} /><small>{TRAIN[q.type].name}{'km' in q ? tr`, ${nf(q.km)} km, environ ${q.min} min` : ''}</small>{'min' in q && q.min > 20 && <small>{tr`Le temps peut s’accélérer jusqu’à ×8 entre deux gares.`}</small>}</div>{N && <p class="note">{tr`Meilleur résultat : ${N.total} sur 100 (${NIVEAUX.find((x) => x.id === N.niveau)!.nom}), ${pl(pointsDe(N), tr`point`, tr`points`)}.`}</p>}</div>
    {G && libre && <Niveaux n={n} set={setN} />}
    <footer><button class="ok grand" disabled={busy || !libre} onClick={() => { if (G) setSetting('niveau', n); partir({ k: G ? 'service' : 'lecon', id: q.id, niveau: G ? n : LECON[q.id].niveau }, q.nom); }}>{G ? tr`Prendre le service` : tr`Commencer la leçon`}</button></footer></section>;
}

// ───────── À bord ─────────
/** L'étape en cours d'une leçon : quoi faire, et comment. */
export function Etapes({ g }: { g: Game }) {
  const c = g.cours!, L = c.lecon; if (!L || c.reussie) return null; const e = L.etapes[c.i];
  return <section class="lecon" key={c.i}><header><small>{tr`Étape ${c.i + 1} sur ${L.etapes.length}`}</small><ol aria-hidden="true">{L.etapes.map((e, i) => <li key={e.t} class={i < c.i ? 'fait' : i === c.i ? 'ici' : ''} />)}</ol></header><h3>{e.t}</h3><p>{e.d.split(/\[(\w+)\]/).map((q, i) => (i % 2 ? <K key={i} a={q as Acte} /> : q))}</p></section>;
}
/** Fin d'une leçon ou d'un service. */
export function Fin({ g }: { g: Game }) {
  const c = g.cours!, C = g.sim.cond!, f = g.fin!, L = c.lecon, i = LECONS.findIndex((l) => l.id === c.id), suite = L ? LECONS[i + 1] : null, ref = useRef<HTMLButtonElement>(null), B = bilan(C), encore = () => g.sortir({ k: c.k, id: c.id, niveau: c.niveau }, c.nom); useEffect(() => ref.current?.focus(), []);
  return <div class="voile"><section class="fiche bilan-conduite" role="dialog" aria-label={c.nom}><small>{c.nom}</small><h2>{L ? (f.ok ? tr`Leçon réussie` : tr`Presque`) : f.ok ? tr`Service terminé` : tr`Service à refaire`}</h2>
    {L ? <p>{f.ok ? L.fin : tr`Le terminus est atteint, mais il reste ${pl(L.etapes.length - c.i, tr`étape`, tr`étapes`)}. Reprends la leçon : tu connais déjà le parcours.`}</p> : <><p class="score"><b>{B.total}</b> / 100 <Etoiles n={B.etoiles} /></p><Notes C={C} /></>}
    {f.gagne > 0 && <p class="gagne">{trx`${<b>{tr`+${f.gagne} point${f.gagne > 1 ? 's' : ''}`}</b>} pour ta carrière`}</p>}{f.grade && <p class="promu"><small>{tr`Nouveau grade`}</small><b>{f.grade.nom}</b><span>{f.grade.texte}</span></p>}
    <footer>{L && f.ok && suite ? <button class="ok" ref={ref} onClick={() => g.sortir({ k: 'lecon', id: suite.id, niveau: suite.niveau }, suite.nom)}>{tr`Leçon suivante`}</button> : !f.ok ? <button class="ok" ref={ref} onClick={encore}>{tr`Recommencer`}</button> : <button class="ok" ref={ref} onClick={() => g.sortir(null)}>{tr`Retour au menu`}</button>}{f.ok && <button onClick={encore}>{tr`Recommencer`}</button>}{(!f.ok || (L && suite)) && <button onClick={() => g.sortir(null)}>{tr`Retour au menu`}</button>}</footer></section></div>;
}
/** Avant d'abandonner un parcours. */
export function Abandon({ g }: { g: Game }) {
  const c = g.cours!, ref = useRef<HTMLButtonElement>(null), rester = () => { g.part = false; g.setSpeed(1); g.emit(); }; useEffect(() => ref.current?.focus(), []);
  return <div class="voile"><section class="fiche bilan-conduite" role="dialog" aria-label={tr`Pause`}><small>{c.nom}</small><h2>{tr`Pause`}</h2><p>{c.lecon ? tr`Quitter maintenant arrête la leçon.` : tr`Quitter maintenant abandonne le service : il ne sera pas noté.`}</p><footer><button class="ok" ref={ref} onClick={rester}>{tr`Continuer`}</button><button onClick={() => g.sortir({ k: c.k, id: c.id, niveau: c.niveau }, c.nom)}>{tr`Recommencer`}</button><button onClick={() => g.sortir(null)}>{tr`Quitter`}</button></footer></section></div>;
}
