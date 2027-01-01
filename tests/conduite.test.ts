import { describe, expect, it } from 'vitest';
import { bilan, conseil, panneaux, pilote, prochaine, ruban, tenir, VEILLE, type Conduite, type Niveau } from '../src/core/conduite';
import type { GenreIncident } from '../src/core/incidents';
import { Sim } from '../src/core/sim';
import { base, free, line } from './outils';

/** Conducteur appliqué : suit la vitesse conseillée, ouvre et ferme les portes, répond aux incidents et à la veille. */
function mener(s: Sim, C: Conduite) {
  const t = s.trains.find((q) => q.id === C.id)!, p = s.path(t)!; if (C.phase === 'quai' || C.phase === 'pret') { s.portes(); return; } if (t.st !== 'run') { s.manier(-0.5); return; }
  const c = conseil(C, s.typeOf(t), p, t, (x) => s.permis(t, x), s.adherence); if (C.inc?.k === 'animal') s.klaxonner(); if (C.inc?.k === 'signal' && t.v < 0.1) s.radio(); s.manier(pilote(C, c, t.v));
}
const jouer = (s: Sim, h: number, f?: (C: Conduite) => void) => { let hit = 0; for (let i = 0; i < h * 36000 && s.cond && s.cond.phase !== 'fin'; i++) { f ? f(s.cond) : mener(s, s.cond); s.step(0.1); if (i % 50 === 0) hit += free(s); } return hit; };
const depart = (tracks: number, trains: number, every = 10) => { const { s, ids } = base(tracks), l = line(s, ids, 'regio', trains, every); for (let i = 0; i < 7200 && !s.trains.some((t) => t.st === 'term'); i++) s.step(1); return { s, l, t: s.trains.find((q) => q.st === 'term')! }; };

describe('conduite', () => {
  for (const n of ['facile', 'normal', 'expert'] as Niveau[]) it(`niveau ${n} : un conducteur appliqué fait un trajet trois étoiles, sans freinage d’urgence`, () => {
    const { s, t } = depart(2, 3); expect(s.conduire(t.id, n)).toBeNull(); expect(jouer(s, 2)).toBe(0); const C = s.cond!; expect(C.phase).toBe('fin'); expect(C.arrets.length).toBe(2); expect(C.urgs, JSON.stringify(C)).toBe(0); expect(C.km).toBeGreaterThan(10);
    const B = bilan(C); expect(B.total, JSON.stringify([B, C])).toBeGreaterThanOrEqual(90); expect(s.carnet.conduites).toBe(1); s.lacher(); for (let i = 0; i < 3600; i++) s.step(1); expect(s.trains.some((q) => q.st === 'run')).toBe(true); // le service reprend tout seul
  });
  it('à fond sans jamais freiner, le contrôle de vitesse arrête le train au bout du quai et devant les signaux fermés', () => {
    const { s, t } = depart(1, 4, 8); s.conduire(t.id); const hit = jouer(s, 3, (C) => { if (C.phase === 'quai' || C.phase === 'pret') s.portes(); else s.manier(1); }); expect(hit).toBe(0); const C = s.cond!; expect(C.phase).toBe('fin'); expect(C.urgs).toBeGreaterThan(1); for (const a of C.arrets) expect(Math.abs(a.ecart)).toBeLessThan(16); expect(bilan(C).etoiles).toBe(0);
  });
  it('en facile, tirer à fond suffit : le train respecte les limites et s’arrête de lui-même à quai', () => {
    const { s, t } = depart(2, 3); s.conduire(t.id, 'facile'); let auto = 0; const hit = jouer(s, 3, (C) => { if (C.phase === 'quai' || C.phase === 'pret') s.portes(); else s.manier(1); if (C.auto) auto++; }); const C = s.cond!; expect(hit).toBe(0); expect(C.phase).toBe('fin'); expect(C.urgs).toBe(0); expect(auto).toBeGreaterThan(50); expect(C.vite).toBeLessThan(1); for (const a of C.arrets) expect(Math.abs(a.ecart)).toBeLessThan(6);
  });
  it('en expert, la veille oubliée arrête le train, et la pluie fait patiner', () => {
    const { s, t } = depart(2, 3); s.conduire(t.id, 'expert'); let v = 0; for (let i = 0; i < 30000 && !v; i++) { const C = s.cond!, w = C.veille; mener(s, C); if (t.v > 2) C.veille = w; s.step(0.1); if (C.urg === 'veille') v = i; } expect(v).toBeGreaterThan(VEILLE * 10); while (t.v > 0) s.step(0.1); s.step(0.1); expect(s.cond!.urg).toBe('');
    s.temps = { grip: 0.7, v: 1, k: 'neige' }; s.manier(1); let p = 0; for (let i = 0; i < 300; i++) { s.step(0.1); if (s.cond!.patine) p++; } expect(p).toBeGreaterThan(10);
  });
  for (const k of ['signal', 'animal', 'travaux', 'porte'] as GenreIncident[]) it(`incident « ${k} » : la bonne réaction le règle sans freinage d’urgence`, () => {
    const { s, t } = depart(2, 3); s.conduire(t.id, 'normal'); s.cond!.prevus = [{ k, km: k === 'porte' ? 0 : 1.2 }]; expect(jouer(s, 3)).toBe(0); const C = s.cond!; expect(C.phase).toBe('fin'); expect(C.faits, JSON.stringify(C)).toEqual([{ k, bien: true }]); expect(C.urgs).toBe(0);
  });
  it('un animal sans coup de klaxon arrête le train, qui ne l’atteint jamais', () => {
    const { s, t } = depart(2, 3); s.conduire(t.id, 'normal'); s.cond!.prevus = [{ k: 'animal', km: 1.2 }]; let au = 1e9; for (let i = 0; i < 9000; i++) { const C = s.cond!; if (C.phase === 'pret') s.portes(); else s.manier(1); s.step(0.1); if (C.inc) au = Math.min(au, C.inc.s - t.s); } expect(au).toBeGreaterThan(5); expect(au).toBeLessThan(30); expect(s.cond!.urgs).toBeGreaterThan(0);
  });
  it('les portes s’ouvrent seules si on les oublie, et rendre les commandes laisse le train continuer', () => {
    const { s, t } = depart(2, 2); s.conduire(t.id); let quai = 0; for (let i = 0; i < 20000 && !quai; i++) { const C = s.cond!; if (C.phase === 'quai') quai = i; else mener(s, C); s.step(0.1); } expect(quai).toBeGreaterThan(0); for (let i = 0; i < 250; i++) s.step(0.1); expect(t.st).toBe('dwell'); s.lacher(); expect(s.cond).toBeNull(); for (let i = 0; i < 400; i++) s.step(1); expect(t.st).not.toBe('dwell');
  });
  it('la manette suit la touche tenue et s’arrête au neutre', () => {
    const { s, t } = depart(2, 2); s.conduire(t.id); const C = s.cond!; C.cmd = -0.3; for (let i = 0; i < 30 && C.cmd < 0; i++) tenir(C, 1, 1 / 60); expect(C.cmd).toBe(0); tenir(C, 1, 1 / 60); expect(C.cmd).toBe(0); for (let i = 0; i < 90; i++) tenir(C, 1, 1 / 60); expect(C.cmd).toBe(1); s.urgence(); expect(C.secours).toBe(true); tenir(C, 1, 1 / 60); expect(C.secours).toBe(false);
  });
  it('le ruban annonce les gares, les signaux et le prochain ralentissement', () => {
    const { s, t } = depart(2, 3); s.conduire(t.id); for (let i = 0; i < 1500; i++) { mener(s, s.cond!); s.step(0.1); } const p = s.path(t)!, va = (x: number) => s.permis(t, x), R = ruban(s.cond!, p, t.s, 9000, va); expect(R.gares.length).toBeGreaterThan(0); expect(R.signaux.length).toBeGreaterThan(1); expect(R.v.length).toBe(81); const q = prochaine(p, t.s, p.L, va); expect(q!.v * 3.6).toBeLessThan(45); expect(t.s + q!.d).toBeLessThanOrEqual(p.L); for (const b of panneaux(p, t.s, 9000, va)) expect(b.v % 5).toBe(0);
  });
  it('refuse un train garé au dépôt', () => { const { s, ids } = base(2), l = line(s, ids, 'regio', 2); expect(s.conduire(s.trains[0].id)).toMatch(/pas en service/); expect(l.fleet).toBe(2); });
});
