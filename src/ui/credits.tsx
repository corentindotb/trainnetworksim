// Crédits et nouveautés, lus depuis le menu.
import { tr, trx } from '../core/langue';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { settings } from './settings';
import { MORCEAUX } from './son';

const A = ({ u, children }: { u: string; children: ComponentChildren }) => <a href={`https://${u}`} target="_blank" rel="noreferrer">{children}</a>;
/** Générique : il défile tout seul, et s'arrête dès qu'on le prend en main. */
export function Credits() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = ref.current!; if (!settings.anim) return; let raf = 0, last = performance.now(), y = 0, libre = true; const stop = () => { libre = false; }, pas = (n: number) => { const dt = Math.min(0.1, (n - last) / 1000); last = n; if (!libre) return; raf = requestAnimationFrame(pas); if (n - t0 < 2600) return; y += dt * 26; e.scrollTop = y; }, t0 = last; raf = requestAnimationFrame(pas);
    for (const k of ['wheel', 'pointerdown', 'keydown', 'focusin']) e.addEventListener(k, stop, { passive: true }); return () => { cancelAnimationFrame(raf); };
  }, []);
  return <div class="generique" ref={ref} tabIndex={0} aria-label={tr`Crédits`}>
    <p class="mention">{trx`Idée originale de ${<b>corentindotb</b>},${<br />}réalisé avec l’aide de Claude Code`}</p>
    <section><h3>{tr`Musique`}</h3><p><b>Kevin MacLeod</b>, <A u="incompetech.com">incompetech.com</A></p><ul>{Object.values(MORCEAUX).map((m) => <li key={m}>{m}</li>)}</ul><p class="fin">{trx`Sous licence ${<A u="creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</A>}. Volume ajusté et fichiers réencodés.`}</p></section>
    <section><h3>{tr`Sons`}</h3><p><b>Joseph Sardin</b>, <A u="bigsoundbank.com">BigSoundBank.com</A></p><p class="fin">{tr`Enregistrements de trains, de gares, de villes et de nature, dans le domaine public (CC0), coupés et mis en boucle. Carillon de gare et sons d’interface créés pour le jeu.`}</p></section>
    <section><h3>{tr`Voix des annonces`}</h3><p>{trx`Synthèse ${<b>Piper</b>}, voix française tirée du corpus ${<b>SIWIS</b>}`}</p><p class="fin">{trx`Honnet, Lazaridis, Garner et Yamagishi, licence ${<A u="creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</A>}.`}</p></section>
    <section><h3>{tr`Cartes et données`}</h3><p>{trx`© les contributeurs d’${<A u="www.openstreetmap.org/copyright">OpenStreetMap</A>}`} (ODbL)</p><p><A u="overturemaps.org">Overture Maps Foundation</A></p><p>{trx`Population : ${<A u="dataforgood.facebook.com">Meta, High Resolution Settlement Layer</A>}`} (CC BY)</p><p>{trx`Carte de France : ${<A u="ressources.data.sncf.com">SNCF Réseau, SNCF Gares & Connexions</A>} (ODbL), ${<A u="www.insee.fr">Insee</A>} et ${<A u="www.ign.fr">IGN</A>} Admin Express (Licence Ouverte)`}</p></section>
    <section><h3>{tr`Photos satellite`}</h3><p>© <A u="www.ign.fr">IGN</A>, BD ORTHO (Licence Ouverte)</p><p>© <A u="www.swisstopo.admin.ch">swisstopo</A></p><p>LGL-BW ({new Date().getFullYear()}), <A u="www.govdata.de/dl-de/by-2-0">Datenlizenz Deutschland, Namensnennung, Version 2.0</A>, <A u="www.lgl-bw.de">www.lgl-bw.de</A></p><p><A u="cloudless.eox.at">EOxCloudless</A>, EOX IT Services GmbH (<A u="creativecommons.org/licenses/by/4.0/">CC BY 4.0</A>)</p><p class="fin">{tr`La mosaïque mondiale contient des données Copernicus Sentinel de 2016, modifiées. Couleurs légèrement adoucies pour le jeu.`}</p></section>
    <section><h3>{tr`Logiciels`}</h3><p>Electron, MapLibre GL JS, Preact, geotiff.js, Vite</p><p class="fin">{tr`Police Overpass, licence SIL Open Font.`}</p></section>
    <section><p class="fin">{tr`Grand Réseau n’est lié à aucun exploitant ni constructeur. Les noms de trains et de gares appartiennent à leurs propriétaires.`}</p></section>
    <p class="mention">{tr`Merci d’avoir voyagé avec nous.`}</p></div>;
}

const VERSIONS: [string, string, string[]][] = [
  ['1.4.0', tr`Le diagnostic`, [tr`Un diagnostic du réseau, payant selon sa taille : ses points forts, ses points faibles et que faire pour chacun`, tr`La vraie cause de chaque retard : voie unique, quai occupé, trains trop rapprochés, rames manquantes`, tr`Les points faibles numérotés sur la carte, et une note à faire monter`]],
  ['1.3.0', tr`Vu du ciel`, [tr`Un fond de carte satellite, avec les vraies photos aériennes`, tr`La carrière s’exporte dans un fichier, avec la compagnie et toutes ses parties, et se reprend sur un autre ordinateur`, tr`La conduite des trains et la vue en 3D sont retirées : le jeu se concentre sur le réseau`]],
  ['1.2.0', tr`Jours de foule`, [tr`Un bouton « Renforcer » pour les matchs et les concerts : plus de trains, et plus tard le soir, avec tes rames qui attendent au dépôt`, tr`Le nombre de voyageurs que tes trains peuvent emmener, et les rames qui manquent, affichés dès l’annonce`, tr`Un bilan après chaque événement`]],
  ['1.1.0', tr`Aux commandes`, [tr`Conduite entièrement refaite : la voie, les gares et les trains en 3D, vus de la cabine, de l’extérieur ou du bord de la voie`, tr`Cinq cabines aux leviers et aux boutons qui répondent, du tramway au TGV, au clavier comme à la souris`, tr`Une consigne claire à chaque instant, et trois niveaux : facile, normal, expert`, tr`Pluie, neige, brouillard, signaux en panne, travaux et vaches sur la voie`, tr`Une école de conduite en cinq leçons, puis seize services pour passer du tramway au TGV`, tr`Le jeu parle français, anglais, allemand, espagnol, italien et portugais`, tr`Il prend la langue de ton ordinateur ; pour en changer : en bas du menu, ou Réglages, puis Jeu`, tr`Des trophées de bronze, de fer et d’or pour les succès`]],
  ['1.0.0', tr`La France de nuit`, [tr`Un nouveau menu : le vrai réseau français vu du ciel, la nuit, et des régions à choisir sur la carte`, tr`De la musique : huit morceaux de jazz, au menu et en partie`, tr`Des sons partout : trains, gares, villes, campagne, mer, météo, et les annonces avec le nom de chaque gare`, tr`Un mode photo : choisis l’heure et le temps qu’il fait, l’interface disparaît, la photo sort en haute définition`, tr`Tes parties ont une image, se renomment, se copient et s’emportent dans un fichier`, tr`Toutes les touches du clavier se changent`, tr`Confort : couleurs adaptées aux daltoniens, contraste renforcé, textes plus grands`]],
  ['0.3.0', tr`La carrière`, [tr`Une compagnie à faire grandir, avec ses étoiles et ses licences`, tr`Prends les commandes d’un train, ou monte simplement à bord`, tr`La carte de France et ses grandes lignes`, tr`Gares à aménager, voyageurs visibles sur les quais`, tr`Succès, musée et partie guidée`]],
  ['0.2.0', tr`Le matériel`, [tr`Trains redessinés d’après photos, dix-sept nouveaux modèles et livrées personnalisées`, tr`Sections jusqu’à six voies, rames accouplées, omnibus et express`, tr`Fret, chantiers, tarifs, cartes d’analyse et villes qui évoluent`, tr`Défis, contrats et plan du réseau`]],
  ['0.1.1', tr`L’exploitation`, [tr`Trains et dépôts réels, horaires précis, usure et événements`, tr`Tableau des départs, jour et nuit, météo`, tr`Mise à jour depuis le jeu`]],
  ['0.1.0', tr`Le premier train`, [tr`Treize régions réelles, et n’importe quel lieu du monde`, tr`Construction assistée des voies, lignes et horaires`]],
];
export const Nouveautes = () => <div class="nouveautes">{VERSIONS.map(([v, t, L]) => <section key={v}><header><b>{v}</b><h3>{t}</h3></header><ul>{L.map((l) => <li key={l}>{l}.</li>)}</ul></section>)}</div>;
/** Une pastille signale les nouveautés jusqu'à ce qu'on les ouvre. */
const VU = 'grand-reseau.nouveautes';
export const aLire = () => { try { return localStorage.getItem(VU) !== __VERSION__; } catch { return false; } };
export const lues = () => { try { localStorage.setItem(VU, __VERSION__); } catch { /* sans importance */ } };
