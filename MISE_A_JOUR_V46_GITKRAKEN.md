# Installer la mise à jour V46 avec GitKraken

Cette mise à jour remplace les fichiers du dépôt. Elle ne désinstalle pas le
jeu et ne supprime pas les sauvegardes, les records ou les livrées.

## 1. Préparer les dossiers

1. Décompresse complètement le ZIP V46.
2. Dans GitKraken, ouvre ton dépôt `APEX-FORMULA`.
3. Ouvre ce dépôt dans l’Explorateur de fichiers.
4. Vérifie que tu vois directement `package.json`, `main.cjs`, `preload.cjs`,
   `game-parts`, `assets` et `.github`.

## 2. Remplacer la V45 par la V46

1. Ouvre le dossier décompressé `APEX_FORMULA_APPLICATION_V46`.
2. Fais `Ctrl+A`, puis `Ctrl+C`.
3. Reviens à la racine du dépôt local ouvert par GitKraken.
4. Fais `Ctrl+V`.
5. Choisis **Remplacer les fichiers dans la destination**.

Copie le contenu du dossier V46, pas le dossier lui-même. Le fichier
`package.json` doit rester à la racine du dépôt.

## 3. Envoyer la mise à jour

1. Reviens dans GitKraken.
2. Clique sur **Stage all changes**.
3. Écris : `Mise à jour APEX FORMULA 0.46.0`.
4. Clique sur **Commit changes**.
5. Clique sur **Push**.

## 4. Construire l’application Windows

1. Ouvre le dépôt sur github.com.
2. Va dans **Actions**.
3. Ouvre **Construire et publier APEX FORMULA**.
4. Clique sur **Run workflow**.
5. Entre exactement `0.46.0`.
6. Lance l’action et attends qu’elle devienne verte.

## 5. Installer sans désinstaller

Dans la V45 déjà installée :

1. ouvre APEX FORMULA ;
2. clique sur **APPLICATION V46** en haut à droite ;
3. choisis **VÉRIFIER LES MISES À JOUR** ;
4. télécharge la version proposée ;
5. clique sur **REDÉMARRER ET INSTALLER**.

L’identifiant reste `com.apexformula.game`. Windows remplace donc la V45 par
la V46 tout en conservant les données du joueur.

Pour une première installation, ouvre la Release `v0.46.0` sur GitHub et
télécharge `APEX-FORMULA-Setup-0.46.0.exe`.
