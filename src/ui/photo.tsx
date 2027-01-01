// Mode photo : l'interface s'efface, on choisit l'heure et le temps qu'il fait, et la vue s'enregistre en grand.
import { useState } from 'preact/hooks';
import type { Temps } from './draw';
import type { Game } from './game';
import { telecharger } from './parties';
import { hm, Seg } from './parts';
import { jouer } from './son';
import { K } from './touches';

const TEMPS: [Temps, string][] = [['clair', 'Clair'], ['pluie', 'Pluie'], ['neige', 'Neige'], ['tempete', 'Tempête']];
export function Photo({ g }: { g: Game }) {
  const F = g.photo!, [n, setN] = useState(0), [mot, setMot] = useState(''), up = (o: Partial<NonNullable<Game['photo']>>) => { Object.assign(F, o); g.emit(); };
  const prendre = async () => { setMot('Développement'); jouer('photo', { v: 0.9 }); setN((x) => x + 1); try { const b = await g.cliche(); if (!b) throw new Error('image vide'); telecharger(b, `Grand Réseau, ${g.saveName}, ${new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' }).replace(/[/:]/g, '-')}.png`); setMot(''); } catch (e) { setMot(`Photo impossible : ${(e as Error).message}`); } };
  return <>{n > 0 && <i class="eclair" key={n} />}<section class="photo nocturne" aria-label="Mode photo">
    <label class="heure-photo"><span>Heure<b>{hm(F.heure * 3600)}</b></span><input type="range" min={0} max={23.75} step={0.25} value={String(F.heure)} aria-valuetext={hm(F.heure * 3600)} style={{ '--p': `${(F.heure / 23.75) * 100}%` }} onInput={(e) => up({ heure: +e.currentTarget.value })} /></label>
    <fieldset><legend>Temps qu’il fait</legend><Seg label="Temps qu’il fait" v={F.temps} o={TEMPS} set={(temps) => up({ temps })} /></fieldset><fieldset><legend>Noms</legend><Seg label="Noms des lieux" v={F.noms} o={[[false, 'Cachés'], [true, 'Visibles']]} set={(noms) => up({ noms })} /></fieldset>
    <div class="bouton"><button class="ok" data-muet disabled={mot === 'Développement'} onClick={prendre}>Prendre la photo</button><button onClick={() => g.finPhoto()}>Terminer<K a="photo" /></button></div>{mot && <small role="status">{mot}</small>}</section></>;
}
