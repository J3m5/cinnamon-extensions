# Window Memory

[English](README.md)

Statut expérimental. Licence [GPL-3.0-or-later](LICENSE).

Extension TypeScript pour Cinnamon 6.8 sous Wayland et XWayland. Déplacer une fenêtre
avec sa barre de titre, la fermer et la rouvrir. Window Memory conserve la taille demandée
par l’application et restaure sa position dans la zone utile de l’écran.

## Utilisation

Dans les paramètres de Cinnamon, ouvrir **Extensions**, puis la configuration de
**Window Memory**. Le retour sur l’écran d’origine et la protection des fenêtres
supplémentaires sont activés par défaut. Les exclusions acceptent une liste de classes ou
d’identifiants d’instance séparés par des virgules.

- La position est enregistrée en fin de manipulation interactive signalée par Muffin.
  Un déplacement effectué par un programme ou certains raccourcis peut ne pas être détecté.
- Une entrée par paire classe et instance. Si plusieurs fenêtres ont la même identité,
  la dernière position enregistrée gagne. La restauration des doublons est ignorée par défaut.
- Les fenêtres ouvertes avant activation, les dialogues, les fenêtres maximisées et le plein
  écran ne sont pas repositionnés. Un écran absent ou ambigu entraîne un repli sur l’écran
  courant à la prochaine ouverture. Reconnecter un écran ne déplace aucune fenêtre ouverte.
- Les coordonnées sont des pixels logiques relatifs à la zone utile. Les écrans sont reconnus
  par le nom communiqué par Muffin. Les titres de fenêtres ne sont pas conservés.
- Les 256 dernières entrées sont dans
  `$XDG_STATE_HOME/window-memory@j3m5/positions.json`, par défaut sous `~/.local/state`.
  Désactiver l’extension avant de modifier ce fichier ou de le renommer pour repartir de zéro.

## Développement

Prérequis locaux sous Mint, mise, Git, Python système avec PyGObject, CJS et gettext.
Après revue des configurations, lancer ces commandes depuis le projet.

```bash
mise trust
mise install --locked
mise run install
mise run quality:project
mise run package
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

Arbitre exécute [le workflow GitHub](.github/workflows/ci.yml) dans une copie
temporaire sans réseau. Lancer `mise run install` pour alimenter le magasin
et le cache de pnpm. Le lanceur vérifie le verrou original hors ligne et exige des
manifestes et verrous identiques. Dans le bac à sable, pnpm utilise ce verrou vérifié
pour installer les paquets depuis le magasin en lecture seule.

Arbitre et GitHub exécutent `pnpm run check` (Vite+, tsrs, couverture, Knip
et compilation) et créent le paquet. Arbitre utilise `WM_LOCAL` pour remplacer
la préparation du runner GitHub par les outils locaux et ajouter les tests CJS
et les contrats Cinnamon. Lancer `mise run test:nested` séparément pour le test graphique.

## Vérifier la compatibilité Cinnamon

| Tâche mise | Portée |
| --- | --- |
| `test:properties` | 4 000 cas fast-check reproductibles sur la géométrie |
| `test:contracts` | 16 méthodes et 3 signaux des typelibs Meta-0 et Cinnamon-0.1 |
| `test:nested` | Session Cinnamon Wayland privée, sous Xvfb et D-Bus |
| `types:gir` | Génération expérimentale des types de Muffin et comparaison par tsrs |
| `test:mutation` | Analyse Stryker du moteur de géométrie et de l’historique |

La CI locale inclut les propriétés et les contrats. Les propriétés utilisent une graine fixe.
Un échec de fast-check indique la graine et le chemin du cas minimal. Les typelibs installées,
chargées avec PyGObject, servent de référence pour le nombre, le sens et le type des arguments.
Les sorties de certaines méthodes natives deviennent des valeurs de retour dans CJS.

### Test graphique isolé

Prévoir Xvfb, xauth, XWayland, dbus-run-session, GTK 3 et Cinnamon avec support Wayland imbriqué.
Le test crée ses propres répertoires utilisateur, paramètres, écran virtuel et bus de session.
Il lance deux clients GTK, déplace leurs fenêtres et émet le signal de fin de manipulation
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
restent séparés des hooks. Le [workflow de maintenance](.github/workflows/maintenance.yml)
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
  uniquement les deux fichiers de `src/core/`.

### Python et Cinnamon

Les tâches mise qui utilisent PyGObject lancent `/usr/bin/python3`. Mint fournit le
module natif `gi` pour cet interpréteur avec le paquet `python3-gi`. Pour vérifier
cette dépendance, lancer `mise run test:contracts`. Le script GIR utilise uniquement la
bibliothèque standard Python et fonctionne avec le Python actif de mise.

## CI sur GitHub

Les push sur `main` et les pull requests déclenchent les contrôles TypeScript, les tests
avec couverture et la construction du paquet sous Ubuntu. Les tests qui utilisent
CJS, Muffin et le bureau imbriqué restent à exécuter localement sous Mint.
