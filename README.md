# Grand Réseau

Jeu de construction et de gestion ferroviaire sur des lieux réels : trace des voies, place des gares, crée des lignes et fais rouler des trains entre de vraies villes.

## Jouer

**Windows** : télécharge la [dernière version](../../releases/latest), soit l'installateur (`GrandReseau-Installation`), soit la version portable, qui se lance sans installation. L'application n'est pas signée : au premier lancement, Windows affiche un avertissement (« Informations complémentaires », puis « Exécuter quand même »).

**Débuter** : à la première ouverture, le jeu propose une partie guidée, de la première voie au premier retard. Elle reste accessible ensuite dans « Nouvelle partie », puis « Partie guidée ».

**Langues** : français, anglais, allemand, espagnol, italien et portugais du Brésil. Le jeu et l'installateur prennent la langue de l'ordinateur, ou l'anglais s'ils ne la parlent pas. Pour en changer : en bas du menu principal, ou Réglages, puis Jeu.

**Mettre à jour** : lance le nouvel installateur. S'il trouve le jeu, il remplace l'ancienne version au même endroit et garde les parties et les réglages. Le jeu sait aussi le faire lui-même (menu principal ou Réglages), à condition que la page des versions soit publique.

**Depuis le code** (Node.js 22) :

```bash
npm install
npm start
```

## Contenu

- **13 régions prêtes, hors ligne** : Strasbourg, Mulhouse, Genève, Lyon, Marseille, Toulouse, Lille, Bordeaux, Nantes, Rennes, Brest, Grenoble, Annecy et Chambéry (100 × 100 km chacune).
- **Carte de France des grandes lignes** : 25 000 km de voies et 451 gares réelles, lignes à grande vitesse, trains de nuit et fret longue distance.
- **N'importe où au monde** : recherche d'un lieu, puis téléchargement depuis OpenStreetMap (70 × 70 km), conservé ensuite hors ligne.
- **Partie libre** : carte vierge ou réseau réel importé ; argent illimité, budget confortable ou budget réaliste avec faillite.
- **Carrière** : une compagnie part d'une petite ligne et d'un seul modèle de train. Ses étoiles ouvrent des licences (matériel, tramway, métro, fret, lignes rapides, grande vitesse) et de nouvelles régions, jusqu'à la carte de France.
- **Défis** : au moins un par région prête, avec un budget, une échéance et trois étoiles à gagner. Villes et industriels proposent aussi des contrats, avec prime ou pénalité.
- **Tracé assisté** : Maj pour poser droit, Ctrl pour suivre la ligne réelle, voies déjà posées modifiables à la poignée, courbes lissées (une courbe serrée ralentit les trains), ponts sur l'eau et sur les voies croisées, viaducs, tunnels, coût du foncier selon la densité.
- **Sections de 1 à 6 voies**, chantiers qui durent plusieurs jours, passages à pied entre gares voisines.
- **Signalisation** : cantons, voie unique et croisements, bifurcations, occupation des quais, retards en chaîne.
- **Diagnostic du réseau** (R) : une étude payante, au prix proportionnel à la taille du réseau. Elle donne une note, la vraie cause de chaque retard, les points faibles numérotés sur la carte avec que faire pour chacun, et les points forts.
- **Voyageurs** : population réelle, domicile-travail, heures de pointe, correspondances, choix entre train et voiture ; tarifs au kilomètre, par zones ou au forfait ; quartiers bien desservis qui grandissent.
- **Fret** : ports, usines et entrepôts réels à relier par des terminaux, avec conteneurs, citernes, vrac, automobiles et acier.
- **46 matériels**, du Citadis au TGV M, dont 10 pour le fret et 2 trains de nuit, dessinés en 2,5D d'après leurs vraies caisses, avec livrées à personnaliser. Leurs caractéristiques sont arrondies ; les prix et les coûts sont des valeurs de jeu.
- **À bord** : suis un train sur la carte, arrêt par arrêt, et regarde à l'intérieur.
- **Fond satellite** : les vraies photos aériennes sous ton réseau, d'une touche (C), avec Internet. Précises en France, en Suisse et dans le Bade-Wurtemberg, plus floues ailleurs ; sans connexion, la carte dessinée reste là.
- **Carrière en fichier** : la compagnie et toutes ses parties s'exportent et s'importent depuis la page Carrière. Une compagnie importée remplace l'actuelle, après confirmation.
- **Gares** : foule visible sur les quais, bâtiments, commerces, parkings et escaliers à aménager.
- **Musée et succès** : un album de tous les trains que tu as fait rouler, avec leurs records, et 30 succès à récompenser par 68 trophées de bronze, de fer et d'or, toutes parties réunies.
- **Marche réaliste** : accélération et freinage propres à chaque rame, ralentissement en courbe, en ville, aux aiguilles et à l'entrée des terminus.
- **Dépôts** : obligatoires, reliés à la ligne et limités en places ; les rames en sortent le matin et y rentrent le soir.
- **Exploitation** : omnibus et express, rames accouplées, quais attribués par ligne, tableau des départs, graphique de circulation, nuit et météo.
- **Analyse** : cartes des voyageurs, de la saturation, de la desserte et des trajets en voiture ; plan schématique du réseau, dessiné tout seul et enregistrable en image.
- **Menu principal** : la France de nuit, avec le vrai réseau et ses trains ; image de chaque partie, à renommer, dupliquer, exporter ou importer ; nouveautés et crédits.
- **Sons** : huit morceaux de jazz, ambiances selon le lieu, l'heure et la météo, bruits des trains, annonces en gare et à bord avec le nom de chaque gare. Six volumes séparés.
- **Mode photo** (F8) : interface cachée, heure et temps au choix, image en haute définition.
- **Confort** : toutes les touches modifiables, couleurs adaptées aux daltoniens, contraste renforcé, textes agrandis, animations réduites.
- **Options de partie**, modifiables à tout moment : horaires à la minute, usure et entretien, événements, chantiers, villes qui évoluent, contrats.
- **Jours de foule** : à l’annonce d’un match ou d’un concert, un bouton « Renforcer » fait rouler plus de trains, et plus tard le soir, avec les rames qui attendent au dépôt. Le jeu affiche les voyageurs qu’ils peuvent emmener et les rames qui manquent ; tout redevient normal ensuite, et un bilan s’affiche.

Tout se compte en jours de jeu. Dans les comptes, un jour en vaut trente.

## Limites connues

- Le relief n'est pas pris en compte (ni pentes, ni coût associé).
- Dans les régions préparées, les données ne disent pas si une voie est électrifiée : le réseau importé est considéré comme électrifié.
- Les emplois sont estimés à partir des commerces, services et zones d'activité.
- Sur la carte de France, seules les voies principales et 451 gares sont reprises ; une ligne à grande vitesse existante n'accepte que les trains d'au moins 250 km/h.
- Les voies parallèles réelles sont fusionnées en lignes à une ou deux voies ; tu peux en ajouter.
- Les annonces en gare restent en français, et les gares gardent leur nom d'origine, quelle que soit la langue du jeu.
- Les tonnages des sites de fret sont estimés d'après leur activité et leur surface.

## Organisation du code

| Dossier | Rôle |
|---|---|
| `src/core` | Le jeu sans interface : réseau (`network.ts`), itinéraires et cantons (`routing.ts`), simulation (`sim.ts`), demande (`demand.ts`), import de cartes (`importer.ts`, `osm.ts`), catalogue des trains et des voies (`catalog.ts`), marchandises (`fret.ts`), chantiers, tarifs, défis (`defis.ts`), contrats, carrière (`carriere.ts`), mesures d'exploitation (`journal.ts`) et diagnostic (`diagnostic.ts`), photos satellite (`photos.ts`), gares (`gares.ts`), succès (`succes.ts`) et plan schématique (`schema.ts`) |
| `src/ui` | Menu (`accueil.tsx`, `nuit.tsx`), carte, dessin des trains, outils et panneaux, sons (`son.ts`, `ambiance.ts`), touches et réglages |
| `src/langues` | Traductions, une par langue ; le moteur est dans `src/core/langue.ts` |
| `public/sons` | Musique, ambiances, effets et voix des annonces, préparés par `tools/build_sons.py` |
| `electron` | Application de bureau, sauvegardes et mise à jour (`maj.cjs`) |
| `build` | Icône et réglages de l'installateur (`installer.nsh`) |
| `tools` | Préparation des régions hors ligne, essais de l'application et de l'installateur Windows |
| `tests` | Tests automatiques (`npm test`) |

Modifier un texte : écris-le en français dans le code avec `tr`, puis ajoute sa traduction dans chaque fichier de `src/langues`. `node tools/textes.mjs` liste ce qui manque.

Ajouter une région : complète `tools/regions.json`, puis lance `tools/fetch_overture.py`, `tools/export_raw.py` et `npm run regions -- DOSSIER_BRUT`. La carte de France se refait à part, avec `tools/export_france.py` puis `tools/build_france.ts` ; l'en-tête du premier liste les fichiers à télécharger.

## Crédits

Idée originale de corentindotb, réalisé avec l'aide de Claude Code.

**Musique** : Kevin MacLeod ([incompetech.com](https://incompetech.com)), « Just As Soon », « Night in Venice », « Backbay Lounge », « George Street Shuffle », « Long Stroll », « Airport Lounge », « Sidewalk Shade - slower » et « Shades of Spring », sous licence [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Volume ajusté et fichiers réencodés.

**Sons** : Joseph Sardin ([BigSoundBank.com](https://bigsoundbank.com)), domaine public (CC0), coupés et mis en boucle. Carillon et sons d'interface créés pour le jeu.

**Voix** : synthèse Piper, voix française tirée du corpus SIWIS (Honnet, Lazaridis, Garner et Yamagishi), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Données

© les contributeurs d'[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), [Overture Maps Foundation](https://overturemaps.org), et population [Meta High Resolution Settlement Layer](https://dataforgood.facebook.com) (CC BY).

Photos satellite, chargées en jeu : [BD ORTHO, IGN](https://www.ign.fr) (Licence Ouverte), [swisstopo](https://www.swisstopo.admin.ch), [LGL-BW](https://www.lgl-bw.de) ([dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)) et [EOxCloudless](https://cloudless.eox.at) par EOX IT Services GmbH (CC BY 4.0, contient des données Copernicus Sentinel 2016 modifiées).

Carte de France : tracés, vitesses, électrification, gares et fréquentation [SNCF Réseau et SNCF Gares & Connexions](https://ressources.data.sncf.com) (ODbL), populations communales [Insee](https://www.insee.fr) (Licence Ouverte), contours [IGN](https://www.ign.fr) Admin Express (Licence Ouverte).

## Licence

© corentindotb, tous droits réservés. Le jeu est gratuit et son code peut être lu, mais ni l'un ni l'autre ne peuvent être réutilisés, modifiés ou redistribués sans accord. Les éléments d'autres auteurs cités plus haut gardent leurs propres licences. Détail dans [LICENSE](LICENSE).
