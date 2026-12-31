# Grand Réseau

Jeu de construction et de gestion ferroviaire sur des lieux réels : trace des voies, place des gares, crée des lignes et fais rouler des trains entre de vraies villes.

## Jouer

**Windows** : ouvre l'onglet [Actions](../../actions), choisis la dernière exécution réussie, puis télécharge `GrandReseau-Windows` en bas de page. L'archive contient un installateur et une version portable. L'application n'est pas signée : au premier lancement, Windows affiche un avertissement (« Informations complémentaires », puis « Exécuter quand même »).

**Depuis le code** (Node.js 22) :

```bash
npm install
npm start
```

## Contenu

- **13 régions prêtes, hors ligne** : Strasbourg, Mulhouse, Genève, Lyon, Marseille, Toulouse, Lille, Bordeaux, Nantes, Rennes, Brest, Grenoble, Annecy et Chambéry (100 × 100 km chacune).
- **N'importe où au monde** : recherche d'un lieu, puis téléchargement depuis OpenStreetMap (70 × 70 km), conservé ensuite hors ligne.
- **Départ au choix** : carte vierge ou réseau réel importé ; argent illimité, budget confortable ou budget réaliste avec faillite.
- **Tracé assisté** : courbes lissées, vitesse limitée par le rayon, ponts sur l'eau et sur les voies croisées, viaducs, tunnels, coût du foncier selon la densité.
- **Signalisation** : cantons, voie unique et croisements, bifurcations, occupation des quais, retards en chaîne.
- **Voyageurs** : population réelle, domicile-travail, heures de pointe, correspondances, choix entre train et voiture.
- **10 matériels**, du tramway au train à grande vitesse, dont un tram-train et un autorail diesel.

Un jour simulé compte pour un mois dans les comptes.

## Limites connues

- Le relief n'est pas pris en compte (ni pentes, ni coût associé).
- Dans les régions préparées, les données ne disent pas si une voie est électrifiée : le réseau importé est considéré comme électrifié.
- Les emplois sont estimés à partir des commerces, services et zones d'activité.
- Les voies parallèles réelles sont fusionnées en lignes à une ou deux voies.

## Organisation du code

| Dossier | Rôle |
|---|---|
| `src/core` | Le jeu sans interface : réseau (`network.ts`), itinéraires et cantons (`routing.ts`), simulation (`sim.ts`), demande (`demand.ts`), import de cartes (`importer.ts`, `osm.ts`), catalogue des trains et des voies (`catalog.ts`) |
| `src/ui` | Carte, dessin des trains, outils et panneaux |
| `electron` | Application de bureau et sauvegardes |
| `tools` | Préparation des régions hors ligne |
| `tests` | Tests automatiques (`npm test`) |

Ajouter une région : complète `tools/regions.json`, puis lance `tools/fetch_overture.py`, `tools/export_raw.py` et `npm run regions -- DOSSIER_BRUT`.

## Données

© les contributeurs d'[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), [Overture Maps Foundation](https://overturemaps.org), et population [Meta High Resolution Settlement Layer](https://dataforgood.facebook.com) (CC BY).
