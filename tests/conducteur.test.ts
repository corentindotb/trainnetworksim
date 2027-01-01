import { describe, expect, it } from 'vitest';
import { TRAIN } from '../src/core/catalog';
import { prendre, type Conduite, type Niveau } from '../src/core/conduite';
import { GRADES, gradeDe, inscrireService, LECONS, ouvert, PERMIS, points, pointsDe, SERVICE } from '../src/core/services';
import { jouable } from './outils';

const note = (niveau: Niveau): Conduite => ({ ...prendre(1, 'fin', 0, 0, niveau), km: 10, arrets: [{ st: 1, ecart: 0, retard: 0 }] });
describe('carrière de conducteur', () => {
  it('chaque service a un train, un grade, et les points demandés se gagnent avec les grades précédents', () => {
    let maxi = 0; for (const g of GRADES) { expect(g.pts, g.id).toBeLessThanOrEqual(maxi); maxi += g.services.length * 3; for (const q of g.services) { expect(TRAIN[q.type], q.id).toBeTruthy(); expect(SERVICE[q.id].grade).toBe(g); } } // même en facile, sans l'école
  });
  it('les étoiles, le niveau et l’école donnent des points, et un grade s’ouvre', () => {
    const p = PERMIS(); expect(points(p)).toBe(0); expect(gradeDe(p).g).toBe(GRADES[0]); expect(ouvert(p, GRADES[1])).toBe(false); p.lecons = LECONS.map((l) => l.id); expect(points(p)).toBe(3);
    const [a, b] = GRADES[0].services, r = inscrireService(p, a.id, note('expert')); expect(r).toEqual({ mieux: true, grade: GRADES[1] }); expect(pointsDe(p.notes[a.id])).toBe(5); expect(p.km).toBe(10); expect(inscrireService(p, a.id, note('facile')).mieux).toBe(false); expect(p.notes[a.id].niveau).toBe('expert'); expect(inscrireService(p, b.id, note('facile')).grade).toBe(GRADES[2]); expect(points(p)).toBe(11); // 3 de l'école, 5, puis 3
  });
});
describe('leçons et services de ville', () => { for (const id of ['depart', 'pluie', 'tram1', 'tram2', 'tram3', 'metro1', 'metro2', 'metro3']) jouable(id); jouable('tram1', 'expert'); });
