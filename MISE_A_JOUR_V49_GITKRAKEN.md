# Mise à jour APEX FORMULA V49 avec GitKraken

La V49 remplace la V48 sans désinstaller le jeu et conserve les sauvegardes.
Le lancement d’un week-end est accéléré grâce au chargement local à la demande.

## Étapes

1. Décompresse entièrement le ZIP V49 dans un nouveau dossier.
2. Ouvre dans l’Explorateur Windows le dossier qui contient `package.json`,
   `main.cjs`, `game-parts`, `game` et `scripts`.
3. Copie tout son contenu dans le dossier local de ton dépôt GitHub et accepte
   **Remplacer les fichiers dans la destination**.
4. Dans GitKraken, ouvre le même dépôt puis choisis **Stage all changes**.
5. Vérifie que `game/assets-runtime` contient bien les fichiers `.bin`. Ne les
   ouvre pas et ne les renomme pas.
6. Écris `APEX FORMULA V49.4 - premier week-end corrigé et chargement 10 s`, puis clique sur
   **Commit changes** et **Push**.
7. Sur GitHub, ouvre **Actions**, sélectionne **Construire et publier APEX
   FORMULA**, clique sur **Run workflow**, saisis `0.49.4`, puis confirme.
8. Quand l’action est verte, ouvre la Release `v0.49.4` ou attends que
   l’application V48 propose automatiquement la mise à jour.

## Si GitKraken affiche une erreur de fichiers

Le dépôt ne doit pas contenir un autre dépôt Git imbriqué. Si un dossier
`APEX-FORMULA/.git` existe à l’intérieur du dépôt principal, enlève uniquement
ce dossier `.git` imbriqué, puis recommence **Stage all changes**. Les fichiers
`.bin` de la V49 font tous moins de 100 Mio et peuvent être envoyés à GitHub.

## Contrôle attendu dans GitHub Actions

Le journal doit afficher une V49 valide, un moteur HTML d’environ 3,2 Mo et
douze ressources locales contrôlées. L’installateur conserve le même `appId`,
donc il met l’application existante à jour sans supprimer la progression.

Le jeu garde toujours le nom **V49**. Pour chaque amélioration future, augmente
uniquement le dernier nombre : `0.49.5`, `0.49.6`, etc. Ne republie jamais deux
fois exactement le même numéro, car l’auto-mise à-jour ne pourrait pas les
distinguer.
