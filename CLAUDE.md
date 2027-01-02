# Grand Réseau

Jeu en français (interface, commentaires et messages de commit). Voir `README.md` pour l'organisation.

- Vérifier : `npx tsc --noEmit && npm test`. Lancer dans un navigateur : `npm run dev`.
- `src/core` ne doit jamais dépendre du DOM : les tests l'exécutent dans Node.
- Textes (`langue.ts`) : la phrase française est la clé. Tout texte affiché passe par `` tr`…` `` (ou `` trx`…` `` avec du JSX, `mot()` pour un nom venu des données) et se traduit dans les cinq fichiers de `src/langues`. `{0?un|des}` accorde, `mot##contexte` sépare deux sens d'un même mot. `node tools/textes.mjs` liste les manques ; `tests/langue.test.ts` refuse un texte oublié.
- Une traduction est souvent plus longue que le français : regarder l'écran en allemand après avoir changé un bouton ou un panneau.
- Nombres, pourcentages et montants : `nombre`, `PC` (`langue.ts`) et `eur` (`parts.tsx`), jamais de virgule ni de « % » écrits en dur. La langue est fixée avant le chargement du jeu ; en changer recharge la page.
- Coordonnées en mètres locaux, x vers l'est, y vers le nord (`Projection` dans `geo.ts`).
- Après toute modification du réseau, passer par `Sim.changed()` : parcours et réservations y sont recalculés.
- Une voie unique se réserve d'un bloc jusqu'au prochain point de croisement (`Chain` dans `routing.ts`) ; c'est ce qui évite les interblocages.
- À l'écran, tout se compte en jours (contrats, défis, comptes), jamais en mois ; dans les calculs, un jour en vaut trente (`MONTH`).
- Les étoiles récompensent les missions de carrière et les défis ; les succès donnent des trophées de bronze, de fer ou d'or (`succes.ts`), dont les identifiants sont enregistrés chez les joueurs et ne changent jamais.
- L'interface se rafraîchit plusieurs fois par seconde : déclarer les composants hors des panneaux (`parts.tsx`) et garder une saisie en cours dans un état local, sinon champs et curseurs se réinitialisent.
- Une ligne ne roule qu'avec un dépôt relié (`Line.dep`) ayant assez de places ; `dir` vaut 0 ou 1 en ligne, 2 à 5 pour les trajets de dépôt.
- Fret (`fret.ts`) : un terminal est une gare avec `Station.site`, et `cap` compte des tonnes si `TrainType.fret` est défini ; voyageurs et marchandises ne partagent ni lignes ni arrêts, sauf garage.
- Défis (`defis.ts`) : vérifier qu'un nouvel objectif est atteignable en simulant une partie avant de le publier ; un lieu cité doit exister dans la région (testé).
- Carte de France (`region.grand`) : mêmes règles, mais seuils de dessin, dépôts, tarifs, usure et fret ont leur variante « grand » ; les LGV importées sont réservées aux trains d'au moins 250 km/h (`usable` dans `routing.ts`).
- Diagnostic (`journal.ts`, `diagnostic.ts`) : le journal attribue chaque seconde perdue à sa cause première, en remontant la file des trains qui s'attendent ; tout nouveau motif d'arrêt (`Train.why`) doit y avoir sa cause. Le diagnostic ne rend que des chiffres et des noms ; les phrases sont dans `ui/diagnostic.tsx`, une par constat (testé).
- Carrière (`carriere.ts`) : `Sim.car` porte les licences, vérifiées dans la simulation (`manque`) et non seulement par les boutons ; tout nouveau modèle doit appartenir à une licence (testé). La compagnie, les succès et le musée vivent dans `localStorage`, hors des sauvegardes. La compagnie s'exporte dans un fichier (`transfert.tsx`) : toute nouvelle donnée de carrière doit y être écrite et vérifiée à la lecture.
- Partie guidée (`tuto.tsx`) : ses étapes visent des éléments de l'interface par classe ou par libellé ; la rejouer à l'écran après avoir renommé un bouton ou déplacé un panneau.
- Fond satellite (`photos.ts`, `satellite.ts`) : les photos se posent sur la carte dessinée, qui reste dessous pour le jeu hors ligne. Chaque service impose sa mention, affichée sur la carte, à bord, en mode photo et sur l'image enregistrée ; un nouveau service s'ajoute à `SOURCES`, aux crédits et à `HOSTS` dans `electron/main.cjs`, après lecture de sa licence.
- Sons (`son.ts`, `ambiance.ts`) : tout passe par une des cinq voies réglables ; un nouveau fichier se déclare dans `tools/build_sons.py`, avec sa licence dans `credits.tsx` et le README. Une gare absente de `public/sons/voix` n'est pas annoncée : relancer le script après avoir changé une région.
- Touches (`touches.tsx`) : ne jamais tester une touche en dur, passer par `acte()`, et l'afficher avec `<K>` ou `ecrit(touche(…))`.
- Confort : tailles de texte en `calc(Npx*var(--texte))` (`tx()` sur la carte), couleurs de bon, moyen et mauvais par `etats()` ou `var(--bon)`, `var(--moyen)`, `var(--rouge)`.
- Une sauvegarde d'une version précédente doit toujours se rouvrir (`Sim.load`, `tests/donnees`).
- Publier : monter la version dans `package.json`, ajouter ses nouveautés dans `credits.tsx`, puis créer la version `vX.Y.Z` sur GitHub ; le workflow y joint les fichiers.
- Installateur (`build/installer.nsh`) : ses textes existent dans les six langues ; l'essai Windows se fait en anglais, langue de la machine, puis passe le jeu en français.
