# Guide général — application et futures mises à jour

## Fonctionnement

APEX FORMULA est installé une seule fois. Chaque nouvelle Release GitHub
contient l’installateur et les fichiers différentiels utilisés par le module de
mise à jour. Les sauvegardes restent dans le profil Windows.

Le jeu fonctionne hors ligne. Internet sert seulement à vérifier et télécharger
une nouvelle version.

Pour installer la V45 maintenant, suis
[MISE_A_JOUR_V45_GITKRAKEN.md](MISE_A_JOUR_V45_GITKRAKEN.md).

## Publier une prochaine version

Exemple : passer de `0.45.0` à `0.46.0`.

1. Remplace les fichiers de ton dépôt local par ceux du nouveau paquet.
2. Dans GitKraken, fais **Stage all changes**.
3. Crée le commit `Mise à jour APEX FORMULA 0.46.0`.
4. Fais **Push**.
5. Sur GitHub, ouvre **Actions**.
6. Lance **Construire et publier APEX FORMULA** avec `0.46.0`.
7. Attends que l’action soit verte.

Au démarrage suivant, l’application installée détecte `0.46.0`. Le joueur
clique sur :

1. **VÉRIFIER LES MISES À JOUR** ;
2. **TÉLÉCHARGER LA VERSION** ;
3. **REDÉMARRER ET INSTALLER**.

## Règles importantes

- Utilise toujours un numéro supérieur au précédent.
- Ne republie jamais deux fois le même numéro.
- Garde l’identifiant `com.apexformula.game`.
- Ne renomme pas `game-parts`, `manifest.json` ou le workflow GitHub.
- Ne supprime pas `latest.yml` ni les fichiers `.blockmap` des Releases.
- Ne place jamais de jeton GitHub dans le projet.
- Copie le contenu du paquet à la racine du dépôt, jamais dans un sous-dossier.
- Ne copie jamais un dossier `.git` provenant d’un autre projet.

## Si npm est introuvable

GitKraken et GitHub Actions n’ont pas besoin de npm installé sur ton PC.
`LANCER_EN_LOCAL.bat` est uniquement un outil de test facultatif. Pour ce test
local, installe Node.js LTS avec npm. Pour fabriquer l’application officielle,
utilise GitHub Actions.
