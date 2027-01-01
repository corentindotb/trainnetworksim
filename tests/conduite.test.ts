import { describe, expect, it } from 'vitest';
import { bilan, prochaine, ruban, type Conduite } from '../src/core/conduite';
import { stopFront } from '../src/core/routing';
import { Sim } from '../src/core/sim';
import { base, free, line } from './outils';

/** Conducteur appliqué : suit la vitesse permise, freine en douceur vers le repère, ouvre et ferme les portes. */
function tenir(s: Sim, C: Conduite, mou = 1) {
  const t = s.trains.find((q) => q.id === C.id)!, p = s.path(t)!; if (C.phase === 'quai' || C.phase === 'pret') { s.portes(); return; } if (t.st !== 'run') { s.manier(-3); return; }
  const T = s.typeOf(t), end = stopFront(p, t.stop, T.len), but = C.ferme !== null ? Math.min(end, C.ferme - 12) : end, d = Math.max(0, but - t.s - 0.3), ahead = Math.min(s.permis(t, t.s + t.v * 4), s.permis(t)), vt = Math.min(ahead * mou - 0.3, Math.sqrt(2 * T.b * 0.55 * d)), e = vt - t.v;
  s.manier(d < 0.5 ? -4 : e > 0.8 ? 5 : e > 0.2 ? 2 : e > -0.25 ? 0 : e > -0.7 ? -2 : e > -1.6 ? -4 : -5);
}
const jouer = (s: Sim, h: number, f?: (C: Conduite) => void) => { let hit = 0; for (let i = 0; i < h * 36000 && s.cond && s.cond.phase !== 'fin'; i++) { f ? f(s.cond) : tenir(s, s.cond); s.step(0.1); if (i % 50 === 0) hit += free(s); } return hit; };
const depart = (tracks: number, trains: number, every = 10) => { const { s, ids } = base(tracks), l = line(s, ids, 'regio', trains, every); for (let i = 0; i < 7200 && !s.trains.some((t) => t.st === 'term'); i++) s.step(1); return { s, l, t: s.trains.find((q) => q.st === 'term')! }; };

describe('conduite', () => {
  it('un conducteur appliqué fait un trajet trois étoiles, sans freinage d’urgence', () => {
    const { s, t } = depart(2, 3); expect(s.conduire(t.id)).toBeNull(); expect(jouer(s, 2)).toBe(0); const C = s.cond!; expect(C.phase).toBe('fin'); expect(C.arrets.length).toBe(2); expect(C.urgs).toBe(0); expect(C.km).toBeGreaterThan(10);
    const B = bilan(C); expect(B.total, JSON.stringify([B, C])).toBeGreaterThanOrEqual(90); expect(s.carnet.conduites).toBe(1); s.lacher(); for (let i = 0; i < 3600; i++) s.step(1); expect(s.trains.some((q) => q.st === 'run')).toBe(true); // le service reprend tout seul
  });
  it('à fond sans jamais freiner, le contrôle de vitesse arrête le train au bout du quai et devant les signaux fermés', () => {
    const { s, t } = depart(1, 4, 8); s.conduire(t.id); const hit = jouer(s, 3, (C) => { if (C.phase === 'quai' || C.phase === 'pret') s.portes(); else s.manier(5); }); expect(hit).toBe(0); const C = s.cond!; expect(C.phase).toBe('fin'); expect(C.urgs).toBeGreaterThan(1); for (const a of C.arrets) expect(Math.abs(a.ecart)).toBeLessThan(16); expect(bilan(C).etoiles).toBe(0);
  });
  it('les portes s’ouvrent seules si on les oublie, et rendre les commandes laisse le train continuer', () => {
    const { s, t } = depart(2, 2); s.conduire(t.id); let quai = 0; for (let i = 0; i < 20000 && !quai; i++) { const C = s.cond!; if (C.phase === 'quai') quai = i; else tenir(s, C); s.step(0.1); } expect(quai).toBeGreaterThan(0); for (let i = 0; i < 250; i++) s.step(0.1); expect(t.st).toBe('dwell'); s.lacher(); expect(s.cond).toBeNull(); for (let i = 0; i < 400; i++) s.step(1); expect(t.st).not.toBe('dwell');
  });
  it('le ruban annonce les gares, les signaux et le prochain ralentissement', () => {
    const { s, t } = depart(2, 3); s.conduire(t.id); for (let i = 0; i < 1500; i++) { tenir(s, s.cond!); s.step(0.1); } const p = s.path(t)!, va = (x: number) => s.permis(t, x), R = ruban(s.cond!, p, t.s, 9000, va); expect(R.gares.length).toBeGreaterThan(0); expect(R.signaux.length).toBeGreaterThan(1); expect(R.v.length).toBe(81); const q = prochaine(p, t.s, p.L, va); expect(q!.v * 3.6).toBeLessThan(45); expect(t.s + q!.d).toBeLessThanOrEqual(p.L);
  });
  it('refuse un train garé au dépôt', () => { const { s, ids } = base(2), l = line(s, ids, 'regio', 2); expect(s.conduire(s.trains[0].id)).toMatch(/pas en service/); expect(l.fleet).toBe(2); });
});
