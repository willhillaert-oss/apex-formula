# Mise à jour APEX FORMULA V50 avec GitKraken

La V50 remplace la V49 sans désinstaller l’application et conserve les
sauvegardes existantes. Elle utilise le même identifiant Windows et le même
canal de mise à jour.

## Publication

1. Décompresse entièrement le ZIP V50 dans un nouveau dossier.
2. Copie **tout le contenu** du dossier qui contient `package.json` dans le
   dossier local de ton dépôt GitHub.
3. Accepte **Remplacer les fichiers dans la destination**.
4. Dans GitKraken, clique sur **Stage all changes**.
5. Crée le commit `APEX FORMULA V50.0 - expérience de course exceptionnelle`.
6. Clique sur **Push**.
7. Dans GitHub, ouvre **Actions** puis **Construire et publier APEX FORMULA**.
8. Clique sur **Run workflow**, saisis `0.50.0`, puis confirme.
9. Télécharge la Release `v0.50.0` ou laisse la V49 installée proposer
   automatiquement la mise à jour.

Ne renomme pas les fichiers de `game-parts` ni ceux de
`game/assets-runtime`. Tous les modèles de circuits sont nécessaires.
