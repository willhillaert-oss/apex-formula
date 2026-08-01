# Installer la mise à jour V45 avec GitKraken

Cette mise à jour remplace les fichiers du dépôt. Elle ne désinstalle pas le
jeu et elle ne supprime pas les sauvegardes.

## 1. Préparer les deux dossiers

1. Décompresse complètement le ZIP V45.
2. Dans GitKraken, ouvre ton dépôt `APEX-FORMULA`.
3. Clique avec le bouton droit sur son nom puis choisis l’option pour l’ouvrir
   dans l’Explorateur de fichiers.
4. Tu dois voir directement `package.json`, `main.cjs`, `preload.cjs`,
   `game-parts`, `assets` et `.github`.

## 2. Remplacer la V44 par la V45

1. Ouvre le dossier décompressé `APEX_FORMULA_APPLICATION_V45`.
2. Fais `Ctrl+A`, puis `Ctrl+C`.
3. Reviens dans le dossier local du dépôt ouvert par GitKraken.
4. Fais `Ctrl+V`.
5. Choisis **Remplacer les fichiers dans la destination**.

Important : copie le contenu du dossier V45, pas le dossier V45 lui-même.
`package.json` doit rester à la racine du dépôt. Le paquet ne contient aucun
dossier `.git`, donc il ne peut pas créer le problème de dépôt imbriqué.

## 3. Envoyer la mise à jour

1. Reviens dans GitKraken.
2. Vérifie que la liste contient notamment `package.json`, `package-lock.json`,
   `main.cjs`, `preload.cjs`, `game-parts` et les guides.
3. Clique sur **Stage all changes**.
4. Écris comme message : `Mise à jour APEX FORMULA 0.45.0`.
5. Clique sur **Commit changes**.
6. Clique sur **Push**.

Les avertissements `LF will be replaced by CRLF` ne bloquent pas le commit.
En revanche, si GitKraken parle d’un dépôt imbriqué ou de `no commit checked
out`, le dossier V45 a été copié un niveau trop bas : remonte son contenu à la
racine.

## 4. Construire la V45 sur GitHub

1. Ouvre ton dépôt sur github.com.
2. Va dans **Actions**.
3. Ouvre **Construire et publier APEX FORMULA**.
4. Clique sur **Run workflow**.
5. Entre exactement `0.45.0`.
6. Lance l’action et attends qu’elle devienne verte.

## 5. Recevoir la mise à jour dans le jeu

Si la V44 est déjà installée :

1. ouvre APEX FORMULA normalement ;
2. clique sur **APPLICATION V45** en haut à droite ;
3. choisis **VÉRIFIER LES MISES À JOUR** ;
4. télécharge la version proposée ;
5. clique sur **REDÉMARRER ET INSTALLER**.

Ne désinstalle pas la V44. L’identifiant de l’application reste
`com.apexformula.game`, donc Windows remplace l’ancienne version et conserve les
sauvegardes.

Pour une première installation, ouvre la Release `v0.45.0` sur GitHub et
télécharge `APEX-FORMULA-Setup-0.45.0.exe`.
