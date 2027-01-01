// Réglages par onglets : son, image, jeu, commandes et confort. Les mêmes au menu et en cours de partie.
import { PC, tr, trx } from '../core/langue';
import { useEffect, useState } from 'preact/hooks';
import { Langues } from './langues';
import { Check, Seg } from './parts';
import { onFull, onSettings, remettre, setSetting, settings, type Bus } from './settings';
import { jouer, morceau, onMorceau, suivante } from './son';
import { ACTIONS, clef, donner, ecrit, permise, touche, type Acte, type Action } from './touches';
import { UpdateLine } from './update';

type Onglet = 'son' | 'image' | 'jeu' | 'touches' | 'confort';
const ONGLETS: [Onglet, string][] = [['son', tr`Son`], ['image', tr`Image`], ['jeu', tr`Jeu`], ['touches', tr`Commandes`], ['confort', tr`Confort`]];
const VOIX: [Bus | 'general', string, string][] = [['general', tr`Volume général`, ''], ['musique', tr`Musique`, tr`Jazz de wagon-bar, au menu et en partie`], ['ambiance', tr`Ville, nature et météo`, tr`Selon l’endroit, l’heure et le temps`], ['trains', tr`Trains et gares`, tr`Roulement, freins, portes, avertisseur`], ['annonces', tr`Annonces`, tr`En gare et à bord##voix`], ['interface', tr`Interface`, tr`Clics, constructions, alertes`]];
const ESSAI: Partial<Record<Bus, string>> = { trains: 'klaxon', annonces: 'carillon', interface: 'valider', ambiance: 'orage2' };
/** Volume : on l'entend changer pendant le geste. */
function Volume({ k, t, d, redo }: { k: Bus | 'general'; t: string; d: string; redo: () => void }) {
  const v = Math.round(settings.vol[k] * 100), fin = () => { const n = k === 'general' || k === 'musique' ? null : ESSAI[k]; if (n) jouer(n, { sur: k as Bus, v: 0.8 }); };
  return <label class="volume"><b>{t}</b>{d && <small>{d}</small>}<input type="range" min={0} max={100} step={5} value={String(v)} aria-label={t} aria-valuetext={`${v}${PC}`} style={{ '--p': `${v}%` }} onInput={(e) => { setSetting('vol', { ...settings.vol, [k]: +e.currentTarget.value / 100 }); redo(); }} onChange={fin} /><output>{v ? `${v}${PC}` : tr`muet`}</output></label>;
}
function Son({ redo }: { redo: () => void }) {
  const [m, setM] = useState(morceau); useEffect(() => onMorceau(() => setM(morceau())), []);
  return <><div class={settings.muet ? 'volumes eteint' : 'volumes'}>{VOIX.map(([k, t, d]) => <Volume key={k} k={k} t={t} d={d} redo={redo} />)}</div>
    <div class="ligne"><span>{m ? <>{trx`En ce moment : ${<b>{m}</b>}`}</> : tr`Entre deux morceaux`}</span><button onClick={suivante}>{tr`Morceau suivant`}</button></div>
    <Check t={tr`Couper le son`} d={tr`Aussi avec la touche ${ecrit(touche('muet'))}.`} v={settings.muet} set={(v) => { setSetting('muet', v); redo(); }} /><Check t={tr`Continuer en arrière-plan`} d={tr`Le son reste quand tu passes à une autre fenêtre.`} v={settings.fond} set={(v) => { setSetting('fond', v); redo(); }} /></>;
}
/** Une touche à changer : on clique, puis on appuie sur la nouvelle. */
function Touches({ redo }: { redo: () => void }) {
  const [on, setOn] = useState<Acte | null>(null), [mot, setMot] = useState('');
  useEffect(() => {
    if (!on) return; const f = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'Dead'].includes(e.key)) return; if (e.key === 'Escape') { setOn(null); setMot(''); return; } const k = clef(e); if (!permise(k)) { setMot(tr`« ${ecrit(k)} » est réservée au jeu. Essaie une autre touche.`); return; }
      const b = donner(on, k); setMot(b ? tr`« ${b.nom} » n’a plus de touche : donne-lui-en une autre.` : ''); setOn(null); redo(); }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true);
  }, [on]);
  const G = new Map<string, Action[]>(); for (const a of ACTIONS) G.set(a.groupe, [...(G.get(a.groupe) ?? []), a]);
  return <><p class="note">{tr`Clique sur une touche, puis appuie sur la nouvelle. Échap annule.`}</p>{mot && <p class="conseil" role="status">{mot}</p>}<div class="touches-jeu">{[...G].map(([n, L]) => <section key={n}><h3>{n}</h3><ul>{L.map((a) => <li key={a.id}><span>{a.nom}</span><button class={on === a.id ? 'on' : touche(a.id) ? '' : 'vide'} aria-label={tr`${a.nom} : ${ecrit(touche(a.id))}. Changer`} onClick={() => { setMot(''); setOn(on === a.id ? null : a.id); }}>{on === a.id ? tr`Appuie…` : ecrit(touche(a.id))}</button></li>)}</ul></section>)}
    <section><h3>{tr`Toujours`}</h3><ul><li><span>{tr`Fermer, annuler, menu de pause`}</span><kbd>{tr`Échap`}</kbd></li><li><span>{tr`Valider un tracé ou une ligne`}</span><kbd>{tr`Entrée`}</kbd></li><li><span>{tr`Tracer tout droit`}</span><kbd>{tr`Maj`}</kbd></li><li><span>{tr`Suivre la ligne réelle`}</span><kbd>{tr`Ctrl`}</kbd></li><li><span>{tr`Plein écran`}</span><kbd>F11</kbd></li></ul></section></div></>;
}
let garde: Onglet = 'son';
/** Ouvre les réglages sur un onglet précis. */
export const surOnglet = (o: Onglet) => { garde = o; };
export function Reglages() {
  const [o, setO] = useState<Onglet>(garde), [, n] = useState(0), redo = () => n((x) => x + 1), S = settings, up = <K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) => { setSetting(k, v); redo(); }; garde = o; useEffect(() => onFull(redo), []); useEffect(() => onSettings(redo), []);
  const raz = ({ son: ['vol', 'muet', 'fond'], image: ['anim', 'night', 'filet', 'scale', 'rendu'], jeu: ['auto', 'update'], touches: ['touches'], confort: ['couleurs', 'contraste', 'texte'] } as const)[o];
  return <div class="reglages"><div class="onglets" role="tablist" aria-label={tr`Réglages`}>{ONGLETS.map(([k, t]) => <button key={k} role="tab" aria-selected={o === k} class={o === k ? 'on' : ''} onClick={() => setO(k)}>{t}</button>)}</div><div class="volet-reglages" role="tabpanel" key={o}>
    {o === 'son' && <Son redo={redo} />}
    {o === 'image' && <><Check t={tr`Plein écran`} d={tr`Aussi avec la touche F11.`} v={S.full} set={(v) => up('full', v)} /><Check t={tr`Animations`} d={tr`Menus, chargements, pluie et neige.`} v={S.anim} set={(v) => up('anim', v)} /><Check t={tr`Jour et nuit`} d={tr`La carte s’assombrit le soir et les fenêtres s’allument.`} v={S.night} set={(v) => up('night', v)} /><Check t={tr`Filet de ligne`} d={tr`Rappelle la couleur de la ligne sur le toit des trains.`} v={S.filet} set={(v) => up('filet', v)} />
      <div class="ligne"><span>{tr`Décor en 3D à bord`}</span><Seg label={tr`Décor en 3D à bord`} v={S.rendu} o={[['auto', tr`Automatique`], ['beau', tr`Détaillé`], ['leger', tr`Léger`]]} set={(v) => up('rendu', v)} /></div><p class="note">{tr`« Automatique » baisse la qualité tout seul si l’image ralentit.`}</p>
      {window.bureau && <div class="ligne"><span>{tr`Taille de l’interface`}</span><Seg label={tr`Taille de l’interface`} v={S.scale} o={[[0.9, tr`Petite`], [1, tr`Normale`], [1.15, tr`Grande`], [1.3, tr`Très grande`]]} set={(v) => up('scale', v)} /></div>}</>}
    {o === 'jeu' && <><div class="ligne"><span>{tr`Langue`}</span><Langues page="set" /></div><div class="ligne"><span>{tr`Sauvegarde automatique`}</span><Seg label={tr`Sauvegarde automatique`} v={S.auto} o={[['jour', tr`Chaque jour de jeu`], ['5', tr`5 min`], ['15', tr`15 min`], ['non', tr`Jamais`]]} set={(v) => up('auto', v)} /></div><p class="note">{tr`La partie s’enregistre aussi quand tu reviens au menu ou que tu fermes le jeu.`}</p>
      {window.bureau && <Check t={tr`Chercher les mises à jour au démarrage`} d={tr`Version installée : ${window.bureau.version}.`} v={S.update} set={(v) => up('update', v)} />}{window.bureau && <UpdateLine />}</>}
    {o === 'touches' && <Touches redo={redo} />}
    {o === 'confort' && <><div class="ligne"><span>{tr`Couleurs des états et des cartes`}</span><Seg label={tr`Couleurs`} v={S.couleurs} o={[['normal', tr`Normales`], ['rougevert', tr`Rouge et vert mal distingués`], ['bleujaune', tr`Bleu et jaune mal distingués`]]} set={(v) => up('couleurs', v)} /></div><p class="nuancier" aria-hidden="true"><i class="bon" />{tr`bon`}<i class="moyen" />{tr`moyen`}<i class="mal" />{tr`mauvais`}</p>
      <div class="ligne"><span>{tr`Taille des textes`}</span><Seg label={tr`Taille des textes`} v={S.texte} o={[[1, tr`Normale`], [1.12, tr`Grande`], [1.25, tr`Très grande`]]} set={(v) => up('texte', v)} /></div>
      <Check t={tr`Contraste renforcé`} d={tr`Textes plus foncés, bordures visibles, noms mieux détachés de la carte.`} v={S.contraste} set={(v) => up('contraste', v)} /><Check t={tr`Moins d’animations`} d={tr`Fige les menus, les chargements, la pluie et la neige.`} v={!S.anim} set={(v) => up('anim', !v)} /></>}
    <button class="lien raz" onClick={() => { remettre([...raz]); redo(); }}>{tr`Remettre cette page comme à l’origine`}</button></div></div>;
}
