const { app, BrowserWindow, ipcMain, protocol, net, session, Menu, shell } = require('electron');
const path = require('node:path'), fs = require('node:fs/promises'), { pathToFileURL } = require('node:url');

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
let pending = 0, quitting = false;
app.on('before-quit', (e) => { if (pending) { e.preventDefault(); quitting = true; } }); // laisse finir la sauvegarde en cours
const put = async (p, s) => { await fs.writeFile(p + '.tmp', s); await fs.rename(p + '.tmp', p); };
ipcMain.handle('write', async (_, id, meta, data) => {
  pending++;
  try { await put(safe(id), data); if (meta) await put(safe(id).replace(/\.json$/, '.meta.json'), meta); }
  finally { pending--; if (quitting && !pending) app.quit(); }
});
ipcMain.handle('read', (_, id) => fs.readFile(safe(id), 'utf8'));
ipcMain.handle('remove', async (_, id) => { await fs.rm(safe(id), { force: true }); await fs.rm(safe(id).replace(/\.json$/, '.meta.json'), { force: true }); });
ipcMain.handle('quit', () => app.quit());
