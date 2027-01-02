// Diagnostic du réseau : à partir du journal d'exploitation, des notes, les causes des retards, les points forts et les points faibles, avec de quoi conseiller. Aucun texte ici : l'interface les écrit (`ui/diagnostic.tsx`).
import { charge, voitures } from './analyse';
import { canCouple, DEPOT, KINDS, slotsOf, STATION, TRAIN } from './catalog';
import { amenage, plafond, prix } from './gares';
import { at, cumul, hyp, type Flat } from './geo';
import type { Cause, Suivi } from './journal';
import { MAX_TRACKS } from './network';
import type { Cat, Line, Sim } from './sim';

export type Axe = 'ponctualite' | 'fluidite' | 'places' | 'desserte' | 'finances' | 'materiel';
export type Faible = Exclude<Cause, 'allure'> | 'arret' | 'rames' | 'supprimes' | 'plein' | 'vide' | 'perte' | 'dort' | 'partis' | 'sature' | 'usure' | 'deficit' | 'inutile';
export type Fort = 'ponctuel' | 'fluide' | 'vedette' | 'remplie' | 'part' | 'reserve' | 'accueil' | 'confort' | 'parc' | 'benefice';
/** Un constat : sa gravité ou son importance de 0 à 1, ses chiffres et ses noms propres, l'endroit sur la carte. */
export interface Constat<K extends string = string> { k: K; w: number; v: Record<string, number>; n: string[]; c?: string; x?: number; y?: number; sel?: { t: 'station' | 'edge' | 'line'; id: number } }
export interface Rapport {
  t: number; depuis: number; cout: number; km: number; gares: number; trains: number;
  note: number; avant: { note: number; t: number } | null; notes: [Axe, number][];
  causes: { c: Cause; s: number }[]; faibles: Constat<Faible>[]; forts: Constat<Fort>[]; pistes: Constat<'voiture'>[];
  lignes: { id: number; nom: string; color: string; ponct: number | null; ret: number; occ: number; c: Cause | null }[];
}
/** Taille du réseau exploité : kilomètres de voie parcourus, gares desservies. */
export function taille(s: Sim) { let km = 0; for (const e of s.used()) km += (s.net.edges.get(e)?.len ?? 0) / 1000; return { km, gares: new Set([...s.lines.values()].flatMap((l) => l.stops)).size }; }
/** Prix d'un diagnostic, proportionnel à la taille du réseau : des équipes parcourent les voies et comptent dans les gares. */
export const PAR_KM = 8e3, PAR_GARE = 3e4;
export function prixDiagnostic(s: Sim) { const t = taille(s); return Math.max(1e5, Math.round((t.km * PAR_KM + t.gares * PAR_GARE) / 1e5) * 1e5); }
/** Des trains sont-ils arrivés au terminus depuis assez longtemps pour mesurer quelque chose ? */
export const mesurable = (s: Sim) => s.journal.T.some((q) => Object.values(q.l).some((l) => l.arr > 0 || l.sup > 2));

const milieu = (p: Flat) => { const c = cumul(p), { x, y } = at(p, c, c[c.length - 1] / 2); return { x, y }; };
const lim = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** Recettes et dépenses d'exploitation d'une journée, hors travaux, achats et primes. */
export function exploitation(led: Record<Cat, number>) { let r = 0, d = 0; for (const [k, v] of Object.entries(led)) if (k !== 'travaux' && k !== 'materiel' && k !== 'contrats') v > 0 ? (r += v) : (d -= v); return { r, d }; }

export function diagnostiquer(s: Sim): Rapport {
  const N = s.net, J = s.journal.T, T0 = taille(s), L = [...s.lines.values()], nom = (id: number) => N.stations.get(id)?.name ?? '';
  // ───── Mesures des dernières 24 heures au moins ─────
  const M = new Map<number, Suivi>(), zero = (): Suivi => ({ pk: 0, ck: 0, arr: 0, tard: 0, ret: 0, h: 0, on: 0, sup: 0 }), m = (id: number) => { let q = M.get(id); if (!q) M.set(id, (q = zero())); return q; }, tot = zero();
  const cle = new Map<number, number>(), section = (e: number) => { let k = cle.get(e); if (k === undefined) { const S = N.section(e); k = Math.min(...S); for (const q of S) cle.set(q, k); } return k; };
  const causes = new Map<Cause, number>(), lieux = new Map<string, { c: Cause; t: string; id: number; s: number; n: number; l: Map<number, number> }>(), parLigne = new Map<number, Map<Cause, number>>(), plein = new Map<number, { n: number; f: number; st: Map<number, number> }>(), partis = new Map<number, number>();
  for (const q of J) {
    for (const [id, l] of Object.entries(q.l)) if (s.lines.has(+id)) { const a = m(+id); for (const k in a) { a[k as keyof Suivi] += l[k as keyof Suivi]; tot[k as keyof Suivi] += l[k as keyof Suivi]; } }
    for (const [k, [sec, n]] of Object.entries(q.r)) {
      const [c, ou, l] = k.split('|') as [Cause, string, string]; if (!s.lines.has(+l)) continue; causes.set(c, (causes.get(c) ?? 0) + sec); const P = parLigne.get(+l) ?? new Map<Cause, number>(); parLigne.set(+l, P.set(c, (P.get(c) ?? 0) + sec));
      let t = ou[0], id = +ou.slice(1); if (c === 'chaine') { t = 'l'; id = +l; } if (t === 'e') { if (!N.edges.has(id)) continue; id = section(id); } else if (t === 's' ? !N.stations.has(id) : t === 'n' ? !N.nodes.has(id) : false) continue;
      const g = `${c}${t}${id}`, z = lieux.get(g) ?? { c, t, id, s: 0, n: 0, l: new Map() }; z.s += sec; z.n += n; z.l.set(+l, (z.l.get(+l) ?? 0) + sec); lieux.set(g, z);
    }
    for (const [k, [n, f]] of Object.entries(q.p)) { const [a, b] = k.split('|'), l = +b, z = plein.get(l) ?? { n: 0, f: 0, st: new Map() }; if (!s.lines.has(l)) continue; z.n += n; z.f += f; z.st.set(+a.slice(1), (z.st.get(+a.slice(1)) ?? 0) + n); plein.set(l, z); }
    for (const [k, n] of Object.entries(q.q)) partis.set(+k, (partis.get(+k) ?? 0) + n);
  }
  const F: Constat<Faible>[] = [], B: Constat<Fort>[] = [], perdu = [...causes].reduce((a, [, x]) => a + x, 0), marche = Math.max(1, tot.h), gene = [...causes].reduce((a, [c, x]) => a + (c === 'chaine' || c === 'allure' ? 0 : x), 0);
  const CH = charge(s), enLigne = (l: Line) => { const P = s.paths.get(l.id)?.[0]?.stops.map((q) => q.st) ?? l.stops, q = N.stations.get(P[P.length >> 1]); return q ? { x: q.x, y: q.y } : {}; }, gare = (id: number) => { const q = N.stations.get(id)!; return { x: q.x, y: q.y, sel: { t: 'station' as const, id } }; };
  const voie = (id: number) => { const S = N.section(id).map((i) => N.edges.get(i)!), M = milieu([...S].sort((a, b) => b.len - a.len)[0].pts), bouts = [...new Set(S.flatMap((q) => [q.a, q.b]).map((n) => N.nodes.get(n)?.st).filter((q): q is number => !!q))].map(nom); return { S, ...M, bouts: bouts.length > 1 ? bouts.slice(0, 2) : [pres(M.x, M.y)] }; };
  const pres = (x: number, y: number) => { let b = '', d = Infinity; for (const q of N.stations.values()) { const z = hyp(q.x - x, q.y - y); if (!q.depot && z < d) { d = z; b = q.name; } } return b; };
  const ligne = (l: Line) => ({ ...enLigne(l), c: l.color, sel: { t: 'line' as const, id: l.id } }), rame = (l: Line) => TRAIN[l.type].price * 1e6, manque = (l: Line) => s.needed(l) - l.fleet;

  // ───── Où les trains perdent du temps ─────
  for (const z of lieux.values()) {
    const part = z.s / marche, w = lim(part / 0.08) * 0.8 + (z.s / Math.max(1, perdu)) * 0.2, v: Record<string, number> = { s: z.s, n: z.n, part: z.s / Math.max(1, perdu), l: z.l.size }; if (z.s < 600 || part < 0.004) continue;
    if (z.c === 'croisement' || z.c === 'suivi') {
      const q = voie(z.id), mono = q.S.filter((e) => e.tracks < 2); let k: Faible = z.c; if (mono.length && z.c === 'suivi' && !q.S.some((e) => e.tracks > 1)) v.mono = 1;
      if (k === 'croisement') { v.km = mono.reduce((a, e) => a + e.len, 0) / 1000; v.prix = mono.reduce((a, e) => a + s.upgradeCost(e.id, 'voie'), 0); if (!mono.length) k = 'suivi'; }
      if (k === 'suivi') { const vieux = q.S.filter((e) => e.sig < 2), V = [...z.l.keys()].map((i) => TRAIN[s.lines.get(i)!.type].v); v.sig = vieux.length; v.ecart = Math.max(...V) - Math.min(...V); v.voies = Math.min(...q.S.map((e) => e.tracks)); const plus = q.S.filter((e) => e.tracks === v.voies && e.tracks < MAX_TRACKS); v.prix = vieux.length ? vieux.reduce((a, e) => a + s.upgradeCost(e.id, 'sig'), 0) : plus.reduce((a, e) => a + s.upgradeCost(e.id, 'voie'), 0); }
      F.push({ k, w, v, n: q.bouts, x: q.x, y: q.y, sel: { t: 'edge', id: z.id } });
    } else if (z.c === 'quai') {
      const q = N.stations.get(z.id)!, S = STATION[q.mode]; if (q.depot) continue; v.voies = q.platforms; v.term = L.filter((l) => l.fleet && (l.eff[0] === z.id || l.eff[l.eff.length - 1] === z.id)).length; v.plus = q.platforms < (q.mode === 'rail' ? 24 : 6) ? 1 : 0; v.prix = s.net_(((s.platCost(z.id) * q.len) / S.len) * 1e6); F.push({ k: 'quai', w, v, n: [q.name], ...gare(z.id) });
    } else if (z.c === 'foule' || z.c === 'double') {
      const q = N.stations.get(z.id)!, e = amenage(q).esc; v.moy = z.s / z.n; if (z.c === 'foule' && plafond(q, 'esc') > e) v.prix = s.net_(prix(q, 'esc', e + 1)); F.push({ k: z.c, w, v, n: [q.name], ...gare(z.id) });
    } else if (z.c === 'noeud') {
      const q = N.nodes.get(z.id)!; F.push({ k: 'noeud', w, v: { ...v, st: q.st ? 1 : 0 }, n: [pres(q.x, q.y)], x: q.x, y: q.y, ...(q.st && { sel: { t: 'station', id: q.st } }) });
    } else if (z.c === 'panne') { const l = s.lines.get(z.id)!, d = N.stations.get(l.dep); F.push({ k: 'panne', w, v: { ...v, bays: d?.bays ?? 0, prix: s.net_(DEPOT[d?.mode ?? 'rail'].bay * 1e6) }, n: [l.name, d?.name ?? ''], ...ligne(l) }); }
    else if (z.c === 'chaine') { const l = s.lines.get(z.id)!; if (manque(l) > 0) continue; const autres = [...(parLigne.get(l.id) ?? [])].reduce((a, [c, x]) => a + (c === 'chaine' || c === 'allure' ? 0 : x), 0); if (autres > z.s) continue; F.push({ k: 'chaine', w, v: { ...v, prix: rame(l) * s.compo(l, 8 * 3600) }, n: [l.name], ...ligne(l) }); }
  }
  // ───── Lignes ─────
  const res = new Map<number, number>(), rev = Math.max(1, L.reduce((a, l) => a + (l.tripsY ? l.revY : l.rev), 0));
  const annul: string[] = []; let annules = 0, pire = 0;
  for (const l of L) {
    if (!l.active) continue; const q = M.get(l.id) ?? zero(), T = TRAIN[l.type], occ = q.ck ? q.pk / q.ck : 0, a = manque(l), R = l.tripsY ? l.revY - l.costY : null, sup = q.sup / Math.max(1, q.sup + q.arr), X = ligne(l);
    if (l.error || !l.dep || !l.fleet) { F.push({ k: 'arret', w: l.error ? 0.95 : 0.6, v: { err: l.error ? 1 : 0, dep: l.dep ? 1 : 0, rames: l.fleet }, n: [l.name], ...X }); continue; } if (l.shut) continue; if (R !== null) res.set(l.id, R);
    if (a > 0) F.push({ k: 'rames', w: lim(0.25 + sup * 0.9 + (a / (a + l.fleet)) * 0.4) * (occ < 0.12 ? 0.4 : 1), v: { a, vide: occ < 0.12 ? 1 : 0, sup: q.sup, fleet: l.fleet, need: a + l.fleet, prix: a * rame(l), place: l.dep && s.depotUse(l.dep).free < a * slotsOf(T) ? 1 : 0 }, n: [l.name], ...X });
    else if (sup > 0.04 && q.sup > 3) { annul.push(l.name); annules += q.sup; pire = Math.max(pire, sup); }
    const p = plein.get(l.id); let deborde = false;
    if (p && !T.fret && p.n > Math.max(40, q.on * 0.02)) { // un même voyageur compte à chaque train manqué : on parle donc de trains pleins, pas de voyageurs
      deborde = true; const st = [...p.st].sort((x, y) => y[1] - x[1])[0][0], U = s.umMax(l), ch = Math.max(0, ...(s.paths.get(l.id)?.[0].legs.map((g) => CH.get(g.e)?.r ?? 0) ?? [])), h = [30, 20, 15, 12, 10, 8, 6, 5, 4, 3].find((x) => x < l.peak * 0.85) ?? 0;
      F.push({ k: 'plein', w: lim(0.15 + (p.n / (q.on + p.n)) * 0.6 + lim(p.f / Math.max(1, q.arr)) * 0.25), v: { n: p.n / p.f, f: p.f, partis: l.eff.reduce((x, i) => x + (partis.get(i) ?? 0), 0), occ, um: canCouple(T) && U > l.um[0] ? l.um[0] + 1 : 0, h: h && ch * (l.peak / h) < 0.95 ? h : 0, peak: l.peak, manque: a > 0 ? 1 : 0, dort: Math.max(0, -a) }, n: [l.name, nom(st)], ...X, ...(N.stations.has(st) ? { x: gare(st).x, y: gare(st).y } : {}) });
    }
    if (R !== null && R < -2e4 && q.arr > 2) F.push({ k: 'perte', w: lim(0.15 + (-R / rev) * 2, 0, 0.9), v: { r: R, occ, fret: T.fret ? 1 : 0, peak: l.peak }, n: [l.name], ...X });
    else if (!T.fret && !T.nuit && q.arr > 5 && occ < 0.12) F.push({ k: 'vide', w: 0.2, v: { occ, peak: l.peak }, n: [l.name], ...X });
    if (!T.nuit && !deborde && -a > Math.max(1, l.fleet * 0.12)) F.push({ k: 'dort', w: 0.12 + lim(-a / l.fleet) * 0.15, v: { a: -a, prix: -a * rame(l) * 0.75, need: l.fleet + a }, n: [l.name], ...X });
    if (!T.fret && !deborde && q.arr > 5 && occ > 0.35) B.push({ k: 'remplie', w: 0.3 + lim(occ) * 0.3, v: { occ, n: l.tripsY ? l.paxY : l.pax }, n: [l.name], ...X });
  }
  if (annules) F.push({ k: 'supprimes', w: lim(0.25 + pire * 0.35), v: { sup: annules, l: annul.length }, n: annul.slice(0, 1) });
  // ───── Gares, voies, matériel, comptes ─────
  for (const [st, n] of partis) { const q = N.stations.get(st); if (!q || n < 60 || F.some((c) => c.k === 'plein' && s.lines.get(c.sel!.id)?.eff.includes(st))) continue; F.push({ k: 'partis', w: lim(0.15 + (n / Math.max(1, tot.on)) * 3, 0, 0.8), v: { n }, n: [q.name], ...gare(st) }); }
  const vus = new Set(F.filter((c) => c.sel?.t === 'edge').map((c) => c.sel!.id)), haut = [...CH].map(([e, c]) => ({ e: section(e), c })).sort((a, b) => b.c.r - a.c.r);
  for (const { e, c } of haut) { if (c.r < 0.9 || vus.size > 12) break; if (vus.has(e)) continue; vus.add(e); const q = voie(e); if (F.filter((x) => x.k === 'sature').length < 2) F.push({ k: 'sature', w: lim(0.1 + (c.r - 0.9) * 0.5, 0, 0.25), v: { n: c.n, cap: c.cap, r: c.r, voies: Math.min(...q.S.map((x) => x.tracks)) }, n: q.bouts, x: q.x, y: q.y, sel: { t: 'edge', id: e } }); }
  const parc = s.trains.filter((t) => s.lines.has(t.line)), use = parc.filter((t) => t.wear > 0.8).length, sans = [...N.stations.values()].filter((q) => q.depot && !q.bays && s.depotUse(q.id).used > 0);
  if (s.opt.usure && parc.length) { if (use > parc.length * 0.1 || sans.length) F.push({ k: 'usure', w: lim(0.15 + (use / parc.length) * 0.8), v: { n: use, sur: parc.length, sans: sans.length }, n: sans.slice(0, 1).map((q) => q.name), ...(sans[0] && gare(sans[0].id)) }); else if (!parc.some((t) => t.wear > 0.6)) B.push({ k: 'parc', w: 0.3, v: { sur: parc.length }, n: [] }); }
  const used = s.used(), mortes = [...N.edges.values()].filter((e) => !e.imported && !e.spur && !e.wip && !used.has(e.id) && ![...s.paths.values()].some((P) => P.some((p) => p?.legs.some((g) => g.e === e.id)))), km = mortes.reduce((a, e) => a + e.len / 1000, 0);
  if (km > 1) { const e = mortes.sort((a, b) => b.len - a.len)[0]; F.push({ k: 'inutile', w: 0.1 + lim(km / Math.max(1, T0.km)) * 0.25, v: { km, prix: mortes.reduce((a, q) => a + ((q.len / 1000) * q.tracks * KINDS[q.kind].maint * 1000 * (q.sig === 2 ? 1.2 : 1)) / 12, 0) }, n: [], ...milieu(e.pts), sel: { t: 'edge', id: e.id } }); }
  const y = s.hist[s.hist.length - 1], E = y && exploitation(y.led), A = s.asg, passe = A && A.total + A.car > 0 ? A.total / (A.total + A.car) : null;
  if (E) { const r = E.r - E.d; if (r < 0) F.push({ k: 'deficit', w: lim(0.3 + -r / Math.max(1, E.r) / 2, 0, 0.95), v: { r, infra: -y.led.infra, trains: -y.led.trains, gares: -y.led.gares, interets: -y.led.interets }, n: [] }); else B.push({ k: 'benefice', w: 0.5 + lim(r / Math.max(1, E.r)) * 0.4, v: { r, part: r / Math.max(1, E.r) }, n: [] }); }

  // ───── Points forts ─────
  const P = (tot.arr - tot.tard) / Math.max(1, tot.arr + tot.sup), laisse = [...plein.values()].reduce((a, q) => a + q.n, 0), parti = [...partis.values()].reduce((a, q) => a + q, 0), rate = laisse / 2 + parti, manqué = rate / Math.max(1, tot.on + rate);
  if (tot.arr > 5 && P >= 0.9) B.push({ k: 'ponctuel', w: 0.5 + (P - 0.9) * 5, v: { p: P, n: tot.arr }, n: [] });
  if (tot.arr > 5 && gene / marche < 0.015) B.push({ k: 'fluide', w: 0.6, v: { s: gene / Math.max(1, tot.arr) }, n: [] });
  const best = [...res].filter(([, r]) => r > 0).sort((a, b) => b[1] - a[1])[0]; if (best) { const l = s.lines.get(best[0])!; B.push({ k: 'vedette', w: 0.55, v: { r: best[1], n: l.paxY }, n: [l.name], ...ligne(l) }); }
  if (passe !== null && passe >= 0.2) B.push({ k: 'part', w: lim(0.4 + passe * 0.6), v: { p: passe }, n: [] });
  if (haut[0] && haut[0].c.r < 0.6 && tot.arr > 5) { const q = voie(haut[0].e); B.push({ k: 'reserve', w: 0.35, v: { r: haut[0].c.r }, n: q.bouts, x: q.x, y: q.y, sel: { t: 'edge', id: haut[0].e } }); }
  const S = [...s.stats].filter(([id]) => N.stations.has(id) && N.stations.get(id)!.site === undefined).map(([id, q]) => ({ id, n: Math.max(q.prev, q.day) })).sort((a, b) => b.n - a.n)[0]; if (S && S.n > 1000 && !F.some((c) => c.sel?.t === 'station' && c.sel.id === S.id)) B.push({ k: 'accueil', w: 0.4, v: { n: S.n }, n: [nom(S.id)], ...gare(S.id) });
  if (tot.on > 500 && manqué < 0.005) B.push({ k: 'confort', w: 0.45, v: { n: tot.on }, n: [] });

  // ───── Notes ─────
  const roule = L.filter((l) => l.active && !l.shut), notes: [Axe, number][] = [['ponctualite', lim((P - 0.4) / 0.58)], ['fluidite', lim(1 - gene / marche / 0.25)]];
  if (tot.on) notes.push(['places', lim(1 - manqué * 1.6)]); if (passe !== null) notes.push(['desserte', lim(passe / 0.35)]); if (E) notes.push(['finances', lim(0.5 + (E.r - E.d) / Math.max(1, E.r))]);
  if (roule.length) notes.push(['materiel', lim(roule.reduce((a, l) => a + (l.error || !l.dep ? 0 : Math.min(1, l.fleet / Math.max(1, s.needed(l)))), 0) / roule.length - (s.opt.usure && parc.length ? (use / parc.length) * 0.5 : 0))]);
  const poids: Record<Axe, number> = { ponctualite: 25, fluidite: 15, places: 20, desserte: 15, finances: 15, materiel: 10 }, som = notes.reduce((a, [k]) => a + poids[k], 0), R = (x: number) => Math.round(x * 100);
  const tri = <K extends string>(a: Constat<K>[], n: number, meme = 3) => { const c = new Map<K, number>(); return a.sort((p, q) => q.w - p.w).filter((q) => { const k = (c.get(q.k) ?? 0) + 1; c.set(q.k, k); return k <= meme; }).slice(0, n); }, gros = voitures(s, 12).filter((q) => q.n > 150).slice(0, 3), sert = (x: number, y: number) => L.some((l) => l.fleet && l.eff.some((i) => { const q = N.stations.get(i); return q && hyp(q.x - x, q.y - y) < (s.region.grand ? 15000 : 1500); }));
  return {
    t: s.time, depuis: Math.max(J[J.length - 1]?.t ?? s.time, 5.5 * 3600), cout: prixDiagnostic(s), ...T0, trains: parc.length, note: R(notes.reduce((a, [k, x]) => a + x * poids[k], 0) / Math.max(1, som)), avant: s.rapport ? { note: s.rapport.note, t: s.rapport.t } : null, notes: notes.map(([k, x]) => [k, R(x)]),
    causes: [...causes].map(([c, x]) => ({ c, s: x })).filter((q) => q.s >= 60).sort((a, b) => b.s - a.s), faibles: tri(F, 10), forts: tri(B, 6, 1),
    pistes: gros.map((q) => ({ k: 'voiture' as const, w: 0.3, v: { n: q.n, a: sert(q.x0, q.y0) ? 1 : 0, b: sert(q.x1, q.y1) ? 1 : 0 }, n: [q.from, q.to], x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 })),
    lignes: L.map((l) => { const q = M.get(l.id) ?? zero(), c = [...(parLigne.get(l.id) ?? [])].sort((a, b) => b[1] - a[1])[0]; return { id: l.id, nom: l.name, color: l.color, ponct: q.arr + q.sup ? (q.arr - q.tard) / (q.arr + q.sup) : null, ret: q.arr ? q.ret / q.arr : 0, occ: q.ck ? q.pk / q.ck : 0, c: c && c[1] > 300 ? c[0] : null }; }),
  };
}
