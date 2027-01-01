// Mode photo : l'interface s'efface, on choisit l'heure et le temps qu'il fait, et la vue s'enregistre en grand.
import { region, tr, trx } from '../core/langue';
import { useState } from 'preact/hooks';
import type { Temps } from './draw';
import type { Game } from './game';
import { telecharger } from './parties';
import { hm, Seg } from './parts';
import { mentions } from '../core/photos';
import { settings } from './settings';
import { jouer } from './son';
import { K } from './touches';

const TEMPS: [Temps, string][] = [['clair', tr`Clair`], ['pluie', tr`Pluie`], ['neige', tr`Neige`], ['tempete', tr`Tempête`]];
export function Photo({ g }: { g: Game }) {
  const F = g.photo!, [n, setN] = useState(0), [mot, setMot] = useState(''), up = (o: Partial<NonNullable<Game['photo']>>) => { Object.assign(F, o); g.emit(); };
  const prendre = async () => { setMot(tr`Développement`); jouer('photo', { v: 0.9 }); setN((x) => x + 1); try { const b = await g.cliche(); if (!b) throw new Error(tr`image vide`); telecharger(b, `Grand Réseau, ${g.saveName}, ${new Date().toLocaleString(region, { dateStyle: 'short', timeStyle: 'medium' }).replace(/[/:]/g, '-')}.png`); setMot(''); } catch (e) { setMot(tr`Photo impossible : ${(e as Error).message}`); } };
  return <>{n > 0 && <i class="eclair" key={n} />}<section class="photo nocturne" aria-label={tr`Mode photo`}>
    <label class="heure-photo"><span>{trx`Heure${<b>{hm(F.heure * 3600)}</b>}`}</span><input type="range" min={0} max={23.75} step={0.25} value={String(F.heure)} aria-valuetext={hm(F.heure * 3600)} style={{ '--p': `${(F.heure / 23.75) * 100}%` }} onInput={(e) => up({ heure: +e.currentTarget.value })} /></label>
    <fieldset><legend>{tr`Temps qu’il fait`}</legend><Seg label={tr`Temps qu’il fait`} v={F.temps} o={TEMPS} set={(temps) => up({ temps })} /></fieldset><fieldset><legend>{tr`Noms`}</legend><Seg label={tr`Noms des lieux`} v={F.noms} o={[[false, tr`Cachés`], [true, tr`Visibles`]]} set={(noms) => up({ noms })} /></fieldset>
    <fieldset><legend>{tr`Fond de carte`}</legend><Seg label={tr`Fond de carte`} v={settings.satellite} o={[[false, tr`Dessiné`], [true, tr`Satellite`]]} set={(v) => g.satellite(v)} /></fieldset>
    <div class="bouton"><button class="ok" data-muet disabled={mot === tr`Développement`} onClick={prendre}>{tr`Prendre la photo`}</button><button onClick={() => g.finPhoto()}>{tr`Terminer`}<K a="photo" /></button></div>{mot ? <small role="status">{mot}</small> : settings.satellite && <small>{tr`Photos : ${mentions(g.region)}`}</small>}</section></>;
}
