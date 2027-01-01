// Demande : modèle gravitaire entre zones, choix entre train et voiture, itinéraires avec correspondances.
import { hyp } from './geo';
import type { Region, Zone } from './region';
import { price, type Tarif } from './tarif';

export interface Service { line: number; dir: 0 | 1; stops: number[]; arr: number[]; dep: number[]; wait: number; extra: number; min?: number; every: number } // stops : indices de gares ; min ; min et every : départs cadencés connus
export interface StationInfo { id: number; x: number; y: number; mode: 'rail' | 'metro' | 'tram'; plus?: number; loin?: number; parc?: number; corr?: number } // plus : minutes gagnées grâce à la gare ; loin, parc : portée et confort du parc relais ; corr : correspondances facilitées
export interface Assignment {
  n: number; ids: number[]; idx: Map<number, number>; cost: Float32Array; hop: Int32Array; // hop : gare suivante (≥0), marche (-2-i)
  pairs: { a: number; b: number; am: number; pm: number; day: number }[];
  total: number; car: number; rev: number; fare: Float32Array; zoneShare: Float32Array; // rev : recettes attendues par jour ; fare : prix du billet de gare à gare
}
const gauss = (h: number, m: number, s: number) => Math.exp(-((h - m) ** 2) / (2 * s * s)) / (s * 2.5066);
export const profile = (h: number) => ({
  am: gauss(h, 7.8, 0.85), pm: gauss(h, 17.6, 1.25),
  day: 0.55 * gauss(h, 11.5, 2.6) + 0.45 * gauss(h, 17, 2.4),
});

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export class Demand {
  readonly z: Zone[]; private readonly base: Zone[]; private carBase: Float32Array; private f: Float32Array; private sumJ: Float64Array; private sumO: Float64Array; private cong: Float32Array; private park: Float32Array; private att: Float32Array; private readonly B: number; private readonly co: [number, number]; private readonly grand: boolean; private air: Float32Array; // B : pas des tables de distance ; co : trajets par habitant et par jour, domicile-travail puis autres ; air : minutes jusqu'à l'aéroport
  trips = 0;
  constructor(r: Region) {
    this.base = r.zones; this.z = r.zones.map((z) => ({ ...z })); const n = this.z.length, BIN = (this.B = r.grand ? 1000 : 100), B = Math.ceil((2.9 * r.half) / BIN) + 1; this.grand = !!r.grand; this.co = r.grand ? [0.006, 0.02] : [0.22, 0.32];
    this.air = Float32Array.from(this.z, (z) => (r.grand ? 12 + Math.min(...r.airports.map((a) => hyp(a[1] - z.x, a[2] - z.y))) / 1000 : 0));
    this.carBase = new Float32Array(B); this.f = new Float32Array(B);
    for (let i = 0; i < B; i++) {
      const km = ((i + 0.5) * BIN) / 1000; if (r.grand) { this.carBase[i] = 10 + (km * 1.2 * 60) / (55 + 47 * (1 - Math.exp(-km / 80))); this.f[i] = (1 - Math.exp(-((km / 40) ** 3))) * (km / 100) ** -1.7; continue; } // voyages entre régions : on ne compte pas les trajets du quotidien
      const v = 24 + 62 * (1 - Math.exp(-km / 22)); // vitesse moyenne porte à porte
      const t = 4 + (km * 1.28 * 60) / v; this.carBase[i] = t; this.f[i] = Math.exp(-t / 13) + 0.05 * Math.exp(-t / 40);
    }
    this.cong = new Float32Array(n); this.park = new Float32Array(n); this.att = new Float32Array(n); this.sumJ = new Float64Array(n); this.sumO = new Float64Array(n); this.grow();
  }
  /** Population et emplois de chaque zone, en proportion de leur valeur de départ. */
  grow(f?: ArrayLike<number>) {
    const n = this.z.length; if (f) this.z.forEach((z, i) => { z.pop = this.base[i].pop * f[i]; z.jobs = this.base[i].jobs * (1 + (f[i] - 1) * 0.9); }); this.sumJ.fill(0); this.sumO.fill(0); let tot = 0;
    this.z.forEach((z, i) => { const d = ((z.pop + 1.5 * z.jobs) / (z.size * z.size)) * 1e6; this.cong[i] = Math.min(9, d / 1500); this.park[i] = Math.min(8, d / 2200); this.att[i] = 0.6 * z.jobs + 0.4 * z.pop; });
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const f = this.f[this.bin(i, j)]; this.sumJ[i] += this.z[j].jobs * f; this.sumO[i] += this.att[j] * f; }
    for (const z of this.z) tot += z.pop * 2 * (this.co[0] + this.co[1]); this.trips = tot;
  }
  private bin(i: number, j: number) { return Math.floor((i === j ? this.z[i].size * 0.4 : hyp(this.z[i].x - this.z[j].x, this.z[i].y - this.z[j].y)) / this.B); }
  /** Coût de la voiture ou, pour aller loin, de l'avion, en minutes : durée, puis argent converti. */
  private other(i: number, j: number, k: number) { const km = (k * this.B) / 1000, tc = this.carBase[k] + this.cong[i] + this.cong[j], c = tc + (this.park[i] + this.park[j]) / 2 + km * (this.grand ? 0.58 : 0.65); return this.grand && km > 250 ? Math.min(c, 430 + this.air[i] + this.air[j] + km / 11) : c; }

  /** Trajets quotidiens entre deux zones, dans les deux sens et tous modes confondus. */
  pairs(f: (i: number, j: number, n: number) => void) {
    const Z = this.z; for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) { const g = this.f[this.bin(i, j)], n = 2 * this.co[0] * g * ((Z[i].pop * Z[j].jobs) / this.sumJ[i] + (Z[j].pop * Z[i].jobs) / this.sumJ[j]) + 2 * this.co[1] * g * ((Z[i].pop * this.att[j]) / this.sumO[i] + (Z[j].pop * this.att[i]) / this.sumO[j]); if (n > 0.02) f(i, j, n); }
  }
  /** Temps d'accès (min) d'une zone à une gare, ou -1 hors de portée. */
  access(z: Zone, s: StationInfo) {
    // une grande zone n'a pas tous ses habitants en son centre
    const d = Math.max(hyp(z.x - s.x, z.y - s.y), z.size * 0.3), walk = d / 78;
    if (this.grand) { const k = 1 + (s.loin ?? 0) * 0.5; return d > 55000 * k ? -1 : Math.max(1, Math.min(walk, 8 - (s.parc ?? 0) + Math.min(d, 12000) / 430 + Math.max(0, d - 12000) / 850) - (s.plus ?? 0)); } // on vient de loin prendre un train de grande ligne
    const t = Demand.reach(d, walk, s); return t < 0 ? t : Math.max(1, t - (s.plus ?? 0));
  }
  private static reach(d: number, walk: number, s: StationInfo) {
    const k = 1 + (s.loin ?? 0), p = s.parc ?? 0; // le parc relais attire les voitures de plus loin
    if (s.mode !== 'rail') return d < 1000 ? walk : d < 2600 * (p ? k * 1.6 : 1) ? Math.min(walk, (p ? 8 - p : 9) + d / (d > 2600 ? 400 : 260)) : -1;
    return d < 900 ? walk : d < 9000 * k ? Math.min(walk, 7 - p + d / (380 + 60 * p)) : -1;
  }

  /** links : passages aménagés, en indices de gares. Sans passage, on marche plus lentement et moins loin. won : reçoit les trajets pris à la voiture, zone à zone. */
  assign(st: StationInfo[], sv: Service[], tar: Tarif, links: [number, number][] = [], won?: (i: number, j: number, n: number) => void): Assignment {
    const n = st.length, cost = new Float32Array(n * n).fill(Infinity), hop = new Int32Array(n * n).fill(-1);
    const at: [Service, number][][] = st.map(() => []); for (const s of sv) s.stops.forEach((q, i) => at[q].push([s, i]));
    const eased = new Set(links.flatMap(([a, b]) => [a * n + b, b * n + a])), walk: [number, number][][] = st.map((a, i) => st.flatMap((b, j) => { const d = hyp(a.x - b.x, a.y - b.y), k = eased.has(i * n + j); return i !== j && this.grand && d < 14000 ? [[j, (k ? 12 : 22) + d / 300] as [number, number]] : i !== j && (k || d < 480) ? [[j, k ? Math.max(0.5, d / 80 - 2) : d / 65 + 3] as [number, number]] : []; })); // le passage efface aussi une partie de la gêne d'une correspondance
    const pred = new Int32Array(n), via = new Int8Array(n), by: (Service | null)[] = new Array(n), on = new Float32Array(n); // service d'arrivée et minute d'arrivée
    const wait = (u: number, s: Service, i: number) => { // correspondance : attente réelle si les deux lignes sont cadencées
      const a = by[u], e = (this.grand ? 15 : 5) - (st[u].corr ?? 0); if (!a || a.min === undefined || s.min === undefined) return s.wait + e; const g = gcd(a.every, s.every), r = ((((s.min + s.dep[i] - on[u] - 2) % g) + g) % g) + 2; return Math.min(s.wait + e, (a.every % s.every === 0 || s.every % a.every === 0 ? r : r + (s.every - g) / 2) + 2);
    };
    for (let o = 0; o < n; o++) {
      const c = cost.subarray(o * n, o * n + n), done = new Uint8Array(n); c[o] = 0; pred[o] = -1; by.fill(null);
      for (;;) {
        let u = -1; for (let i = 0; i < n; i++) if (!done[i] && c[i] < Infinity && (u < 0 || c[i] < c[u])) u = i;
        if (u < 0) break; done[u] = 1;
        for (const [s, i] of at[u]) { const b = c[u] + (u === o ? s.wait : wait(u, s, i)) + s.extra - s.dep[i]; for (let j = i + 1; j < s.stops.length; j++) { const w = s.stops[j], k = b + s.arr[j]; if (k < c[w]) { c[w] = k; pred[w] = u; via[w] = 0; by[w] = s; on[w] = (s.min ?? 0) + s.arr[j]; } } }
        for (const [w, m] of walk[u]) if (c[u] + m < c[w]) { c[w] = c[u] + m; pred[w] = u; via[w] = 1; by[w] = null; }
      }
      for (let d = 0; d < n; d++) { if (d === o || c[d] === Infinity) continue; let q = d; while (pred[q] !== o) q = pred[q]; hop[o * n + d] = via[q] ? -2 - q : q; }
    }
    // Répartition modale zone à zone
    const acc: { s: number[]; t: number[] }[] = this.z.map((z) => {
      const a: [number, number][] = []; st.forEach((s, i) => { const t = this.access(z, s); if (t >= 0) a.push([i, t]); });
      a.sort((x, y) => x[1] - y[1]); const k = a.slice(0, this.grand ? 8 : 3); for (const m of ['rail', 'metro', 'tram']) { const q = a.find((x) => st[x[0]].mode === m); if (q && !k.includes(q)) k.push(q); }
      return { s: k.map((x) => x[0]), t: k.map((x) => x[1]) };
    });
    const act = this.z.map((_, i) => i).filter((i) => acc[i].s.length), C = new Float32Array(n * n), O = new Float32Array(n * n), share = new Float32Array(this.z.length), gen = new Float32Array(this.z.length);
    let total = 0, car = 0, rev = 0; const fare = new Float32Array(n * n); st.forEach((a, i) => st.forEach((b, j) => { fare[i * n + j] = price(tar, a, b); }));
    for (let ii = 0; ii < act.length; ii++) for (let jj = ii + 1; jj < act.length; jj++) {
      const i = act[ii], j = act[jj], A = acc[i], B = acc[j]; let best = Infinity, ba = -1, bb = -1;
      for (let a = 0; a < A.s.length; a++) { const row = A.s[a] * n; for (let b = 0; b < B.s.length; b++) { const c = A.t[a] + B.t[b] + cost[row + B.s[b]]; if (c < best) { best = c; ba = A.s[a]; bb = B.s[b]; } } }
      const k = this.bin(i, j), f = this.f[k], zi = this.z[i], zj = this.z[j];
      const [qt, qo] = this.co, ci = (zi.pop * qt * zj.jobs * f) / this.sumJ[i], cj = (zj.pop * qt * zi.jobs * f) / this.sumJ[j], o = (zi.pop * qo * this.att[j] * f) / this.sumO[i] + (zj.pop * qo * this.att[i] * f) / this.sumO[j];
      const all = 2 * (ci + cj) + 2 * o; if (all < 0.02) continue; gen[i] += all; gen[j] += all;
      if (best === Infinity || ba === bb) { car += all; continue; }
      const gc = this.other(i, j, k);
      const gt = best * 1.05 + (st[ba].mode === 'rail' ? 13 : 6), cp = fare[ba * n + bb] * (this.grand ? 3.2 : 4.2), sc = 6 + 0.13 * gc; // 1 € compte comme 4,2 min, moins pour un long voyage
      const part = (g: number) => 0.82 / (1 + Math.exp((g - gc) / sc)) + 0.18 / (1 + Math.exp((g - 2 * gc - 12) / sc)), pc = part(gt + cp * tar.abo), po = part(gt + cp);
      C[ba * n + bb] += ci * pc; C[bb * n + ba] += cj * pc; O[ba * n + bb] += o * po; O[bb * n + ba] += o * po;
      const t = 2 * (ci + cj) * pc + 2 * o * po; won?.(i, j, t); rev += 2 * ((ci + cj) * pc * tar.abo + o * po) * fare[ba * n + bb]; total += t; car += all - t; share[i] += t; share[j] += t;
    }
    const pairs: Assignment['pairs'] = [];
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const am = C[a * n + b], pm = C[b * n + a], day = O[a * n + b]; if (am + pm + day > 0.05) pairs.push({ a, b, am, pm, day }); }
    for (let i = 0; i < share.length; i++) if (gen[i]) share[i] /= gen[i];
    return { n, ids: st.map((s) => s.id), idx: new Map(st.map((s, i) => [s.id, i])), cost, hop, pairs, total, car, rev, fare, zoneShare: share };
  }
  /** Voyageurs tentés chaque soir par un train de nuit direct, des gares A aux gares B : on dort au lieu de perdre une journée. */
  night(A: StationInfo[], B: StationInfo[], fare: (a: number, b: number) => number): { a: number; b: number; n: number }[] {
    const near = (S: StationInfo[]) => this.z.flatMap((z, i) => { let b = -1, bt = Infinity; S.forEach((s, k) => { const t = this.access(z, s); if (t >= 0 && t < bt) { bt = t; b = k; } }); return b < 0 ? [] : [[i, b, bt] as [number, number, number]]; }), X = near(A), Y = near(B), m = new Float64Array(A.length * B.length);
    for (const [i, a, ta] of X) for (const [j, b, tb] of Y) { if (i === j) continue; const k = this.bin(i, j); if (k < 200) continue; const f = this.f[k], zi = this.z[i], zj = this.z[j], gc = this.other(i, j, k), n = f * (this.co[0] * ((zi.pop * zj.jobs) / this.sumJ[i] + (zj.pop * zi.jobs) / this.sumJ[j]) + this.co[1] * ((zi.pop * this.att[j]) / this.sumO[i] + (zj.pop * this.att[i]) / this.sumO[j])); m[a * B.length + b] += (0.16 * n) / (1 + Math.exp((ta + tb + 75 + fare(a, b) * 3.2 - gc) / (6 + 0.13 * gc))); }
    const o: { a: number; b: number; n: number }[] = []; m.forEach((n, q) => { if (n > 0.5) o.push({ a: Math.floor(q / B.length), b: q % B.length, n }); }); return o;
  }
}
