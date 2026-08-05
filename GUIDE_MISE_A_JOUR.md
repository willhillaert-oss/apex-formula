# Guide général — application et futures mises à jour

## Principe

APEX FORMULA s’installe une seule fois. Chaque nouvelle Release GitHub contient
l’installateur complet ainsi que les fichiers différentiels utilisés par le
module de mise à jour. Une mise à jour remplace l’ancienne version de
l’application sans supprimer les sauvegardes, les réglages, les records ou les
livrées.

L’identifiant doit toujours rester :

```text
com.apexformula.game
```

Pour installer la V52.3 maintenant, suis
[MISE_A_JOUR_V52_3_GITKRAKEN.md](MISE_A_JOUR_V52_3_GITKRAKEN.md).

## Publier une future version

Exemple : passer de `0.52.3` à `0.52.4`.

1. Télécharge puis décompresse complètement le nouveau paquet.
2. Dans GitKraken, ouvre le dépôt local `APEX-FORMULA`.
3. Dans l’Explorateur Windows, ouvre la racine de ce dépôt.
4. Copie **le contenu** du dossier de la nouvelle version dans cette racine.
5. Accepte **Remplacer les fichiers dans la destination**.
6. Vérifie que `package.json` est directement à la racine du dépôt.
7. Dans GitKraken, clique sur **Stage all changes**.
8. Écris par exemple `Mise à jour APEX FORMULA 0.52.4`.
9. Clique sur **Commit changes**, puis sur **Push**.
10. Sur github.com, ouvre le dépôt puis l’onglet **Actions**.
11. Ouvre **Construire et publier APEX FORMULA**.
12. Clique sur **Run workflow**, saisis le même numéro, par exemple `0.52.4`, et confirme.
13. Attends que l’action soit verte et que la Release correspondante apparaisse.

Au démarrage suivant, l’application installée peut alors détecter la nouvelle
version. Le joueur choisit successivement :

1. **VÉRIFIER LES MISES À JOUR** ;
2. **TÉLÉCHARGER LA VERSION** ;
3. **REDÉMARRER ET INSTALLER**.

Il ne faut pas désinstaller la version précédente.

## Règles importantes

- utilise toujours un numéro supérieur au précédent ;
- garde le dépôt GitHub **Public** pour que l’application puisse lire les
  Releases sans jeton secret ;
- ne publie jamais deux fois le même numéro ;
- garde l’identifiant `com.apexformula.game` ;
- copie le contenu du paquet à la racine, jamais son dossier parent ;
- ne renomme pas `game-parts`, `manifest.json` ou le workflow GitHub ;
- ne supprime pas `latest.yml` ni les fichiers `.blockmap` d’une Release ;
- ne place jamais de jeton GitHub dans le projet ;
- ne copie jamais un dossier `.git` provenant d’un autre projet ;
- n’envoie pas le gros moteur reconstitué si le paquet demande uniquement les
  parties présentes dans `game-parts`.

Tant qu’aucun certificat de signature Windows n’est configuré, SmartScreen
peut indiquer « Éditeur inconnu » sur l’installateur généré par ton propre
dépôt. Une signature de code est l’amélioration à prévoir avant une diffusion
publique à grande échelle.

## Nouvelle icône et cache Windows

L’application contient l’affiche 2026 dans l’exécutable, l’installateur et les
raccourcis. Windows peut toutefois conserver quelques instants l’ancienne
icône « A » dans son cache. Si cela arrive après la mise à jour :

1. ferme complètement APEX FORMULA ;
2. supprime uniquement l’ancien raccourci du Bureau ;
3. ouvre le menu Démarrer et cherche `APEX FORMULA 2026` ;
4. crée un nouveau raccourci depuis cette application ;
5. si nécessaire, redémarre l’Explorateur Windows ou le PC.

Ne désinstalle pas le jeu uniquement pour rafraîchir une icône.

## Si npm est introuvable

GitKraken et GitHub Actions n’ont pas besoin de npm installé sur ton PC.
`LANCER_EN_LOCAL.bat` est seulement un outil de test facultatif. Pour ce test,
installe Node.js LTS avec npm. Pour produire l’application officielle, utilise
GitHub Actions.
