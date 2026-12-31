// Mise à jour depuis le jeu (application de bureau uniquement).
import { useEffect, useState } from 'preact/hooks';
import type { Update } from './io';
import { nf } from './parts';
import { settings } from './settings';

/** Une seule recherche par ouverture du jeu, partagée entre l'accueil et les réglages. */
let asked: Promise<{ update: Update | null; error?: string }> | null = null;
const ask = (again = false) => (asked && !again ? asked : (asked = window.bureau!.checkUpdate().catch((e) => ({ update: null, error: (e as Error).message }))));

function Install({ u }: { u: Update }) {
  const [p, setP] = useState(-1), [err, setErr] = useState('');
  useEffect(() => window.bureau!.onProgress(setP), []);
  const go = async () => { setErr(''); setP(0); const e = await window.bureau!.installUpdate(); setP(-1); if (e) setErr(e); };
  return <div class="maj"><b>Version {u.version} disponible</b><span>{u.portable ? 'La version portable se remplace à la main : télécharge le nouveau fichier.' : `${nf(u.size / 1e6)} Mo à télécharger. Le jeu se ferme, se met à jour et se rouvre ; tes parties sont conservées.`}</span>
    {p >= 0 ? <><div class="jauge"><i style={{ width: `${p * 100}%` }} /></div><small>{p < 1 ? `Téléchargement, ${nf(p * 100)} %` : 'Installation'}</small></> : <button class="ok" onClick={go}>{u.portable ? 'Ouvrir la page de téléchargement' : 'Mettre à jour'}</button>}{err && <em role="alert">{err}</em>}</div>;
}
/** Encart de l'accueil : rien du tout s'il n'y a pas de nouvelle version. */
export function UpdateBox() {
  const [u, setU] = useState<Update | null>(null); useEffect(() => { if (window.bureau && settings.update) void ask().then((r) => setU(r.update)); }, []);
  return u && <Install u={u} />;
}
/** Ligne des réglages : recherche à la demande, avec son résultat. */
export function UpdateLine() {
  const [t, setT] = useState(''), [u, setU] = useState<Update | null>(null);
  return <div class="ligne"><button disabled={t === 'Recherche'} onClick={async () => { setT('Recherche'); setU(null); const r = await ask(true); setU(r.update); setT(r.error ?? (r.update ? '' : 'Tu as la dernière version.')); }}>Chercher une mise à jour</button>{t && <small role="status">{t}</small>}{u && <Install u={u} />}</div>;
}
