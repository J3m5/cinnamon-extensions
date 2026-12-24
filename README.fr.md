# Mise en veille par le bouton d’alimentation

Extension expérimentale pour Cinnamon 6.8 sous Wayland. Le bouton physique et
Ctrl+Alt+Fin partagent normalement une action réservée au bureau déverrouillé.

À la réception du signal de verrouillage, l’extension sépare temporairement
`XF86PowerOff` si le bouton est réglé sur la veille. Elle vérifie le verrouillage,
le mode courant, l’autorisation des raccourcis et l’action configurée avant chaque
demande. Elle appelle `Suspend(false)` sur logind sans authentification interactive.
Les événements répétés pendant 1,5 seconde sont ignorés. Ctrl+Alt+Fin reste filtré.
Le déverrouillage ou la désactivation restaure les raccourcis de Cinnamon.

## Développement

Voir les [prérequis et commandes](README.md). Le projet reprend les conventions
de Window Memory. Le [plan de mutualisation](docs/preset.fr.md) détaille les choix.

| Tâche mise | Rôle |
| --- | --- |
| `install`, `hooks:install` | Dépendances pnpm figées et hooks Git locaux |
| `dev`, `build` | Compilation automatique ou ponctuelle sans rechargement du bureau |
| `quality:edit`, `quality:staged`, `quality:project` | Fichiers modifiés, index ou projet complet |
| `test:unit`, `test:properties`, `coverage` | Vitest, fast-check et couverture du cœur |
| `test:mutation`, `types:gir` | Stryker et comparaison des signatures Muffin avec ts-for-gir |
| `test:contracts`, `test:integration` | Typelibs système et cycle de vie sous CJS |
| `package` | Archive ZIP avec métadonnées et traduction française |
| `test:nested` | Paquet compilé dans Cinnamon jetable avec clavier virtuel |
| `ci:local`, `ci:local --ref HEAD` | Workflow Arbitre sur les fichiers actuels ou le commit |
| `deps:check`, `deps:update`, `audit` | Versions des outils, paquets et actions, analyse de sécurité |

Le test imbriqué utilise un bus privé et un faux logind. Le bureau virtuel est
verrouillé, puis le mode de saisie du mot de passe est simulé. Le clavier Clutter
produit les événements du bouton. Les assertions portent sur les appels D-Bus et
le retour aux raccourcis initiaux. Le scénario attend la fin de la transition de
verrouillage. Un appui pendant cette transition peut être perdu.
Le test ne valide ni le bouton physique, ni la veille effective, ni la reprise.

## Gestion de l’extension

La construction et les tests ne modifient pas le bureau courant. Les tâches
`extension:install` et `extension:enable` sont distinctes. La tâche
`extension:reload` active la nouvelle version. Pour revenir en arrière,
utiliser `extension:disable` puis `extension:uninstall`. Le gestionnaire refuse
d’écraser une installation externe. Vérifier `extension:status` et `extension:logs`
en cas de problème. L’API interne de Cinnamon peut évoluer à chaque version.
