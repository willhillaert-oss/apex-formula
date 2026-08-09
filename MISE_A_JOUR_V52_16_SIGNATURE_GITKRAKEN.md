# APEX FORMULA V52.16 — signature Windows et GitKraken

Cette version empêche GitHub de publier un `.exe` anonyme. L’application et
l’installateur doivent être signés avec le même certificat Authenticode,
horodatés et validés avant la création de la Release.

## 1. Obtenir le certificat approprié

Il faut un **certificat public de signature de code Windows** au nom de ton
éditeur. Un certificat auto-signé ne transforme pas l’éditeur en éditeur
reconnu. Demande à ton fournisseur un format compatible avec une construction
automatisée (`.pfx`/PKCS#12 et son mot de passe). Si le fournisseur impose une
clé matérielle ou un service cloud non exportable, n’essaie pas de copier la
clé : utilise son intégration de signature distante ou Microsoft Artifact
Signing à la place.

Ne dépose jamais le certificat ni son mot de passe dans Git, GitKraken, une
Issue ou un message.

## 2. Ajouter les paramètres protégés sur GitHub

Sur la page du dépôt :

1. ouvre **Settings** ;
2. ouvre **Secrets and variables**, puis **Actions** ;
3. dans l’onglet **Secrets**, crée `WIN_CSC_LINK` ;
4. dans **Secrets**, crée `WIN_CSC_KEY_PASSWORD`.

Valeurs attendues :

- `WIN_CSC_LINK` : contenu Base64 complet du certificat `.pfx` ;
- `WIN_CSC_KEY_PASSWORD` : mot de passe du `.pfx` ;

Le nom d’éditeur est maintenant détecté automatiquement depuis le certificat.
La variable `WINDOWS_PUBLISHER_NAME` est facultative. Si tu l’avais déjà créée
avec une valeur inventée, supprime-la. Si tu la conserves, elle doit être
strictement identique au CN du certificat.

Pour copier un `.pfx` en Base64 depuis PowerShell :

```powershell
[Convert]::ToBase64String(
  [IO.File]::ReadAllBytes("C:\Certificats\apex-formula.pfx")
) | Set-Clipboard
```

Colle ensuite le résultat dans `WIN_CSC_LINK`. Ne sauvegarde pas ce texte dans
un fichier du projet.

## 3. Envoyer la V52.16 avec GitKraken

1. copie **tout le contenu** du dossier V52.16 dans le dossier local du dépôt ;
2. dans GitKraken, ouvre **View changes** ;
3. clique sur **Stage all changes** ;
4. utilise le message `APEX FORMULA V52.16 provenance Windows` ;
5. clique sur **Commit changes**, puis **Push** ;
6. sur GitHub, ouvre **Actions** puis lance **Construire et publier APEX
   FORMULA** avec la version `0.52.16`.

Le workflow devient rouge si un secret manque, si le mot de passe est faux, si
le certificat n’autorise pas la signature de code, s’il est expiré, si
l’horodatage est absent ou si un des deux exécutables n’est pas signé. C’est
volontaire : aucun installateur non vérifié ne doit être publié.

## 4. Contrôler le fichier téléchargé

Télécharge seulement `APEX-FORMULA-Setup-0.52.16.exe` depuis la **Release
GitHub** verte. Sous Windows :

1. clic droit sur le fichier, puis **Propriétés** ;
2. ouvre l’onglet **Signatures numériques** ;
3. vérifie le nom de l’éditeur et le message indiquant que la signature est
   valide.

Contrôle PowerShell facultatif :

```powershell
Get-AuthenticodeSignature ".\APEX-FORMULA-Setup-0.52.16.exe" |
  Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
```

La Release fournit aussi `SHA256SUMS.txt`, `SIGNATURES.txt` et
`BUILD-PROVENANCE.json` pour relier le téléchargement à sa construction.

## Limite importante de SmartScreen

Une signature valide permet à Windows d’identifier l’éditeur et empêche
« Éditeur inconnu ». Elle ne garantit pas qu’un binaire entièrement nouveau ne
déclenchera jamais SmartScreen : la réputation dépend aussi du certificat et du
fichier. Utilise toujours la même identité de signature et distribue uniquement
les Releases officielles. Pour une distribution sans avertissement de
réputation, la voie prévue par Microsoft est le Microsoft Store.
