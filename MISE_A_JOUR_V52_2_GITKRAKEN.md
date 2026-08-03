# Installer et publier APEX FORMULA V52.2

La V52.2 conserve le même identifiant Windows que les versions précédentes.
Elle remplace donc l’application installée sans désinstallation et conserve les
sauvegardes locales.

## 1. Remplacer les fichiers du dépôt

1. Ferme APEX FORMULA et GitKraken.
2. Décompresse entièrement `APEX_FORMULA_APPLICATION_V52_2.zip`.
3. Ouvre le dossier local déjà relié à ton dépôt GitHub.
4. Copie **tout le contenu** du dossier `APEX_FORMULA_APPLICATION_V52_2` dans
   la racine du dépôt.
5. Accepte **Remplacer les fichiers dans la destination**.
6. Ne copie jamais un dossier `node_modules` ou `dist` s’il existe sur ton PC.

## 2. Envoyer la V52.2 sur GitHub

1. Rouvre le dépôt dans GitKraken.
2. Sélectionne tous les changements puis clique sur **Stage all changes**.
3. Utilise le message `APEX FORMULA V52.2 - V52 originale allégée`.
4. Clique sur **Commit changes**, puis sur **Push**.

## 3. Construire la mise à jour Windows

1. Ouvre ton dépôt sur GitHub.
2. Va dans **Actions** puis **Construire et publier APEX FORMULA**.
3. Clique sur **Run workflow**.
4. Saisis exactement `0.52.2`.
5. Lance le workflow et attends que toutes les étapes deviennent vertes.
6. La Release `v0.52.2` contiendra l’installateur et le canal de mise à jour.

Les utilisateurs déjà sur une version installée pourront télécharger la V52.2
depuis le bouton de mise à jour de l’application, puis choisir **Redémarrer et
installer**. Leur progression et leurs réglages ne seront pas supprimés.

## 4. Contrôles intégrés

La construction est automatiquement refusée si :

- la voiture diffère de celle de la V52 originale ;
- un circuit, une trajectoire ou une pit-lane a été modifié ou supprimé ;
- un modèle lourd est de nouveau préchargé ou conservé dans le cache principal ;
- une source, un test ou un autre fichier inutile entre dans l’application
  finale ;
- `package.json` et le manifeste du jeu n’affichent pas tous deux `0.52.2`.
