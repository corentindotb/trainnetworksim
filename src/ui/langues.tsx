// Choix de la langue, au menu principal et dans les réglages.
import { choisir, LANGUES, tr, type Code } from '../core/langue';
import { useState } from 'preact/hooks';
import { changerLangue, settings } from './settings';

const ordi = choisir(window.bureau?.langues ?? navigator.languages);
/** Liste des langues, chacune écrite dans sa langue. `page` : où revenir dans le menu une fois le jeu relancé. */
export function Langues({ page }: { page?: string }) {
  const [rate, setRate] = useState(false), change = async (v: 'auto' | Code) => setRate(!(await changerLangue(v, page)));
  return <><select aria-label={tr`Langue du jeu`} value={settings.langue} onChange={(e) => void change(e.currentTarget.value as 'auto' | Code)}><option value="auto">{tr`Comme l’ordinateur (${LANGUES.find(([k]) => k === ordi)![1]})`}</option>{LANGUES.map(([k, t]) => <option key={k} value={k} lang={k}>{t}</option>)}</select>{rate && <small role="alert">{tr`La partie n’a pas pu être enregistrée, la langue n’a donc pas changé.`}</small>}</>;
}
