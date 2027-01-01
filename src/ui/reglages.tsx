// Réglages par onglets : son, image, jeu, commandes et confort. Les mêmes au menu et en cours de partie.
import { useEffect, useState } from 'preact/hooks';
import { Check, Seg } from './parts';
import { onFull, onSettings, remettre, setSetting, settings, type Bus } from './settings';
import { jouer, morceau, onMorceau, suivante } from './son';
import { ACTIONS, clef, donner, ecrit, permise, touche, type Acte, type Action } from './touches';
import { UpdateLine } from './update';

type Onglet = 'son' | 'image' | 'jeu' | 'touches' | 'confort';
const ONGLETS: [Onglet, string][] = [['son', 'Son'], ['image', 'Image'], ['jeu', 'Jeu'], ['touches', 'Commandes'], ['confort', 'Confort']];
const VOIX: [Bus | 'general', string, string][] = [['general', 'Volume général', ''], ['musique', 'Musique', 'Jazz de wagon-bar, au menu et en partie'], ['ambiance', 'Ville, nature et météo', 'Selon l’endroit, l’heure et le temps'], ['trains', 'Trains et gares', 'Roulement, freins, portes, avertisseur'], ['annonces', 'Annonces', 'En gare et à bord'], ['interface', 'Interface', 'Clics, constructions, alertes']];
const ESSAI: Partial<Record<Bus, string>> = { trains: 'klaxon', annonces: 'carillon', interface: 'valider', ambiance: 'orage2' };
/** Volume : on l'entend changer pendant le geste. */
function Volume({ k, t, d, redo }: { k: Bus | 'general'; t: string; d: string; redo: () => void }) {
  const v = Math.round(settings.vol[k] * 100), fin = () => { const n = k === 'general' || k === 'musique' ? null : ESSAI[k]; if (n) jouer(n, { sur: k as Bus, v: 0.8 }); };
  return <label class="volume"><b>{t}</b>{d && <small>{d}</small>}<input type="range" min={0} max={100} step={5} value={String(v)} aria-label={t} aria-valuetext={`${v} %`} style={{ '--p': `${v}%` }} onInput={(e) => { setSetting('vol', { ...settings.vol, [k]: +e.currentTarget.value / 100 }); redo(); }} onChange={fin} /><output>{v ? `${v} %` : 'muet'}</output></label>;
}
function Son({ redo }: { redo: () => void }) {
  const [m, setM] = useState(morceau); useEffect(() => onMorceau(() => setM(morceau())), []);
  return <><div class={settings.muet ? 'volumes eteint' : 'volumes'}>{VOIX.map(([k, t, d]) => <Volume key={k} k={k} t={t} d={d} redo={redo} />)}</div>
    <div class="ligne"><span>{m ? <>En ce moment : <b>{m}</b></> : 'Entre deux morceaux'}</span><button onClick={suivante}>Morceau suivant</button></div>
    <Check t="Couper le son" d={`Aussi avec la touche ${ecrit(touche('muet'))}.`} v={settings.muet} set={(v) => { setSetting('muet', v); redo(); }} /><Check t="Continuer en arrière-plan" d="Le son reste quand tu passes à une autre fenêtre." v={settings.fond} set={(v) => { setSetting('fond', v); redo(); }} /></>;
}
/** Une touche à changer : on clique, puis on appuie sur la nouvelle. */
function Touches({ redo }: { redo: () => void }) {
  const [on, setOn] = useState<Acte | null>(null), [mot, setMot] = useState('');
  useEffect(() => {
    if (!on) return; const f = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'Dead'].includes(e.key)) return; if (e.key === 'Escape') { setOn(null); setMot(''); return; } const k = clef(e); if (!permise(k)) { setMot(`« ${ecrit(k)} » est réservée au jeu. Essaie une autre touche.`); return; }
      const b = donner(on, k); setMot(b ? `« ${b.nom} » n’a plus de touche : donne-lui-en une autre.` : ''); setOn(null); redo(); }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true);
  }, [on]);
  const G = new Map<string, Action[]>(); for (const a of ACTIONS) G.set(a.groupe, [...(G.get(a.groupe) ?? []), a]);
  return <><p class="note">Clique sur une touche, puis appuie sur la nouvelle. Échap annule.</p>{mot && <p class="conseil" role="status">{mot}</p>}<div class="touches-jeu">{[...G].map(([n, L]) => <section key={n}><h3>{n}</h3><ul>{L.map((a) => <li key={a.id}><span>{a.nom}</span><button class={on === a.id ? 'on' : touche(a.id) ? '' : 'vide'} aria-label={`${a.nom} : ${ecrit(touche(a.id))}. Changer`} onClick={() => { setMot(''); setOn(on === a.id ? null : a.id); }}>{on === a.id ? 'Appuie…' : ecrit(touche(a.id))}</button></li>)}</ul></section>)}
    <section><h3>Toujours</h3><ul><li><span>Fermer, annuler, menu de pause</span><kbd>Échap</kbd></li><li><span>Valider un tracé ou une ligne</span><kbd>Entrée</kbd></li><li><span>Tracer tout droit</span><kbd>Maj</kbd></li><li><span>Suivre la ligne réelle</span><kbd>Ctrl</kbd></li><li><span>Plein écran</span><kbd>F11</kbd></li></ul></section></div></>;
}
let garde: Onglet = 'son';
export function Reglages() {
  const [o, setO] = useState<Onglet>(garde), [, n] = useState(0), redo = () => n((x) => x + 1), S = settings, up = <K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) => { setSetting(k, v); redo(); }; garde = o; useEffect(() => onFull(redo), []); useEffect(() => onSettings(redo), []);
  const raz = ({ son: ['vol', 'muet', 'fond'], image: ['anim', 'night', 'filet', 'scale'], jeu: ['auto', 'update'], touches: ['touches'], confort: ['couleurs', 'contraste', 'texte'] } as const)[o];
  return <div class="reglages"><div class="onglets" role="tablist" aria-label="Réglages">{ONGLETS.map(([k, t]) => <button key={k} role="tab" aria-selected={o === k} class={o === k ? 'on' : ''} onClick={() => setO(k)}>{t}</button>)}</div><div class="volet-reglages" role="tabpanel" key={o}>
    {o === 'son' && <Son redo={redo} />}
    {o === 'image' && <><Check t="Plein écran" d="Aussi avec la touche F11." v={S.full} set={(v) => up('full', v)} /><Check t="Animations" d="Menus, chargements, pluie et neige." v={S.anim} set={(v) => up('anim', v)} /><Check t="Jour et nuit" d="La carte s’assombrit le soir et les fenêtres s’allument." v={S.night} set={(v) => up('night', v)} /><Check t="Filet de ligne" d="Rappelle la couleur de la ligne sur le toit des trains." v={S.filet} set={(v) => up('filet', v)} />
      {window.bureau && <div class="ligne"><span>Taille de l’interface</span><Seg label="Taille de l’interface" v={S.scale} o={[[0.9, 'Petite'], [1, 'Normale'], [1.15, 'Grande'], [1.3, 'Très grande']]} set={(v) => up('scale', v)} /></div>}</>}
    {o === 'jeu' && <><div class="ligne"><span>Sauvegarde automatique</span><Seg label="Sauvegarde automatique" v={S.auto} o={[['jour', 'Chaque jour de jeu'], ['5', '5 min'], ['15', '15 min'], ['non', 'Jamais']]} set={(v) => up('auto', v)} /></div><p class="note">La partie s’enregistre aussi quand tu reviens au menu ou que tu fermes le jeu.</p>
      {window.bureau && <Check t="Chercher les mises à jour au démarrage" d={`Version installée : ${window.bureau.version}.`} v={S.update} set={(v) => up('update', v)} />}{window.bureau && <UpdateLine />}</>}
    {o === 'touches' && <Touches redo={redo} />}
    {o === 'confort' && <><div class="ligne"><span>Couleurs des états et des cartes</span><Seg label="Couleurs" v={S.couleurs} o={[['normal', 'Normales'], ['rougevert', 'Rouge et vert mal distingués'], ['bleujaune', 'Bleu et jaune mal distingués']]} set={(v) => up('couleurs', v)} /></div><p class="nuancier" aria-hidden="true"><i class="bon" />bon<i class="moyen" />moyen<i class="mal" />mauvais</p>
      <div class="ligne"><span>Taille des textes</span><Seg label="Taille des textes" v={S.texte} o={[[1, 'Normale'], [1.12, 'Grande'], [1.25, 'Très grande']]} set={(v) => up('texte', v)} /></div>
      <Check t="Contraste renforcé" d="Textes plus foncés, bordures visibles, noms mieux détachés de la carte." v={S.contraste} set={(v) => up('contraste', v)} /><Check t="Moins d’animations" d="Fige les menus, les chargements, la pluie et la neige." v={!S.anim} set={(v) => up('anim', !v)} /></>}
    <button class="lien raz" onClick={() => { remettre([...raz]); redo(); }}>Remettre cette page comme à l’origine</button></div></div>;
}
