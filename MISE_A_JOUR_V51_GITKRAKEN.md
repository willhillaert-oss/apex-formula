# Installer et publier APEX FORMULA V51

La V51 utilise le même identifiant d’application que les versions précédentes.
Elle remplace donc l’ancienne version sans désinstallation et conserve les
sauvegardes, réglages, records et livrées.

## Mettre les fichiers dans le dépôt

1. Décompresse entièrement `APEX_FORMULA_APPLICATION_V51.zip`.
2. Ouvre ton dépôt APEX FORMULA dans GitKraken.
3. Ouvre le dossier local du dépôt dans l’Explorateur Windows.
4. Dans le dossier V51 décompressé, fais `Ctrl+A`, puis copie **tout son
   contenu** dans la racine du dépôt.
5. Accepte **Remplacer les fichiers dans la destination**.
6. Vérifie que `package.json`, `main.cjs`, `game`, `game-parts`, `patches`,
   `scripts`, `assets` et `.github` sont directement à la racine.
7. Ne copie pas le ZIP lui-même et ne copie pas `node_modules`.

Le plus gros fichier du projet est le modèle Zandvoort compressé, environ
82,7 Mo : il reste sous la limite GitHub de 100 Mio par fichier.

## Envoyer et construire la mise à jour

1. Dans GitKraken, clique sur **Stage all changes**.
2. Crée le commit `APEX FORMULA V51 - Zandvoort`.
3. Clique sur **Push**.
4. Sur GitHub, ouvre **Actions** puis **Construire et publier APEX FORMULA**.
5. Clique sur **Run workflow**.
6. Saisis exactement `0.51.0`, puis confirme.
7. Attends le résultat vert et la Release `v0.51.0`.

Dans l’application déjà installée, utilise ensuite **Vérifier les mises à
jour**, **Télécharger**, puis **Redémarrer et installer**. Il ne faut pas
désinstaller la version précédente.

## Vérification locale facultative

Avec Node.js installé, ouvre un terminal dans le dossier du jeu et exécute :

```text
npm ci
npm run sync:patches
npm run verify
npm run test:v51
```

Le dernier message doit confirmer cinq circuits et Zandvoort valide.
