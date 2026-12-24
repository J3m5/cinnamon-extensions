# Veille au verrouillage

Prototype local pour Cinnamon 6.8 sous Wayland. Aucun service supplémentaire.
Le dossier de développement est indépendant du répertoire des extensions actives.

Cinnamon associe XF86PowerOff et Ctrl+Alt+Fin à la même action, réservée au
bureau normal. Pendant le verrouillage, cette extension sépare temporairement
XF86PowerOff. Elle vérifie que le réglage du bouton vaut toujours `suspend`,
que les raccourcis sont autorisés et que le bureau est verrouillé. Elle demande
alors la veille à logind par Suspend(false), sans demande interactive. Deux
événements à moins de 1,5 seconde d’intervalle ne génèrent qu’une demande.

La désactivation et le signal de déverrouillage rétablissent les raccourcis
depuis les préférences Cinnamon. Aucun réglage système ou raccourci persistant
n’est modifié. Le gestionnaire interne de Cinnamon peut changer après une mise
à jour. Vérifier la compatibilité avant utilisation sur une autre version.

## Test isolé

Depuis ce dossier, lancer `/usr/bin/python3 test.py`. Le script utilise les
outils de test du projet voisin `../window-memory/scripts`, Xvfb et un bus
D-Bus privé. La copie de test remplace la demande de veille par un compteur.
Le bureau virtuel est verrouillé. Le test invoque le gestionnaire du raccourci
dans le mode verrouillé puis simule le mode de saisie du mot de passe.
Il vérifie le filtrage de Ctrl+Alt+Fin, les doublons, le refus d’une action
autre que la veille et la restauration des raccourcis à la désactivation.

Le bouton physique, la veille effective, le réveil et le retour après
authentification restent à vérifier sur la machine avec accord préalable.
