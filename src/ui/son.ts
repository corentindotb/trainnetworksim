// Moteur audio : musique, boucles d'ambiance, sons ponctuels et annonces. Sans carte son, tout reste muet sans gêner le jeu.
import { onSettings, settings, type Bus } from './settings';

export const MORCEAUX = { 'just-as-soon': 'Just As Soon', 'night-in-venice': 'Night in Venice', 'backbay-lounge': 'Backbay Lounge', 'george-street-shuffle': 'George Street Shuffle', 'long-stroll': 'Long Stroll', 'airport-lounge': 'Airport Lounge', 'sidewalk-shade-slower': 'Sidewalk Shade - slower', 'shades-of-spring': 'Shades of Spring' };
type Morceau = keyof typeof MORCEAUX;
const SOIR: Morceau[] = ['just-as-soon', 'night-in-venice', 'long-stroll'], TOUS = Object.keys(MORCEAUX) as Morceau[];
const BUS: Bus[] = ['musique', 'ambiance', 'trains', 'annonces', 'interface'];

let ctx: AudioContext | null = null, tout: GainNode, bus = {} as Record<Bus, GainNode>, quai: AudioNode, bord: AudioNode, prete = false;
/** Écho d'une halle, fabriqué : un bruit qui s'éteint. */
function echo(c: AudioContext, d: number, k: number) { const n = Math.round(c.sampleRate * d), b = c.createBuffer(2, n, c.sampleRate); for (let q = 0; q < 2; q++) { const x = b.getChannelData(q); let y = 0; for (let i = 0; i < n; i++) { y += (Math.random() * 2 - 1 - y) * 0.45; x[i] = y * Math.exp((-k * i) / n); } } return b; }
function ouvrir() {
  if (prete) return; prete = true;
  try {
    const c = new AudioContext({ latencyHint: 'playback' }), lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.release.value = 0.2; tout = c.createGain(); tout.gain.value = 0; tout.connect(lim).connect(c.destination);
    for (const b of BUS) (bus[b] = c.createGain()).connect(tout);
    // haut-parleur de gare : voix étroite, puis l'écho de la halle ; à bord, presque sèche
    const voix = (lo: number, hi: number, e: number, v: number) => { const i = c.createGain(), h = c.createBiquadFilter(), l = c.createBiquadFilter(); i.gain.value = v; h.type = 'highpass'; h.frequency.value = lo; l.type = 'lowpass'; l.frequency.value = hi; i.connect(h).connect(l).connect(bus.annonces); if (e) { const r = c.createConvolver(), w = c.createGain(); r.buffer = echo(c, 1.9, 6); w.gain.value = e; l.connect(r).connect(w).connect(bus.annonces); } return i; };
    quai = voix(280, 4200, 0.55, 0.9); bord = voix(180, 6500, 0.06, 1); ctx = c; volumes(true);
  } catch { ctx = null; }
}
let devant = true;
function volumes(now = false) {
  if (!ctx) return; const t = ctx.currentTime, k = now ? 0.01 : 0.12, on = !settings.muet && (settings.fond || devant); tout.gain.setTargetAtTime(on ? settings.vol.general ** 1.6 * 1.5 : 0, t, k); for (const b of BUS) bus[b].gain.setTargetAtTime(settings.vol[b] ** 1.6 * 1.6, t, k);
}

const tampons = new Map<string, Promise<AudioBuffer | null>>();
const charger = (n: string) => { let p = tampons.get(n); if (!p) { p = fetch(`./sons/${n}.ogg`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => ctx!.decodeAudioData(b)).catch(() => null); tampons.set(n, p); } return p; };

/** Joue un son une fois. `de` saute le début, `v` règle le volume, `x` le place entre la gauche (-1) et la droite (1). */
export function jouer(n: string, o: { v?: number; x?: number; vite?: number; de?: number; sur?: Bus } = {}) {
  if (!ctx || settings.muet || settings.vol[o.sur ?? 'interface'] === 0) return; const c = ctx;
  void charger(n).then((b) => { if (!b) return; const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = o.vite ?? 1; g.gain.value = o.v ?? 1; p.pan.value = Math.max(-0.8, Math.min(0.8, o.x ?? 0)); s.connect(g).connect(p).connect(bus[o.sur ?? 'interface']); s.start(0, o.de ?? 0); });
}

/** Son continu dont on règle le volume et la hauteur ; il ne consomme rien tant qu'il est à zéro. */
export class Boucle {
  private s: AudioBufferSourceNode | null = null; private g: GainNode | null = null; private p: StereoPannerNode | null = null; private v = 0; private attend = false; private tu = 0;
  constructor(readonly n: string, readonly sur: Bus, readonly lent = 0.5) {}
  regler(v: number, vite = 1, x = 0) {
    if (!ctx) return; v = v < 0.004 ? 0 : Math.min(1.4, v); const t = ctx.currentTime; this.v = v;
    if (!this.s) { if (!v || this.attend) return; this.attend = true; void charger(this.n).then((b) => { this.attend = false; if (!b || !this.v || this.s || !ctx) return; this.s = ctx.createBufferSource(); this.g = ctx.createGain(); this.p = ctx.createStereoPanner(); this.g.gain.value = 0; this.s.buffer = b; this.s.loop = true; this.s.playbackRate.value = vite; this.s.connect(this.g).connect(this.p).connect(bus[this.sur]); this.s.start(0, Math.random() * b.duration); this.g.gain.setTargetAtTime(this.v, ctx.currentTime, this.lent); }); return; }
    this.g!.gain.setTargetAtTime(v, t, this.lent); this.s.playbackRate.setTargetAtTime(vite, t, 0.25); this.p!.pan.setTargetAtTime(Math.max(-0.7, Math.min(0.7, x)), t, 0.3);
    if (v) this.tu = 0; else if (!this.tu) this.tu = t; else if (t - this.tu > this.lent * 6) this.couper();
  }
  couper() { try { this.s?.stop(); } catch { /* déjà arrêté */ } this.s?.disconnect(); this.g?.disconnect(); this.p?.disconnect(); this.s = null; this.g = null; this.p = null; this.v = 0; this.tu = 0; }
}

// ───────── Musique ─────────
let el: HTMLAudioElement | null = null, fond: GainNode, lieu: 'menu' | 'jeu' | null = null, file: Morceau[] = [], joue: Morceau | null = null, pause = 0, minuteur = 0, rate = 0; const avis = new Set<() => void>();
export const morceau = () => (joue ? MORCEAUX[joue] : null);
export const onMorceau = (f: () => void) => { avis.add(f); return () => { avis.delete(f); }; };
const melange = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function suite() {
  clearTimeout(minuteur); if (!ctx || !lieu) return; if (!el) { el = new Audio(); el.preload = 'auto'; fond = ctx.createGain(); ctx.createMediaElementSource(el).connect(fond).connect(bus.musique); el.onended = () => { joue = null; avis.forEach((f) => f()); pause = lieu === 'menu' ? 2500 : 25000 + Math.random() * 45000; minuteur = window.setTimeout(suite, pause); }; el.onerror = () => { joue = null; if (rate++ < 8) minuteur = window.setTimeout(suite, 4000); }; }
  if (!file.length) { file = lieu === 'menu' ? [SOIR[0], ...melange(SOIR.slice(1))] : melange(TOUS); if (file[0] === joue) file.push(file.shift()!); }
  joue = file.shift()!; el.src = `./sons/musique/${joue}.ogg`; const t = ctx.currentTime; fond.gain.cancelScheduledValues(t); fond.gain.setValueAtTime(0.0001, t); fond.gain.exponentialRampToValueAtTime(1, t + 2.2); void el.play().then(() => { rate = 0; }).catch(() => 0); avis.forEach((f) => f());
}
/** Musique du menu ou de la partie : l'ancienne s'éteint avant que la suivante commence. */
export function musique(l: 'menu' | 'jeu' | null) {
  if (l === lieu) return; lieu = l; file = []; clearTimeout(minuteur); if (!ctx) return; if (!el || !joue) { minuteur = window.setTimeout(suite, l === 'jeu' ? 3000 : 300); return; }
  const t = ctx.currentTime; fond.gain.cancelScheduledValues(t); fond.gain.setTargetAtTime(0, t, 0.5); minuteur = window.setTimeout(() => { el?.pause(); joue = null; avis.forEach((f) => f()); if (l) suite(); }, 2200);
}
export const suivante = () => { joue = null; suite(); };

// ───────── Annonces ─────────
interface Paquet { h: Record<string, [number, number]>; b: ArrayBuffer; o: number }
const paquets = new Map<string, Promise<Paquet | null>>(), mots = new Map<string, Promise<AudioBuffer | null>>(); let occupe = 0;
const paquet = (n: string) => { let p = paquets.get(n); if (!p) { p = fetch(`./sons/voix/${n}.bin`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => { const l = new DataView(b).getUint32(0, true); return { h: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))), b, o: 4 + l }; }).catch(() => null); paquets.set(n, p); } return p; };
async function mot(pq: string, k: string): Promise<AudioBuffer | null> {
  const c = `${pq}/${k}`; let p = mots.get(c); if (!p) { p = paquet(pq).then((q) => { const e = q?.h[k]; return e && ctx ? ctx.decodeAudioData(q!.b.slice(q!.o + e[0], q!.o + e[0] + e[1])) : null; }).catch(() => null); mots.set(c, p); if (mots.size > 80) mots.delete(mots.keys().next().value!); } return p;
}
/** Vrai si aucune annonce n'est en cours. */
export const libre = () => !!ctx && ctx.currentTime > occupe;
/** Enchaîne des phrases connues et des noms de gare (`{ gare }`). Un nom absent de la voix fait taire l'annonce entière. */
export async function annoncer(region: string, L: (string | { gare: string })[], ou: 'quai' | 'bord', v = 1) {
  if (!ctx || !libre() || settings.muet || !settings.vol.annonces) return false; const c = ctx; occupe = c.currentTime + 3;
  const B = await Promise.all(L.map((q) => (typeof q === 'string' ? mot('phrases', q) : mot(region, q.gare)))), car = ou === 'quai' ? await charger('carillon') : null; if (B.some((b) => !b)) { occupe = c.currentTime; return false; }
  let t = c.currentTime + 0.06; const met = (b: AudioBuffer, g: number, pas: number) => { const s = c.createBufferSource(), w = c.createGain(); s.buffer = b; w.gain.value = g * v; s.connect(w).connect(ou === 'quai' ? quai : bord); s.start(t); t += pas; };
  if (car) met(car, 0.8, 2.1); for (const b of B) met(b!, 1, b!.duration + 0.07); occupe = t + 0.6;
  if (el && joue) { const n = c.currentTime; fond.gain.setTargetAtTime(0.4, n, 0.3); fond.gain.setTargetAtTime(1, t, 0.9); } return true;
}

/** Moteur entendu dans la cabine : deux notes qui montent avec la vitesse. */
export class Traction {
  private o: OscillatorNode[] = []; private g: GainNode | null = null;
  regler(v: number, effort: number) { if (!ctx) return; const t = ctx.currentTime; if (!this.g) { if (effort < 0.01) return; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; this.g = ctx.createGain(); this.g.gain.value = 0; f.connect(this.g).connect(bus.trains); this.o = [0, 1].map((i) => { const o = ctx!.createOscillator(); o.type = i ? 'triangle' : 'sawtooth'; o.connect(f); o.start(); return o; }); } this.o.forEach((o, i) => o.frequency.setTargetAtTime((58 + v * 7.5) * (i ? 2.01 : 1), t, 0.15)); this.g.gain.setTargetAtTime(Math.min(1, effort) * 0.055, t, 0.2); }
  couper() { this.o.forEach((o) => { try { o.stop(); } catch { /* déjà arrêté */ } }); this.g?.disconnect(); this.o = []; this.g = null; }
}

/** À appeler une fois : le son démarre tout de suite dans l'application, au premier geste dans un navigateur. */
export function startSon() {
  const eveil = () => { ouvrir(); if (!ctx) return; const go = () => { if (lieu && !joue) suite(); }; if (ctx.state === 'suspended') void ctx.resume().then(go); else go(); };
  if (window.bureau) eveil(); const un = () => { eveil(); if (ctx?.state === 'running') for (const k of ['pointerdown', 'keydown']) removeEventListener(k, un, true); }; for (const k of ['pointerdown', 'keydown']) addEventListener(k, un, true);
  const vue = () => { devant = !document.hidden && document.hasFocus(); volumes(); }; addEventListener('focus', vue); addEventListener('blur', vue); document.addEventListener('visibilitychange', vue); onSettings(() => volumes());
  // un petit choc sur tout ce qui se clique
  document.addEventListener('click', (e) => { const q = (e.target as HTMLElement).closest?.('button,[role=tab],label.bascule,label input[type=radio],select') as HTMLButtonElement | null; if (q && !q.disabled && !q.closest('[data-muet]') && e.detail !== 0) jouer('clic', { v: 0.8 }); }, true);
  (window as any).__son = { get ctx() { return ctx; }, get tout() { return tout; }, bus, get occupe() { return occupe; } };
}
