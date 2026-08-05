# Installer et publier APEX FORMULA V52.3

La V52.3 garde l’identifiant Windows `com.apexformula.game`. Elle remplace
l’ancienne version sans désinstaller le jeu et conserve les sauvegardes, les
réglages, les week-ends et les livrées locales.

## 1. Remplacer le contenu du dépôt local

1. Ferme APEX FORMULA et GitKraken.
2. Décompresse entièrement `APEX_FORMULA_APPLICATION_V52_3.zip`.
3. Ouvre le dossier local déjà relié à ton dépôt GitHub.
4. Dans `APEX_FORMULA_APPLICATION_V52_3`, sélectionne tout avec `Ctrl+A`.
5. Copie **le contenu du dossier**, pas le dossier lui-même, à la racine du
   dépôt local.
6. Accepte **Remplacer les fichiers dans la destination**.
7. Ne copie pas `node_modules` ou `dist` si ces dossiers existent sur ton PC.

À la racine du dépôt, tu dois voir directement `package.json`, `main.cjs`,
`preload.cjs`, `.github`, `game-parts`, `game`, `patches`, `scripts` et `assets`.

## 2. Envoyer la V52.3 avec GitKraken

1. Rouvre le dépôt dans GitKraken.
2. Clique sur **Stage all changes**.
3. Vérifie que `package.json`, `game-parts/manifest.json`, les trois nouveaux
   modules V52.3 et leurs tests apparaissent dans le commit.
4. Utilise le message `APEX FORMULA V52.3 - amélioration intégrale`.
5. Clique sur **Commit changes**, puis sur **Push**.

Les avertissements `LF will be replaced by CRLF` ne bloquent pas le commit.
En revanche, une erreur `does not have a commit checked out` signifie qu’un
dépôt Git a été copié dans un autre dépôt : enlève ce dossier imbriqué et copie
seulement son contenu.

## 3. Construire et publier la mise à jour

1. Ouvre le dépôt sur GitHub.
2. Va dans **Actions** puis **Construire et publier APEX FORMULA**.
3. Clique sur **Run workflow**.
4. Saisis exactement `0.52.3`.
5. Lance le workflow et attends que toutes les étapes deviennent vertes.
6. La Release `v0.52.3` contiendra l’installateur, le blockmap et `latest.yml`.

La construction resynchronise maintenant automatiquement le moteur avant les
tests. Elle vérifie aussi la version, Zandvoort, le menu, le garage, le gameplay,
les performances, le paquet Windows et les empreintes des 15 assets V52.

## 4. Installer sans désinstaller

- Dans une ancienne version du jeu, ouvre le panneau **APPLICATION** en haut à
  droite ou avec `F8`.
- Choisis **Vérifier les mises à jour**, puis **Télécharger la version**.
- Quand le téléchargement est terminé, choisis **Redémarrer et installer**.

Les demandes concurrentes sont dédupliquées en V52.3 : cliquer plusieurs fois
ne lance plus plusieurs téléchargements en parallèle.

Si tu télécharges manuellement la Release, lance simplement
`APEX-FORMULA-Setup-0.52.3.exe` et sélectionne le même dossier d’installation.
Il n’est pas nécessaire de supprimer l’ancienne version.

## 5. Vérification locale facultative

Dans le dossier du projet :

```powershell
npm ci
npm run sync:patches
npm run verify
npm run test:v52.3:performance
npm run test:v52.3:gameplay
npm run test:v52.3:ui
npm run test:v52:assets
```

Le lancement graphique local utilise ensuite `npm start`. Node.js n’est pas
nécessaire si tu construis uniquement avec GitHub Actions.
