import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import maj from '../electron/maj.cjs';

const body = Buffer.alloc(300_000, 'rail'), sha = createHash('sha256').update(body).digest('hex'), BASE = 'https://github.com/corentindotb/trainnetworksim/releases/download/v0.2.0/';
const release = (o = {}) => ({ tag_name: 'v0.2.0', assets: [{ name: 'GrandReseau-Portable-0.2.0.exe', size: 1, digest: `sha256:${sha}`, browser_download_url: `${BASE}GrandReseau-Portable-0.2.0.exe` }, { name: 'GrandReseau-Installation-0.2.0.exe', size: body.length, digest: `sha256:${sha}`, browser_download_url: `${BASE}GrandReseau-Installation-0.2.0.exe`, ...o }] });
const reply = (j: unknown, status = 200) => async () => new Response(JSON.stringify(j), { status });
let url = ''; const srv = createServer((q, r) => { if (q.url === '/coupe') { r.writeHead(200, { 'content-length': body.length }); r.write(body.subarray(0, 9000)); setTimeout(() => r.destroy(), 30); } else { r.writeHead(200); r.end(body); } });
beforeAll(async () => { await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok)); url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`; }); afterAll(() => { srv.close(); });
const dir = () => path.join(mkdtempSync(path.join(tmpdir(), 'maj-')), 'd');

describe('mise à jour', () => {
  it('compare les versions par nombre, pas par texte', () => { expect(maj.newer('0.1.10', '0.1.9')).toBe(true); expect(maj.newer('v0.1.1', '0.1.1')).toBe(false); expect(maj.newer('0.1.0', '0.1.1')).toBe(false); expect(maj.newer('demain', '0.1.1')).toBe(false); });
  it('propose l’installateur de la nouvelle version', async () => {
    const r = await maj.check(reply(release()), '0.1.1', false); expect(r.update).toMatchObject({ version: '0.2.0', size: body.length }); expect(r.file!.name).toMatch(/Installation/); expect(r.file!.sha).toBe(sha);
    expect((await maj.check(reply(release()), '0.2.0', false)).update).toBeNull();
  });
  it('refuse un fichier sans empreinte ou venu d’ailleurs', async () => { for (const o of [{ digest: null }, { browser_download_url: 'https://exemple.fr/GrandReseau-Installation-0.2.0.exe' }]) { const r = await maj.check(reply(release(o)), '0.1.1', false); expect(r.update).toBeNull(); expect(r.error).toBeTruthy(); } });
  it('explique un dépôt privé, une panne ou une absence de connexion', async () => { expect((await maj.check(reply({}, 404), '0.1.1', false)).error).toMatch(/accessible/); expect((await maj.check(reply({}, 503), '0.1.1', false)).error).toMatch(/503/); expect((await maj.check(async () => { throw new Error('x'); }, '0.1.1', false)).error).toMatch(/connexion/); });
  it('télécharge et vérifie le fichier', async () => { const d = dir(), P: number[] = [], f = await maj.download(fetch, { url, name: 'a.exe', size: body.length, sha }, d, (p) => P.push(p)); expect(readFileSync(f).equals(body)).toBe(true); expect(P[P.length - 1]).toBe(1); });
  it('efface un fichier abîmé, trop gros ou coupé', async () => { for (const o of [{ sha: 'a'.repeat(64) }, { size: 1000 }, { url: `${url}/coupe` }]) { const d = dir(); await expect(maj.download(fetch, { url, name: 'a.exe', size: body.length, sha, ...o }, d)).rejects.toThrow(); expect(existsSync(path.join(d, 'a.exe'))).toBe(false); } });
});
