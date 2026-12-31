const { app, BrowserWindow, ipcMain, protocol, net, session, Menu, shell } = require('electron');
const path = require('node:path'), fs = require('node:fs/promises'), { pathToFileURL } = require('node:url'), maj = require('./maj.cjs');

const DIST = path.join(__dirname, '..', 'dist');
const HOSTS = ['nominatim.openstreetmap.org', 'overpass-api.de', 'overpass.kumi.systems', 'dataforgood-fb-data.s3.amazonaws.com'];
protocol.registerSchemesAsPrivileged([{ scheme: 'jeu', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

const dir = () => path.join(app.getPath('userData'), 'parties');
const safe = (n) => { if (typeof n !== 'string' || !/^[\w-]{1,80}$/.test(n)) throw new Error('nom invalide'); return path.join(dir(), n + '.json'); };
let win;

function create() {
  win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 1050, minHeight: 680, backgroundColor: '#17233b', show: false, title: 'Grand Réseau',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/(www\.)?(openstreetmap\.org|overturemaps\.org|dataforgood\.facebook\.com)\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (_, i) => { if (i.type === 'keyDown' && i.key === 'F11') win.setFullScreen(!win.isFullScreen()); });
  for (const [e, v] of [['enter-full-screen', true], ['leave-full-screen', false]]) win.on(e, () => win.webContents.send('fullscreen', v));
  win.loadURL('jeu://app/index.html');
}

app.whenReady().then(async () => {
  await fs.mkdir(dir(), { recursive: true });
  protocol.handle('jeu', (req) => {
    const p = path.normalize(path.join(DIST, decodeURIComponent(new URL(req.url).pathname)));
    if (p !== DIST && !p.startsWith(DIST + path.sep)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(p).toString());
  });
  // Les services cartographiques demandent un agent identifiable et n'autorisent pas tous le multi-origine.
  const f = { urls: HOSTS.map((h) => `https://${h}/*`) }, ua = `GrandReseau/${app.getVersion()} (jeu de bureau)`;
  session.defaultSession.webRequest.onBeforeSendHeaders(f, (d, cb) => cb({ requestHeaders: { ...d.requestHeaders, 'User-Agent': ua } }));
  session.defaultSession.webRequest.onHeadersReceived(f, (d, cb) => { const h = Object.fromEntries(Object.entries(d.responseHeaders ?? {}).filter(([k]) => !/^access-control-/i.test(k))); cb({ responseHeaders: { ...h, 'Access-Control-Allow-Origin': ['*'], 'Access-Control-Expose-Headers': ['*'] } }); });
  Menu.setApplicationMenu(null);
  create();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

ipcMain.handle('list', async () => {
  const out = [];
  for (const f of await fs.readdir(dir())) { if (!f.endsWith('.meta.json')) continue; try { out.push(JSON.parse(await fs.readFile(path.join(dir(), f), 'utf8'))); } catch { /* fichier illisible : ignoré */ } }
  return out;
});
// écriture atomique : une coupure ne corrompt pas la partie précédente
let pending = 0, quitting = false, last = null; // last : à faire juste avant de s'arrêter
// Laisse finir la sauvegarde en cours. Avec app.quit(), la fenêtre enregistre en se fermant, donc après « before-quit » : il faut aussi retenir « will-quit ».
const hold = (e) => { if (pending) { e.preventDefault(); quitting = true; } return pending > 0; };
app.on('before-quit', hold); app.on('will-quit', (e) => { if (!hold(e)) { last?.(); last = null; } });
const put = async (p, s) => { await fs.writeFile(p + '.tmp', s); await fs.rename(p + '.tmp', p); };
ipcMain.handle('write', async (_, id, meta, data) => {
  pending++;
  try { await put(safe(id), data); if (meta) await put(safe(id).replace(/\.json$/, '.meta.json'), meta); }
  finally { pending--; if (quitting && !pending) app.quit(); }
});
ipcMain.handle('read', (_, id) => fs.readFile(safe(id), 'utf8'));
ipcMain.handle('remove', async (_, id) => { await fs.rm(safe(id), { force: true }); await fs.rm(safe(id).replace(/\.json$/, '.meta.json'), { force: true }); });
ipcMain.handle('quit', () => app.quit());
ipcMain.on('version', (e) => { e.returnValue = app.getVersion(); });
ipcMain.handle('fullscreen', (_, v) => win.setFullScreen(v));

// ───────── Mise à jour ─────────
let found = null, busy = false;
const web = (url, o) => net.fetch(url, { ...o, headers: { 'User-Agent': `GrandReseau/${app.getVersion()}`, ...o?.headers } });
ipcMain.handle('checkUpdate', async () => { const { update, file, error } = await maj.check(web, app.getVersion(), !!process.env.PORTABLE_EXECUTABLE_FILE); found = file ?? null; return { update, error }; });
ipcMain.handle('installUpdate', async () => {
  if (process.env.PORTABLE_EXECUTABLE_FILE) { await shell.openExternal(maj.PAGE); return null; }
  if (busy) return null; if (!found) return 'Cherche d’abord une mise à jour.'; busy = true;
  try {
    const exe = await maj.download(web, found, path.join(app.getPath('temp'), 'GrandReseau-mise-a-jour'), (p) => win?.webContents.send('progress', p));
    last = () => maj.install(exe); // une fois la partie en cours enregistrée et la fenêtre fermée
    app.quit(); return null;
  } catch (e) { return `Mise à jour impossible : ${e.message}. La version actuelle reste en place.`; } finally { busy = false; }
});

if (process.env.JOURNAL) { // diagnostic provisoire de la fermeture
  const t0 = Date.now(), dit = (t) => console.log(`   ${((Date.now() - t0) / 1000).toFixed(2)} ${t}`);
  for (const e of ['before-quit', 'will-quit', 'quit', 'window-all-closed', 'child-process-gone', 'render-process-gone']) app.on(e, (_, a, b) => dit(`${e} ${JSON.stringify(e.endsWith('gone') ? b ?? a : '')} en attente ${pending}`));
  app.on('browser-window-created', (_, w) => { for (const e of ['close', 'closed', 'unresponsive', 'responsive']) w.on(e, () => dit(`fenêtre ${e}`)); });
  const h = ipcMain._invokeHandlers?.get('write'); if (h) { ipcMain.removeHandler('write'); ipcMain.handle('write', async (...a) => { dit('écriture reçue'); try { return await h(...a); } finally { dit('écriture finie'); } }); }
}
