# Guide simple — application et mises à jour APEX FORMULA

## Ce que ce projet permet

Tu installes l’application une seule fois. Pour les versions suivantes, APEX
FORMULA vérifie GitHub, télécharge la nouvelle version et propose un
redémarrage. Il ne faut pas désinstaller l’ancienne version et les sauvegardes
restent dans le profil Windows.

Le jeu fonctionne hors ligne. Seule la vérification d’une mise à jour demande
Internet.

## Partie 1 — créer l’application pour la première fois

### 1. Installer GitHub Desktop

Télécharge et installe GitHub Desktop, puis connecte-toi à ton compte GitHub.
Tu n’as pas besoin de Node.js ni de npm pour la méthode GitHub décrite ici.

### 2. Ajouter ce dossier à GitHub Desktop

1. Décompresse entièrement le paquet reçu.
2. Ouvre GitHub Desktop.
3. Choisis `File` puis `Add local repository`.
4. Sélectionne le dossier `APEX_FORMULA_APPLICATION_V44`.
5. Si GitHub Desktop propose de créer le dépôt, accepte.
6. Écris `Version application V44` comme résumé du commit.
7. Clique sur `Commit to main`.
8. Clique sur `Publish repository`.

Le dépôt doit être **public** pour que l’application puisse lire les mises à
jour automatiquement sans stocker un mot de passe secret dans le jeu. Tu peux
décocher les options de README et de licence proposées par GitHub Desktop,
puisque les fichiers existent déjà.

### 3. Autoriser les actions GitHub

1. Ouvre le dépôt sur github.com.
2. Clique sur `Actions`.
3. Si GitHub demande d’activer les workflows, clique sur le bouton
   d’autorisation.
4. Ouvre `Construire et publier APEX FORMULA`.
5. Clique sur `Run workflow`.
6. Entre `0.44.0`.
7. Confirme avec le bouton vert.

La construction Windows prend généralement plusieurs minutes.

### 4. Télécharger et installer

1. Quand l’action est verte, ouvre la page `Releases` du dépôt.
2. Ouvre `APEX FORMULA 0.44.0`.
3. Télécharge `APEX-FORMULA-Setup-0.44.0.exe`.
4. Lance l’installateur.
5. Garde l’installation pour ton utilisateur Windows.

Tant que l’application n’est pas signée avec un certificat de développeur,
Windows SmartScreen peut afficher un avertissement. Clique sur
`Informations complémentaires`, vérifie que le nom du fichier correspond, puis
sur `Exécuter quand même`.

## Partie 2 — publier une future mise à jour

Imaginons que la prochaine version soit `0.45.0`.

### 1. Préparer le nouveau jeu

1. Place le nouveau fichier HTML quelque part sur ton PC.
2. Dans le dossier du projet, clique avec le bouton droit sur
   `PREPARER_MISE_A_JOUR.ps1`.
3. Choisis `Exécuter avec PowerShell`.
4. Sélectionne le nouveau fichier HTML.
5. Entre `0.45.0`.

Le script vérifie le HTML, le découpe en parties compatibles avec GitHub,
calcule son empreinte et met à jour le numéro de version.

### 2. Envoyer les changements

1. Ouvre GitHub Desktop.
2. Vérifie que les changements concernent `game-parts`, `manifest.json` et
   `package.json`.
3. Écris `Mise à jour 0.45.0`.
4. Clique sur `Commit to main`.
5. Clique sur `Push origin`.

### 3. Construire et publier

1. Retourne sur github.com.
2. Ouvre `Actions`.
3. Ouvre `Construire et publier APEX FORMULA`.
4. Clique sur `Run workflow`.
5. Entre exactement `0.45.0`.
6. Lance l’action.

Il faut toujours utiliser un numéro supérieur et ne jamais republier le même
numéro.

### 4. Mise à jour côté joueur

Au prochain démarrage, l’application vérifie automatiquement la version. Tu
peux aussi cliquer sur `APPLICATION` en haut à droite :

1. `VÉRIFIER LES MISES À JOUR`
2. `TÉLÉCHARGER LA VERSION`
3. `REDÉMARRER ET INSTALLER`

L’application se ferme, installe la nouvelle version et se relance. Aucune
désinstallation manuelle n’est nécessaire.

## Règles à ne pas modifier

- Garde toujours l’identifiant `com.apexformula.game`.
- Ne renomme pas `game-parts`, `manifest.json` ou le workflow GitHub.
- Ne publie jamais deux versions avec le même numéro.
- Ne supprime pas `latest.yml` ou les fichiers `.blockmap` des Releases.
- Ne place jamais de jeton GitHub dans le code.
- Fais une copie du dossier du projet avant une grosse modification.

## Si « npm introuvable » apparaît

La méthode GitHub normale ne lance pas npm sur ton PC. Ce message peut seulement
apparaître avec `LANCER_EN_LOCAL.bat`, qui est facultatif. Pour tester
localement, installe Node.js LTS avec l’option npm cochée. Pour fabriquer
l’installateur, utilise simplement GitHub Actions.
