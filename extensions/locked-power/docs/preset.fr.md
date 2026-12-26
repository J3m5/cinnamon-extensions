# Préparation du preset Devkit pour Cinnamon

## Composants communs

Les dépôts Window Memory et Locked Power utilisent les mêmes outils de construction.
Un futur preset peut générer les éléments suivants.

- Le module TypeScript sans API Node dans `src`, la sortie IIFE de Vite+,
  les points d’entrée CJS et le paquet ZIP avec traduction gettext.
- Les tâches mise, les commandes Usage, les hooks hk, les contrôles de sources
  et la CI GitHub rejouée localement par Arbitre.
- Les contrôles tsrs, Knip, Vitest, fast-check, Stryker et la comparaison GIR.
- La gestion du cycle de vie local, avec marqueur de propriété et activation explicite.
- Le pilote de bureau temporaire de vitest-cinnamon.

## Paramètres et variations

| Paramètre | Valeur sur ce projet |
| --- | --- |
| Identifiant Cinnamon | `locked-power-suspend@local` |
| Nom du paquet | `cinnamon-locked-power` |
| Symbole global | `LockedPower` |
| Compatibilité | Cinnamon 6.8, Wayland |
| Paramètres propres | Aucun, lecture des préférences système |
| Effet externe simulé | Appel logind sur bus privé |

Conserver les règles métier, les API GI réellement utilisées, les signaux et les
simulations D-Bus dans le projet consommateur. Window Memory possède un schéma
et un historique de positions. Le correctif de veille n’a besoin d’aucun des deux.

## Pilote partagé

Le pilote `vitest-cinnamon` est une dépendance de développement du workspace.
Chaque scénario déclare ses fichiers et le contenu attendu de son archive.
Il utilise Bubblewrap et Mesa et vérifie le contenu des ZIP. Après une modification,
relancer `mise run test:nested` depuis la racine pour vérifier les deux extensions.
Le pilote ne figure pas dans les ZIP.

## Critères pour un futur générateur

Générer deux projets avec des identifiants distincts, avec et sans paramètres.
Contrôler le contenu du ZIP, les types, la CI hors ligne sur un worktree et la
désinstallation dans un bureau temporaire. Vérifier qu’aucun chemin personnel,
identifiant de l’autre projet ou accès au bus système réel ne subsiste.
