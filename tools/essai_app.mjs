// Lance l'application fabriquée et joue une minute : région, ligne, dépôt, trains, sauvegarde, relance.
// Le premier lancement doit être dans la langue de Windows ; l'essai passe ensuite en français, la langue des libellés qu'il clique.
// Usage : node tools/essai_app.mjs <exécutable> [arguments…]
//         node tools/essai_app.mjs <exécutable> --reprendre "<nom d'une partie>"   (données habituelles du joueur)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [exe, ...extra] = process.argv.slice(2), PORT = 9333, at = extra.indexOf('--reprendre'), resume = at >= 0 ? extra.splice(at, 2)[1] : '', data = resume ? null : mkdtempSync(path.join(tmpdir(), 'grand-reseau-'));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function open() {
  const app = spawn(exe, [`--remote-debugging-port=${PORT}`, ...(data ? [`--user-data-dir=${data}`] : []), '--enable-unsafe-swiftshader', ...extra], { stdio: 'inherit' });
  let page;
  for (let i = 0; i < 60 && !page; i++) { await pause(1000); page = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.startsWith('jeu:'))).catch(() => null); }
  if (!page) throw new Error('la fenêtre ne s’ouvre pas');
  const ws = new WebSocket(page.webSocketDebuggerUrl), wait = new Map(); let n = 0;
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') { console.error('erreur dans le jeu :', d.params.exceptionDetails.exception?.description); process.exitCode = 1; } wait.get(d.id)?.(d); };
  const send = (method, params = {}) => new Promise((ok) => { wait.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (js) => { const r = (await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? js); return r.result.value; };
  const until = async (js, what) => { for (let i = 0; i < 60; i++) { const v = await run(js); if (v) return v; await pause(500); } throw new Error('attente dépassée : ' + what); };
  const click = (sel, text) => until(`(() => { const e = [...document.querySelectorAll('${sel}')].find((x) => x.textContent.startsWith('${text}') && !x.disabled); e?.click(); return !!e; })()`, text);
  await send('Runtime.enable');
  const close = async () => { const end = new Promise((ok) => app.once('exit', ok)); const t0 = Date.now(); let page = 'ouverte'; ws.onclose = () => { page = `fermée après ${Date.now() - t0} ms`; }; void run('window.bureau.quit()').catch(() => 0); const late = await Promise.race([end.then(() => false), pause(15000).then(() => true)]); if (late) { await Promise.race([end, pause(45000)]); throw new Error(app.exitCode === null ? 'l’application ne se ferme pas' : `fermeture trop lente : ${Date.now() - t0} ms, page ${page}`); } console.log(`Fermeture en ${Date.now() - t0} ms, page ${page}.`); };
  return { run, until, click, send, close };
}

const shot = async (a, f) => writeFileSync(f, Buffer.from((await a.send('Page.captureScreenshot')).result.data, 'base64'));
const loaded = (a, what) => a.until("window.__jeu && !document.querySelector('.chargement') && window.__jeu.sim.net.edges.size", what);
const langue = (a) => a.run("document.documentElement.lang"), accueil = "document.querySelectorAll('.entrees button').length && !document.querySelector('.chargement')";
// Passe en français depuis le menu : la page se recharge, d'où les lectures qui peuvent échouer un instant.
const francais = async (a) => {
  await a.until(accueil, 'le menu'); if ((await langue(a)) === 'fr') return;
  await a.run("(() => { const s = document.querySelector('.platine select'); s.value = 'fr'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  for (let i = 0; i < 60; i++) { await pause(500); if (await a.run(`document.documentElement.lang === 'fr' && ${accueil}`).catch(() => false)) return; } throw new Error('le jeu ne passe pas en français');
};
const same = async (a) => { const v = await a.run('window.bureau.version'); if (v !== version) throw new Error(`version ${v} au lieu de ${version}`); };

try {
  let a = await open(); await same(a); await a.until(accueil, 'le menu');
  const pc = await a.run('window.bureau.langues'), connue = pc.map((l) => l.slice(0, 2).toLowerCase()).find((l) => ['fr', 'en', 'de', 'es', 'it', 'pt'].includes(l)) ?? 'en', vue = await langue(a); if (!resume && vue !== connue) throw new Error(`jeu en « ${vue} » sur un ordinateur en ${pc}`);
  console.log(`Ordinateur en ${pc}, jeu en « ${vue} » : ${await a.run("document.querySelector('.entrees').innerText.replace(/\\n+/g, ', ')")}`); if (!resume) { await pause(1500); await shot(a, 'essai-langue.png'); } await francais(a);
  if (resume) { // partie d'une version précédente
    await a.click('.entrees button', 'Charger une partie'); await a.until(`(() => { const e = document.querySelector('.galerie .image[aria-label="Ouvrir ${resume}"]'); e?.click(); return !!e; })()`, resume); await loaded(a, 'reprise de l’ancienne partie'); await shot(a, 'essai-reprise.png');
    const r = await a.run('(() => { const s = window.__jeu.sim, L = [...s.lines.values()]; for (let i = 0; i < 7200; i++) s.step(1); return { lignes: L.length, rames: s.trains.length, depots: [...s.net.stations.values()].filter((q) => q.depot).length, sansDepot: L.filter((l) => !l.dep && !l.error).length, roulent: s.trains.filter((t) => t.st !== "depot").length }; })()');
    console.log('Ancienne partie :', JSON.stringify(r)); if (!r.lignes || !r.rames || !r.depots || r.sansDepot || !r.roulent) throw new Error('ancienne partie mal reprise');
    // quitter partie ouverte : tout ce qui vient d'être joué doit être sur le disque
    const [id, time] = await a.run('[window.__jeu.saveId, window.__jeu.sim.time + window.__jeu.sim.day * 86400]'); await a.close(); const f = JSON.parse(readFileSync(path.join(process.env.APPDATA, 'Grand Réseau', 'parties', `${id}.json`), 'utf8')), saved = f.time + f.day * 86400;
    if (Math.abs(saved - time) > 60) throw new Error(`partie perdue en quittant : ${saved} au lieu de ${time}`); console.log('Partie enregistrée en quittant.'); process.exit(process.exitCode ?? 0);
  }
  await a.until("document.querySelector('.nuit.pret')", 'la carte de nuit du menu'); await pause(1500); await shot(a, 'essai-menu.png');
  // son : le moteur démarre sans clic, la musique joue, et une annonce se compose à partir des fichiers de l'application
  await a.until("window.__son.ctx?.state === 'running'", 'le moteur audio'); await a.until(`(async () => { const c = __son.ctx, n = (window.__ana ??= (() => { const x = c.createAnalyser(); __son.bus.musique.connect(x); return x; })()), d = new Float32Array(n.fftSize); n.getFloatTimeDomainData(d); return d.some((v) => Math.abs(v) > 0.001); })()`, 'la musique');
  const voix = await a.run(`(async () => { const r = await fetch('sons/voix/phrases.bin'), s = await fetch('sons/voix/strasbourg.bin'); return [r.ok, s.ok, (await s.arrayBuffer()).byteLength]; })()`); if (!voix[0] || !voix[1] || voix[2] < 1e5) throw new Error(`voix absentes : ${voix}`);
  await a.click('.entrees button', 'Nouvelle partie'); await a.click('.entrees button', 'Partie libre'); await a.click('.plan-ligne button', 'Strasbourg'); await a.click('.depart label', 'Réseau réel'); await a.click('button', 'Commencer');
  const edges = await loaded(a, 'ouverture de la partie');
  await a.run(`(() => { const g = window.__jeu, s = g.sim, f = (n) => [...s.net.stations.values()].find((q) => q.name === n && q.mode === 'rail').id; g.setTool('line'); g.line.picks = [f('Haguenau'), f('Strasbourg')]; g.refreshLine(); g.finishLine(); const l = [...s.lines.values()][0]; g.autoDepot(l.id); const e = s.setFleet(l, s.needed(l)); if (e) throw new Error(e); g.cam.goto(0, 9000, 0.03); })()`);
  await a.run('window.__jeu.setSpeed(4)'); await pause(9000); await a.run('window.__jeu.setSpeed(0)'); await pause(1500);
  const [time, out] = await a.run('[window.__jeu.sim.time, window.__jeu.sim.trains.filter((t) => t.st !== "depot").length]'); if (!(time > 0) || !out) throw new Error('aucun train ne circule');
  await a.run('window.bureau.zoom(1.15)'); await pause(400); await a.run('window.bureau.zoom(1)'); await a.run('window.bureau.fullscreen(true)'); await pause(900); await a.run('window.bureau.fullscreen(false)'); await pause(900); await shot(a, 'essai.png');
  await a.click('.top button', 'Menu'); await a.click('.pause button', 'Enregistrer et revenir'); await a.until("document.querySelector('.accueil') && !document.querySelector('.chargement')", 'retour à l’accueil'); await a.close();
  // satellite : les photos arrivent dans l'application, et le choix reste d'une ouverture à l'autre ; sans Internet, la carte dessinée suffit
  a = await open(); await a.until(accueil, 'le menu'); await a.click('.entrees button', 'Continuer'); await loaded(a, 'reprise pour les photos'); await a.click('.coin label', 'Satellite'); await pause(6000); await shot(a, 'essai-satellite.png');
  const photos = await a.run(`Promise.all(['https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX=14&TILEROW=5655&TILECOL=8544', 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/13/2827/4272.jpg'].map((u) => fetch(u).then((r) => r.status, (e) => e.message)))`), mention = await a.run("document.querySelector('.coin small').textContent"); if (!/IGN.*EOX/.test(mention)) throw new Error(`mention des photos absente : ${mention}`); console.log(`Photos satellite : ${photos.join(', ')}.`);
  const retenu = await a.run("JSON.parse(localStorage.getItem('grand-reseau.reglages')).satellite"); if (retenu !== true) throw new Error('le fond satellite n’est pas retenu'); await a.click('.coin label', 'Satellite'); await a.close();
  a = await open(); await a.until(accueil, 'le menu'); if ((await langue(a)) !== 'fr') throw new Error('langue oubliée à la fermeture'); await a.click('.entrees button', 'Continuer'); await loaded(a, 'reprise');
  const again = await a.run('[window.__jeu.sim.net.edges.size, window.__jeu.sim.time, window.__jeu.sim.trains.length]');
  if (again[0] <= edges || Math.abs(again[1] - time) > 1 || !again[2]) throw new Error(`reprise différente : ${again} au lieu de plus de ${edges},${time}`);
  // diagnostic : commandé depuis la barre d'outils, payé, il donne une note et se retrouve dans la partie
  await a.run('(() => { const s = window.__jeu.sim; for (let i = 0; i < 10800; i++) s.step(1); window.__jeu.emit(); })()'); const caisse = await a.run('window.__jeu.sim.money'); await a.click('.outils button', 'Diagnostic'); await a.click('.diag button', 'Lancer le diagnostic'); await a.until("document.querySelector('.verdict') && document.querySelectorAll('.notes dt').length > 3", 'le diagnostic'); await pause(600); await shot(a, 'essai-diagnostic.png');
  const diag = await a.run('(() => { const s = window.__jeu.sim, r = s.rapport; return { note: r.note, cout: r.cout, faibles: r.faibles.map((c) => c.k), forts: r.forts.map((c) => c.k), caisse: s.money, garde: !!JSON.parse(JSON.stringify(s.toJSON())).rapport }; })()'); console.log('Diagnostic :', JSON.stringify(diag)); if (!(diag.note >= 0) || Math.abs(caisse - diag.caisse - diag.cout) > 1 || !diag.garde) throw new Error('diagnostic faux ou mal payé');
  // carrière : la compagnie vit hors des sauvegardes, elle doit survivre à la fermeture de l'application
  await a.click('.top button', 'Menu'); await a.click('.pause button', 'Enregistrer et revenir'); await a.until("document.querySelector('.accueil') && !document.querySelector('.chargement')", 'retour à l’accueil'); await a.click('.entrees button', 'Nouvelle partie'); await a.click('.entrees button', 'Carrière'); await a.click('.plan-ligne button', 'Brest'); await a.click('.depart button', 'Fonder la compagnie'); await loaded(a, 'première ligne de la carrière');
  await a.run('(() => { const s = window.__jeu.sim; for (let i = 0; i < 10800; i++) s.step(1); })()'); const [lignes, roulent] = await a.run('[window.__jeu.sim.lines.size, window.__jeu.sim.trains.filter((t) => t.st !== "depot").length]'); if (lignes !== 1 || !roulent) throw new Error('la première ligne de la carrière ne roule pas');
  await pause(600); await shot(a, 'essai-carriere.png'); await a.close(); a = await open(); await a.click('.entrees button', 'Nouvelle partie'); await a.click('.entrees button', 'Carrière'); await a.click('.plan-ligne button', 'Brest'); await a.click('.depart button', 'Reprendre'); await loaded(a, 'reprise de la carrière'); if ((await a.run('window.__jeu.sim.lines.size')) !== 1) throw new Error('carrière mal reprise');
  await a.close(); console.log(`Application ${version} vérifiée : ${again[0]} voies, ${again[2]} rames, sauvegarde et reprise identiques.`); process.exit(process.exitCode ?? 0);
} catch (e) { console.error(e); process.exit(1); }
