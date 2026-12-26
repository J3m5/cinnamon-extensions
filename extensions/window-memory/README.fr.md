# Window Memory

[English](README.md)

Statut expérimental. Licence [GPL-3.0-or-later](../../LICENSE).

Extension TypeScript pour Cinnamon 6.8 sous Wayland et XWayland. Déplacer une fenêtre
avec sa barre de titre, la fermer et la rouvrir. Window Memory conserve la taille demandée
par l’application et restaure sa position dans la zone utile de l’écran.

Depuis la [racine du dépôt](../../README.fr.md), ajouter `window-memory` aux tâches
propres à cette extension. Les chemins des fichiers ci-dessous sont relatifs à ce dossier.

## Installation depuis une release GitHub

Sur [GitHub Releases](https://github.com/J3m5/cinnamon-extensions/releases), choisir
`window-memory/vX.Y.Z`. Télécharger `window-memory-vX.Y.Z.zip` et `SHA256SUMS`
dans un dossier réservé à cette extension. Y exécuter `sha256sum -c SHA256SUMS`.
Désactiver et sauvegarder une ancienne installation avant remplacement.
Ne pas mélanger installation manuelle et installation depuis les sources.
Après vérification, extraire le ZIP dans `~/.local/share/cinnamon/extensions/`.
Ce dossier doit contenir `window-memory@j3m5/metadata.json`.
Pour le français, copier `locale/fr/LC_MESSAGES/window-memory@j3m5.mo` de l’extension
dans `~/.local/share/locale/fr/LC_MESSAGES/`. Activer l’extension dans Cinnamon.

La tâche `mise run release:prepare window-memory` produit le ZIP et sa somme SHA-256 sous
`dist/release/vX.Y.Z/`. Avant de créer le tag, lancer `mise run test:nested window-memory` sur Mint.
À réception du tag stable `window-memory/vX.Y.Z`, la CI vérifie les versions de `package.json`
et `resources/metadata.json` et prépare un brouillon GitHub. Vérifier les fichiers
joints avant publication manuelle.

Le test utilise deux écrans virtuels de 2560×1600 à 125 % et de 3840×2160 à 100 %.
Pour deux écrans de même nom, Window Memory utilise le connecteur si possible.
Après un changement de port, un nouveau déplacement peut être nécessaire.

## Utilisation

Dans les paramètres de Cinnamon, ouvrir **Extensions**, puis la configuration de
**Window Memory**. Le retour sur l’écran d’origine et la protection des fenêtres
supplémentaires sont activés par défaut. Les exclusions acceptent une liste de classes ou
d’identifiants d’instance séparés par des virgules.

- L’extension observe les changements de cadre et de mosaïque. À l’ouverture,
  elle attend deux mesures stables. Une manipulation manuelle annule la restauration.
- Les fenêtres libres gardent leur taille. Cinnamon restaure les moitiés et les
  quarts via `Meta.Display.push_tile`. Si la place est occupée ou l’écran cible
  indisponible, la mosaïque est ignorée. Les fenêtres libres utilisent alors l’écran courant.
- Privilégier une classe stable par profil. Pour les classes explicitement autorisées,
  une seule place récemment libérée peut être reprise pendant 30 secondes dans la même
  session. Cette règle ne permet pas de reconnaître le profil. La liste est vide par
  défaut et les diagnostics sont désactivés.
- L’activation observe les fenêtres ouvertes sans les déplacer. Les dialogues, le plein
  écran et les fenêtres maximisées hors mosaïque sont exclus.
- La première écriture après migration d’un tableau sauvegarde `positions.v1.json`.
  Pour revenir à la version précédente, désactiver l’extension, conserver une copie
  du nouveau fichier et restaurer cette sauvegarde sous le nom `positions.json`.
- Les 256 dernières entrées sont dans
  `$XDG_STATE_HOME/window-memory@j3m5/positions.json`, par défaut sous `~/.local/state`.
  Désactiver l’extension avant de modifier ce fichier ou de le renommer pour repartir de zéro.

## Développement

Prérequis locaux sous Mint, mise, Git, Python système avec PyGObject, CJS et gettext.
Après revue des configurations, lancer ces commandes depuis la racine du dépôt.

```bash
mise trust
mise install --locked
mise run install
mise run quality:project
mise run package window-memory
```

Le paquet `dist/window-memory@j3m5.zip` contient le code, les métadonnées, les réglages
et la traduction française. Le code de l’extension utilise des types locaux propres à
Muffin et Cinnamon. Node sert au développement. Le contrôle par défaut utilise tsrs.
Pour comparer avec TypeScript, exécuter `mise exec -- pnpm run typecheck:tsc`.

| Tâche mise | Effet |
| --- | --- |
| `dev` | Reconstruire sans recharger la session graphique |
| `test:unit` | Tester les calculs, les données et le contrat de lint |
| `test:cjs` | Contrôler le paquet et les fonctions publiques dans CJS |
| `test:integration` | Simuler Muffin avec les vraies lectures et écritures Gio dans un dossier temporaire |
| `test:live` | Ouvrir des fenêtres GTK de test sur une installation active sans historique |
| `extension:install` puis `extension:enable` | Installer puis activer pour le compte courant |
| `extension:reload` | Reconstruire, tester et réactiver |
| `extension:status`, `extension:logs` | Vérifier le chargement et consulter les journaux |
| `extension:disable`, `extension:uninstall` | Désactiver ou retirer les fichiers en gardant les positions |
| `deps:check`, `deps:update` | Vérifier ou mettre à jour les outils, paquets npm et actions GitHub |

Le test en session nécessite GTK 3, XWayland et la méthode Eval de Cinnamon. Il crée
des données temporaires de position puis réactive l’extension. Le test vérifie la
restauration et la taille. Il ne reproduit pas une manipulation physique de la souris.

## Contrôles Git et CI locale

Sous Git 2.54 ou supérieur, `mise run hooks:install` configure les hooks locaux de hk.
La commande `mise run hooks:uninstall` les retire. hk vérifie les fichiers indexés
avant commit et transmet les références sortantes à `ci:push` avant envoi.

Le hook de pré-commit signale les erreurs sans modifier les fichiers.
Pour corriger le Markdown, l’orthographe et les workflows GitHub, lancer
`mise run fix:files`. Cette tâche exécute `hk fix --safe --no-stage` sur les
fichiers modifiés. Vérifier les changements avant de les indexer. La commande
`mise run fix` applique aussi les corrections Vite+.

- `mise run ci:local` teste une copie temporaire des fichiers de travail, y compris
  les modifications locales et les fichiers non suivis que Git n’ignore pas.
- `mise run ci:local --ref HEAD` teste ce commit dans un worktree Git détaché.
  Le hook utilise ce mode une fois par commit de tête distinct, ignore les suppressions
  et retire chaque worktree même en cas d’échec.

Arbitre exécute [le workflow GitHub](../../.github/workflows/ci.yml) dans une copie
temporaire sans réseau. Lancer `mise run install` pour alimenter le magasin
et le cache de pnpm. Le lanceur vérifie le verrou original hors ligne et exige des
manifestes et verrous identiques. Dans le bac à sable, pnpm utilise ce verrou vérifié
pour installer les paquets depuis le magasin en lecture seule.

Arbitre et GitHub exécutent `pnpm run check` (Vite+, tsrs, couverture, Knip et compilation) et
créent le paquet. Arbitre utilise `CINNAMON_LOCAL` pour remplacer la préparation du runner GitHub
par les outils locaux et ajouter les tests CJS et les contrats Cinnamon. Lancer
`mise run test:nested window-memory` séparément pour le test graphique.

## Vérifier la compatibilité Cinnamon

| Tâche mise | Portée |
| --- | --- |
| `test:properties` | 4 000 cas fast-check reproductibles sur la géométrie |
| `test:contracts` | Méthodes, signaux et modes de mosaïque des typelibs Meta-0 et Cinnamon-0.1 |
| `test:nested` | Session Cinnamon Wayland privée, sous Xvfb et D-Bus |
| `types:gir` | Vérification du code et des signatures de Muffin avec tsrs et tsc |
| `test:mutation` | Analyse Stryker du moteur de géométrie et de l’historique |

La CI locale inclut les propriétés et les contrats. Les propriétés utilisent une graine fixe.
Un échec de fast-check indique la graine et le chemin du cas minimal. Les typelibs installées,
chargées avec PyGObject, servent de référence pour le nombre, le sens et le type des arguments.
Les sorties de certaines méthodes natives deviennent des valeurs de retour dans CJS.

### Test graphique isolé

Prévoir Bubblewrap avec espaces de noms utilisateur, Mesa,
Xvfb, xauth, XWayland, dbus-run-session, GTK 3 et Cinnamon avec support Wayland imbriqué.
Vitest installe le contenu du ZIP sans accès au réseau ni au bus système de l’hôte.
Le test crée ses propres répertoires utilisateur, paramètres, écran virtuel et bus de session.
Il lance deux clients GTK, déplace leurs fenêtres et teste les deux quarts inférieurs
dans ce bureau privé. Après désactivation et réactivation de l’extension, il rouvre les deux
clients et compare identité, écran, position et dimensions. Aucun historique réel requis.
Cette simulation logicielle ne teste pas le pointeur physique ni le rendu multi-GPU.

### Maintenance des dépendances

Lancer `mise run --continue-on-error deps:check` pour voir toutes les mises à jour.
La commande `mise run deps:update` applique aussi les versions majeures.
Examiner les changements et lancer `mise run quality:project` avant tout commit.
Pour cibler un outil, ajouter `:mise`, `:pnpm` ou `:actions` à chaque tâche.

- mise vérifie les outils du projet et synchronise les versions de Node dans la CI
  et de pnpm dans package.json lors des mises à jour.
- Taze vérifie les paquets de développement et attend 24 h avant leur mise à jour.
- Arbitre conserve chaque SHA en entier et les versions en commentaire.

La tâche `mise run audit` combine `audit:secrets` (Betterleaks sur les fichiers
du projet) et `audit:dependencies` (OSV-Scanner sur pnpm-lock.yaml).
Le hook de pré-commit vérifie les fichiers indexés en local. Les contrôles réseau
restent séparés des hooks. Le [workflow de maintenance](../../.github/workflows/maintenance.yml)
s’exécute le lundi à 07 h 27 UTC ou sur demande. Il signale les alertes par un
échec et ne modifie aucun fichier du dépôt.

### Outils de développement

Stryker et ts-for-gir font partie des dépendances de développement gérées par pnpm.
Le lockfile fixe les versions. TypeDoc utilise TypeScript 6.0.3 dans le sous-arbre de
ts-for-gir uniquement. Le projet utilise TypeScript 7.1.2 et tsrs.
Les deux tâches restent hors du pre-push. Seule la génération GIR télécharge des paquets
APT après installation des outils.

- `types:gir` télécharge et extrait les archives de développement via APT, sans installation.
  Le paquet libmuffin-dev doit être disponible à la version des typelibs locales.
  Les déclarations produites par ts-for-gir sont sous `dist/gir/`. La comparaison cible les
  méthodes utilisées par l’extension. Les types générés pour GJS ne remplacent pas nos
  interfaces CJS, notamment pour les valeurs nulles et les API JavaScript de Cinnamon.
- `test:mutation` exécute les tests de position et d’historique sur une copie de travail.
  Consulter `dist/mutation.json` pour identifier les mutations survivantes. Le score concerne
  les modules de `src/core/`, dont le décodage des sorties DisplayConfig.

### Python et Cinnamon

Les tâches mise qui utilisent PyGObject lancent `/usr/bin/python3`. Mint fournit le
module natif `gi` pour cet interpréteur avec le paquet `python3-gi`. Pour vérifier
cette dépendance, lancer `mise run test:contracts`. Le script GIR utilise uniquement la
bibliothèque standard Python et fonctionne avec le Python actif de mise.

## CI sur GitHub

Les push sur `main` et les pull requests déclenchent les contrôles TypeScript, les tests
avec couverture et la construction du paquet sous Ubuntu. Les tests qui utilisent
CJS, Muffin et le bureau imbriqué restent à exécuter localement sous Mint.
