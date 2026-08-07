# Installer et publier APEX FORMULA V52.9

La V52 garde le même identifiant Windows que les versions précédentes. Elle
remplace donc l’application installée sans désinstallation et conserve les
sauvegardes, réglages, records, week-ends et livrées.

## 1. Remplacer le contenu du dépôt local

1. Décompresse entièrement `APEX_FORMULA_APPLICATION_V52.zip`.
2. Dans GitKraken, ouvre ton dépôt **APEX FORMULA**.
3. Clique sur **Open in File Explorer** pour afficher sa racine.
4. Ouvre le dossier V52 décompressé dans une deuxième fenêtre.
5. Dans la V52, fais `Ctrl+A`, puis copie **tout le contenu** dans la racine du
   dépôt local.
6. Choisis **Remplacer les fichiers dans la destination**.
7. Vérifie que `package.json`, `main.cjs`, `game`, `game-parts`, `patches`,
   `scripts`, `assets` et `.github` sont directement à la racine.

Ne copie pas le ZIP dans le dépôt et ne copie jamais `node_modules`.

## 2. Envoyer la V52.9 sur GitHub

1. Reviens dans GitKraken et attends la fin de l’analyse des fichiers.
2. Clique sur **Stage all changes**.
3. Saisis le message `APEX FORMULA V52.9 - Décors panoramiques 2D et mémoire graphique`.
4. Clique sur **Commit changes**.
5. Clique sur **Push**.

## 3. Construire l’application Windows

1. Ouvre ton dépôt sur GitHub.
2. Va dans **Actions**.
3. Ouvre **Construire et publier APEX FORMULA**.
4. Clique sur **Run workflow**.
5. Saisis exactement `0.52.9`.
6. Confirme et attends que toutes les étapes deviennent vertes.
7. La Release `v0.52.9` contiendra le nouvel installateur Windows.

Dans une ancienne version déjà installée, ouvre ensuite le système de mise à
jour, télécharge la V52 et choisis **Redémarrer et installer**. Il ne faut pas
désinstaller le jeu.

## Vérification locale facultative

Avec Node.js installé, ouvre un terminal à la racine du projet et exécute :

```text
npm ci
npm run sync:patches
npm run verify
npm run test:v52
npm run test:v52:gameplay
npm run test:v52:stability
npm run test:v52:final
npm run test:v52.4
npm run test:v52.5
npm run test:v52.6
npm run test:v52.7
npm run test:v52.8
npm run test:v52.9
```

Les derniers messages doivent confirmer le menu premium, les cinq circuits,
le gameplay/racecraft, la direction de course V52.4, la compétition V52.5, la
 garde de fiabilité V52.6, la récupération graphique V52.7, l’allègement mémoire
 V52.8 et les panoramas 2D V52.9, le feedback
ingénieur, le garage partagé et l’absence de moteur 3D parallèle.
