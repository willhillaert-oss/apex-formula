# Installer la V48 avec GitKraken

Cette procédure remplace la V47 par la V48 sans désinstaller le jeu et sans
effacer les sauvegardes, réglages, records ou livrées.

## 1. Décompresser le paquet V48

1. Fais un clic droit sur le ZIP V48.
2. Choisis **Extraire tout**.
3. Ouvre le dossier extrait `APEX_FORMULA_APPLICATION_V48`.
4. Vérifie que tu vois notamment `package.json`, `main.cjs`, `preload.cjs`,
   `game-parts`, `assets` et `.github`.

N’essaie pas de publier directement le ZIP.

## 2. Ouvrir le bon dépôt local

1. Lance GitKraken.
2. Ouvre ton dépôt local `APEX-FORMULA`.
3. Dans GitKraken, utilise **Open in File Explorer**.
4. Vérifie que `package.json` est directement visible dans ce dossier.

Ce dossier est la racine du dépôt. Ne crée pas un dossier V48 supplémentaire à
l’intérieur.

## 3. Remplacer la V47 par la V48

1. Reviens dans `APEX_FORMULA_APPLICATION_V48`.
2. Fais `Ctrl+A`, puis `Ctrl+C`.
3. Reviens à la racine du dépôt local ouverte à l’étape 2.
4. Fais `Ctrl+V`.
5. Choisis **Remplacer les fichiers dans la destination**.

Il faut copier tous les fichiers et tous les dossiers du paquet. Ne copie pas
seulement `game-parts` ou `assets`.

## 4. Vérifier avant l’envoi

À la racine du dépôt, vérifie au minimum :

- `package.json` indique la version `0.48.0` ;
- `assets/icon.ico` et `assets/icon.png` sont présents ;
- le dossier `game-parts` contient toutes les parties et `manifest.json` ;
- le dossier `.github/workflows` est toujours présent ;
- aucun dossier `APEX_FORMULA_APPLICATION_V48` n’englobe ces fichiers.

## 5. Envoyer avec GitKraken

1. Reviens dans GitKraken.
2. Clique sur **Stage all changes**.
3. Écris `Mise à jour APEX FORMULA 0.48.0`.
4. Clique sur **Commit changes**.
5. Clique sur **Push**.

Les avertissements `LF will be replaced by CRLF` ne bloquent normalement pas
l’envoi. En revanche, si GitKraken affiche `does not have a commit checked out`,
un dossier imbriqué contient probablement son propre `.git` : ne le publie pas
comme sous-dépôt.

## 6. Construire et publier l’application Windows

Le dépôt GitHub doit être **Public** pour que l’application installée puisse
consulter et télécharger les Releases sans enregistrer de mot de passe ou de
jeton privé dans le jeu. Avec un dépôt Private, la construction fonctionne,
mais la mise à jour automatique intégrée ne peut pas s’authentifier.

1. Ouvre ton dépôt sur github.com.
2. Va dans **Actions**.
3. Ouvre **Construire et publier APEX FORMULA**.
4. Clique sur **Run workflow**.
5. Saisis exactement `0.48.0`.
6. Lance l’action.
7. Attends que toutes les étapes deviennent vertes.

La Release `v0.48.0` doit contenir au minimum l’installateur
`APEX-FORMULA-Setup-0.48.0.exe`, `latest.yml` et les fichiers nécessaires à la
mise à jour différentielle.

## 7. Mettre à jour sans désinstaller

Dans la V47 déjà installée :

1. ouvre APEX FORMULA ;
2. ouvre le panneau de version/mise à jour ;
3. clique sur **VÉRIFIER LES MISES À JOUR** ;
4. clique sur **TÉLÉCHARGER LA VERSION** ;
5. une fois le téléchargement terminé, clique sur
   **REDÉMARRER ET INSTALLER**.

L’identifiant reste `com.apexformula.game`. La V48 remplace donc la V47 à son
emplacement actuel et les données du joueur sont conservées.

Pour une première installation seulement, ouvre la Release `v0.48.0` et
télécharge `APEX-FORMULA-Setup-0.48.0.exe`.

L’application n’est pas encore signée avec un certificat de développeur
Windows. SmartScreen peut donc afficher « Éditeur inconnu ». Sur l’installateur
que tu viens toi-même de construire depuis ton dépôt, ouvre **Informations
complémentaires**, puis **Exécuter quand même**. Une signature de code pourra
supprimer cet avertissement dans une future version.

## 8. Si l’ancienne icône « A » reste visible

La nouvelle affiche 2026 est déjà intégrée au programme. Windows peut garder
l’ancienne icône dans son cache :

1. ferme le jeu ;
2. supprime uniquement l’ancien raccourci du Bureau ;
3. cherche `APEX FORMULA 2026` dans le menu Démarrer ;
4. crée un nouveau raccourci ;
5. si l’icône n’est toujours pas actualisée, redémarre l’Explorateur Windows ou
   le PC.

Il n’est pas nécessaire de désinstaller le jeu.
