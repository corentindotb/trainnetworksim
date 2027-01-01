// Le jeu : accueil ou partie en cours, et l'écran de chargement entre les deux.
import { tr } from '../core/langue';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Accueil, type Open } from './accueil';
import { monterCours } from './ecole';
import { inscrire } from './compagnie';
import type { Game } from './game';
import { store } from './io';
import { Loading } from './menus';
import { Play } from './panels';
import { startCouleurs } from './couleurs';
import { avantRelance, settings, startSettings } from './settings';
import { startSon } from './son';

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, settings.anim ? ms : Math.min(ms, 40)));
interface Job { t: string; f: number; out?: boolean }
function App() {
  const [g, setG] = useState<Game | null>(null), [job, setJob] = useState<Job | null>(null), lift = async (t: string) => { setJob({ t, f: 1 }); await wait(750); setJob({ t, f: 1, out: true }); await wait(320); setJob(null); };
  useEffect(() => { (window as any).__jeu = g; avantRelance.f = async () => { if (!g) return ''; const v = g.speed; g.setSpeed(0); const ok = await g.save(true); if (!ok) g.setSpeed(v); return ok ? g.saveId : null; }; const f = () => { if (g) void g.save(true); }; addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [g]);
  const open: Open = async (t, make) => {
    setJob({ t, f: 0.35 }); await wait(700); let x: Game; try { x = await make(); } catch (e) { setJob(null); throw e; }
    setJob({ t: tr`Affichage de la carte`, f: 0.75 }); await wait(250); setG(x); for (const t0 = performance.now(); !x.shown && performance.now() - t0 < 3500; ) await new Promise((ok) => setTimeout(ok, 50)); await lift(tr`En voiture !`);
  };
  const quit = async (lose = false) => {
    if (!g || job) return; g.setSpeed(0); if (g.cours) { setJob({ t: tr`Retour au menu`, f: 0.6 }); await wait(500); setG(null); await lift(tr`Retour au menu`); return; } inscrire(g.region.id, g.sim); if (lose && g.sim.car && g.sim.over) await store.remove(g.saveId).catch(() => 0); setJob({ t: lose ? tr`Fermeture de la partie` : tr`Enregistrement de la partie`, f: 0.45 }); await wait(700);
    if (!lose && !(await g.save(true))) { g.unsaved = true; g.menu = 'pause'; setJob(null); g.emit(); return; } setG(null); await lift(tr`Retour au menu`);
  };
  if (g) g.sortir = (q, nom = '') => void (q ? open(nom, () => monterCours(q)).catch((e) => { setG(null); console.error(e); }) : quit());
  return <>{g ? <Play key={g.saveId} g={g} quit={quit} /> : <Accueil open={open} />}{job && <Loading text={job.t} f={job.f} out={job.out} />}</>;
}
export function demarrer() { startSettings(); startCouleurs(); startSon(); render(<App />, document.getElementById('app')!); }
