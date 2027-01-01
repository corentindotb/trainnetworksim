// Menu de pause, réglages, options de partie et écran de chargement.
import { useEffect, useRef, useState } from 'preact/hooks';
import { TRAINS } from '../core/catalog';
import type { Options } from '../core/sim';
import type { Game } from './game';
import { Check, Head, Seg } from './parts';
import { UpdateLine } from './update';
import { onFull, setSetting, settings } from './settings';
import { passing } from './train3d';

export const OPTIONS: [keyof Options, string, string][] = [
  ['horaires', 'Horaires précis', 'Choisis la minute de départ à chaque terminus et soigne les correspondances.'],
  ['usure', 'Usure et entretien', 'Les rames s’usent, passent en révision au dépôt et tombent en panne si tu les négliges.'],
  ['evenements', 'Événements', 'Matchs, travaux, pannes de signalisation, pluie ou neige viennent bousculer le service.'],
  ['chantiers', 'Chantiers', 'Voies, gares et dépôts mettent plusieurs jours à se construire, avec leurs engins sur la carte.'],
  ['villes', 'Villes qui évoluent', 'Les quartiers bien desservis gagnent des habitants, des emplois et des immeubles.'],
  ['contrats', 'Contrats', 'Villes et industriels te proposent des missions, avec une prime si tu tiens le délai.'],
];
export function SettingsForm() {
  const [, redo] = useState(0), up = <K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) => { setSetting(k, v); redo((n) => n + 1); };
  useEffect(() => onFull(() => redo((n) => n + 1)), []);
  return <div class="reglages"><Check t="Plein écran" d="Aussi avec la touche F11." v={settings.full} set={(v) => up('full', v)} /><Check t="Animations" d="Menus, chargements, pluie et neige." v={settings.anim} set={(v) => up('anim', v)} /><Check t="Jour et nuit" d="La carte s’assombrit le soir et les fenêtres s’allument." v={settings.night} set={(v) => up('night', v)} /><Check t="Filet de ligne" d="Rappelle la couleur de la ligne sur le toit des trains." v={settings.filet} set={(v) => up('filet', v)} />
    {window.bureau && <div class="ligne"><span>Taille de l’interface</span><Seg label="Taille de l’interface" v={settings.scale} o={[[0.9, 'Petite'], [1, 'Normale'], [1.15, 'Grande'], [1.3, 'Très grande']]} set={(v) => up('scale', v)} /></div>}
    <div class="ligne"><span>Sauvegarde automatique</span><Seg label="Sauvegarde automatique" v={settings.auto} o={[['jour', 'Chaque jour de jeu'], ['5', '5 min'], ['15', '15 min'], ['non', 'Jamais']]} set={(v) => up('auto', v)} /></div>
    {window.bureau && <Check t="Chercher les mises à jour au démarrage" d={`Version installée : ${window.bureau.version}.`} v={settings.update} set={(v) => up('update', v)} />}{window.bureau && <UpdateLine />}</div>;
}
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`; };
export function GameMenu({ g, quit }: { g: Game; quit: (lose?: boolean) => void }) {
  const p = g.menu!, go = (m: Game['menu']) => { g.menu = m; g.emit(); }, back = () => go('pause'), first = useRef<HTMLButtonElement>(null); useEffect(() => first.current?.focus(), [p]);
  if (p === 'reglages') return <div class="voile"><section class="fiche pause" key={p}><Head kicker="S’appliquent à toutes tes parties" close={back}><h2>Réglages</h2></Head><SettingsForm /><footer><button class="ok" onClick={back}>Retour</button></footer></section></div>;
  if (p === 'partie') return <div class="voile"><section class="fiche pause" key={p}><Head kicker={g.saveName} close={back}><h2>Options de la partie</h2></Head><div class="reglages">{OPTIONS.map(([k, t, d]) => <Check key={k} t={t} d={d} v={g.sim.opt[k]} set={(v) => { g.sim.setOptions({ [k]: v }); g.emit(); }} />)}</div><p class="note">Tu peux les changer à tout moment. Sans usure, toutes les rames sont remises à neuf ; sans chantiers, les travaux en cours se terminent aussitôt.</p><footer><button class="ok" onClick={back}>Retour</button></footer></section></div>;
  return <div class="voile" onClick={(e) => e.target === e.currentTarget && g.closeMenu()}><section class="fiche pause" key={p} aria-label="Menu de pause"><Head kicker={g.saveName} close={() => g.closeMenu()}><h2>Partie en pause</h2></Head>
    <nav><button ref={first} class="ok" onClick={() => g.closeMenu()}><b>Reprendre</b></button>
      <button onClick={async () => { await g.save(); g.emit(); }}><b>Enregistrer</b><span>{g.savedAt ? `Dernière sauvegarde ${ago(g.savedAt)}` : 'Pas encore enregistrée depuis l’ouverture'}</span></button>
      <button onClick={() => go('partie')}><b>Options de la partie</b><span>Horaires précis, usure, événements, chantiers, villes</span></button><button onClick={() => { g.closeMenu(); g.liv = 0; g.emit(); }}><b>Livrée de la compagnie</b><span>Les couleurs de tous tes trains</span></button><button onClick={() => { g.closeMenu(); g.show('musee'); }}><b>Musée et succès</b><span>Tes trains, leurs records et tes exploits</span></button><button onClick={() => go('reglages')}><b>Réglages</b><span>Plein écran, taille de l’interface, animations</span></button><button onClick={() => { g.closeMenu(); g.setSpeed(0); g.panel = 'help'; g.emit(); }}><b>Aide</b><span>Premiers pas et raccourcis</span></button>
      <button class="quitter" onClick={() => quit()}><b>Enregistrer et revenir à l’accueil</b><span>Tu retrouveras cette partie dans « {g.sim.car ? 'Carrière' : 'Mes parties'} »</span></button>
      {g.unsaved && <button class="rouge" onClick={() => quit(true)}><b>Quitter sans enregistrer</b><span>La sauvegarde a échoué : ce que tu as fait depuis la dernière sera perdu</span></button>}</nav></section></div>;
}

const TIPS = ['Le plan du réseau se dessine tout seul et s’enregistre en image : bouton à côté de « Mes lignes ».', 'Un contrat signé rapporte une prime s’il est tenu à temps, et coûte une pénalité sinon.', 'Un port ou une usine se relie avec un terminal de fret : outil Gare, puis Fret.', 'Un train de fret roule à 100 km/h : ajoute une gare de garage à son parcours pour que les autres le doublent.', 'Un site bien desservi expédie davantage de mois en mois.', 'Maintiens Maj pour poser une voie parfaitement droite.', 'Avec Ctrl, le tracé suit la ligne qui existe dans la vraie vie.', 'Une rame de plus de 130 m prend deux places au dépôt, quatre au-delà de 270 m.', 'Une ligne peut avoir des omnibus et des express : ajoute-les dans l’onglet Arrêts.', 'Avec des quais assez longs, deux rames roulent accouplées aux heures de pointe.', 'Sur voie unique, une gare à deux voies permet aux trains de se croiser.', 'Clique sur une gare pour voir son tableau des départs.', 'Le graphique de circulation montre où tes trains vont se croiser.', 'Une courbe serrée se construit partout, mais les trains y ralentissent.', 'Suis un train de près : ses portes, ses phares et ses freins sont simulés.'];
/** Écran de transition : une rame traverse l'écran au rythme de l'avancement. */
export function Loading({ text, f, out }: { text: string; f: number; out?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), goal = useRef(f), [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]); goal.current = f;
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!, T = TRAINS[Math.floor(Math.random() * TRAINS.length)], d = Math.min(2, devicePixelRatio); let raf = 0, x = settings.anim ? 0 : goal.current, last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000), w = cv.clientWidth, h = cv.clientHeight; last = now; x += (goal.current - x) * (1 - Math.exp(-dt * 3.2)); if (cv.width !== w * d) { cv.width = w * d; cv.height = h * d; } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
      const y = h - 26, k = Math.min(13, (h - 60) / 4.4), front = 90 + x * (w - 60); g.fillStyle = '#31405f'; g.fillRect(0, y + 7, w, 9); g.fillStyle = '#4a5b80'; for (let i = 0; i < w; i += 15) g.fillRect(i, y + 5, 6, 4); g.fillStyle = '#93a2bd'; g.fillRect(0, y + 2, w, 3); g.fillStyle = '#ffc233'; g.fillRect(0, y + 2, Math.min(w, front - 20), 3);
      passing(g, T, front, y + 1, k, w, h, d);
      const b = g.createLinearGradient(front, 0, front + 190, 0); b.addColorStop(0, 'rgba(255,240,195,.35)'); b.addColorStop(1, 'rgba(255,240,195,0)'); g.fillStyle = b; g.beginPath(); g.moveTo(front, y - k * 1.1); g.lineTo(front + 190, y - k * 2.2); g.lineTo(front + 190, y + 2); g.lineTo(front, y - k * 0.5); g.closePath(); g.fill(); raf = requestAnimationFrame(step);
    }; raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, []);
  return <main class={`chargement${out ? ' sort' : ''}`} aria-live="polite"><h1>Grand Réseau</h1><canvas ref={ref} aria-hidden="true" /><p>{text}</p><small>{tip}</small></main>;
}
