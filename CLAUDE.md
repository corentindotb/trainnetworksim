# Grand Réseau

Jeu en français (interface, commentaires et messages de commit). Voir `README.md` pour l'organisation.

- Vérifier : `npx tsc --noEmit && npm test`. Lancer dans un navigateur : `npm run dev`.
- `src/core` ne doit jamais dépendre du DOM : les tests l'exécutent dans Node.
- Coordonnées en mètres locaux, x vers l'est, y vers le nord (`Projection` dans `geo.ts`).
- Après toute modification du réseau, passer par `Sim.changed()` : parcours et réservations y sont recalculés.
- Une voie unique se réserve d'un bloc jusqu'au prochain point de croisement (`Chain` dans `routing.ts`) ; c'est ce qui évite les interblocages.
- Un jour simulé vaut un mois dans les comptes (`MONTH`).
