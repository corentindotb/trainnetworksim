import '@fontsource-variable/overpass'; import '@fontsource/overpass-mono/600.css'; import './style.css'; import './menu.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Accueil, type Open } from './accueil';
import { inscrire } from './compagnie';
import type { Game } from './game';
import { store } from './io';
import { Loading } from './menus';
import { Play } from './panels';
import { startCouleurs } from './couleurs';
import { settings, startSettings } from './settings';
import { startSon } from './son';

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
    if (!g || job) return; g.setSpeed(0); inscrire(g.region.id, g.sim); if (lose && g.sim.car && g.sim.over) await store.remove(g.saveId).catch(() => 0); setJob({ t: lose ? 'Fermeture de la partie' : 'Enregistrement de la partie', f: 0.45 }); await wait(700);
    if (!lose && !(await g.save(true))) { g.unsaved = true; g.menu = 'pause'; setJob(null); g.emit(); return; } setG(null); await lift('Retour à l’accueil');
  };
  return <>{g ? <Play key={g.saveId} g={g} quit={quit} /> : <Accueil open={open} />}{job && <Loading text={job.t} f={job.f} out={job.out} />}</>;
}
startSettings(); startCouleurs(); startSon();
render(<App />, document.getElementById('app')!);
