// Lance l'application fabriquée et joue une minute : région, réseau réel, sauvegarde, relance.
// Usage : node tools/essai_app.mjs <exécutable> [arguments…]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [exe, ...extra] = process.argv.slice(2), PORT = 9333, data = mkdtempSync(path.join(tmpdir(), 'grand-reseau-'));
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function open() {
  const app = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${data}`, '--enable-unsafe-swiftshader', ...extra], { stdio: 'inherit' });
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
  const close = async () => { const end = new Promise((ok) => app.once('exit', ok)); void run('window.bureau.quit()').catch(() => 0); await Promise.race([end, pause(15000).then(() => { throw new Error('l’application ne se ferme pas'); })]); };
  return { run, until, click, send, close };
}

try {
  let a = await open();
  await a.click('.plan-ligne button', 'Strasbourg'); await a.click('.depart label', 'Réseau réel'); await a.click('button', 'Commencer');
  const edges = await a.until('window.__jeu?.sim.net.edges.size', 'ouverture de la partie');
  await a.run('window.__jeu.setSpeed(3)'); await pause(5000); await a.run('window.__jeu.setSpeed(0)'); await pause(1500);
  const time = await a.run('window.__jeu.sim.time'); if (!(time > 0)) throw new Error('le temps ne passe pas');
  writeFileSync('essai.png', Buffer.from((await a.send('Page.captureScreenshot')).result.data, 'base64'));
  await a.run('window.__jeu.save(true)'); await a.close();
  a = await open(); await a.click('.parties button', 'Strasbourg');
  const again = await a.until('window.__jeu && [window.__jeu.sim.net.edges.size, window.__jeu.sim.time]', 'reprise');
  if (again[0] !== edges || Math.abs(again[1] - time) > 1) throw new Error(`reprise différente : ${again} au lieu de ${edges},${time}`);
  await a.close(); console.log(`Application vérifiée : ${edges} voies, sauvegarde et reprise identiques.`); process.exit(process.exitCode ?? 0);
} catch (e) { console.error(e); process.exit(1); }
