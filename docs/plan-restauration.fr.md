# Restaurer les fenêtres après le redémarrage d’une application

Plan proposé le 23 décembre 2026 pour Window Memory, à partir de `d79b604`.
La version locale 0.2.0 utilise `Meta.Display.push_tile`. Les tests CJS couvrent
la sélection et le refus des emplacements. Cinnamon imbriqué vérifie les quarts
inférieurs sous Wayland et XWayland. La validation sur deux écrans physiques reste à faire.

## Scénario de référence

Deux fenêtres de la même application occupent les quarts inférieurs d’un écran externe.
L’une se ferme pour une mise à jour. Le pointeur passe sur l’écran intégré avant la réouverture.
La fenêtre qui revient doit retrouver le quart libéré, sans déplacer l’autre ni prendre le focus
de force. La position du pointeur ne doit pas servir à identifier le profil.

Sur Cinnamon 6.8.7 et Muffin 6.8.9, les deux fenêtres observées ont la même classe, la même
instance et le même identifiant de bureau. Le rôle et les identifiants GTK, de démarrage et
de bac à sable ne les distinguent pas. Les quarts inférieurs portent les modes `LLC` et `LRC`.
Tous deux ont renvoyé `get_maximized() == 2`. Le fichier de positions ne contenait aucune
entrée pour cette application.

Dans la version 0.1.0, le filtrage écarte ces deux fenêtres dès la sauvegarde. La restauration
exige une entrée et la protection des doublons exclut une seconde fenêtre de même identité.
L’enregistrement dépend de `grab-op-end`. Une seule tentative a lieu 180 ms après le signal
`map`. Rien ne démontre que ce délai soit en cause dans cet incident.

## Étape 1 — Reproduire et vérifier les capacités de Muffin

- [x] Ajouter un test de régression dans `scripts/placement.cjs` avec deux fenêtres de même
  identité, deux quarts distincts, une fermeture et une réouverture sur le mauvais écran.
  Vérifier la défaillance de la version actuelle avant de modifier le moteur.
- [x] Étendre `scripts/contracts.py` et `src/types/cinnamon.d.ts` avec les méthodes, signaux
  et propriétés réellement utilisés. Contrôler aussi les droits d’écriture de `tile-mode`.
- [ ] Dans la session imbriquée, observer l’ordre des événements de déplacement au clavier,
  d’ancrage, de fermeture et de réouverture. Vérifier quand le cadre et le moniteur sont fiables.
  Le test actuel simule la fin du geste. Ajouter une interaction réelle ou virtuelle si possible.
- [x] Chercher une API publique pour réappliquer le mode sur la fenêtre cible. La propriété
  `tile-mode` est en lecture seule et les méthodes `tile` et `push_tile` sont absentes de
  `Meta.Window` sur la machine testée. Valider le résultat en relisant le mode après stabilisation.

**Décision avant développement.** Si l’ancrage natif est indisponible, tester le placement
géométrique via `move_to_monitor` puis `move_resize_frame` pour les fenêtres redimensionnables.
Ce repli ne garantit ni l’état natif de mosaïque ni les interactions entre tuiles. Le proposer
explicitement dans les paramètres. Ne pas injecter de raccourcis globaux sur le bureau réel.

## Étape 2 — Capturer un état fiable et conserver les positions existantes

- [x] Dans `src/core/state.ts`, introduire un format versionné. Stocker l’identité, un identifiant
  d’emplacement, le moniteur, le mode et un rectangle relatif à la zone utile. Conserver les
  coordonnées logiques des fenêtres libres et la taille choisie par l’application.
- [x] Lire l’ancien tableau comme des positions libres. Tester la migration sur une copie.
  Conserver une sauvegarde avant la première conversion, garder la limite de 256 entrées et
  préserver un fichier illisible ou de version inconnue sans l’écraser.
- [x] À l’activation, observer les fenêtres existantes sans les déplacer. Associer les positions
  déjà occupées aux fenêtres visibles. Ne pas écraser une position antérieure par le centrage
  initial d’une nouvelle fenêtre.
- [x] Distinguer une tuile, une maximisation partielle sans tuile et une maximisation complète.
  Évaluer le mode avant le masque de maximisation. Garder les exclusions, le plein écran,
  les dialogues et les fenêtres transitoires hors restauration.
- [x] Suivre `position-changed`, `size-changed`, `monitor-changed`, `notify::tile-mode` et
  `grab-op-end` selon les résultats de l’étape 1. Regrouper les événements et ignorer ceux
  que la restauration provoque. Conserver le dernier état fiable en mémoire, le persister
  après stabilisation et le finaliser à `unmanaging`. À `unmanaged`, libérer la réservation et
  annuler les rappels. Ne pas dépendre exclusivement du signal de fermeture.
- [ ] À la désactivation, déconnecter les signaux et annuler les temporisateurs. Vérifier
  qu’une déconnexion d’écran, une fermeture de session ou une géométrie transitoire ne remplace
  pas les données utiles.

## Étape 3 — Choisir un emplacement sans confondre deux profils

1. Préférer un identifiant stable fourni par le système si sa stabilité est vérifiée après
   relance. Ne conserver ni titre, ni PID, ni chemin de profil, ni ligne de commande.
2. Conserver `skip-duplicates` actif par défaut. Ajouter un réglage explicite par application
   pour autoriser la reprise d’un emplacement libéré par une fenêtre de même identité.
3. Quand ce réglage est actif, ne reprendre qu’un emplacement récemment libéré, unique,
   disponible et compatible avec la configuration des écrans. Déterminer la durée de reprise
   à partir des essais. Réserver la place avant tout déplacement et vérifier à nouveau
   qu’elle est libre au moment d’agir.
4. Si les deux profils se ferment ensemble, si une autre fenêtre occupe la place ou si
   plusieurs emplacements conviennent, conserver le placement de Cinnamon. Une troisième
   fenêtre ordinaire ne doit pas voler une place occupée. Une nouvelle fenêtre indiscernable
   ouverte juste après la fermeture reste un risque à documenter.
5. Pour une attribution permanente par profil, tester séparément des identifiants de lancement
   distincts sur Wayland et XWayland. Vérifier ce que Cinnamon reçoit réellement. Ne pas
   modifier les lanceurs personnels dans le cadre du correctif générique.

## Étape 4 — Restaurer une fois et rendre le résultat observable

- [x] Remplacer le délai unique par une attente bornée de l’identité, du moniteur et du cadre
  valides. Annuler si l’utilisateur agit, si la fenêtre disparaît ou si l’extension est désactivée.
- [ ] Respecter le réglage de retour au moniteur d’origine. Si l’écran manque ou si son nom
  est ambigu, rester sur l’écran courant sans effacer la cible sauvegardée. Recalculer les
  coordonnées avec la zone utile actuelle. Ne jamais redimensionner une fenêtre libre.
- [ ] Vérifier le cadre final et le mode réel. Distinguer dans un diagnostic facultatif une
  restauration native, un repli géométrique et un refus motivé. Aucun titre ni identifiant de
  compte dans les journaux. Ne pas lutter en boucle contre un repositionnement de l’application.
- [x] Mettre à jour les paramètres, les traductions et les deux README. Préciser les limites
  observées, la procédure de retour à l’ancien fichier et les options activées par défaut.

## Critères de livraison

| Essai | Résultat requis |
| --- | --- |
| Deux quarts, reprise autorisée, une seule relance | Le quart libéré est repris. L’autre fenêtre reste intacte. |
| Même essai, protection par défaut | Aucune seconde fenêtre déplacée de force. |
| Deux relances simultanées ou emplacement occupé | Aucune attribution arbitraire, aucune double réservation. |
| Déplacement clavier ou souris puis fermeture immédiate | Dernier placement volontaire conservé, y compris après rechargement. |
| Application lente ou intervention manuelle | Au plus une restauration, jamais après une manipulation utilisateur. |
| Ancien historique, fichier corrompu ou version inconnue | Migration réversible ou conservation intacte. |
| Écran absent puis reconnecté, échelles 125 % et 100 % | Aucun placement hors zone ni déplacement des fenêtres déjà ouvertes. |
| Restauration géométrique uniquement | Ne jamais annoncer un ancrage natif si le mode ne le confirme pas. |

Tester les règles de sélection et la géométrie avec Vitest et fast-check, les signaux avec CJS,
puis Wayland et XWayland dans la session imbriquée. La validation finale sur deux écrans doit
inclure un vrai redémarrage applicatif avec accord de l’utilisateur. Le test imbriqué actuel
ne démontre pas à lui seul ce scénario.

```sh
mise run quality:project
mise run test:contracts
mise run test:integration
mise run test:nested
mise run test:mutation
mise run ci:local
```

Ne publier une nouvelle version qu’après avoir documenté séparément la reprise de position,
la reprise par profil et le niveau de prise en charge de la mosaïque native.
