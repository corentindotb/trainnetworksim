// Mise à jour du jeu : dernière version publiée, téléchargement vérifié, lancement de l'installateur.
// Sans dépendance à Electron, pour pouvoir être testé seul.
const { createHash } = require('node:crypto'), { createWriteStream } = require('node:fs'), fs = require('node:fs/promises'), path = require('node:path'), { spawn } = require('node:child_process');

const DEPOT = 'corentindotb/trainnetworksim', LATEST = `https://api.github.com/repos/${DEPOT}/releases/latest`, FILES = `https://github.com/${DEPOT}/releases/download/`, PAGE = `https://github.com/${DEPOT}/releases/latest`;
const nums = (v) => { const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v ?? ''); return m && m.slice(1).map(Number); };
/** Vrai si la version a est plus récente que b. Un numéro illisible n'est jamais plus récent. */
const newer = (a, b) => { const x = nums(a), y = nums(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

/** Cherche une version plus récente que `current`. Renvoie { update, file } ou { update: null, error }. */
async function check(fetch, current, portable) {
  let r; try { r = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(12000) }); } catch { return { update: null, error: 'Pas de connexion à GitHub.' }; }
  if (r.status === 404) return { update: null, error: 'La page des versions n’est pas accessible au public.' };
  if (!r.ok) return { update: null, error: `GitHub ne répond pas (${r.status}). Réessaie plus tard.` };
  const j = await r.json(), version = String(j.tag_name ?? '').replace(/^v/, ''); if (!newer(version, current)) return { update: null };
  const a = (j.assets ?? []).find((q) => q.name === `GrandReseau-Installation-${version}.exe` && String(q.browser_download_url).startsWith(FILES) && /^sha256:[0-9a-f]{64}$/.test(q.digest ?? ''));
  if (!a) return portable ? { update: { version, size: 0, portable, page: PAGE } } : { update: null, error: `La version ${version} est annoncée, ses fichiers arrivent bientôt.` };
  return { update: { version, size: a.size, portable, page: PAGE }, file: { url: a.browser_download_url, name: a.name, size: a.size, sha: a.digest.slice(7) } };
}

/** Télécharge l'installateur dans `dir` et contrôle sa taille et son empreinte. Un fichier douteux est effacé. */
async function download(fetch, file, dir, progress = () => {}) {
  await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir, { recursive: true }); const to = path.join(dir, path.basename(file.name)), r = await fetch(file.url); if (!r.ok || !r.body) throw new Error(`téléchargement refusé (${r.status})`);
  const h = createHash('sha256'), out = createWriteStream(to); let got = 0, shown = 0; const failed = new Promise((_, ko) => out.once('error', ko)); failed.catch(() => {});
  try {
    for await (const c of r.body) { const b = Buffer.from(c); h.update(b); got += b.length; if (got > file.size) throw new Error('fichier inattendu'); if (!out.write(b)) await Promise.race([new Promise((ok) => out.once('drain', ok)), failed]); if (got / file.size - shown > 0.01) { shown = got / file.size; progress(Math.min(0.99, shown)); } }
    await Promise.race([new Promise((ok) => out.end(ok)), failed]);
    if (got !== file.size) throw new Error('téléchargement interrompu'); if (h.digest('hex') !== file.sha) throw new Error('le fichier reçu est abîmé'); progress(1); return to;
  } catch (e) { out.destroy(); await fs.rm(to, { force: true }).catch(() => {}); throw e; }
}

/** Remplace le jeu sans rien demander, puis le rouvre. À appeler quand le jeu a fini de se fermer. */
const install = (exe) => { const p = spawn(exe, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }); p.unref(); return p; };
module.exports = { newer, check, download, install, PAGE };
