import { describe, expect, it, afterEach } from 'vitest';
import { PC, choisir, clef, de, decoupe, langue, minuscule, mot, nombre, parler, tr, trx, type Code, type Dico } from '../src/core/langue';
// @ts-expect-error outil écrit en JavaScript
import { LANGUES, fichiers, parcourir, textes } from '../tools/textes.mjs';

const T: Map<string, { f: string; l: number; x: boolean; a: string[] }[]> = textes();
const D: Record<string, Dico> = {}; for (const c of LANGUES) D[c] = (await import(`../src/langues/${c}.ts`)).default;
afterEach(() => parler('fr', null));

describe('langue de l’ordinateur', () => {
  it('prend la première langue connue, et l’anglais sinon', () => {
    expect(choisir(['de-AT', 'en-US'])).toBe('de'); expect(choisir(['pt-PT'])).toBe('pt'); expect(choisir(['es_419'])).toBe('es'); expect(choisir(['FR'])).toBe('fr');
    expect(choisir(['pl-PL', 'it-IT', 'en-US'])).toBe('it'); expect(choisir(['ja-JP', 'zh-Hans-CN'])).toBe('en'); expect(choisir([])).toBe('en'); expect(choisir(['eng'])).toBe('en');
  });
});

describe('moteur de traduction', () => {
  const n = 3, a = 'Lyon', b = 'Nice';
  it('rend le français tel quel, sans ses précisions', () => { expect(tr`Ligne ${n}`).toBe('Ligne 3'); expect(tr`voie##quai`).toBe('voie'); expect(tr`${a} et ${b}##x`).toBe('Lyon et Nice'); expect(clef(['', ' et ', ''])).toBe('{0} et {1}'); });
  it('change l’ordre des valeurs et accorde', () => {
    const d: Dico = { '{0} vers {1}': '{1} from {0}', '{0} trains': '{0} {0?train|trains}', 'mot##a': 'word' };
    parler('en', d); expect(tr`${a} vers ${b}`).toBe('Nice from Lyon'); expect(tr`${1} trains`).toBe('1 train'); expect(tr`${0} trains`).toBe('0 trains'); expect(tr`${'1,000'} trains`).toBe('1,000 trains'); expect(tr`mot##a`).toBe('word'); expect(mot('inconnu')).toBe('inconnu');
    expect(trx`${a} vers ${b}`).toEqual(['Nice', ' from ', 'Lyon']);
    parler('pt', d); expect(tr`${0} trains`).toBe('0 train'); expect(tr`${'1,5'} trains`).toBe('1,5 train'); expect(tr`${10} trains`).toBe('10 trains');
  });
  it('écrit les nombres à la façon du pays', () => {
    const vu = (c: Code) => { parler(c, {}); return [nombre(20000), nombre(1.25, 1), `15${PC}`, de('Annecy'), minuscule('Omnibus')].map((x) => x.replace(/\s/g, ' ')); };
    expect(vu('fr')).toEqual(['20 000', '1,3', '15 %', 'd’Annecy', 'omnibus']); expect(vu('en')).toEqual(['20,000', '1.3', '15%', 'Annecy', 'omnibus']); expect(vu('de')).toEqual(['20.000', '1,3', '15 %', 'Annecy', 'Omnibus']); expect(vu('pt')).toEqual(['20.000', '1,3', '15%', 'Annecy', 'omnibus']); expect(langue).toBe('pt');
  });
});

describe.each(LANGUES as string[])('dictionnaire %s', (c) => {
  it('traduit tout, et rien de trop', () => { expect([...T.keys()].filter((k) => !D[c][k])).toEqual([]); expect(Object.keys(D[c]).filter((k) => !T.has(k))).toEqual([]); });
  it('garde les valeurs de chaque phrase', () => {
    const faux: string[] = [];
    for (const [k, U] of T) {
      const t = D[c][k] ?? '', A = U[0].a, vus = new Set<number>(); for (const p of decoupe(t)) if (typeof p !== 'string') vus.add(typeof p === 'number' ? p : p.i);
      for (const i of vus) if (i >= A.length) faux.push(`${k} → ${t} : pas de valeur ${i}`);
      // Un pluriel français (« s ») n'a pas à être repris.
      A.forEach((x, i) => { if (!vus.has(i) && !/\? '[a-zé]{0,2}' : '[a-zé]{0,2}'$|^s\(/.test(x)) faux.push(`${k} → ${t} : ${x} absent`); });
      if (/[{}|]|##/.test(decoupe(t).filter((p) => typeof p === 'string').join(''))) faux.push(`${k} → ${t} : accolades`);
      // Le français met une espace avant les deux-points, les autres langues non.
      const bord = (s: string) => `${/^\s/.test(s)}${/\s$/.test(s)}`; if (!k.startsWith(' :') && bord(k.replace(/##.*$/, '')) !== bord(t)) faux.push(`${k} → ${t} : espaces`);
    }
    expect(faux).toEqual([]);
  });
});

it('ne laisse aucun texte hors traduction', () => {
  // Affichés tels quels : noms de villes, de trains, de constructeurs, de logiciels et de licences, et les noms des langues.
  const libre = /^(Grand|Réseau|Grand Réseau,?|Régiolis|Intercités de nuit|Genève|Chambéry|Français|Português \(Brasil\)|(Siemens|CAF|Bombardier|Alstom), \d{4}, .*|,? ?Kevin MacLeod|incompetech\.com|Joseph Sardin|BigSoundBank\.com|\(ODbL\)|\(CC BY\)|Overture Maps Foundation|IGN|, BD ORTHO \(Licence Ouverte\)|swisstopo|LGL-BW \(|Datenlizenz Deutschland, .*|www\.lgl-bw\.de|EOxCloudless|, EOX IT Services GmbH \(|CC BY 4\.0|Electron, MapLibre .*|km\/h)$/, L: string[] = [];
  for (const f of fichiers() as string[]) parcourir(f, (n: any, P: any[], src: string) => {
    const dit = (s: string) => { const t = s.trim(); if (/[A-Za-zÀ-ÿ]{2}|\bà|n°/.test(t) && !libre.test(t)) L.push(`${f}:${src.slice(0, n.start).split('\n').length} ${t}`); };
    if (n.type === 'TaggedTemplateExpression') return /^trx?$/.test(n.tag.name) ? false : undefined;
    if (n.type === 'JSXText') dit(n.value);
    if (n.type === 'JSXAttribute' && ['title', 'aria-label', 'placeholder', 'label', 'alt', 't', 'titre', 'aide'].includes(n.name.name) && n.value?.type === 'Literal') dit(n.value.value);
    // Une phrase : des accents, ou une majuscule suivie de plusieurs mots.
    if (n.type === 'Literal' && typeof n.value === 'string' && P.at(-1)?.type !== 'JSXAttribute' && P.at(-1)?.type !== 'ImportDeclaration' && P.at(-2)?.key?.name !== 'gares' && /[éèêàùçôîû]|[a-z]{3,} (de|du|des|la|le|les|en|et|à) /.test(n.value)) dit(n.value);
    if (n.type === 'TemplateElement') { const v: string = /\b(vec[234]|uniform)\b/.test(n.value.cooked) ? n.value.cooked.replace(/\/\/.*|\/\*.*?\*\//g, '') : n.value.cooked; if (/[éèêàùçôîû]|[a-z]{3,} (de|du|des|la|le|les|en|et|à) /.test(v)) dit(v); } // les programmes de la carte graphique gardent leurs commentaires
  });
  expect(L).toEqual([]);
});
