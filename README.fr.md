# Extensions Cinnamon

Deux extensions pour Cinnamon 6.8 sous Linux Mint, avec des versions indépendantes.
[English](README.md) · [Licence GPL-3.0-or-later](LICENSE)

- [Window Memory](extensions/window-memory/README.fr.md) restaure la position
  des fenêtres et les tuiles natives sous Wayland et XWayland.
- [Locked Power](extensions/locked-power/README.fr.md) permet au bouton physique
  de demander la veille depuis une session Wayland verrouillée.

## Installation

Chaque guide explique comment utiliser son ZIP et vérifier sa somme SHA-256.
Les installations existantes conservent leurs identifiants, réglages et positions.
Pour compiler depuis les sources, prévoir mise, Python système avec PyGObject,
CJS et gettext. Après revue des fichiers, lancer à la racine du dépôt.

```sh
mise trust
mise install --locked
mise run install
mise run package window-memory
mise run extension:install window-memory
mise run extension:enable window-memory
```

Remplacer `window-memory` par `locked-power` pour la seconde extension.
Pour mettre à jour une installation active gérée par le projet, utiliser
`mise run extension:reload window-memory`. Les actions sur le bureau exigent
le nom de l’extension.

## Développement

Le workspace pnpm, les verrous, les hooks hk et la CI sont communs.
Les tâches `build`, `test`, `package`, `test:native`, `test:nested` et `release:prepare`
ciblent les deux extensions par défaut. Ajouter un nom pour en sélectionner une.

```sh
mise run quality:project
mise run test:native window-memory
mise run test:nested locked-power
mise run ci:local
mise run ci:local --ref HEAD
```

pnpm installe les [deux paquets de la préversion v0.3.0-rc.2][rc]
depuis GitHub Releases sans jeton et vérifie leurs empreintes. Le plugin
`vite-plugin-cinnamon` compile les extensions avec `vp build`. Les outils
de test restent hors des ZIP.

La tâche `test:native` exécute les tests TypeScript dans un bureau Cinnamon
privé par fichier. Conserver Vite+ 1.12.0 pour les API internes de Vitest 5.1.2.
La tâche `test:nested` lance ces tests puis vérifie l’installateur Python
dans un autre bureau privé. Ce scénario compare les fichiers installés
au ZIP, recharge l’extension et vérifie que la désinstallation rétablit la
liste des extensions actives et retire la traduction. Les écrans et les bus
restent isolés sous Bubblewrap.

Les contrôles avant push
utilisent Arbitre hors ligne et vérifient les commits sortants, les contrats
natifs et les tests CJS. Voir les [prérequis](README.md#development).

## Versions

Chaque extension conserve son numéro dans son propre `package.json` et dans
`resources/metadata.json`. Vérifier le ZIP avec `mise run release:prepare` et
l’ensemble des tests graphiques avec `mise run test:nested`.
Seul un tag de la forme
`window-memory/vX.Y.Z` ou `locked-power/vX.Y.Z` prépare un brouillon GitHub
pour l’extension concernée. La publication finale reste manuelle.

[rc]: https://github.com/J3m5/vitest-cinnamon/releases/tag/v0.3.0-rc.2
