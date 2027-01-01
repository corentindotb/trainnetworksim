import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { clore, demande, proposer, rempli, suivi, type Contrat } from '../src/core/contrats';
import { atteint, DEFIS, intitule, juger, lieu, mesure, trajet, type Partie } from '../src/core/defis';
import { NO_OPT, Sim } from '../src/core/sim';
import { base, line, run, toy } from './outils';

const ids = (JSON.parse(readFileSync('public/regions/index.json', 'utf8')) as { id: string }[]).map((r) => r.id);
describe('défis', () => {
  it('chaque région a le sien, avec des lieux qui existent et des réglages sensés', () => {
    expect(new Set(DEFIS.map((d) => d.id)).size).toBe(DEFIS.length); for (const id of ids) expect(DEFIS.some((d) => d.region === id)).toBe(true);
    for (const id of ids) { const L = DEFIS.filter((d) => d.region === id).flatMap((d) => d.buts).filter((b) => b.k === 'liaison'); if (!L.length) continue; const r = JSON.parse(gunzipSync(readFileSync(`public/regions/${id}.bin`)).toString()); for (const b of L) { expect(lieu(r, b.a), `${id} ${b.a}`).toBeTruthy(); expect(lieu(r, b.b), `${id} ${b.b}`).toBeTruthy(); } }
    for (const d of DEFIS) { expect(d.buts.length).toBe(3); expect(d.jours).toBeGreaterThanOrEqual(36); expect(d.money).toBeGreaterThan(1e8); for (const b of d.buts) expect(intitule(b).length).toBeGreaterThan(8); }
  });
  it('les étoiles se gagnent la nuit, restent acquises, et l’échéance clôt le défi', () => {
    const s = new Sim(toy(), 'realiste', false, undefined, NO_OPT, DEFIS[0]); expect(s.money).toBe(DEFIS[0].money); expect(s.defi).toMatchObject({ id: DEFIS[0].id, fin: null }); let end = 0; s.onDefi = () => end++; run(s, 20); expect(s.defi!.got).toEqual([null, null, null]); s.day = DEFIS[0].jours - 1; run(s, 24); expect(s.defi!.fin).toBe(DEFIS[0].jours); expect(end).toBe(1); run(s, 24); expect(end).toBe(1);
    const p: Partie = { id: DEFIS[0].id, got: [null, null, null], fin: null, vu: false }, q = new Sim(toy(), 'libre', false); q.hist.push({ day: 0, pax: 1e6, money: 0, led: q.led, punct: 0.95 }); expect(juger(q, p).length).toBe(2); expect(p.got[1]).toBeNull(); q.hist[0].pax = 0; juger(q, p); expect(p.got[0]).not.toBeNull();
    const r = new Sim(toy(), 'realiste', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(r.defi).toEqual(s.defi);
  });
  it('mesure voyageurs, ponctualité et temps entre deux villes', () => {
    const { s, ids: g } = base(2), P = s.region.places; line(s, g, 'regio', 4, 15); run(s, 26); expect(mesure(s, { k: 'voyageurs', n: 1 })).toBe(s.hist[s.hist.length - 1].pax); expect(mesure(s, { k: 'part', n: 1 })).toBeGreaterThan(0); expect(atteint(s, { k: 'ponctualite', n: 50, min: 1e9 })).toBe(false); expect(atteint(s, { k: 'ponctualite', n: 50, min: 1 })).toBe(true);
    P.push(['Ouest', -6000, 200, 1, 9000], ['Est', 6000, -200, 1, 9000], ['Loin', 0, 9000, 1, 9000]); const t = trajet(s, 'Ouest', 'Est')!; expect(t).toBeGreaterThan(8); expect(t).toBeLessThan(40); expect(trajet(s, 'Ouest', 'Loin')).toBeNull();
  });
});
describe('contrats', () => {
  it('une demande adaptée, tenue ou manquée', () => {
    const { s, ids: g } = base(2), P = s.region.places; P.splice(0, P.length, ['Centre', 0, 0, 0, 90000], ['Ouest', -6000, 200, 1, 12000], ['Est', 6000, -200, 1, 9000], ['Loin', 0, 7000, 1, 9000]); line(s, g, 'regio', 4, 15); run(s, 26); s.contrats = []; /* la nuit a pu amener une offre */ let i = 0; const rnd = () => ((i = (i * 16807 + 11) % 2147483647) / 2147483647), L: Contrat[] = []; for (let k = 0; k < 60; k++) { const c = proposer(s, k, rnd); if (c) L.push(c); }
    expect(L.length).toBeGreaterThan(40); expect(new Set(L.map((c) => c.k)).size).toBeGreaterThan(2); for (const c of L) { expect(rempli(s, c), demande(c)).toBe(false); expect(c.prime).toBeGreaterThan(c.peine); expect(c.mois).toBeGreaterThan(5); expect(c.who).not.toBe('Centre'); }
    const loin = L.find((c) => c.who === 'Loin')!; s.contrats = [loin]; for (let k = 0; k < 60; k++) expect(proposer(s, k, rnd)?.who).not.toBe('Loin'); // une seule demande à la fois par ville
    const c: Contrat = { id: 1, k: 'desserte', who: 'Ouest', x: -6000, y: 200, n: 20, mois: 5, prime: 4e6, peine: 1e6, etat: 'offre', fin: s.day + 8 }, d = { ...c, id: 2, n: 1e6 }; s.contrats = [c, d]; s.repondre(1, true); s.repondre(2, true); expect(c.fin).toBe(s.day + 5); expect(suivi(s, c)).toBeGreaterThan(20); let paid = 0; clore(s, (v) => (paid += v), () => 9); expect(c.etat).toBe('tenu'); expect(paid).toBe(4e6); s.day += 6; clore(s, (v) => (paid += v), () => 9); expect(d.etat).toBe('rate'); expect(paid).toBe(3e6);
  });
  it('les offres refusées ou périmées disparaissent, le reste survit à la sauvegarde', () => { const { s } = base(2); const c = (id: number): Contrat => ({ id, k: 'fret', who: 'x', x: 0, y: 0, site: 0, n: 10, mois: 5, prime: 1, peine: 1, etat: 'offre', fin: s.day + 1 }); s.contrats = [c(1), c(2), c(3)]; s.repondre(1, false); s.repondre(2, true); expect(s.contrats.length).toBe(2); s.day += 2; clore(s, () => {}, () => 9); expect(s.contrats.map((q) => q.id)).toEqual([2]); const r = new Sim(toy(), 'libre', false, JSON.parse(JSON.stringify(s.toJSON()))); expect(r.contrats).toEqual(s.contrats); });
});
