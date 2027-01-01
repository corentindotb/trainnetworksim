// Textes du jeu à traduire. « node tools/textes.mjs » liste ceux qui manquent dans chaque langue, et ceux qui ne servent plus.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseSync } from 'vite';

const R = path.join(import.meta.dirname, '..');
export const LANGUES = ['en', 'de', 'es', 'it', 'pt'];
export const fichiers = () => ['src/core', 'src/ui'].flatMap((d) => readdirSync(path.join(R, d), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
/** Parcourt l'arbre d'un fichier ; f reçoit chaque nœud et ses parents. */
export function parcourir(fichier, f) {
  const src = readFileSync(path.join(R, fichier), 'utf8'), voir = (n, P) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach((x) => voir(x, P)); if (n.type && f(n, P, src) === false) return; for (const k in n) if (k !== 'type') voir(n[k], n.type ? [...P, n] : P); };
  voir(parseSync(fichier, src).program.body, []); return src;
}
/** Chaque phrase française du jeu, avec les endroits où elle sert et le code de ses valeurs. */
export function textes() {
  const T = new Map(), ajoute = (k, u) => T.set(k, [...(T.get(k) ?? []), u]);
  for (const f of fichiers()) parcourir(f, (n, P, src) => { if (n.type !== 'TaggedTemplateExpression' || !/^trx?$/.test(n.tag.name)) return; ajoute(n.quasi.quasis.reduce((a, q, i) => (i ? `${a}{${i - 1}}${q.value.cooked}` : q.value.cooked), ''), { f, l: src.slice(0, n.start).split('\n').length, x: n.tag.name === 'trx', a: n.quasi.expressions.map((e) => src.slice(e.start, e.end)) }); });
  for (const r of JSON.parse(readFileSync(path.join(R, 'public/regions/index.json'), 'utf8'))) for (const k of [r.name, r.area]) if (!T.has(k)) ajoute(k, { f: 'public/regions/index.json', l: 1, x: false, a: [] });
  return T;
}
if (process.argv[1] === import.meta.filename) {
  const T = textes(); console.log(`${T.size} textes`);
  for (const c of LANGUES) { const d = (await import(`../src/langues/${c}.ts`)).default, M = [...T.keys()].filter((k) => !(k in d)), V = Object.keys(d).filter((k) => !T.has(k)); console.log(`\n${c} : ${M.length} à traduire, ${V.length} en trop`); for (const k of M) console.log('  +', k); for (const k of V) console.log('  -', k); }
}
